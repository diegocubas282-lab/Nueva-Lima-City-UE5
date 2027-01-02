import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MUSTANG_GLB_B64 } from './mustangData';

export interface MustangPart {
  /** body_paint, body_glass, body_trim, body_chrome, body_light, body_plate | wheel_XX__mat */
  mat: string;
  geo: THREE.BufferGeometry;
  wheel?: 'LF' | 'RF' | 'LR' | 'RR';
  center?: THREE.Vector3;
}

let cache: MustangPart[] | null = null;

/** Lector GLB mínimo y síncrono (solo posiciones + índices + traslación de nodo). */
export function getMustangParts(): MustangPart[] {
  if (cache) return cache;
  const bin = atob(MUSTANG_GLB_B64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const dv = new DataView(bytes.buffer);
  const jsonLen = dv.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLen)));
  const binStart = 20 + jsonLen + 8;
  const view = (accIdx: number) => {
    const acc = json.accessors[accIdx];
    const bv = json.bufferViews[acc.bufferView];
    const off = binStart + (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0);
    return { acc, off };
  };
  const parts: MustangPart[] = [];
  for (const node of json.nodes) {
    const prim = json.meshes[node.mesh].primitives[0];
    const p = view(prim.attributes.POSITION);
    const ix = view(prim.indices);
    const pos = new Float32Array(p.acc.count * 3);
    for (let i = 0; i < pos.length; i++) pos[i] = dv.getFloat32(p.off + i * 4, true);
    const idx = new Uint32Array(ix.acc.count);
    for (let i = 0; i < idx.length; i++) idx[i] = dv.getUint32(ix.off + i * 4, true);
    let geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const name: string = node.name;
    if (name.startsWith('body_')) {
      const mat = name.slice(5);
      if (mat === 'paint') geo.computeVertexNormals();
      else geo = toCreasedNormals(geo, 0.6);
      geo.computeBoundingSphere();
      geo.computeBoundingBox();
      parts.push({ mat, geo });
    } else {
      const [w, mat] = name.replace('wheel_', '').split('__');
      geo = toCreasedNormals(geo, 0.7);
      geo.computeBoundingSphere();
      const t = (node.matrix as number[]) ?? [];
      parts.push({ mat, geo, wheel: w as MustangPart['wheel'], center: new THREE.Vector3(t[12], t[13], t[14]) });
    }
  }
  cache = parts;
  return parts;
}
