import * as THREE from 'three';

const COUNT = 90;
const COLOURS = [0xffc94d, 0xf2643d, 0xfff6e6, 0x4fe3ae, 0x4fb4ff].map((c) => new THREE.Color(c));

/** Confetti for a purchase. */
export class Burst {
  readonly mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.1, 0.34), new THREE.MeshBasicMaterial(), COUNT);
  private readonly bits = Array.from({ length: COUNT }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, turn: 0 }));
  private left = 0;

  constructor() {
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    for (let i = 0; i < COUNT; i++) this.mesh.setColorAt(i, COLOURS[i % COLOURS.length]);
  }

  fire(x: number, z: number): void {
    this.left = 1.6;
    for (const b of this.bits) {
      const a = Math.random() * Math.PI * 2;
      const out = 4 + Math.random() * 13;
      Object.assign(b, { x, y: 3, z, vx: Math.cos(a) * out, vz: Math.sin(a) * out, vy: 12 + Math.random() * 16 });
      b.turn = Math.random() * 6;
    }
  }

  update(dt: number): void {
    this.left = Math.max(0, this.left - dt);
    this.mesh.visible = this.left > 0;
    if (!this.mesh.visible) return;
    const m = new THREE.Matrix4();
    const e = new THREE.Euler();
    const size = Math.min(1, this.left * 2);
    this.bits.forEach((b, i) => {
      b.vy -= 32 * dt;
      b.x += b.vx * dt;
      b.y = Math.max(0.2, b.y + b.vy * dt);
      b.z += b.vz * dt;
      b.turn += dt * 9;
      m.makeRotationFromEuler(e.set(b.turn, b.turn * 0.7, i));
      m.scale(new THREE.Vector3(size, size, size)).setPosition(b.x, b.y, b.z);
      this.mesh.setMatrixAt(i, m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
