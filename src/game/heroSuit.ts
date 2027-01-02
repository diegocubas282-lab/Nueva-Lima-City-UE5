import * as THREE from 'three';
import type { PlayerRig } from './models';

/** Versiones del traje del Vigía Nocturno. Todas son diseños propios (negro/azul), sin relación con otros personajes. */
export interface HeroSuit {
  id: string;
  name: string;
  jacket: number;   // torso y mangas
  pants: number;
  shoes: number;
  skin: number;     // manos, cuello y máscara
  accent: number;   // franjas, visor, emblema
  plate: number;    // placas, arnés, rodilleras
}

export const HERO_SUITS: HeroSuit[] = [
  { id: 'nocturno', name: 'Nocturno', jacket: 0x0c0f16, pants: 0x15337a, shoes: 0x0b0e14, skin: 0x0b0e14, accent: 0x38bdf8, plate: 0x1a202c },
  { id: 'medianoche', name: 'Medianoche', jacket: 0x16306f, pants: 0x0c0f16, shoes: 0x0c0f16, skin: 0x0c0f16, accent: 0x7dd3fc, plate: 0x0f172a },
  { id: 'sombra', name: 'Sombra', jacket: 0x07080c, pants: 0x0a0c12, shoes: 0x07080c, skin: 0x07080c, accent: 0x2563eb, plate: 0x12151d },
];

export interface HeroDetails {
  objects: THREE.Object3D[];
  accent: THREE.MeshStandardMaterial;
  plate: THREE.MeshStandardMaterial;
}

/**
 * Piezas físicas del traje (cinturón con bolsas, arnés, hombreras, guanteletes con lanzador de cable,
 * rodilleras, franjas laterales, cuello y casco). Van pegadas a los huesos del rig,
 * así se mueven con cualquier animación. Los colores salen de la versión de traje elegida.
 */
export function createHeroDetails(rig: PlayerRig): HeroDetails {
  const accent = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.7, roughness: 0.4 });
  const plate = new THREE.MeshStandardMaterial({ color: 0x1a202c, metalness: 0.45, roughness: 0.5 });
  const objects: THREE.Object3D[] = [];
  const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rot: [number, number, number] = [0, 0, 0], scale: [number, number, number] = [1, 1, 1]) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(...rot);
    m.scale.set(...scale);
    m.castShadow = true;
    parent.add(m);
    objects.push(m);
    return m;
  };
  const cyl = (r1: number, r2: number, h: number, seg = 16) => new THREE.CylinderGeometry(r1, r2, h, seg);
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

  // Cinturón y bolsas (cadera)
  add(rig.bodyPivot, cyl(0.2, 0.2, 0.06, 24), plate, 0, 0.9, 0, [0, 0, 0], [1.12, 1, 0.7]);
  add(rig.bodyPivot, box(0.06, 0.05, 0.02), accent, 0, 0.9, 0.158);
  for (const s of [-1, 1]) {
    add(rig.bodyPivot, box(0.07, 0.1, 0.06), plate, s * 0.235, 0.85, 0.03);
    add(rig.bodyPivot, box(0.072, 0.012, 0.062), accent, s * 0.235, 0.895, 0.03);
  }
  // Arnés en X sobre el pecho
  for (const s of [-1, 1]) {
    add(rig.bodyPivot, box(0.035, 0.5, 0.012), plate, s * 0.09, 1.16, 0.178, [0, 0, s * 0.3]);
  }
  // Hombreras, bandas de brazo, guanteletes con lanzador
  for (const [arm, elbow, wrist, s] of [
    [rig.leftArmPivot, rig.leftElbow, rig.leftWrist, -1], [rig.rightArmPivot, rig.rightElbow, rig.rightWrist, 1],
  ] as const) {
    add(arm, new THREE.SphereGeometry(0.105, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), plate, s * 0.01, 0.015, 0, [0, 0, s * -0.35]);
    add(arm, cyl(0.072, 0.07, 0.04), accent, 0, -0.2, 0);
    add(elbow, cyl(0.064, 0.056, 0.14), plate, 0, -0.17, 0);
    add(elbow, cyl(0.067, 0.067, 0.016), accent, 0, -0.1, 0);
    add(elbow, box(0.05, 0.035, 0.1), plate, 0, -0.16, -0.062);     // lanzador de cable en el dorso
    add(elbow, box(0.02, 0.012, 0.05), accent, 0, -0.14, -0.1);
    void wrist;
  }
  // Piernas: franjas laterales, rodilleras, puños de bota
  for (const [leg, knee, ankle, s] of [
    [rig.leftLegPivot, rig.leftKnee, rig.leftAnkle, -1], [rig.rightLegPivot, rig.rightKnee, rig.rightAnkle, 1],
  ] as const) {
    add(leg, box(0.014, 0.33, 0.04), accent, s * 0.094, -0.19, 0);
    add(knee, box(0.014, 0.3, 0.036), accent, s * 0.072, -0.18, 0);
    add(knee, box(0.1, 0.085, 0.045), plate, 0, 0.0, 0.07);
    add(knee, box(0.09, 0.012, 0.047), accent, 0, 0.05, 0.07);
    add(ankle, cyl(0.072, 0.07, 0.035), accent, 0, 0.03, 0);
  }
  // Cuello y casco (cúpula integral, cresta, orejeras y ventilación trasera; el visor se pone desde el motor)
  add(rig.headGroup, new THREE.TorusGeometry(0.075, 0.02, 8, 20), plate, 0, -0.04, 0, [Math.PI / 2, 0, 0]);
  add(rig.headGroup, new THREE.SphereGeometry(1, 28, 18), plate, 0, 0.165, -0.004, [0, 0, 0], [0.148, 0.17, 0.158]);
  add(rig.headGroup, box(0.022, 0.03, 0.2), accent, 0, 0.335, -0.01);                 // cresta superior
  add(rig.headGroup, box(0.16, 0.012, 0.02), accent, 0, 0.082, 0.138, [0.25, 0, 0]);   // mentonera
  add(rig.headGroup, box(0.07, 0.025, 0.02), accent, 0, 0.2, -0.157);                  // ventilación trasera
  for (const s of [-1, 1]) {
    add(rig.headGroup, cyl(0.04, 0.04, 0.035, 14), plate, s * 0.147, 0.15, 0.0, [0, 0, Math.PI / 2]);
    add(rig.headGroup, cyl(0.026, 0.026, 0.04, 14), accent, s * 0.152, 0.15, 0.0, [0, 0, Math.PI / 2]);
  }
  for (const o of objects) o.visible = false;
  return { objects, accent, plate };
}
