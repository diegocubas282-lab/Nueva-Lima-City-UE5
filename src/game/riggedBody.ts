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
const q2 = new THREE.Quaternion();
const e1 = new THREE.Euler();

/**
 * Cuerpo masculino con esqueleto real (SkinnedMesh) para el jugador.
 * Las animaciones existentes mueven los pivotes del rig clásico; cada fotograma se copian a los huesos.
 * Usa los mismos materiales de ropa/piel del rig, así el vestuario sigue cambiando de color.
 */
export async function attachRiggedBody(rig: PlayerRig): Promise<void> {
  const scene = await parseGlb(BODY_RIG_GLB_B64);
  const mats: Record<string, THREE.Material> = {
    skin: rig.skinMaterial, shirt: rig.outfitMaterials.jacket, pants: rig.outfitMaterials.pants,
    shoes: rig.outfitMaterials.shoes, hair: rig.hairMaterial,
  };
  const bones: Record<string, THREE.Bone> = {};
  scene.traverse((o) => {
    if ((o as THREE.Bone).isBone) bones[o.name] = o as THREE.Bone;
    const m = o as THREE.SkinnedMesh;
    if (m.isSkinnedMesh) {
      addUVs(m.geometry);
      m.material = mats[(m.material as THREE.Material).name] ?? rig.skinMaterial;
      m.frustumCulled = false;
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
  // Oculta las piezas primitivas del cuerpo (torso, cabeza, miembros); conserva armas, mochila y capucha.
  const bodyMats = new Set<THREE.Material>([
    rig.skinMaterial, rig.hairMaterial, rig.outfitMaterials.jacket, rig.outfitMaterials.pants, rig.outfitMaterials.shoes,
  ]);
  const holder = new THREE.Group();
  holder.name = 'rigged-body';
  holder.scale.setScalar(0.985);
  holder.add(scene);
  rig.group.add(holder);
  rig.group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (o as THREE.SkinnedMesh).isSkinnedMesh) return;
    let p: THREE.Object3D | null = o;
    while (p) { if (p === holder) return; p = p.parent; }
    const mat = m.material as THREE.Material;
    // Cabeza completa (ojos, cejas, pelo, lentes, casco) y todo lo que use materiales del cuerpo.
    let inHead = false;
    for (let a: THREE.Object3D | null = o; a; a = a.parent) { if (a === rig.headGroup) { inHead = true; break; } }
    if (o.name === 'riderHelmet' || (o.parent && o.parent.name === 'riderHelmet')) return;
    const isTee = (mat as THREE.MeshStandardMaterial).color?.getHex?.() === 0x252b30;
    if (inHead || isTee || bodyMats.has(mat) || m === rig.torso) m.visible = false;
  });
  // Casco: sigue funcionando dentro de headGroup (visibilidad propia).
  const hide = (obj: THREE.Object3D | undefined) => obj && (obj.visible = false);
  void hide;

  const R = THREE.MathUtils;
  void R;
  const comp = (z: number) => q2.setFromEuler(e1.set(0, 0, z)).clone();
  const armCompL = comp(-0.31), armCompR = comp(0.31);
  const legCompL = comp(-0.137), legCompR = comp(0.137);
  const setFrom = (bone: THREE.Bone | undefined, src: THREE.Object3D | undefined, c?: THREE.Quaternion) => {
    if (!bone || !src) return;
    q1.setFromEuler(src.rotation);
    if (c) q1.multiply(c);
    bone.quaternion.copy(q1);
  };
  const sg = rig.group;
  void sg;
  (rig as PlayerRig & { syncBody?: () => void }).syncBody = () => {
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
  (rig as PlayerRig & { bodyReady?: boolean }).bodyReady = true;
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
