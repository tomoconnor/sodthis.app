import * as THREE from 'three';
import type { ItemKind, WaspKind } from '../sim';
import { merged } from './merge';

/** How high the top of each kind of cell is drawn: floor, worktop, tall unit, wall. */
export const TOPS = [0, 0.8, 1.7, 1.25] as const;

const INK = 0x2b2430;
const CREAM = 0xfff0d8;
const PINK = 0xf08aa4;
const JAM = 0xd8344f;
const YELLOW = 0xffc94d;
const STEEL = 0xc9d3d8;
const WOOD = 0x8a5a3c;
const BLUE = 0x5aa9e0;

type Mat = THREE.MeshLambertMaterial;
const mats = new Map<number, Mat>();
const mat = (colour: number): Mat => {
  let m = mats.get(colour);
  if (!m) mats.set(colour, (m = new THREE.MeshLambertMaterial({ color: colour })));
  return m;
};
export const box = (w: number, h: number, d: number, x: number, y: number, z: number, colour: number): THREE.Mesh => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(colour));
  m.position.set(x, y, z);
  return m;
};
export const tube = (
  top: number,
  bottom: number,
  h: number,
  x: number,
  y: number,
  z: number,
  colour: number,
  sides = 12,
): THREE.Mesh => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, h, sides), mat(colour));
  m.position.set(x, y, z);
  return m;
};
const ball = (r: number, x: number, y: number, z: number, colour: number): THREE.Mesh => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 7), mat(colour));
  m.position.set(x, y, z);
  return m;
};
/** Lies a tube along +z, the way everything faces. */
const along = (m: THREE.Mesh): THREE.Mesh => {
  m.rotation.x = Math.PI / 2;
  return m;
};

/** One of the 8 slices, with its point at the middle of the cake. */
export function sliceGeometry(): THREE.BufferGeometry {
  const layer = (r: number, h: number, y: number, colour: number): THREE.Mesh => {
    const g = new THREE.CylinderGeometry(r, r, h, 3, 1, false, 0.03, Math.PI / 4 - 0.06);
    const m = new THREE.Mesh(wedge(g, r, h), mat(colour));
    m.position.y = y;
    return m;
  };
  return merged([
    layer(0.86, 0.24, 0.12, 0xf0cf98),
    layer(0.88, 0.1, 0.29, JAM),
    layer(0.86, 0.2, 0.44, 0xf0cf98),
    layer(0.92, 0.14, 0.61, PINK),
    ball(0.12, 0.26, 0.74, 0.62, JAM),
  ]).geometry;
}

/** A part-cylinder has no cut sides, so add them. */
function wedge(g: THREE.CylinderGeometry, r: number, h: number): THREE.BufferGeometry {
  const from = 0.03;
  const to = 0.03 + Math.PI / 4 - 0.06;
  const side = (a: number, flip: boolean): number[] => {
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r;
    const [p, q, s, t] = [
      [0, -h / 2, 0],
      [x, -h / 2, z],
      [x, h / 2, z],
      [0, h / 2, 0],
    ];
    return flip ? [...p, ...s, ...q, ...p, ...t, ...s] : [...p, ...q, ...s, ...p, ...s, ...t];
  };
  const flat = g.toNonIndexed();
  const at = [...(flat.getAttribute('position').array as Float32Array), ...side(from, true), ...side(to, false)];
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  out.computeVertexNormals();
  return out;
}

interface Coat {
  readonly colour: number;
  readonly fat: number;
  readonly size: number;
  /** What stands in for it when plain shapes are on. No two are alike. */
  readonly plain: () => THREE.BufferGeometry;
}
export const COATS: Readonly<Record<WaspKind, Coat>> = {
  worker: { colour: YELLOW, fat: 1, size: 1.18, plain: () => new THREE.OctahedronGeometry(0.42) },
  scout: {
    colour: 0x7fe0e0,
    fat: 0.72,
    size: 1.18,
    plain: () => new THREE.ConeGeometry(0.3, 0.9, 3).rotateX(Math.PI / 2),
  },
  drunk: { colour: 0xff9ad0, fat: 1.25, size: 1.18, plain: () => new THREE.SphereGeometry(0.42, 10, 8) },
  hornet: { colour: 0xf0742e, fat: 1.15, size: 1.75, plain: () => new THREE.BoxGeometry(0.62, 0.5, 0.7) },
  queen: {
    colour: 0xb77cff,
    fat: 1.2,
    size: 3,
    plain: () => new THREE.TorusGeometry(0.36, 0.14, 6, 10).rotateX(Math.PI / 2),
  },
};

/** Facing +z, about one cell long. */
export function waspGeometry(kind: WaspKind, simple: boolean): THREE.BufferGeometry {
  const { colour: coat, fat, plain } = COATS[kind];
  if (simple) return merged([new THREE.Mesh(plain(), mat(coat))]).geometry;
  const ring = (r0: number, r1: number, z: number, long: number, colour: number) =>
    along(tube(r1 * fat, r0 * fat, long, 0, 0, z, colour, 8));
  const parts = [
    ball(0.2 * fat, 0, 0.02, 0.42, INK),
    ball(0.075, 0.12 * fat, 0.09, 0.54, 0xffffff),
    ball(0.075, -0.12 * fat, 0.09, 0.54, 0xffffff),
    ring(0.2, 0.24, 0.2, 0.26, coat),
    ring(0.16, 0.22, 0.02, 0.14, INK),
    ring(0.27, 0.2, -0.13, 0.18, coat),
    ring(0.27, 0.27, -0.27, 0.12, INK),
    ring(0.21, 0.27, -0.4, 0.15, coat),
    ring(0.13, 0.21, -0.53, 0.12, INK),
    ring(0, 0.08, -0.7, 0.24, INK),
  ];
  if (kind === 'drunk') {
    // A bottle top, worn as a hat.
    parts.push(tube(0.17, 0.2, 0.1, 0.04, 0.27, 0.4, JAM, 9), tube(0.12, 0.12, 0.05, 0.04, 0.34, 0.4, 0xffffff, 9));
  } else if (kind === 'hornet') {
    for (const side of [-1, 1]) parts.push(turned(box(0.09, 0.09, 0.26, side * 0.13, -0.02, 0.68, INK), -side * 0.5));
    parts.push(box(0.5, 0.06, 0.2, 0, 0.27, 0.2, INK));
  } else if (kind === 'queen') {
    parts.push(tube(0.17, 0.14, 0.1, 0, 0.24, 0.4, YELLOW, 8));
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 4), mat(YELLOW));
      spike.position.set(Math.sin(a) * 0.13, 0.35, 0.4 + Math.cos(a) * 0.13);
      parts.push(spike);
    }
  }
  return merged(parts).geometry;
}
const turned = (m: THREE.Mesh, y: number): THREE.Mesh => {
  m.rotation.y = y;
  return m;
};

/** Both wings, flat, to be flapped by squashing. */
export function wingGeometry(): THREE.BufferGeometry {
  const one = (side: number) => {
    const g = new THREE.CircleGeometry(0.3, 8).rotateX(-Math.PI / 2);
    g.scale(1, 1, 0.55).rotateY(side * 0.5);
    const m = new THREE.Mesh(g, mat(0xe8f6fa));
    m.position.set(side * 0.34, 0, 0.06);
    return m;
  };
  return merged([one(1), one(-1)]).geometry;
}

/** A rolling pin, lying across the way it goes. */
export function pinMesh(): THREE.Mesh {
  const across = (m: THREE.Mesh): THREE.Mesh => {
    m.rotation.z = Math.PI / 2;
    return m;
  };
  return merged([across(tube(0.22, 0.22, 0.95, 0, 0, 0, 0xe0b070)), across(tube(0.09, 0.09, 1.45, 0, 0, 0, JAM))]);
}

/** A model for each thing. `turn` faces the target, and `arm` swings or recoils. */
export interface Model {
  readonly root: THREE.Group;
  readonly turn: THREE.Group;
  readonly arm: THREE.Group;
}

export function itemModel(kind: ItemKind, tier = 0): Model {
  const root = new THREE.Group();
  const turn = new THREE.Group();
  const arm = new THREE.Group();
  root.add(turn);
  turn.add(arm);
  if (kind === 'icing') {
    root.add(merged([tube(0.62, 0.72, 0.2, 0, 0.1, 0, 0x6b5566), tube(0.16, 0.2, 0.5, 0, 0.4, 0, STEEL)]));
    arm.position.y = 0.72;
    arm.add(
      merged([
        along(tube(0.34, 0.42, 0.55, 0, 0, -0.3, PINK)),
        along(tube(0.16, 0.34, 0.5, 0, 0, 0.22, PINK)),
        along(tube(0.1, 0.16, 0.36, 0, 0, 0.62, STEEL)),
        along(tube(0.2, 0.44, 0.24, 0, 0, -0.68, CREAM)),
        along(tube(0.43, 0.43, 0.09, 0, 0, -0.02, CREAM)),
      ]),
    );
  } else if (kind === 'newspaper') {
    root.add(merged([tube(0.55, 0.65, 0.22, 0, 0.11, 0, 0x4c6472), tube(0.14, 0.18, 0.4, 0, 0.4, 0, STEEL)]));
    arm.position.y = 0.6;
    arm.add(
      merged([
        along(tube(0.21, 0.21, 1.5, 0, 0, 0.55, 0xeae4d6)),
        along(tube(0.22, 0.22, 0.1, 0, 0, 0.2, JAM)),
        along(tube(0.22, 0.22, 0.05, 0, 0, 0.75, 0x8f8a80)),
        along(tube(0.22, 0.22, 0.05, 0, 0, 0.95, 0x8f8a80)),
        along(tube(0.1, 0.1, 0.03, 0, 0, 1.31, 0x8f8a80)),
      ]),
    );
    arm.rotation.x = -0.9;
  } else if (kind === 'jar') {
    root.add(merged([tube(0.52, 0.5, 0.62, 0, 0.35, 0, JAM), tube(0.44, 0.5, 0.05, 0.72, 0.05, 0.55, CREAM)]));
    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.58, 0.58, 1.05, 12, 1, true),
      new THREE.MeshLambertMaterial({ color: 0xdff4fa, transparent: true, opacity: 0.35, side: THREE.DoubleSide }),
    );
    glass.position.y = 0.55;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.06, 6, 14).rotateX(Math.PI / 2), mat(0xeefaff));
    rim.position.y = 1.08;
    root.add(glass, rim);
  } else if (kind === 'shotgun') {
    root.add(merged([tube(0.62, 0.72, 0.2, 0, 0.1, 0, 0x6b5566), tube(0.16, 0.2, 0.5, 0, 0.4, 0, STEEL)]));
    arm.position.y = 0.72;
    arm.add(
      merged([
        along(tube(0.12, 0.12, 1.1, -0.14, 0, 0.45, STEEL)),
        along(tube(0.12, 0.12, 1.1, 0.14, 0, 0.45, STEEL)),
        box(0.5, 0.26, 0.5, 0, -0.05, -0.2, WOOD),
        box(0.26, 0.34, 0.6, 0, -0.14, -0.62, WOOD),
        tube(0.17, 0.17, 0.34, 0, 0.28, -0.12, 0xffffff),
        tube(0.12, 0.17, 0.1, 0, 0.5, -0.12, STEEL),
      ]),
    );
  } else if (kind === 'spray') {
    arm.position.y = 0;
    arm.add(
      merged([
        tube(0.36, 0.44, 0.7, 0, 0.35, 0, BLUE),
        tube(0.16, 0.34, 0.2, 0, 0.8, 0, BLUE),
        box(0.26, 0.2, 0.62, 0, 1.0, 0.1, 0xffffff),
        box(0.1, 0.3, 0.1, 0, 0.78, 0.3, JAM),
        box(0.14, 0.12, 0.14, 0, 1.02, 0.46, JAM),
      ]),
    );
  } else if (kind === 'fan') {
    root.add(merged([tube(0.5, 0.6, 0.16, 0, 0.08, 0, 0x4c6472), tube(0.1, 0.12, 0.5, 0, 0.4, 0, STEEL)]));
    const cage = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.06, 6, 18), mat(STEEL));
    const back = along(tube(0.2, 0.26, 0.36, 0, 0, -0.24, 0x3f9e8f));
    const head = new THREE.Group();
    head.position.y = 0.95;
    head.add(cage, back, arm);
    turn.add(head);
    const blade = (a: number) => {
      const m = box(0.24, 0.5, 0.05, Math.sin(a) * 0.27, Math.cos(a) * 0.27, 0, 0x5fd0bd);
      m.rotation.z = -a;
      return m;
    };
    arm.add(merged([blade(0), blade(2.1), blade(4.2), along(tube(0.12, 0.12, 0.12, 0, 0, 0.04, CREAM))]));
  } else if (kind === 'spud') {
    root.add(merged([tube(0.66, 0.76, 0.24, 0, 0.12, 0, 0x4c6472), tube(0.2, 0.26, 0.5, 0, 0.42, 0, STEEL)]));
    arm.position.y = 0.78;
    arm.add(
      merged([
        along(tube(0.17, 0.17, 1.5, 0, 0, 0.55, 0xeae4d6)),
        along(tube(0.22, 0.22, 0.14, 0, 0, 1.24, 0x5f9a52)),
        along(tube(0.36, 0.36, 0.72, 0, 0, -0.5, 0x5f9a52)),
        along(tube(0.24, 0.36, 0.12, 0, 0, -0.08, 0xeae4d6)),
        ball(0.24, 0, 0.36, -0.5, 0xb98a4e),
      ]),
    );
  } else if (kind === 'toaster') {
    arm.position.y = 0;
    turn.add(
      merged([
        box(1.2, 0.72, 0.8, 0, 0.44, 0, 0xd9534a),
        box(1.24, 0.12, 0.84, 0, 0.1, 0, INK),
        box(0.92, 0.05, 0.16, 0, 0.81, 0.17, INK),
        box(0.92, 0.05, 0.16, 0, 0.81, -0.17, INK),
        box(0.08, 0.14, 0.2, 0.64, 0.55, 0, STEEL),
      ]),
    );
    arm.add(merged([box(0.74, 0.5, 0.12, 0, 0.8, 0.17, 0xd9a05a), box(0.74, 0.5, 0.12, 0, 0.8, -0.17, 0xd9a05a)]));
  } else if (kind === 'kettle') {
    const spout = along(tube(0.07, 0.13, 0.5, 0, 0.62, 0.56, STEEL));
    spout.rotation.x = 0.9;
    root.add(
      merged([
        tube(0.58, 0.62, 0.12, 0, 0.06, 0, INK),
        tube(0.36, 0.56, 0.74, 0, 0.48, 0, STEEL, 16),
        tube(0.1, 0.36, 0.12, 0, 0.9, 0, 0x8fa0a8, 16),
        ball(0.1, 0, 1, 0, JAM),
        box(0.12, 0.66, 0.14, 0, 0.6, -0.7, INK),
        box(0.12, 0.12, 0.36, 0, 0.88, -0.52, INK),
        spout,
      ]),
    );
  } else if (kind === 'microwave') {
    turn.add(
      merged([
        box(1.44, 0.9, 0.95, 0, 0.5, 0, 0xe6e9ec),
        box(0.9, 0.62, 0.06, -0.2, 0.5, 0.48, INK),
        box(0.26, 0.62, 0.06, 0.5, 0.5, 0.48, 0x8fa0a8),
        box(0.14, 0.1, 0.08, 0.5, 0.68, 0.5, 0x8fe07a),
      ]),
    );
    const glow = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, 0.48, 0.05),
      new THREE.MeshBasicMaterial({ color: 0xffb648 }),
    );
    glow.position.set(-0.2, 0.5, 0.52);
    arm.add(glow);
  } else if (kind === 'zapper') {
    root.add(merged([tube(0.5, 0.56, 0.16, 0, 0.08, 0, INK), tube(0.46, 0.46, 0.1, 0, 1.2, 0, INK)]));
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      root.add(tube(0.035, 0.035, 1.05, Math.sin(a) * 0.42, 0.65, Math.cos(a) * 0.42, STEEL, 5));
    }
    const lamp = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.17, 1, 8),
      new THREE.MeshBasicMaterial({ color: 0xa48bff }),
    );
    lamp.position.y = 0.65;
    arm.add(lamp);
  } else if (kind === 'pin') {
    root.add(merged([tube(0.74, 0.8, 0.22, 0, 0.11, 0, 0x6b5566), tube(0.24, 0.28, 0.4, 0, 0.36, 0, STEEL)]));
    turn.add(
      merged([
        box(0.12, 0.3, 1.5, -0.56, 0.66, 0.1, WOOD),
        box(0.12, 0.3, 1.5, 0.56, 0.66, 0.1, WOOD),
        box(1.2, 0.16, 0.2, 0, 0.6, -0.56, WOOD),
      ]),
    );
    arm.position.y = 0.76;
    arm.add(pinMesh());
  } else {
    root.add(
      merged([
        tube(0.6, 0.5, 0.5, 0, 0.25, 0, 0x8fbf6a),
        tube(0.52, 0.52, 0.06, 0, 0.5, 0, 0xf4f0b8),
        tube(0.05, 0.05, 0.2, 0, 0.62, 0, INK),
      ]),
    );
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.15, 0.46, 7),
      new THREE.MeshBasicMaterial({ color: 0xffb03a }),
    );
    flame.position.y = 0.92;
    arm.add(flame);
  }
  // One gold stud for the basic upgrade, two or three for the finals, which also stand a bit bigger.
  for (let i = 0; i < tier; i++) root.add(ball(0.13, (i - (tier - 1) / 2) * 0.34, 0.16, 0.8, YELLOW));
  if (tier >= 2) root.scale.setScalar(1.14);
  root.traverse((o) => {
    if (o instanceof THREE.Mesh && !(o.material as THREE.Material).transparent) o.castShadow = true;
  });
  return { root, turn, arm };
}
