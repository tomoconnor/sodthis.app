import * as THREE from 'three';
import type { Sim } from '../sim';
import { Burst } from './burst';
import { DozerModel } from './dozer';
import { GemView, type ViewRange } from './gems';
import { Quality } from './quality';
import { World } from './world';

const SKY = 0x26343f;
/** Cells that should fit across a phone held upright. */
const ACROSS = 42;
const PITCH = 0.98; // radians below the horizon

interface Pose {
  x: number;
  z: number;
  hx: number;
  hz: number;
}

/** Draws the sim. Only ever reads it. */
export class View {
  readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(36, 1, 5, 260);
  private readonly sun = new THREE.DirectionalLight(0xfff0d4, 2.5);
  private readonly dozer = new DozerModel();
  private readonly burst = new Burst();
  private readonly quality = new Quality();
  private world!: World;
  private gems!: GemView;
  private sim!: Sim;
  private before: Pose = { x: 0, z: 0, hx: 0, hz: -1 };
  private now: Pose = { x: 0, z: 0, hx: 0, hz: -1 };
  private readonly focus = new THREE.Vector3();
  private distance = 100;

  constructor(
    private readonly parent: HTMLElement,
    sim: Sim,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.canvas = this.renderer.domElement;
    parent.append(this.canvas);
    this.scene.background = new THREE.Color(SKY);
    this.scene.add(
      new THREE.HemisphereLight(0xdcecff, 0x8a6f5a, 1.7),
      this.sun,
      this.sun.target,
      this.dozer.group,
      this.burst.mesh,
    );
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.bias = -0.002;
    const s = this.sun.shadow.camera;
    s.left = -36;
    s.right = 36;
    s.top = 46;
    s.bottom = -46;
    s.near = 10;
    s.far = 150;
    this.load(sim);
    this.resize();
  }

  load(sim: Sim): void {
    if (this.sim) {
      this.scene.remove(this.world.group, this.gems.group);
      this.world.dispose();
      this.gems.dispose();
    }
    this.sim = sim;
    this.world = new World(sim);
    this.gems = new GemView(sim);
    this.applyQuality();
    this.scene.add(this.world.group, this.gems.group);
    this.before = this.now = sim.pose();
    this.focus.set(sim.x, 0, sim.z);
  }

  resize(): void {
    const w = Math.max(1, this.parent.clientWidth);
    const h = Math.max(1, this.parent.clientHeight);
    this.renderer.setPixelRatio(Math.min(this.quality.settings.pixelRatio, window.devicePixelRatio));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    const tall = Math.tan((this.camera.fov * Math.PI) / 360);
    // Fit the width upright; in a wide window, fit the height instead.
    this.distance = Math.max(ACROSS / 2 / (tall * this.camera.aspect), 34 / tall);
    this.distance = Math.min(this.distance, 150);
    this.camera.updateProjectionMatrix();
  }

  private applyQuality(): void {
    const { layers, loose, shadows } = this.quality.settings;
    this.gems.layers = layers;
    this.gems.loose = loose;
    this.sun.castShadow = shadows;
  }

  /** Where a place on the ground is on screen, in pixels, and whether it can be seen there. */
  locate(x: number, z: number): { x: number; y: number; seen: boolean } {
    const p = new THREE.Vector3(x, 0, z).project(this.camera);
    const { clientWidth: w, clientHeight: h } = this.parent;
    return { x: ((p.x + 1) / 2) * w, y: ((1 - p.y) / 2) * h, seen: Math.abs(p.x) < 0.95 && Math.abs(p.y) < 0.9 };
  }

  /** Call after every sim step. */
  stepped(still: boolean): void {
    this.before = this.now;
    this.now = this.sim.pose();
    this.gems.consume();
    for (const i of this.sim.bought) {
      const { kind } = this.sim.level.pads[i].buy;
      if (kind === 'gate' || kind === 'pit') this.world.shapeGround();
      if (!still) this.burst.fire(this.sim.x, this.sim.z);
    }
  }

  /** `alpha` is how far between the last two sim steps to draw. */
  draw(alpha: number, dt: number, still: boolean): void {
    const { sim, before: a, now: b, camera } = this;
    const mix = (p: number, q: number) => p + (q - p) * alpha;
    const len = Math.hypot(mix(a.hx, b.hx), mix(a.hz, b.hz)) || 1;
    const pose = { x: mix(a.x, b.x), z: mix(a.z, b.z), hx: mix(a.hx, b.hx) / len, hz: mix(a.hz, b.hz) / len };

    this.dozer.group.position.set(pose.x, 0, pose.z);
    this.dozer.group.rotation.y = Math.atan2(pose.hx, pose.hz);
    this.dozer.update(dt, sim.stats, sim.speed, sim.spin, Math.min(1, sim.load / sim.stats.power), sim.lifted, still);

    // Look a little ahead, but never swing about with every twitch of the stick.
    const ease = 1 - Math.exp(-dt * 3.2);
    this.focus.x += (pose.x + pose.hx * 5 - this.focus.x) * ease;
    this.focus.z += (pose.z + pose.hz * 6 + 1 - this.focus.z) * ease;
    camera.position.set(this.focus.x, Math.sin(PITCH) * this.distance, this.focus.z + Math.cos(PITCH) * this.distance);
    camera.lookAt(this.focus.x, 0, this.focus.z);
    camera.updateMatrixWorld();

    // Move the shadow in whole steps so that its edges do not crawl.
    const sx = Math.round(this.focus.x / 2) * 2;
    const sz = Math.round(this.focus.z / 2) * 2;
    this.sun.target.position.set(sx, 0, sz);
    this.sun.position.set(sx - 26, 62, sz + 14);

    if (dt > 0 && this.quality.frame(dt)) {
      this.applyQuality();
      this.resize();
    }
    this.burst.update(dt);
    this.world.update(dt, pose);
    this.gems.draw(dt, this.range(), pose);
    this.renderer.render(this.scene, camera);
  }

  /** The part of the ground on screen, a little generously. */
  private range(): ViewRange {
    const ray = new THREE.Raycaster();
    const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hit = (x: number, y: number): THREE.Vector3 => {
      ray.setFromCamera(new THREE.Vector2(x, y), this.camera);
      return (
        ray.ray.intersectPlane(floor, new THREE.Vector3()) ??
        new THREE.Vector3(this.focus.x + x * 80, 0, this.focus.z - 150)
      );
    };
    const near = hit(1, -1);
    const far = hit(1, 1);
    const cx = this.focus.x;
    // Tall piles below the bottom edge can still poke into view.
    return {
      z0: Math.floor(far.z) - 1,
      z1: Math.ceil(near.z) + 7,
      span: (z) => {
        const t = Math.min(1, Math.max(0, (z - far.z) / (near.z - far.z)));
        const half = (far.x - cx) * (1 - t) + (near.x - cx) * t + 2;
        return [Math.floor(cx - half), Math.ceil(cx + half)];
      },
    };
  }

  get stats(): string {
    const { render } = this.renderer.info;
    return `${this.gems.drawn} gems, ${render.calls} calls, ${Math.round(render.triangles / 1000)}k tris, ${this.renderer.getPixelRatio()}x, quality ${this.quality.level}`;
  }
}
