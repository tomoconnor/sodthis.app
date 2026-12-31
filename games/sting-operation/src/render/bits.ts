import * as THREE from 'three';

const MOST = 240;

/** Little cubes for hits, deaths and rescues. For show: the sim never knows. */
export class Bits {
  readonly mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), new THREE.MeshBasicMaterial(), MOST);
  private readonly all = Array.from({ length: MOST }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, left: 0 }));
  private next = 0;

  constructor() {
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.setColorAt(0, new THREE.Color());
  }

  fire(x: number, y: number, z: number, colour: number, count: number, speed: number): void {
    const c = new THREE.Color(colour);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random() * 0.7);
      Object.assign(this.all[this.next], {
        x,
        y,
        z,
        vx: Math.cos(a) * v,
        vz: Math.sin(a) * v,
        vy: 2 + Math.random() * speed,
      });
      this.all[this.next].left = 0.35 + Math.random() * 0.4;
      this.mesh.setColorAt(this.next, c);
      this.next = (this.next + 1) % MOST;
    }
    if (count > 0 && this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number): void {
    const m = new THREE.Matrix4();
    let any = false;
    this.all.forEach((b, i) => {
      b.left -= dt;
      const s = b.left > 0 ? Math.min(1, b.left * 4) : 0;
      any ||= s > 0;
      b.vy -= 16 * dt;
      b.x += b.vx * dt;
      b.y = Math.max(0.1, b.y + b.vy * dt);
      b.z += b.vz * dt;
      this.mesh.setMatrixAt(i, m.makeScale(s, s, s).setPosition(b.x, b.y, b.z));
    });
    this.mesh.visible = any;
    if (any) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
