import { getMustangParts } from './mustangModel';
import * as THREE from 'three';
import { createCarShellGeometry, createCarGreenhouseGeometry, createVanShellGeometry, createCarRoofGeometry, createTireGeometry, getPlateTexture, createHeadGeometry, createPalmGeometry, createFingerGeometry, createShoeHeelGeometry, createShoeToeGeometry } from './bodyParts';
import { ensureUVs, texturizeSkin, texturizeFabric, texturizeHair, texturizeLeather } from './characterTextures';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { NpcRole, PickupKind, VehicleEntity, VehicleType } from './types';
import { CATALOG, patternTexture, type WardrobeItem } from './wardrobe';

export interface PlayerRig {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  torso: THREE.Mesh;
  outfitMaterials: {
    jacket: THREE.MeshStandardMaterial;
    pants: THREE.MeshStandardMaterial;
    shoes: THREE.MeshStandardMaterial;
  };
  skinMaterial: THREE.MeshStandardMaterial;
  hairMaterial: THREE.MeshStandardMaterial;
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  weaponMount: THREE.Group;
  muzzleFlash: THREE.Mesh;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  /** Articulaciones: el codo flexiona con rotation.x negativa; la rodilla con positiva. */
  leftElbow: THREE.Group;
  rightElbow: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  leftAnkle: THREE.Group;
  rightAnkle: THREE.Group;
  /** Rasgos faciales (cinemáticas). */
  mouth?: THREE.Mesh;
  brows?: THREE.Mesh[];
  /** Manos y pies articulados: muñeca, dedos y punta del pie. */
  leftWrist?: THREE.Group; rightWrist?: THREE.Group;
  leftFingers?: THREE.Group; rightFingers?: THREE.Group;
  leftToe?: THREE.Group; rightToe?: THREE.Group;
  /** Visibilidad intercambiable entre el modelo humano y la armadura. */
  baseCharacterParts: THREE.Object3D[];
  ironManArmorParts: THREE.Object3D[];
  /** Cuerpo con esqueleto (SkinnedMesh): se llena al cargar el modelo. */
  syncBody?: () => void;
  refreshOutfit?: (info: import('./wardrobe').OutfitFit) => void;
  bodyReady?: boolean;
  /** Esqueleto real (THREE.Skeleton) de 16 huesos construido sobre las articulaciones del rig clásico. */
  skeleton?: THREE.Skeleton;
}

/**
 * Generates a smoothed, beveled box geometry with support loops & smooth vertex normals
 * (eliminates harsh blocky 90-degree silhouettes on vehicles, props, and equipment).
 */
function createBeveledBoxGeometry(
  width: number,
  height: number,
  depth: number,
  radius = 0.08,
  bevelSegments = 3
): THREE.ExtrudeGeometry {
  const r = Math.min(radius, width * 0.32, height * 0.32, depth * 0.32);
  const iw = Math.max(0.02, width - r * 2);
  const ih = Math.max(0.02, height - r * 2);
  const hw = iw / 2;
  const hh = ih / 2;

  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.02, depth - r * 2),
    bevelEnabled: true,
    bevelSegments,
    steps: 1,
    bevelSize: r,
    bevelThickness: r,
    curveSegments: 6,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}


/** Interpola un perfil [t, valor] con spline cúbica Hermite (sin mesetas entre claves). */
function profileAt(keys: Array<[number, number]>, t: number): number {
  const n = keys.length;
  if (t <= keys[0][0]) return keys[0][1];
  if (t >= keys[n - 1][0]) return keys[n - 1][1];
  let i = 1;
  while (i < n - 1 && t > keys[i][0]) i++;
  const [t0, v0] = keys[i - 1]; const [t1, v1] = keys[i];
  const tan = (j: number) => {
    const lo = Math.max(0, j - 1), hi = Math.min(n - 1, j + 1);
    return (keys[hi][1] - keys[lo][1]) / (keys[hi][0] - keys[lo][0]);
  };
  const dt = t1 - t0; const u = (t - t0) / dt;
  const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * v0 + (u3 - 2 * u2 + u) * dt * tan(i - 1) + (-2 * u3 + 3 * u2) * v1 + (u3 - u2) * dt * tan(i);
}

export interface TorsoShape {
  /** 0..1 desarrollo muscular (V, pectorales, abdominales). */
  muscle: number;
  /** 0..1 poca grasa = definición más visible. */
  lean: number;
  /** 0..1 volumen de barriga. */
  belly: number;
}
export const DEFAULT_TORSO_SHAPE: TorsoShape = { muscle: 0.62, lean: 0.8, belly: 0 };

const TORSO_RING = 32;
const TORSO_ROWS = 30;

function torsoSampler(w: number, h: number, d: number, shape: TorsoShape) {
  const mus = THREE.MathUtils.clamp(shape.muscle, 0, 1);
  const bel = THREE.MathUtils.clamp(shape.belly, 0, 1);
  const lean = THREE.MathUtils.clamp(shape.lean, 0, 1);
  const waist = 0.86 - 0.12 * mus * (0.5 + 0.5 * lean) + 0.16 * bel;
  const widthKeys: Array<[number, number]> = [[0, waist + 0.06], [0.18, waist], [0.42, 0.9 + 0.03 * mus + 0.07 * bel], [0.68, 0.93 + 0.07 * mus + 0.03 * bel], [0.84, 0.98 + 0.09 * mus], [0.93, 0.9 + 0.03 * mus], [1, 0.42]];
  const depthKeys: Array<[number, number]> = [[0, 0.88 + 0.12 * bel], [0.18, 0.84 + 0.26 * bel], [0.42, 0.9 + 0.1 * bel], [0.68, 0.95 + 0.06 * mus], [0.86, 0.94], [0.95, 0.8], [1, 0.52]];
  const pecAmp = 0.055 * THREE.MathUtils.smoothstep(mus, 0.12, 0.9);
  const absAmp = 0.022 * THREE.MathUtils.smoothstep(mus, 0.25, 0.8) * lean * (1 - THREE.MathUtils.smoothstep(bel, 0.05, 0.3));
  const grooveAmp = 0.02 * THREE.MathUtils.smoothstep(mus, 0.2, 0.7);
  const latAmp = 0.012 * mus;
  const g = (v: number, sg: number) => Math.exp(-(v * v) / (sg * sg));
  const hwAt = (t: number) => (w / 2) * profileAt(widthKeys, t);
  const point = (t: number, a: number): [number, number] => {
    const hw = hwAt(t);
    const hd = (d / 2) * profileAt(depthKeys, t);
    const c = Math.cos(a), sn = Math.sin(a);
    const x = Math.sign(c) * Math.pow(Math.abs(c), 0.78) * hw;
    let z = Math.sign(sn) * Math.pow(Math.abs(sn), 0.85) * hd;
    if (sn > 0.15) {
      const f = (sn - 0.15) / 0.85;
      const nx = x / (w / 2);
      z += pecAmp * g(Math.abs(nx) - 0.42, 0.26) * g(t - 0.74, 0.1) * f;
      z -= grooveAmp * g(nx, 0.07) * g(t - 0.74, 0.14) * f;
      const abMask = g(nx / 0.42, 1) * THREE.MathUtils.smoothstep(t, 0.08, 0.2) * (1 - THREE.MathUtils.smoothstep(t, 0.5, 0.58));
      z += absAmp * abMask * (0.5 + 0.5 * Math.cos((t * h) / 0.085 * Math.PI * 2)) * f;
      z -= absAmp * 0.8 * abMask * g(nx, 0.045) * f;
      z += bel * 0.07 * g(t - 0.2, 0.17) * g(nx, 0.8) * f;
    } else if (sn < -0.15) {
      z -= latAmp * g(t - 0.7, 0.16) * (-sn);
    }
    return [x, z];
  };
  return { point, hwAt };
}

function torsoPositions(w: number, h: number, d: number, shape: TorsoShape): number[] {
  const { point } = torsoSampler(w, h, d, shape);
  const pos: number[] = [];
  for (let r = 0; r <= TORSO_ROWS; r++) {
    const t = r / TORSO_ROWS;
    const y = (t - 0.5) * h;
    for (let k = 0; k < TORSO_RING; k++) {
      const [x, z] = point(t, (k / TORSO_RING) * Math.PI * 2);
      pos.push(x, y, z);
    }
  }
  return pos;
}

/** Profundidad (z local, sin escala) de la superficie del torso en (x, y relativos al centro); front=false para la espalda. */
export function torsoSurfaceZ(w: number, h: number, d: number, shape: TorsoShape, x: number, y: number, front: boolean): number {
  const { point, hwAt } = torsoSampler(w, h, d, shape);
  const t = THREE.MathUtils.clamp(y / h + 0.5, 0, 1);
  const u = THREE.MathUtils.clamp(x / hwAt(t), -1, 1);
  const c = Math.sign(u) * Math.pow(Math.abs(u), 1 / 0.78);
  const ang = Math.acos(THREE.MathUtils.clamp(c, -1, 1));
  return point(t, front ? ang : -ang)[1];
}

/**
 * Torso atlético en V: hombros y trapecios anchos, cintura estrecha, pectorales, línea central y abdominales marcados.
 * La forma depende de músculo / definición / barriga. Centrado en el origen; +z es el frente.
 */
export function createAthleticTorsoGeometry(w: number, h: number, d: number, shape: TorsoShape = DEFAULT_TORSO_SHAPE): THREE.BufferGeometry {
  const pos = torsoPositions(w, h, d, shape);
  const idx: number[] = [];
  const ring = TORSO_RING, rows = TORSO_ROWS;
  for (let r = 0; r < rows; r++) for (let k = 0; k < ring; k++) {
    const a = r * ring + k, b = r * ring + (k + 1) % ring, c = (r + 1) * ring + k, e = (r + 1) * ring + (k + 1) % ring;
    idx.push(a, b, c, b, e, c);
  }
  const bottomC = pos.length / 3; pos.push(0, -h / 2, 0);
  const topC = bottomC + 1; pos.push(0, h / 2, 0);
  for (let k = 0; k < ring; k++) {
    idx.push(bottomC, (k + 1) % ring, k);
    const o = rows * ring;
    idx.push(topC, o + k, o + (k + 1) % ring);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Actualiza en sitio (misma topología) la forma del torso cuando cambian músculo, grasa o definición. */
export function updateAthleticTorso(geo: THREE.BufferGeometry, w: number, h: number, d: number, shape: TorsoShape) {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const next = torsoPositions(w, h, d, shape);
  for (let i = 0; i < next.length / 3; i++) pos.setXYZ(i, next[i * 3], next[i * 3 + 1], next[i * 3 + 2]);
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
}

/** Contraste del perfil de un miembro: con poco músculo es casi un cilindro; con mucho se marcan bíceps/muslos/pantorrillas. */
export function limbProfileFor(profile: Array<[number, number]>, muscle: number): Array<[number, number]> {
  const mean = profile.reduce((acc, [, r]) => acc + r, 0) / profile.length;
  const k = 0.3 + 0.7 * THREE.MathUtils.clamp(muscle, 0, 1);
  return profile.map(([t, r]) => [t, mean + (r - mean) * k] as [number, number]);
}

/**
 * Miembro con musculatura: perfil de revolución (t=0 arriba → t=1 abajo, radios en metros) centrado en el origen.
 * Sirve para brazo (bíceps/antebrazo) y pierna (muslo/rodilla/pantorrilla).
 */
export interface LimbSegmentOpts {
  /** Tramo del perfil que cubre la malla (0 = arriba, 1 = abajo). */
  t0?: number; t1?: number;
  /** Extremo articulado: semiesfera del radio del perfil, centrada en la articulación (sin huecos al flexionar). */
  jointTop?: boolean; jointBottom?: boolean;
  /** Modulación anatómica de la sección (bíceps, cuádriceps, pantorrilla...). */
  anatomy?: LimbAnatomy;
}
export interface LimbAnatomy {
  all: (t: number) => number; front: (t: number) => number; back: (t: number) => number; side?: (t: number) => number;
  width?: number; depth?: number;
}
export function createMuscularLimbGeometry(length: number, profile: Array<[number, number]>, radial = 16, steps = 22, opts: LimbSegmentOpts = {}): THREE.BufferGeometry {
  const t0 = opts.t0 ?? 0, t1 = opts.t1 ?? 1;
  const seg = (t1 - t0) * length;
  const pts: THREE.Vector2[] = [];
  const rTop = profileAt(profile, t0), rBot = profileAt(profile, t1);
  if (opts.jointTop) {
    for (let k = 0; k <= 6; k++) { const a = (k / 6) * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(0.0001, rTop * Math.sin(a)), seg / 2 + rTop * Math.cos(a))); }
  } else {
    pts.push(new THREE.Vector2(0.0001, seg / 2));
    pts.push(new THREE.Vector2(rTop * 0.55, seg / 2 - 0.006));
  }
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    pts.push(new THREE.Vector2(profileAt(profile, t0 + f * (t1 - t0)), seg / 2 - f * seg));
  }
  if (opts.jointBottom) {
    for (let k = 0; k <= 6; k++) { const a = (k / 6) * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(0.0001, rBot * Math.cos(a)), -seg / 2 - rBot * Math.sin(a))); }
  } else {
    pts.push(new THREE.Vector2(rBot * 0.6, -seg / 2 - 0.004));
    pts.push(new THREE.Vector2(0.0001, -seg / 2 - 0.008));
  }
  pts.reverse(); // de abajo hacia arriba: las caras quedan hacia afuera
  const geo = new THREE.LatheGeometry(pts, radial);
  if (opts.anatomy) {
    // Sección no circular: bulto anterior/posterior según la anatomía del segmento (t global 0 arriba → 1 abajo).
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const g = (x: number, sg: number) => Math.exp(-(x * x) / (sg * sg));
    const m = opts.anatomy;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const rho = Math.hypot(x, z);
      if (rho < 1e-5) continue;
      const t = THREE.MathUtils.clamp(t0 + ((seg / 2 - y) / seg) * (t1 - t0), 0, 1);
      const dz = z / rho, dx = x / rho;
      const f = 1 + m.all(t) + m.front(t) * Math.max(0, dz) + m.back(t) * Math.max(0, -dz) + (m.side?.(t) ?? 0) * Math.abs(dx);
      pos.setXYZ(i, x * f * (m.width ?? 1), y, z * f * (m.depth ?? 1));
    }
    void g;
  }
  geo.computeVertexNormals();
  return geo;
}
const gA = (x: number, sg: number) => Math.exp(-(x * x) / (sg * sg));
const ANAT_ARM: LimbAnatomy = {
  all: (t) => 0.16 * gA(t, 0.17),
  front: (t) => 0.2 * gA(t - 0.4, 0.17),
  back: (t) => 0.16 * gA(t - 0.5, 0.2),
  side: (t) => 0.05 * gA(t - 0.15, 0.15),
  width: 0.96,
};
const ANAT_FOREARM: LimbAnatomy = {
  all: (t) => 0.05 * gA(t - 0.12, 0.18),
  front: (t) => 0.06 * gA(t - 0.2, 0.2),
  back: (t) => 0.1 * gA(t - 0.2, 0.2),
  width: 1.04, depth: 0.88,
};
const ANAT_THIGH: LimbAnatomy = {
  all: (t) => 0.12 * gA(t, 0.09),
  front: (t) => 0.2 * gA(t - 0.18, 0.15) + 0.05 * gA(t - 0.4, 0.1),
  back: (t) => 0.12 * gA(t - 0.07, 0.1) + 0.08 * gA(t - 0.3, 0.14),
  side: (t) => 0.05 * gA(t - 0.15, 0.18),
};
const ANAT_SHIN: LimbAnatomy = {
  all: () => 0,
  front: (t) => -0.12 * gA(t - 0.68, 0.14),
  back: (t) => 0.34 * gA(t - 0.64, 0.1) + 0.05 * gA(t - 0.75, 0.12),
  side: (t) => 0.06 * gA(t - 0.62, 0.1),
  width: 0.94,
};
/** Geometrías articuladas de un brazo (hombro→codo, codo→muñeca) y una pierna (cadera→rodilla, rodilla→tobillo). */
export const armUpperGeo = (mus: number) => createMuscularLimbGeometry(0.3, limbProfileFor(UPPER_ARM_PROFILE, mus), 20, 22, { jointBottom: true, anatomy: ANAT_ARM });
export const armLowerGeo = (mus: number) => createMuscularLimbGeometry(0.28, limbProfileFor(FOREARM_PROFILE, mus), 20, 22, { jointTop: true, anatomy: ANAT_FOREARM });
export const legUpperGeo = (mus: number) => createMuscularLimbGeometry(0.76, limbProfileFor(LEG_PROFILE, mus), 20, 18, { t0: 0, t1: 0.5, jointBottom: true, anatomy: ANAT_THIGH });
export const legLowerGeo = (mus: number) => createMuscularLimbGeometry(0.76, limbProfileFor(LEG_PROFILE, mus), 20, 18, { t0: 0.5, t1: 1, jointTop: true, anatomy: ANAT_SHIN });
export const ARM_PROFILE: Array<[number, number]> = [[0, 0.062], [0.16, 0.074], [0.34, 0.07], [0.5, 0.05], [0.62, 0.058], [0.8, 0.046], [1, 0.034]];
export const UPPER_ARM_PROFILE: Array<[number, number]> = [[0, 0.07], [0.3, 0.085], [0.65, 0.08], [1, 0.062]];
export const FOREARM_PROFILE: Array<[number, number]> = [[0, 0.062], [0.25, 0.066], [0.7, 0.048], [1, 0.036]];
export const LEG_PROFILE: Array<[number, number]> = [[0, 0.098], [0.18, 0.1], [0.4, 0.084], [0.5, 0.064], [0.64, 0.07], [0.82, 0.05], [1, 0.042]];

/**
 * Generates a sculpted automotive body shell from a 2D side silhouette (Y/Z) extruded along X
 * with rounded bevels for smooth fenders, hood slope, and cabin curves.
 */
function createSculptedCarBody(
  width: number,
  height: number,
  length: number,
  bevel = 0.09
): THREE.ExtrudeGeometry {
  const hl = length / 2 - bevel;
  const sideProfile = new THREE.Shape();
  sideProfile.moveTo(-hl, 0);
  sideProfile.lineTo(hl, 0);
  sideProfile.lineTo(hl, height * 0.62);
  sideProfile.quadraticCurveTo(hl * 0.88, height * 0.94, hl * 0.56, height);
  sideProfile.lineTo(-hl * 0.72, height);
  sideProfile.quadraticCurveTo(-hl * 0.96, height * 0.94, -hl, height * 0.68);
  sideProfile.closePath();

  const geo = new THREE.ExtrudeGeometry(sideProfile, {
    depth: Math.max(0.1, width - bevel * 2),
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel,
    curveSegments: 8,
  });
  geo.rotateY(Math.PI / 2);
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

function createSculptedCabin(width: number, height: number, length: number, bevel = 0.08): THREE.ExtrudeGeometry {
  const hl = length / 2 - bevel;
  const profile = new THREE.Shape();
  profile.moveTo(-hl, 0);
  profile.lineTo(hl, 0);
  // Sloped windshield + smooth roofline + fastback rear window
  profile.lineTo(hl * 0.52, height);
  profile.lineTo(-hl * 0.62, height);
  profile.closePath();

  const geo = new THREE.ExtrudeGeometry(profile, {
    depth: Math.max(0.1, width - bevel * 2),
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel,
  });
  geo.rotateY(Math.PI / 2);
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

export function createContactShadow(
  texture: THREE.CanvasTexture,
  width: number,
  depth: number,
  opacity = 0.55
): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    opacity,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.03;
  mesh.renderOrder = 1;
  return mesh;
}

/**
 * Metric Standardized Humanoid Rig: 1.80 m (180 cm) total height, feet at y = 0.00 m.
 * Smooth Capsule/Sphere organic anatomy with support bevels (no blocky box limbs).
 * Collision capsule equivalent: radius 0.36 m (36 cm), half-height 0.90 m (90 cm).
 */
export function createPlayerModel(contactShadowTex: THREE.CanvasTexture): PlayerRig {
  const group = new THREE.Group();
  group.add(createContactShadow(contactShadowTex, 0.92, 0.92, 0.52));

  const bodyPivot = new THREE.Bone() as unknown as THREE.Group;
  group.add(bodyPivot);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe0a578, roughness: 0.64 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x647078, roughness: 0.88, metalness: 0.0 });
  const innerTeeMat = new THREE.MeshStandardMaterial({ color: 0x252b30, roughness: 0.92 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x34495e, roughness: 0.9 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xd6d4cc, roughness: 0.82 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x181512, roughness: 0.82 });
  const shadeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.16, metalness: 0.78 });
  texturizeSkin(skinMat); texturizeFabric(jacketMat); texturizeFabric(innerTeeMat); texturizeFabric(pantsMat, true);
  texturizeLeather(shoeMat); texturizeHair(hairMat);

  // Sculpted Torso & Collar (smooth beveled chest + capsule shoulders)
  const torso = new THREE.Mesh(createAthleticTorsoGeometry(0.46, 0.56, 0.26, { muscle: 0.17, lean: 0.8, belly: 0 }), jacketMat);
  torso.position.y = 1.15;
  torso.castShadow = true;
  bodyPivot.add(torso);

  // Everyday Lima streetwear: compact hood and backpack silhouette.
  const hood = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.065, 8, 16, Math.PI), jacketMat);
  hood.position.set(0, 1.49, -0.105);
  hood.rotation.x = Math.PI / 2;
  hood.castShadow = true;
  bodyPivot.add(hood);
  const backpackMat = new THREE.MeshStandardMaterial({ color: 0x26343a, roughness: 0.94 });
  const backpack = new THREE.Mesh(createBeveledBoxGeometry(0.34, 0.43, 0.16, 0.055, 3), backpackMat);
  backpack.position.set(0, 1.18, -0.205);
  backpack.castShadow = true;
  bodyPivot.add(backpack);
  const backpackPocket = new THREE.Mesh(createBeveledBoxGeometry(0.23, 0.16, 0.035, 0.018, 2), backpackMat);
  backpackPocket.position.set(0, 1.08, -0.3);
  bodyPivot.add(backpackPocket);

  const tee = new THREE.Mesh(createBeveledBoxGeometry(0.18, 0.48, 0.275, 0.03, 2), innerTeeMat);
  tee.position.set(0, 1.18, 0.01);
  bodyPivot.add(tee);

  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.19, 0.07, 20),
    new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.46, metalness: 0.34 })
  );
  belt.scale.set(1.25, 1, 0.8);
  belt.position.y = 0.86;
  bodyPivot.add(belt);

  // Smooth Spherical Head + Jaw + Hair + Curved Sunglasses (top = 1.80 m)
  const headGroup = new THREE.Bone() as unknown as THREE.Group;
  headGroup.position.set(0, 1.46, 0);
  bodyPivot.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.092, 0.13, 20), skinMat);
  neck.position.y = 0.02;
  headGroup.add(neck);

  const head = new THREE.Mesh(createHeadGeometry({ rx: 0.127, ry: 0.149, rz: 0.135, eyeY: 0.011, eyeSpacing: 0.046, noseY: -0.025, mouthY: -0.075 }), skinMat);
  head.position.y = 0.165;
  head.castShadow = true;
  headGroup.add(head);

  // Casco de motociclista (solo visible al conducir moto)
  const helmet = new THREE.Group();
  helmet.name = 'riderHelmet';
  helmet.visible = false;
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 14), new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.28, metalness: 0.15 }));
  shell.scale.set(0.98, 1.04, 1.12);
  shell.position.set(0, 0.175, -0.015);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.08, metalness: 0.5 }));
  visor.scale.set(1.6, 0.6, 0.55);
  visor.position.set(0, 0.185, 0.125);
  helmet.add(shell, visor);
  headGroup.add(helmet);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.144, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.54),
    hairMat
  );
  hair.scale.set(0.95, 1.0, 1.02);
  hair.position.set(0, 0.185, -0.012);
  hair.rotation.x = -0.18;
  headGroup.add(hair);

  // Rasgos faciales del protagonista: ojos, cejas, nariz, boca y orejas.
  // Se conserva la personalización de tono de piel y cabello del menú.
  const playerEyeWhite = new THREE.MeshStandardMaterial({ color: 0xf5eee5, roughness: 0.42 });
  const playerIris = new THREE.MeshStandardMaterial({ color: 0x35251b, roughness: 0.35 });
  const playerPupil = new THREE.MeshBasicMaterial({ color: 0x090909 });
  const playerBrow = new THREE.MeshStandardMaterial({ color: 0x211a16, roughness: 0.88 });
  const playerMouth = new THREE.MeshStandardMaterial({ color: 0x78443b, roughness: 0.84 });
  const playerBrows: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.021, 24, 16), playerEyeWhite);
    eye.scale.set(1.08, 0.8, 0.48);
    eye.position.set(side * 0.046, 0.176, 0.116);
    headGroup.add(eye);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.010, 24, 16), playerIris);
    iris.position.set(side * 0.046, 0.176, 0.128);
    headGroup.add(iris);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 24, 16), playerPupil);
    pupil.position.set(side * 0.046, 0.176, 0.133);
    headGroup.add(pupil);
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.035, 3, 7), playerBrow);
    brow.position.set(side * 0.046, 0.207, 0.116);
    brow.rotation.z = side * -0.08;
    headGroup.add(brow);
    playerBrows.push(brow);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.026, 24, 16), skinMat);
    ear.scale.set(0.62, 1.0, 0.55);
    ear.position.set(side * 0.126, 0.165, 0);
    headGroup.add(ear);
  }
  const playerMouthMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.035, 3, 7).rotateZ(Math.PI / 2), playerMouth);
  playerMouthMesh.scale.set(1.0, 0.65, 0.45);
  playerMouthMesh.position.set(0, 0.09, 0.123);
  headGroup.add(playerMouthMesh);

  // Smooth Capsule Arms (shoulder at y = 1.40 m)
  const leftArmPivot = new THREE.Bone() as unknown as THREE.Group;
  leftArmPivot.position.set(-0.31, 1.4, 0);
  bodyPivot.add(leftArmPivot);

  const leftShoulder = new THREE.Mesh(new THREE.SphereGeometry(0.09, 24, 16), jacketMat);
  leftArmPivot.add(leftShoulder);

  const leftSleeve = new THREE.Mesh(armUpperGeo(0.17), jacketMat);
  leftSleeve.position.y = -0.14;
  leftSleeve.castShadow = true;
  leftArmPivot.add(leftSleeve);

  const leftElbow = new THREE.Bone() as unknown as THREE.Group;
  leftElbow.position.y = -0.29;
  leftArmPivot.add(leftElbow);
  const leftForearm = new THREE.Mesh(armLowerGeo(0.17), skinMat);
  leftForearm.position.y = -0.14;
  leftForearm.castShadow = true;
  leftElbow.add(leftForearm);


  const makeHand = (elbow: THREE.Group, side: -1 | 1) => {
    const wrist = new THREE.Bone() as unknown as THREE.Group;
    wrist.position.y = -0.285;
    elbow.add(wrist);
    const palm = new THREE.Mesh(createPalmGeometry(0.07, 0.082, 0.036), skinMat);
    palm.position.y = -0.042; palm.castShadow = true;
    wrist.add(palm);
    const fingers = new THREE.Group();
    fingers.position.set(0, -0.084, 0);
    fingers.rotation.x = -0.32;
    wrist.add(fingers);
    for (let f = 0; f < 4; f++) {
      const finger = new THREE.Mesh(createFingerGeometry(f === 1 || f === 2 ? 0.054 : 0.045, 0.009), skinMat);
      finger.position.set((f - 1.5) * 0.0175, -0.032, 0);
      fingers.add(finger);
    }
    const thumb = new THREE.Mesh(createFingerGeometry(0.042, 0.011), skinMat);
    thumb.position.set(side * -0.045, -0.042, 0.013);
    thumb.rotation.z = side * -0.35;
    wrist.add(thumb);
    return { wrist, fingers };
  };
  const leftHand = makeHand(leftElbow, -1);

  const rightArmPivot = new THREE.Bone() as unknown as THREE.Group;
  rightArmPivot.position.set(0.31, 1.4, 0);
  bodyPivot.add(rightArmPivot);

  const rightShoulder = new THREE.Mesh(new THREE.SphereGeometry(0.09, 24, 16), jacketMat);
  rightArmPivot.add(rightShoulder);

  const rightSleeve = new THREE.Mesh(armUpperGeo(0.17), jacketMat);
  rightSleeve.position.y = -0.14;
  rightSleeve.castShadow = true;
  rightArmPivot.add(rightSleeve);

  const rightElbow = new THREE.Bone() as unknown as THREE.Group;
  rightElbow.position.y = -0.29;
  rightArmPivot.add(rightElbow);
  const rightForearm = new THREE.Mesh(armLowerGeo(0.17), skinMat);
  rightForearm.position.y = -0.14;
  rightForearm.castShadow = true;
  rightElbow.add(rightForearm);

  const rightHand = makeHand(rightElbow, 1);

  // Weapon mount at right hand (just below the forearm end)
  const weaponMount = new THREE.Group();
  weaponMount.position.set(0, -0.29, 0.04);
  weaponMount.rotation.x = Math.PI / 2;
  rightElbow.add(weaponMount);

  const muzzleFlash = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.14, 0),
    new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.9 })
  );
  muzzleFlash.position.set(0, 0.04, 0.56);
  muzzleFlash.visible = false;
  weaponMount.add(muzzleFlash);

  // Smooth Capsule Legs + Beveled Sneakers (hip at y = 0.84 m, sole at y = 0.00 m)
  const leftLegPivot = new THREE.Bone() as unknown as THREE.Group;
  leftLegPivot.position.set(-0.135, 0.84, 0);
  bodyPivot.add(leftLegPivot);

  const makeLeg = (pivot: THREE.Group) => {
    const upper = new THREE.Mesh(legUpperGeo(0.17), pantsMat);
    upper.position.y = -0.19;
    upper.castShadow = true;
    pivot.add(upper);
    const knee = new THREE.Bone() as unknown as THREE.Group;
    knee.position.y = -0.38;
    pivot.add(knee);
    const lower = new THREE.Mesh(legLowerGeo(0.17), pantsMat);
    lower.position.y = -0.19;
    lower.castShadow = true;
    knee.add(lower);
    const ankle = new THREE.Bone() as unknown as THREE.Group;
    ankle.position.y = -0.36;
    knee.add(ankle);
    const shoe = new THREE.Mesh(createShoeHeelGeometry(0.18, 0.105, 0.16), shoeMat);
    shoe.position.set(0, -0.045, -0.025);
    ankle.add(shoe);
    const toe = new THREE.Bone() as unknown as THREE.Group;
    toe.position.set(0, -0.05, 0.055);
    ankle.add(toe);
    const forefoot = new THREE.Mesh(createShoeToeGeometry(0.18, 0.085, 0.13), shoeMat);
    forefoot.position.set(0, 0.002, 0.065);
    toe.add(forefoot);
    return { knee, ankle, toe };
  };
  const leftLeg = makeLeg(leftLegPivot);

  const rightLegPivot = new THREE.Bone() as unknown as THREE.Group;
  rightLegPivot.position.set(0.135, 0.84, 0);
  bodyPivot.add(rightLegPivot);
  const rightLeg = makeLeg(rightLegPivot);


  // Guardar las piezas humanas para alternar entre Diego y la armadura sin tocar la lógica de movimiento.
  const baseCharacterParts: THREE.Object3D[] = [];
  bodyPivot.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (mesh.isMesh && object !== muzzleFlash) baseCharacterParts.push(object);
  });

  // Armadura jugable Mark VII integrada sobre las mismas articulaciones del jugador.
  // De esta forma hereda caminar, correr, saltar, nadar, cubrirse, combate y armas.
  const ironManArmorParts: THREE.Object3D[] = [];
  const armorRed = new THREE.MeshPhysicalMaterial({
    color: 0x941b24, metalness: 0.78, roughness: 0.24,
    clearcoat: 0.92, clearcoatRoughness: 0.16,
  });
  const armorRedDark = new THREE.MeshStandardMaterial({
    color: 0x4b1018, metalness: 0.72, roughness: 0.32,
  });
  const armorGold = new THREE.MeshPhysicalMaterial({
    color: 0xd6a83b, metalness: 0.82, roughness: 0.22,
    clearcoat: 0.9, clearcoatRoughness: 0.14,
  });
  const armorBlack = new THREE.MeshStandardMaterial({
    color: 0x101923, metalness: 0.55, roughness: 0.34,
  });
  const reactorMat = new THREE.MeshStandardMaterial({
    color: 0x9be7ff, emissive: 0x39bdf8, emissiveIntensity: 2.2,
    metalness: 0.25, roughness: 0.18,
  });
  const addArmor = (
    parent: THREE.Object3D,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    position: [number, number, number],
    rotation: [number, number, number] = [0, 0, 0],
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    mesh.rotation.set(...rotation);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.visible = false;
    parent.add(mesh);
    ironManArmorParts.push(mesh);
    return mesh;
  };

  // Casco cerrado: cubre pelo y rostro, con visor oscuro y placa frontal dorada.
  const helmetShell = addArmor(
    headGroup, new THREE.SphereGeometry(0.155, 24, 18), armorRed, [0, 0.17, 0]
  );
  helmetShell.scale.set(1.02, 1.13, 1.03);
  const helmetCrown = addArmor(
    headGroup, createBeveledBoxGeometry(0.19, 0.055, 0.12, 0.025, 3),
    armorGold, [0, 0.285, 0.015]
  );
  helmetCrown.rotation.x = -0.08;
  addArmor(
    headGroup, createBeveledBoxGeometry(0.205, 0.145, 0.055, 0.035, 3),
    armorGold, [0, 0.125, 0.125]
  );
  addArmor(
    headGroup, createBeveledBoxGeometry(0.16, 0.028, 0.025, 0.009, 2),
    armorBlack, [0, 0.19, 0.158]
  );
  addArmor(
    headGroup, createBeveledBoxGeometry(0.12, 0.025, 0.025, 0.008, 2),
    armorRedDark, [0, 0.235, 0.143]
  );
  addArmor(
    headGroup, createBeveledBoxGeometry(0.19, 0.055, 0.06, 0.02, 2),
    armorRed, [0, 0.055, 0.105]
  );

  // Pecho y abdomen segmentados.
  addArmor(
    bodyPivot, createBeveledBoxGeometry(0.51, 0.55, 0.31, 0.085, 4),
    armorRed, [0, 1.16, 0.015]
  );
  for (const side of [-1, 1]) {
    const pec = addArmor(
      bodyPivot, createBeveledBoxGeometry(0.16, 0.22, 0.045, 0.028, 3),
      armorGold, [side * 0.145, 1.31, 0.17]
    );
    pec.rotation.z = side * -0.08;
    addArmor(
      bodyPivot, createBeveledBoxGeometry(0.055, 0.34, 0.04, 0.018, 2),
      armorGold, [side * 0.218, 1.15, 0.13]
    );
  }
  const reactorRing = addArmor(
    bodyPivot, new THREE.TorusGeometry(0.075, 0.014, 10, 32),
    armorGold, [0, 1.205, 0.184]
  );
  reactorRing.rotation.set(0, 0, 0);
  addArmor(
    bodyPivot, new THREE.CylinderGeometry(0.057, 0.057, 0.016, 28),
    reactorMat, [0, 1.205, 0.185], [Math.PI / 2, 0, 0]
  );
  for (let i = 0; i < 3; i++) {
    addArmor(
      bodyPivot, createBeveledBoxGeometry(0.34 - i * 0.018, 0.075, 0.235, 0.022, 3),
      i === 1 ? armorGold : armorRedDark, [0, 1.005 - i * 0.085, 0.02]
    );
  }
  addArmor(
    bodyPivot, createBeveledBoxGeometry(0.46, 0.13, 0.285, 0.035, 3),
    armorGold, [0, 0.84, 0.005]
  );

  // Hombros, brazos y guanteletes enlazados a las articulaciones existentes.
  for (const arm of [leftArmPivot, rightArmPivot]) {
    const pad = addArmor(arm, new THREE.SphereGeometry(0.12, 18, 14), armorGold, [0, 0.005, 0]);
    pad.scale.set(1.18, 0.82, 1.12);
    addArmor(
      arm, createBeveledBoxGeometry(0.17, 0.25, 0.18, 0.045, 3),
      armorRed, [0, -0.155, 0.005]
    );
    addArmor(
      arm, createBeveledBoxGeometry(0.18, 0.045, 0.185, 0.014, 2),
      armorGold, [0, -0.285, 0.008]
    );
  }
  for (const elbow of [leftElbow, rightElbow]) {
    addArmor(
      elbow, createBeveledBoxGeometry(0.18, 0.28, 0.19, 0.04, 3),
      armorRed, [0, -0.145, 0.012]
    );
    addArmor(
      elbow, createBeveledBoxGeometry(0.185, 0.05, 0.195, 0.016, 2),
      armorGold, [0, -0.275, 0.012]
    );
  }
  for (const wrist of [leftHand.wrist, rightHand.wrist]) {
    const glove = addArmor(
      wrist, new THREE.SphereGeometry(0.075, 16, 12), armorRed, [0, -0.045, 0.015]
    );
    glove.scale.set(1.05, 0.82, 1.22);
    addArmor(
      wrist, createBeveledBoxGeometry(0.12, 0.035, 0.09, 0.012, 2),
      armorGold, [0, -0.012, 0.018]
    );
  }

  // Musleras, rodilleras, espinilleras y botas.
  for (const leg of [leftLegPivot, rightLegPivot]) {
    addArmor(
      leg, createBeveledBoxGeometry(0.205, 0.34, 0.225, 0.045, 3),
      armorRed, [0, -0.17, 0.012]
    );
    addArmor(
      leg, createBeveledBoxGeometry(0.065, 0.28, 0.035, 0.012, 2),
      armorGold, [0, -0.17, 0.132]
    );
  }
  for (const knee of [leftLeg.knee, rightLeg.knee]) {
    const kneepad = addArmor(
      knee, new THREE.SphereGeometry(0.105, 18, 14), armorGold, [0, -0.015, 0.045]
    );
    kneepad.scale.set(1.02, 0.78, 0.6);
    addArmor(
      knee, createBeveledBoxGeometry(0.18, 0.31, 0.205, 0.04, 3),
      armorRed, [0, -0.18, 0.012]
    );
    addArmor(
      knee, createBeveledBoxGeometry(0.055, 0.25, 0.025, 0.01, 2),
      armorGold, [0, -0.18, 0.12]
    );
  }
  for (const ankle of [leftLeg.ankle, rightLeg.ankle]) {
    addArmor(
      ankle, createBeveledBoxGeometry(0.205, 0.13, 0.26, 0.035, 3),
      armorRedDark, [0, -0.035, 0.005]
    );
  }
  for (const toe of [leftLeg.toe, rightLeg.toe]) {
    addArmor(
      toe, createBeveledBoxGeometry(0.19, 0.075, 0.16, 0.025, 3),
      armorGold, [0, 0.005, 0.065]
    );
  }

  ensureUVs(group);
  // Esqueleto real: las articulaciones ya son THREE.Bone (mismo comportamiento que un Group); se nombran y se agrupan en un Skeleton.
  const boneList: Array<[string, THREE.Object3D | undefined]> = [
    ['hips', bodyPivot], ['head', headGroup],
    ['upperarm_L', leftArmPivot], ['forearm_L', leftElbow], ['hand_L', leftHand.wrist],
    ['upperarm_R', rightArmPivot], ['forearm_R', rightElbow], ['hand_R', rightHand.wrist],
    ['thigh_L', leftLegPivot], ['shin_L', leftLeg.knee], ['foot_L', leftLeg.ankle], ['toe_L', leftLeg.toe],
    ['thigh_R', rightLegPivot], ['shin_R', rightLeg.knee], ['foot_R', rightLeg.ankle], ['toe_R', rightLeg.toe],
  ];
  for (const [name, obj] of boneList) if (obj) obj.name = name;
  group.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(boneList.map(([, o]) => o as THREE.Bone).filter(Boolean));

  return {
    skeleton,
    group,
    baseCharacterParts,
    ironManArmorParts,
    bodyPivot,
    torso,
    outfitMaterials: { jacket: jacketMat, pants: pantsMat, shoes: shoeMat },
    skinMaterial: skinMat,
    hairMaterial: hairMat,
    headGroup,
    leftArmPivot,
    rightArmPivot,
    weaponMount,
    muzzleFlash,
    leftLegPivot,
    rightLegPivot,
    leftElbow,
    leftWrist: leftHand.wrist, rightWrist: rightHand.wrist,
    leftFingers: leftHand.fingers, rightFingers: rightHand.fingers,
    leftToe: leftLeg.toe, rightToe: rightLeg.toe,
    rightElbow,
    leftKnee: leftLeg.knee,
    rightKnee: rightLeg.knee,
    leftAnkle: leftLeg.ankle,
    mouth: playerMouthMesh,
    brows: playerBrows,
    rightAnkle: rightLeg.ankle,
  };
}

/**
 * Real-World Metric Vehicles (1 unit = 1 meter) with Beveled & Sculpted Silhouettes:
 * - Sedán / Taxi / Patrullero: 1.92 m × 4.45 m × ~1.52 m
 * - Cúster / Combi: 2.18 m × 6.35 m × ~2.58 m
 * - Metropolitano Articulado: 2.55 m × 13.80 m × ~3.28 m
 * - Moto / Delivery: 0.84 m × 2.15 m × ~1.22 m
 * - Mototaxi: 1.45 m × 2.75 m × ~1.88 m
 */

/** Caja con bordes suavizados para carrocerías: evita el aspecto de bloque poligonal. */
function roundBox(w: number, h: number, d: number): THREE.BufferGeometry {
  const r = Math.min(w, h, d) * 0.22;
  if (r < 0.025) return new THREE.BoxGeometry(w, h, d);
  return new RoundedBoxGeometry(w, h, d, 3, Math.min(r, 0.28));
}

export function createVehicleModel(
  id: number,
  type: VehicleType,
  x: number,
  y: number,
  z: number,
  angle: number,
  contactShadowTex: THREE.CanvasTexture
): VehicleEntity {
  const group = new THREE.Group();
  const chassisGroup = new THREE.Group();
  group.add(chassisGroup);

  let bodyColor = [0x2f5d8a, 0x9b2c2c, 0x3d6b4f, 0xbfc3ca, 0x2b2f3a, 0xc08a1e][Math.abs(id) % 6];
  let width = 1.92;
  let height = 0.74;
  let length = 4.45;
  let maxSpeed = 34; // ~122 km/h
  let accel = 18;
  let handling = 2.6;
  let maxHp = 180;
  let name = 'Sedán Particular 2026';
  // Ajustes arcade: masa relativa, centro de gravedad, suspensión y agarre.
  let mass = 1.15;
  let centerOfGravity = 0.42;
  let suspensionStiffness = 8.5;
  let lateralGrip = 7.8;
  let handbrakeGrip = 0.48;

  if (type === 'sports') {
    mass = 1.05; centerOfGravity = 0.34; suspensionStiffness = 10.5;
    lateralGrip = 8.4; handbrakeGrip = 0.34;
    maxSpeed = 42; accel = 23; handling = 3.15; maxHp = 175;
    name = 'Deportivo Ochentero'; bodyColor = 0xc2182b;
  } else if (type === 'taxi') {
    bodyColor = 0xeab308;
    name = 'Taxi Formal Lima';
    maxSpeed = 30;
    accel = 16;
    handling = 2.45;
    maxHp = 210; mass = 1.22; centerOfGravity = 0.43; suspensionStiffness = 7.8; lateralGrip = 7.2;
  } else if (type === 'combi') {
    bodyColor = 0xf1f5f9;
    width = 2.18;
    height = 1.85;
    length = 6.35;
    name = 'Cúster / Combi Urbana';
    maxSpeed = 24;
    accel = 13;
    handling = 2.1;
    maxHp = 280; mass = 2.1; centerOfGravity = 0.58; suspensionStiffness = 6.2; lateralGrip = 6.2;
  } else if (type === 'ambulance') {
    bodyColor = 0xf8fafc;
    width = 2.1;
    height = 1.9;
    length = 5.6;
    name = 'Ambulancia · Hospital Metropolitano';
    maxSpeed = 32;
    accel = 16;
    handling = 2.3;
    maxHp = 260; mass = 1.9; centerOfGravity = 0.56; suspensionStiffness = 6.6; lateralGrip = 6.6;
  } else if (type === 'metropolitano') {
    bodyColor = 0xb91c1c;
    width = 2.55;
    height = 1.65;
    length = 13.8;
    name = 'Bus Articulado Metropolitano';
    maxSpeed = 23;
    accel = 11;
    handling = 1.75;
    maxHp = 440; mass = 4.2; centerOfGravity = 0.72; suspensionStiffness = 5.0; lateralGrip = 5.4;
  } else if (type === 'police') {
    bodyColor = 0x0f172a;
    name = 'Patrullero PNP 2026';
    maxSpeed = 36;
    accel = 20;
    handling = 2.75;
    maxHp = 230;
  } else if (type === 'moto') {
    bodyColor = 0x1d4ed8;
    width = 0.84;
    height = 0.75;
    length = 2.15;
    name = 'Moto Lineal Urbana';
    maxSpeed = 38;
    accel = 24;
    handling = 3.2;
    maxHp = 120;
  } else if (type === 'delivery') {
    bodyColor = 0xea580c;
    width = 0.84;
    height = 0.78;
    length = 2.2;
    name = 'Moto Delivery Reparto';
    maxSpeed = 35;
    accel = 23;
    handling = 3.3;
    maxHp = 125;
  } else if (type === 'mototaxi') {
    bodyColor = 0x0284c7;
    width = 1.45;
    height = 1.3;
    length = 2.75;
    name = 'Mototaxi Lima Norte';
    maxSpeed = 22;
    accel = 16;
    handling = 3.15;
    maxHp = 165;
  }

  group.add(createContactShadow(contactShadowTex, width * 1.45, length * 1.2, 0.55));

  const wheels: THREE.Object3D[] = [];
  const frontWheelPivots: THREE.Object3D[] = [];
  let sirenRed: THREE.Mesh | undefined;
  let sirenBlue: THREE.Mesh | undefined;
  let sirenLight: THREE.PointLight | undefined;

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.9,
    roughness: 0.18,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x24435e,
    metalness: 0.1,
    roughness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111216, roughness: 0.86 });

  if (type === 'moto' || type === 'delivery') {
    const paintMat = new THREE.MeshPhysicalMaterial({
      color: bodyColor, metalness: 0.6, roughness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.18,
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x14161b, roughness: 0.55, metalness: 0.45 });
    const engineMat = new THREE.MeshStandardMaterial({ color: 0x3b4250, roughness: 0.4, metalness: 0.8 });
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x1b1714, roughness: 0.85 });
    const add = (m: THREE.Mesh, x: number, y: number, z: number, parent: THREE.Object3D = chassisGroup) => {
      m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m;
    };

    // Chasis, motor V-twin con aletas, escapes dobles cromados
    add(new THREE.Mesh(createBeveledBoxGeometry(0.14, 0.12, 0.95, 0.03, 2), darkMat), 0, 0.7, -0.02);
    add(new THREE.Mesh(createBeveledBoxGeometry(0.27, 0.3, 0.44, 0.05, 2), engineMat), 0, 0.46, 0.04);
    for (const [cz, tilt] of [[0.27, 0.62], [-0.2, -0.62]] as const) {
      const cyl = new THREE.Group();
      cyl.position.set(0, 0.62, cz);
      cyl.rotation.x = tilt;
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.075, 0.26, 14), engineMat);
      barrel.position.y = 0.12;
      cyl.add(barrel);
      for (let i = 0; i < 4; i++) {
        const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.098, 0.014, 14), engineMat);
        fin.position.y = 0.05 + i * 0.05;
        cyl.add(fin);
      }
      const head = new THREE.Mesh(createBeveledBoxGeometry(0.2, 0.08, 0.17, 0.02, 2), darkMat);
      head.position.y = 0.27;
      cyl.add(head);
      chassisGroup.add(cyl);
    }
    for (const [py, pz0] of [[0.46, 0.0], [0.34, 0.0]] as const) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 0.95, 12), chromeMat);
      pipe.rotation.x = Math.PI / 2;
      add(pipe, 0.19, py - 0.04, -0.2 + pz0);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.03, 12), darkMat);
      cap.rotation.x = Math.PI / 2;
      add(cap, 0.19, py - 0.04, -0.68 + pz0);
    }
    // Brazo oscilante + amortiguador
    for (const sx of [-1, 1]) {
      add(new THREE.Mesh(createBeveledBoxGeometry(0.04, 0.06, 0.7, 0.01, 2), darkMat), sx * 0.11, 0.4, -0.4);
      const shock = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.34, 8), chromeMat);
      shock.rotation.x = 0.35;
      add(shock, sx * 0.13, 0.55, -0.68);
    }
    // Tanque, asiento largo y guardabarros trasero
    const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.34, 8, 16), paintMat);
    tank.rotation.x = Math.PI / 2;
    tank.scale.set(1.12, 1, 0.92);
    add(tank, 0, 0.92, 0.28);
    const seat = new THREE.Mesh(createBeveledBoxGeometry(0.32, 0.09, 0.66, 0.035, 3), seatMat);
    add(seat, 0, 0.7, -0.26);
    const lip = new THREE.Mesh(createBeveledBoxGeometry(0.3, 0.07, 0.1, 0.03, 2), seatMat);
    add(lip, 0, 0.75, -0.6);
    const rearFender = new THREE.Mesh(createBeveledBoxGeometry(0.2, 0.03, 0.46, 0.012, 2), paintMat);
    rearFender.rotation.x = -0.12;
    add(rearFender, 0, 0.77, -0.86);
    const taillight = new THREE.Mesh(createBeveledBoxGeometry(0.16, 0.06, 0.05, 0.015, 2), new THREE.MeshBasicMaterial({ color: 0xdc2626 }));
    add(taillight, 0, 0.7, -1.09);
    // Estribos
    for (const sx of [-1, 1]) {
      const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 10), chromeMat);
      peg.rotation.z = Math.PI / 2;
      add(peg, sx * 0.27, 0.27, 0.05);
    }

    // Tren delantero: horquilla, manubrio con puños, espejos, faro y guardabarros
    const frontPivot = new THREE.Group();
    frontPivot.position.set(0, 0.37, 0.74);
    chassisGroup.add(frontPivot);
    for (const sx of [-1, 1]) {
      const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 0.66, 10), chromeMat);
      fork.rotation.x = -0.32;
      add(fork, sx * 0.085, 0.3, -0.1, frontPivot);
    }
    add(new THREE.Mesh(createBeveledBoxGeometry(0.26, 0.05, 0.08, 0.015, 2), darkMat), 0, 0.58, -0.2, frontPivot);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.8, 12), chromeMat);
    bar.rotation.z = Math.PI / 2;
    add(bar, 0, 0.66, -0.25, frontPivot);
    for (const sx of [-1, 1]) {
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.029, 0.13, 12), darkMat);
      grip.rotation.z = Math.PI / 2;
      add(grip, sx * 0.34, 0.66, -0.25, frontPivot);
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 6), chromeMat);
      stalk.rotation.x = -0.3;
      add(stalk, sx * 0.33, 0.74, -0.3, frontPivot);
      const mirror = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), chromeMat);
      mirror.scale.set(1.2, 0.8, 0.35);
      add(mirror, sx * 0.34, 0.83, -0.33, frontPivot);
    }
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 14), new THREE.MeshBasicMaterial({ color: 0xfef9c3 }));
    lamp.scale.set(1, 1, 0.65);
    add(lamp, 0, 0.58, 0.05, frontPivot);
    const lampRing = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.013, 8, 20), chromeMat);
    add(lampRing, 0, 0.58, 0.085, frontPivot);
    const frontFender = new THREE.Mesh(createBeveledBoxGeometry(0.16, 0.025, 0.46, 0.01, 2), paintMat);
    add(frontFender, 0, 0.47, 0.08, frontPivot);

    // Puntos de agarre y apoyo para el piloto (invisibles)
    const marker = (parent: THREE.Object3D, x: number, y: number, z: number) => {
      const o = new THREE.Object3D();
      o.position.set(x, y, z);
      parent.add(o);
      return o;
    };
    chassisGroup.userData.rider = {
      gripA: marker(frontPivot, 0.34, 0.66, -0.25), gripB: marker(frontPivot, -0.34, 0.66, -0.25),
      pegA: marker(chassisGroup, 0.27, 0.36, 0.0), pegB: marker(chassisGroup, -0.27, 0.36, 0.0),
      seat: marker(chassisGroup, 0, 0.82, -0.14),
    };

    if (type === 'delivery') {
      const thermalBox = new THREE.Mesh(
        createBeveledBoxGeometry(0.52, 0.48, 0.52, 0.05, 2),
        new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.48 })
      );
      add(thermalBox, 0, 1.0, -0.86);
      const strip = new THREE.Mesh(
        createBeveledBoxGeometry(0.54, 0.07, 0.54, 0.015, 2),
        new THREE.MeshBasicMaterial({ color: 0xfef08a })
      );
      add(strip, 0, 1.02, -0.86);
    }

    // Ruedas: neumático grueso, llanta cromada con radios; la delantera gira con el manubrio
    [0.74, -0.72].forEach((wz, idx) => {
      const pivot = idx === 0 ? frontPivot : new THREE.Group();
      if (idx !== 0) { pivot.position.set(0, 0.37, wz); chassisGroup.add(pivot); }
      const wheelGroup = new THREE.Group();
      const tire = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.1, 12, 24), tireMat);
      tire.rotation.y = Math.PI / 2;
      wheelGroup.add(tire);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 24), chromeMat);
      rim.rotation.z = Math.PI / 2;
      wheelGroup.add(rim);
      for (let i = 0; i < 5; i++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.38, 0.03), darkMat);
        spoke.rotation.x = (i / 5) * Math.PI;
        wheelGroup.add(spoke);
      }
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 12), darkMat);
      hub.rotation.z = Math.PI / 2;
      wheelGroup.add(hub);
      pivot.add(wheelGroup);
      wheels.push(wheelGroup);
      if (idx === 0) frontWheelPivots.push(pivot);
    });
  } else if (type === 'mototaxi') {
    const paintMat = new THREE.MeshStandardMaterial({
      color: bodyColor,
      roughness: 0.36,
      metalness: 0.38,
    });
    const tarpMat = new THREE.MeshStandardMaterial({
      color: 0xeab308,
      roughness: 0.72,
      metalness: 0.05,
    });

    const baseTub = new THREE.Mesh(
      createBeveledBoxGeometry(width * 0.92, 0.52, length * 0.65, 0.09, 3),
      paintMat
    );
    baseTub.position.set(0, 0.58, -0.3);
    baseTub.castShadow = true;
    chassisGroup.add(baseTub);

    const noseFairing = new THREE.Mesh(
      createSculptedCarBody(0.6, 0.68, 0.88, 0.08),
      paintMat
    );
    noseFairing.position.set(0, 0.72, 0.82);
    noseFairing.castShadow = true;
    chassisGroup.add(noseFairing);

    const windshield = new THREE.Mesh(createBeveledBoxGeometry(0.64, 0.44, 0.06, 0.02, 2), glassMat);
    windshield.position.set(0, 1.32, 0.88);
    windshield.rotation.x = -0.28;
    chassisGroup.add(windshield);

    const canopy = new THREE.Mesh(
      createBeveledBoxGeometry(width * 0.96, 0.16, length * 0.78, 0.06, 3),
      tarpMat
    );
    canopy.position.set(0, 1.78, -0.14);
    canopy.castShadow = true;
    chassisGroup.add(canopy);

    [
      [-width * 0.44, -1.04],
      [width * 0.44, -1.04],
      [-width * 0.44, 0.54],
      [width * 0.44, 0.54],
    ].forEach(([px, pz]) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.0, 20), chromeMat);
      post.position.set(px, 1.25, pz);
      chassisGroup.add(post);
    });

    const headlight = new THREE.Mesh(
      createBeveledBoxGeometry(0.3, 0.15, 0.08, 0.03, 2),
      new THREE.MeshBasicMaterial({ color: 0xfef9c3 })
    );
    headlight.position.set(0, 0.76, 1.26);
    chassisGroup.add(headlight);

    const taillight = new THREE.Mesh(
      createBeveledBoxGeometry(width * 0.65, 0.14, 0.08, 0.03, 2),
      new THREE.MeshBasicMaterial({ color: 0xdc2626 })
    );
    taillight.position.set(0, 0.7, -1.22);
    chassisGroup.add(taillight);

    const wheelCoords: Array<[number, number, boolean]> = [
      [0, 0.96, true],
      [-width * 0.48, -0.88, false],
      [width * 0.48, -0.88, false],
    ];
    wheelCoords.forEach(([wx, wz, isFront]) => {
      const pivot = new THREE.Group();
      pivot.position.set(wx, 0.3, wz);
      const wheelGroup = new THREE.Group();
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.18, 20), tireMat);
      tire.rotation.z = Math.PI / 2;
      wheelGroup.add(tire);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.2, 20), chromeMat);
      rim.rotation.z = Math.PI / 2;
      wheelGroup.add(rim);
      pivot.add(wheelGroup);
      group.add(pivot);
      wheels.push(wheelGroup);
      if (isFront) frontWheelPivots.push(pivot);
    });
  } else if (type === 'sports' || type === 'taxi' || type === 'police') {
    // Modelo Mustang (decimado). Mismo casco para deportivo, taxi y patrullero; cambia pintura y accesorios.
    const MS = 0.95;
    const paintColor = type === 'police' ? 0xe9edf2 : bodyColor;
    const paintMat = new THREE.MeshPhysicalMaterial({
      color: paintColor, roughness: 0.3, metalness: 0.25, clearcoat: 0.6, clearcoatRoughness: 0.12, envMapIntensity: 0.7,
    });
    const mustGlass = new THREE.MeshPhysicalMaterial({ color: 0x1b2a38, roughness: 0.04, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.2 });
    const mustTrim = new THREE.MeshStandardMaterial({ color: 0x15171b, roughness: 0.55, metalness: 0.3 });
    const mustChrome = new THREE.MeshStandardMaterial({ color: 0xdfe5ec, roughness: 0.16, metalness: 0.95 });
    const mustLight = new THREE.MeshBasicMaterial({ color: 0xfff4cc });
    const mustRim = new THREE.MeshStandardMaterial({ color: 0x4b525c, roughness: 0.3, metalness: 0.9 });
    const mustTire = new THREE.MeshStandardMaterial({ color: 0x0e0f12, roughness: 0.88 });
    const mustMetal = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.35, metalness: 0.85 });
    const mustCaliper = new THREE.MeshStandardMaterial({ color: 0xc0151f, roughness: 0.4 });
    const mustPlate = new THREE.MeshStandardMaterial({ color: 0xf1f1ea, roughness: 0.5 });
    const matOf: Record<string, THREE.Material> = {
      paint: paintMat, glass: mustGlass, trim: mustTrim, chrome: mustChrome, light: mustLight, plate: mustPlate,
      tire: mustTire, metal: mustMetal, caliper: mustCaliper,
    };
    const bodyHolder = new THREE.Group();
    bodyHolder.scale.setScalar(MS);
    chassisGroup.add(bodyHolder);
    const wheelHolders: Record<string, { steer: THREE.Group; spin: THREE.Group }> = {};
    const wheelOuterRadii: Record<string, number> = {};
    let plateBox: THREE.Box3 | null = null;
    for (const part of getMustangParts()) {
      if (part.wheel) {
        let h = wheelHolders[part.wheel];
        if (!h) {
          const steer = new THREE.Group();
          steer.position.copy(part.center!).multiplyScalar(MS);
          const spin = new THREE.Group();
          steer.add(spin);
          group.add(steer);
          h = wheelHolders[part.wheel] = { steer, spin };
        }
        // Los neumáticos del GLB pueden venir con escalas distintas por rueda.
        // Medimos el radio exterior en el plano YZ y normalizamos los cuatro conjuntos
        // con una escala uniforme, conservando proporciones y centrado de cada pieza.
        if (part.mat === 'tire') {
          part.geo.computeBoundingBox();
          const size = new THREE.Vector3();
          part.geo.boundingBox?.getSize(size);
          const radius = Math.max(size.y, size.z) * 0.5;
          if (Number.isFinite(radius) && radius > 0.01) {
            wheelOuterRadii[part.wheel] = Math.max(wheelOuterRadii[part.wheel] ?? 0, radius);
          }
        }
        const m = new THREE.Mesh(part.geo, part.mat === 'trim' ? mustRim : (matOf[part.mat] ?? mustTrim));
        m.castShadow = true;
        h.spin.add(m);
        continue;
      }
      // La pintura se clona por vehículo: la deformación por choque modifica sus posiciones.
      const geo = part.mat === 'paint' ? part.geo.clone() : part.geo;
      const m = new THREE.Mesh(geo, matOf[part.mat] ?? mustTrim);
      if (part.mat === 'paint') m.name = 'vehicle-body-shell';
      else if (part.mat === 'glass') m.name = 'vehicle-glass-windshield';
      m.castShadow = part.mat !== 'light';
      m.receiveShadow = part.mat === 'paint';
      bodyHolder.add(m);
      if (part.mat === 'plate') plateBox = part.geo.boundingBox!.clone();
    }
    const validWheelRadii = Object.values(wheelOuterRadii).filter((radius) => Number.isFinite(radius) && radius > 0.01);
    const referenceWheelRadius = validWheelRadii.length
      ? validWheelRadii.reduce((sum, radius) => sum + radius, 0) / validWheelRadii.length
      : 0;
    for (const key of ['LF', 'RF', 'LR', 'RR']) {
      const h = wheelHolders[key];
      if (!h) continue;
      const sourceRadius = wheelOuterRadii[key];
      const correction = referenceWheelRadius > 0 && sourceRadius
        ? THREE.MathUtils.clamp(referenceWheelRadius / sourceRadius, 0.85, 1.18)
        : 1;
      h.spin.scale.setScalar(MS * correction);
      wheels.push(h.spin);
      if (key.endsWith('F')) frontWheelPivots.push(h.steer);
    }
    // Placa trasera con textura
    if (plateBox) {
      const c = plateBox.getCenter(new THREE.Vector3());
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.25), new THREE.MeshStandardMaterial({ map: getPlateTexture(id * 2), roughness: 0.45 }));
      plate.rotation.y = Math.PI;
      plate.position.set(c.x * MS, c.y * MS, (plateBox.min.z - 0.004) * MS);
      chassisGroup.add(plate);
    }
    // Luces traseras
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });
    for (const sx of [-1, 1]) {
      const tl = new THREE.Mesh(createBeveledBoxGeometry(0.5, 0.11, 0.05, 0.02, 2), tailMat);
      tl.position.set(sx * 0.56, 0.98, -length / 2 + 0.02);
      chassisGroup.add(tl);
    }
    const roofY = 1.4;
    if (type === 'taxi') {
      const sign = new THREE.Mesh(createBeveledBoxGeometry(0.68, 0.2, 0.26, 0.05, 2), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
      sign.position.set(0, roofY + 0.1, -0.1);
      chassisGroup.add(sign);
    } else if (type === 'police') {
      const bar = new THREE.Mesh(createBeveledBoxGeometry(1.1, 0.06, 0.3, 0.02, 1), mustTrim);
      bar.position.set(0, roofY + 0.04, -0.1);
      chassisGroup.add(bar);
      sirenRed = new THREE.Mesh(createBeveledBoxGeometry(0.5, 0.13, 0.26, 0.04, 2), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
      sirenRed.position.set(-0.28, roofY + 0.12, -0.1);
      chassisGroup.add(sirenRed);
      sirenBlue = new THREE.Mesh(createBeveledBoxGeometry(0.5, 0.13, 0.26, 0.04, 2), new THREE.MeshBasicMaterial({ color: 0x3b82f6 }));
      sirenBlue.position.set(0.28, roofY + 0.12, -0.1);
      chassisGroup.add(sirenBlue);
      sirenLight = new THREE.PointLight(0x3b82f6, 0, 28);
      sirenLight.position.set(0, roofY + 0.9, -0.1);
      chassisGroup.add(sirenLight);
    } else {
      const wing = new THREE.Mesh(createBeveledBoxGeometry(width * 0.8, 0.04, 0.3, 0.015, 2), mustTrim);
      wing.position.set(0, 1.22, -length / 2 + 0.2);
      wing.visible = false;
      chassisGroup.add(wing);
    }
  } else {
    const bodyMat =
      (type as string) === 'sports' || (type as string) === 'police'
        ? new THREE.MeshPhysicalMaterial({
            color: bodyColor,
            roughness: 0.28,
            metalness: 0.22,
            clearcoat: 0.35,
            clearcoatRoughness: 0.2,
            envMapIntensity: 0.55,
          })
        : new THREE.MeshStandardMaterial({
            color: bodyColor,
            roughness: 0.42,
            metalness: 0.1,
            envMapIntensity: 0.6,
          });

    const wheelRadius = type === 'metropolitano' ? 0.48 : (type === 'combi' || type === 'ambulance') ? 0.39 : 0.35;
    const groundClear = wheelRadius * 0.92;

    if (type !== 'combi' && type !== 'metropolitano' && type !== 'ambulance') {
      // Sculpted aerodynamic car body + beveled sloped cabin
      const lowerBody = new THREE.Mesh(
        createCarShellGeometry(width, height, length, type === 'sports'),
        bodyMat
      );
      lowerBody.name = 'vehicle-body-shell';
      lowerBody.position.y = height / 2 + groundClear;
      lowerBody.castShadow = true;
      lowerBody.receiveShadow = true;
      chassisGroup.add(lowerBody);
      const hood = new THREE.Mesh(
        createBeveledBoxGeometry(width * 0.74, 0.02, length * 0.27, 0.01, 1),
        bodyMat
      );
      hood.name = 'vehicle-part-hood';
      hood.rotation.x = 0;
      hood.position.set(0, groundClear + height * (type === 'sports' ? 0.66 : 0.74), length * 0.3);
      hood.castShadow = true;
      chassisGroup.add(hood);

      const cabin = new THREE.Mesh(
        createCarGreenhouseGeometry(width * 0.86, 0.64, length * (type === 'sports' ? 0.5 : 0.56)),
        glassMat
      );
      cabin.name = 'vehicle-glass-windshield';
      cabin.position.set(0, groundClear + height + 0.27, -0.2);
      cabin.castShadow = true;
      chassisGroup.add(cabin);
      for (const side of [-1, 1]) {
        const door = new THREE.Mesh(
          createBeveledBoxGeometry(0.03, height * 0.66, length * 0.36, 0.012, 2),
          bodyMat
        );
        door.name = side < 0 ? 'vehicle-door-left' : 'vehicle-door-right';
        door.position.set(side * (width * 0.495), groundClear + height * 0.53, -0.02);
        door.castShadow = true;
        chassisGroup.add(door);
      }

      const roof = new THREE.Mesh(
        createCarRoofGeometry(width * 0.86, 0.64, length * (type === 'sports' ? 0.5 : 0.56)),
        type === 'police'
          ? new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 })
          : bodyMat
      );
      roof.position.set(0, groundClear + height + 0.27, -0.2);
      chassisGroup.add(roof);
    } else {
      // Beveled bus / cúster shell
      const lowerBody = new THREE.Mesh(
        type === 'metropolitano' ? createBeveledBoxGeometry(width, height, length, 0.14, 3) : createVanShellGeometry(width, height, length),
        bodyMat
      );
      lowerBody.name = 'vehicle-body-shell';
      lowerBody.position.y = height / 2 + groundClear;
      lowerBody.castShadow = true;
      lowerBody.receiveShadow = true;
      chassisGroup.add(lowerBody);
    }

    const frontBumper = new THREE.Mesh(
      createBeveledBoxGeometry(width + 0.06, 0.17, 0.18, 0.05, 2),
      chromeMat
    );
    frontBumper.position.set(0, groundClear + 0.12, length / 2 + 0.04);
    chassisGroup.add(frontBumper);

    const rearBumper = new THREE.Mesh(
      createBeveledBoxGeometry(width + 0.06, 0.17, 0.18, 0.05, 2),
      chromeMat
    );
    rearBumper.position.set(0, groundClear + 0.12, -length / 2 - 0.04);
    chassisGroup.add(rearBumper);

    [-width * 0.28, width * 0.28].forEach((ex) => {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.28, 20), chromeMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(ex, groundClear + 0.04, -length / 2 - 0.08);
      chassisGroup.add(pipe);
    });

    if (type === 'metropolitano') {
      const upperSilver = new THREE.Mesh(
        createBeveledBoxGeometry(width * 0.96, 1.06, length * 0.98, 0.12, 3),
        new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.38, metalness: 0.22 })
      );
      upperSilver.name = 'metropolitano-red-upper-body';
      upperSilver.position.set(0, groundClear + height + 0.48, 0);
      upperSilver.castShadow = true;
      chassisGroup.add(upperSilver);
      const roofPanel = new THREE.Mesh(
        createBeveledBoxGeometry(width * 0.82, 0.12, length * 0.82, 0.06, 2),
        new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.42, metalness: 0.18 })
      );
      roofPanel.name = 'metropolitano-roof-panel';
      roofPanel.position.set(0, groundClear + height + 1.04, 0);
      chassisGroup.add(roofPanel);

      const bellows = new THREE.Mesh(
        createBeveledBoxGeometry(width * 0.92, height + 1.0, 1.05, 0.08, 2),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.88 })
      );
      bellows.position.set(0, groundClear + (height + 1.0) / 2, 0);
      chassisGroup.add(bellows);

      const sideGlass = new THREE.Mesh(
        createBeveledBoxGeometry(width + 0.03, 0.76, length * 0.88, 0.04, 2),
        glassMat
      );
      sideGlass.name = 'vehicle-glass-side';
      sideGlass.position.set(0, groundClear + height + 0.48, 0);
      chassisGroup.add(sideGlass);

      const windshield = new THREE.Mesh(
        createBeveledBoxGeometry(width * 0.88, 1.02, 0.1, 0.04, 2),
        glassMat
      );
      windshield.name = 'vehicle-glass-windshield';
      windshield.position.set(0, groundClear + height + 0.36, length / 2 + 0.02);
      chassisGroup.add(windshield);

      const ledBoard = new THREE.Mesh(
        createBeveledBoxGeometry(1.45, 0.26, 0.12, 0.03, 2),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      );
      ledBoard.position.set(0, groundClear + height + 0.88, length / 2 + 0.04);
      chassisGroup.add(ledBoard);

      const acPod = new THREE.Mesh(
        createBeveledBoxGeometry(1.45, 0.22, 2.8, 0.06, 2),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 })
      );
      acPod.position.set(0, groundClear + height + 1.1, 1.6);
      chassisGroup.add(acPod);
    } else if (type === 'combi') {
      const windshield = new THREE.Mesh(
        createBeveledBoxGeometry(width * 0.88, 0.72, 0.09, 0.03, 2),
        glassMat
      );
      windshield.name = 'vehicle-glass-windshield';
      windshield.position.set(0, groundClear + height * 0.72, length / 2 + 0.02);
      chassisGroup.add(windshield);

      const sideGlass = new THREE.Mesh(
        createBeveledBoxGeometry(width + 0.03, 0.6, length * 0.74, 0.03, 2),
        glassMat
      );
      sideGlass.name = 'vehicle-glass-side';
      sideGlass.position.set(0, groundClear + height * 0.72, -0.2);
      chassisGroup.add(sideGlass);

      const stripe1 = new THREE.Mesh(
        createBeveledBoxGeometry(width + 0.05, 0.22, length + 0.04, 0.03, 2),
        new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.5 })
      );
      stripe1.position.y = groundClear + 0.62;
      chassisGroup.add(stripe1);

      const stripe2 = new THREE.Mesh(
        createBeveledBoxGeometry(width + 0.07, 0.14, length + 0.05, 0.02, 2),
        new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 })
      );
      stripe2.position.y = groundClear + 0.42;
      chassisGroup.add(stripe2);

      const routeBoard = new THREE.Mesh(
        createBeveledBoxGeometry(1.25, 0.24, 0.12, 0.03, 2),
        new THREE.MeshBasicMaterial({ color: 0xfef08a })
      );
      routeBoard.position.set(0, groundClear + height + 0.12, length / 2 - 0.08);
      chassisGroup.add(routeBoard);
    } else if (type === 'ambulance') {
      // Furgón blanco: cabina con parabrisas, franja roja, cruces laterales y sirenas.
      const windshield = new THREE.Mesh(createBeveledBoxGeometry(width * 0.86, 0.7, 0.09, 0.03, 2), glassMat);
      windshield.name = 'vehicle-glass-windshield';
      windshield.position.set(0, groundClear + height * 0.72, length / 2 + 0.02);
      chassisGroup.add(windshield);
      for (const side of [-1, 1]) {
        const cabGlass = new THREE.Mesh(createBeveledBoxGeometry(0.06, 0.55, 1.0, 0.02, 2), glassMat);
        cabGlass.name = 'vehicle-glass-side';
        cabGlass.position.set(side * (width / 2 + 0.01), groundClear + height * 0.72, length * 0.34);
        chassisGroup.add(cabGlass);
      }
      const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 });
      const band = new THREE.Mesh(createBeveledBoxGeometry(width + 0.05, 0.2, length + 0.04, 0.03, 2), redMat);
      band.position.y = groundClear + 0.7;
      chassisGroup.add(band);
      for (const side of [-1, 1]) {
        const v1 = new THREE.Mesh(createBeveledBoxGeometry(0.05, 0.78, 0.26, 0.02, 1), redMat);
        const h1 = new THREE.Mesh(createBeveledBoxGeometry(0.05, 0.26, 0.78, 0.02, 1), redMat);
        for (const m of [v1, h1]) { m.position.set(side * (width / 2 + 0.03), groundClear + height * 0.62, -length * 0.12); chassisGroup.add(m); }
      }
      sirenRed = new THREE.Mesh(createBeveledBoxGeometry(0.5, 0.16, 0.26, 0.04, 2), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
      sirenRed.position.set(-0.4, groundClear + height + 0.1, length * 0.2);
      chassisGroup.add(sirenRed);
      sirenBlue = new THREE.Mesh(createBeveledBoxGeometry(0.5, 0.16, 0.26, 0.04, 2), new THREE.MeshBasicMaterial({ color: 0x3b82f6 }));
      sirenBlue.position.set(0.4, groundClear + height + 0.1, length * 0.2);
      chassisGroup.add(sirenBlue);
      sirenLight = new THREE.PointLight(0x3b82f6, 0, 28);
      sirenLight.position.set(0, groundClear + height + 0.8, length * 0.2);
      chassisGroup.add(sirenLight);
    }

    if ((type as string) === 'sports') {
      const wing = new THREE.Mesh(
        createBeveledBoxGeometry(width * 0.9, 0.08, 0.32, 0.02, 2),
        bodyMat
      );
      wing.position.set(0, groundClear + height + 0.08, -length / 2 + 0.22);
      chassisGroup.add(wing);
    }

    if ((type as string) === 'taxi') {
      const sign = new THREE.Mesh(
        createBeveledBoxGeometry(0.68, 0.2, 0.26, 0.05, 2),
        new THREE.MeshBasicMaterial({ color: 0xfef08a })
      );
      sign.position.set(0, groundClear + height + 0.72, -0.18);
      chassisGroup.add(sign);

      const sideStripe = new THREE.Mesh(
        createBeveledBoxGeometry(width + 0.012, 0.1, length * 0.5, 0.02, 2),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55 })
      );
      sideStripe.position.set(0, groundClear + height * 0.55, 0);
      chassisGroup.add(sideStripe);
    }

    if ((type as string) === 'police') {
      const whiteDoors = new THREE.Mesh(
        createBeveledBoxGeometry(width + 0.012, height * 0.74, length * 0.42, 0.04, 2),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 })
      );
      whiteDoors.position.set(0, groundClear + height / 2, -0.08);
      chassisGroup.add(whiteDoors);

      sirenRed = new THREE.Mesh(
        createBeveledBoxGeometry(0.46, 0.16, 0.24, 0.04, 2),
        new THREE.MeshBasicMaterial({ color: 0xef4444 })
      );
      sirenRed.position.set(-0.32, groundClear + height + 0.7, -0.18);
      chassisGroup.add(sirenRed);

      sirenBlue = new THREE.Mesh(
        createBeveledBoxGeometry(0.46, 0.16, 0.24, 0.04, 2),
        new THREE.MeshBasicMaterial({ color: 0x3b82f6 })
      );
      sirenBlue.position.set(0.32, groundClear + height + 0.7, -0.18);
      chassisGroup.add(sirenBlue);

      sirenLight = new THREE.PointLight(0x3b82f6, 0, 28);
      sirenLight.position.set(0, groundClear + height + 1.12, -0.18);
      chassisGroup.add(sirenLight);
    }

    const headLightMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    const tailLightMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });
    const bezelMat = new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.4, metalness: 0.6 });
    const roundCar = type !== 'combi' && type !== 'metropolitano' && type !== 'ambulance';
    [-width * 0.34, width * 0.34].forEach((lx) => {
      const nose = roundCar ? (type === 'sports' ? 0.16 : 0.08) : 0;
      const hy = groundClear + (roundCar ? (type === 'sports' ? 0.36 : 0.42) : 0.42);
      const bezel = new THREE.Mesh(createBeveledBoxGeometry(0.4, 0.2, 0.08, 0.04, 2), bezelMat);
      bezel.position.set(lx, hy, length / 2 - nose + 0.0);
      chassisGroup.add(bezel);
      const hl = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), headLightMat);
      hl.scale.set(0.15, 0.065, 0.045);
      hl.position.set(lx, hy, length / 2 - nose + 0.05);
      chassisGroup.add(hl);
      const drl = new THREE.Mesh(createBeveledBoxGeometry(0.3, 0.025, 0.02, 0.008, 1), headLightMat);
      drl.position.set(lx, hy - 0.1, length / 2 - nose + 0.045);
      chassisGroup.add(drl);

      const tl = new THREE.Mesh(createBeveledBoxGeometry(0.4, 0.16, 0.09, 0.03, 2), tailLightMat);
      tl.position.set(lx, groundClear + 0.45, -length / 2 + (roundCar ? 0.08 : 0) - 0.02);
      chassisGroup.add(tl);
    });
    if (roundCar) {
      const strip = new THREE.Mesh(createBeveledBoxGeometry(width * 0.34, 0.05, 0.05, 0.015, 1), tailLightMat);
      strip.position.set(0, groundClear + 0.47, -length / 2 + 0.05);
      chassisGroup.add(strip);
    }

    // Detalles realistas: placas, parachoques, espejos, manijas y parrilla
    const plateMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x1b1f24, roughness: 0.7, metalness: 0.2 });
    for (const dir of [1, -1]) {
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.23), new THREE.MeshStandardMaterial({ map: getPlateTexture(id * 2 + (dir > 0 ? 0 : 1)), roughness: 0.45 }));
      if (dir < 0) plate.rotation.y = Math.PI;
      plate.position.set(0, groundClear + 0.3, dir * (length / 2 + (roundCar && dir > 0 ? -0.04 : 0.045)) + (roundCar && dir < 0 ? 0.07 : 0));
      chassisGroup.add(plate);
      const bumper = new THREE.Mesh(createBeveledBoxGeometry(width * 0.98, 0.15, 0.14, 0.05, 2), trimMat);
      bumper.position.set(0, groundClear + 0.2, dir * (length / 2 + 0.02));
      chassisGroup.add(bumper);
    }
    if (type !== 'metropolitano') {
      const grille = new THREE.Mesh(createBeveledBoxGeometry(width * 0.36, 0.1, 0.06, 0.02, 1), trimMat);
      grille.position.set(0, groundClear + 0.42, length / 2 + 0.03);
      chassisGroup.add(grille);
      for (const side of [-1, 1]) {
        const mirror = new THREE.Mesh(createBeveledBoxGeometry(0.2, 0.12, 0.1, 0.03, 2), trimMat);
        mirror.position.set(side * (width / 2 + 0.1), groundClear + height * 0.8, length * 0.17);
        chassisGroup.add(mirror);
        for (const dz of [-0.35, length * 0.05]) {
          const handle = new THREE.Mesh(createBeveledBoxGeometry(0.02, 0.04, 0.2, 0.01, 1), chromeMat);
          handle.position.set(side * (width / 2 + 0.015), groundClear + height * 0.62, dz);
          chassisGroup.add(handle);
        }
      }
    }

    const tireWidth = type === 'metropolitano' ? 0.32 : 0.24;
    const wheelGeo = createTireGeometry(wheelRadius, tireWidth);
    const rimGeo = new THREE.CylinderGeometry(wheelRadius * 0.58, wheelRadius * 0.58, tireWidth + 0.02, 20);

    const wheelPositions: Array<[number, number, number, boolean]> = [
      [-width / 2 - 0.02, wheelRadius, length * 0.32, true],
      [width / 2 + 0.02, wheelRadius, length * 0.32, true],
      [-width / 2 - 0.02, wheelRadius, -length * 0.32, false],
      [width / 2 + 0.02, wheelRadius, -length * 0.32, false],
    ];
    wheelPositions.forEach(([wx, wy, wz, isFront]) => {
      const steerPivot = new THREE.Group();
      steerPivot.position.set(wx, wy, wz);

      const spinGroup = new THREE.Group();
      const w = new THREE.Mesh(wheelGeo, tireMat);
      spinGroup.add(w);

      const rim = new THREE.Mesh(rimGeo, chromeMat);
      rim.rotation.z = Math.PI / 2;
      spinGroup.add(rim);
      {
        const sd = wx < 0 ? -1 : 1;
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(wheelRadius * 0.17, wheelRadius * 0.2, 0.04, 16), trimMat);
        cap.rotation.z = Math.PI / 2;
        cap.position.x = sd * (tireWidth / 2 + 0.02);
        spinGroup.add(cap);
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2;
          const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.03, 8), chromeMat);
          nut.rotation.z = Math.PI / 2;
          nut.position.set(sd * (tireWidth / 2 + 0.02), Math.sin(a) * wheelRadius * 0.3, Math.cos(a) * wheelRadius * 0.3);
          spinGroup.add(nut);
        }
      }
      if (type !== 'metropolitano') {
        // Pasarruedas: disco oscuro detrás del neumático
        const sd = wx < 0 ? -1 : 1;
        const arch = new THREE.Mesh(new THREE.CircleGeometry(wheelRadius * 1.16, 24), new THREE.MeshBasicMaterial({ color: 0x07090c }));
        arch.rotation.y = sd * Math.PI / 2;
        arch.position.set(sd * (width / 2 + 0.006), wy, wz);
        chassisGroup.add(arch);
      }
      // Radios y disco de freno visibles al girar
      const side = wx < 0 ? -1 : 1;
      for (let k = 0; k < 5; k++) {
        const spoke = new THREE.Mesh(roundBox(0.02, wheelRadius * 1.0, 0.05), trimMat);
        spoke.position.x = side * (tireWidth / 2 + 0.012);
        spoke.rotation.x = (k / 5) * Math.PI;
        spinGroup.add(spoke);
      }

      steerPivot.add(spinGroup);
      group.add(steerPivot);
      wheels.push(spinGroup);
      if (isFront) frontWheelPivots.push(steerPivot);
    });
  }

  group.position.set(x, y, z);
  group.rotation.y = angle;

  return {
    id,
    type,
    name,
    mesh: group,
    chassisGroup,
    wheels,
    frontWheelPivots,
    sirenRed,
    sirenBlue,
    sirenLight,
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    angle,
    speed: 0,
    maxSpeed,
    accel,
    handling,
    halfWidth: width / 2,
    halfLength: length / 2,
    hp: maxHp,
    maxHp,
    mass,
    centerOfGravity,
    suspensionStiffness,
    lateralGrip,
    handbrakeGrip,
    gear: 1,
    rpm: 900,
    shiftTimer: 0,
    engineSmokeTimer: 0,
    steerVisual: 0,
    pitchVisual: 0,
    rollVisual: 0,
    driftFactor: 0,
    aiTimer: Math.random() * 3,
    aiTargetAngle: angle,
    aiLaneOffset: 0,
    isDestroyed: false,
    isPoliceChaser: false,
  };
}

/**
 * Metric Standardized Humanoid NPC/Enemy Rig (1.80 m height) with Smooth Capsule & Sphere Geometry.
 * Supports non-hostile citizens, merchants, territorial gangs, PNP police, and SUAT tactical units.
 */
export function createEnemyModel(
  kind: NpcRole,
  contactShadowTex: THREE.CanvasTexture,
  region: 'sierra' | 'island' | 'lima' = 'lima'
): {
  mesh: THREE.Group;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftElbow: THREE.Object3D; rightElbow: THREE.Object3D;
  leftKnee: THREE.Object3D; rightKnee: THREE.Object3D;
  leftAnkle: THREE.Object3D; rightAnkle: THREE.Object3D;
  headGroup: THREE.Group;
  eyes: THREE.Mesh[];
  brows: THREE.Mesh[];
  mouth: THREE.Mesh;
  /** Articulaciones extra: columna, cuello, clavículas, muñecas, dedos y puntas de pie. */
  spine: THREE.Group; neck: THREE.Group;
  leftShoulder: THREE.Group; rightShoulder: THREE.Group;
  leftWrist: THREE.Group; rightWrist: THREE.Group;
  leftFingers: THREE.Group; rightFingers: THREE.Group;
  leftToe: THREE.Group; rightToe: THREE.Group;
} {
  const mesh = new THREE.Group();
  const shadowDisc = createContactShadow(contactShadowTex, 0.88, 0.88, 0.48);
  mesh.add(shadowDisc);

  // Variación de complexión por peatón: mantiene la altura para no alterar
  // navegación ni animaciones, y distribuye siluetas delgadas, medias,
  // corpulentas y atléticas sin convertirlas en caricaturas.
  const physiqueRoll = Math.random();
  const physique = physiqueRoll < 0.19 ? 'slim'
    : physiqueRoll < 0.61 ? 'average'
    : physiqueRoll < 0.82 ? 'heavy'
    : 'muscular';
  const physiqueScale = physique === 'slim' ? [0.87, 0.94]
    : physique === 'heavy' ? [1.19, 1.12]
    : physique === 'muscular' ? [1.10, 1.04]
    : [1, 1];

  const palettes = {
    sierra: { tops: [0x8b3f32, 0x9a633b, 0x315b4a, 0x754c70, 0xb47736, 0x3e6478, 0x6e4935], pants: [0x30343b, 0x4b453b, 0x343d4a, 0x55483d], shoes: [0x352a22, 0x47372b, 0x292d32] },
    island: { tops: [0xf0d9b5, 0x168aad, 0xe76f51, 0x2a9d8f, 0xf4a261, 0xf2e8cf, 0x457b9d], pants: [0x3c5360, 0x6b7f83, 0xddd2b8, 0x46515b], shoes: [0x514436, 0x9b7954, 0x3e4145] },
    lima: { tops: [0x334155, 0x0369a1, 0x475569, 0x7c2d12, 0x065f46, 0x4c5261, 0x8b3b43, 0x6b6255], pants: [0x1e293b, 0x374151, 0x4b5563, 0x263746], shoes: [0x202124, 0x3d3530, 0x4b5563] },
  }[region];

  // Los peatones usan prendas del mismo catálogo que el vestidor del jugador.
  // Se elige un conjunto propio por NPC; policía y SUAT conservan su uniforme.
  const chooseWardrobe = (slot: string, stores: string[]): WardrobeItem | undefined => {
    const pool = CATALOG.filter((item) => item.slot === slot && stores.includes(item.store) &&
      item.id !== 'torso_bare' && !item.id.endsWith('_none') && item.price >= 0);
    return pool.length ? pool[Math.floor(Math.random() * pool.length)] : undefined;
  };
  const casualStores = region === 'sierra' ? ['barrio', 'urbano'] : ['barrio', 'urbano', 'elegante'];
  const useWardrobe = kind === 'citizen' || kind === 'merchant' || kind === 'gang';
  const npcTop = useWardrobe ? chooseWardrobe('torso', casualStores) : undefined;
  const npcLegs = useWardrobe ? chooseWardrobe('legs', casualStores) : undefined;
  const npcShoes = useWardrobe ? chooseWardrobe('shoes', casualStores) : undefined;
  const npcCap = useWardrobe ? chooseWardrobe('cap', casualStores) : undefined;
  const npcBag = useWardrobe ? chooseWardrobe('backpack', casualStores) : undefined;
  const npcHair = useWardrobe ? chooseWardrobe('hair', ['barberia']) : undefined;
  const npcFacial = useWardrobe ? chooseWardrobe('facial', ['barberia']) : undefined;
  // Accesorios con probabilidad propia para que no todos lleven de todo.
  const maybe = (p: number, slot: string, stores: string[]) => (useWardrobe && Math.random() < p ? chooseWardrobe(slot, stores) : undefined);
  const npcGlasses = maybe(0.24, 'glasses', casualStores);
  const npcChain = maybe(region === 'sierra' ? 0.06 : 0.17, 'chain', casualStores);
  const npcWatch = maybe(0.2, 'watch', casualStores);
  const npcEarring = maybe(0.1, 'earring', ['elegante']);
  const npcRing = maybe(0.08, 'ring', ['elegante']);

  const torsoColor =
    kind === 'suat'
      ? 0x090d16
      : kind === 'police'
      ? 0x1e3a8a
      : kind === 'nurse' || kind === 'doctor'
      ? 0xf1f5f9
      : kind === 'serenazgo'
      ? 0x166534
      : kind === 'gang'
      ? 0x9f1239
      : kind === 'merchant'
      ? (npcTop?.color ?? (region === 'island' ? 0x168aad : region === 'sierra' ? 0x9a633b : 0xd97706))
      : (npcTop?.color ?? palettes.tops[Math.floor(Math.random() * palettes.tops.length)]);
  const pantsColor = kind === 'suat' ? 0x111827 : kind === 'police' ? 0x0f172a : kind === 'nurse' ? 0x1e3a8a : kind === 'doctor' ? 0x334155 : kind === 'serenazgo' ? 0x14532d : (npcLegs?.color ?? palettes.pants[Math.floor(Math.random() * palettes.pants.length)]);
  const shoeColor = kind === 'suat' ? 0x111827 : kind === 'police' ? 0x111827 : (npcShoes?.color ?? palettes.shoes[Math.floor(Math.random() * palettes.shoes.length)]);
  const skinPalette = [0xf0c49d, 0xdca47d, 0xc98d68, 0xa96f50, 0x87583f, 0x704832];
  const hairRoll = Math.random();
  const hairPalette = hairRoll < 0.06 ? [0x8d8d8d, 0xb8b8b8] : hairRoll < 0.1 ? [0xc9a35a, 0x7a3b22] : hairRoll < 0.13 ? [0x2563eb, 0xdb2777, 0x16a34a] : [0x171311, 0x2b211c, 0x49352b, 0x5a4638, 0x171b22];
  const skinMat = new THREE.MeshStandardMaterial({
    color: skinPalette[Math.floor(Math.random() * skinPalette.length)],
    roughness: 0.68,
  });
  const torsoMat = new THREE.MeshStandardMaterial({ color: torsoColor, roughness: 0.56 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.72 });
  const applyFabric = (mat: THREE.MeshStandardMaterial, item: WardrobeItem | undefined) => {
    if (!item?.pattern || item.color === undefined) return;
    const tex = patternTexture(item.pattern, item.color, item.color2 ?? 0xf8fafc);
    mat.map = tex;
    mat.color.setHex(0xffffff);
    if (item.pattern === 'cuero') { mat.roughness = 0.4; mat.metalness = 0.1; }
  };
  if (kind !== 'gang') applyFabric(torsoMat, npcTop);
  applyFabric(pantsMat, npcLegs);
  texturizeSkin(skinMat);
  texturizeFabric(torsoMat);
  texturizeFabric(pantsMat, ((pantsColor & 0xff) > ((pantsColor >> 16) & 0xff)) && kind !== 'police' && kind !== 'suat');
  const hairMat = new THREE.MeshStandardMaterial({
    color: hairPalette[Math.floor(Math.random() * hairPalette.length)],
    roughness: 0.86,
  });
  texturizeHair(hairMat);
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf4eee4, roughness: 0.42 });
  const irisMat = new THREE.MeshStandardMaterial({ color: [0x3b2418, 0x4b3424, 0x253b49, 0x171717][Math.floor(Math.random() * 4)], roughness: 0.35 });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x08090b });
  const browMat = new THREE.MeshStandardMaterial({ color: hairMat.color, roughness: 0.9 });
  const mouthMat = new THREE.MeshStandardMaterial({ color: 0x713f3a, roughness: 0.82 });

  // Variedad corporal: desde delgados hasta fornidos, algunos con barriga.
  const npcMus = 0.25 + Math.random() * 0.7;
  const npcBelly = Math.random() < 0.22 ? 0.15 + Math.random() * 0.6 : 0;
  const npcShape: TorsoShape = { muscle: npcMus, lean: 1 - npcBelly, belly: npcBelly };
  const armProfileNpc = limbProfileFor(ARM_PROFILE, npcMus);
  const legProfileNpc = limbProfileFor(LEG_PROFILE, npcMus);
  const torso = new THREE.Mesh(createAthleticTorsoGeometry(0.44, 0.56, 0.25, npcShape), torsoMat);
  torso.position.y = 1.15;
  torso.castShadow = true;
  mesh.add(torso);

  // Uniformes de servicios públicos: siluetas y colores legibles a distancia.
  if (kind === 'nurse' || kind === 'doctor') {
    const coatTrim = new THREE.MeshStandardMaterial({ color: kind === 'nurse' ? 0x2563eb : 0x94a3b8, roughness: 0.82 });
    for (const side of [-1, 1]) {
      const lapel = new THREE.Mesh(createBeveledBoxGeometry(0.105, 0.38, 0.025, 0.012, 2), coatTrim);
      lapel.position.set(side * 0.105, 1.22, 0.145);
      lapel.rotation.z = side * -0.12;
      mesh.add(lapel);
    }
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.085, 0.012), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65 }));
    badge.position.set(0.145, 1.31, 0.146);
    mesh.add(badge);
    const crossMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.052, 0.008), crossMat);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.018, 0.008), crossMat);
    crossV.position.set(0.145, 1.31, 0.155);
    crossH.position.copy(crossV.position);
    mesh.add(crossV, crossH);
    // Estetoscopio sencillo, sin sobrecargar el modelo.
    const tube = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.009, 6, 18, Math.PI), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.25 }));
    tube.rotation.z = Math.PI;
    tube.position.set(0, 1.28, 0.15);
    mesh.add(tube);
  } else if (kind === 'serenazgo') {
    const reflective = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.48, metalness: 0.12 });
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.465, 0.045, 0.275), reflective);
    band.position.set(0, 1.02, 0.012);
    mesh.add(band);
    const chestPatch = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.065, 0.014), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.75 }));
    chestPatch.position.set(-0.13, 1.32, 0.145);
    mesh.add(chestPatch);
    const lettering = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.018, 0.008), new THREE.MeshBasicMaterial({ color: 0x14532d }));
    lettering.position.set(-0.13, 1.32, 0.155);
    mesh.add(lettering);
  }

  if (useWardrobe && npcTop) {
    const detailMat = new THREE.MeshStandardMaterial({
      color: npcTop.color2 ?? (npcTop.store === 'elegante' ? 0xc7b58a : 0xe5e7eb),
      roughness: 0.78,
    });
    if (npcTop.tee || npcTop.openFront) {
      const inner = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.39, 0.018), new THREE.MeshStandardMaterial({ color: npcTop.color2 ?? 0xe5e7eb, roughness: 0.88 }));
      inner.position.set(0, 1.14, 0.137);
      mesh.add(inner);
    }
    if (npcTop.tie !== undefined) {
      const tieMat = new THREE.MeshStandardMaterial({ color: npcTop.tie, roughness: 0.5 });
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.25, 0.012), tieMat);
      blade.position.set(0, 1.2, 0.166);
      const knot = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.04, 0.02), tieMat);
      knot.position.set(0, 1.34, 0.165);
      mesh.add(blade, knot);
    }
    if (npcTop.lapel || npcTop.openFront) {
      for (const side of [-1, 1]) {
        const lapel = new THREE.Mesh(createBeveledBoxGeometry(0.095, 0.34, 0.035, 0.012, 2), detailMat);
        lapel.position.set(side * 0.105, 1.23, 0.158);
        lapel.rotation.z = side * -0.18;
        mesh.add(lapel);
      }
    } else if (npcTop.zip) {
      const zip = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.43, 0.012), new THREE.MeshStandardMaterial({ color: 0xc4cbd3, metalness: 0.7, roughness: 0.35 }));
      zip.position.set(0, 1.16, 0.137);
      mesh.add(zip);
    }
  }

  const headGroup = new THREE.Group();
  headGroup.position.y = 1.61;
  mesh.add(headGroup);
  const eyes: THREE.Mesh[] = [];
  const brows: THREE.Mesh[] = [];
  const head = new THREE.Mesh(createHeadGeometry({ rx: 0.128, ry: 0.144, rz: 0.128, eyeY: 0.028, eyeSpacing: 0.048, noseY: -0.008, mouthY: -0.045 }), skinMat);
  head.scale.set(0.95 + Math.random() * 0.1, 0.97 + Math.random() * 0.08, 1);
  head.position.y = 0;
  head.castShadow = true;
  headGroup.add(head);

  // Rostro 3D orientado hacia el frente del NPC (+Z), con pequeñas variaciones
  // por individuo para evitar la repetición de cabezas lisas.
  const eyeY = 1.638 + (Math.random() - 0.5) * 0.012;
  const eyeSpacing = 0.043 + Math.random() * 0.012;
  const eyeScale = 0.82 + Math.random() * 0.34;
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022 * eyeScale, 24, 16), eyeWhiteMat);
    eye.scale.set(1.08, 0.78, 0.48);
    eye.position.set(side * eyeSpacing, eyeY - 1.61, 0.116);
    eyes.push(eye);
    headGroup.add(eye);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.010, 24, 16), irisMat);
    iris.position.set(side * eyeSpacing, eyeY - 1.611, 0.128);
    headGroup.add(iris);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 24, 16), pupilMat);
    pupil.position.set(side * eyeSpacing, eyeY - 1.611, 0.133);
    headGroup.add(pupil);
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.035, 3, 6), browMat);
    brow.position.set(side * eyeSpacing, eyeY + 0.027 - 1.61, 0.119);
    brow.rotation.z = side * (Math.random() * 0.12);
    brows.push(brow);
    headGroup.add(brow);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.026, 24, 16), skinMat);
    ear.scale.set(0.62, 1.0, 0.55);
    ear.position.set(side * 0.124, -0.005, 0);
    headGroup.add(ear);
  }
  const mouth = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.035, 3, 7).rotateZ(Math.PI / 2), mouthMat);
  mouth.scale.set(1.0, 0.65, 0.45);
  mouth.position.set(0, -0.045, 0.123);
  mouth.rotation.z = (Math.random() - 0.5) * 0.12;
  headGroup.add(mouth);
  if (Math.random() < 0.32 && kind !== 'suat') {
    const beard = new THREE.Mesh(new THREE.SphereGeometry(0.085, 24, 16, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.32), hairMat);
    beard.scale.set(0.95, 0.72, 0.55);
    beard.position.set(0, -0.055, 0.075);
    headGroup.add(beard);
  }

  if (useWardrobe && npcCap && npcCap.id !== 'cap_none') {
    const capMat = new THREE.MeshStandardMaterial({ color: npcCap.color ?? 0x334155, roughness: 0.82 });
    const capMat2 = new THREE.MeshStandardMaterial({ color: npcCap.color2 ?? npcCap.color ?? 0xfacc15, roughness: 0.85 });
    const cs = npcCap.capStyle ?? 'cap';
    const dome = (r: number, sy: number, y: number, mat: THREE.Material) => {
      const d = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), mat);
      d.scale.set(1.05, sy, 1.04); d.position.set(0, y, 0); headGroup.add(d); return d;
    };
    const brimAt = (z: number, y = 0.12) => {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.025, 16), capMat);
      b.scale.set(1, 1, 0.7); b.position.set(0, y, z); headGroup.add(b);
    };
    if (cs === 'beanie' || cs === 'chullo') {
      dome(0.152, 0.95, 0.15, capMat);
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.02, 6, 16), cs === 'chullo' ? capMat2 : capMat);
      cuff.rotation.x = Math.PI / 2; cuff.position.y = 0.13; headGroup.add(cuff);
      if (cs === 'chullo') {
        for (const sd of [-1, 1]) {
          const flap = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.12, 3, 6), capMat);
          flap.position.set(sd * 0.125, 0.04, 0.01); headGroup.add(flap);
        }
        const pom = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), capMat2);
        pom.position.y = 0.3; headGroup.add(pom);
      }
    } else if (cs === 'straw') {
      dome(0.14, 0.75, 0.15, capMat);
      const wide = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.012, 20), capMat);
      wide.position.y = 0.13; headGroup.add(wide);
    } else if (cs === 'visor') {
      brimAt(0.055);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.012, 6, 16), capMat);
      band.rotation.x = Math.PI / 2; band.position.y = 0.15; headGroup.add(band);
    } else {
      dome(0.148, 0.8, 0.085, capMat);
      brimAt(cs === 'capBack' ? -0.06 : 0.06, 0.075);
    }
  }

  // Lentes
  if (npcGlasses && kind !== 'suat') {
    const gs = npcGlasses.glassStyle ?? 'shades';
    const frame = new THREE.MeshStandardMaterial({ color: gs === 'aviator' || gs === 'round' ? 0xe0b43a : 0x111827, metalness: 0.6, roughness: 0.3 });
    const lens = new THREE.MeshStandardMaterial({ color: gs === 'round' ? 0xbfdbfe : gs === 'sport' ? 0x38bdf8 : 0x1f2937, roughness: 0.15, metalness: 0.4, transparent: true, opacity: gs === 'round' ? 0.4 : 0.85 });
    if (gs === 'sport') {
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), lens);
      l.scale.set(1.5, 0.4, 0.5); l.position.set(0, 0.0, 0.118); headGroup.add(l);
    } else {
      for (const sd of [-1, 1]) {
        const l = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 8), lens);
        l.scale.set(1, gs === 'round' ? 1 : 0.85, 0.3); l.position.set(sd * 0.047, 0.0, 0.128); headGroup.add(l);
        const r = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.0045, 6, 14), frame);
        r.position.set(sd * 0.047, 0.0, 0.131); headGroup.add(r);
      }
      const br = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.006, 0.006), frame);
      br.position.set(0, 0.008, 0.133); headGroup.add(br);
    }
  }
  if (npcEarring) {
    const em = new THREE.MeshStandardMaterial({ color: npcEarring.color ?? 0xfacc15, metalness: 0.85, roughness: 0.25 });
    for (const sd of [-1, 1]) {
      const e = npcEarring.jewelStyle === 'hoop' ? new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.004, 6, 12), em) : new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), em);
      e.position.set(sd * 0.127, -0.03, 0.005); e.rotation.y = Math.PI / 2; headGroup.add(e);
    }
  }

  if (kind === 'suat') {
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.155, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.45 })
    );
    helmet.position.set(0, 0.02, 0);
    headGroup.add(helmet);

    const visor = new THREE.Mesh(
      createBeveledBoxGeometry(0.24, 0.07, 0.05, 0.015, 2),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    visor.position.set(0, 0.02, 0.12);
    headGroup.add(visor);
  } else if (kind === 'police') {
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.145, 0.155, 0.08, 20),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.52 })
    );
    cap.position.set(0, 0.13, 0.01);
    headGroup.add(cap);
  } else if (kind === 'nurse') {
    const capMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.82 });
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.055, 18), capMat);
    cap.position.set(0, 0.1, 0);
    headGroup.add(cap);
    const crossMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.05, 0.008), crossMat);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.018, 0.008), crossMat);
    crossV.position.set(0, 0.13, 0.146);
    crossH.position.copy(crossV.position);
    headGroup.add(crossV, crossH);
  } else if (kind === 'doctor') {
    const hairCover = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.36), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 }));
    hairCover.position.set(0, 0.012, -0.005);
    hairCover.rotation.x = -0.3;
    headGroup.add(hairCover);
  } else if (kind === 'serenazgo') {
    const capMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.7 });
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.155, 0.075, 20), capMat);
    cap.position.set(0, 0.105, 0.01);
    headGroup.add(cap);
    const badge = new THREE.Mesh(new THREE.CircleGeometry(0.027, 12), new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.45, roughness: 0.45 }));
    badge.position.set(0, 0.105, 0.152);
    headGroup.add(badge);
  } else if (kind === 'gang') {
    const bandana = new THREE.Mesh(
      new THREE.CylinderGeometry(0.138, 0.142, 0.08, 20),
      new THREE.MeshStandardMaterial({ color: 0xbe123c, roughness: 0.7 })
    );
    bandana.position.y = 0.10;
    headGroup.add(bandana);
  } else {
    const styleName = npcHair?.hairStyle;
    const hairStyle = styleName === 'bald' ? 4
      : styleName === 'buzz' || styleName === 'crew' ? 1
      : styleName === 'pompadour' || styleName === 'mohawk' ? 2
      : styleName === 'long' || styleName === 'bun' || styleName === 'braids' || styleName === 'mullet' ? 3
      : styleName === 'fade' || styleName === 'undercut' || styleName === 'afro' || styleName === 'curly' ? 0
      : Math.floor(Math.random() * 4);
    const hair = new THREE.Mesh(
      hairStyle === 0
        ? new THREE.SphereGeometry(0.142, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.58)
        : hairStyle === 1
        ? new THREE.SphereGeometry(0.139, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.42)
        : new THREE.SphereGeometry(0.145, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.66),
      hairMat
    );
    hair.scale.set((hairStyle === 2 ? 1.04 : 1) * 1.05, (hairStyle === 3 ? 0.82 : 1) * 1.03, 1.07);
    hair.position.set(0, 0.02, -0.012);
    // Inclinado hacia atrás: la línea del pelo queda en la frente y deja ver cejas y ojos.
    hair.rotation.x = hairStyle === 1 ? -0.25 : hairStyle === 3 ? -0.95 : -0.6;
    hair.visible = hairStyle !== 4;
    headGroup.add(hair);
    if (styleName === 'mohawk' || styleName === 'pompadour') {
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.12, 0.22), hairMat);
      crest.position.set(0, 0.09, -0.005);
      headGroup.add(crest);
    }
    if (styleName === 'afro') {
      const afro = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 10), hairMat);
      afro.position.set(0, 0.07, -0.01); headGroup.add(afro);
    }
    if (styleName === 'curly') {
      for (let i = 0; i < 11; i++) {
        const th = (i / 11) * Math.PI * 2, ph = 0.4 + (i % 3) * 0.3;
        const c = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), hairMat);
        c.position.set(Math.sin(th) * Math.sin(ph) * 0.15, 0.03 + Math.cos(ph) * 0.15, Math.cos(th) * Math.sin(ph) * 0.14 - 0.01);
        headGroup.add(c);
      }
    }
    if (styleName === 'mullet') {
      const nape = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), hairMat);
      nape.scale.set(1.1, 1.5, 0.6); nape.position.set(0, -0.08, -0.115); headGroup.add(nape);
    }
    if (styleName === 'braids') {
      for (let i = 0; i < 7; i++) {
        const th = ((60 + i * 40) * Math.PI) / 180;
        const br = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.2, 3, 6), hairMat);
        br.position.set(Math.sin(th) * 0.13, -0.09, Math.cos(th) * 0.12); headGroup.add(br);
      }
    }
    if (styleName === 'bun') {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), hairMat);
      bun.position.set(0, -0.015, -0.12);
      headGroup.add(bun);
    }
    if (styleName === 'long') {
      const backHair = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.16, 3, 8), hairMat);
      backHair.position.set(0, -0.095, -0.09);
      headGroup.add(backHair);
    }
    if (hairStyle === 2) {
      const sidePart = new THREE.Mesh(new THREE.SphereGeometry(0.09, 24, 16), hairMat);
      sidePart.scale.set(0.55, 0.7, 0.7);
      sidePart.position.set(-0.105, 0.03, 0.01);
      headGroup.add(sidePart);
    }
  }

  const npcSleeve: 'long' | 'short' | 'none' = useWardrobe && npcTop ? (npcTop.bare ? 'none' : npcTop.sleeves ?? 'long') : 'long';
  // Joyería de pecho y muñeca
  if (npcChain) {
    const ch = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.008, 6, 20), new THREE.MeshStandardMaterial({ color: npcChain.color ?? 0xfacc15, metalness: 0.9, roughness: 0.22 }));
    ch.rotation.x = Math.PI / 2 + 0.35; ch.position.set(0, 1.38, 0.04); mesh.add(ch);
    if (npcChain.pendant) {
      const dj = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.9, roughness: 0.2 }));
      dj.position.set(0, 1.3, 0.155); mesh.add(dj);
    }
  }
  // Brazos articulados: hombro (leftArm/rightArm) → codo → antebrazo. Mismas mallas que el jugador.
  const upperArmMat = npcSleeve === 'none' ? skinMat : torsoMat;
  const foreArmMat = npcSleeve === 'long' ? torsoMat : skinMat;
  const makeArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.3, 1.38, 0);
    const upper = new THREE.Mesh(armUpperGeo(npcMus), upperArmMat);
    upper.position.y = -0.14; upper.castShadow = true;
    arm.add(upper);
    if (npcSleeve === 'none') {
      const strap = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), torsoMat);
      strap.scale.set(1, 0.6, 1); strap.position.y = -0.01; arm.add(strap);
    }
    const elbow = new THREE.Group();
    elbow.position.y = -0.29;
    arm.add(elbow);
    const fore = new THREE.Mesh(armLowerGeo(npcMus), foreArmMat);
    fore.position.y = -0.14; fore.castShadow = true;
    elbow.add(fore);
    // Muñeca → mano (palma) → dedos con curvatura propia y pulgar.
    const wrist = new THREE.Group();
    wrist.position.y = -0.285;
    elbow.add(wrist);
    const palm = new THREE.Mesh(createPalmGeometry(0.066, 0.078, 0.034), skinMat);
    palm.position.y = -0.04; palm.castShadow = true;
    wrist.add(palm);
    const fingers = new THREE.Group();
    fingers.position.set(0, -0.08, 0);
    wrist.add(fingers);
    for (let f = 0; f < 4; f++) {
      const finger = new THREE.Mesh(createFingerGeometry(f === 1 || f === 2 ? 0.05 : 0.042, 0.0085), skinMat);
      finger.position.set((f - 1.5) * 0.0165, -0.03, 0);
      fingers.add(finger);
    }
    const thumb = new THREE.Mesh(createFingerGeometry(0.04, 0.0105), skinMat);
    thumb.position.set(side * -0.042, -0.04, 0.012);
    thumb.rotation.z = side * -0.35;
    wrist.add(thumb);
    mesh.add(arm);
    return { arm, elbow, wrist, fingers };
  };
  const { arm: leftArm, elbow: leftElbow, wrist: leftWrist, fingers: leftFingers } = makeArm(-1);
  const { arm: rightArm, elbow: rightElbow, wrist: rightWrist, fingers: rightFingers } = makeArm(1);
  if (npcWatch) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.067, 0.067, 0.035, 12), new THREE.MeshStandardMaterial({ color: npcWatch.color ?? 0x9ca3af, metalness: 0.85, roughness: 0.3 }));
    w.position.y = -0.24; leftElbow.add(w);
  }
  if (npcRing) {
    const rg = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.007, 6, 12), new THREE.MeshStandardMaterial({ color: npcRing.color ?? 0xfacc15, metalness: 0.9, roughness: 0.2 }));
    rg.rotation.x = Math.PI / 2; rg.position.y = -0.275; rightElbow.add(rg);
  }
  if (kind === 'gang' || kind === 'police' || kind === 'suat') {
    const gun = new THREE.Mesh(
      createBeveledBoxGeometry(0.055, 0.075, 0.32, 0.015, 2),
      new THREE.MeshStandardMaterial({ color: 0x090d16, metalness: 0.85, roughness: 0.25 })
    );
    gun.position.set(0, -0.27, 0.14);
    rightElbow.add(gun);
  }

  // Piernas articuladas: cadera → rodilla → tobillo. Shorts/bermudas dejan ver la piel en el tramo que no cubren.
  const shoeMat = new THREE.MeshStandardMaterial({ color: shoeColor, roughness: 0.86 });
  texturizeLeather(shoeMat);
  const shoeStyle = useWardrobe ? npcShoes?.shoeStyle ?? 'sneaker' : 'sneaker';
  const shortFrac = useWardrobe && npcLegs?.shorts ? npcLegs.shortLen ?? 0.55 : 1;
  const makeLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.13, 0.84, 0);
    const upper = new THREE.Mesh(legUpperGeo(npcMus), pantsMat);
    upper.position.y = -0.19; upper.castShadow = true;
    leg.add(upper);
    const knee = new THREE.Group();
    knee.position.y = -0.39;
    leg.add(knee);
    const lower = new THREE.Mesh(legLowerGeo(npcMus), pantsMat);
    lower.position.y = -0.19; lower.castShadow = true;
    knee.add(lower);
    if (shortFrac < 1) {
      for (const [seg, parent, f] of [[upper, leg, Math.min(1, shortFrac / 0.5)], [lower, knee, Math.max(0, (shortFrac - 0.5) / 0.5)]] as const) {
        const skin = new THREE.Mesh(seg.geometry, skinMat);
        skin.position.copy(seg.position);
        parent.add(skin);
        seg.scale.set(1.05, Math.max(0.001, f), 1.05);
        seg.position.y = -0.19 * f;
        seg.visible = f > 0.01;
      }
    }
    const ankle = new THREE.Group();
    ankle.position.y = -0.37;
    knee.add(ankle);
    // Pie en dos piezas: talón y antepié, articulados en la punta para despegar al caminar.
    const shoe = new THREE.Mesh(createShoeHeelGeometry(0.17, 0.11, 0.17), shoeMat);
    shoe.position.set(0, -0.045, -0.02);
    ankle.add(shoe);
    const toe = new THREE.Group();
    toe.position.set(0, -0.05, 0.065);
    ankle.add(toe);
    const forefoot = new THREE.Mesh(createShoeToeGeometry(0.17, 0.085, 0.13, shoeStyle === 'dress' ? 'pointed' : 'sneaker'), shoeMat);
    forefoot.position.set(0, 0.0, 0.065);
    if (shoeStyle === 'dress') forefoot.scale.set(0.88, 0.9, 1.1);
    else if (shoeStyle === 'sandal') forefoot.scale.set(1, 0.55, 1);
    toe.add(forefoot);
    if (shoeStyle === 'boot' || shoeStyle === 'high') {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.1, shoeStyle === 'boot' ? 0.3 : 0.17, 12), shoeMat);
      shaft.position.set(0, shoeStyle === 'boot' ? 0.1 : 0.02, 0);
      ankle.add(shaft);
      if (shoeStyle === 'boot') shoe.scale.set(1.05, 1.1, 1.05);
    } else if (shoeStyle === 'dress') shoe.scale.set(0.88, 0.9, 1.1);
    else if (shoeStyle === 'sandal') shoe.scale.set(1, 0.5, 1);
    mesh.add(leg);
    return { leg, knee, ankle, toe };
  };
  const { leg: leftLeg, knee: leftKnee, ankle: leftAnkle, toe: leftToe } = makeLeg(-1);
  const { leg: rightLeg, knee: rightKnee, ankle: rightAnkle, toe: rightToe } = makeLeg(1);

  // Prendas regionales por capas: siluetas reconocibles sin cambiar el esqueleto.
  if (kind !== 'police' && kind !== 'suat' && kind !== 'nurse' && kind !== 'doctor' && kind !== 'serenazgo') {
    if (region === 'sierra') {
      const ponchoMat = new THREE.MeshStandardMaterial({ color: [0x9a3f35, 0x365d4a, 0x8a6535, 0x694b78][Math.floor(Math.random() * 4)], roughness: 0.94 });
      const poncho = new THREE.Mesh(createBeveledBoxGeometry(0.58, 0.5, 0.31, 0.045, 2), ponchoMat);
      poncho.position.set(0, 1.12, 0.015);
      poncho.rotation.z = (Math.random() - 0.5) * 0.06;
      mesh.add(poncho);
      const hem = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.045, 0.32), new THREE.MeshStandardMaterial({ color: 0xd6b56d, roughness: 0.9 }));
      hem.position.set(0, 0.86, 0.018);
      mesh.add(hem);
      if (Math.random() < 0.62) {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.055, 18), new THREE.MeshStandardMaterial({ color: [0x8b3f32, 0x315b4a, 0x463d36][Math.floor(Math.random() * 3)], roughness: 0.9 }));
        cap.position.set(0, 0.15, 0);
        headGroup.add(cap);
      }
      if (Math.random() < 0.35) {
        const scarf = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.29), new THREE.MeshStandardMaterial({ color: 0xc77b37, roughness: 0.95 }));
        scarf.position.set(0, 1.43, 0.025);
        mesh.add(scarf);
      }
    } else if (region === 'island') {
      if (Math.random() < 0.56) {
        const overshirt = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.57, 0.27), new THREE.MeshStandardMaterial({ color: [0xf4e7c7, 0x168aad, 0xe76f51][Math.floor(Math.random() * 3)], roughness: 0.78 }));
        overshirt.position.set(0, 1.15, -0.012);
        mesh.add(overshirt);
      }
      if (Math.random() < 0.48) {
        const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.035, 20), new THREE.MeshStandardMaterial({ color: 0xc8a56b, roughness: 1 }));
        hat.position.set(0, 0.16, 0);
        headGroup.add(hat);
      }
      if (Math.random() < 0.34) {
        const apron = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.035), new THREE.MeshStandardMaterial({ color: 0xf1eee4, roughness: 0.96 }));
        apron.position.set(0, 0.98, 0.145);
        mesh.add(apron);
      }
    } else {
      if (!npcTop?.pattern && !npcTop?.lapel && !npcTop?.openFront && !npcTop?.zip && npcSleeve === 'long' && Math.random() < 0.12) {
        const jacket = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.59, 0.29), new THREE.MeshStandardMaterial({ color: [0x27364a, 0x6b6255, 0x7c3841, 0x3c5962][Math.floor(Math.random() * 4)], roughness: 0.82 }));
        jacket.position.set(0, 1.15, -0.018);
        mesh.add(jacket);
      }
      if (npcBag?.id !== 'backpack_none' && (npcBag?.id === 'backpack_default' || Math.random() < 0.16)) {
        const backpack = new THREE.Mesh(createBeveledBoxGeometry(0.31, 0.38, 0.13, 0.025, 2), new THREE.MeshStandardMaterial({ color: npcBag?.color ?? [0x293b37, 0x554a3b, 0x26364a][Math.floor(Math.random() * 3)], roughness: 0.9 }));
        backpack.position.set(0, 1.15, -0.19);
        backpack.castShadow = true;
        mesh.add(backpack);
      }
    }
  }

  // Siluetas urbanas más legibles: accesorios de bajo coste, con variedad
  // individual para que los peatones no parezcan clones a distancia.
  if (kind === 'citizen' || kind === 'merchant' || kind === 'gang') {
    const accentColors = region === 'sierra'
      ? [0xd6b56d, 0xc66b45, 0x4f8067, 0xe0c28a]
      : region === 'island'
      ? [0xf4d58d, 0x2a9d8f, 0xe76f51, 0x168aad]
      : [0xf59e0b, 0x38a3a5, 0xc65d68, 0x8b9a46];
    const accent = new THREE.MeshStandardMaterial({
      color: accentColors[Math.floor(Math.random() * accentColors.length)],
      roughness: 0.82,
    });
    // Ribete visible en el pecho y mangas, sin cubrir la prenda principal.
    if (!npcTop) {
      const chestStripe = new THREE.Mesh(new THREE.BoxGeometry(0.455, 0.055, 0.266), accent);
      chestStripe.position.set(0, 1.22, 0.145);
      chestStripe.castShadow = false;
      mesh.add(chestStripe);
    }

    if (Math.random() < (region === 'sierra' ? 0.48 : 0.34)) {
      const bagMat = new THREE.MeshStandardMaterial({
        color: [0x3b342b, 0x334b52, 0x66513b, 0x28384a][Math.floor(Math.random() * 4)],
        roughness: 0.94,
      });
      const bag = new THREE.Mesh(createBeveledBoxGeometry(0.29, 0.34, 0.13, 0.025, 2), bagMat);
      bag.position.set(0.2, 1.02, -0.19);
      bag.rotation.z = -0.12;
      bag.castShadow = false;
      mesh.add(bag);
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.58, 0.045), bagMat);
      strap.position.set(0.13, 1.18, 0.12);
      strap.rotation.z = -0.28;
      mesh.add(strap);
    }

    if (!npcCap && Math.random() < (region === 'island' ? 0.2 : 0.3)) {
      const capMat = new THREE.MeshStandardMaterial({
        color: [0x263746, 0x8b3f32, 0x315b4a, 0x9a633b][Math.floor(Math.random() * 4)],
        roughness: 0.88,
      });
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.148, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), capMat);
      cap.scale.set(1.05, 0.8, 1.04);
      cap.position.set(0, 0.075, 0);
      headGroup.add(cap);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.025, 16), capMat);
      brim.scale.set(1, 1, 0.7);
      brim.position.set(0, 0.07, 0.06);
      headGroup.add(brim);
    }

    if (kind === 'merchant' || Math.random() < 0.18) {
      const wristband = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.075, 10), accent);
      wristband.rotation.z = Math.PI / 2;
      wristband.position.set(0.31, 1.05, 0.015);
      wristband.castShadow = false;
      mesh.add(wristband);
    }
  }

  // Tatuajes procedurales del catálogo del jugador: solo en peatones civiles,
  // con tinta discreta y colocada sobre piel expuesta (no sobre las mangas).
  if (useWardrobe && npcTop && Math.random() < 0.38) {
    const sleeve = npcTop.sleeves ?? 'long';
    if (sleeve !== 'long') {
      const tattooItems = CATALOG.filter((item) => item.slot === 'tattoo' && item.tattooZone?.startsWith('arm') && item.tattooArt);
      const armChoices = (['armL', 'armR'] as const).filter(() => Math.random() < 0.58);
      const makeInkTexture = (art: string): THREE.CanvasTexture => {
        const canvas = document.createElement('canvas');
        canvas.width = 96;
        canvas.height = 160;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.strokeStyle = '#24201d';
          ctx.fillStyle = '#24201d';
          ctx.lineWidth = 4;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          // Motivo ilustrado compacto, con variación por arte del catálogo.
          const seed = [...art].reduce((sum, char) => sum + char.charCodeAt(0), 0);
          ctx.beginPath();
          if (seed % 4 === 0) {
            ctx.arc(48, 78, 28, 0, Math.PI * 2);
            ctx.moveTo(48, 42); ctx.lineTo(48, 114);
            ctx.moveTo(17, 78); ctx.lineTo(79, 78);
          } else if (seed % 4 === 1) {
            ctx.moveTo(48, 20); ctx.bezierCurveTo(8, 55, 18, 105, 48, 138);
            ctx.bezierCurveTo(78, 105, 88, 55, 48, 20);
            ctx.moveTo(48, 34); ctx.lineTo(48, 124);
          } else if (seed % 4 === 2) {
            ctx.moveTo(48, 18); ctx.lineTo(72, 65); ctx.lineTo(48, 138);
            ctx.lineTo(24, 65); ctx.closePath();
            ctx.moveTo(27, 65); ctx.lineTo(69, 65);
          } else {
            ctx.arc(48, 78, 25, 0, Math.PI * 2);
            ctx.arc(48, 78, 12, 0, Math.PI * 2);
            ctx.moveTo(48, 18); ctx.lineTo(48, 42);
            ctx.moveTo(48, 114); ctx.lineTo(48, 138);
          }
          ctx.stroke();
          ctx.font = 'bold 13px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(art.slice(0, 8).toUpperCase(), 48, 153);
        }
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.needsUpdate = true;
        return texture;
      };
      for (const zone of armChoices) {
        const item = tattooItems[Math.floor(Math.random() * tattooItems.length)];
        if (!item) continue;
        const arm = zone === 'armL' ? leftElbow : rightElbow;
        const exposed = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.052, 0.19, 4, 8),
          skinMat
        );
        exposed.position.set(0, -0.12, 0.008);
        exposed.castShadow = true;
        exposed.visible = true;
        arm.add(exposed);
        const ink = new THREE.Mesh(
          new THREE.PlaneGeometry(0.075, 0.16),
          new THREE.MeshBasicMaterial({
            map: makeInkTexture(item.tattooArt ?? 'tribal'),
            transparent: true,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -2,
            side: THREE.DoubleSide,
          })
        );
        ink.position.set(0, -0.12, 0.059);
        ink.rotation.z = zone === 'armL' ? -0.08 : 0.08;
        arm.add(ink);
      }
    }
  }

  // Aplicar la anchura/profundidad al conjunto completo mantiene alineadas
  // prendas, accesorios y extremidades; la altura y los pivotes siguen iguales.
  // Columna, cuello y clavículas: todo lo que está sobre la cadera cuelga de la columna.
  const spine = new THREE.Group();
  spine.position.set(0, 0.95, 0);
  mesh.add(spine);
  for (const child of [...mesh.children]) {
    if (child === spine || child === leftLeg || child === rightLeg || child === shadowDisc) continue;
    spine.attach(child);
  }
  const neck = new THREE.Group();
  neck.position.set(0, 0.55, 0);
  spine.add(neck);
  neck.attach(headGroup);
  const makeShoulder = (arm: THREE.Object3D) => {
    const sh = new THREE.Group();
    spine.add(sh);
    sh.position.copy(arm.position);
    arm.position.set(0, 0, 0);
    sh.add(arm);
    return sh;
  };
  const leftShoulder = makeShoulder(leftArm);
  const rightShoulder = makeShoulder(rightArm);
  mesh.scale.set(physiqueScale[0], 1, physiqueScale[1]);
  if (physique === 'muscular') {
    leftArm.scale.set(1.12, 1, 1.08);
    rightArm.scale.set(1.12, 1, 1.08);
  } else if (physique === 'heavy') {
    leftArm.scale.set(1.06, 1, 1.04);
    rightArm.scale.set(1.06, 1, 1.04);
  }

  ensureUVs(mesh);
  return { mesh, leftArm, rightArm, leftLeg, rightLeg, leftElbow, rightElbow, leftKnee, rightKnee, leftAnkle, rightAnkle, headGroup, eyes, brows, mouth, spine, neck, leftShoulder, rightShoulder, leftWrist, rightWrist, leftFingers, rightFingers, leftToe, rightToe };
}

export function createPickupModel(kind: PickupKind): THREE.Group {
  const group = new THREE.Group();
  let color = 0x22c55e;
  if (kind === 'armor') color = 0x38bdf8;
  else if (kind === 'ammo') color = 0xfacc15;
  else if (kind === 'cash') color = 0x10b981;
  else if (kind === 'weapon_rpg') color = 0xef4444;
  else if (kind === 'weapon_shotgun') color = 0xf97316;

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.58, 0.05, 10, 26),
    new THREE.MeshBasicMaterial({ color })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.1;
  group.add(ring);

  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.36, 1),
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.45,
    })
  );
  core.position.y = 0.85;
  group.add(core);

  return group;
}

export function createBarrelModel(explosive: boolean): THREE.Group {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.36, 0.96, 20),
    new THREE.MeshStandardMaterial({
      color: explosive ? 0xb91c1c : 0x0369a1,
      roughness: 0.48,
      metalness: 0.45,
    })
  );
  body.position.y = 0.48;
  body.castShadow = true;
  group.add(body);

  const stripe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.37, 0.37, 0.16, 20),
    new THREE.MeshStandardMaterial({ color: explosive ? 0xeab308 : 0x38bdf8, roughness: 0.45 })
  );
  stripe.position.y = 0.5;
  group.add(stripe);

  return group;
}
