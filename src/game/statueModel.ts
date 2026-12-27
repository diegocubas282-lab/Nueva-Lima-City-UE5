import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { STATUE_GLB_B64 } from './statueData';

let cache: THREE.BufferGeometry | null = null;

/** Lee el GLB de la figura (posiciones + índices) de forma síncrona. Base en y=0, centrada, ~1.78 m de alto. */
export function getStatueGeometry(): THREE.BufferGeometry {
  if (cache) return cache;
  const bin = atob(STATUE_GLB_B64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const dv = new DataView(bytes.buffer);
  const jsonLen = dv.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLen)));
  const binStart = 20 + jsonLen + 8;
  const prim = json.meshes[0].primitives[0];
  const read = (idx: number) => {
    const acc = json.accessors[idx];
    const bv = json.bufferViews[acc.bufferView];
    return { acc, off: binStart + (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0) };
  };
  const p = read(prim.attributes.POSITION);
  const ix = read(prim.indices);
  const pos = new Float32Array(p.acc.count * 3);
  for (let i = 0; i < pos.length; i++) pos[i] = dv.getFloat32(p.off + i * 4, true);
  const idx = new Uint32Array(ix.acc.count);
  for (let i = 0; i < idx.length; i++) idx[i] = dv.getUint32(ix.off + i * 4, true);
  let geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo = toCreasedNormals(geo, 0.9);
  geo.computeBoundingSphere();
  cache = geo;
  return geo;
}
