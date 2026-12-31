import {
  AmbientLight,
  BoxGeometry,
  type BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  DynamicDrawUsage,
  Fog,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Material,
} from 'three';
import { CELL, LINE_Y } from '../sim/constants';
import type { Crowd } from '../sim/crowd';
import { EventType } from '../sim/events';
import type { Sim } from '../sim/sim';
import { HEDGE } from '../sim/terrain';
import {
  bankerGeometry,
  cannonModel,
  flat,
  gnomeGeometry,
  railGeometry,
  tuftGeometry,
  type CannonModel,
} from './models';
import { BLUE, LEAF, Particles, PUFF, RED } from './particles';
import { Quality } from './quality';
import { gateColor, gateTexture, pavingTexture } from './textures';

const HEDGE_HEIGHT = 1.5;
const COMPACT = new Intl.NumberFormat('en-GB', { notation: 'compact', maximumFractionDigits: 0 });
const PITCH = 0.95; // radians below the horizon
/** Longer fields run off the top of the screen, rather than shrinking everything to fit. */
const FRAMED_LENGTH = 54;

/** Draws a Sim. Reads its state and never changes it. Sim (x, y) is world (x - width / 2, 0, -y). */
export class View {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(42, 1, 1, 200);
  private readonly ray = new Raycaster();
  private readonly level = new Group();
  private readonly blueMesh: InstancedMesh;
  private readonly redMesh: InstancedMesh;
  private readonly cannon: CannonModel = cannonModel();
  private hedgeMesh: InstancedMesh | null = null;
  private hedgeCells: number[] = [];
  private banners: Mesh[] = [];
  private bannerGlow = new Float32Array(0);
  private kick = 0;
  private readonly particles = new Particles();
  private readonly quality = new Quality();
  private readonly pops: { el: HTMLElement; gate: number; sum: number; age: number; shift: string }[] = [];
  /** Cuts bobbing, particles, recoil and banner bounce. */
  reducedMotion = false;
  private time = 0;
  private sim: Sim;

  constructor(
    private readonly host: HTMLElement,
    sim: Sim,
  ) {
    this.sim = sim;
    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.applyQuality();
    host.append(this.renderer.domElement);
    this.scene.background = new Color('#23402f');
    this.scene.fog = new Fog('#23402f', 70, 130);
    this.scene.add(new AmbientLight('#dfe8ff', 1.5));
    const sun = new DirectionalLight('#fff1d6', 2.4);
    sun.position.set(-6, 14, 8);
    this.scene.add(sun, this.level, this.cannon.root, this.particles.mesh);
    this.blueMesh = this.soldiers(bankerGeometry(), sim.blue.cap);
    this.redMesh = this.soldiers(gnomeGeometry(), sim.red.cap);
    const layer = document.createElement('div');
    layer.className = 'pops';
    host.append(layer);
    for (let i = 0; i < 12; i++) {
      const el = document.createElement('b');
      layer.append(el);
      this.pops.push({ el, gate: -1, sum: 0, age: 9, shift: '0' });
    }
    this.load(sim);
  }

  private applyQuality(): void {
    this.renderer.setPixelRatio(Math.min(this.quality.settings.pixelRatio, window.devicePixelRatio));
  }

  get canvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  private soldiers(geometry: BufferGeometry, cap: number): InstancedMesh {
    const m = new InstancedMesh(geometry, flat(), cap);
    m.instanceMatrix.setUsage(DynamicDrawUsage);
    m.frustumCulled = false;
    this.scene.add(m);
    return m;
  }

  /** Build the scenery for a new run. */
  load(sim: Sim): void {
    this.sim = sim;
    this.level.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      (o.geometry as BufferGeometry).dispose();
      for (const m of [o.material as Material | Material[]].flat()) {
        if ('map' in m && m.map) (m.map as { dispose(): void }).dispose();
        m.dispose();
      }
      if (o instanceof InstancedMesh) o.dispose();
    });
    this.level.clear();
    const { width, length } = sim.terrain;

    const lawn = new Mesh(new PlaneGeometry(140, 180), new MeshLambertMaterial({ color: '#3d6b3a' }));
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.set(0, -0.06, -length / 2);
    const paving = pavingTexture();
    paving.repeat.set(width / 8, (length + 10) / 8);
    const floor = new Mesh(new PlaneGeometry(width, length + 10), new MeshLambertMaterial({ map: paving }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -(length - 10) / 2);
    const line = new Mesh(
      new PlaneGeometry(width, 0.14),
      new MeshBasicMaterial({ color: '#2f6bff', transparent: true, opacity: 0.6 }),
    );
    line.rotation.x = -Math.PI / 2;
    line.position.set(0, 0.02, -LINE_Y);
    this.level.add(lawn, floor, line);

    for (const side of [-1, 1]) {
      const wall = new Mesh(new BoxGeometry(0.6, 1, length + 10), new MeshLambertMaterial({ color: '#8d8474' }));
      wall.position.set(side * (width / 2 + 0.3), 0.5, -(length - 10) / 2);
      this.level.add(wall);
    }
    for (const r of sim.level.rails) {
      const m = new Mesh(railGeometry(r.w, r.h), flat());
      m.position.set(r.x + r.w / 2 - width / 2, 0, -(r.y + r.h / 2));
      this.level.add(m);
    }

    this.banners = sim.gates.map((g) => {
      const tall = 1.5;
      const map = gateTexture(g.multiplier, g.w / tall);
      const m = new Mesh(
        new PlaneGeometry(g.w - 0.3, tall),
        new MeshBasicMaterial({ map, transparent: true, opacity: 0.9, side: DoubleSide }),
      );
      m.position.set(g.x + g.w / 2 - width / 2, 1.35, -g.y);
      m.rotation.x = -0.45;
      for (const s of [-1, 1]) {
        const post = new Mesh(
          new BoxGeometry(0.16, 2.1, 0.16),
          new MeshLambertMaterial({ color: gateColor(g.multiplier) }),
        );
        post.position.set(m.position.x + s * (g.w / 2 - 0.12), 1.05, -g.y);
        this.level.add(post);
      }
      this.level.add(m);
      return m;
    });
    this.bannerGlow = new Float32Array(sim.gates.length);

    this.hedgeCells = [];
    sim.terrain.kind.forEach((k, c) => {
      if (k === HEDGE) this.hedgeCells.push(c);
    });
    this.hedgeMesh = new InstancedMesh(tuftGeometry(), flat(), Math.max(1, this.hedgeCells.length));
    this.hedgeMesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.hedgeMesh.frustumCulled = false;
    this.level.add(this.hedgeMesh);
    this.drawHedges();
    this.kick = 0;
    this.particles.clear();
    for (const p of this.pops) p.age = 9;
    this.resize();
  }

  resize(): void {
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    if (w === 0 || h === 0) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.frameField();
  }

  /** Pull back just far enough to see the cannon's whole track and as much field as possible. */
  private frameField(): void {
    const { width, length } = this.sim.terrain;
    const half = width / 2 + 0.7;
    const look = new Vector3(0, 0, -Math.min(length, FRAMED_LENGTH) * 0.4);
    const back = new Vector3(0, Math.sin(PITCH), Math.cos(PITCH));
    const probe = new Vector3();
    const fits = (d: number): boolean => {
      this.camera.position.copy(look).addScaledVector(back, d);
      this.camera.lookAt(look);
      this.camera.updateMatrixWorld();
      const near = probe.set(half, 0, -LINE_Y).project(this.camera);
      if (near.x > 1) return false;
      return probe.set(0, 0, 2.2).project(this.camera).y >= -1;
    };
    let lo = 5;
    let hi = 150;
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      if (fits(mid)) hi = mid;
      else lo = mid;
    }
    fits(hi);
  }

  /** The field x under a screen point, measured level with the cannon wherever the finger is. */
  fieldX(clientX: number): number {
    const box = this.canvas.getBoundingClientRect();
    const muzzle = new Vector3(0, 0, -LINE_Y).project(this.camera);
    const ndc = new Vector2(((clientX - box.left) / box.width) * 2 - 1, muzzle.y);
    this.ray.setFromCamera(ndc, this.camera);
    const hit = this.ray.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), 0), new Vector3());
    return (hit?.x ?? 0) + this.sim.terrain.width / 2;
  }

  /** Call once after each sim step, before its events are replaced. */
  consumeEvents(): void {
    const e = this.sim.events;
    const mid = this.sim.terrain.width / 2;
    const amount = this.reducedMotion ? 0 : this.quality.settings.particles;
    for (let i = 0; i < e.count; i++) {
      const x = e.x[i] - mid;
      const z = -e.y[i];
      switch (e.type[i]) {
        case EventType.Fire:
          this.kick = 1;
          if (Math.random() < amount) this.particles.burst(x, 1.3, z + 0.3, PUFF, 2, 2);
          break;
        case EventType.Gate:
          this.bannerGlow[e.a[i]] = 1;
          this.pop(e.a[i], e.b[i]);
          break;
        case EventType.Hit:
          if (Math.random() < amount * 0.3) this.particles.burst(x, 0.6, z, Math.random() < 0.5 ? BLUE : RED, 2, 4);
          break;
        case EventType.HedgeHit:
          if (Math.random() < amount * 0.06) this.particles.burst(x, 1, z, LEAF, 1, 3);
          break;
        case EventType.HedgeBreak:
          if (amount > 0) this.particles.burst(x, 0.8, z, LEAF, Math.ceil(5 * amount), 4.5);
          break;
        case EventType.Breach:
          if (amount > 0) this.particles.burst(x, 0.5, z, RED, Math.ceil(4 * amount), 5);
          break;
      }
    }
  }

  /** Show soldiers gained beside a gate, clear of its label; a busy gate keeps adding to one number. */
  private pop(gate: number, gained: number): void {
    let p = this.pops.find((q) => q.gate === gate && q.age < 0.5);
    if (!p) {
      p = this.pops.reduce((a, b) => (b.age > a.age ? b : a));
      p.gate = gate;
      p.sum = 0;
      const g = this.sim.gates[gate];
      const mid = this.sim.terrain.width / 2;
      const left = g.x + g.w / 2 < mid - 0.1;
      const at = new Vector3((left ? g.x : g.x + g.w) - mid, 1.35, -g.y).project(this.camera);
      p.el.style.left = `${((at.x + 1) / 2) * 100}%`;
      p.el.style.top = `${((1 - at.y) / 2) * 100}%`;
      p.shift = left ? '-100%' : '0';
    }
    p.age = Math.min(p.age, 0.15);
    p.sum += gained;
    p.el.textContent = `+${COMPACT.format(p.sum)}`;
  }

  /** alpha: how far between the last two sim ticks to draw. moving: false freezes all animation. */
  draw(alpha: number, dt: number, moving: boolean): void {
    const { sim } = this;
    if (this.quality.frame(dt)) {
      this.applyQuality();
      this.resize();
    }
    this.time += moving ? dt : 0;
    if (moving) this.particles.update(dt);
    for (const p of this.pops) {
      if (moving) p.age += dt;
      const t = Math.min(1, p.age / 0.8);
      p.el.style.opacity = String(1 - t * t);
      p.el.style.transform = `translate(${p.shift}, -50%) translateY(${this.reducedMotion ? 0 : -14 * t}px)`;
    }
    this.drawCrowd(this.blueMesh, sim.blue, alpha, 11);
    this.drawCrowd(this.redMesh, sim.red, alpha, 8);
    this.drawHedges();

    this.kick = Math.max(0, this.kick - dt * 8);
    const x = sim.prevCannonX + (sim.cannonX - sim.prevCannonX) * alpha;
    this.cannon.root.position.set(x - sim.terrain.width / 2, 0, -LINE_Y + 0.4);
    this.cannon.barrel.position.z = -0.1 + (this.reducedMotion ? 0 : this.kick * 0.4);

    for (let g = 0; g < this.banners.length; g++) {
      this.bannerGlow[g] = Math.max(0, this.bannerGlow[g] - dt * 5);
      const glow = this.bannerGlow[g];
      (this.banners[g].material as MeshBasicMaterial).color.setScalar(1 + glow * (this.reducedMotion ? 0.25 : 0.7));
      this.banners[g].scale.y = this.reducedMotion ? 1 : 1 + glow * 0.12;
    }
    this.renderer.render(this.scene, this.camera);
  }

  private drawCrowd(mesh: InstancedMesh, c: Crowd, alpha: number, pace: number): void {
    const m = mesh.instanceMatrix.array;
    const mid = this.sim.terrain.width / 2;
    for (let i = 0, o = 0; i < c.count; i++, o += 16) {
      const bob = this.reducedMotion ? 0 : Math.abs(Math.sin(this.time * pace + c.id[i] * 1.7));
      // Agents worth more soldiers are drawn a little larger.
      const s = Math.min(1.9, 1 + 0.14 * Math.log10(c.strength[i]));
      m[o] = s;
      m[o + 5] = s * (0.94 + bob * 0.1);
      m[o + 10] = s;
      m[o + 12] = c.px[i] + (c.x[i] - c.px[i]) * alpha - mid;
      m[o + 13] = bob * 0.1;
      m[o + 14] = -(c.py[i] + (c.y[i] - c.py[i]) * alpha);
      m[o + 15] = 1;
    }
    mesh.count = c.count;
    mesh.instanceMatrix.clearUpdateRanges();
    mesh.instanceMatrix.addUpdateRange(0, c.count * 16);
    mesh.instanceMatrix.needsUpdate = true;
  }

  private drawHedges(): void {
    const mesh = this.hedgeMesh;
    if (!mesh) return;
    const { cols, hp, maxHp, width } = this.sim.terrain;
    const m = mesh.instanceMatrix.array;
    let o = 0;
    for (const c of this.hedgeCells) {
      if (hp[c] <= 0) continue;
      const left = hp[c] / maxHp[c];
      const cx = c % cols;
      const cy = (c - cx) / cols;
      // Uneven tops, fixed per cell.
      const lump = 0.92 + (((c * 7919) % 17) / 17) * 0.16;
      m[o] = m[o + 10] = CELL * (0.75 + 0.25 * left);
      m[o + 5] = HEDGE_HEIGHT * lump * (0.25 + 0.75 * left);
      m[o + 12] = (cx + 0.5) * CELL - width / 2;
      m[o + 13] = 0;
      m[o + 14] = -(cy + 0.5) * CELL;
      m[o + 15] = 1;
      o += 16;
    }
    mesh.count = o / 16;
    mesh.instanceMatrix.needsUpdate = true;
  }
}
