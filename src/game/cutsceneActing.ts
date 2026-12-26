import * as THREE from 'three';
import { smoothNoise, easeInOut, lerpN } from './cinematicCamera';

/** Adaptador común para el rig del jugador y los modelos de NPC. */
export interface Actor {
  root: THREE.Object3D;
  head: THREE.Object3D;
  lArm: THREE.Object3D; rArm: THREE.Object3D;
  lElbow: THREE.Object3D; rElbow: THREE.Object3D;
  lLeg: THREE.Object3D; rLeg: THREE.Object3D;
  lKnee: THREE.Object3D; rKnee: THREE.Object3D;
  lAnkle: THREE.Object3D; rAnkle: THREE.Object3D;
  mouth?: THREE.Object3D;
  brows?: THREE.Object3D[];
  eyes?: THREE.Object3D[];
  /** Pivote del torso para respiración/inclinación (si existe); si no, se usa root. */
  body?: THREE.Object3D;
  seed: number;
}

export type ActMode = 'speak' | 'listen';

const damp = THREE.MathUtils.damp;

/** Parseo de líneas de guion: «NOMBRE: «texto»» → hablante. */
export function parseSpeaker(line: string): { speaker: string; text: string } | null {
  const m = line.match(/^([^:]{2,48}):\s*«([\s\S]+)»\.?$/);
  return m ? { speaker: m[1].trim(), text: m[2].trim() } : null;
}
export const isPlayerName = (n: string) => /^diego$/i.test(n.trim());
/** Voces sin cuerpo en pantalla (piloto, radio, teléfono…). */
export const isOffscreenName = (n: string) => /^(voz|radio|locutor|megafon|altavoz)/i.test(n.trim());

/**
 * Actuación continua de una persona conversando. Todo con amortiguación: nada se teletransporta.
 * `energy` 0..1 escala los gestos (se calcula por línea para que no todo el mundo mueva igual las manos).
 */
export function actConversation(a: Actor, t: number, mode: ActMode, dt: number, energy = 0.7, lookAtYaw = 0) {
  const s = a.seed;
  const speaking = mode === 'speak';
  // Ritmo del habla: sílabas rápidas moduladas por frases con pausas.
  const phrase = Math.max(0, Math.sin(t * 2.3 + s) * 0.9 + Math.sin(t * 0.7 + s * 2) * 0.35 + 0.15);
  const syll = Math.abs(Math.sin(t * 11.5 + s * 3)) * 0.6 + Math.abs(Math.sin(t * 6.7 + s)) * 0.4;
  const talk = speaking ? Math.min(1, phrase) * syll : 0;
  const emphasis = speaking ? Math.pow(Math.max(0, Math.sin(t * 1.55 + s * 1.7)), 3) : 0;
  const nod = !speaking ? Math.pow(Math.max(0, Math.sin(t * 0.85 + s)), 8) : 0;

  if (a.mouth) a.mouth.scale.y = damp(a.mouth.scale.y, 0.55 + talk * 1.25, 18, dt);
  a.brows?.forEach((b, i) => {
    const side = i === 0 ? -1 : 1;
    b.rotation.z = damp(b.rotation.z, side * (0.05 + emphasis * 0.14 - (speaking ? 0 : 0.01)), 8, dt);
    b.position.y = damp(b.position.y, b.position.y, 8, dt);
  });
  a.eyes?.forEach((e) => {
    const blink = Math.pow(Math.max(0, Math.sin(t * 0.73 + s * 4.1)), 34);
    e.scale.y = damp(e.scale.y, 0.8 * (1 - blink * 0.92), 26, dt);
  });

  // Cabeza: mira al interlocutor, con microcabeceos al enfatizar y asentimientos al escuchar.
  const headYaw = lookAtYaw * 0.8 + smoothNoise(t * 0.5, s) * 0.06;
  a.head.rotation.y = damp(a.head.rotation.y, THREE.MathUtils.clamp(headYaw, -0.9, 0.9), 5, dt);
  a.head.rotation.x = damp(a.head.rotation.x, smoothNoise(t * 0.7, s + 3) * 0.04 + emphasis * 0.09 + nod * 0.14, 6, dt);
  a.head.rotation.z = damp(a.head.rotation.z, smoothNoise(t * 0.45, s + 5) * 0.05 * (speaking ? 1.4 : 0.6), 4, dt);

  // Torso: respiración, cambio de peso y leve inclinación hacia el otro al hablar.
  const body = a.body ?? a.root;
  const sway = smoothNoise(t * 0.4, s + 7) * 0.035;
  if (a.body) {
    a.body.position.y = damp(a.body.position.y, Math.sin(t * 2.1 + s) * 0.012, 6, dt);
    a.body.rotation.z = damp(a.body.rotation.z, sway, 4, dt);
    a.body.rotation.x = damp(a.body.rotation.x, (speaking ? 0.03 + emphasis * 0.04 : 0.0) + Math.sin(t * 2.1 + s) * 0.008, 4, dt);
  } else {
    body.rotation.z = damp(body.rotation.z, sway, 4, dt);
    body.rotation.x = damp(body.rotation.x, speaking ? 0.03 + emphasis * 0.035 : 0, 4, dt);
  }

  // Brazos: al hablar gesticulan con las manos (antebrazo flexionado, ritmo propio); al escuchar descansan.
  if (speaking) {
    const gR = 0.35 + energy * 0.5 * (0.55 + 0.45 * Math.sin(t * 1.3 + s));
    const beatR = Math.sin(t * 3.1 + s) * 0.22 * energy + emphasis * 0.35 * energy;
    const beatL = Math.sin(t * 2.6 + s * 2) * 0.16 * energy + emphasis * 0.2 * energy;
    a.rArm.rotation.x = damp(a.rArm.rotation.x, -gR - beatR * 0.5, 5, dt);
    a.rElbow.rotation.x = damp(a.rElbow.rotation.x, -0.9 - beatR, 6, dt);
    a.rArm.rotation.z = damp(a.rArm.rotation.z, -0.18 - emphasis * 0.12, 5, dt);
    const leftUp = Math.max(0, Math.sin(t * 0.9 + s * 3)) * energy;
    a.lArm.rotation.x = damp(a.lArm.rotation.x, -0.1 - leftUp * 0.5 - beatL * 0.4, 5, dt);
    a.lElbow.rotation.x = damp(a.lElbow.rotation.x, -0.25 - leftUp * 0.6 - beatL, 6, dt);
    a.lArm.rotation.z = damp(a.lArm.rotation.z, 0.1 + leftUp * 0.12, 5, dt);
  } else {
    a.rArm.rotation.x = damp(a.rArm.rotation.x, 0.05 + Math.sin(t * 1.2 + s) * 0.02, 4, dt);
    a.lArm.rotation.x = damp(a.lArm.rotation.x, 0.05 - Math.sin(t * 1.2 + s) * 0.02, 4, dt);
    a.rElbow.rotation.x = damp(a.rElbow.rotation.x, -0.2, 4, dt);
    a.lElbow.rotation.x = damp(a.lElbow.rotation.x, -0.2, 4, dt);
    a.rArm.rotation.z = damp(a.rArm.rotation.z, -0.05, 4, dt);
    a.lArm.rotation.z = damp(a.lArm.rotation.z, 0.05, 4, dt);
  }
  // Piernas: apoyo alternado de peso (nunca rígidas).
  const shift = smoothNoise(t * 0.35, s + 11);
  a.lLeg.rotation.x = damp(a.lLeg.rotation.x, shift * 0.05, 3, dt);
  a.rLeg.rotation.x = damp(a.rLeg.rotation.x, -shift * 0.05, 3, dt);
  a.lKnee.rotation.x = damp(a.lKnee.rotation.x, Math.max(0, shift) * 0.12, 3, dt);
  a.rKnee.rotation.x = damp(a.rKnee.rotation.x, Math.max(0, -shift) * 0.12, 3, dt);
  a.lAnkle.rotation.x = damp(a.lAnkle.rotation.x, 0, 4, dt);
  a.rAnkle.rotation.x = damp(a.rAnkle.rotation.x, 0, 4, dt);
}

/** Gira `obj` hacia el punto (tx,tz) con amortiguación angular; devuelve el ángulo relativo cabeza-cuerpo. */
export function turnToward(obj: THREE.Object3D, tx: number, tz: number, dt: number, speed = 4): number {
  const want = Math.atan2(tx - obj.position.x, tz - obj.position.z);
  let diff = want - obj.rotation.y;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  obj.rotation.y += diff * (1 - Math.exp(-speed * dt));
  let rem = want - obj.rotation.y;
  while (rem > Math.PI) rem -= Math.PI * 2;
  while (rem < -Math.PI) rem += Math.PI * 2;
  return rem;
}

/** Planos de diálogo con interlocutores: campo/contracampo sobre el hombro, primer plano 3/4 y plano a dos. */
export type DialogueShot = 'ots' | 'closeup' | 'two';
export interface DialoguePose { x: number; y: number; z: number; lx: number; ly: number; lz: number; fov: number; roll: number }
export function dialoguePose(kind: DialogueShot, u: number, S: THREE.Vector3, L: THREE.Vector3, flip: number): DialoguePose {
  const e = easeInOut(u);
  let dx = S.x - L.x, dz = S.z - L.z; const len = Math.max(0.001, Math.hypot(dx, dz)); dx /= len; dz /= len;
  const rx = dz * flip, rz = -dx * flip;
  const head = 1.56;
  if (kind === 'ots') {
    const back = lerpN(1.35, 0.95, e);
    return { x: L.x - dx * back + rx * 0.62, y: L.y + 1.68, z: L.z - dz * back + rz * 0.62,
      lx: S.x - rx * 0.22, ly: S.y + head - 0.02, lz: S.z - rz * 0.22, fov: lerpN(36, 31, e), roll: 0.012 * flip };
  }
  if (kind === 'closeup') {
    const d = lerpN(3.0, 2.5, e);
    return { x: S.x - dx * d + rx * 0.95, y: S.y + lerpN(1.58, 1.62, e), z: S.z - dz * d + rz * 0.95,
      lx: S.x, ly: S.y + head, lz: S.z, fov: lerpN(32, 28, e), roll: 0 };
  }
  const mx = (S.x + L.x) / 2, mz = (S.z + L.z) / 2;
  const side = lerpN(5.8, 4.6, e);
  return { x: mx + rx * side - dx * 0.6, y: Math.min(S.y, L.y) + lerpN(1.45, 1.8, e), z: mz + rz * side - dz * 0.6,
    lx: mx, ly: Math.min(S.y, L.y) + 1.3, lz: mz, fov: 38, roll: 0 };
}
