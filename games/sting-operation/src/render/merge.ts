import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Bakes the position and colour of plain meshes into one, so that they cost one draw call between them. */
export function merged(parts: readonly THREE.Mesh[], shadows = true): THREE.Mesh {
  const baked = parts.map((p) => {
    p.updateMatrix();
    const g = (p.geometry.index ? p.geometry.toNonIndexed() : p.geometry.clone()).applyMatrix4(p.matrix);
    g.deleteAttribute('uv');
    const { color } = p.material as THREE.MeshLambertMaterial;
    const n = g.getAttribute('position').count;
    const colours = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) colours.set([color.r, color.g, color.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    p.geometry.dispose();
    return g;
  });
  const mesh = new THREE.Mesh(mergeGeometries(baked), new THREE.MeshLambertMaterial({ vertexColors: true }));
  for (const g of baked) g.dispose();
  mesh.castShadow = shadows;
  mesh.receiveShadow = shadows;
  return mesh;
}
