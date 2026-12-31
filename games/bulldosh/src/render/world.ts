import * as THREE from 'three';
import type { Level, Pad, Sim } from '../sim';
import { groundY } from './gems';

const hash = (a: number, b: number): number => {
  let t = Math.imul(a + 811, 374761393) ^ Math.imul(b + 577, 668265263);
  t = Math.imul(t ^ (t >>> 13), 1274126177);
  return ((t ^ (t >>> 16)) >>> 0) / 0x100000000;
};

const SAND = [0xc7a986, 0xbf9f7b, 0xcdb08e].map((c) => new THREE.Color(c));
const BANK = new THREE.Color(0x8f7763);

/** Ground, rock columns, pits, gates and pads. */
export class World {
  readonly group = new THREE.Group();
  private ground: THREE.Mesh | null = null;
  private readonly gates: { group: THREE.Group; down: number }[] = [];
  private readonly pads: PadView[];

  constructor(private readonly sim: Sim) {
    this.shapeGround();
    this.group.add(columns(sim.level));
    for (const p of sim.level.pits) this.group.add(pitModel(p));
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

  /** The banks round the edges follow the sim's ground, which changes when a gate opens. */
  shapeGround(): void {
    const { level, field } = this.sim;
    const { w, h } = level;
    const at = new Float32Array((w + 1) * (h + 1) * 3);
    const colour = new Float32Array(at.length);
    const index: number[] = [];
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
        tint.copy(SAND[Math.floor(hash(x >> 2, z >> 2) * 3)]).lerp(BANK, Math.min(1, y * 0.6 + hash(x, z) * 0.12));
        colour.set([tint.r, tint.g, tint.b], i);
      }
    }
    for (let z = 0; z < h; z++) {
      for (let x = 0; x < w; x++) {
        const c = z * w + x;
        if (field.solid[c] || field.pit[c]) continue;
        const a = z * (w + 1) + x;
        index.push(a, a + w + 1, a + 1, a + 1, a + w + 1, a + w + 2);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(at, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colour, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    if (this.ground) {
      this.ground.geometry.dispose();
      this.ground.geometry = geometry;
      return;
    }
    this.ground = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    this.ground.receiveShadow = true;
    this.group.add(this.ground);
  }

  update(dt: number): void {
    const { sim } = this;
    this.gates.forEach((g, i) => {
      if (!sim.gateOpen[i] || g.down >= 1) return;
      g.down = Math.min(1, g.down + dt * 1.4);
      g.group.position.y = -7 * g.down * g.down;
      g.group.visible = g.down < 1;
    });
    this.pads.forEach((p, i) => p.update(sim.paid[i], sim.owned[i], sim.parkedPad === i, dt));
  }
}

/** Six-sided rock columns wherever there is wall near open ground. */
function columns(level: Level): THREE.InstancedMesh {
  const { w, h, walls } = level;
  const pad = 14;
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
  const spots: { x: number; z: number; tall: number; shade: number }[] = [];
  const step = 2.5;
  for (let row = 0; row * step * 0.87 < H; row++) {
    for (let col = 0; col * step < W; col++) {
      const x = col * step + (row & 1 ? step / 2 : 0);
      const z = row * step * 0.87;
      const cx = Math.floor(x);
      const cz = Math.floor(z);
      if (cx >= W || cz >= H) continue;
      const d = away[cz * W + cx];
      if (d < 1 || d > 13) continue;
      const r = hash(row, col);
      spots.push({
        x: x - pad,
        z: z - pad,
        tall: 2.6 + Math.min(d, 8) * 0.42 + r * 1.9,
        shade: 0.8 + hash(col, row) * 0.35,
      });
    }
  }
  const mesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(1.36, 1.5, 1, 6).translate(0, 0.5, 0),
    new THREE.MeshLambertMaterial({ flatShading: true }),
    spots.length,
  );
  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  spots.forEach((s, i) => {
    m.makeScale(1, s.tall, 1).setPosition(s.x, 0, s.z);
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, c.set(0x4c6472).multiplyScalar(s.shade));
  });
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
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

function pitModel(p: Area): THREE.Group {
  const g = new THREE.Group();
  g.position.set(p.x + p.w / 2, 0, p.z + p.d / 2);
  const deep = 4;
  const inside = 0x1c2229;
  g.add(
    block(p.w, 0.2, p.d, 0, -deep, 0, 0x11161b),
    block(0.2, deep, p.d, -p.w / 2, -deep / 2 - 0.02, 0, inside),
    block(0.2, deep, p.d, p.w / 2, -deep / 2 - 0.02, 0, inside),
    block(p.w, deep, 0.2, 0, -deep / 2 - 0.02, -p.d / 2, 0x2a333c),
  );
  for (let x = -p.w / 2 + 1.5; x < p.w / 2 - 0.5; x += 1.5) g.add(block(0.22, 0.2, p.d, x, -0.12, 0, 0x7d8a93));
  // Hazard blocks round the rim, low enough to drive over.
  const rim = (along: number, x: number, z: number, side: boolean): void => {
    const n = Math.round(along);
    for (let i = 0; i < n; i++) {
      const at = -along / 2 + ((i + 0.5) * along) / n;
      g.add(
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
  return g;
}

function gateModel(gate: Area): THREE.Group {
  const g = new THREE.Group();
  g.position.set(gate.x + gate.w / 2, 0, gate.z + gate.d / 2);
  for (let i = 0; i < 5; i++) {
    const slat = block(gate.w, 0.62, 0.7, 0, 0.5 + i * 0.85, 0, i & 1 ? 0xe9e2d2 : 0xd4574a);
    slat.castShadow = true;
    g.add(slat);
  }
  for (let x = -gate.w / 2 + 1; x <= gate.w / 2 - 1; x += (gate.w - 2) / 4) {
    const post = block(1, 5.2, 1.3, x, 2.6, 0, 0x39434d);
    post.castShadow = true;
    g.add(post);
  }
  return g;
}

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
    ctx.fillStyle = '#e08a2e';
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
    ctx.fillText(owned ? 'DONE' : String(pad.price - paid), w / 2, h * 0.66, w - 40);
    this.texture.needsUpdate = true;
  }
}
