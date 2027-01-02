import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { BODY_RIG_GLB_B64 } from './bodyRigData';
import { QUEEN_RIG_GLB_B64 } from './queenRigData';
import type { PlayerRig } from './models';

function b64ToBuffer(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

function parseGlb(b64: string): Promise<THREE.Group> {
  return new Promise((resolve, reject) => {
    new GLTFLoader().parse(b64ToBuffer(b64), '', (g) => resolve(g.scene), reject);
  });
}

/** UV triplanar simple (para que las texturas de piel/tela del juego se vean en la malla sin UV). */
function addUVs(geo: THREE.BufferGeometry, scale = 2.2) {
  if (geo.getAttribute('uv')) return;
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const nor = geo.getAttribute('normal') as THREE.BufferAttribute;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const useX = Math.abs(nor.getX(i)) > Math.abs(nor.getZ(i));
    uv[i * 2] = (useX ? pos.getZ(i) : pos.getX(i)) * scale;
    uv[i * 2 + 1] = pos.getY(i) * scale;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

const q1 = new THREE.Quaternion();
const e1 = new THREE.Euler();

/**
 * Recorte exacto de prendas por fragmento (dobladillos, mangas, cuello) usando la posición en reposo del vértice.
 * aClip = (valor1, valor2, 0, tipo): 1 camisa (dobladillo, largo de manga) · 2 pantalón (dobladillo) · 3 calzado (altura) · 4 pelo.
 * Los materiales sin el atributo (capucha, accesorios) tienen tipo 0 y no se recortan.
 */
function patchClip(mat: THREE.Material) {
  if (mat.userData.clipPatched) return;
  mat.userData.clipPatched = true;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    prev?.call(mat, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'attribute vec4 aClip;\nvarying vec3 vRest;\nvarying vec4 vClip;\nvoid main() {')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position; vClip = aClip;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'varying vec3 vRest;\nvarying vec4 vClip;\nvoid main() {')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      {
        float cax = abs(vRest.x); float cy = vRest.y; float cz = vRest.z;
        bool carm = (cax > 0.215 && cy > 0.6 && cy < 1.5);
        float ct = vClip.w;
        if (ct > 0.5 && ct < 1.5) {
          float ctop = 1.44 + min(0.2, max(0.0, (cax - 0.06) * 1.6));
          if (carm) { if (cy < vClip.y) discard; }
          else if (cy < vClip.x || cy > ctop) discard;
        } else if (ct > 1.5 && ct < 2.5) {
          if ((cax > 0.26 && cy > 0.55) || (cax > 0.215 && cy > 0.6)) discard;
          if (cy > 0.98 || cy < vClip.x) discard;
        } else if (ct > 2.5 && ct < 3.5) {
          if (cy > vClip.x || cax > 0.3) discard;
        } else if (ct > 3.5) {
          if (!(cy > 1.775 || (cy > 1.64 && cz < -0.045))) discard;
        }
      }`);
  };
  mat.customProgramCacheKey = () => 'clipPatched';
  mat.needsUpdate = true;
}

// Grosor de cada peinado sobre el cráneo (metros, siguiendo la normal de la malla).
const HAIR_OFFSET: Record<string, number> = {
  short: 0.014, buzz: 0.005, bald: 0, pompadour: 0.02, long: 0.03, mohawk: 0.012, fade: 0.01, crew: 0.011, undercut: 0.014,
  curly: 0.035, afro: 0.07, braids: 0.026, sidepart: 0.016, slickback: 0.016, mullet: 0.026, bun: 0.014,
};

type Shell = { mesh: THREE.SkinnedMesh; geo: THREE.BufferGeometry; base: Float32Array };

/**
 * Cuerpo masculino con esqueleto real (SkinnedMesh) para el jugador.
 * Las animaciones existentes mueven los pivotes del rig clásico; cada fotograma se copian a los huesos.
 * La ropa son "cascarones" de la misma malla, ligeramente inflados, que comparten el esqueleto:
 * se deforman con el cuerpo y cambian de largo/grosor según la prenda equipada.
 */
export async function attachRiggedBody(rig: PlayerRig): Promise<void> {
  const scene = await parseGlb(BODY_RIG_GLB_B64);
  const bones: Record<string, THREE.Bone> = {};
  const meshes: THREE.SkinnedMesh[] = [];
  scene.traverse((o) => {
    if ((o as THREE.Bone).isBone) bones[o.name] = o as THREE.Bone;
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh);
  });
  const template = meshes[0];
  addUVs(template.geometry);
  const pos0 = template.geometry.getAttribute('position') as THREE.BufferAttribute;
  const nor0 = template.geometry.getAttribute('normal') as THREE.BufferAttribute;
  const uv = template.geometry.getAttribute('uv') as THREE.BufferAttribute;
  const skinIndex = template.geometry.getAttribute('skinIndex');
  const skinWeight = template.geometry.getAttribute('skinWeight');
  // Une los índices de las 5 regiones originales: todas las caras del cuerpo.
  const allIdx: number[] = [];
  for (const m of meshes) {
    const ix = m.geometry.getIndex()!;
    for (let i = 0; i < ix.count; i++) allIdx.push(ix.getX(i));
  }
  const faces = new Uint32Array(allIdx);
  const nFaces = faces.length / 3;
  const skeleton = template.skeleton;
  const bindMatrix = template.bindMatrix.clone();
  const parent = template.parent!;
  for (const m of meshes) parent.remove(m);

  const mkMesh = (material: THREE.Material, ownPositions: boolean): Shell => {
    patchClip(material);
    const geo = new THREE.BufferGeometry();
    const base = new Float32Array(pos0.array as ArrayLike<number>);
    geo.setAttribute('position', ownPositions ? new THREE.BufferAttribute(new Float32Array(base), 3) : pos0);
    geo.setAttribute('normal', nor0);
    geo.setAttribute('uv', uv);
    geo.setAttribute('skinIndex', skinIndex);
    geo.setAttribute('skinWeight', skinWeight);
    geo.setAttribute('aClip', new THREE.BufferAttribute(new Float32Array(pos0.count * 4), 4));
    geo.setIndex(new THREE.BufferAttribute(new Uint32Array(0), 1));
    const mesh = new THREE.SkinnedMesh(geo, material);
    mesh.bind(skeleton, bindMatrix);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return { mesh, geo, base };
  };
  const skinBody = mkMesh(rig.skinMaterial, false);
  skinBody.geo.setIndex(new THREE.BufferAttribute(faces, 1));
  const shirt = mkMesh(rig.outfitMaterials.jacket, true);
  const pants = mkMesh(rig.outfitMaterials.pants, true);
  const shoes = mkMesh(rig.outfitMaterials.shoes, true);
  const hair = mkMesh(rig.hairMaterial, true);

  // La prenda toma las caras que tocan su zona (superconjunto) y el shader recorta el borde exacto.
  const vcx = new Float32Array(pos0.count), vcy = new Float32Array(pos0.count);
  for (let i = 0; i < pos0.count; i++) { vcx[i] = Math.abs(pos0.getX(i)); vcy[i] = pos0.getY(i); }
  const fill = (sh: Shell, pick: (cx: number, cy: number) => boolean, offset: number, clip: [number, number, number] = [0, 0, 0]) => {
    const ok = new Uint8Array(pos0.count);
    for (let i = 0; i < pos0.count; i++) ok[i] = pick(vcx[i], vcy[i]) ? 1 : 0;
    const idx: number[] = [];
    for (let f = 0; f < nFaces; f++) {
      const a = faces[f * 3], b = faces[f * 3 + 1], c = faces[f * 3 + 2];
      if (ok[a] + ok[b] + ok[c] >= 1) idx.push(a, b, c);
    }
    sh.geo.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
    sh.mesh.visible = idx.length > 0;
    const cl = sh.geo.getAttribute('aClip') as THREE.BufferAttribute;
    for (let i = 0; i < pos0.count; i++) cl.setXYZW(i, clip[0], clip[1], 0, clip[2]);
    cl.needsUpdate = true;
    const p = sh.geo.getAttribute('position') as THREE.BufferAttribute;
    const arr = p.array as Float32Array;
    for (let i = 0; i < pos0.count; i++) {
      arr[i * 3] = sh.base[i * 3] + nor0.getX(i) * offset;
      arr[i * 3 + 1] = sh.base[i * 3 + 1] + nor0.getY(i) * offset;
      arr[i * 3 + 2] = sh.base[i * 3 + 2] + nor0.getZ(i) * offset;
    }
    p.needsUpdate = true;
  };

  const holder = new THREE.Group();
  holder.name = 'rigged-body';
  holder.scale.setScalar(0.985);
  holder.add(scene);
  rig.group.add(holder);
  // La cabeza clásica es más grande que la real: se reduce y se sube para que gorras, lentes y barba calcen.
  rig.headGroup.scale.setScalar(0.75);
  rig.headGroup.position.set(0, 1.575, 0.02);

  let hidden: THREE.Object3D[] = [];
  const bodyMats = new Set<THREE.Material>([
    rig.skinMaterial, rig.outfitMaterials.jacket, rig.outfitMaterials.pants, rig.outfitMaterials.shoes,
  ]);
  const primitives: THREE.Mesh[] = [];
  rig.group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (o as THREE.SkinnedMesh).isSkinnedMesh) return;
    for (let a: THREE.Object3D | null = o; a; a = a.parent) if (a === holder) return;
    const mat = m.material as THREE.Material;
    if (m.geometry.type === 'TorusGeometry' && mat === rig.outfitMaterials.jacket) return; // capucha
    const hex = (mat as THREE.MeshStandardMaterial).color?.getHex?.();
    const isTee = hex === 0x252b30;
    const isEye = m.geometry.type === 'SphereGeometry' && (hex === 0xf5eee5 || hex === 0x35251b || hex === 0x090909);
    if (isTee || isEye || bodyMats.has(mat)) primitives.push(m);
  });
  if (rig.mouth) primitives.push(rig.mouth);
  if (rig.brows) primitives.push(...rig.brows);

  let packFitted = false;
  rig.refreshOutfit = (info) => {
    if (!packFitted && info.backpack.length) {
      packFitted = true;
      for (const b of info.backpack) { b.scale.multiplyScalar(0.82); b.position.z += 0.035; }
    }
    hidden = [...primitives, ...info.hide];
    const { torso, legs, shoes: shoeItem, hair: hairItem } = info;
    // Camisa / chaqueta
    const bare = !!torso.bare;
    const sleeves = torso.sleeves ?? 'long';
    const hem = torso.loose ? 0.87 : torso.lapel ? 0.84 : 0.97;
    const sleeveY = sleeves === 'long' ? 0.9 : sleeves === 'short' ? 1.25 : 9;
    const shirtOff = torso.lapel ? 0.02 : torso.loose ? 0.03 : 0.01;
    if (bare) fill(shirt, () => false, 0);
    else fill(shirt, (_cx, cy) => cy > Math.min(hem, sleeveY) - 0.03 && cy < 1.62, shirtOff, [hem, sleeveY, 1]);
    // Pantalón / short
    const shorts = !!legs.shorts;
    const shortHem = 0.97 - (legs.shortLen ?? 0.55) * 0.62;
    const loosePants = legs.id.includes('cargo') || legs.id.includes('jogger');
    const pantsHem = shorts ? shortHem : 0.07;
    fill(pants, (_cx, cy) => cy < 1.0 && cy > pantsHem - 0.03, shorts ? 0.02 : loosePants ? 0.022 : 0.011, [pantsHem, 0, 2]);
    // Calzado
    const style = shoeItem.shoeStyle ?? 'sneaker';
    const top = style === 'boot' ? 0.3 : style === 'high' ? 0.17 : style === 'sandal' ? 0.03 : 0.095;
    fill(shoes, (cx, cy) => cy < top + 0.03 && cx < 0.3, style === 'boot' ? 0.02 : style === 'dress' ? 0.009 : 0.014, [top, 0, 3]);
    // Pelo
    const hs = hairItem.hairStyle ?? 'short';
    if (hs === 'bald') fill(hair, () => false, 0);
    else fill(hair, (_cx, cy) => cy > 1.6, HAIR_OFFSET[hs] ?? 0.014, [0, 0, 4]);
  };

  const comp = (z: number) => new THREE.Quaternion().setFromEuler(e1.set(0, 0, z));
  const armCompL = comp(-0.31), armCompR = comp(0.31);
  const legCompL = comp(-0.137), legCompR = comp(0.137);
  const setFrom = (bone: THREE.Bone | undefined, src: THREE.Object3D | undefined, c?: THREE.Quaternion) => {
    if (!bone || !src) return;
    q1.setFromEuler(src.rotation);
    if (c) q1.multiply(c);
    bone.quaternion.copy(q1);
  };
  rig.syncBody = () => {
    for (const h of hidden) h.visible = false;
    // Game "left" (x<0) = hueso _R; game "right" (x>0) = hueso _L.
    const bp = rig.bodyPivot;
    for (const [name, k] of [['spine1', 0.3], ['spine2', 0.35], ['chest', 0.35]] as const) {
      const b = bones[name];
      if (b) b.quaternion.setFromEuler(e1.set(bp.rotation.x * k, bp.rotation.y * k, bp.rotation.z * k));
    }
    setFrom(bones.head, rig.headGroup);
    setFrom(bones.upperarm_R, rig.leftArmPivot, armCompR);
    setFrom(bones.upperarm_L, rig.rightArmPivot, armCompL);
    setFrom(bones.forearm_R, rig.leftElbow);
    setFrom(bones.forearm_L, rig.rightElbow);
    setFrom(bones.hand_R, rig.leftWrist);
    setFrom(bones.hand_L, rig.rightWrist);
    setFrom(bones.thigh_R, rig.leftLegPivot, legCompR);
    setFrom(bones.thigh_L, rig.rightLegPivot, legCompL);
    setFrom(bones.shin_R, rig.leftKnee);
    setFrom(bones.shin_L, rig.rightKnee);
    setFrom(bones.foot_R, rig.leftAnkle);
    setFrom(bones.foot_L, rig.rightAnkle);
    setFrom(bones.toe_R, rig.leftToe);
    setFrom(bones.toe_L, rig.rightToe);
  };
  rig.bodyReady = true;
}

/** Figura coronada con esqueleto: respiración, balanceo y giro lento de cabeza. Devuelve el grupo cuando carga. */
export async function createRiggedQueen(): Promise<{ group: THREE.Group; update: (t: number) => void }> {
  const scene = await parseGlb(QUEEN_RIG_GLB_B64);
  const bones: Record<string, THREE.Bone> = {};
  scene.traverse((o) => {
    if ((o as THREE.Bone).isBone) bones[o.name] = o as THREE.Bone;
    const m = o as THREE.SkinnedMesh;
    if (m.isSkinnedMesh) {
      m.material = new THREE.MeshStandardMaterial({ color: 0x8d6f33, roughness: 0.45, metalness: 0.35 });
      m.frustumCulled = false;
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
  const group = new THREE.Group();
  group.add(scene);
  const update = (t: number) => {
    const br = Math.sin(t * 1.6);
    bones.spine2?.rotation.set(0.012 * br, 0.04 * Math.sin(t * 0.35), 0.01 * Math.sin(t * 0.5));
    bones.chest?.rotation.set(0.01 * br, 0, 0);
    bones.head?.rotation.set(0.03 * Math.sin(t * 0.5), 0.5 * Math.sin(t * 0.22), 0.02 * Math.sin(t * 0.31));
    bones.upperarm_L?.rotation.set(0.02 * br, 0, 0);
    bones.upperarm_R?.rotation.set(-0.02 * br, 0, 0);
  };
  return { group, update };
}
