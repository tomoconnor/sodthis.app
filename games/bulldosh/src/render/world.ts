import * as THREE from 'three';
import { inRect, type Level, type Pad, type Sim } from '../sim';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundY } from './gems';
import { merged } from './merge';

const hash = (a: number, b: number): number => {
  let t = Math.imul(a + 811, 374761393) ^ Math.imul(b + 577, 668265263);
  t = Math.imul(t ^ (t >>> 13), 1274126177);
  return ((t ^ (t >>> 16)) >>> 0) / 0x100000000;
};

/** Shades of the ground, so that large floors are not flat. */
const SHADES = [1, 0.95, 1.05];
/** The scenery is drawn in square blocks this many cells across, so that those off screen cost nothing. */
const BLOCK = 48;

/** Colours of the ground and rock at any place. */
class Palette {
  private readonly areas: { rect: Level['areas'][number]; sand: THREE.Color; rock: THREE.Color }[];
  constructor(level: Level) {
    this.areas = level.areas.map((rect) => ({
      rect,
      sand: new THREE.Color(rect.sand),
      rock: new THREE.Color(rect.rock),
    }));
  }
  at(x: number, z: number): { sand: THREE.Color; rock: THREE.Color } {
    return (
      this.areas.find((a) => inRect(a.rect, x, z)) ?? {
        sand: new THREE.Color(0xc7a986),
        rock: new THREE.Color(0x4c6472),
      }
    );
  }
}

/** Ground, rock columns, pits, gates and pads. */
export class World {
  readonly group = new THREE.Group();
  private readonly ground = new THREE.Group();
  private readonly floor = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  private readonly palette: Palette;
  private readonly rocks: Rocks;
  private readonly pits: { cover: THREE.Mesh; model: THREE.Mesh }[];
  private readonly gates: { group: THREE.Mesh; down: number }[] = [];
  private readonly pads: PadView[];

  constructor(private readonly sim: Sim) {
    this.palette = new Palette(sim.level);
    this.rocks = new Rocks(sim.level, this.palette);
    this.group.add(this.ground, this.rocks.group);
    this.pits = sim.level.pits.map((p) => {
      const model = pitModel(p);
      const cover = coverModel(p);
      this.group.add(model, cover);
      return { model, cover };
    });
    this.shapeGround();
    for (const g of sim.level.gates) {
      const group = gateModel(g);
      this.gates.push({ group, down: 0 });
      this.group.add(group);
    }
    this.pads = sim.level.pads.map((p) => new PadView(p));
    for (const p of this.pads) this.group.add(p.mesh);
    this.group.updateMatrixWorld(true);
  }

  dispose(): void {
    this.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        (m as THREE.MeshBasicMaterial).map?.dispose();
        m.dispose();
      }
    });
  }

  /** The banks round the edges follow the sim's ground, which changes when a gate or pit opens. */
  shapeGround(): void {
    const { level, field } = this.sim;
    const { w, h } = level;
    const at = new Float32Array((w + 1) * (h + 1) * 3);
    const colour = new Float32Array(at.length);
    this.sim.level.pits.forEach((p, i) => {
      const open = field.pit[p.z * w + p.x] === 1;
      this.pits[i].model.visible = open;
      this.pits[i].cover.visible = !open;
    });
    const tint = new THREE.Color();
    for (let z = 0; z <= h; z++) {
      for (let x = 0; x <= w; x++) {
        let sum = 0;
        let n = 0;
        for (const [dx, dz] of [
          [0, 0],
          [-1, 0],
          [0, -1],
          [-1, -1],
        ]) {
          const cx = x + dx;
          const cz = z + dz;
          if (cx < 0 || cz < 0 || cx >= w || cz >= h || field.solid[cz * w + cx]) continue;
          sum += groundY(field.ground[cz * w + cx]);
          n++;
        }
        const i = (z * (w + 1) + x) * 3;
        const y = n ? sum / n : 0;
        at.set([x, y, z], i);
        const { sand, rock } = this.palette.at(Math.min(x, w - 1), Math.min(z, h - 1));
        tint
          .copy(sand)
          .multiplyScalar(SHADES[Math.floor(hash(x >> 2, z >> 2) * 3)])
          .lerp(rock, Math.min(0.75, y * 0.45 + hash(x, z) * 0.1));
        colour.set([tint.r, tint.g, tint.b], i);
      }
    }
    for (const m of [...this.ground.children]) {
      (m as THREE.Mesh).geometry.dispose();
      this.ground.remove(m);
    }
    const position = new THREE.BufferAttribute(at, 3);
    const colours = new THREE.BufferAttribute(colour, 3);
    for (let bz = 0; bz < h; bz += BLOCK) {
      for (let bx = 0; bx < w; bx += BLOCK) {
        const index: number[] = [];
        for (let z = bz; z < Math.min(h, bz + BLOCK); z++) {
          for (let x = bx; x < Math.min(w, bx + BLOCK); x++) {
            const c = z * w + x;
            if (field.solid[c] || field.pit[c]) continue;
            const a = z * (w + 1) + x;
            index.push(a, a + w + 1, a + 1, a + 1, a + w + 1, a + w + 2);
          }
        }
        if (index.length === 0) continue;
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', position);
        geometry.setAttribute('color', colours);
        geometry.setIndex(index);
        const middle = new THREE.Vector3(bx + BLOCK / 2, 0, bz + BLOCK / 2);
        geometry.boundingSphere = new THREE.Sphere(middle, BLOCK * 0.75);
        const mesh = new THREE.Mesh(geometry, this.floor);
        mesh.receiveShadow = true;
        this.ground.add(mesh);
      }
    }
  }

  update(dt: number, dozer: { x: number; z: number }): void {
    const { sim } = this;
    this.rocks.update(dt, dozer);
    this.gates.forEach((g, i) => {
      if (!sim.gateOpen[i] || g.down >= 1) return;
      g.down = Math.min(1, g.down + dt * 1.4);
      g.group.position.y = -7 * g.down * g.down;
      g.group.visible = g.down < 1;
    });
    this.pads.forEach((p, i) => p.update(sim.paid[i], sim.owned[i], sim.parkedPad === i, dt));
  }
}

interface Column {
  readonly x: number;
  readonly z: number;
  readonly tall: number;
  readonly mesh: THREE.InstancedMesh;
  readonly index: number;
  /** 1 at full height, less while ducking out of the way. */
  size: number;
}

/** How far each cell is from open ground, with a margin of `pad` cells all round. */
function distances(level: Level, pad: number): { away: Int16Array; W: number; H: number } {
  const { w, h, walls } = level;
  const W = w + pad * 2;
  const H = h + pad * 2;
  const away = new Int16Array(W * H).fill(-1);
  let edge: number[] = [];
  for (let z = 0; z < h; z++) {
    for (let x = 0; x < w; x++) {
      if (walls[z * w + x]) continue;
      const c = (z + pad) * W + x + pad;
      away[c] = 0;
      edge.push(c);
    }
  }
  for (let d = 1; edge.length > 0; d++) {
    const next: number[] = [];
    for (const c of edge) {
      for (const n of [c - 1, c + 1, c - W, c + W]) {
        if (n < 0 || n >= away.length || away[n] >= 0) continue;
        away[n] = d;
        next.push(n);
      }
    }
    edge = next;
  }
  return { away, W, H };
}

/** Six-sided rock columns wherever there is wall near open ground. Any that would hide the dozer sink. */
class Rocks {
  readonly group = new THREE.Group();
  private readonly columns: Column[] = [];

  constructor(level: Level, palette: Palette) {
    const pad = 14;
    const { away, W, H } = distances(level, pad);
    const blocks = new Map<string, { x: number; z: number; tall: number; tint: THREE.Color }[]>();
    const step = 2.5;
    for (let row = 0; row * step * 0.87 < H; row++) {
      for (let col = 0; col * step < W; col++) {
        const px = col * step + (row & 1 ? step / 2 : 0);
        const pz = row * step * 0.87;
        if (Math.floor(px) >= W || Math.floor(pz) >= H) continue;
        const d = away[Math.floor(pz) * W + Math.floor(px)];
        if (d < 1 || d > 13) continue;
        const x = px - pad;
        const z = pz - pad;
        const inside = (v: number, most: number) => Math.min(most - 1, Math.max(0, v));
        const { rock } = palette.at(inside(x, level.w), inside(z, level.h));
        const key = `${Math.floor(x / BLOCK)},${Math.floor(z / BLOCK)}`;
        const list = blocks.get(key) ?? [];
        blocks.set(key, list);
        list.push({
          x,
          z,
          tall: 2.6 + Math.min(d, 8) * 0.42 + hash(row, col) * 1.9,
          tint: rock.clone().multiplyScalar(0.8 + hash(col, row) * 0.35),
        });
      }
    }
    const material = new THREE.MeshLambertMaterial({ flatShading: true });
    for (const list of blocks.values()) {
      const shape = new THREE.CylinderGeometry(1.36, 1.5, 1, 6, 1, true).translate(0, 0.5, 0);
      const top = new THREE.CircleGeometry(1.36, 6)
        .rotateX(-Math.PI / 2)
        .rotateY(Math.PI / 2)
        .translate(0, 1, 0);
      const mesh = new THREE.InstancedMesh(mergeGeometries([shape, top]), material, list.length);
      const m = new THREE.Matrix4();
      list.forEach((s, index) => {
        mesh.setMatrixAt(index, m.makeScale(1, s.tall, 1).setPosition(s.x, 0, s.z));
        mesh.setColorAt(index, s.tint);
        this.columns.push({ x: s.x, z: s.z, tall: s.tall, mesh, index, size: 1 });
      });
      mesh.computeBoundingSphere();
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }
  }

  update(dt: number, dozer: { x: number; z: number }): void {
    const m = new THREE.Matrix4();
    const ease = 1 - Math.exp(-dt * 9);
    for (const c of this.columns) {
      // The camera looks from the bottom of the screen, so only columns below the dozer can hide it.
      const dz = c.z - dozer.z;
      const hides = dz > 0 && dz < 6 + c.tall * 0.7 && Math.abs(c.x - dozer.x) < 11;
      const aim = hides ? Math.min(1, 1.1 / c.tall) : 1;
      if (Math.abs(aim - c.size) < 0.004) continue;
      c.size += (aim - c.size) * ease;
      if (Math.abs(aim - c.size) < 0.01) c.size = aim;
      c.mesh.setMatrixAt(c.index, m.makeScale(1, c.tall * c.size, 1).setPosition(c.x, 0, c.z));
      c.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

interface Area {
  x: number;
  z: number;
  w: number;
  d: number;
}

function block(w: number, h: number, d: number, x: number, y: number, z: number, colour: number): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: colour }));
  mesh.position.set(x, y, z);
  return mesh;
}

function pitModel(p: Area): THREE.Mesh {
  const parts: THREE.Mesh[] = [];
  const deep = 4;
  const inside = 0x1c2229;
  parts.push(
    block(p.w, 0.2, p.d, 0, -deep, 0, 0x11161b),
    block(0.2, deep, p.d, -p.w / 2, -deep / 2 - 0.02, 0, inside),
    block(0.2, deep, p.d, p.w / 2, -deep / 2 - 0.02, 0, inside),
    block(p.w, deep, 0.2, 0, -deep / 2 - 0.02, -p.d / 2, 0x2a333c),
  );
  for (let x = -p.w / 2 + 1.5; x < p.w / 2 - 0.5; x += 1.5) parts.push(block(0.22, 0.2, p.d, x, -0.12, 0, 0x7d8a93));
  // Hazard blocks round the rim, low enough to drive over.
  const rim = (along: number, x: number, z: number, side: boolean): void => {
    const n = Math.round(along);
    for (let i = 0; i < n; i++) {
      const at = -along / 2 + ((i + 0.5) * along) / n;
      parts.push(
        block(
          side ? 0.5 : along / n,
          0.12,
          side ? along / n : 0.5,
          side ? x : at,
          0.05,
          side ? at : z,
          i & 1 ? 0x2b2f38 : 0xffc94d,
        ),
      );
    }
  };
  rim(p.w, 0, -p.d / 2, false);
  rim(p.w, 0, p.d / 2, false);
  rim(p.d, -p.w / 2, 0, true);
  rim(p.d, p.w / 2, 0, true);
  return placed(parts, p, false);
}

/** Planks over a pit that is still for sale. */
function coverModel(p: Area): THREE.Mesh {
  const parts: THREE.Mesh[] = [];
  const n = Math.round(p.w / 1.5);
  for (let i = 0; i < n; i++)
    parts.push(
      block(p.w / n - 0.12, 0.12, p.d, -p.w / 2 + ((i + 0.5) * p.w) / n, 0.04, 0, i & 1 ? 0x8a6a48 : 0x7b5c3d),
    );
  parts.push(block(p.w, 0.12, 0.5, 0, 0.1, -p.d / 4, 0x5d452e), block(p.w, 0.12, 0.5, 0, 0.1, p.d / 4, 0x5d452e));
  return placed(parts, p, false);
}

function placed(parts: THREE.Mesh[], at: Area, shadows: boolean): THREE.Mesh {
  const mesh = merged(parts, shadows);
  mesh.receiveShadow = true;
  mesh.position.set(at.x + at.w / 2, 0, at.z + at.d / 2);
  return mesh;
}

function gateModel(gate: Area): THREE.Mesh {
  const parts: THREE.Mesh[] = [];
  const long = Math.max(gate.w, gate.d);
  for (let i = 0; i < 5; i++) {
    const slat = block(long, 0.62, 0.7, 0, 0.5 + i * 0.85, 0, i & 1 ? 0xe9e2d2 : 0xd4574a);
    parts.push(slat);
  }
  for (let x = -long / 2 + 1; x <= long / 2 - 1; x += (long - 2) / 4) {
    const post = block(1, 5.2, 1.3, x, 2.6, 0, 0x39434d);
    parts.push(post);
  }
  const mesh = placed(parts, gate, true);
  if (gate.d > gate.w) mesh.rotation.y = Math.PI / 2;
  return mesh;
}

const PAINT = { dozer: '#e08a2e', gate: '#c9503f', pit: '#3a83b8', finish: '#c79a1e' } as const;
const short = (n: number): string => (n >= 10000 ? `${Math.ceil(n / 100) / 10}k` : String(n));

/** A painted rectangle that fills up as it is paid for. */
class PadView {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly texture: THREE.CanvasTexture;
  private shown = -1;
  private lit = false;

  constructor(private readonly pad: Pad) {
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = Math.round((320 * pad.d) / pad.w);
    this.ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(pad.w, pad.d).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: this.texture,
        transparent: true,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    this.mesh.position.set(pad.x + pad.w / 2, 0.05, pad.z + pad.d / 2);
  }

  update(paid: number, owned: boolean, parked: boolean, dt: number): void {
    const { material } = this.mesh;
    if (owned) {
      material.opacity = Math.max(0, material.opacity - dt * 1.5);
      this.mesh.visible = material.opacity > 0;
    }
    if (paid === this.shown && parked === this.lit) return;
    this.shown = paid;
    this.lit = parked;
    const { ctx, pad } = this;
    const { width: w, height: h } = ctx.canvas;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#223240e0';
    ctx.beginPath();
    ctx.roundRect(6, 6, w - 12, h - 12, 26);
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = PAINT[pad.buy.kind];
    ctx.fillRect(0, h * (1 - paid / pad.price), w, h);
    ctx.restore();
    ctx.lineWidth = 9;
    ctx.setLineDash(parked ? [] : [30, 16]);
    ctx.strokeStyle = parked ? '#ffffff' : '#ffc94d';
    ctx.stroke();
    ctx.fillStyle = '#fff6e6';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const font = (px: number) => `800 ${px}px ui-rounded, system-ui, sans-serif`;
    ctx.font = font(40);
    ctx.fillText(pad.label, w / 2, h * 0.3, w - 40);
    ctx.font = font(84);
    ctx.fillText(owned ? 'DONE' : short(pad.price - paid), w / 2, h * 0.66, w - 40);
    this.texture.needsUpdate = true;
  }
}
