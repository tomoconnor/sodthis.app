import {
  BoxGeometry,
  BufferAttribute,
  type BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshLambertMaterial,
  SphereGeometry,
  type ColorRepresentation,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function part(g: BufferGeometry, color: ColorRepresentation, x = 0, y = 0, z = 0): BufferGeometry {
  const p = g.index ? g.toNonIndexed() : g;
  p.translate(x, y, z);
  const c = new Color(color);
  const n = p.getAttribute('position').count;
  const rgb = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(rgb, i * 3);
  p.setAttribute('color', new BufferAttribute(rgb, 3));
  p.deleteAttribute('uv');
  return p;
}

function build(parts: BufferGeometry[]): BufferGeometry {
  const g = mergeGeometries(parts);
  g.computeVertexNormals(); // unshared vertices, so this gives flat shading
  return g;
}

export const flat = () => new MeshLambertMaterial({ vertexColors: true });

/** Blue: a broad-shouldered banker in a round bowler hat. Origin at the feet. */
export function bankerGeometry(): BufferGeometry {
  return build([
    part(new CylinderGeometry(0.2, 0.13, 0.42, 6), '#2f6bff', 0, 0.23, 0),
    part(new BoxGeometry(0.2, 0.16, 0.18), '#f3cda6', 0, 0.5, 0),
    part(new CylinderGeometry(0.24, 0.24, 0.035, 8), '#17358f', 0, 0.59, 0),
    part(new SphereGeometry(0.16, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2), '#2450c8', 0, 0.6, 0),
  ]);
}

/** Red: a squat gnome under a tall pointed hat. */
export function gnomeGeometry(): BufferGeometry {
  return build([
    part(new ConeGeometry(0.24, 0.42, 5), '#8f1420', 0, 0.21, 0),
    part(new BoxGeometry(0.2, 0.12, 0.14), '#f0b48c', 0, 0.38, 0.03),
    part(new ConeGeometry(0.2, 0.55, 5), '#f0302f', 0, 0.7, 0),
  ]);
}

/** One hedge cell: clipped sides under a lumpy top. Unit footprint and height. */
export function tuftGeometry(): BufferGeometry {
  return build([
    part(new BoxGeometry(1, 0.86, 1), '#2f7a36', 0, 0.43, 0),
    part(new IcosahedronGeometry(0.62, 0), '#4ba046', 0, 0.62, 0),
  ]);
}

export interface CannonModel {
  root: Group;
  barrel: Mesh;
}

export function cannonModel(): CannonModel {
  const root = new Group();
  const material = flat();
  const wheel = (x: number) => {
    const g = new CylinderGeometry(0.5, 0.5, 0.2, 10);
    g.rotateZ(Math.PI / 2);
    return part(g, '#8a5a2b', x, 0.5, 0.15);
  };
  root.add(
    new Mesh(
      build([wheel(-0.62), wheel(0.62), part(new BoxGeometry(0.9, 0.3, 1.5), '#a9713a', 0, 0.5, 0.35)]),
      material,
    ),
  );
  const tube = new CylinderGeometry(0.34, 0.46, 1.9, 10);
  const band = new CylinderGeometry(0.42, 0.42, 0.2, 10);
  band.translate(0, 0.85, 0);
  const cap = new SphereGeometry(0.46, 10, 4);
  cap.translate(0, -0.95, 0);
  const barrel = new Mesh(build([part(tube, '#c79a3a'), part(band, '#2f6bff'), part(cap, '#a97f2a')]), material);
  barrel.rotation.x = -Math.PI / 2 + 0.35;
  barrel.position.set(0, 0.95, -0.1);
  root.add(barrel);
  return { root, barrel };
}

export function railGeometry(w: number, h: number): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const long = Math.max(w, h);
  const along = h >= w;
  const posts = Math.max(2, Math.round(long / 1) + 1);
  for (let i = 0; i < posts; i++) {
    const t = (i / (posts - 1) - 0.5) * (long - 0.3);
    const end = i === 0 || i === posts - 1;
    const s = end ? 0.42 : 0.2;
    const tall = end ? 1.25 : 0.85;
    parts.push(part(new BoxGeometry(s, tall, s), end ? '#5b6470' : '#8b949e', along ? 0 : t, tall / 2, along ? t : 0));
  }
  const bar = (y: number, s: number) =>
    part(new BoxGeometry(along ? s : long, 0.12, along ? long : s), '#6f7884', 0, y, 0);
  parts.push(bar(0.9, 0.32), bar(0.12, 0.4));
  return build(parts);
}
