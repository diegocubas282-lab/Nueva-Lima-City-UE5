import type { Ragdoll } from './ragdoll';
import type * as THREE from 'three';

export type WeaponCategoryId =
  | 'melee'
  | 'pistol'
  | 'smg'
  | 'shotgun'
  | 'rifle'
  | 'sniper'
  | 'heavy'
  | 'throwable';

export type WeaponId =
  | 'fists'
  | 'bat'
  | 'crowbar'
  | 'pistol'
  | 'uzi'
  | 'shotgun'
  | 'rifle'
  | 'sniper'
  | 'rpg'
  | 'grenade'
  | 'molotov';

export type WeatherMode = 'panza_de_burro' | 'garua_nocturna' | 'verano_costa_verde';
export type NpcRole = 'citizen' | 'merchant' | 'gang' | 'police' | 'suat' | 'nurse' | 'doctor' | 'serenazgo';
export type NpcBehaviorState = 'peaceful' | 'curious' | 'fleeing' | 'defensive' | 'hostile';
export type RadioStationId = 'costa_verde_fm' | 'onda_centro' | 'norte_urbano' | 'off';
export type PauseMenuTab = 'map' | 'stats' | 'inventory' | 'radio' | 'settings';

export interface PlayerAppearance {
  jacket: number;
  pants: number;
  shoes: number;
  skin: number;
  hair: number;
}

export interface MapWaypoint {
  x: number;
  z: number;
  label: string;
}

export interface WeaponSpec {
  id: WeaponId;
  category: WeaponCategoryId;
  categoryLabel: string;
  slot: number;
  name: string;
  shortName: string;
  fireMode: 'melee' | 'semi' | 'auto' | 'throw';
  damage: number;
  pellets: number;
  fireRate: number;
  spread: number;
  range: number;
  projectileSpeed: number;
  magSize: number;
  maxReserve: number;
  reloadTime: number;
  recoilKick: number;
  explosiveRadius: number;
  tracerColor: number;
  accentHex: string;
  driveByAllowed: boolean;
  aimFov?: number;
  // Normalized 0..100 stats for Weapon Wheel readout
  damageScore: number;
  rateScore: number;
  accuracyScore: number;
}

export interface WeaponState {
  id: WeaponId;
  ammoInMag: number;
  reserveAmmo: number;
}

export type VehicleType =
  | 'sports'
  | 'taxi'
  | 'combi'
  | 'ambulance'
  | 'metropolitano'
  | 'police'
  | 'moto'
  | 'delivery'
  | 'mototaxi';

export interface VehicleEntity {
  id: number;
  /** Vuelco estilo GTA: 'air' volteando, 'down' tumbado, 'righting' enderezándose. */
  flip?: { state: 'air' | 'down' | 'righting'; t: number; dur: number; from: number; to: number; hop: number; hint?: boolean };
  flipTimer?: number;
  /** Tráfico ambiental dinámico: aparece y desaparece según zona y hora. */
  isAmbientTraffic?: boolean;
  type: VehicleType;
  name: string;
  mesh: THREE.Group;
  chassisGroup: THREE.Group;
  wheels: THREE.Object3D[];
  frontWheelPivots: THREE.Object3D[];
  sirenRed?: THREE.Mesh;
  sirenBlue?: THREE.Mesh;
  sirenLight?: THREE.PointLight;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  angle: number;
  speed: number;
  maxSpeed: number;
  accel: number;
  handling: number;
  halfWidth: number;
  halfLength: number;
  hp: number;
  maxHp: number;
  mass: number;
  centerOfGravity: number;
  suspensionStiffness: number;
  lateralGrip: number;
  handbrakeGrip: number;
  gear: number;
  rpm: number;
  shiftTimer: number;
  engineSmokeTimer: number;
  /** Daño acumulado por seis zonas: frontal izq/der, central izq/der, trasera izq/der. */
  damageZones?: number[];
  criticalFireTimer?: number;
  hoodFireTimer?: number;
  isOnFire?: boolean;
  glassStates?: Record<string, 0 | 1 | 2>;
  detachedPartIds?: string[];
  criticalExplosionDone?: boolean;
  steerVisual: number;
  pitchVisual: number;
  rollVisual: number;
  driftFactor: number;
  aiTimer: number;
  aiTargetAngle: number;
  aiLaneOffset: number;
  aiMode?: 'corridor' | 'weave' | 'grid' | 'detour';
  isDestroyed: boolean;
  isPoliceChaser: boolean;
  spikeSlowTimer?: number;
  spikeOriginalMaxSpeed?: number;
  isPersonal?: boolean;
  lastFloorY?: number;
  /** Conductor NPC sentado en la moto (tráfico). */
  rider?: EnemyEntity;
  riderChecked?: boolean;
  /** Moto tumbada sin conductor: segundos hasta que se endereza sola. */
  downTimer?: number;
  riderPrevAngle?: number;
  /** Segundos restantes enderezándose tras volver a subirse el conductor. */
  righting?: number;
}

export interface BuildingDef {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  color: number;
  neon: number;
  style: 'modern' | 'colonial' | 'cerro' | 'smp' | 'gamarra' | 'port' | 'airport';
  baseY?: number;
}

export interface InteriorWallDef {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
}

export interface InteractiveDoorDef {
  id: string;
  interiorId: string;
  hingeX: number;
  hingeY: number;
  hingeZ: number;
  baseAngle: number;
  width: number;
  height: number;
  thickness: number;
  color: number;
  glass?: boolean;
}

export interface InteractiveDoorState extends InteractiveDoorDef {
  pivot: THREE.Group;
  currentAngle: number;
  targetAngle: number;
  isOpen: boolean;
}

export interface InteriorLootSpot {
  id: string;
  interiorId: string;
  kind: 'register' | 'vault' | 'stash' | 'home';
  label: string;
  x: number;
  y: number;
  z: number;
  rewardCash: number;
  wantedIncrease: number;
  cooldown: number;
  markerMesh: THREE.Mesh;
}

export interface InteriorZoneDef {
  id: string;
  name: string;
  kind: 'bodega' | 'refugio' | 'banco' | 'home';
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  roofY: number;
  light: THREE.PointLight;
}

export interface EnemyEntity {
  id: number;
  kind: NpcRole;
  behaviorState: NpcBehaviorState;
  alertScore: number; // 0..100 progressive escalation & decay
  staggerTimer: number;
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
  spine?: THREE.Group; neck?: THREE.Group;
  leftShoulder?: THREE.Group; rightShoulder?: THREE.Group;
  leftWrist?: THREE.Group; rightWrist?: THREE.Group;
  leftFingers?: THREE.Group; rightFingers?: THREE.Group;
  leftToe?: THREE.Group; rightToe?: THREE.Group;
  expressionSeed: number;
  isMissionCompanion?: boolean;
  companionName?: string;
  companionSlot?: number;
  companionMode?: 'ally' | 'contact';
  /** Oculto mientras viaja como pasajero del Metro L3. */
  metroPassenger?: { line: 1 | 2 | 3; station: number; destination: number; direction: 1 | -1; phase: 'waiting' | 'aboard'; waitTimer: number };
  /** Oculto y transportado junto al jugador mientras viaja en vehículo. */
  isRidingWithPlayer?: boolean;
  /** Empleado fijo en su puesto (cajero, vendedor, etc.): no deambula y levanta las manos ante un robo. */
  post?: { x: number; z: number; angle: number; label: string };
  /** Peatón de población dinámica: puede descargarse al alejarse sin afectar NPC de misiones. */
  isAmbient?: boolean;
  /** Rutina ligera de compra en un comercio cercano. */
  ambientShopping?: { phase: 'toShop' | 'browsing' | 'returning'; x: number; z: number; timer: number; purchaseRecorded?: boolean };
  /** IA: rumbo esquivando obstáculos, pausas, estrategia de combate. */
  steerAngle?: number; steerTimer?: number; steerSide?: number;
  fearX?: number; fearZ?: number; fearTimer?: number;
  idleTimer?: number; strafeDir?: number; strafeTimer?: number; dodgeTimer?: number; panicTimer?: number;
  homeX: number;
  homeZ: number;
  wanderAngle: number;
  wanderTimer: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  angle: number;
  hp: number;
  maxHp: number;
  fireCooldown: number;
  walkCycle: number;
  /** Amplitud de marcha suavizada (0 = quieto). */
  gaitAmp?: number;
  hitFlash: number;
  barkCd?: number;
  lastBehavior?: string;
  /** Conductor de una moto del tráfico. */
  ridingBike?: VehicleEntity;
  /** Tras caerse, vuelve caminando a su moto. */
  remountBike?: VehicleEntity;
  remountT?: number;
  /** Cuerpo en el suelo tras salir despedido (ragdoll propio, luego se levanta). */
  knock?: { rd: Ragdoll; clock: number; rest: number; bike?: VehicleEntity };
  /** Reacción de dolor expresiva (Euphoria): zona herida, duración y lado. */
  hitReact?: { t: number; dur: number; zone: 'head' | 'chest' | 'belly' | 'armL' | 'armR' | 'legL' | 'legR'; front: number; sev: number; seed: number };
}

export interface DestructibleProp {
  id: number;
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  radius: number;
  hp: number;
  explosive: boolean;
  respawnTimer: number;
}

export type PickupKind = 'health' | 'armor' | 'ammo' | 'cash' | 'weapon_rpg' | 'weapon_shotgun';

export interface PickupEntity {
  id: number;
  kind: PickupKind;
  label: string;
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  active: boolean;
  respawnTimer: number;
}

export interface MissionState {
  id: number;
  title: string;
  description: string;
  type: 'home' | 'courier' | 'eliminate' | 'checkpoint';
  targetX: number;
  targetZ: number;
  reward: number;
  remainingTargets: number;
  missionKey?: string;
  stageIndex?: number;
  stageCount?: number;
  stageTitle?: string;
}

export interface MinimapBlip {
  x: number;
  z: number;
  yaw?: number;
  kind: 'mission' | 'enemy' | 'citizen' | 'police' | 'vehicle' | 'pickup' | 'interior' | 'waypoint';
}

export interface HudNotification {
  id: number;
  text: string;
  accent?: 'info' | 'warning' | 'success';
}

export type SupplyItemId = 'medkit' | 'vest' | 'ammo' | 'tactical_pack';
export type MarketItemId = 'sandwich' | 'water' | 'menu' | 'ceviche' | 'chicharron_pescado' | 'leche_tigre' | 'hoodie' | 'jacket' | 'shirt';
export type PaymentMethod = 'cash' | 'bank' | 'auto';

export interface RobberyHUDState {
  label: string;
  progress: number;
  secondsLeft: number;
}

export interface CharacterHUD {
  muscle: number;
  fat: number;
  fitness: number;
  respect: number;
  sexAppeal: number;
  store: 'barrio' | 'urbano' | 'elegante' | 'barberia' | 'tatuajes' | 'gimnasio';
  locked: boolean;
  equipped: Record<string, string>;
  tattoos: string[];
  owned: string[];
  previewing: boolean;
  hairColor: number;
  hairColors: number[];
}

export interface HUDState {
  /** Personaje controlado por el jugador. */
  playerCharacter: 'diego' | 'ironman' | 'vigia';
  heroSuit: number;
  started: boolean;
  gameOver: boolean;
  weather: WeatherMode;
  health: number;
  maxHealth: number;
  armor: number;
  maxArmor: number;
  stamina: number;
  hunger: number;
  nitro: number;
  money: number; // Soles en efectivo
  bankMoney: number; // Cuenta bancaria
  wanted: number; // 0..6
  wantedTierLabel: string;
  wantedCooldownProgress: number; // 0..1 when out of police LoS
  hasPoliceLineOfSight: boolean;
  inCover: boolean;
  isSwimming: boolean;
  freeCamera: boolean;
  score: number;
  kills: number;
  missionsCompleted: number;
  inVehicle: boolean;
  vehicleName: string;
  vehicleSpeedKmh: number;
  vehicleHp: number;
  isDrifting: boolean;
  currentWeaponId: WeaponId;
  weapons: WeaponState[];
  isReloading: boolean;
  reloadProgress: number;
  isAiming: boolean;
  aimTargetEnemy: boolean;
  aimTargetLabel: string | null;
  shoulderSide: 'right' | 'left';
  softLockEnabled: boolean;
  weaponHudVisible: boolean;
  weaponWheelOpen: boolean;
  supplyMenuOpen: boolean;
  marketMenuOpen: boolean;
  marketMenuRestaurant: boolean;
  wardrobeOpen: boolean;
  character: CharacterHUD;
  robbery: RobberyHUDState | null;
  pauseMenuOpen: boolean;
  cinematicActive: boolean;
  cinematicCaption: string;
  cinematicSubtitle: string;
  cinematicFade: number;
  timeOfDayHours: number; // 0..24
  autoTimeCycle: boolean;
  radioStation: RadioStationId;
  surfaceLabel: string;
  waypoint: MapWaypoint | null;
  timeDilation: number;
  insideInteriorName: string | null;
  crosshairSpread: number;
  hitMarkerAlpha: number;
  interactionPrompt: string | null;
  bannerMessage: string | null;
  notifications: HudNotification[];
  mission: MissionState | null;
  missionDistance: number;
  muted: boolean;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  camYaw: number;
  blips: MinimapBlip[];
  districtName: string;
  trafficPhase: string;
  factionControl: string;
}
