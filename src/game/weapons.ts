import * as THREE from 'three';
import type { WeaponCategoryId, WeaponId, WeaponSpec, WeaponState } from './types';

export interface WeaponWheelCategoryDef {
  id: WeaponCategoryId;
  label: string;
  shortLabel: string;
  weaponIds: WeaponId[];
}

export const WEAPON_WHEEL_CATEGORIES: WeaponWheelCategoryDef[] = [
  { id: 'rifle', label: 'Rifles de Asalto', shortLabel: 'Rifle', weaponIds: ['rifle'] },
  { id: 'sniper', label: 'Francotiradores', shortLabel: 'Franco', weaponIds: ['sniper'] },
  { id: 'heavy', label: 'Armamento Pesado', shortLabel: 'Pesada', weaponIds: ['rpg'] },
  { id: 'throwable', label: 'Arrojadizos', shortLabel: 'Arroj.', weaponIds: ['grenade', 'molotov'] },
  { id: 'melee', label: 'Cuerpo a Cuerpo', shortLabel: 'Melee', weaponIds: ['fists', 'bat', 'crowbar'] },
  { id: 'pistol', label: 'Pistolas', shortLabel: 'Pistola', weaponIds: ['pistol'] },
  { id: 'smg', label: 'Subfusiles', shortLabel: 'SMG', weaponIds: ['uzi'] },
  { id: 'shotgun', label: 'Escopetas', shortLabel: 'Escopeta', weaponIds: ['shotgun'] },
];

export const WEAPON_LIST: WeaponSpec[] = [
  {
    id: 'fists',
    category: 'melee',
    categoryLabel: 'Cuerpo a Cuerpo',
    slot: 1,
    name: 'Puños',
    shortName: 'Puños',
    fireMode: 'melee',
    damage: 16,
    pellets: 1,
    fireRate: 3.1,
    spread: 0,
    range: 1.7,
    projectileSpeed: 0,
    magSize: 0,
    maxReserve: 0,
    reloadTime: 0,
    recoilKick: 0.01,
    explosiveRadius: 0,
    tracerColor: 0xfde68a,
    accentHex: '#fde68a',
    driveByAllowed: false,
    damageScore: 20,
    rateScore: 70,
    accuracyScore: 100,
  },
  {
    id: 'bat',
    category: 'melee',
    categoryLabel: 'Cuerpo a Cuerpo',
    slot: 1,
    name: 'Bate Urbano',
    shortName: 'Bate',
    fireMode: 'melee',
    damage: 45,
    pellets: 1,
    fireRate: 2.2,
    spread: 0,
    range: 2.4,
    projectileSpeed: 0,
    magSize: 0,
    maxReserve: 0,
    reloadTime: 0,
    recoilKick: 0.02,
    explosiveRadius: 0,
    tracerColor: 0xe2e8f0,
    accentHex: '#e2e8f0',
    driveByAllowed: false,
    damageScore: 42,
    rateScore: 55,
    accuracyScore: 100,
  },
  {
    id: 'crowbar',
    category: 'melee',
    categoryLabel: 'Cuerpo a Cuerpo',
    slot: 1,
    name: 'Pata de Cabra',
    shortName: 'Pata Cabra',
    fireMode: 'melee',
    damage: 62,
    pellets: 1,
    fireRate: 1.75,
    spread: 0,
    range: 2.6,
    projectileSpeed: 0,
    magSize: 0,
    maxReserve: 0,
    reloadTime: 0,
    recoilKick: 0.03,
    explosiveRadius: 0,
    tracerColor: 0xfb7185,
    accentHex: '#fb7185',
    driveByAllowed: false,
    damageScore: 58,
    rateScore: 44,
    accuracyScore: 100,
  },
  {
    id: 'pistol',
    category: 'pistol',
    categoryLabel: 'Pistolas',
    slot: 2,
    name: 'Pistola 9mm Táctica',
    shortName: '9mm',
    fireMode: 'semi',
    damage: 34,
    pellets: 1,
    fireRate: 4.2,
    spread: 0.014,
    range: 140,
    projectileSpeed: 215,
    magSize: 15,
    maxReserve: 120,
    reloadTime: 1.05,
    recoilKick: 0.04,
    explosiveRadius: 0,
    tracerColor: 0xfef08a,
    accentHex: '#facc15',
    driveByAllowed: true,
    damageScore: 44,
    rateScore: 62,
    accuracyScore: 84,
  },
  {
    id: 'uzi',
    category: 'smg',
    categoryLabel: 'Subfusiles',
    slot: 3,
    name: 'Subfusil MP9-Lima',
    shortName: 'MP9',
    fireMode: 'auto',
    damage: 20,
    pellets: 1,
    fireRate: 11.5,
    spread: 0.048,
    range: 120,
    projectileSpeed: 205,
    magSize: 32,
    maxReserve: 256,
    reloadTime: 1.35,
    recoilKick: 0.032,
    explosiveRadius: 0,
    tracerColor: 0x38bdf8,
    accentHex: '#38bdf8',
    driveByAllowed: true,
    damageScore: 34,
    rateScore: 95,
    accuracyScore: 56,
  },
  {
    id: 'shotgun',
    category: 'shotgun',
    categoryLabel: 'Escopetas',
    slot: 4,
    name: 'Escopeta Táctica 12G',
    shortName: '12G',
    fireMode: 'semi',
    damage: 22,
    pellets: 7,
    fireRate: 1.25,
    spread: 0.11,
    range: 65,
    projectileSpeed: 185,
    magSize: 8,
    maxReserve: 48,
    reloadTime: 1.7,
    recoilKick: 0.12,
    explosiveRadius: 0,
    tracerColor: 0xfb923c,
    accentHex: '#fb923c',
    driveByAllowed: false,
    damageScore: 88,
    rateScore: 28,
    accuracyScore: 34,
  },
  {
    id: 'rifle',
    category: 'rifle',
    categoryLabel: 'Rifles de Asalto',
    slot: 5,
    name: 'Carabina M4-2026',
    shortName: 'M4-26',
    fireMode: 'auto',
    damage: 36,
    pellets: 1,
    fireRate: 7.5,
    spread: 0.02,
    range: 200,
    projectileSpeed: 255,
    magSize: 30,
    maxReserve: 180,
    reloadTime: 1.65,
    recoilKick: 0.055,
    explosiveRadius: 0,
    tracerColor: 0x22d3ee,
    accentHex: '#22d3ee',
    driveByAllowed: false,
    damageScore: 68,
    rateScore: 78,
    accuracyScore: 79,
  },
  {
    id: 'sniper',
    category: 'sniper',
    categoryLabel: 'Francotiradores',
    slot: 6,
    name: 'Francotirador M24-Lima',
    shortName: 'M24',
    fireMode: 'semi',
    damage: 125,
    pellets: 1,
    fireRate: 0.9,
    spread: 0.002,
    range: 360,
    projectileSpeed: 360,
    magSize: 5,
    maxReserve: 30,
    reloadTime: 1.9,
    recoilKick: 0.14,
    explosiveRadius: 0,
    tracerColor: 0xa78bfa,
    accentHex: '#a78bfa',
    driveByAllowed: false,
    aimFov: 26,
    damageScore: 98,
    rateScore: 22,
    accuracyScore: 99,
  },
  {
    id: 'rpg',
    category: 'heavy',
    categoryLabel: 'Armamento Pesado',
    slot: 7,
    name: 'Lanzacohetes RPG-7',
    shortName: 'RPG-7',
    fireMode: 'semi',
    damage: 165,
    pellets: 1,
    fireRate: 0.75,
    spread: 0.008,
    range: 260,
    projectileSpeed: 112,
    magSize: 1,
    maxReserve: 8,
    reloadTime: 2.1,
    recoilKick: 0.2,
    explosiveRadius: 15,
    tracerColor: 0xff3b30,
    accentHex: '#ef4444',
    driveByAllowed: false,
    damageScore: 100,
    rateScore: 15,
    accuracyScore: 74,
  },
  {
    id: 'grenade',
    category: 'throwable',
    categoryLabel: 'Arrojadizos',
    slot: 8,
    name: 'Granada Fragmentación',
    shortName: 'Granada',
    fireMode: 'throw',
    damage: 145,
    pellets: 1,
    fireRate: 1.1,
    spread: 0.01,
    range: 85,
    projectileSpeed: 38,
    magSize: 1,
    maxReserve: 8,
    reloadTime: 0.65,
    recoilKick: 0.04,
    explosiveRadius: 13,
    tracerColor: 0x4ade80,
    accentHex: '#4ade80',
    driveByAllowed: true,
    damageScore: 94,
    rateScore: 30,
    accuracyScore: 68,
  },
  {
    id: 'molotov',
    category: 'throwable',
    categoryLabel: 'Arrojadizos',
    slot: 8,
    name: 'Cóctel Molotov',
    shortName: 'Molotov',
    fireMode: 'throw',
    damage: 120,
    pellets: 1,
    fireRate: 1.2,
    spread: 0.015,
    range: 75,
    projectileSpeed: 36,
    magSize: 1,
    maxReserve: 8,
    reloadTime: 0.65,
    recoilKick: 0.04,
    explosiveRadius: 11,
    tracerColor: 0xf97316,
    accentHex: '#f97316',
    driveByAllowed: true,
    damageScore: 84,
    rateScore: 34,
    accuracyScore: 65,
  },
];

export const WEAPONS_BY_ID: Record<WeaponId, WeaponSpec> = WEAPON_LIST.reduce(
  (acc, w) => {
    acc[w.id] = w;
    return acc;
  },
  {} as Record<WeaponId, WeaponSpec>
);

export function createInitialWeapons(): WeaponState[] {
  return [
    { id: 'fists', ammoInMag: 0, reserveAmmo: 0 },
    { id: 'bat', ammoInMag: 0, reserveAmmo: 0 },
    { id: 'crowbar', ammoInMag: 0, reserveAmmo: 0 },
    { id: 'pistol', ammoInMag: 15, reserveAmmo: 60 },
    { id: 'uzi', ammoInMag: 32, reserveAmmo: 128 },
    { id: 'shotgun', ammoInMag: 8, reserveAmmo: 24 },
    { id: 'rifle', ammoInMag: 30, reserveAmmo: 90 },
    { id: 'sniper', ammoInMag: 5, reserveAmmo: 15 },
    { id: 'rpg', ammoInMag: 1, reserveAmmo: 4 },
    { id: 'grenade', ammoInMag: 1, reserveAmmo: 4 },
    { id: 'molotov', ammoInMag: 1, reserveAmmo: 4 },
  ];
}

/**
 * Builds composite 3–7 part 3D weapon models attached to the character's hand pivot.
 */
export function createWeaponMesh(id: WeaponId): THREE.Group {
  const group = new THREE.Group();
  if (id === 'fists') return group;   // manos vacías
  // Metric normalization: 0.40 of legacy 5.3m rig -> authentic 1.80m human hand proportions
  const buildMesh = (): THREE.Group => {
    const inner = new THREE.Group();

    const gunMetal = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.85,
      roughness: 0.25,
    });
    const chromeMetal = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.92,
      roughness: 0.16,
    });
    const polymerMat = new THREE.MeshStandardMaterial({
      color: 0x090d16,
      metalness: 0.1,
      roughness: 0.78,
    });

    if (id === 'bat') {
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.55, 20), polymerMat);
      grip.position.set(0, -0.1, 0.1);
      grip.rotation.x = Math.PI / 2;
      inner.add(grip);

      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.08, 1.35, 20), chromeMetal);
      shaft.position.set(0, -0.1, 0.95);
      shaft.rotation.x = Math.PI / 2;
      inner.add(shaft);

      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.145, 0.145, 0.4, 20),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65 })
      );
      cap.position.set(0, -0.1, 1.5);
      cap.rotation.x = Math.PI / 2;
      inner.add(cap);
      return inner;
    }

    if (id === 'crowbar') {
      const bar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.065, 0.065, 1.55, 20),
        new THREE.MeshStandardMaterial({ color: 0xb91c1c, metalness: 0.72, roughness: 0.35 })
      );
      bar.rotation.x = Math.PI / 2;
      bar.position.set(0, -0.05, 0.75);
      inner.add(bar);

      const hook = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.32, 0.22), chromeMetal);
      hook.position.set(0, 0.08, 1.52);
      hook.rotation.x = 0.45;
      inner.add(hook);
      return inner;
    }

  if (id === 'pistol') {
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.22), polymerMat);
    grip.position.set(0, -0.16, 0.05);
    grip.rotation.x = -0.2;
    inner.add(grip);

    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.2, 0.78), chromeMetal);
    slide.position.set(0, 0.06, 0.3);
    inner.add(slide);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.12, 0.68), gunMetal);
    frame.position.set(0, -0.04, 0.26);
    inner.add(frame);

    const sight = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.05, 0.05),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    sight.position.set(0, 0.18, 0.64);
    inner.add(sight);
    return inner;
  }

  if (id === 'uzi') {
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.92), gunMetal);
    receiver.position.set(0, 0.04, 0.34);
    inner.add(receiver);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.38, 0.2), polymerMat);
    grip.position.set(0, -0.18, 0.16);
    inner.add(grip);

    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.56, 0.15), gunMetal);
    mag.position.set(0, -0.34, 0.16);
    inner.add(mag);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.45, 20), chromeMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.05, 0.96);
    inner.add(barrel);

    const neonRail = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.04, 0.55),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    neonRail.position.set(0, 0.19, 0.42);
    inner.add(neonRail);
    return inner;
  }

  if (id === 'shotgun') {
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.28, 0.62), polymerMat);
    stock.position.set(0, -0.06, -0.18);
    inner.add(stock);

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.85), gunMetal);
    receiver.position.set(0, 0.04, 0.38);
    inner.add(receiver);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 1.15, 20), chromeMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.11, 1.15);
    inner.add(barrel);

    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.95, 20), gunMetal);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, -0.02, 1.05);
    inner.add(tube);

    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.52), polymerMat);
    pump.position.set(0, -0.04, 1.08);
    inner.add(pump);
    return inner;
  }

  if (id === 'rifle') {
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, 0.68), polymerMat);
    stock.position.set(0, -0.02, -0.2);
    inner.add(stock);

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.92), gunMetal);
    receiver.position.set(0, 0.04, 0.4);
    inner.add(receiver);

    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 0.72), polymerMat);
    handguard.position.set(0, 0.05, 1.12);
    inner.add(handguard);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.75, 20), chromeMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.06, 1.72);
    inner.add(barrel);

    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.52, 0.22), gunMetal);
    mag.position.set(0, -0.26, 0.55);
    mag.rotation.x = 0.24;
    inner.add(mag);

    const carryHandle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.52), gunMetal);
    carryHandle.position.set(0, 0.24, 0.42);
    inner.add(carryHandle);
    return inner;
  }

  if (id === 'sniper') {
    const stock = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.3, 0.85),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65 })
    );
    stock.position.set(0, -0.02, -0.15);
    inner.add(stock);

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.26, 1.05), gunMetal);
    receiver.position.set(0, 0.05, 0.52);
    inner.add(receiver);

    const longBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.055, 1.45, 20), chromeMetal);
    longBarrel.rotation.x = Math.PI / 2;
    longBarrel.position.set(0, 0.08, 1.65);
    inner.add(longBarrel);

    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.085, 0.72, 20), polymerMat);
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.28, 0.56);
    inner.add(scope);

    const scopeLens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.075, 0.04, 20),
      new THREE.MeshBasicMaterial({ color: 0xa78bfa })
    );
    scopeLens.rotation.x = Math.PI / 2;
    scopeLens.position.set(0, 0.28, 0.93);
    inner.add(scopeLens);
    return inner;
  }

  if (id === 'grenade') {
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 24, 16),
      new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.5, metalness: 0.3 })
    );
    body.position.set(0, 0.02, 0.22);
    inner.add(body);
    const pin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.12), chromeMetal);
    pin.position.set(0, 0.24, 0.22);
    inner.add(pin);
    return inner;
  }

  if (id === 'molotov') {
    const bottle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.15, 0.52, 20),
      new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.25, metalness: 0.1 })
    );
    bottle.position.set(0, 0.05, 0.22);
    inner.add(bottle);
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.09, 0.24, 8),
      new THREE.MeshBasicMaterial({ color: 0xf97316 })
    );
    flame.position.set(0, 0.42, 0.22);
    inner.add(flame);
    return inner;
  }

  // RPG-86
  const tube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, 2.35, 20),
    new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.55, metalness: 0.35 })
  );
  tube.rotation.x = Math.PI / 2;
  tube.position.set(0, 0.12, 0.55);
  inner.add(tube);

  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.36, 0.18), polymerMat);
  grip.position.set(0, -0.15, 0.55);
  inner.add(grip);

  const exhaustBell = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.15, 0.32, 20), gunMetal);
  exhaustBell.rotation.x = Math.PI / 2;
  exhaustBell.position.set(0, 0.12, -0.68);
  inner.add(exhaustBell);

  const warhead = new THREE.Mesh(
    new THREE.ConeGeometry(0.21, 0.55, 12),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35, metalness: 0.4 })
  );
  warhead.rotation.x = Math.PI / 2;
  warhead.position.set(0, 0.12, 1.95);
  inner.add(warhead);

  return inner;
  };

  const built = buildMesh();
  built.scale.setScalar(0.38);
  group.add(built);
  return group;
}
