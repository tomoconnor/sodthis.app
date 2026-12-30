import { DynamicDrawUsage, InstancedMesh, MeshLambertMaterial, TetrahedronGeometry, Color } from 'three';

const CAPACITY = 500;
export const LEAF = new Color('#6cc04a');
export const BLUE = new Color('#5d8dff');
export const RED = new Color('#ff5a50');
export const PUFF = new Color('#f5efe0');

/** A fixed pool of little shards. When full, the oldest is reused. */
export class Particles {
  readonly mesh = new InstancedMesh(new TetrahedronGeometry(0.16), new MeshLambertMaterial(), CAPACITY);
  private readonly p = new Float32Array(CAPACITY * 3);
  private readonly v = new Float32Array(CAPACITY * 3);
  private readonly life = new Float32Array(CAPACITY);
  private next = 0;

  constructor() {
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < CAPACITY; i++) this.mesh.setColorAt(i, LEAF);
    this.clear();
  }

  clear(): void {
    this.life.fill(0);
    this.mesh.instanceMatrix.array.fill(0);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  burst(x: number, y: number, z: number, color: Color, count: number, force: number): void {
    for (let k = 0; k < count; k++) {
      const i = this.next;
      this.next = (i + 1) % CAPACITY;
      this.life[i] = 0.5 + Math.random() * 0.4;
      this.p.set([x, y, z], i * 3);
      this.v.set([(Math.random() - 0.5) * force, (0.5 + Math.random()) * force, (Math.random() - 0.5) * force], i * 3);
      this.mesh.setColorAt(i, color);
    }
    if (count > 0 && this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number): void {
    const m = this.mesh.instanceMatrix.array;
    const { p, v, life } = this;
    for (let i = 0; i < CAPACITY; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt;
      const k = i * 3;
      v[k + 1] -= 14 * dt;
      p[k] += v[k] * dt;
      p[k + 1] = Math.max(0.05, p[k + 1] + v[k + 1] * dt);
      p[k + 2] += v[k + 2] * dt;
      const s = life[i] > 0 ? Math.min(1, life[i] * 3) : 0;
      const a = life[i] * 9 + i;
      const c = Math.cos(a) * s;
      const n = Math.sin(a) * s;
      m.set([c, n, 0, 0, -n, c, 0, 0, 0, 0, s, 0, p[k], p[k + 1], p[k + 2], 1], i * 16);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
