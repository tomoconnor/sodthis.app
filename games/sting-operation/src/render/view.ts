import * as THREE from 'three';
import {
  type Forecast,
  type Happening,
  ITEMS,
  isGun,
  isPointed,
  inBeam,
  type ItemKind,
  LOB,
  type Placed,
  ROLL,
  type Point,
  Shots,
  type Sim,
  SLICES,
  statsOf,
  TALL,
  type WaspKind,
  WASPS,
  WAYS,
} from '../sim';
import { Bits } from './bits';
import { COATS, itemModel, type Model, pinMesh, sliceGeometry, TOPS, waspGeometry, wingGeometry } from './models';
import { merged } from './merge';
import { Quality } from './quality';
import { roomModel } from './room';

const SKY = 0x3b2f3a;
const PITCH = 1.1; // radians below the horizon
const MOST_WASPS = 320;

const KINDS = Object.keys(WASPS) as WaspKind[];
const DRY = new THREE.Color(0xffffff);
const WET = new THREE.Color(0x7fb8ff);
const HOT = new THREE.Color(0xff5030);

/** What the player is thinking of doing, for drawing. */
export interface Plan {
  readonly item: ItemKind;
  readonly spot: number;
}

export interface Look {
  readonly plan: Plan | null;
  readonly selected: number | null;
  /** The spot of what is being moved. */
  readonly moving: number | null;
  /** Mark every free spot. */
  readonly choosing: boolean;
  readonly routes: Forecast | null;
  /** Nests to ring, because the next wave comes from them. */
  readonly nests: readonly number[];
  readonly danger: boolean;
  readonly smell: boolean;
  readonly still: boolean;
}

/** The colour and size of what each thing throws. */
const SHOT: Partial<Record<ItemKind, readonly [number, number]>> = {
  icing: [0xffb3c6, 1],
  shotgun: [0xffffff, 0.7],
  spud: [0xb98a4e, 1.7],
  toaster: [0xd9a05a, 1],
  pin: [0xe0b070, 1],
};

const shine = (color: number, opacity: number): THREE.MeshBasicMaterial =>
  new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });

/** Draws the sim. Only ever reads it. */
export class View {
  readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(28, 1, 5, 200);
  private readonly sun = new THREE.DirectionalLight(0xfff0d4, 2.4);
  private readonly quality = new Quality();
  private readonly bits = new Bits();
  private sim!: Sim;
  private room: THREE.Mesh | null = null;

  private readonly bodies = {} as Record<WaspKind, THREE.InstancedMesh>;
  private readonly toast: THREE.InstancedMesh;
  private readonly pins: THREE.InstancedMesh;
  private readonly clouds: THREE.InstancedMesh;
  private readonly heat: THREE.InstancedMesh;
  private readonly streaks: THREE.InstancedMesh;
  private readonly bolts: THREE.InstancedMesh;
  private readonly crosses: THREE.InstancedMesh;
  private readonly bars: THREE.InstancedMesh;
  private readonly flashes: { a: THREE.Vector3; b: THREE.Vector3; left: number }[] = [];
  private readonly wings: THREE.InstancedMesh;
  private readonly shots: THREE.InstancedMesh;
  private readonly slices: THREE.InstancedMesh;
  private readonly halo: THREE.InstancedMesh;
  private readonly openings: THREE.InstancedMesh;
  private readonly fears: THREE.InstancedMesh;
  private readonly scents: THREE.InstancedMesh;
  private readonly arrows: THREE.InstancedMesh;
  private readonly dots: THREE.InstancedMesh;
  private readonly reach: THREE.InstancedMesh;
  private readonly pads: THREE.InstancedMesh;
  private readonly prisoners: THREE.InstancedMesh;
  private readonly ring: THREE.Mesh;
  private readonly models = new Map<number, { it: Placed; tier: number; model: Model; kick: number }>();
  private readonly ghosts = new Map<ItemKind, Model>();
  /** Where each wasp was a step ago, its heading, and when it was last hit. */
  private readonly was = new Map<number, { x: number; y: number; up: number; turn: number; hit: number }>();
  private clock = 0;
  private simple = false;

  constructor(private readonly parent: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.canvas = this.renderer.domElement;
    this.canvas.setAttribute('aria-label', 'The bakery');
    parent.prepend(this.canvas);
    this.scene.background = new THREE.Color(SKY);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.bias = -0.002;
    this.scene.add(new THREE.HemisphereLight(0xfff2ea, 0x8a6f7a, 1.75), this.sun, this.sun.target, this.bits.mesh);

    const many = (g: THREE.BufferGeometry, m: THREE.Material, n: number, shadow = false): THREE.InstancedMesh => {
      const mesh = new THREE.InstancedMesh(g, m, n);
      mesh.frustumCulled = false;
      mesh.castShadow = shadow;
      mesh.count = 0;
      this.scene.add(mesh);
      return mesh;
    };
    const painted = () => new THREE.MeshLambertMaterial({ vertexColors: true });
    for (const kind of KINDS) this.bodies[kind] = many(waspGeometry(kind, false), painted(), MOST_WASPS, true);
    this.wings = many(
      wingGeometry(),
      new THREE.MeshLambertMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.75,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
      MOST_WASPS,
    );
    this.shots = many(new THREE.SphereGeometry(0.17, 8, 6), new THREE.MeshLambertMaterial(), Shots.MOST);
    this.toast = many(
      new THREE.BoxGeometry(0.75, 0.16, 0.7),
      new THREE.MeshLambertMaterial({ color: 0xd9a05a }),
      64,
      true,
    );
    this.pins = many(pinMesh().geometry, painted(), 16, true);
    this.clouds = many(new THREE.IcosahedronGeometry(0.72, 1), shine(0xf4f8ff, 0.42), 700);
    this.heat = many(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shine(0xff8a2a, 0.5), 700);
    this.streaks = many(new THREE.BoxGeometry(0.06, 0.06, 0.8), shine(0xffffff, 0.65), 160);
    this.bolts = many(new THREE.BoxGeometry(0.07, 0.07, 1), new THREE.MeshBasicMaterial({ color: 0xd8ccff }), 64);
    this.crosses = many(crossGeometry(), new THREE.MeshBasicMaterial({ color: 0xff5a50, depthTest: false }), 64);
    this.crosses.renderOrder = 4;
    this.bars = many(
      new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0),
      new THREE.MeshBasicMaterial({ depthTest: false }),
      128,
    );
    this.bars.renderOrder = 4;
    this.slices = many(sliceGeometry(), painted(), SLICES, true);
    this.halo = many(new THREE.RingGeometry(0.75, 0.95, 24).rotateX(-Math.PI / 2), shine(0xffffff, 0.9), SLICES);
    this.openings = many(this.halo.geometry, this.halo.material as THREE.Material, 8);
    this.halo.renderOrder = 3;
    (this.halo.material as THREE.Material).depthTest = false;
    // Danger is spikes and smell is dots, so they can be told apart without the colour.
    this.fears = many(
      new THREE.ConeGeometry(0.2, 0.55, 4).translate(0, 0.28, 0),
      new THREE.MeshLambertMaterial({ color: 0xe23b3b }),
      1024,
    );
    this.scents = many(new THREE.CircleGeometry(0.3, 12).rotateX(-Math.PI / 2), shine(0xff8fd0, 0.6), 1024);
    const arrow = new THREE.Shape(
      [
        [0, 0.42],
        [0.36, -0.08],
        [0.36, -0.36],
        [0, 0.12],
        [-0.36, -0.36],
        [-0.36, -0.08],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
    );
    this.arrows = many(
      new THREE.ShapeGeometry(arrow).rotateX(Math.PI / 2).scale(1, -1, 1),
      new THREE.MeshBasicMaterial({ color: 0xffd23d, side: THREE.DoubleSide }),
      300,
    );
    this.dots = many(
      this.arrows.geometry,
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }),
      200,
    );
    this.reach = many(new THREE.PlaneGeometry(0.94, 0.94).rotateX(-Math.PI / 2), shine(0x4fc3ff, 0.34), 1024);
    this.pads = many(
      new THREE.RingGeometry(0.62, 0.84, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2),
      shine(0xffffff, 0.95),
      64,
    );
    this.prisoners = many(waspGeometry('worker', false), painted(), 128);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 64).rotateX(-Math.PI / 2), shine(0xbfeaff, 0.95));
    this.ring.visible = false;
    this.scene.add(this.ring);
  }

  load(sim: Sim, repairs: number): void {
    if (this.room) {
      this.scene.remove(this.room);
      this.room.geometry.dispose();
      (this.room.material as THREE.Material).dispose();
    }
    for (const { model } of this.models.values()) this.scene.remove(model.root);
    this.models.clear();
    this.was.clear();
    this.flashes.length = 0;
    this.sim = sim;
    this.room = roomModel(sim.level, repairs);
    this.scene.add(this.room);
    const { w, h } = sim.level;
    this.sun.target.position.set(w / 2, 0, h / 2);
    this.sun.position.set(w / 2 - 9, 30, h / 2 - 4);
    const s = this.sun.shadow.camera;
    s.left = s.bottom = -h * 0.62;
    s.right = s.top = h * 0.62;
    s.near = 5;
    s.far = 60;
    s.updateProjectionMatrix();
  }

  /** Plain shapes in place of wasps, for anyone who would rather not look at them. */
  setSimple(simple: boolean): void {
    if (simple === this.simple) return;
    this.simple = simple;
    for (const kind of KINDS) this.bodies[kind].geometry = waspGeometry(kind, simple);
    this.prisoners.geometry = waspGeometry('worker', simple);
  }

  /** Fits the whole room between the bars at the top and bottom of the screen, given in pixels. */
  resize(top: number, bottom: number): void {
    const w = Math.max(1, this.parent.clientWidth);
    const h = Math.max(1, this.parent.clientHeight);
    this.renderer.setPixelRatio(Math.min(this.quality.settings.pixelRatio, window.devicePixelRatio));
    this.renderer.setSize(w, h, false);
    const { camera } = this;
    const { level } = this.sim;
    camera.aspect = w / h;
    camera.clearViewOffset();
    const free = Math.max(80, h - top - bottom);
    const box = (d: number) => {
      camera.position.set(level.w / 2, Math.sin(PITCH) * d, level.h / 2 + Math.cos(PITCH) * d);
      camera.lookAt(level.w / 2, 0, level.h / 2);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      const xs: number[] = [];
      const ys: number[] = [];
      for (const x of [0.3, level.w - 0.3])
        for (const z of [0.2, level.h - 0.2])
          for (const y of [0, 1.2]) {
            const p = this.locate(x, z, y);
            xs.push(p.x);
            ys.push(p.y);
          }
      return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    };
    let near = 12;
    let far = 170;
    for (let i = 0; i < 24; i++) {
      const mid = (near + far) / 2;
      const b = box(mid);
      if (b.x1 - b.x0 > w || b.y1 - b.y0 > free) near = mid;
      else far = mid;
    }
    const b = box(far);
    camera.setViewOffset(w, h, (b.x0 + b.x1) / 2 - w / 2, (b.y0 + b.y1) / 2 - (top + free / 2), w, h);
    camera.updateProjectionMatrix();
  }

  /** Where a place in the room is on screen, in pixels. */
  locate(x: number, y: number, up = 0): Point {
    const p = new THREE.Vector3(x, up, y).project(this.camera);
    return { x: ((p.x + 1) / 2) * this.parent.clientWidth, y: ((1 - p.y) / 2) * this.parent.clientHeight };
  }

  top(at: Point): number {
    return TOPS[this.sim.level.height[this.sim.room.cell(at.x, at.y)]] ?? 0;
  }

  /** Call before each sim step. */
  before(): void {
    for (const w of this.sim.wasps) {
      const p = this.was.get(w.id);
      if (p) {
        p.x = w.x;
        p.y = w.y;
      } else this.was.set(w.id, { x: w.x, y: w.y, up: 1.2, turn: 0, hit: 0 });
    }
  }

  happen(h: Happening, still: boolean): void {
    if (h.is === 'dodged') this.bits.fire(h.x, 1.6, h.y, 0xffffff, still ? 1 : 2, 1.5);
    else if (h.is === 'hit') {
      for (const w of this.sim.wasps) if (w.x === h.x && w.y === h.y) this.was.get(w.id)!.hit = 0.12;
      this.bits.fire(h.x, 1.4, h.y, 0xffb3c6, still ? 0 : 3, 2);
    } else if (h.is === 'death')
      this.bits.fire(
        h.x,
        h.trapped ? 1.2 : 1.4,
        h.y,
        h.trapped ? 0xd8344f : COATS[h.wasp].colour,
        (still ? 3 : 12) * (h.wasp === 'queen' ? 6 : h.wasp === 'hornet' ? 2 : 1),
        4.5,
      );
    else if (h.is === 'rescued') this.bits.fire(h.x, 1.4, h.y, 0xffffff, still ? 0 : 10, 3.5);
    else if (h.is === 'pop') this.bits.fire(h.x, 1.6, h.y, 0xffe08a, still ? 3 : 14, 6);
    else if (h.is === 'burst') this.bits.fire(h.x, 0.4, h.y, 0xe8b878, still ? 4 : 18, 3 + h.reach * 1.6);
    else if (h.is === 'ping') this.bits.fire(h.x, this.top(h) + 1, h.y, 0x8fe07a, still ? 2 : 8, 2.5);
    else if (h.is === 'whistle') this.bits.fire(h.x, this.top(h) + 1, h.y, 0xffffff, still ? 4 : 26, 8);
    else if (h.is === 'zap') {
      const from = this.sim.level.spots[h.from];
      if (this.flashes.length < 64)
        this.flashes.push({
          a: new THREE.Vector3(from.x, this.top(from) + 0.7, from.y),
          b: new THREE.Vector3(h.x, 1.55, h.y),
          left: 0.12,
        });
    } else if (h.is === 'spray') this.bits.fire(h.x, 1.6, h.y, 0x9fdcff, still ? 5 : 22, 1.6 + h.reach * 2);
    else if (h.is === 'placed' || h.is === 'upgraded')
      this.bits.fire(h.x, this.top(h), h.y, 0xfff6e6, still ? 0 : 10, 3);
  }

  /** `alpha` is how far between the last two sim steps to draw. */
  draw(alpha: number, dt: number, look: Look): void {
    this.clock += dt;
    this.drawWasps(alpha, dt, look.still);
    this.drawShots(alpha);
    this.drawSlices(look.still);
    this.drawThings(dt, look);
    this.drawAir(dt, look.still);
    this.drawMarks(look);
    this.bits.update(dt);
    if (dt > 0 && this.quality.frame(dt)) {
      this.sun.castShadow = this.quality.settings.shadows;
      this.renderer.setPixelRatio(Math.min(this.quality.settings.pixelRatio, window.devicePixelRatio));
    }
    this.renderer.render(this.scene, this.camera);
  }

  private drawWasps(alpha: number, dt: number, still: boolean): void {
    const { sim, was, clock } = this;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler(0, 0, 0, 'YXZ');
    const size = new THREE.Vector3();
    const at = new THREE.Vector3();
    const n: Record<WaspKind, number> = { worker: 0, scout: 0, drunk: 0, hornet: 0, queen: 0 };
    const tint = new THREE.Color();
    let bars = 0;
    let wings = 0;
    const alive = new Set<number>();
    for (const w of sim.wasps) {
      if (wings === MOST_WASPS) break;
      alive.add(w.id);
      let p = was.get(w.id);
      if (!p) was.set(w.id, (p = { x: w.x, y: w.y, up: 1.2, turn: 0, hit: 0 }));
      const x = p.x + (w.x - p.x) * alpha;
      const y = p.y + (w.y - p.y) * alpha;
      // Rises over furniture, and bobs about.
      const ground = sim.level.height[sim.room.cell(x, y)] === TALL ? 2.5 : 1.55;
      p.up += (ground - p.up) * (1 - Math.exp(-dt * 6));
      if (Math.abs(w.vx) + Math.abs(w.vy) > 0.2) {
        const to = Math.atan2(w.vx, w.vy);
        const diff = Math.atan2(Math.sin(to - p.turn), Math.cos(to - p.turn));
        p.turn += diff * (1 - Math.exp(-dt * 12));
      }
      p.hit = Math.max(0, p.hit - dt);
      const bob = still ? 0 : Math.sin(clock * 7 + w.id * 2) * 0.09;
      const reel = w.kind === 'drunk' ? 0.45 : 0;
      e.set(
        w.slice >= 0 ? -0.25 : 0.08,
        p.turn + (still ? 0 : Math.sin(clock * 23 + w.id) * 0.09),
        still ? reel : reel * Math.sin(clock * 4 + w.id),
      );
      q.setFromEuler(e);
      const { size: big } = COATS[w.kind];
      const cooked = Math.min(1, w.heat / Math.max(1, w.health));
      const s = big * (1 + (p.hit * 2.5) / big + cooked * 0.35);
      m.compose(at.set(x, p.up + bob, y), q, size.set(s, s, s));
      this.bodies[w.kind].setColorAt(n[w.kind], tint.copy(w.wet > 0 ? WET : DRY).lerp(HOT, cooked));
      this.bodies[w.kind].setMatrixAt(n[w.kind]++, m);
      if (!this.simple) {
        const flap = still ? 0.8 : 0.45 + 0.55 * Math.abs(Math.sin(clock * (w.wet > 0 ? 25 : 60) + w.id));
        m.compose(at.set(x, p.up + bob + 0.2 * big, y), q, size.set(s * flap, s, s));
        this.wings.setMatrixAt(wings, m);
      }
      wings++;
      if (w.slice >= 0) this.carried.set(w.slice, at.set(x, p.up + bob - 0.75, y).clone());
      const full = WASPS[w.kind].health;
      if (full > 20 && w.health < full && bars < 126) {
        // How much it has left: the only wasps that need telling are the big ones.
        const wide = 0.7 * big;
        for (const [share, colour, lift] of [
          [1, 0x1d1620, 0],
          [w.health / full, 0xffffff, 0.02],
        ] as const) {
          m.compose(
            at.set(x - wide / 2, p.up + 0.45 * big + 0.3 + lift, y),
            this.camera.quaternion,
            size.set(wide * share, 0.16, 1),
          );
          this.bars.setMatrixAt(bars, m);
          this.bars.setColorAt(bars++, tint.setHex(colour));
        }
      }
    }
    for (const id of was.keys()) if (!alive.has(id)) was.delete(id);
    for (const kind of KINDS) show(this.bodies[kind], n[kind]);
    show(this.bars, bars);
    show(this.wings, this.simple ? 0 : wings);
  }
  private readonly carried = new Map<number, THREE.Vector3>();

  private drawShots(alpha: number): void {
    const { shots, placed } = this.sim;
    const m = new THREE.Matrix4();
    const colour = new THREE.Color();
    const size = new THREE.Vector3();
    let [balls, slices, pins] = [0, 0, 0];
    for (let i = 0; i < shots.count; i++) {
      const back = 1 - alpha;
      const x = shots.x[i] - shots.vx[i] * back;
      const y = shots.y[i] - shots.vy[i] * back;
      const top = this.top(this.sim.level.spots[shots.from[i]]);
      const gone = (shots.full[i] - shots.life[i]) / shots.full[i];
      if (shots.how[i] === LOB) {
        if (slices === 64) continue;
        // Up in an arc and down on the floor, tumbling.
        m.makeRotationX(this.clock * 9 + i).setPosition(x, top * (1 - gone) + 0.5 + 14 * gone * (1 - gone), y);
        this.toast.setMatrixAt(slices++, m);
        continue;
      }
      if (shots.how[i] === ROLL) {
        if (pins === 16) continue;
        m.makeRotationY(Math.atan2(shots.vx[i], shots.vy[i]));
        m.multiply(new THREE.Matrix4().makeRotationX(this.clock * 14)).scale(size.set(1.3, 1.3, 1.3));
        this.pins.setMatrixAt(pins++, m.setPosition(x, 1.5, y));
        continue;
      }
      // Comes out of the nozzle and rises to where wasps fly.
      const rise = Math.min(1, ((shots.full[i] - shots.life[i]) * 60) / 600);
      m.makeTranslation(x, top + 0.75 + (1.55 - top - 0.75) * rise, y);
      const [tint, big] = SHOT[placed.get(shots.from[i])?.kind ?? 'icing'] ?? SHOT.icing!;
      // Chips are small bits of spud.
      const s = shots.damage[i] < 6 && tint === SHOT.spud![0] ? 0.8 : big;
      this.shots.setMatrixAt(balls, m.scale(size.set(s, s, s)));
      this.shots.setColorAt(balls++, colour.setHex(tint));
    }
    show(this.shots, balls);
    show(this.toast, slices);
    show(this.pins, pins);
  }

  private drawSlices(still: boolean): void {
    const { sim } = this;
    const m = new THREE.Matrix4();
    const turn = new THREE.Matrix4();
    let n = 0;
    let rings = 0;
    sim.slices.forEach((s, i) => {
      if (s.is === 'stolen') return;
      if (s.is === 'cake') m.makeRotationY((i * Math.PI) / 4).setPosition(s.x, TOPS[1] + 0.24, s.y);
      else if (s.is === 'carried') {
        const at = this.carried.get(i);
        m.makeTranslation(-0.25, 0, -0.5);
        turn.makeRotationY(-0.4).setPosition(at?.x ?? s.x, at?.y ?? 0.8, at?.z ?? s.y);
        m.premultiply(turn);
      } else {
        // Floats above everything, turning, so that it is never lost behind the furniture.
        const up = 1.75 + (still ? 0 : 0.14 * Math.sin(this.clock * 6));
        const beat = still ? 1.15 : 1.15 + 0.15 * Math.sin(this.clock * 8);
        m.makeTranslation(-0.2, 0, -0.5);
        turn.makeRotationY(still ? 0.4 : this.clock * 2);
        turn.scale(new THREE.Vector3(1.35, 1.35, 1.35)).setPosition(s.x, up, s.y);
        m.premultiply(turn);
        turn.makeScale(beat, 1, beat).setPosition(s.x, up, s.y);
        this.halo.setMatrixAt(rings++, turn);
      }
      this.slices.setMatrixAt(n++, m);
    });
    show(this.slices, n);
    show(this.halo, rings);
  }

  /** Steam, wind, heat, sparks, and a cross over anything with no power. */
  private drawAir(dt: number, still: boolean): void {
    const { sim, clock } = this;
    const { room, level } = sim;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const at = new THREE.Vector3();
    const size = new THREE.Vector3();
    let n = 0;
    if (sim.steam.any)
      for (let c = 0; c < room.cells && n < 700; c++) {
        const s = Math.min(1, sim.steam.thick[c]);
        if (s < 0.08) continue;
        const wave = still ? 0 : Math.sin(clock * 1.7 + c * 2.4) * 0.16;
        const big = 0.45 + s * 0.85;
        m.makeScale(big, big * 0.7, big).setPosition(room.x(c) + wave, 1.75 + s * 0.4, room.y(c) + wave);
        this.clouds.setMatrixAt(n++, m);
      }
    show(this.clouds, n);

    let glow = 0;
    let lines = 0;
    let crosses = 0;
    for (const [spot, it] of sim.placed) {
      const p = level.spots[spot];
      const { range, spread, watts } = statsOf(it);
      if (watts > 0 && !sim.live(it))
        this.crosses.setMatrixAt(
          crosses++,
          m.makeRotationFromQuaternion(this.camera.quaternion).setPosition(p.x, 2.6, p.y),
        );
      if (it.kind === 'microwave' && it.busy && it.windup > 0) {
        const seen = sim.view(range, spot);
        const beat = still ? 0.9 : 0.8 + 0.14 * Math.sin(clock * 16);
        for (let c = 0; c < room.cells && glow < 700; c++) {
          if (!seen[c] || !inBeam(p, { x: it.hx, y: it.hy }, range, spread, room.x(c), room.y(c))) continue;
          this.heat.setMatrixAt(
            glow++,
            m.makeScale(beat, 1, beat).setPosition(room.x(c), TOPS[level.height[c]] + 0.09, room.y(c)),
          );
        }
      }
      if (it.kind === 'fan' && it.busy)
        for (let i = 0; i < 9 && lines < 160; i++) {
          const along = (((clock * 7 + i * 1.37) % range) + range) % range;
          const side = ((((i * 5) % 9) - 4) / 4) * (0.6 + along * spread);
          q.setFromAxisAngle(UP, Math.atan2(it.hx, it.hy));
          at.set(p.x + it.hx * along + it.hy * side, 1.7, p.y + it.hy * along - it.hx * side);
          if (room.open(room.cell(at.x, at.z))) this.streaks.setMatrixAt(lines++, m.compose(at, q, size.set(1, 1, 1)));
        }
    }
    for (const e of sim.embers) {
      if (glow === 700) break;
      const beat = e.reach * (still ? 1.5 : 1.45 + 0.12 * Math.sin(clock * 13 + e.x));
      this.heat.setMatrixAt(
        glow++,
        m
          .makeRotationY(Math.PI / 4)
          .scale(size.set(beat, 1, beat))
          .setPosition(e.x, 0.96, e.y),
      );
    }
    show(this.heat, glow);
    show(this.streaks, lines);
    show(this.crosses, crosses);

    let bolts = 0;
    for (const f of this.flashes) {
      f.left -= dt;
      if (f.left <= 0) continue;
      const long = f.a.distanceTo(f.b);
      m.lookAt(f.a, f.b, UP)
        .scale(size.set(1, 1, long))
        .setPosition(at.addVectors(f.a, f.b).multiplyScalar(0.5));
      this.bolts.setMatrixAt(bolts++, m);
    }
    while (this.flashes.length > 0 && this.flashes[0].left <= 0) this.flashes.shift();
    show(this.bolts, bolts);
  }

  private drawThings(dt: number, look: Look): void {
    const { sim, models, clock } = this;
    for (const [spot, had] of models) {
      if (sim.placed.get(spot) === had.it) continue;
      this.scene.remove(had.model.root);
      models.delete(spot);
    }
    const m = new THREE.Matrix4();
    let held = 0;
    for (const [spot, it] of sim.placed) {
      const at = sim.level.spots[spot];
      let had = models.get(spot);
      if (had && had.tier !== it.tier) {
        this.scene.remove(had.model.root);
        had = undefined;
      }
      if (!had) {
        had = { it, tier: it.tier, model: itemModel(it.kind, it.tier), kick: 1 };
        models.set(spot, had);
        this.scene.add(had.model.root);
      }
      const { model } = had;
      had.kick = Math.max(0, had.kick - dt * 7);
      model.root.position.set(at.x, this.top(at), at.y);
      model.turn.rotation.y = Math.atan2(it.hx, it.hy);
      if (isGun(it.kind) && it.kind !== 'toaster' && it.kind !== 'pin')
        model.arm.position.z = it.reload > statsOf(it).reload - 6 ? -0.18 : 0;
      // Things on wheels and springs: blades, toast, the glow in the window.
      if (it.kind === 'fan') model.arm.rotation.z -= it.busy ? dt * 22 : sim.live(it) ? dt * 1.5 : 0;
      if (it.kind === 'toaster') model.arm.position.y = it.reload > 0 ? -0.34 : 0;
      if (it.kind === 'microwave') model.arm.visible = it.windup > 0 && sim.live(it);
      if (it.kind === 'zapper') model.arm.visible = sim.live(it);
      if (it.kind === 'pin') model.arm.visible = it.reload < 60;
      if (it.kind === 'newspaper') {
        // Up, then down hard, then slowly back.
        const aim = it.windup > 5 ? -1.7 : it.windup > 0 || it.reload > statsOf(it).reload - 20 ? 0.35 : -0.9;
        model.arm.rotation.x += (aim - model.arm.rotation.x) * (1 - Math.exp(-dt * (aim > 0 ? 45 : 14)));
      }
      if (it.kind === 'candle') model.arm.scale.y = look.still ? 1 : 1 + 0.16 * Math.sin(clock * 11 + spot);
      if (it.kind === 'jar') {
        for (let i = 0; i < it.held; i++) {
          m.makeRotationY(i * 1.7 + (look.still ? 0 : Math.sin(clock * 3 + i) * 0.3));
          m.scale(new THREE.Vector3(0.62, 0.62, 0.62));
          m.setPosition(
            at.x + Math.sin(i * 1.6) * 0.24,
            this.top(at) + 0.75 + (i % 2) * 0.16,
            at.y + Math.cos(i * 1.6) * 0.24,
          );
          if (held < 128) this.prisoners.setMatrixAt(held++, m);
        }
      }
    }
    show(this.prisoners, held);

    for (const g of this.ghosts.values()) g.root.visible = false;
    const { plan } = look;
    if (plan) {
      let g = this.ghosts.get(plan.item);
      if (!g) {
        g = itemModel(plan.item);
        this.ghosts.set(plan.item, g);
        this.scene.add(g.root);
      }
      const at = sim.level.spots[plan.spot];
      g.root.visible = true;
      g.turn.rotation.y = Math.PI;
      g.root.position.set(at.x, this.top(at) + (look.still ? 0.15 : 0.2 + 0.1 * Math.sin(clock * 5)), at.y);
    }
  }

  private drawMarks(look: Look): void {
    const { sim } = this;
    const { room, level } = sim;
    const m = new THREE.Matrix4();
    const spin = new THREE.Matrix4();
    const up = (c: number) => TOPS[level.height[c]] + 0.04;

    let n = 0;
    if (look.danger)
      for (let c = 0; c < room.cells; c++) {
        const d = Math.min(1, sim.danger[c] / 1.6);
        if (d < 0.05 || !room.open(c)) continue;
        m.makeScale(0.8 + d * 0.9, 0.6 + d * 1.5, 0.8 + d * 0.9).setPosition(room.x(c), up(c), room.y(c));
        this.fears.setMatrixAt(n++, m);
      }
    show(this.fears, n);

    n = 0;
    if (look.smell)
      for (let c = 0; c < room.cells; c++) {
        const s = sim.smell[c];
        if (s < 0.05 || !room.open(c)) continue;
        m.makeScale(0.2 + s * 1.2, 1, 0.2 + s * 1.2).setPosition(room.x(c), up(c) + 0.01, room.y(c));
        this.scents.setMatrixAt(n++, m);
      }
    show(this.scents, n);

    n = 0;
    if (look.choosing)
      level.spots.forEach((s, i) => {
        if (sim.placed.has(i)) return;
        this.pads.setMatrixAt(n++, m.makeTranslation(s.x, this.top(s) + 0.06, s.y));
      });
    show(this.pads, n);

    // Range, with only the cells that can really be reached from there.
    n = 0;
    const kind = look.plan?.item ?? (look.selected === null ? undefined : sim.placed.get(look.selected)?.kind);
    const spot = look.plan?.spot ?? look.selected;
    this.ring.visible = kind !== undefined && spot !== null;
    if (kind && spot !== null) {
      const at = level.spots[spot];
      const it = look.plan ? undefined : sim.placed.get(spot);
      const { range } = it ? statsOf(it) : ITEMS[kind];
      this.ring.position.set(at.x, this.top(at) + 0.12, at.y);
      this.ring.scale.set(range, 1, range);
      const seen = sim.view(range, spot, kind === 'toaster');
      // Things that point only reach what they point at.
      const { spread } = it ? statsOf(it) : ITEMS[kind];
      const way = isPointed(kind)
        ? WAYS[(it ?? (look.moving === null ? undefined : sim.placed.get(look.moving)))?.way ?? 0]
        : null;
      this.ring.visible = way === null;
      for (let c = 0; c < room.cells; c++) {
        if (!seen[c] || (way && !inBeam(at, way, range, spread, room.x(c), room.y(c)))) continue;
        this.reach.setMatrixAt(n++, m.makeTranslation(room.x(c), up(c) + 0.02, room.y(c)));
      }
    }
    show(this.reach, n);

    let arrows = 0;
    let dots = 0;
    if (look.routes) {
      const slide = look.still ? 0 : (this.clock * 1.2) % 1;
      for (const way of look.routes.ways)
        for (let i = 0; i + 1 < way.length; i += 1) {
          // One arrow every two cells, sliding along.
          if (i % 2 || arrows === 300) continue;
          const t = i + slide * 2;
          const a = Math.min(way.length - 2, Math.floor(t));
          const f = Math.min(1, t - a);
          const x0 = room.x(way[a]);
          const y0 = room.y(way[a]);
          const dx = room.x(way[a + 1]) - x0;
          const dy = room.y(way[a + 1]) - y0;
          spin
            .makeRotationY(Math.atan2(dx, dy))
            .setPosition(x0 + dx * f, Math.max(up(way[a]), up(way[a + 1])) + 0.16, y0 + dy * f);
          this.arrows.setMatrixAt(arrows++, spin);
        }
      // Smaller and white, for the way home with cake.
      const { home } = look.routes;
      for (let i = 0; i + 1 < home.length && dots < 200; i += 2) {
        const x = room.x(home[i]);
        const y = room.y(home[i]);
        spin.makeRotationY(Math.atan2(room.x(home[i + 1]) - x, room.y(home[i + 1]) - y));
        spin.scale(new THREE.Vector3(0.6, 1, 0.6)).setPosition(x + 0.36, up(home[i]) + 0.14, y);
        this.dots.setMatrixAt(dots++, spin);
      }
    }
    let rings = 0;
    for (const i of look.nests) {
      const { x, y } = level.nests[i];
      const beat = look.still ? 1.1 : 1.1 + 0.12 * Math.sin(this.clock * 5);
      this.openings.setMatrixAt(rings++, m.makeScale(beat, 1, beat).setPosition(x, 1.7, y));
    }
    show(this.openings, rings);
    show(this.arrows, arrows);
    show(this.dots, dots);
  }

  get stats(): string {
    const { render } = this.renderer.info;
    return `${render.calls} calls, ${Math.round(render.triangles / 1000)}k tris, ${this.renderer.getPixelRatio()}x, quality ${this.quality.level}`;
  }
}

const UP = new THREE.Vector3(0, 1, 0);

/** An X, facing the camera. */
function crossGeometry(): THREE.BufferGeometry {
  const bar = (turn: number) =>
    new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.95, 0.05).rotateZ(turn), new THREE.MeshBasicMaterial());
  return merged([bar(Math.PI / 4), bar(-Math.PI / 4)]).geometry;
}

/** Sends only the instances in use to the GPU. An empty range would send all of them, so skip that. */
function show(mesh: THREE.InstancedMesh, n: number): void {
  mesh.count = n;
  mesh.visible = n > 0;
  if (n === 0) return;
  mesh.instanceMatrix.clearUpdateRanges();
  mesh.instanceMatrix.addUpdateRange(0, n * 16);
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}
