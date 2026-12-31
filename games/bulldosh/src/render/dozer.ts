import * as THREE from 'three';
import { BLADE_REACH, faceAt, wingReach, WING_THICK, type DozerStats } from '../sim';
import { GEM_RISE } from './gems';
import { merged } from './merge';

const paint = new THREE.MeshLambertMaterial({ color: 0xf2643d });
const dark = new THREE.MeshLambertMaterial({ color: 0x2b2f38 });
const cream = new THREE.MeshLambertMaterial({ color: 0xfff0d8 });
const glass = new THREE.MeshLambertMaterial({ color: 0x7fc4d6 });
const steel = new THREE.MeshLambertMaterial({ color: 0xc9d3d8 });
const lamp = new THREE.MeshLambertMaterial({ color: 0xffe08a });
const magnet = new THREE.MeshLambertMaterial({ color: 0xd8344f });
/** Glows through whatever hides the dozer. Drawn after the scenery but before the dozer itself. */
const ghost = new THREE.MeshBasicMaterial({
  color: 0x8a3c22,
  blending: THREE.AdditiveBlending,
  depthFunc: THREE.GreaterDepth,
  depthWrite: false,
});

function box(w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
}

const CLEATS = 13;
const TRACK_LENGTH = 6.2;
const TRACK_RADIUS = 0.85;
const TRACK_LOOP = 2 * TRACK_LENGTH + 2 * Math.PI * TRACK_RADIUS;

/** The dozer, built facing +z. */
export class DozerModel {
  readonly group = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly blade = new THREE.Group();
  private readonly outline = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), ghost);
  private readonly turbo: THREE.Mesh;
  private readonly cleats: THREE.InstancedMesh;
  private readonly roll = [0, 0];
  private built: DozerStats | null = null;
  private lift = 0;
  private pitch = 0;

  constructor() {
    const tracks: THREE.Mesh[] = [];
    for (const side of [-1, 1]) {
      const track = box(1.5, TRACK_RADIUS * 2, TRACK_LENGTH, side * 2.6, TRACK_RADIUS + 0.1, -0.4, dark);
      tracks.push(track);
      for (const end of [-1, 1]) {
        const wheel = new THREE.Mesh(
          new THREE.CylinderGeometry(TRACK_RADIUS, TRACK_RADIUS, 1.5, 10).rotateZ(Math.PI / 2),
          dark,
        );
        wheel.position.set(side * 2.6, TRACK_RADIUS + 0.1, -0.4 + (end * TRACK_LENGTH) / 2);
        tracks.push(wheel);
      }
    }
    this.group.add(merged(tracks));
    this.cleats = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.62, 0.16, 0.42),
      new THREE.MeshLambertMaterial({ color: 0x545b66 }),
      CLEATS * 2,
    );
    this.cleats.frustumCulled = false;
    this.group.add(this.cleats);

    const hull = [
      box(3.5, 1.3, 6.4, 0, 1.6, -0.5, paint),
      box(2.7, 1.2, 2.7, 0, 2.7, 1.2, paint),
      box(2.1, 0.12, 2, 0, 3.36, 1.2, dark),
      box(3, 1.9, 2.5, 0, 3.2, -1.6, glass),
      box(3.3, 0.35, 2.9, 0, 4.3, -1.6, cream),
      box(3.1, 0.7, 2.6, 0, 2.5, -1.6, cream),
      box(0.42, 1.5, 0.42, 0.8, 3.9, 1.6, dark),
      box(3.4, 1, 0.6, 0, 1.9, -3.9, dark),
      box(0.6, 0.35, 0.12, 0.9, 2.95, 2.58, lamp),
      box(0.6, 0.35, 0.12, -0.9, 2.95, 2.58, lamp),
    ];
    // Fitted with the bigger engines.
    this.turbo = merged([
      box(0.42, 1.8, 0.42, -0.8, 4.05, 1.6, dark),
      box(0.62, 0.2, 0.62, -0.8, 4.95, 1.6, steel),
      box(0.62, 0.2, 0.62, 0.8, 4.65, 1.6, steel),
      box(4.1, 0.7, 1.5, 0, 2.2, 1.2, steel),
    ]);
    this.body.add(merged(hull), this.turbo);
    const shade = new THREE.Mesh(new THREE.BoxGeometry(3.5, 3.6, 6.4).translate(0, 2.6, -0.5), ghost);
    this.group.add(this.body, this.blade, shade, this.outline);
    this.group.traverse((o) => {
      o.renderOrder = 2;
    });
    shade.renderOrder = this.outline.renderOrder = 1;
  }

  private buildBlade(stats: DozerStats): void {
    for (const c of [...this.blade.children]) {
      (c as THREE.Mesh).geometry.dispose();
      ((c as THREE.Mesh).material as THREE.Material).dispose();
      this.blade.remove(c);
    }
    const made: THREE.Mesh[] = [];
    const tall = stats.height * GEM_RISE + 0.5;
    const parts = 8;
    const w = stats.width / parts;
    for (let i = 0; i < parts; i++) {
      const u = (i + 0.5) * w - stats.width / 2;
      const slope = Math.atan((faceAt(u + 0.1, stats.width) - faceAt(u - 0.1, stats.width)) / 0.2);
      const z = faceAt(u, stats.width) - 0.35;
      const plate = box(w * 1.06, tall, 0.4, u, tall / 2 + 0.1, z, steel);
      const lip = box(w * 1.06, 0.4, 0.4, u, tall + 0.1, z + 0.22, paint);
      plate.rotation.y = lip.rotation.y = -slope;
      made.push(plate, lip);
    }
    const long = wingReach(stats) - BLADE_REACH + 0.9;
    for (const side of [-1, 1]) {
      made.push(
        box(
          WING_THICK * 0.45,
          tall * 0.92,
          long,
          side * (stats.width / 2 + 0.3),
          tall * 0.46 + 0.1,
          BLADE_REACH - 0.9 + long / 2,
          paint,
        ),
      );
      made.push(box(0.4, 0.45, 3.6, side * 2.6, 1.1, BLADE_REACH - 2.2, dark));
      if (stats.magnet === 0) continue;
      const end = side * (stats.width / 2 + 0.3);
      made.push(
        box(1, 1.5, 1.3, end, tall + 0.7, BLADE_REACH + 0.2, magnet),
        box(1.04, 0.5, 1.34, end, tall + 1.6, BLADE_REACH + 0.2, steel),
      );
    }
    const mesh = merged(made);
    mesh.renderOrder = 2;
    this.blade.add(mesh);
    this.outline.scale.set(stats.width, tall, 1);
    this.outline.position.set(0, tall / 2, BLADE_REACH);
    this.turbo.visible = stats.speed > 25;
    this.built = stats;
  }

  update(
    dt: number,
    stats: DozerStats,
    speed: number,
    spin: number,
    strain: number,
    lifted: boolean,
    still: boolean,
  ): void {
    if (this.built !== stats) this.buildBlade(stats);
    const ease = 1 - Math.exp(-dt * 12);
    this.lift += ((lifted ? 1.3 : 0) - this.lift) * ease;
    this.blade.position.y = this.lift;
    const shake = still ? 0 : Math.sin(performance.now() * 0.045) * 0.004 * (1 + strain * 2);
    this.pitch += (-0.05 * strain * Math.min(1, Math.abs(speed) / 4) - this.pitch) * ease;
    this.body.rotation.x = this.pitch + shake;

    const m = new THREE.Matrix4();
    const r = TRACK_RADIUS + 0.06;
    for (let side = 0; side < 2; side++) {
      this.roll[side] = (this.roll[side] + (speed + (side ? spin : -spin) * 2.6) * dt + TRACK_LOOP * 10) % TRACK_LOOP;
      for (let i = 0; i < CLEATS; i++) {
        let s = (this.roll[side] + (i * TRACK_LOOP) / CLEATS) % TRACK_LOOP;
        const x = side ? 2.6 : -2.6;
        const cy = TRACK_RADIUS + 0.1;
        const front = -0.4 + TRACK_LENGTH / 2;
        const back = -0.4 - TRACK_LENGTH / 2;
        const arc = Math.PI * TRACK_RADIUS;
        // Along the top to the front, down round it, back along the ground, and up.
        if (s < TRACK_LENGTH) m.makeTranslation(x, cy + r, back + s);
        else if ((s -= TRACK_LENGTH) < arc) {
          const a = s / TRACK_RADIUS;
          m.makeRotationX(a).setPosition(x, cy + Math.cos(a) * r, front + Math.sin(a) * r);
        } else if ((s -= arc) < TRACK_LENGTH) m.makeTranslation(x, cy - r, front - s);
        else {
          const a = Math.PI + (s - TRACK_LENGTH) / TRACK_RADIUS;
          m.makeRotationX(a).setPosition(x, cy + Math.cos(a) * r, back + Math.sin(a) * r);
        }
        this.cleats.setMatrixAt(side * CLEATS + i, m);
      }
    }
    this.cleats.instanceMatrix.needsUpdate = true;
  }
}
