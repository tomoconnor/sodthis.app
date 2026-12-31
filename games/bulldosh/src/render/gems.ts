import * as THREE from 'three';
import { BLADE_REACH, faceAt, MoveKind, MoveLog, type Sim } from '../sim';

/** Height of one gem in a pile. */
export const GEM_RISE = 0.62;
/** Drawn height of the ground, which the sim measures in gems. Gentler than the real figure, so edges look like banks. */
export const groundY = (g: number): number => Math.min(g, 24) * 0.2;

/** A five-pointed star, thick enough to catch the light from any side. */
function star(): THREE.BufferGeometry {
  const outline = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5;
    const r = i & 1 ? 0.4 : 0.9;
    if (i === 0) outline.moveTo(0, r);
    else outline.lineTo(Math.sin(a) * r, Math.cos(a) * r);
  }
  return new THREE.ExtrudeGeometry(outline, { depth: 0.42, bevelEnabled: false }).translate(0, 0, -0.21);
}

const SHAPES: Record<string, () => THREE.BufferGeometry> = {
  nugget: () => new THREE.IcosahedronGeometry(0.66, 0).scale(1, 0.82, 0.9),
  bar: () => new THREE.BoxGeometry(1.35, 0.52, 0.62),
  disc: () => new THREE.CylinderGeometry(0.72, 0.72, 0.34, 9),
  spike: () => new THREE.OctahedronGeometry(0.62, 0).scale(0.78, 1.55, 0.78),
  star,
};
const shapeOf = (name: string): THREE.BufferGeometry => (SHAPES[name] ?? SHAPES.nugget)();

/** Small fixed tables, so each place in a pile always looks the same. */
const N = 4096;
const rand = new Float32Array(N);
const turns = new Float32Array(256 * 9);
{
  let s = 12345;
  for (let i = 0; i < N; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    rand[i] = (s >>> 8) / 0x1000000;
  }
  const m = new THREE.Matrix4();
  const e = new THREE.Euler();
  for (let i = 0; i < 256; i++) {
    m.makeRotationFromEuler(e.set(rand[i] * 6.3, rand[i + 300] * 6.3, rand[i + 600] * 6.3));
    const a = m.elements;
    turns.set([a[0], a[1], a[2], a[4], a[5], a[6], a[8], a[9], a[10]], i * 9);
  }
}

interface Falling {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  floor: number;
  turn: number;
  type: number;
}

export interface ViewRange {
  readonly z0: number;
  readonly z1: number;
  /** Left and right edges of what is on screen at row `z`. */
  readonly span: (z: number) => readonly [number, number];
}

/** Furthest a gem is drawn from where the sim has it. */
const MAX_SLIDE = 3.5;

/** Draws the gems that can be seen, and the loose ones that tumble. Reads the sim and never changes it. */
export class GemView {
  readonly group = new THREE.Group();
  private readonly meshes: THREE.InstancedMesh[];
  private readonly colours: THREE.Color[];
  private readonly capacity = 16000;
  /** How far each cell's gems still have to slide to where the sim says they are. */
  private readonly slideX: Float32Array;
  private readonly slideZ: Float32Array;
  private readonly sliding: number[] = [];
  private readonly isSliding: Uint8Array;
  private readonly falling: Falling[] = [];
  drawn = 0;
  /** How deep into a pile to draw, and how many gems can tumble at once. Lowered on slow phones. */
  layers = 4;
  loose = 260;

  constructor(private readonly sim: Sim) {
    const n = sim.level.w * sim.level.h;
    this.slideX = new Float32Array(n);
    this.slideZ = new Float32Array(n);
    this.isSliding = new Uint8Array(n);
    this.colours = sim.level.gems.map((g) => new THREE.Color(g.colour));
    this.meshes = sim.level.gems.map((g) => {
      const mesh = new THREE.InstancedMesh(
        shapeOf(g.shape),
        new THREE.MeshPhongMaterial({ flatShading: true, shininess: 60, specular: 0x667777 }),
        this.capacity,
      );
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.capacity * 3), 3).setUsage(
        THREE.DynamicDrawUsage,
      );
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.group.add(mesh);
      return mesh;
    });
  }

  dispose(): void {
    for (const m of this.meshes) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
      m.dispose();
    }
  }

  /** Call after every sim step. Turns the moves it made into sliding and tumbling. */
  consume(): void {
    const { field, level } = this.sim;
    const { data, count } = field.log;
    const { w } = level;
    let drops = 0;
    for (let i = 0; i < count; i++) {
      const at = i * MoveLog.STRIDE;
      const from = data[at];
      const to = data[at + 1];
      const dx = (from % w) - (to % w);
      const dz = Math.floor(from / w) - Math.floor(to / w);
      const pit = field.pit[to];
      if (pit || (data[at + 3] === MoveKind.Spill && i % 3 === 0)) {
        // Enough to look busy, spread over whatever moved.
        if (this.falling.length < this.loose && drops < 14 && (!pit || i % 2 === 0)) {
          drops++;
          this.drop(from, to, data[at + 2], !!pit);
        }
        if (pit) continue;
      }
      const n = Math.max(1, field.total[to]);
      let x = (this.slideX[to] * (n - 1) + dx + this.slideX[from]) / n;
      let z = (this.slideZ[to] * (n - 1) + dz + this.slideZ[from]) / n;
      const far = Math.hypot(x, z);
      if (far > MAX_SLIDE) {
        x *= MAX_SLIDE / far;
        z *= MAX_SLIDE / far;
      }
      this.slideX[to] = x;
      this.slideZ[to] = z;
      if (!this.isSliding[to]) {
        this.isSliding[to] = 1;
        this.sliding.push(to);
      }
    }
  }

  private drop(from: number, to: number, type: number, pit: boolean): void {
    const { field, level } = this.sim;
    const r = () => Math.random() - 0.5;
    const tx = (to % level.w) + 0.5;
    const tz = Math.floor(to / level.w) + 0.5;
    let dx = (from % level.w) + 0.5 - tx;
    let dz = Math.floor(from / level.w) + 0.5 - tz;
    // Spill comes from under the blade: start it at the blade's corner, not behind it.
    const near = pit ? 1 : Math.min(1, 1.5 / (Math.hypot(dx, dz) || 1));
    dx *= near;
    dz *= near;
    const x = tx + dx + r();
    const z = tz + dz + r();
    this.falling.push({
      x,
      z,
      y: groundY(field.ground[from]) + 0.7 + Math.min(3, field.total[from]) * 0.4,
      type,
      vx: (tx - x) * 2.2 + r() * 3,
      vz: (tz - z) * 2.2 + r() * 3,
      vy: 3 + Math.random() * 4,
      floor: pit ? -3.2 : groundY(field.ground[to]) + field.total[to] * GEM_RISE * 0.6,
      turn: Math.floor(Math.random() * 256),
    });
  }

  draw(dt: number, range: ViewRange, dozer: { x: number; z: number; hx: number; hz: number }): void {
    const { field, level, stats, lifted } = this.sim;
    const { w, h } = level;
    const { total, counts, ground } = field;
    const types = counts.length;
    const used = this.meshes.map(() => 0);
    const matrices = this.meshes.map((m) => m.instanceMatrix.array as Float32Array);
    const colours = this.meshes.map((m) => (m.instanceColor as THREE.InstancedBufferAttribute).array as Float32Array);

    const put = (type: number, x: number, y: number, z: number, turn: number, shade: number, size: number): void => {
      const i = used[type];
      if (i >= this.capacity) return;
      used[type]++;
      const m = matrices[type];
      const o = i * 16;
      const t = turn * 9;
      for (let k = 0; k < 3; k++) {
        m[o + k * 4] = turns[t + k * 3] * size;
        m[o + k * 4 + 1] = turns[t + k * 3 + 1] * size;
        m[o + k * 4 + 2] = turns[t + k * 3 + 2] * size;
        m[o + k * 4 + 3] = 0;
      }
      m[o + 12] = x;
      m[o + 13] = y;
      m[o + 14] = z;
      m[o + 15] = 1;
      const c = this.colours[type];
      const a = colours[type];
      a[i * 3] = c.r * shade;
      a[i * 3 + 1] = c.g * shade;
      a[i * 3 + 2] = c.b * shade;
    };

    const decay = Math.exp(-dt * 13);
    for (let i = this.sliding.length - 1; i >= 0; i--) {
      const c = this.sliding[i];
      this.slideX[c] *= decay;
      this.slideZ[c] *= decay;
      if (Math.abs(this.slideX[c]) + Math.abs(this.slideZ[c]) > 0.01) continue;
      this.slideX[c] = this.slideZ[c] = 0;
      this.isSliding[c] = 0;
      this.sliding[i] = this.sliding[this.sliding.length - 1];
      this.sliding.pop();
    }

    const half = stats.width / 2;
    const nearBlade = half + BLADE_REACH + 3;
    for (let z = Math.max(1, range.z0); z <= Math.min(h - 2, range.z1); z++) {
      const [x0, x1] = range.span(z);
      for (let x = Math.max(1, x0); x <= Math.min(w - 2, x1); x++) {
        const c = z * w + x;
        const n = total[c];
        if (n === 0) continue;
        // Only the surface, plus whatever shows on a steep side.
        const lowest = Math.min(total[c - 1], total[c + 1], total[c + w], total[c - w]);
        const high = 0.78 + 0.05 * Math.min(n, 9); // Taller parts of a heap catch more light.
        const show = Math.min(n, Math.max(2, Math.min(this.layers, n - lowest)));
        for (let j = n - show; j < n; j++) {
          const k = (Math.imul(c, 73) + Math.imul(j, 1511)) & (N - 1);
          let type = 0;
          if (types > 1) {
            let r = rand[(k + 7) & (N - 1)] * n;
            while (type < types - 1 && (r -= counts[type][c]) >= 0) type++;
          }
          let gx = x + 0.5 + (rand[k] - 0.5) * 0.7 + this.slideX[c];
          let gz = z + 0.5 + (rand[(k + 1) & (N - 1)] - 0.5) * 0.7 + this.slideZ[c];
          if (!lifted) {
            // Keep sliding gems on the right side of the blade.
            const dx = gx - dozer.x;
            const dz = gz - dozer.z;
            if (dx * dx + dz * dz < nearBlade * nearBlade) {
              const u = dz * dozer.hx - dx * dozer.hz;
              const v = dx * dozer.hx + dz * dozer.hz;
              const face = faceAt(u, stats.width) + 0.45;
              if (Math.abs(u) < half + 1 && v < face && v > BLADE_REACH - 4) {
                gx += dozer.hx * (face - v);
                gz += dozer.hz * (face - v);
              }
            }
          }
          const y = groundY(ground[c]) + (j + 0.55 + rand[(k + 2) & (N - 1)] * 0.3) * GEM_RISE;
          put(
            type,
            gx,
            y,
            gz,
            (k * 7) & 255,
            ((j === n - 1 ? 0.8 : 0.52) + rand[(k + 3) & (N - 1)] * 0.26) * high,
            0.86 + rand[(k + 4) & (N - 1)] * 0.24,
          );
        }
      }
    }

    for (let i = this.falling.length - 1; i >= 0; i--) {
      const f = this.falling[i];
      f.vy -= 38 * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.z += f.vz * dt;
      if (f.y < f.floor && f.vy < 0) {
        this.falling[i] = this.falling[this.falling.length - 1];
        this.falling.pop();
        continue;
      }
      put(
        f.type,
        f.x,
        f.y,
        f.z,
        (f.turn + Math.floor(f.y * 3) + 256) & 255,
        f.y < 0 ? Math.max(0.25, 1 + f.y * 0.25) : 1,
        1,
      );
    }

    this.drawn = 0;
    this.meshes.forEach((m, t) => {
      m.count = used[t];
      this.drawn += used[t];
      m.visible = used[t] > 0;
      // WebGL takes an upload of length zero to mean the whole buffer, so types off screen must not ask for one.
      if (!m.visible) return;
      m.instanceMatrix.clearUpdateRanges();
      m.instanceMatrix.addUpdateRange(0, used[t] * 16);
      m.instanceMatrix.needsUpdate = true;
      const colour = m.instanceColor as THREE.InstancedBufferAttribute;
      colour.clearUpdateRanges();
      colour.addUpdateRange(0, used[t] * 3);
      colour.needsUpdate = true;
    });
  }
}
