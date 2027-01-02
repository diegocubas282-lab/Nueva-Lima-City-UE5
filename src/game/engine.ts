import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Ferry } from './ferry';
import { towerStairFloor } from './towerStairs';
import { shotPose, pickShot, handheld, easeInOut, clearFraction } from './cinematicCamera';
import { actConversation, turnToward, dialoguePose, parseSpeaker, isPlayerName, isOffscreenName, type Actor } from './cutsceneActing';
import { SIERRA_METRO_STATIONS, LINEAR_METRO_STATIONS, linearMetroState, sierraMetroFloorAt, sierraMetroState, sierraSecondsUntilDock, sierraEntrance, sierraStationIsDeep } from './metroSierra';
import { ISLAND_CRATES, ISLAND_PEOPLE } from './island';
import { AIRPORT } from './airportLayout';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { DistanceCuller, LightPool, applyDetailLod, StaticFreezer } from './renderBudget';
import { Soundscape } from './soundscape';
import { Ragdoll, resetRigPose, type RagdollHit, type RagdollRig } from './ragdoll';
import { pickAmbientType, trafficPhase, trafficTimeFactor, trafficZoneFactor } from './trafficDensity';
import { HOSPITAL_AMBULANCES, HOSPITAL_SPAWN, POLICE_STATION } from './missionLandmarks';
import { soundEngine } from './audio';
import {
  createEnemyModel,
  createPlayerModel,
  createVehicleModel,
  type PlayerRig,
} from './models';
import { createProceduralTextures, type ProceduralTextures } from './textures';
import type {
  EnemyEntity,
  HUDState,
  HudNotification,
  MapWaypoint,
  MinimapBlip,
  MissionState,
  NpcRole,
  RadioStationId,
  SupplyItemId,
  MarketItemId,
  PaymentMethod,
  PlayerAppearance,
  VehicleEntity,
  VehicleType,
  WeaponCategoryId,
  WeaponId,
  WeaponState,
  WeatherMode,
} from './types';
import {
  WEAPONS_BY_ID,
  WEAPON_LIST,
  WEAPON_WHEEL_CATEGORIES,
  createInitialWeapons,
  createWeaponMesh,
} from './weapons';
import {
  COVER_WALLS,
  INTERIOR_MARKER_LOCATIONS,
  GAMARRA_SHOP_INTERIORS,
  MISSION_INTERIOR_VENUES,
  INTERIOR_WALLS,
  LIMA_BUILDINGS,
  ROADWORK_ZONES,
  SPEED_BUMPS,
  WORLD_COLLIDERS,
  getDistrictName,
  getFactionControl,
  groundHeightAt,
  vehicleGroundAt,
  metroFloorAt,
  isOnBridge,
  waterSurfaceAt,
  type WorldHandles,
} from './world';
import type { InteriorLootSpot } from './types';
import { HILLS_MAX_X, roadDistanceAt } from './terrain';
import { mergeStaticMeshes } from './optimize';
import { buildRooftopDetail, buildCityDetail, buildStreetInfrastructure } from './cityDetail';
import { buildUrbanPresentation } from './urbanPresentation';
import { buildStreetscape, STREETSCAPE_CELLS } from './streetscape';
import { buildNuevaLimaWorld, settleOnParkRelief, IDLE_ANIMATORS } from './newWorld';
import { attachRiggedBody } from './riggedBody';
import { HERO_SUITS, createHeroDetails, type HeroDetails } from './heroSuit';
const USE_RIGGED_PLAYER_BODY = false;
import { buildStuntPark, inStuntPark } from './stuntPark';
import { BodyStatsManager } from './bodyStats';
import { CharacterCustomizer, CATALOG, ITEMS_BY_ID, STORES, HAIR_COLORS, computeReputation, type StoreId, type SlotId } from './wardrobe';
import { MALL_SHOP_POINTS } from './mall';
import { createAirliner, PROLOGUE_DURATION } from './cinematic';
import { createControllableAircraft, stepAircraft, type AircraftState } from './aircraft';
import { CARJACK_DURATION, createDoor, disposeDoor, type Carjack } from './carjack';
import { laneStart, nearestRoute, randomRoadSpot, reverseRoute, steer, type Route } from './traffic';
import { getMissionDefinition, MISSION_CATALOG, type MissionDefinition } from './missions';

interface SpikeStripState {
  mesh: THREE.Object3D;
  x: number;
  z: number;
  ttl: number;
  /** wind: el policía se prepara · flight: la banda vuela · unroll: se despliega · armed: activa */
  phase: 'wind' | 'flight' | 'unroll' | 'armed';
  t: number;
  officer: ReturnType<typeof createEnemyModel>;
  from: THREE.Vector3;
  angle: number;
}

interface ArmoredPursuerState {
  mesh: THREE.Group;
  x: number;
  z: number;
  angle: number;
  speed: number;
  route: Route;
}

interface Projectile {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  damage: number;
  fromPlayer: boolean;
  isRocket: boolean;
  isThrowable?: boolean;
  fuseTimer?: number;
  explosiveRadius: number;
  life: number;
}

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface ExplosionVisual {
  core: THREE.Mesh;
  shell: THREE.Mesh;
  shockwave: THREE.Mesh;
  dustRing: THREE.Mesh;
  life: number;
  maxLife: number;
  radiusScale: number;
}

// Reusable math helpers (zero GC inside render loop)
const _vec3A = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _cutP = new THREE.Vector3();
const _cutA = new THREE.Vector3();

/** Spring-damper de articulaciones: aporta inercia y recuperación física sin simular un ragdoll completo. */
function stepPoseSpring(position: number, velocity: number, target: number, stiffness: number, damping: number, dt: number): [number, number] {
  const safeDt = Math.min(dt, 1 / 30);
  const acceleration = (target - position) * stiffness - velocity * damping;
  const nextVelocity = velocity + acceleration * safeDt;
  return [position + nextVelocity * safeDt, nextVelocity];
}

// Parámetros de "sensación" de manejo estilo Vice City. Se pueden tocar en vivo desde la consola:
// window.VEHICLE_TUNING.counterSteerAssist = 3  (los cambios se aplican en el siguiente fotograma).
export const VEHICLE_TUNING = {
  gearTorque: [0, 0.62, 0.52, 0.42, 0.34, 0.28], // multiplicador de empuje por marcha (arranque fuerte, cae al subir)
  lateralGrip: 26,           // aceleración lateral máxima (m/s²) que limita el giro a alta velocidad
  brakeDecel: 14,            // frenada base (m/s²)
  steerLowSpeed: 1.4,        // agilidad del volante a baja velocidad
  steerHighSpeed: 0.62,      // agilidad a velocidad máxima (evita trompos)
  counterSteerAssist: 2.4,   // ayuda para enderezar tras un derrape (0 = apagada)
  burnoutLaunchTime: 0.9,    // empuje extra tras soltar el burnout (s)
  burnoutLaunchBoost: 0.6,   // +60 % de aceleración durante ese tiempo
  pitchGain: 0.085,          // cabeceo por aceleración / frenada
  rollGain: 1.25,            // balanceo de carrocería en curva
  airPitchRate: 1.4,         // control de cabeceo en el aire
  airRollRate: 1.8,          // control de alabeo en el aire
  chaseCamRecenterDelay: 1.5, // s sin mover el mouse antes de recentrar la cámara
  chaseCamRecenterRate: 2.2,
  chaseCamDriftOpen: 0.5,    // cuánto se abre la cámara hacia el costado en un derrape
  fovBase: 68,
  fovSpeedGain: 16,
};
(window as unknown as { VEHICLE_TUNING: typeof VEHICLE_TUNING }).VEHICLE_TUNING = VEHICLE_TUNING;

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function getWantedTierLabel(stars: number): string {
  switch (stars) {
    case 1:
      return 'Nivel 1 · Serenazgo Local';
    case 2:
      return 'Nivel 2 · Policía Nacional (PNP)';
    case 3:
      return 'Nivel 3 · Bloqueos y Motos PNP';
    case 4:
      return 'Nivel 4 · Escuadrón Táctico SUAT';
    case 5:
      return 'Nivel 5 · Fuerzas Especiales + Heli';
    case 6:
      return 'Nivel 6 · Ejército + Helicópteros';
    default:
      return 'Sin Búsqueda';
  }
}

interface RiderRig {
  group: THREE.Object3D; body: THREE.Object3D; bodyY0: number; head: THREE.Object3D;
  lArm: THREE.Object3D; rArm: THREE.Object3D; lArmPos: THREE.Object3D; rArmPos: THREE.Object3D;
  lElbow: THREE.Object3D; rElbow: THREE.Object3D; lWrist?: THREE.Object3D; rWrist?: THREE.Object3D;
  lLeg: THREE.Object3D; rLeg: THREE.Object3D; lKnee: THREE.Object3D; rKnee: THREE.Object3D;
  lAnkle: THREE.Object3D; rAnkle: THREE.Object3D; lFingers?: THREE.Object3D; rFingers?: THREE.Object3D;
}

export class NuevaLimaEngine {
  private container: HTMLElement;
  private onHUDUpdate: (state: HUDState) => void;
  private isSoftwareGl: boolean;

  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private renderer!: THREE.WebGLRenderer;
  private timer = new THREE.Timer();
  private textures!: ProceduralTextures;
  private world!: WorldHandles;

  private hemiLight!: THREE.HemisphereLight;
  private dirLight!: THREE.DirectionalLight;

  private playerRig!: PlayerRig;
  private playerCharacter: 'diego' | 'ironman' | 'vigia' = 'diego';
  /** Columpio de cable del Vigía Nocturno: ancla en un edificio y péndulo con cuerda de largo fijo. */
  private swing: { ax: number; ay: number; az: number; len: number; len0: number; t: number; stuck: number } | null = null;
  private skeletonHelper: THREE.SkeletonHelper | null = null;
  private swingFailCooldown = 0;
  /** Segundos restantes de 'modo combate': con 0 el personaje camina con las manos relajadas y el arma guardada. */
  private combatReady = 0;
  private swingRise = 0;
  private airBlend = 0;
  private airState = new Map<string, number>();
  private swingBlend = 0;
  /** Brazo que dispara el cable: alterna en cada enganche. */
  private swingRight = false;
  private swingPrevX = 0;
  private swingPrevZ = 0;
  private swingRope: THREE.Mesh | null = null;
  private swingAnchor: THREE.Mesh | null = null;
  private heroVisor: THREE.Group | null = null;
  private heroEmblem: THREE.Mesh | null = null;
  private heroDetails: HeroDetails | null = null;
  private heroSuitIndex = 0;
  /** Animación de cambio de traje/personaje: pose de concentración, estallido de energía y cambio de modelo en el pico. */
  private transform: { t: number; color: number; onMid: () => void; swapped: boolean; spark: number } | null = null;
  /** Rayo de energía (Iron Man y Vigía): mantener T carga la esfera; al soltar dispara un haz sostenido. */
  private beam: { phase: 'charge' | 'fire'; t: number; charge: number; dirX: number; dirY: number; dirZ: number; hitTimer: number; boomTimer: number; len: number; endX: number; endY: number; endZ: number } | null = null;
  private beamCooldown = 0;
  private beamPose = 0;
  private beamFx: { group: THREE.Group; orb: THREE.Mesh; orbGlow: THREE.Mesh; core: THREE.Mesh; glow: THREE.Mesh; rings: THREE.Mesh[]; impact: THREE.Mesh } | null = null;
  private transformFx: { group: THREE.Group; rings: THREE.Mesh[]; column: THREE.Mesh; flash: THREE.Mesh } | null = null;
  private ironManAssetRoot: THREE.Group | null = null;
  private ironManMixer: THREE.AnimationMixer | null = null;
  private ironManActions = new Map<string, THREE.AnimationAction>();
  private ironManCurrentAction: THREE.AnimationAction | null = null;
  private ironManSuitProgress = 0;
  private ironManSuitTarget = 0;
  private ironManDeploySpeed = 1.15;
  private ironManDeployParts: Array<{ mesh: THREE.Object3D; stageIndex: number; baseScale: THREE.Vector3; basePosition: THREE.Vector3; offset: THREE.Vector3 }> = [];
  private ironManBaseScale = 1;
  private ironManRightHand: THREE.Object3D | null = null;
  private ironManFlightPoseBones: Array<{ bone: THREE.Bone; rest: THREE.Quaternion; target: THREE.Quaternion }> = [];
  private ironManFlightPoseApplied = false;
  private ironManFlying = false;
  private ironManFlightAltitude = 0;
  private ironManRepulsorActive = false;
  private ironManRepulsorBeam: THREE.Line | null = null;
  private ironManRepulsorOrigin = new THREE.Vector3();
  private ironManRepulsorEnd = new THREE.Vector3();
  private ironManRepulsorDirection = new THREE.Vector3();
  private weaponMeshes: Partial<Record<WeaponId, THREE.Group>> = {};

  private vehicles: VehicleEntity[] = [];
  private enemies: EnemyEntity[] = [];
  private ambientSpawnPoints: Array<{ kind: NpcRole; x: number; z: number }> = [];
  private ambientShopTargets: Array<{ x: number; z: number }> = [];
  private ambientPopulationTimer = 0;
  private ambientPurchaseCount = 0;
  private projectiles: Projectile[] = [];
  private particles: Particle[] = [];
  private particleMaterials = new Map<number, THREE.MeshBasicMaterial>();
  private trafficAiAccumulator = 0;
  private policeAiAccumulator = 0;
  private buildingCollisionGrid = new Map<string, number[]>();
  private propCollisionGrid = new Map<string, number[]>();

  private missionBeacon!: THREE.Mesh;
  private missionRing!: THREE.Mesh;
  private helicopterGroup!: THREE.Group;
  private helicopterRotor!: THREE.Mesh;
  private helicopterRotorCross!: THREE.Mesh;
  private helicopterTailRotor!: THREE.Mesh;
  private helicopterSpot!: THREE.Mesh;
  private helicopterNavLights: THREE.Mesh[] = [];

  private frameId = 0;
  private timeoutId = 0;
  private disposed = false;
  private lastHudPush = 0;

  // Game & Player State
  private started = false;
  private gameOver = false;
  private weather: WeatherMode = 'panza_de_burro';

  // Nueva partida: Diego aparece dentro del vestíbulo del Jorge Chávez.
  private px = -195;
  private py = 0;
  private pz = -935;
  private pvx = 0;
  private pvy = 0;
  private pvz = 0;
  private pAngle = Math.PI;
  private grounded = true;
  private sunOffset = new THREE.Vector3(-280, 340, 180);
  private airliner: THREE.Group | null = null;
  private controllableAircraft: AircraftState | null = null;
  private flyingAircraft = false;
  private towTargetId: number | null = null;
  private towTimer = 0;
  private carjack: Carjack | null = null;
  /** Vehículos sin conductor: se quedan estacionados. */
  private emptied = new Set<number>();
  private frameAvg = 1 / 60;
  private qualityTimer = 0;
  private lowPerformanceTime = 0;
  private stablePerformanceTime = 0;
  private routes = new Map<number, Route>();
  private walkCycle = 0;
  private playerGaitAmp = 0;
  private playerRollVelocity = 0;
  private playerYawRate = 0;
  private playerStumbleTimer = 0;
  private playerStumbleStrength = 0;
  private npcLeanVelocities = new Map<number, number>();
  private dashTimer = 0;
  private dashCooldown = 0;
  private meleeSwingTimer = 0;
  private punchHand = 0;
  private meleeCombo = 0;
  private meleeSwingDur = 0.3;
  private meleeKind = 1;
  private meleeHitTimer = 0;
  private meleePending: { damage: number; range: number; heavy: boolean; kick: boolean; style: 'ninja' | 'wingchun' | 'kickboxing' } | null = null;
  private meleeComboTimer = 0;
  private meleeStyle: 'ninja' | 'wingchun' | 'kickboxing' = 'wingchun';
  private meleeKick = false;
  private meleeGuardHeld = false;
  private meleeGuardTimer = 0;
  private muzzleFlashTimer = 0;
  private recoilOffset = 0;
  private inCover = false;
  private isDrifting = false;
  private isSwimming = false;
  private swimDiveOffset = 0;
  private swimSplashCooldown = 0;

  private health = 100;
  private maxHealth = 100;
  private armor = 50;
  private maxArmor = 100;
  private stamina = 100;
  private hunger = 100;
  private nitro = 100;
  private money = 450; // Soles en efectivo
  private bankMoney = 1200; // Cuenta bancaria
  private wanted = 0;
  private wantedCooldown = 0;
  private hasPoliceLoS = false;
  private score = 0;
  private kills = 0;
  private missionsCompleted = 0;
  private activeVehicle: VehicleEntity | null = null;
  private metroRide = false;
  private metroCameraMode: 'outside' | 'inside' = 'outside';
  private metroCameraLookAt = new THREE.Vector3();
  private metroRideLine: 'elevated' | 'underground' | 'sierra' = 'elevated';
  private sierraPhase = 0;
  private liftTimer = 0;
  private liftDur = 3;
  private liftFrom = new THREE.Vector3();
  private liftTo = new THREE.Vector3();
  private metroBoardingTimer = 0;
  private metroBoardingDuration = 1.25;
  private metroBoardingStart = new THREE.Vector3();
  private metroBoardingTarget = new THREE.Vector3();
  private ferry = new Ferry();
  private islandCrates: THREE.Mesh[] = [];

  // Weapons
  private currentWeaponId: WeaponId = 'pistol';
  private weapons: WeaponState[] = createInitialWeapons();
  private fireCooldown = 0;
  private isReloading = false;
  private reloadTimer = 0;
  private crosshairSpread = 0;
  private hitMarkerAlpha = 0;

  // Camera, Aiming, Cinematic & Menus
  private camYaw = Math.PI;
  private camPitch = 0.18;
  private camDist = 5.0;
  private camShake = 0;
  private currentFov = 68;
  private body = new BodyStatsManager();
  private wardrobe!: CharacterCustomizer;
  private wardrobeOpen = false;
  private wardrobeStore: StoreId | 'gimnasio' = 'barrio';
  private wardrobeLocked = false; // true cuando se abre desde un local del mall (solo esa tienda)
  private wardrobeOrbit = 0;
  private wardrobeMorphTimer = 0;
  private reactionCooldown = 6;
  private lastCamInput = 0;
  private burnoutTimer = 0;
  private launchTimer = 0;
  private prevHandbrake = false;
  private driftRelease = 0;
  private prevDriveSpeed = 0;
  private driveAccel = 0;
  private airPitch = 0;
  private airRoll = 0;
  // Parque de trucos
  private trickPitch = 0;
  private trickRoll = 0;
  private airTime = 0;
  private wasAir = false;
  private groundSlope = 0;
  private stuntTotal = 0;
  private stuntBest = 0;
  private trickHintShown = false;
  private camDrift = 0;
  private shoulderSide: 'right' | 'left' = 'right';
  private currentShoulderX = 0.56;
  private softLockEnabled = true;
  private aimTargetEnemy = false;
  private aimTargetLabel: string | null = null;
  private aimTargetEntityId: number | null = null;
  private weaponHudTimer = 0;
  private weaponWheelOpen = false;
  private supplyMenuOpen = false;
  private marketMenuOpen = false;
  private marketMenuRestaurant = false;
  private seatedAt: { x:number; y:number; z:number; yaw:number; exitYaw?: number } | null = null;
  private seatBlend = 0;
  private seatStanding = false;
  private seatFrom = { x: 0, y: 0, z: 0 };
  private activeRobbery: { spotId: string; elapsed: number; duration: number; radius?: number; attendantId?: number; virtual?: { id: string; kind: 'register' | 'vault'; interiorId: string; x: number; z: number; rewardCash: number; wantedIncrease: number; cooldown: number } } | null = null;
  /** Enfriamiento de robos a empleados sin caja propia (por id de empleado). */
  private attendantRobberyCooldown = new Map<number, number>();
  private ownedOutfits = new Set<string>();
  private pauseMenuOpen = false;
  private cinematicActive = false;
  private cinematicElapsed = 0;
  private cinematicCaption = '';
  private cinematicSubtitle = '';
  private cinematicFade = 0;
  private phoneProp: THREE.Mesh | null = null;
  private cinematicBlend = 0;
  private missionCinematic = false;
  private entryTransition: {
    elapsed: number;
    duration: number;
    fromCamera: THREE.Vector3;
    toCamera: THREE.Vector3;
    focus: THREE.Vector3;
    destination: { x: number; y: number; z: number } | null;
    arrived: boolean;
  } | null = null;
  private lastMissionVoicePhase = -1;
  private cinPhaseKey = -1;
  private cutStaged = false;
  private cutWeaponWasVisible = true;
  private cutActors = new Map<string, { mesh: THREE.Group; actor: Actor }>();
  private cutHidden: EnemyEntity[] = [];
  private cutPlayerActor: Actor | null = null;
  private cinFlip = 1;
  private cinPull = 1;
  private completedMissionForCutscene: MissionState | null = null;
  private introMissionForCutscene: MissionDefinition | null = null;
  private timeOfDayHours = 15.5;
  private autoTimeCycle = true;
  private radioStation: RadioStationId = 'off';
  private surfaceLabel = 'Asfalto Urbano';
  private waypoint: MapWaypoint | null = null;
  private timeDilation = 1.0;
  private hitStopTimer = 0;
  private finisherSlowTimer = 0;
  private fovPunch = 0;
  private baseExposure = 1.0;
  private insideInteriorId: string | null = null;
  private insideInteriorName: string | null = null;
  private lastDistrictName = '';
  private isDraggingCam = false;
  private isMouseFiring = false;
  private isAiming = false;
  private isAimToggle = false;
  private lastMouseX: number | null = null;
  private lastMouseY: number | null = null;
  private edgeTurnDir = 0;
  private freeCamera = false;
  private freeCamX = 65;
  private freeCamY = 14;
  private freeCamZ = 62;
  private freeCamFov = 68;
  private collisionCooldown = 0;
  private lastTireMarkPositions = new Map<number, { left: THREE.Vector3; right: THREE.Vector3 }>();
  private tireMarkLines: THREE.Line[] = [];
  private ragdolls: Array<{ rd: Ragdoll; mesh: THREE.Object3D; life: number }> = [];
  private playerRagdoll: Ragdoll | null = null;
  private runOverCooldown = 0;
  private soundscape = new Soundscape();
  private lastStepSign = 0;
  private coastLevel = 0;
  private coastTimer = 0;
  private impactSoundCd = 0;
  private listenerRight = { x: 1, z: 0 };
  private lastHitXZ: { x: number; z: number } | null = null;
  private bikeSlip = 0;
  private knockdownRest = 0;
  private knockdownClock = 0;
  private lastHitKick = { vx: 0, vz: 0 };
  private detachedVehicleParts: Array<{ mesh: THREE.Object3D; vx: number; vy: number; vz: number; spin: number; life: number }> = [];
  private detachedNpcToyParts: Array<{ mesh: THREE.Object3D; vx: number; vy: number; vz: number; spin: number; life: number }> = [];
  private explosionVisuals: ExplosionVisual[] = [];

  // Input & Notifications
  private keys: Record<string, boolean> = {};
  private bannerMessage: string | null = null;
  private bannerTimer = 0;
  private notifications: Array<HudNotification & { ttl: number }> = [];
  private nextNotifId = 1;
  private mission: MissionState | null = null;
  private activeMissionDefinition: MissionDefinition | null = null;
  private missionStageEnemyIds = new Set<number>();
  private missionCompanionIds = new Set<number>();
  private pendingCompanions: Array<{ name: string; role: NpcRole; slot: number; mode: 'ally' | 'contact'; stage: number; spawned: boolean; wait: number }> = [];
  private missionIdCounter = 1;
  private campaignMissionNumber = 1;
  private nextEntityId = 100;
  private policeSpawnTimer = 0;
  private steerInput = 0;
  private shadowFrame = 0;
  private spikeStripTimer = 0;
  private activeSpikeStrip: SpikeStripState | null = null;
  private armoredPursuers: ArmoredPursuerState[] = [];
  private trafficPhase = 'Hora Punta · Congestión Media';

  // Shared Geometries for projectiles/particles (metric scale)
  private bulletGeo = new THREE.SphereGeometry(0.08, 24, 16);
  private rocketGeo = new THREE.CylinderGeometry(0.06, 0.08, 0.42, 20);
  private particleGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
  private tracerGeo = new THREE.BoxGeometry(0.035, 0.035, 1);
  private tracerMats = new Map<number, THREE.MeshBasicMaterial>();
  private casingGeo = new THREE.BoxGeometry(0.035, 0.035, 0.09);
  private sprayHeat = 0;

  constructor(container: HTMLElement, onHUDUpdate: (state: HUDState) => void) {
    this.container = container;
    this.onHUDUpdate = onHUDUpdate;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.timer.connect(document);
    this.initScene();
    this.bindEvents();
    try {
      const gl = this.renderer.getContext();
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const name = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || 'desconocida');
      console.info('[GPU] ' + name);
      window.setTimeout(() => {
        if (this.isSoftwareGl) {
          this.pushNotification('Sin tarjeta gráfica: el juego va por software (' + name + '). Actualiza los drivers de video.', 'warning');
        } else {
          this.pushNotification('GPU activa: ' + name, 'success');
        }
      }, 6000);
    } catch { /* sin info de GPU */ }
    this.pushHUD(true);
    this.loop();
  }

  private initScene() {
    this.scene = new THREE.Scene();
    // Coastal Lima grade: soft overcast sky, readable midtones and atmospheric distance.
    this.scene.background = new THREE.Color(0x87949c);
    this.scene.fog = new THREE.FogExp2(0xaab4b8, 0.00112);

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(68, w / h, 0.2, 1200);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      failIfMajorPerformanceCaveat: false,
    });
    this.renderer.setSize(w, h);
    // Balanced browser preset: cap DPR to avoid rendering millions of unnecessary pixels.
    // High-fidelity desktop preset: sharper native resolution and denser shadows.
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isSoftwareGl ? 0.75 : 1.05));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    // Studio IBL Environment Map for metallic paint, wet asphalt & chrome
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.textures = createProceduralTextures(
      Math.min(this.renderer.capabilities.getMaxAnisotropy(), 4)
    );

    // 3-Point Outdoor Lighting
    this.hemiLight = new THREE.HemisphereLight(0xe8eff0, 0x55534d, 1.18);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xffead5, 1.02);
    this.dirLight.position.set(-280, 340, 180);
    this.dirLight.castShadow = !this.isSoftwareGl;
    this.dirLight.shadow.mapSize.set(this.isSoftwareGl ? 384 : 1024, this.isSoftwareGl ? 384 : 1024);
    // Frustum más ajustado alrededor del jugador: más texeles útiles y menos sombras lavadas.
    this.dirLight.shadow.camera.near = 10;
    this.dirLight.shadow.camera.far = 520;
    const d = 190;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.dirLight.shadow.camera.updateProjectionMatrix();
    this.dirLight.shadow.radius = 2;
    this.scene.add(this.dirLight.target);
    this.dirLight.shadow.bias = -0.00025;
    this.dirLight.shadow.normalBias = 0.015;
    this.scene.add(this.dirLight);

    this.world = buildNuevaLimaWorld(this.scene, this.textures, this.isSoftwareGl);
    // Cúpula de cielo única, pegada a la cámara y dentro del plano lejano (las anteriores quedaban recortadas
    // y dejaban un disco gris con borde visible).
    for (const nm of ['sky', 'nuevo-cielo-lima']) {
      const o = this.scene.getObjectByName(nm);
      if (o) { o.visible = false; o.name = `${nm}-legacy`; }
    }
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 28), this.world.skyMat);
    skyDome.name = 'sky';
    skyDome.renderOrder = -10;
    skyDome.frustumCulled = false;
    this.world.skyMat.depthWrite = false;
    this.world.skyMat.fog = false;
    this.world.skyMat.toneMapped = false;
    this.scene.add(skyDome);
    this.scene.add(buildStuntPark(this.isSoftwareGl));
    this.buildProjectileBuildingIndex();
    this.lightPool = new LightPool(this.scene, this.isSoftwareGl ? 5 : 8);
    // Menos "plástico": superficies más mates y con poco brillo especular de entorno.
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        const sm = m as THREE.MeshStandardMaterial;
        if (!sm || !sm.isMeshStandardMaterial || sm.transparent) continue;
        sm.roughness = Math.max(sm.roughness, 0.62);
        sm.metalness = Math.min(sm.metalness, 0.45);
      }
    });
    this.controllableAircraft = createControllableAircraft(this.scene);
    buildRooftopDetail(this.scene);
    buildCityDetail(this.scene);
    buildStreetInfrastructure(this.scene);
    buildUrbanPresentation(this.scene);
    buildStreetscape(this.scene);
    settleOnParkRelief(this.scene);
    mergeStaticMeshes(this.scene, this.world);
    // Después de fusionar: las mallas fusionadas también se descartan por distancia.
    this.distanceCuller = new DistanceCuller(this.scene, this.camera);

    // Player Rig + Weapon Models
    this.playerRig = createPlayerModel(this.textures.contactShadow);
    // Cuerpo con esqueleto desactivado a pedido (se veía feo): se usa el modelo clásico. Poner true para reactivarlo.
    if (USE_RIGGED_PLAYER_BODY) void attachRiggedBody(this.playerRig).then(() => this.wardrobe.refreshVisuals()).catch((err) => console.warn('Cuerpo con esqueleto no disponible', err));
    this.playerRig.group.position.set(this.px, this.py, this.pz);
    this.wardrobe = new CharacterCustomizer(this.playerRig);
    this.wardrobe.updateBodyMorph(this.body.morph());
    try { const si = Number(localStorage.getItem('nueva-lima-hero-suit-v1')); if (si >= 0 && si < HERO_SUITS.length) this.heroSuitIndex = si; } catch { /* opcional */ }
    this.wardrobe.onApplied = () => this.applyHeroLook();
    try {
      const savedChar = localStorage.getItem('nueva-lima-playable-character-v1');
      this.playerCharacter = savedChar === 'ironman' ? 'ironman' : savedChar === 'vigia' ? 'vigia' : 'diego';
    } catch { this.playerCharacter = 'diego'; }
    this.ironManSuitProgress = this.playerCharacter === 'ironman' ? 1 : 0;
    this.ironManSuitTarget = this.ironManSuitProgress;
    this.applyPlayerCharacterVisibility();
    // Una instalación/partida nueva comienza con el aspecto y las estadísticas base.
    // La apariencia personalizada solo se recupera al cargar una partida guardada desde JATO.
    this.scene.add(this.playerRig.group);
    this.loadIronManAsset();

    WEAPON_LIST.forEach((spec) => {
      const wm = createWeaponMesh(spec.id);
      wm.visible = spec.id === this.currentWeaponId;
      this.playerRig.weaponMount.add(wm);
      this.weaponMeshes[spec.id] = wm;
    });

    // Mission Marker
    this.missionBeacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(2.4, 0),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, wireframe: true })
    );
    this.missionBeacon.visible = false;
    this.scene.add(this.missionBeacon);

    this.missionRing = new THREE.Mesh(
      new THREE.RingGeometry(4.2, 5.4, 32),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
      })
    );
    this.missionRing.rotation.x = -Math.PI / 2;
    this.missionRing.visible = false;
    this.scene.add(this.missionRing);

    // Police Helicopter (appears at Wanted Level 5)
    this.createHelicopter();

    this.spawnInitialTraffic();
    this.spawnInitialGangEnemies();
    this.spawnInitialAmbientCitizens();
    this.spawnIslandLife();
    this.spawnNextMission();
    this.applyWeatherVisuals(this.weather);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private createHelicopter() {
    this.helicopterGroup = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.6 });
    const hull = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.4, 7.6), hullMat);
    this.helicopterGroup.add(hull);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 6.2), hullMat);
    tail.position.set(0, 0.3, -6.2);
    this.helicopterGroup.add(tail);

    this.helicopterRotor = new THREE.Mesh(
      new THREE.BoxGeometry(12.5, 0.14, 0.65),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8 })
    );
    this.helicopterRotor.position.y = 1.65;
    this.helicopterGroup.add(this.helicopterRotor);
    this.helicopterRotorCross = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.14, 12.5),
      new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.82, roughness: 0.28 })
    );
    this.helicopterRotorCross.position.y = 1.66;
    this.helicopterGroup.add(this.helicopterRotorCross);
    this.helicopterTailRotor = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 3.2, 0.42),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.7, roughness: 0.3 })
    );
    this.helicopterTailRotor.position.set(0, 0.45, -9.05);
    this.helicopterGroup.add(this.helicopterTailRotor);
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x7dd3fc, roughness: 0.16, metalness: 0.22, transparent: true, opacity: 0.72, clearcoat: 0.9, clearcoatRoughness: 0.12 });
    const cockpit = new THREE.Mesh(new THREE.BoxGeometry(2.55, 1.35, 2.15), glassMat);
    cockpit.position.set(0, 0.38, 2.55);
    this.helicopterGroup.add(cockpit);
    const skidMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.72, roughness: 0.38 });
    for (const side of [-1, 1]) {
      const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 7.8, 20), skidMat);
      skid.rotation.x = Math.PI / 2;
      skid.position.set(side * 1.25, -1.45, 0.1);
      this.helicopterGroup.add(skid);
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.0, 20), skidMat);
      strut.position.set(side * 1.25, -0.92, 1.4);
      this.helicopterGroup.add(strut);
    }
    const navRed = new THREE.Mesh(new THREE.SphereGeometry(0.16, 24, 16), new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true }));
    const navGreen = new THREE.Mesh(new THREE.SphereGeometry(0.16, 24, 16), new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true }));
    navRed.position.set(-1.72, 0.2, 0);
    navGreen.position.set(1.72, 0.2, 0);
    this.helicopterGroup.add(navRed, navGreen);
    this.helicopterNavLights = [navRed, navGreen];

    this.helicopterSpot = new THREE.Mesh(
      new THREE.ConeGeometry(16, 62, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfef9c3,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    this.helicopterSpot.position.set(0, -32, 0);
    this.helicopterGroup.add(this.helicopterSpot);

    this.helicopterGroup.visible = false;
    this.scene.add(this.helicopterGroup);
  }

  public setWeather(mode: WeatherMode) {
    this.weather = mode;
    if (mode === 'garua_nocturna') {
      this.timeOfDayHours = 22.0;
    } else if (mode === 'verano_costa_verde') {
      this.timeOfDayHours = 11.5;
    } else {
      this.timeOfDayHours = 15.0;
    }
    this.applyWeatherVisuals(mode);
    const names: Record<WeatherMode, string> = {
      panza_de_burro: 'Clima: Panza de Burro (cielo cubierto 6500K y humedad)',
      garua_nocturna: 'Clima: Garúa Nocturna (asfalto húmedo y sodio/LED)',
      verano_costa_verde: 'Clima: Verano Costa Verde (sol directo y polvo periférico)',
    };
    this.showBanner(names[mode], 2.5);
    this.pushHUD(true);
  }

  public setTimeOfDay(hours: number) {
    this.timeOfDayHours = ((hours % 24) + 24) % 24;
    this.applyWeatherVisuals(this.weather);
    this.pushHUD(true);
  }

  public setAutoTimeCycle(auto: boolean) {
    this.autoTimeCycle = auto;
    this.pushHUD(true);
  }

  private applyWeatherVisuals(mode: WeatherMode) {
    if (!this.scene || !this.world) return;

    // 24h Lima solar elevation curve (0..24h, dawn ~06:00, zenith ~12:30, sunset ~18:30 over Pacific)
    const hr = this.timeOfDayHours;
    const sunAngle = ((hr - 6) / 12) * Math.PI; // 0 at 06:00, PI/2 at 12:00, PI at 18:00
    const sunElev = Math.sin(sunAngle); // -1..+1
    const daylight = THREE.MathUtils.clamp((sunElev + 0.18) / 0.85, 0, 1);
    const goldenHour = Math.exp(-Math.pow((sunElev - 0.12) / 0.24, 2));

    // Sun trajectory from east cerros (morning) to Pacific west (evening)
    const sunX = -Math.cos(sunAngle) * 760;
    const sunY = Math.max(-120, sunElev * 420);
    const sunZ = -180;
    this.sunOffset.set(sunX, Math.max(85, sunY), sunZ).setLength(400);
    this.world.sunMesh.position.set(sunX * 1.15, sunY * 1.1 + 40, sunZ);
    this.world.sunMesh.lookAt(0, 0, 0);

    const nightSky = new THREE.Color(0x1a1033);
    const nightFog = new THREE.Color(0x2a1a47);
    const dawnTint = new THREE.Color(0xff8a5c);

    let daySkyHex = 0xb9c5cb;
    let dayFogHex = 0x9ba9ae;
    let fogDensity = 0.00118;
    let sunVisibility = false;
    let roadRough = 0.86;
    let roadMetal = 0.02;

    if (mode === 'garua_nocturna') {
      daySkyHex = 0x5c697d;
      dayFogHex = 0x3b4659;
      fogDensity = 0.00185;
      roadRough = 0.5;
      roadMetal = 0.06;
    } else if (mode === 'verano_costa_verde') {
      daySkyHex = 0xffffff;
      dayFogHex = 0x9db4c8;
      fogDensity = 0.00095;
      sunVisibility = daylight > 0.15;
      roadRough = 0.9;
      roadMetal = 0.02;
    }

    const skyColor = nightSky.clone().lerp(new THREE.Color(daySkyHex), daylight);
    const fogColor = nightFog.clone().lerp(new THREE.Color(dayFogHex), daylight);
    // Atardeceres cálidos y noches violetas, estilo costa neón.
    fogColor.lerp(dawnTint, goldenHour * (mode === 'garua_nocturna' ? 0.18 : 0.45));

    this.scene.background = fogColor.clone();
    this.scene.fog = new THREE.FogExp2(fogColor.getHex(), THREE.MathUtils.lerp(0.00102, fogDensity * 0.94, daylight));
    this.world.skyMat.color.copy(skyColor);
    this.world.sunMesh.visible = sunVisibility;

    const hemiDaySky = new THREE.Color(mode === 'verano_costa_verde' ? 0xe8f5fa : 0xe5ecee);
    const hemiNightSky = new THREE.Color(0x475569);
    this.hemiLight.color.copy(hemiNightSky).lerp(hemiDaySky, daylight);
    this.hemiLight.groundColor.setHex(daylight < 0.25 ? 0x0f172a : 0x334155);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.72, mode === 'verano_costa_verde' ? 1.28 : 1.2, daylight);

    const dirNightCol = new THREE.Color(0xfde68a); // Sodio / LED urbano nocturno
    const dirDayCol = new THREE.Color(mode === 'verano_costa_verde' ? 0xfff5e8 : 0xf0e9df);
    dirDayCol.lerp(new THREE.Color(0xfdba74), goldenHour * (mode === 'garua_nocturna' ? 0.2 : 0.6));
    this.dirLight.color.copy(dirNightCol).lerp(dirDayCol, daylight);
    this.dirLight.intensity = THREE.MathUtils.lerp(0.58, mode === 'verano_costa_verde' ? 1.68 : 1.08, daylight);

    this.baseExposure = THREE.MathUtils.lerp(1.18, 1.12, daylight);
    this.world.roadMaterials.forEach((m) => {
      m.roughness = roadRough;
      m.metalness = roadMetal;
    });
  }

  private updateFerry(dt: number, elapsed: number) {
    if (!this.world.ferryBoat) return;
    const rider = this.ferry.update(this.world.ferryBoat, dt, elapsed);
    if (!rider) return;
    this.px = rider.x;
    this.py = rider.y;
    this.pz = rider.z;
    this.pvx = this.pvy = this.pvz = 0;
    this.playerRig.group.position.set(this.px, this.py, this.pz);
    if (rider.arrived) {
      this.showBanner(rider.arrived === 'island' ? 'Llegaste a Isla Costa Verde' : 'Llegaste al muelle de Costa Verde', 2.5);
      this.pushHUD(true);
    }
  }

  private spawnIslandLife() {
    for (const [kind, x, z] of ISLAND_PEOPLE) this.spawnEnemy(kind, x, z);
    const geometry = new THREE.BoxGeometry(0.9, 0.9, 0.9);
    const material = new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0x92400e, emissiveIntensity: 0.7 });
    this.islandCrates = ISLAND_CRATES.map(([x, z]) => {
      const crate = new THREE.Mesh(geometry, material);
      crate.position.set(x, groundHeightAt(x, z) + 0.8, z);
      this.scene.add(crate);
      return crate;
    });
  }

  /** Encargo de la isla: recuperar las cajas de los comerciantes. */
  private updateIslandCrates(elapsed: number) {
    for (const crate of this.islandCrates) {
      if (!crate.visible) continue;
      crate.rotation.y = elapsed * 1.5;
      if (this.activeVehicle || Math.hypot(this.px - crate.position.x, this.pz - crate.position.z) > 1.8) continue;
      crate.visible = false;
      const left = this.islandCrates.filter((c) => c.visible).length;
      this.money += left ? 60 : 500;
      this.showBanner(left ? `Caja del muelle recuperada · faltan ${left}` : 'Encargo de la isla completado · + S/ 500', 2.8);
      this.pushHUD(true);
    }
  }

  private spawnInitialTraffic() {
    const spawns: Array<[VehicleType, number, number, number]> = [
      ['sports', 45, 58, -Math.PI / 2],
      ['taxi', -22, 20, 0],
      ['metropolitano', -4.8, -40, 0],
      ['metropolitano', 4.8, 145, Math.PI],
      // Carretera de los cerros
      ['sports', 636, -199, 0],
      ['combi', 1050, -756, Math.PI / 2],
      ['taxi', 1646, -200, 0],
      ['delivery', 1150, 174, -Math.PI / 2],
      ['combi', -130, -80, Math.PI],
      ['delivery', 82, 55, Math.PI / 2],
      ['delivery', 195, -135, 0],
      ['taxi', 130, -140, 0],
      ['combi', 260, 40, Math.PI],
      ['sports', -265, 110, 0],
      ['police', -130, 140, Math.PI / 2],
      ['moto', -335, -80, 0],
      ['taxi', -335, 160, Math.PI],
      ['combi', 35, -210, Math.PI / 2],
      ['sports', 195, -65, -Math.PI / 2],
      // Lima Norte / S.M.P. & Callao Port/Airport mixed traffic
      ['mototaxi', 0, -490, 0],
      ['mototaxi', -130, -610, Math.PI / 2],
      ['mototaxi', 130, -565, Math.PI],
      ['delivery', 65, -595, -Math.PI / 2],
      ['combi', 0, -595, -Math.PI / 2],
      ['taxi', -130, -725, 0],
      ['sports', -265, -620, 0],
      ['police', 260, -465, 0],
      // Additional everyday traffic to keep the main districts active.
      ['taxi', 130, 250, Math.PI],
      ['sports', -130, 250, 0],
      ['combi', 260, -260, Math.PI / 2],
      ['mototaxi', 65, -735, 0],
      ['mototaxi', 195, -650, Math.PI],
      ['delivery', -130, -500, Math.PI / 2],
      ['taxi', 0, -790, 0],
      ['combi', 130, -780, Math.PI],
      ['sports', 260, -595, Math.PI / 2],
      ['moto', -265, -465, 0],
      ['taxi', 390, -195, Math.PI],
      ['combi', 390, 65, Math.PI / 2],
      ['delivery', -130, 65, 0],
      ['mototaxi', 0, -325, Math.PI / 2],
      ['sports', 130, 195, 0],
      ['taxi', 260, 195, Math.PI / 2],
      // Sierra viva: taxis, combis, motos y camionetas recorren todo el circuito de montaña.
      ['taxi', 780, -440, Math.PI / 2],
      ['combi', 1050, -760, 0],
      ['taxi', 1450, -800, Math.PI / 2],
      ['mototaxi', 1780, -560, 0],
      ['taxi', 1650, -200, Math.PI],
      ['combi', 1820, 150, Math.PI / 2],
      ['delivery', 1500, 360, Math.PI],
      ['mototaxi', 1150, 170, -Math.PI / 2],
      ['taxi', 880, 360, Math.PI],
      ['combi', 660, 195, Math.PI / 2],
      ['sports', 770, 0, 0],
      ['taxi', 990, -390, Math.PI / 2],
      // Refuerzo de tráfico civil en avenidas, SMP y pueblos serranos.
      ['taxi', 65, -455, Math.PI], ['combi', 195, -455, 0], ['mototaxi', -65, -455, Math.PI / 2],
      ['delivery', 260, -520, 0], ['moto', 130, -650, Math.PI], ['taxi', 390, -595, 0],
      ['combi', 0, -195, Math.PI / 2], ['mototaxi', -130, -325, 0], ['sports', 260, 260, Math.PI],
      ['taxi', 390, -65, Math.PI / 2], ['delivery', 130, 325, 0], ['combi', -265, -325, Math.PI],
      ['taxi', 1440, -200, Math.PI / 2],
      ['mototaxi', 1200, -40, 0],
    ];
    spawns.forEach(([type, x, z, angle]) => {
      const y = groundHeightAt(x, z);
      const [sx, sz] = this.resolveBuildingCollision(x, y, z, 1.4);
      const v = createVehicleModel(this.nextEntityId++, type, sx, y, sz, angle, this.textures.contactShadow);
      v.aiMode = type === 'metropolitano' ? 'corridor' : type === 'combi' || type === 'mototaxi' || type === 'delivery' ? 'weave' : 'grid';
      const route = nearestRoute(v.x, v.z, v.angle, type === 'metropolitano');
      const lane = laneStart(route, v.x, v.z);
      v.x = lane.x;
      v.z = lane.z;
      v.angle = Math.atan2(lane.fx, lane.fz);
      v.y = vehicleGroundAt(v.x, v.z);
      v.mesh.position.set(v.x, v.y, v.z);
      v.mesh.rotation.y = v.angle;
      this.routes.set(v.id, route);
      this.scene.add(v.mesh);
      this.vehicles.push(v);
    });

    // Vehículo personal del protagonista: queda estacionado junto al JATO de SMP.
    // No se incorpora a la red de tráfico para que no desaparezca circulando por la ciudad.
    const jatoCarX = 86;
    const jatoCarZ = -621;
    const jatoCarY = groundHeightAt(jatoCarX, jatoCarZ);
    const jatoCar = createVehicleModel(
      this.nextEntityId++,
      'sports',
      jatoCarX,
      jatoCarY,
      jatoCarZ,
      Math.PI / 2,
      this.textures.contactShadow
    );
    jatoCar.aiMode = 'grid';
    jatoCar.isPersonal = true;
    jatoCar.speed = 0;
    jatoCar.vx = 0;
    jatoCar.vz = 0;
    jatoCar.mesh.position.set(jatoCarX, jatoCarY, jatoCarZ);
    jatoCar.mesh.rotation.y = Math.PI / 2;
    this.emptied.add(jatoCar.id);
    this.scene.add(jatoCar.mesh);
    this.vehicles.push(jatoCar);

    // Moto Park: motos listas para hacer trucos junto a la entrada del parque.
    const parkBikes: Array<[VehicleType, number, number]> = [['moto', -44, 405], ['moto', -39, 405], ['delivery', -31, 405], ['moto', -26, 405], ['moto', -21, 405]];
    for (const [type, bx, bz] of parkBikes) {
      const bike = createVehicleModel(this.nextEntityId++, type, bx, groundHeightAt(bx, bz), bz, 0, this.textures.contactShadow);
      bike.speed = 0;
      this.emptied.add(bike.id);
      this.scene.add(bike.mesh);
      this.vehicles.push(bike);
    }

    // Estacionamiento del aeropuerto: autos reales, estacionados y listos para manejar.
    const lotTypes: VehicleType[] = ['sports', 'taxi', 'sports', 'taxi', 'police', 'combi', 'sports', 'taxi', 'delivery'];
    let lotIndex = 0;
    for (let i = 0; i < 15; i++) {
      if (i % 3 === 1) continue;
      const x = -119.2 + i * 5.6;
      const z = i % 2 ? -889 : -885;
      const car = createVehicleModel(
        this.nextEntityId++, lotTypes[lotIndex++ % lotTypes.length], x, 0, z,
        i % 2 ? Math.PI : 0, this.textures.contactShadow
      );
      car.aiMode = 'grid';
      car.speed = 0;
      this.emptied.add(car.id);
      this.scene.add(car.mesh);
      this.vehicles.push(car);
    }

    // Estacionamiento del deshuesadero: vehículos completos del mismo catálogo
    // que el tráfico. Están vacíos, quietos y se pueden abordar con E.
    const yardCars: Array<{ type: VehicleType; x: number; z: number; angle: number }> = [
      { type: 'sports', x: 431, z: -765, angle: 0 },
      { type: 'taxi', x: 455, z: -765, angle: 0 },
      { type: 'police', x: 479, z: -765, angle: 0 },
      { type: 'combi', x: 431, z: -797, angle: Math.PI },
      { type: 'sports', x: 455, z: -797, angle: Math.PI },
      { type: 'taxi', x: 479, z: -797, angle: Math.PI },
    ];
    for (const spot of yardCars) {
      const y = groundHeightAt(spot.x, spot.z) + 0.12;
      const car = createVehicleModel(this.nextEntityId++, spot.type, spot.x, y, spot.z, spot.angle, this.textures.contactShadow);
      car.aiMode = 'grid';
      car.speed = car.vx = car.vy = car.vz = 0;
      car.mesh.position.set(car.x, car.y, car.z);
      car.mesh.rotation.y = car.angle;
      this.emptied.add(car.id);
      this.scene.add(car.mesh);
      this.vehicles.push(car);
    }

    // Ambulancias del hospital: vehículos reales, vacíos, con llave puesta.
    for (const [ax, az, aa] of HOSPITAL_AMBULANCES) {
      const car = createVehicleModel(this.nextEntityId++, 'ambulance', ax, groundHeightAt(ax, az) + 0.12, az, aa, this.textures.contactShadow);
      car.aiMode = 'grid';
      car.speed = car.vx = car.vy = car.vz = 0;
      car.mesh.position.set(car.x, car.y, car.z);
      car.mesh.rotation.y = car.angle;
      this.emptied.add(car.id);
      this.scene.add(car.mesh);
      this.vehicles.push(car);
    }

    // Comisaría PNP Lima Centro: patrulleros reales (responden a la búsqueda policial) y agentes en la puerta.
    for (const [px2, pz2, pa] of POLICE_STATION.cars) {
      const car = createVehicleModel(this.nextEntityId++, 'police', px2, groundHeightAt(px2, pz2) + 0.12, pz2, pa, this.textures.contactShadow);
      car.aiMode = 'grid';
      car.speed = car.vx = car.vy = car.vz = 0;
      car.mesh.position.set(car.x, car.y, car.z);
      car.mesh.rotation.y = car.angle;
      this.emptied.add(car.id);
      this.scene.add(car.mesh);
      this.vehicles.push(car);
    }
    for (const [ox, oz] of POLICE_STATION.officers) this.spawnEnemy('police', ox, oz);
    // Serenazgo municipal: presencia en SMP y Miraflores, separado visualmente de la PNP.
    for (const [sx, sz] of [[-145, 30], [-118, -42], [55, -545]] as Array<[number, number]>) {
      this.spawnEnemy('serenazgo', sx, sz);
    }

    // Personal del Hospital Metropolitano: médicos, enfermería, paramédicos y pacientes.
    for (const [kind, x, z] of [
      ['doctor', 195, -521.6], ['nurse', 186.5, -514.2], ['nurse', 195, -500.5],
      ['suat', 190.5, -514.5], ['citizen', 191, -516.6], ['citizen', 199, -516.4],
    ] as Array<[NpcRole, number, number]>) {
      this.spawnEnemy(kind, x, z);
    }
  }

  /**
   * Población urbana con presupuesto: máximo de peatones ambientales activos,
   * actualización por intervalos y descarga fuera del radio. Empleados, metro,
   * policías, bandas y personajes de misión nunca entran en este pool.
   */
  private maintainAmbientPopulation(initial = false) {
    const softBudget = this.isSoftwareGl || this.frameAvg > 1/48;
    const target = softBudget ? 28 : 54;
    const despawnRadius = 178;
    for (let i=this.enemies.length-1;i>=0;i--) {
      const npc=this.enemies[i];
      if (!npc.isAmbient) continue;
      if (Math.hypot(npc.x-this.px,npc.z-this.pz)>despawnRadius) {
        this.scene.remove(npc.mesh);
        this.npcLeanVelocities.delete(npc.id);
        this.enemies.splice(i,1);
      }
    }
    const active=this.enemies.filter(npc=>npc.isAmbient).length;
    let toSpawn=Math.max(0,Math.min(target-active,initial?18:3));
    if(!toSpawn) return;
    const spawnRadius=initial?225:128;
    const candidates=this.ambientSpawnPoints
      .map(point=>({point,distance:Math.hypot(point.x-this.px,point.z-this.pz)}))
      .filter(entry=>entry.distance<spawnRadius)
      .sort((a,b)=>a.distance-b.distance);
    for(const entry of candidates) {
      if(toSpawn<=0) break;
      const {point}=entry;
      const occupied=this.enemies.some(npc=>npc.isAmbient&&Math.hypot(npc.x-point.x,npc.z-point.z)<11);
      if(occupied) continue;
      const npc=this.spawnEnemy(point.kind,point.x,point.z);
      npc.isAmbient=true;
      toSpawn--;
    }
  }

  private spawnInitialGangEnemies() {
    const spots: Array<[number, number]> = [
      [-130, -65],
      [195, -195],
      [260, 130],
      [-265, -195],
      [-335, -150],
      [435, -65],
      [455, 65],
      // San Martín de Porres sectors
      [95, -621],
      [-130, -680],
      [195, -560],
      [-65, -740],
    ];
    spots.forEach(([ex, ez]) => this.spawnEnemy('gang', ex, ez));
  }

  private spawnInitialAmbientCitizens() {
    const citizens: Array<[NpcRole, number, number]> = [
      ['citizen', 78, 28],
      ['citizen', 46, -12],
      ['merchant', 24, -76], // Pollería Don Lucho exterior
      ['citizen', -140, 32], // Malecón Miraflores
      ['citizen', -120, -40],
      ['merchant', 238, 77], // Galerías Gamarra, acceso peatonal de la manzana
      ['merchant', 274, -148], // Banco / Centro
      ['citizen', 140, -180], // Metro Línea 2 acceso
      ['citizen', 62, -522], // Parque Mayta Cápac S.M.P.
      ['merchant', -18, -610], // Vereda comercial del Óvalo Habich S.M.P.
      ['citizen', -245, -630], // Callao Puerto / Aduanas
      ['citizen', -95, 155],
      ['citizen', -65, 95],
      ['citizen', 95, 85],
      ['citizen', 175, 45],
      ['merchant', 205, -112],
      ['citizen', 305, -30],
      ['citizen', 350, -145],
      ['citizen', -205, -95],
      ['citizen', -180, -280],
      ['merchant', 85, -280],
      ['citizen', 190, -365],
      ['citizen', 285, -465],
      ['citizen', -205, -525],
      ['merchant', -65, -615],
      ['citizen', 150, -575],
      ['citizen', 285, -650],
      ['citizen', 65, -780],
      ['citizen', -265, -780],
      ['citizen', 345, 220],
      ['merchant', 305, 120],
      // Vecinos y visitantes en las plazas de los tres pueblos serranos.
      ['citizen', 972, -390], ['citizen', 1008, -390], ['citizen', 990, -371],
      ['merchant', 990, -414], ['citizen', 965, -410], ['citizen', 1018, -414],
      ['citizen', 1422, -200], ['citizen', 1458, -200], ['citizen', 1440, -181],
      ['merchant', 1440, -224], ['citizen', 1415, -220], ['citizen', 1468, -224],
      ['citizen', 1182, -40], ['citizen', 1218, -40], ['citizen', 1200, -21],
      ['merchant', 1200, -64], ['citizen', 1175, -60], ['citizen', 1228, -64],
      ['citizen', 955, -350], ['citizen', 1025, -350], ['citizen', 1398, -165],
      ['citizen', 1480, -240], ['citizen', 1160, -5], ['citizen', 1240, -80],
      // Más peatones y comerciantes en ejes comerciales y espacios públicos.
      ['citizen', 32, -545], ['citizen', 88, -560], ['merchant', 108, -620],
      ['citizen', -35, -620], ['citizen', 180, -610], ['citizen', 240, -575],
      ['citizen', -190, -700], ['merchant', -225, -660], ['citizen', -85, -760],
      ['citizen', 315, -520], ['citizen', 365, -560], ['merchant', 350, -625],
      ['citizen', 45, -250], ['citizen', 95, -225], ['citizen', 160, -255],
      ['citizen', 225, -115], ['merchant', 285, -125], ['citizen', 320, -180],
      ['citizen', -170, 110], ['citizen', -110, 180], ['merchant', 20, 140],
      ['citizen', 375, 110], ['citizen', 355, 175], ['citizen', 280, 245],
      ['citizen', 940, -390], ['citizen', 1040, -390], ['merchant', 1015, -365],
      ['citizen', 1385, -200], ['citizen', 1490, -200], ['merchant', 1460, -175],
      ['citizen', 1145, -40], ['citizen', 1255, -40], ['merchant', 1225, -15],
      // Refuerzo de vida cotidiana en aceras y zonas comerciales de Lima.
      ['citizen', 38, -540], ['citizen', 92, -540], ['merchant', 150, -610],
      ['citizen', 260, -610], ['citizen', -130, -565], ['citizen', 195, -735],
      ['merchant', 220, -120], ['citizen', 350, -85], ['citizen', 285, 85],
      ['merchant', 325, 180], ['citizen', -230, -570], ['citizen', -155, -735],
      // Mayor población peatonal: calles comerciales, parques y plazas de Sierra.
      ['citizen', 55, -555], ['citizen', 115, -575], ['merchant', 175, -590],
      ['citizen', 285, -585], ['citizen', -75, -655], ['citizen', -185, -625],
      ['citizen', 225, -690], ['merchant', 300, -690], ['citizen', 10, -720],
      ['citizen', 350, -735], ['citizen', -285, -685], ['citizen', 395, -590],
      ['citizen', 420, -110], ['merchant', 390, -165], ['citizen', 325, 35],
      ['citizen', -245, 45], ['citizen', -195, 205], ['merchant', -35, 205],
      ['citizen', 90, 205], ['citizen', 250, 205], ['citizen', 305, 265],
      ['citizen', -275, -420], ['merchant', -220, -475], ['citizen', -160, -500],
      // Vecinos adicionales en los tres centros poblados andinos.
      ['citizen', 948, -405], ['citizen', 985, -430], ['merchant', 1035, -410],
      ['citizen', 1000, -350], ['citizen', 1410, -215], ['citizen', 1448, -240],
      ['merchant', 1485, -215], ['citizen', 1460, -165], ['citizen', 1170, -55],
      ['citizen', 1200, -85], ['merchant', 1240, -45], ['citizen', 1235, -10],
      // Refuerzo de peatones en Costa Verde, Callao, Centro, Gamarra,
      // Habich y los espacios públicos de los pueblos serranos.
      ['citizen', -155, -165], ['citizen', -125, -205], ['merchant', -95, -185],
      ['citizen', -285, -560], ['citizen', -250, -535], ['merchant', -215, -555],
      ['citizen', 5, -585], ['citizen', 125, -650], ['citizen', 165, -655],
      ['merchant', 205, -640], ['citizen', 285, -555], ['citizen', 330, -590],
      ['citizen', 390, -610], ['citizen', 400, -655], ['merchant', 360, -680],
      ['citizen', 420, -35], ['citizen', 395, 15], ['merchant', 335, 65],
      ['citizen', 250, 285], ['citizen', 195, 285], ['citizen', -245, 255],
      ['citizen', 960, -435], ['citizen', 1035, -385], ['merchant', 1005, -445],
      ['citizen', 1400, -250], ['citizen', 1490, -185], ['merchant', 1450, -260],
      ['citizen', 1165, -85], ['citizen', 1245, -35], ['merchant', 1210, -95],
    ];
    // Los puntos son recetas de población, no NPC permanentes: se materializan
    // alrededor del jugador y se descargan al alejarse para mantener un presupuesto fijo.
    this.ambientSpawnPoints = citizens.map(([kind,x,z]) => ({kind,x,z}));
    this.ambientShopTargets = [
      {x:24,z:-83.5}, // Mercado Don Lucho
      {x:65,z:-656.5}, // Mercado San Martín
      ...GAMARRA_SHOP_INTERIORS.map(shop => ({x:shop.x,z:shop.frontZ-2.6})),
      ...MISSION_INTERIOR_VENUES.filter(v => v.style==='restaurant' || v.style==='gallery' || v.style==='textile')
        .map(v => ({x:v.x,z:v.z-v.d/2-2.4})),
      {x:-760+26*0.22,z:-220-20*0.22-2.4}, // Cevichería del muelle
    ];
    this.maintainAmbientPopulation(true);
    this.spawnAttendants();
    this.spawnMetroPassengers();
    this.spawnLinearMetroPassengers(1);
    this.spawnLinearMetroPassengers(2);
  }

  /** Pasajeros de Línea 3: esperan en andenes y recorren la ruta entre estaciones. */
  private spawnMetroPassengers() {
    SIERRA_METRO_STATIONS.forEach((station, stationIndex) => {
      for (let seat = 0; seat < 2; seat++) {
        const side = seat === 0 ? -1 : 1;
        const x = station.x + side * 6.5;
        const z = station.z + (seat === 0 ? -12 : 12);
        const passenger = this.spawnEnemy('citizen', x, z);
        const direction: 1 | -1 = stationIndex >= 3 ? -1 : 1;
        passenger.x = x;
        passenger.z = z;
        passenger.y = -11.91;
        passenger.homeX = x;
        passenger.homeZ = z;
        passenger.vx = 0;
        passenger.vz = 0;
        passenger.metroPassenger = {
          line: 3,
          station: stationIndex,
          destination: stationIndex + direction,
          direction,
          phase: 'waiting',
          waitTimer: 2 + seat * 3,
        };
        passenger.mesh.position.set(x, -11.91, z);
        this.poseNpcSeated(passenger);
      }
    });
  }

  /** Pasajeros para las líneas 1 y 2: los puntos de espera coinciden con los andenes existentes. */
  private spawnLinearMetroPassengers(line: 1 | 2) {
    LINEAR_METRO_STATIONS.forEach((stationZ, stationIndex) => {
      for (let seat = 0; seat < 2; seat++) {
        const side = seat === 0 ? -1 : 1;
        const x = (line === 1 ? 260 : 130) + (line === 2 ? side * 5.6 : side * 5.2);
        const y = line === 1 ? 15.1 : -10.36;
        const z = stationZ + (line === 2 ? (seat === 0 ? -12 : 12) : (seat === 0 ? -5.5 : 5.5));
        const passenger = this.spawnEnemy('citizen', x, z);
        const direction: 1 | -1 = stationIndex === 2 ? -1 : stationIndex === 0 ? 1 : (seat === 0 ? 1 : -1);
        passenger.x = x; passenger.y = y; passenger.z = z;
        passenger.homeX = x; passenger.homeZ = z;
        passenger.vx = 0; passenger.vz = 0;
        passenger.metroPassenger = {
          line, station: stationIndex, destination: stationIndex + direction,
          direction, phase: 'waiting', waitTimer: 2 + seat * 2.5,
        };
        passenger.mesh.position.set(x, y, z);
        if(line===2) {
          this.poseNpcSeated(passenger);
        }
      }
    });
  }

  /** Empleados en sus puestos: hacen creíbles los robos a cajas, bancos y tiendas. */
  private spawnAttendants() {
    const posts: Array<[NpcRole, number, number, number, string]> = [
      // Bodega Don Lucho: cajero tras el mostrador y vendedora de pollos a la brasa.
      ['merchant', 22.3, -101.4, 0, 'Cajero · Bodega Don Lucho'],
      ['merchant', 25.6, -101.4, 0, 'Vendedora · Pollería'],
      // Banco Metropolitano: cajeros tras las ventanillas y gerente en su escritorio.
      ['citizen', 286.3, -167, -Math.PI / 2, 'Cajero · Banco'],
      ['citizen', 286.3, -163, -Math.PI / 2, 'Cajera · Banco'],
      ['citizen', 286.3, -159, -Math.PI / 2, 'Cajero · Banco'],
      ['citizen', 290.9, -154.5, -Math.PI / 2, 'Gerente · Banco'],
    ];
    for (const shop of GAMARRA_SHOP_INTERIORS) {
      posts.push(['merchant', shop.x + 1.3, shop.frontZ + shop.depth - 0.55, Math.PI, 'Vendedor · ' + shop.name]);
    }
    for (const v of MISSION_INTERIOR_VENUES) {
      if (!['gallery', 'textile', 'restaurant', 'station', 'office'].includes(v.style)) continue;
      const role: NpcRole = v.style === 'office' || v.style === 'station' ? 'citizen' : 'merchant';
      const label = v.style === 'restaurant' ? 'Mozo' : v.style === 'station' ? 'Boletería' : v.style === 'office' ? 'Recepcionista' : 'Vendedor';
      if (v.style === 'restaurant') posts.push([role, v.x, v.z - v.d / 2 + 1.0, 0, label + ' · ' + v.name]);
      else if (v.style === 'office') posts.push([role, v.x, v.z + v.d * 0.28 - 1.1, 0, label + ' · ' + v.name]);
      else posts.push([role, v.x + v.w * 0.22, v.z - v.d * 0.22 - 1.0, 0, label + ' · ' + v.name]);
    }
    for (const [role, x, z, angle, label] of posts) {
      const e = this.spawnEnemy(role, x, z);
      const y = groundHeightAt(x, z);
      e.x = x; e.y = y; e.z = z; e.homeX = x; e.homeZ = z; e.angle = angle;
      e.mesh.position.set(x, y, z); e.mesh.rotation.y = angle;
      e.post = { x, z, angle, label };
    }
  }

  /** Pose sentada de un NPC: caderas a 90°, rodillas dobladas, pies planos y manos sobre los muslos. */
  private poseNpcSeated(e: EnemyEntity) {
    e.leftLeg.rotation.x = -1.5; e.rightLeg.rotation.x = -1.5;
    e.leftKnee.rotation.x = 1.5; e.rightKnee.rotation.x = 1.5;
    e.leftAnkle.rotation.x = 0; e.rightAnkle.rotation.x = 0;
    e.leftArm.rotation.x = -0.55; e.rightArm.rotation.x = -0.55;
    e.leftElbow.rotation.x = -0.7; e.rightElbow.rotation.x = -0.7;
  }

  private spawnEnemy(kind: NpcRole, x: number, z: number): EnemyEntity {
    const rawY = groundHeightAt(x, z);
    const [sx, sz] = this.resolveBuildingCollision(x, rawY, z, 0.65);
    const y = groundHeightAt(sx, sz);
    const islandDistance = Math.hypot((sx + 760) / 100, (sz + 220) / 66);
    const npcRegion: 'sierra' | 'island' | 'lima' =
      islandDistance <= 1 ? 'island' : sx > 520 ? 'sierra' : 'lima';
    const rig = createEnemyModel(kind, this.textures.contactShadow, npcRegion);
    rig.mesh.position.set(sx, y, sz);
    this.scene.add(rig.mesh);

    const hp =
      kind === 'suat'
        ? 145
        : kind === 'police'
        ? 95
        : kind === 'gang'
        ? 80
        : 55;
    const isWantedPursuer = (kind === 'police' || kind === 'suat') && this.wanted > 0;
    const entity: EnemyEntity = {
      id: this.nextEntityId++,
      kind,
      behaviorState: isWantedPursuer ? 'hostile' : 'peaceful',
      alertScore: isWantedPursuer ? 100 : 0,
      staggerTimer: 0,
      mesh: rig.mesh,
      leftArm: rig.leftArm,
      rightArm: rig.rightArm,
      leftLeg: rig.leftLeg,
      rightLeg: rig.rightLeg,
      leftElbow: rig.leftElbow, rightElbow: rig.rightElbow,
      leftKnee: rig.leftKnee, rightKnee: rig.rightKnee,
      leftAnkle: rig.leftAnkle, rightAnkle: rig.rightAnkle,
      headGroup: rig.headGroup,
      eyes: rig.eyes,
      brows: rig.brows,
      mouth: rig.mouth,
      spine: rig.spine, neck: rig.neck,
      leftShoulder: rig.leftShoulder, rightShoulder: rig.rightShoulder,
      leftWrist: rig.leftWrist, rightWrist: rig.rightWrist,
      leftFingers: rig.leftFingers, rightFingers: rig.rightFingers,
      leftToe: rig.leftToe, rightToe: rig.rightToe,
      expressionSeed: Math.random() * Math.PI * 2,
      homeX: sx,
      homeZ: sz,
      wanderAngle: Math.random() * Math.PI * 2,
      wanderTimer: 1 + Math.random() * 4,
      x: sx,
      y,
      z: sz,
      vx: 0,
      vz: 0,
      angle: Math.random() * Math.PI * 2,
      hp,
      maxHp: hp,
      fireCooldown: 0.6 + Math.random() * 0.8,
      walkCycle: Math.random() * 6,
      hitFlash: 0,
    };
    this.enemies.push(entity);
    return entity;
  }

  private spawnNextMission() {
    const storyMission = MISSION_CATALOG.find((entry) => entry.number === this.campaignMissionNumber);
    if (storyMission) {
      this.activeMissionDefinition = storyMission;
      const firstStage = storyMission.stages[0];
      this.mission = {
        id: this.missionIdCounter++,
        missionKey: storyMission.id,
        title: storyMission.title,
        description: storyMission.description,
        type: firstStage.type,
        targetX: firstStage.targetX,
        targetZ: firstStage.targetZ,
        reward: firstStage.reward,
        remainingTargets: firstStage.remainingTargets,
        stageIndex: 0,
        stageCount: storyMission.stages.length,
        stageTitle: firstStage.title,
      };
      this.configureMissionMarker();
      this.spawnMissionStageEnemies();
      this.spawnMissionCompanions(storyMission);
      if (this.started) this.beginMissionIntro(storyMission);
      this.showBanner(`${storyMission.act} · Misión ${storyMission.number}/100 · ${storyMission.title}`, 4);
      return;
    }
    this.activeMissionDefinition = null;
    const templates: Array<Omit<MissionState, 'id'>> = [
      {
        title: 'Primera misión · Regresa a tu JATO',
        description: 'Vuelve a tu JATO en San Martín de Porres (zona Av. Habich / José Granda). Entra al refugio y alcanza el punto de guardado para registrar tu partida.',
        type: 'home',
        targetX: 65,
        targetZ: -621,
        reward: 0,
        remainingTargets: 0,
      },
      {
        title: 'Corredor Vía Expresa · Javier Prado',
        description: 'Entrega el paquete junto a la estación del Metropolitano sin alerta policial.',
        type: 'courier',
        targetX: 16,
        targetZ: -125,
        reward: 650,
        remainingTargets: 0,
      },
      {
        title: 'Disputa de Cupos · Galerías Gamarra',
        description: 'Neutraliza a la banda de extorsionadores bajo el viaducto de la Línea 1.',
        type: 'eliminate',
        targetX: 260,
        targetZ: -65,
        reward: 1100,
        remainingTargets: 3,
      },
      {
        title: 'Carga Logística · Puerto del Callao',
        description: 'Recoge el manifiesto entre los contenedores rumbo al nuevo Jorge Chávez.',
        type: 'checkpoint',
        targetX: -265,
        targetZ: -640,
        reward: 950,
        remainingTargets: 0,
      },
      {
        title: 'Ruta Evitamiento · Óvalo Habich (S.M.P.)',
        description: 'Cruza el puente del Río Rímac evitando los desvíos hacia Av. Perú.',
        type: 'checkpoint',
        targetX: 0,
        targetZ: -575,
        reward: 850,
        remainingTargets: 0,
      },
      {
        title: 'Control Panamericana Norte · Plaza Norte',
        description: 'Despeja la banda vinculada al cobro de rutas en Lima Norte.',
        type: 'eliminate',
        targetX: -65,
        targetZ: -735,
        reward: 1150,
        remainingTargets: 3,
      },
      {
        title: 'Escaleras del Cerro · Red Barrial',
        description: 'Neutraliza a los tiradores en las terrazas de ladrillo del cerro.',
        type: 'eliminate',
        targetX: 432,
        targetZ: -65,
        reward: 950,
        remainingTargets: 3,
      },
      {
        title: 'Circuito Costa Verde · Bajada Armendáriz',
        description: 'Desciende hacia el litoral evitando el tráfico de retorno.',
        type: 'courier',
        targetX: -335,
        targetZ: 245,
        reward: 750,
        remainingTargets: 0,
      },
    ];

    const tpl = templates[(this.missionIdCounter - 1) % templates.length];
    this.mission = { ...tpl, id: this.missionIdCounter++ };

    this.configureMissionMarker();

    this.spawnMissionStageEnemies();
  }

  public startMissionFromBoard(missionKey: string) {
    if (!this.started || this.gameOver || this.cinematicActive) return;
    const definition = getMissionDefinition(missionKey);
    if (!definition || definition.stages.length === 0) return;
    this.activeMissionDefinition = definition;
    this.campaignMissionNumber = definition.number;
    const stage = definition.stages[0];
    this.mission = {
      id: this.missionIdCounter++,
      missionKey: definition.id,
      title: definition.title,
      description: definition.description,
      type: stage.type,
      targetX: stage.targetX,
      targetZ: stage.targetZ,
      reward: stage.reward,
      remainingTargets: stage.remainingTargets,
      stageIndex: 0,
      stageCount: definition.stages.length,
      stageTitle: stage.title,
    };
    this.configureMissionMarker();
    this.spawnMissionStageEnemies();
    // El reparto de esta misión es la única fuente de acompañantes activos.
    this.spawnMissionCompanions(definition);
    this.beginMissionIntro(definition);
    this.showBanner(`Misión iniciada · ${definition.title}`, 2.8);
    this.pushHUD(true);
  }

  private beginMissionIntro(definition: MissionDefinition) {
    this.introMissionForCutscene = definition;
    this.completedMissionForCutscene = null;
    this.missionCinematic = true;
    this.lastMissionVoicePhase = -1;
    this.cinPhaseKey = -1;
    this.unstageCutscene();
    soundEngine.stopVoice();
    this.cinematicActive = true;
    this.cinematicElapsed = 0;
    this.cinematicCaption = definition.introScene[0] ?? definition.title;
    this.isMouseFiring = false;
    this.isAiming = false;
    this.isAimToggle = false;
    this.pvx = this.pvy = this.pvz = 0;
    if (this.activeVehicle) this.activeVehicle.speed = 0;
    if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock?.();
    this.pushHUD(true);
  }

  private configureMissionMarker() {
    if (!this.mission) {
      this.missionBeacon.visible = false;
      this.missionRing.visible = false;
      return;
    }
    this.missionBeacon.visible = true;
    this.missionRing.visible = true;
    const y = groundHeightAt(this.mission.targetX, this.mission.targetZ);
    this.missionBeacon.position.set(this.mission.targetX, y + 5, this.mission.targetZ);
    this.missionRing.position.set(this.mission.targetX, y + 0.35, this.mission.targetZ);
    const color = this.mission.type === 'home' ? 0x38bdf8 : 0xfacc15;
    (this.missionBeacon.material as THREE.MeshBasicMaterial).color.setHex(color);
    (this.missionRing.material as THREE.MeshBasicMaterial).color.setHex(color);
  }

  private clearMissionStageEnemies() {
    if (this.missionStageEnemyIds.size === 0) return;
    for (const id of this.missionStageEnemyIds) {
      const index = this.enemies.findIndex((enemy) => enemy.id === id);
      if (index < 0) continue;
      const [enemy] = this.enemies.splice(index, 1);
      this.scene.remove(enemy.mesh);
      this.npcLeanVelocities.delete(id);
    }
    this.missionStageEnemyIds.clear();
  }

  private clearMissionCompanions() {
    this.pendingCompanions = [];
    for (const id of this.missionCompanionIds) {
      const index = this.enemies.findIndex((enemy) => enemy.id === id);
      if (index < 0) continue;
      const [companion] = this.enemies.splice(index, 1);
      companion.mesh.traverse((object) => {
        if (!(object instanceof THREE.Sprite)) return;
        const material = object.material as THREE.SpriteMaterial;
        material.map?.dispose();
        material.dispose();
      });
      this.scene.remove(companion.mesh);
      this.npcLeanVelocities.delete(id);
    }
    this.missionCompanionIds.clear();
  }

  private spawnMissionCompanions(definition: MissionDefinition | null) {
    this.clearMissionCompanions();
    if (!definition) return;

    // Solo aparecen personajes con presencia narrativa real en el reparto.
    // No se crean puertas ni marcadores: son NPC visibles que acompañan a Diego.
    const roster: Array<{ name: string; role: NpcRole }> = [];
    const add = (name: string, role: NpcRole = 'citizen') => {
      if (roster.length >= 3 || roster.some((entry) => entry.name === name)) return;
      roster.push({ name, role });
    };
    for (const member of definition.cast) {
      const key = member.toLowerCase();
      if (key === 'mateo') add('Mateo');
      else if (key === 'chacal') add('Chacal');
      else if (key === 'valeria') add('Valeria');
      else if (key === 'don lucho') add('Don Lucho', 'merchant');
      else if (key.includes('informante')) add('Informante');
      else if (key.includes('transportistas aliados')) add('Transportista', 'merchant');
      else if (key.includes('comerciantes aliados')) add('Comerciante aliado', 'merchant');
      else if (key.includes('lancheros aliados')) add('Lanchero aliado');
      else if (key.includes('aliados portuarios')) add('Trabajador portuario', 'merchant');
    }
    const forwardX = Math.sin(this.pAngle);
    const forwardZ = Math.cos(this.pAngle);
    const sideX = Math.cos(this.pAngle);
    const sideZ = -Math.sin(this.pAngle);
    // Nadie aparece "de la nada" al iniciar: los contactos esperan en el destino de la última etapa
    // y los aliados se incorporan en la etapa donde hacen falta (ver updatePendingCompanions).
    const stages = definition.stages;
    const firstFight = stages.findIndex((st) => st.type === 'eliminate');
    const allyStage = firstFight >= 0 ? firstFight : Math.max(0, stages.length - 1);
    this.pendingCompanions = roster.map((entry, slot) => {
      const contact = entry.name === 'Don Lucho' || entry.name === 'Informante' || entry.role === 'merchant' || entry.name === 'Lanchero aliado';
      return { ...entry, slot, mode: contact ? 'contact' as const : 'ally' as const,
        stage: contact ? Math.max(0, stages.length - 1) : allyStage, spawned: false, wait: 0 };
    });
  }

  /**
   * Los personajes de la misión aparecen cuando hacen falta, no al iniciar:
   * - contacto (Don Lucho, informante…): espera cerca del destino de la última etapa y aparece cuando te acercas;
   * - aliado (Mateo, Chacal…): llega corriendo desde fuera de tu vista al empezar la etapa donde se necesita.
   */
  private updatePendingCompanions(dt: number) {
    if (!this.pendingCompanions.length || !this.mission || this.cinematicActive || this.missionCinematic) return;
    const stage = this.mission.stageIndex ?? 0;
    for (const pc of this.pendingCompanions) {
      if (pc.spawned || stage < pc.stage) continue;
      if (pc.mode === 'contact') {
        const tx = this.mission.targetX, tz = this.mission.targetZ;
        if (Math.hypot(this.px - tx, this.pz - tz) > 120) continue;
        const ang = Math.atan2(this.px - tx, this.pz - tz) + (pc.slot % 2 ? 0.8 : -0.8);
        const [sx, sz] = this.resolveBuildingCollision(tx + Math.sin(ang) * 3.2, groundHeightAt(tx, tz), tz + Math.cos(ang) * 3.2, 0.48, true);
        this.materializeCompanion(pc, pc.slot, sx, sz, 'contact');
        pc.spawned = true;
        continue;
      }
      if (this.activeVehicle || this.metroRide || this.flyingAircraft) continue;
      pc.wait += dt;
      if (pc.wait < (stage === 0 ? 5 : 1.5)) continue;
      const camFwd = _cutP;
      this.camera.getWorldDirection(camFwd);
      for (let i = 0; i < 14; i++) {
        const ang = this.pAngle + Math.PI + (i - 7) * 0.45;
        const dist = 42 + (i % 3) * 7;
        const x = this.px + Math.sin(ang) * dist, z = this.pz + Math.cos(ang) * dist;
        const inView = ((x - this.px) * camFwd.x + (z - this.pz) * camFwd.z) / dist > -0.2;
        if (inView && this.hasLineOfSight(this.px, this.pz, x, z)) continue;
        const [rx, rz] = this.resolveBuildingCollision(x, groundHeightAt(x, z), z, 0.48, true);
        if (Math.hypot(rx - x, rz - z) > 0.3 || Math.abs(groundHeightAt(x, z) - this.py) > 3) continue;
        this.materializeCompanion(pc, pc.slot, x, z, 'ally');
        pc.spawned = true;
        this.showBanner(`${pc.name} se une a ti`, 2.2);
        break;
      }
    }
  }

  private materializeCompanion(entry: { name: string; role: NpcRole }, slot: number, x: number, z: number, mode: 'ally' | 'contact') {
      const companion = this.spawnEnemy(entry.role, x, z);
      companion.isMissionCompanion = true;
      companion.companionName = entry.name;
      companion.companionSlot = slot;
      companion.companionMode = mode;
      companion.behaviorState = 'peaceful';
      companion.alertScore = 0;
      companion.hp = companion.maxHp = 9999;

      // Rótulo discreto para identificar al personaje que acompaña en cada misión.
      const labelCanvas = document.createElement('canvas');
      labelCanvas.width = 320;
      labelCanvas.height = 80;
      const ctx = labelCanvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = 'rgba(12, 20, 30, 0.78)';
        ctx.beginPath();
        ctx.roundRect(12, 10, 296, 60, 18);
        ctx.fill();
        ctx.font = 'bold 34px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(entry.name, 160, 41, 276);
        const labelTexture = new THREE.CanvasTexture(labelCanvas);
        labelTexture.colorSpace = THREE.SRGBColorSpace;
        const label = new THREE.Sprite(new THREE.SpriteMaterial({
          map: labelTexture,
          transparent: true,
          depthTest: false,
          sizeAttenuation: true,
        }));
        label.position.set(0, 2.65, 0);
        label.scale.set(2.6, 0.65, 1);
        label.renderOrder = 20;
        companion.mesh.add(label);
      }
      this.missionCompanionIds.add(companion.id);
      return companion;
  }

  private spawnMissionStageEnemies() {
    this.clearMissionStageEnemies();
    if (!this.mission || this.mission.type !== 'eliminate') return;
    for (let i = 0; i < this.mission.remainingTargets; i++) {
      const angle = (i * Math.PI * 2) / Math.max(1, this.mission.remainingTargets);
      const enemy = this.spawnEnemy('gang', this.mission.targetX + Math.cos(angle) * 14, this.mission.targetZ + Math.sin(angle) * 14);
      this.missionStageEnemyIds.add(enemy.id);
    }
  }

  private advanceMissionStage() {
    if (!this.mission || !this.activeMissionDefinition) {
      this.completeMission();
      return;
    }

    // Las etapas intermedias pagan aquí; la última se liquida en completeMission().
    const nextIndex = (this.mission.stageIndex ?? 0) + 1;
    const nextStage = this.activeMissionDefinition.stages[nextIndex];
    if (!nextStage) {
      this.completeMission();
      return;
    }
    const stageReward = Math.max(0, this.mission.reward);
    if (stageReward > 0) {
      this.money += stageReward;
      this.score += stageReward * 2;
      this.showBanner(`Etapa completada · +S/ ${stageReward}`, 2.2);
    }
    this.mission = {
      ...this.mission,
      type: nextStage.type,
      targetX: nextStage.targetX,
      targetZ: nextStage.targetZ,
      reward: nextStage.reward,
      remainingTargets: nextStage.remainingTargets,
      stageIndex: nextIndex,
      stageCount: this.activeMissionDefinition.stages.length,
      stageTitle: nextStage.title,
    };
    this.configureMissionMarker();
    this.spawnMissionStageEnemies();
    this.showBanner(`Etapa ${nextIndex + 1}/${this.mission.stageCount} · ${nextStage.title}`, 2.6);
    this.pushHUD(true);
  }

  // =========================================================
  // PUBLIC CONTROLS FOR REACT UI
  // =========================================================
  public start() {
    soundEngine.unlock();
    this.started = true;
    this.gameOver = false;
    this.clearPlayerRagdoll();
    this.pauseMenuOpen = false;
    this.cinematicActive = true;
    this.cinematicElapsed = 0;
    this.cinematicBlend = 0;
    this.cinematicCaption = 'Después de escapar a España, Diego vuelve a su país.';
    this.pushHUD(true);
  }

  public skipCinematic() {
    if (!this.cinematicActive) return;
    if (this.missionCinematic) {
      this.finishMissionCinematic();
      return;
    }
    this.cinematicActive = false;
    this.endPrologue();
    this.cinematicBlend = 1.0;
    this.cinematicCaption = '';
    this.cinematicSubtitle = '';
    this.cinematicFade = 0;
    if (this.activeMissionDefinition && this.mission) {
      this.beginMissionIntro(this.activeMissionDefinition);
    } else {
      this.showBanner('Bienvenido de vuelta, Diego', 3.0);
      this.pushHUD(true);
    }
  }

  private finishMissionCinematic() {
    if (!this.missionCinematic) return;
    this.unstageCutscene();
    const intro = this.introMissionForCutscene;
    const completed = this.completedMissionForCutscene;
    this.missionCinematic = false;
    soundEngine.stopVoice();
    this.lastMissionVoicePhase = -1;
    this.introMissionForCutscene = null;
    this.completedMissionForCutscene = null;
    this.cinematicActive = false;
    this.cinematicCaption = '';
    this.playerRig.group.visible = true;
    this.playerRig.group.position.set(this.px, this.py, this.pz);
    this.playerRig.group.rotation.y = this.pAngle;
    this.cinematicBlend = 1;
    this.cinematicFade = 0;
    this.camera.rotation.z = 0;
    if (intro) {
      this.showBanner(`Misión iniciada · ${intro.title}`, 3.2);
      this.pushHUD(true);
      return;
    }
    if (completed) {
      // La participación termina con la misión: no arrastrar aliados a la siguiente.
      this.clearMissionCompanions();
      this.clearMissionStageEnemies();
    }
    if (completed?.missionKey) {
      const finishedDefinition = getMissionDefinition(completed.missionKey);
      if (finishedDefinition) this.campaignMissionNumber = finishedDefinition.number + 1;
    }
    this.spawnNextMission();
    this.showBanner(completed ? `La historia continúa · ${completed.title}` : 'La historia continúa', 3.2);
    this.pushHUD(true);
  }

  /** Coloca a los interlocutores de la escena frente a Diego (en terreno libre) y esconde a los acompañantes. */
  private stageCutscene(lines: string[]) {
    this.unstageCutscene();
    this.cutStaged = true;
    this.cutWeaponWasVisible = this.playerRig.weaponMount.visible;
    this.playerRig.weaponMount.visible = false;   // sin arma en mano durante la conversación
    const names: string[] = [];
    for (const l of lines) {
      const sp = parseSpeaker(l);
      if (sp && !isPlayerName(sp.speaker) && !isOffscreenName(sp.speaker) && !names.includes(sp.speaker)) names.push(sp.speaker);
    }
    for (const e of this.enemies) if (e.isMissionCompanion && e.mesh.visible) { e.mesh.visible = false; this.cutHidden.push(e); }
    const aboveGround = this.py - groundHeightAt(this.px, this.pz) > 0.4;
    const blocked = (x: number, y: number, z: number) => WORLD_COLLIDERS.some((c) =>
      Math.abs(x - c.x) < c.w / 2 + 0.45 && Math.abs(z - c.z) < c.d / 2 + 0.45 && c.y < y + 1.7 && c.y + c.h > y + 0.3);
    const offsets = [0, 0.55, -0.55, 1.1, -1.1, 1.7, -1.7];
    names.slice(0, 3).forEach((name) => {
      const role: NpcRole = /lucho|comerciante|transportista|portuario|vendedor|mozo|tendero|señora|doña/i.test(name) ? 'merchant'
        : /polic|serenazgo/i.test(name) ? 'police' : /chacal|matón|pandill|armend/i.test(name) ? 'gang' : 'citizen';
      const model = createEnemyModel(role, this.textures.contactShadow, 'lima');
      let placed = false;
      for (const dist of [2.4, 3.0, 1.9, 3.8]) {
        for (const off of offsets) {
          const ang = this.pAngle + off;
          const x = this.px + Math.sin(ang) * dist, z = this.pz + Math.cos(ang) * dist;
          const gy = groundHeightAt(x, z);
          if (!aboveGround && Math.abs(gy - this.py) > 0.5) continue;
          if (blocked(x, this.py, z)) continue;
          if ([...this.cutActors.values()].some((a) => Math.hypot(a.mesh.position.x - x, a.mesh.position.z - z) < 1.3)) continue;
          model.mesh.position.set(x, this.py, z);
          placed = true;
          break;
        }
        if (placed) break;
      }
      if (!placed) return;
      model.mesh.rotation.y = Math.atan2(this.px - model.mesh.position.x, this.pz - model.mesh.position.z);
      this.scene.add(model.mesh);
      let h = 0; for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 997;
      this.cutActors.set(name.toLowerCase(), { mesh: model.mesh, actor: {
        root: model.mesh, head: model.headGroup, lArm: model.leftArm, rArm: model.rightArm,
        lElbow: model.leftElbow, rElbow: model.rightElbow, lLeg: model.leftLeg, rLeg: model.rightLeg,
        lKnee: model.leftKnee, rKnee: model.rightKnee, lAnkle: model.leftAnkle, rAnkle: model.rightAnkle,
        mouth: model.mouth, brows: model.brows, eyes: model.eyes, seed: 0.6 + (h % 50) / 10,
      } });
    });
  }

  private unstageCutscene() {
    for (const { mesh } of this.cutActors.values()) {
      this.scene.remove(mesh);
      mesh.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry?.dispose(); });
    }
    this.cutActors.clear();
    for (const e of this.cutHidden) e.mesh.visible = true;
    this.cutHidden = [];
    if (this.cutStaged) {
      const r = this.playerRig;
      for (const j of [r.leftArmPivot, r.rightArmPivot, r.leftLegPivot, r.rightLegPivot, r.headGroup, r.bodyPivot]) j.rotation.set(0, 0, 0);
      r.bodyPivot.position.y = 0;
      this.resetJoints();
      r.weaponMount.visible = this.cutWeaponWasVisible;
      if (r.mouth) r.mouth.scale.y = 0.65;
      r.brows?.forEach((b, i) => { b.rotation.z = (i === 0 ? -1 : 1) * -0.08; });
    }
    this.cutPlayerActor = null;
    this.cutStaged = false;
  }

  private updateMissionCinematic(dt: number) {
    this.cinematicElapsed += dt;
    const t = this.cinematicElapsed;
    const completed = this.completedMissionForCutscene;
    const intro = this.introMissionForCutscene;
    if (!completed && !intro) { this.finishMissionCinematic(); return; }

    const definition = intro ?? (completed?.missionKey ? getMissionDefinition(completed.missionKey) : undefined);
    const fallback = [
      'CAPÍTULO · LA RECUPERACIÓN DE LIMA',
      'Los barrios recuperan sus espacios y vuelven a conectarse.',
      'El siguiente paso empieza ahora.',
    ];
    const lines = intro?.introScene ?? definition?.outroScene ?? fallback;
    // Cada línea dura según su texto: los diálogos necesitan tiempo para leerse y actuarse.
    const lineDur = lines.map((l) => {
      const sp = parseSpeaker(l);
      if (sp) return THREE.MathUtils.clamp(1.2 + sp.text.length * 0.058, 3.0, 8.0);
      if (/^[A-ZÁÉÍÓÚÑ ·.\-/0-9]{6,}$/.test(l.trim())) return 2.6;
      return THREE.MathUtils.clamp(1.8 + l.length * 0.04, 2.8, 6.5);
    });
    const duration = Math.max(7.2, lineDur.reduce((a, b) => a + b, 0));
    const progress = THREE.MathUtils.clamp(t / duration, 0, 1);
    let phase = 0, phaseStart = 0;
    while (phase < lines.length - 1 && t >= phaseStart + lineDur[phase]) { phaseStart += lineDur[phase]; phase++; }
    const phaseLength = lineDur[phase];
    const phaseProgress = THREE.MathUtils.clamp((t - phaseStart) / phaseLength, 0, 1);
    this.cinematicCaption = lines[phase];
    if (phase !== this.lastMissionVoicePhase) {
      this.lastMissionVoicePhase = phase;
      const spokenLine = lines[phase].match(/^([^:]{2,48}):\s*«([\s\S]+)»\.?$/);
      if (spokenLine) void soundEngine.playVoiceLine(spokenLine[1].trim(), spokenLine[2].trim());
      else soundEngine.stopVoice();
    }

    const targetX = intro ? (this.mission?.targetX ?? this.px) : (completed?.targetX ?? this.px);
    const targetZ = intro ? (this.mission?.targetZ ?? this.pz) : (completed?.targetZ ?? this.pz);
    const shot = progress < 0.34 ? 0 : progress < 0.68 ? 1 : 2;
    const localShot = shot === 0
      ? progress / 0.34
      : shot === 1
        ? (progress - 0.34) / 0.34
        : (progress - 0.68) / 0.32;
    const cinematicAngle = this.pAngle + Math.PI;

    // Mantener el avatar real: vestuario, peinado, tatuajes y accesorios siguen
    // siendo los del jugador, sin sustituirlo por un modelo genérico.
    this.playerRig.group.visible = true;
    this.playerRig.group.position.set(this.px, this.py, this.pz);
    if (!this.cutStaged) { this.stageCutscene(lines); this.playerRig.group.rotation.y = this.pAngle; }

    // Reparto en pantalla: Diego y sus interlocutores se miran, hablan con gestos y escuchan con reacciones.
    const spoken = parseSpeaker(lines[phase]);
    const diegoSpeaks = !!spoken && isPlayerName(spoken.speaker);
    const speakerActor = spoken && !diegoSpeaks ? this.cutActors.get(spoken.speaker.toLowerCase()) : undefined;
    const firstActor = this.cutActors.values().next().value as { mesh: THREE.Group; actor: Actor } | undefined;
    const focusActor = speakerActor ?? firstActor;
    const rg0 = this.playerRig.group;
    let headRel = 0;
    if (focusActor) headRel = turnToward(rg0, focusActor.mesh.position.x, focusActor.mesh.position.z, dt, 3.2);
    else rg0.rotation.y += (Math.atan2(Math.sin(this.pAngle - rg0.rotation.y), Math.cos(this.pAngle - rg0.rotation.y))) * (1 - Math.exp(-3 * dt));
    if (!this.cutPlayerActor) {
      const r = this.playerRig;
      this.cutPlayerActor = {
        root: r.group, body: r.bodyPivot, head: r.headGroup, lArm: r.leftArmPivot, rArm: r.rightArmPivot,
        lElbow: r.leftElbow, rElbow: r.rightElbow, lLeg: r.leftLegPivot, rLeg: r.rightLegPivot,
        lKnee: r.leftKnee, rKnee: r.rightKnee, lAnkle: r.leftAnkle, rAnkle: r.rightAnkle,
        mouth: r.mouth, brows: r.brows, seed: 1.7,
      };
    }
    actConversation(this.cutPlayerActor, t, diegoSpeaks ? 'speak' : 'listen', dt, 0.85, headRel);
    for (const { mesh, actor } of this.cutActors.values()) {
      const rel = turnToward(mesh, this.px, this.pz, dt, 3.2);
      actConversation(actor, t, actor === speakerActor?.actor ? 'speak' : 'listen', dt, 0.55 + (actor.seed % 1) * 0.45, rel);
    }

    // Plano por línea de guion: cada uno con su trayectoria, lente y empuje propios (ver cinematicCamera.ts).
    const isHeading = /^[A-ZÁÉÍÓÚÑ ·.\-/0-9]{6,}$/.test(lines[phase].trim());
    const dialogue = !!focusActor && !isHeading && (!spoken || !isOffscreenName(spoken.speaker));
    let shotKind: ReturnType<typeof pickShot> | 'dialogue' = dialogue ? 'dialogue' : pickShot(lines[phase], phase, lines.length, phase > 0 ? pickShot(lines[phase - 1], phase - 1, lines.length, null) : null);
    if (!dialogue && spoken && isOffscreenName(spoken.speaker)) shotKind = 'closeup';
    const pPos = _cutP.set(this.px, this.py, this.pz);
    const poseFor = (flip: number, u: number) => {
      if (shotKind === 'dialogue' && focusActor) {
        const aPos = _cutA.copy(focusActor.mesh.position);
        // Quién habla y quién escucha. Sin hablante (narración) se encuadra a los dos.
        const S = diegoSpeaks ? pPos : aPos, L = diegoSpeaks ? aPos : pPos;
        if (!spoken) return dialoguePose('two', u, aPos, pPos, flip);
        const order = phase % 2 === 0 ? ['ots', 'closeup'] as const : ['two', 'closeup'] as const;
        if (u < 0.5) return dialoguePose(order[0], u / 0.5, S, L, flip);
        if (u < 0.82) return dialoguePose(order[1], (u - 0.5) / 0.32, S, L, flip);
        return dialoguePose('closeup', (u - 0.82) / 0.18, L, S, -flip);   // plano de reacción del que escucha
      }
      return shotPose({
        kind: shotKind as Exclude<typeof shotKind, 'dialogue'>, u,
        px: this.px, py: this.py, pz: this.pz,
        fx: Math.sin(this.pAngle), fz: Math.cos(this.pAngle),
        tx: targetX, ty: groundHeightAt(targetX, targetZ), tz: targetZ,
        flip,
      });
    };
    // Al empezar cada plano se elige el lado de cámara con la vista más despejada (sin atravesar muros).
    if (this.cinPhaseKey !== phase) {
      this.cinPhaseKey = phase;
      let bestFlip = phase % 2 === 0 ? 1 : -1, bestScore = -1;
      for (const f of [bestFlip, -bestFlip]) {
        let score = 1;
        for (const u of [0.1, 0.4, 0.65, 0.95]) {
          const pz = poseFor(f, u);
          score = Math.min(score, clearFraction(WORLD_COLLIDERS, pz.lx, pz.ly, pz.lz, pz.x, pz.y, pz.z));
        }
        if (score > bestScore + 0.02) { bestScore = score; this.cinFlip = f; }
      }
      this.cinPull = 1;
    }
    const cam = poseFor(this.cinFlip, phaseProgress);
    // Si hay un muro entre foco y cámara, acercar la cámara (rápido al cerrarse, suave al abrirse).
    const free = clearFraction(WORLD_COLLIDERS, cam.lx, cam.ly, cam.lz, cam.x, cam.y, cam.z);
    this.cinPull = free < this.cinPull ? free : THREE.MathUtils.damp(this.cinPull, free, 2.5, dt);
    cam.x = cam.lx + (cam.x - cam.lx) * this.cinPull;
    cam.y = cam.ly + (cam.y - cam.ly) * this.cinPull;
    cam.z = cam.lz + (cam.z - cam.lz) * this.cinPull;
    const hh = handheld(t, shotKind === 'wide' ? 0.05 : 0.02);
    const cx = cam.x + hh.x, cz = cam.z + hh.z;
    const cy = Math.max(cam.y + hh.y, groundHeightAt(cx, cz) + 0.45);
    this.camera.position.set(cx, cy, cz);
    _camTarget.set(cam.lx, cam.ly, cam.lz);
    this.camera.lookAt(_camTarget);
    this.camera.rotateZ(cam.roll + hh.roll);
    this.camera.fov = cam.fov;
    this.camera.updateProjectionMatrix();
    // Entrada desde negro, corte con breve fundido entre planos y salida a negro.
    const toCut = Math.min(phaseProgress * phaseLength, (1 - phaseProgress) * phaseLength);
    let fade = Math.max(0, 1 - t / 0.7, 1 - (duration - t) / 0.7);
    if (phase > 0 || phaseProgress < 1) fade = Math.max(fade, THREE.MathUtils.clamp(1 - toCut / 0.16, 0, 1) * 0.55);
    this.cinematicFade = THREE.MathUtils.clamp(fade, 0, 1);
    void shot; void localShot; void cinematicAngle; void progress;

    this.scene.getObjectByName('sky')?.position.set(this.camera.position.x, 0, this.camera.position.z);
    if (t >= duration) this.finishMissionCinematic();
    this.pushHUD(false);
  }

  public restart() {
    this.staticFreezer.unfreezeAll();
    soundEngine.unlock();
    // Reaparecer en el acceso del Hospital Metropolitano de Lima Norte.
    // El punto queda fuera de la huella del edificio y sobre terreno transitable.
    this.px = HOSPITAL_SPAWN.x;
    this.pz = HOSPITAL_SPAWN.z;
    this.py = groundHeightAt(this.px, this.pz);
    this.pvx = 0;
    this.pvy = 0;
    this.pvz = 0;
    this.health = this.maxHealth;
    this.armor = 50;
    this.stamina = 100;
    this.nitro = 100;
    this.wanted = 0;
    this.wantedCooldown = 0;
    this.activeRobbery = null;
    this.mission = null;
    this.activeMissionDefinition = null;
    this.campaignMissionNumber = 1;
    this.introMissionForCutscene = null;
    this.clearMissionStageEnemies();
    this.clearMissionCompanions();
    this.missionCinematic = false;
    this.completedMissionForCutscene = null;
    this.missionBeacon.visible = false;
    this.missionRing.visible = false;
    this.inCover = false;
    this.isSwimming = false;
    this.swimDiveOffset = 0;
    this.freeCamera = false;
    this.pauseMenuOpen = false;
    this.cinematicActive = false;
    this.endPrologue();
    this.cancelCarjack();
    this.ferry.reset();
    this.activeVehicle = null;
    const personalCar = this.vehicles.find((vehicle) => vehicle.isPersonal);
    if (personalCar) {
      personalCar.x = 86;
      personalCar.z = -621;
      personalCar.y = groundHeightAt(personalCar.x, personalCar.z);
      personalCar.angle = Math.PI / 2;
      personalCar.speed = 0;
      personalCar.vx = 0;
      personalCar.vz = 0;
      personalCar.hp = personalCar.maxHp;
      personalCar.isDestroyed = false;
      personalCar.mesh.visible = true;
      personalCar.mesh.position.set(personalCar.x, personalCar.y, personalCar.z);
      personalCar.mesh.rotation.y = personalCar.angle;
      this.emptied.add(personalCar.id);
    }
    this.playerRig.group.visible = true;
    this.playerRig.bodyPivot.rotation.set(0, 0, 0);
    this.weapons = createInitialWeapons();
    this.selectWeapon('pistol');
    this.gameOver = false;
    this.clearPlayerRagdoll();
    this.started = true;
    this.showBanner('Te atendieron en el Hospital Metropolitano · Lima Norte', 2.8);
    this.pushHUD(true);
  }

  public selectWeapon(id: WeaponId) {
    this.weaponHudTimer = 3.8;
    if (this.currentWeaponId === id) {
      this.pushHUD(true);
      return;
    }
    this.currentWeaponId = id;
    this.combatReady = 3;
    this.isReloading = false;
    this.reloadTimer = 0;
    Object.entries(this.weaponMeshes).forEach(([k, mesh]) => {
      if (mesh) mesh.visible = k === id;
    });
    this.pushHUD(true);
  }

  public cycleCategoryWeapon(categoryId: WeaponCategoryId, dir: 1 | -1) {
    const cat = WEAPON_WHEEL_CATEGORIES.find((c) => c.id === categoryId);
    if (!cat || cat.weaponIds.length <= 1) return;
    const idx = cat.weaponIds.indexOf(this.currentWeaponId);
    const cur = idx >= 0 ? idx : 0;
    const next = (cur + dir + cat.weaponIds.length) % cat.weaponIds.length;
    this.selectWeapon(cat.weaponIds[next]);
    soundEngine.playWheelTick();
  }

  public setWeaponWheelOpen(open: boolean) {
    if (!this.started || this.gameOver || this.freeCamera || this.pauseMenuOpen || this.cinematicActive) open = false;
    if (this.weaponWheelOpen === open) return;
    this.weaponWheelOpen = open;
    if (open) {
      this.supplyMenuOpen = false;
      this.weaponHudTimer = 3.8;
      this.isMouseFiring = false;
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
    }
    this.pushHUD(true);
  }

  private applyPlayerAppearance(appearance: PlayerAppearance) {
    const validColor = (value: number, fallback: number) =>
      Number.isInteger(value) && value >= 0 && value <= 0xffffff ? value : fallback;
    this.playerRig.outfitMaterials.jacket.color.setHex(validColor(appearance.jacket, 0x647078));
    this.playerRig.outfitMaterials.pants.color.setHex(validColor(appearance.pants, 0x34495e));
    this.playerRig.outfitMaterials.shoes.color.setHex(validColor(appearance.shoes, 0xd6d4cc));
    this.playerRig.skinMaterial.color.setHex(validColor(appearance.skin, 0xe0a578));
    this.playerRig.hairMaterial.color.setHex(validColor(appearance.hair, 0x181512));
  }

  public customizePlayer(appearance: PlayerAppearance) {
    if (!this.started || this.gameOver || this.cinematicActive) return;
    this.applyPlayerAppearance(appearance);
    try {
      localStorage.setItem('nueva-lima-player-appearance-v1', JSON.stringify(appearance));
    } catch {
      this.showBanner('No se pudo guardar la apariencia en este dispositivo.', 2.4);
    }
    this.pushNotification('Apariencia del personaje actualizada', 'success');
    this.pushHUD(true);
  }

  // ======================= VESTIDOR / CUERPO / REPUTACIÓN =======================
  private buildCharacterHUD() {
    const rep = this.currentReputation();
    const base = {
      muscle: Math.round(this.body.state.muscle), fat: Math.round(this.body.state.fat), fitness: Math.round(this.body.state.stamina),
      respect: rep.respect, sexAppeal: rep.sexAppeal,
    };
    if (!this.wardrobeOpen) return { ...base, store: this.wardrobeStore, locked: false, equipped: {}, tattoos: [], owned: [], previewing: false, hairColor: 0, hairColors: [] as number[] };
    return {
      ...base,
      store: this.wardrobeStore,
      locked: this.wardrobeLocked,
      equipped: { ...this.wardrobe.equipped } as Record<string, string>,
      tattoos: [...this.wardrobe.tattoos],
      owned: [...this.wardrobe.owned],
      previewing: this.wardrobe.isPreviewing,
      hairColor: this.wardrobe.hairColor,
      hairColors: HAIR_COLORS,
    };
  }

  private currentReputation() {
    return computeReputation(
      this.wardrobe.equippedIds(), this.wardrobe.tattoos, this.body.state, this.activeVehicle?.type ?? null
    );
  }

  private mallShopNear() {
    if (this.activeVehicle || this.metroRide || this.isSwimming || this.flyingAircraft || this.wardrobeOpen) return null;
    for (const pt of MALL_SHOP_POINTS) {
      if (Math.hypot(pt.x - this.px, pt.z - this.pz) < 2.6 && Math.abs(this.py - 0) < 2.5) return pt;
    }
    return null;
  }

  public setWardrobeOpen(open: boolean, store?: StoreId | 'gimnasio') {
    if (!this.started || this.gameOver || this.cinematicActive) open = false;
    if (open && (this.activeVehicle || this.isSwimming || this.flyingAircraft || this.metroRide)) open = false;
    this.wardrobeLocked = open && !!store;
    if (store) this.wardrobeStore = store;
    if (this.wardrobeOpen === open) return;
    this.wardrobeOpen = open;
    if (open) {
      this.supplyMenuOpen = false; this.marketMenuOpen = false; this.weaponWheelOpen = false; this.pauseMenuOpen = false;
      this.isMouseFiring = false; this.isAiming = false; this.isAimToggle = false;
      this.playerRig.group.visible = true;
      this.wardrobeOrbit = this.pAngle + Math.PI * 0.85;
      if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock?.();
    } else {
      this.wardrobe.endPreview(false);
      this.wardrobe.updateBodyMorph(this.body.morph());
      this.wardrobeLocked = false;
    }
    this.pushHUD(true);
  }

  public wardrobePreview(itemId: string) {
    if (!this.wardrobeOpen || !ITEMS_BY_ID[itemId]) return;
    if (this.wardrobe.owned.has(itemId)) {
      this.wardrobe.endPreview(false);
      this.wardrobe.equipItem(ITEMS_BY_ID[itemId].slot, itemId);
      this.saveCharacterAppearance();
    } else {
      this.wardrobe.preview(itemId);
    }
    this.pushHUD(true);
  }

  public wardrobeClearPreview() {
    this.wardrobe.endPreview(false);
    this.pushHUD(true);
  }

  public wardrobeBuy(itemId: string) {
    const it = ITEMS_BY_ID[itemId];
    if (!this.wardrobeOpen || !it) return;
    if (this.wardrobe.owned.has(itemId)) {
      this.wardrobe.endPreview(false);
      this.wardrobe.equipItem(it.slot, itemId);
      this.saveCharacterAppearance();
      this.pushHUD(true);
      return;
    }
    if (!this.spendFunds(it.price, 'auto')) {
      this.showBanner('Fondos insuficientes · S/ ' + it.price, 2);
      this.pushHUD(true);
      return;
    }
    this.wardrobe.endPreview(false);
    this.wardrobe.addOwned(itemId);
    this.wardrobe.equipItem(it.slot, itemId);
    soundEngine.playCashRegister();
    this.pushNotification(it.name + ' · -S/ ' + it.price, 'success');
    this.saveCharacterAppearance();
    this.pushHUD(true);
  }

  public wardrobeDye(index: number) {
    const hex = HAIR_COLORS[index];
    if (!this.wardrobeOpen || hex === undefined || hex === this.wardrobe.hairColor) return;
    if (!this.spendFunds(20, 'auto')) { this.showBanner('Fondos insuficientes · S/ 20', 2); this.pushHUD(true); return; }
    this.wardrobe.setHairColor(hex);
    this.saveCharacterAppearance();
    this.pushHUD(true);
  }

  public wardrobeTrain(kind: 'weights' | 'cardio' | 'mobility' | 'circuit') {
    if (!this.wardrobeOpen) return;
    const cost = kind === 'circuit' ? 55 : 40;
    if (!this.spendFunds(cost, 'auto')) { this.showBanner('Fondos insuficientes · S/ ' + cost, 2); this.pushHUD(true); return; }
    this.body.trainSession(kind);
    this.wardrobe.updateBodyMorph(this.body.morph());
    soundEngine.playCashRegister();
    const messages = {
      weights: 'Pesas: sesión completada',
      cardio: 'Cardio: resistencia mejorada',
      mobility: 'Movilidad: recuperación y aguante mejorados',
      circuit: 'Circuito general: resistencia mejorada',
    };
    this.pushNotification(messages[kind], 'success');
    this.saveCharacterAppearance();
    this.pushHUD(true);
  }

  private saveCharacterAppearance() {
    try {
      localStorage.setItem('nueva-lima-character-v1', JSON.stringify({ wardrobe: this.wardrobe.serialize(), body: this.body.serialize() }));
    } catch { /* sin almacenamiento */ }
  }

  /** Cámara orbital 3D sobre el personaje mientras el vestidor está abierto. */
  private updateWardrobeScene(dt: number, elapsed: number) {
    this.wardrobeOrbit += dt * 0.55;
    this.playerRig.group.position.set(this.px, this.py, this.pz);
    this.playerRig.group.rotation.y = this.pAngle;
    this.playerRig.bodyPivot.rotation.set(0, 0, 0);
    this.playerRig.leftArmPivot.rotation.set(0.04, 0, 0.05);
    this.playerRig.rightArmPivot.rotation.set(0.04, 0, -0.05);
    this.playerRig.leftLegPivot.rotation.set(0, 0, 0);
    this.playerRig.rightLegPivot.rotation.set(0, 0, 0);
    this.resetJoints(0.12);
    const r = 3.3;
    const camX = this.px + Math.sin(this.wardrobeOrbit) * r;
    const camZ = this.pz + Math.cos(this.wardrobeOrbit) * r;
    // el personaje queda a la izquierda de la pantalla, el menú a la derecha
    const rightX = Math.cos(this.wardrobeOrbit), rightZ = -Math.sin(this.wardrobeOrbit);
    this.camera.position.set(camX, this.py + 1.35, camZ);
    this.camera.lookAt(this.px + rightX * 0.95, this.py + 1.0, this.pz + rightZ * 0.95);
    void elapsed;
  }

  /** Reacciones verbales de peatones según respeto y atractivo. */
  private updateReactions(dt: number) {
    this.reactionCooldown -= dt;
    if (this.reactionCooldown > 0 || this.activeVehicle) return;
    const near = this.enemies.find((e) => (e.kind === 'citizen' || e.kind === 'merchant') && e.behaviorState === 'peaceful' && Math.hypot(e.x - this.px, e.z - this.pz) < 6);
    if (!near) return;
    this.reactionCooldown = 10 + Math.random() * 8;
    const rep = this.currentReputation();
    const pick = (a: string[]) => a[Math.floor(Math.random() * a.length)];
    let line: string | null = null;
    if (rep.sexAppeal >= 70 && Math.random() < 0.7) line = pick(['«¡Uy, qué guapo!»', '«¡Qué estilazo, causa!»', '«Oye, ¡qué bien te ves!»']);
    else if (rep.respect >= 65) line = pick(['«Buenas, jefe.»', '«Con respeto, patrón.»', '«Ese sí es de los que mandan...»']);
    else if (rep.respect <= 18 && Math.random() < 0.6) line = pick(['«Qué roche...»', '«Ese sí está de capa caída.»', '«Mejor no lo miro.»']);
    else if (rep.sexAppeal <= 14 && Math.random() < 0.4) line = pick(['«Uy... ni modo.»', '«Cámbiate esa ropa, hermano.»']);
    if (line) {
      this.showBanner(line, 2.2);
      soundEngine.bark(line.replace(/[«»]/g, ''), Math.hypot(near.x - this.px, near.z - this.pz), near.id, near.id % 3 !== 0);
    }
  }

  /** Cambia de Diego a la armadura Mark VII sin sustituir el rig de movimiento. */
  public selectPlayerCharacter(character: 'diego' | 'ironman' | 'vigia') {
    if (this.activeVehicle || this.flyingAircraft || this.playerRagdoll) {
      this.showBanner('Baja del vehículo y espera a estar de pie para cambiar de personaje.', 2.4);
      return;
    }
    if (character === this.playerCharacter) { this.pushHUD(true); return; }
    const suitAccent = HERO_SUITS[this.heroSuitIndex]?.accent ?? 0x38bdf8;
    this.startTransform(character === 'ironman' ? 0xffb13b : character === 'vigia' ? suitAccent : 0xfff1c2, () => this.applyCharacterSwitch(character));
  }

  private applyCharacterSwitch(character: 'diego' | 'ironman' | 'vigia') {
    this.playerCharacter = character;
    this.ironManSuitProgress = character === 'ironman' ? 1 : 0;
    this.ironManSuitTarget = this.ironManSuitProgress;
    this.ironManFlying = false;
    this.ironManRepulsorActive = false;
    this.applyPlayerCharacterVisibility();
    try { localStorage.setItem('nueva-lima-playable-character-v1', character); } catch { /* almacenamiento opcional */ }
    this.releaseSwing();
    this.wardrobe.refreshVisuals();
    this.showBanner(character === 'ironman' ? 'Armadura Mark VII equipada · mantén T para cargar el rayo de energía' : character === 'vigia' ? 'Vigía Nocturno · en el aire mantén Espacio para columpiarte · mantén T para cargar el rayo' : 'Diego equipado', character === 'vigia' ? 4.5 : 2.0);
    this.pushHUD(true);
  }

  private loadIronManAsset() {
    // El GLB original se coloca en public/models/iron-man-rigged.glb.
    // Si todavía no existe, se mantiene la armadura provisional sin interrumpir el juego.
    const assetUrl = new URL('models/iron-man-rigged.glb', document.baseURI).toString();
    const loader = new GLTFLoader();
    const applyLoadedModel = (gltf: { scene: THREE.Group; animations: THREE.AnimationClip[] }) => {
      if (this.disposed || !this.playerRig) return;
      const source = gltf.scene;
      source.updateMatrixWorld(true);
      this.ironManFlightPoseBones = [];
      const flightPose: Array<[string, number, number, number]> = [
        ['CC_Base_Spine02', 0.45, 0, 0],
        ['CC_Base_Head', -0.35, 0, 0],
        ['CC_Base_R_Upperarm', -1.45, 0, -0.1],
        ['CC_Base_R_Forearm', -0.1, 0, 0],
        ['CC_Base_R_Hand', 0, 0, 0],
        ['CC_Base_L_Upperarm', -1.45, 0, 0.1],
        ['CC_Base_L_Forearm', -0.1, 0, 0],
        ['CC_Base_L_Hand', 0, 0, 0],
        ['CC_Base_L_Thigh', 0.12, 0, 0.05],
        ['CC_Base_L_Calf', 0.15, 0, 0],
        ['CC_Base_L_Foot', 0.25, 0, 0],
        ['CC_Base_L_ToeBase', 0.2, 0, 0],
        ['CC_Base_R_Thigh', 0.12, 0, -0.05],
        ['CC_Base_R_Calf', 0.15, 0, 0],
        ['CC_Base_R_Foot', 0.25, 0, 0],
        ['CC_Base_R_ToeBase', 0.2, 0, 0],
      ];
      for (const [boneName, x, y, z] of flightPose) {
        const bone = source.getObjectByName(boneName) as THREE.Bone | undefined;
        if (!bone?.isBone) continue;
        const rest = bone.quaternion.clone();
        const offset = new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
        this.ironManFlightPoseBones.push({ bone, rest, target: rest.clone().multiply(offset) });
      }

      // No sustituir la armadura provisional por un GLB estático o sin el rig AccuRig.
      // Así evitamos que un export incompleto deje al jugador con una malla inmóvil.
      const skinnedMeshes: THREE.SkinnedMesh[] = [];
      const deformBoneNames = new Set<string>();
      source.traverse((object) => {
        const candidate = object as THREE.SkinnedMesh;
        if (!candidate.isSkinnedMesh || !candidate.skeleton) return;
        skinnedMeshes.push(candidate);
        for (const bone of candidate.skeleton.bones) deformBoneNames.add(bone.name);
      });
      const hasAccuRigBones = [...deformBoneNames].some((name) => name.startsWith('CC_Base_'));
      const animationNames = gltf.animations.map((clip) => clip.name.toLowerCase());
      const hasWalkingClip = animationNames.some((name) => /walking|walk/.test(name));
      const hasRunningClip = animationNames.some((name) => /forwards running|running|run/.test(name));
      if (!skinnedMeshes.length || !hasAccuRigBones || !hasWalkingClip || !hasRunningClip) {
        console.warn(
          '[Iron Man] GLB rechazado: requiere malla skinned, huesos CC_Base_* y clips de caminar/correr. Se conserva la armadura provisional.',
          { skinnedMeshes: skinnedMeshes.length, bones: deformBoneNames.size, animations: gltf.animations.map((clip) => clip.name) }
        );
        return;
      }

      for (const mesh of skinnedMeshes) mesh.frustumCulled = false;
      const bounds = new THREE.Box3().setFromObject(source);
      const size = bounds.getSize(new THREE.Vector3());
      if (!Number.isFinite(size.y) || size.y < 0.2) {
        console.warn('[Iron Man] GLB sin altura de personaje válida; se conserva el modelo provisional.');
        return;
      }

      // Normaliza la escala a la altura de los NPC del juego y centra los pies en y=0.
      const center = bounds.getCenter(new THREE.Vector3());
      const scale = 1.8 / size.y;
      const wrapper = new THREE.Group();
      wrapper.name = 'iron-man-mark-vii-original';
      wrapper.scale.setScalar(scale);
      wrapper.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
      wrapper.add(source);
      this.ironManBaseScale = wrapper.scale.x;
      this.ironManDeployParts = [];
      this.ironManRightHand = null;
      let deployPartIndex = 0;
      source.traverse((object) => {
        const objectName = object.name.toLowerCase().replace(/[^a-z0-9]+/g, ' ');
        if (objectName === 'cc base r hand' || objectName.endsWith(' cc base r hand')) {
          this.ironManRightHand = object;
        }
        const candidate = object as THREE.Mesh;
        if (!candidate.isMesh) return;
        let stageIndex = -1;
        if (/reactor|arc core|chest core|core/.test(objectName)) stageIndex = 0;
        else if (/chest|torso|spine|back|abdomen/.test(objectName)) stageIndex = 1;
        else if (/arm|shoulder|elbow|wrist|hand|leg|thigh|calf|knee|foot|boot/.test(objectName)) stageIndex = 2;
        else if (/helmet|head|faceplate|visor/.test(objectName)) stageIndex = 3;
        if (stageIndex >= 0) {
          const baseScale = candidate.scale.clone();
          const basePosition = candidate.position.clone();
          const offset = new THREE.Vector3(
            (deployPartIndex++ % 2 === 0 ? 1 : -1) * 0.18,
            stageIndex === 3 ? 0.24 : 0.06,
            0.12
          );
          this.ironManDeployParts.push({ mesh: candidate, stageIndex, baseScale, basePosition, offset });
        }
      });
      source.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (!(mesh as THREE.SkinnedMesh).isSkinnedMesh) mesh.frustumCulled = true;
      });

      this.playerRig.group.add(wrapper);
      this.ironManAssetRoot = wrapper;
      wrapper.scale.setScalar(this.ironManBaseScale * Math.max(0.001, this.ironManSuitProgress));
      this.ironManMixer = new THREE.AnimationMixer(source);
      this.ironManActions.clear();
      for (const clip of gltf.animations) {
        const key = clip.name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
        this.ironManActions.set(key, this.ironManMixer.clipAction(clip));
      }
      this.ironManCurrentAction = null;
      this.applyPlayerCharacterVisibility();
      console.info('[Iron Man] Modelo original cargado:', gltf.animations.map((clip) => clip.name));
    };

    const startLoad = () => loader.load(
      assetUrl,
      applyLoadedModel,
      undefined,
      (error) => console.warn('[Iron Man] No se pudo cargar public/models/iron-man-rigged.glb:', error)
    );

    // Evita un 404 en web cuando aún no se ha agregado el archivo.
    // En Electron con file:// se solicita directamente porque HEAD no funciona de forma uniforme.
    if (window.location.protocol === 'file:') {
      startLoad();
    } else {
      fetch(assetUrl, { method: 'HEAD' })
        .then((response) => { if (response.ok) startLoad(); })
        .catch(() => { /* recurso todavía no instalado: conservar la armadura provisional */ });
    }
  }

  private toggleIronManSuit() {
    if (this.playerCharacter !== 'ironman') {
      this.showBanner('Selecciona Iron Man desde el vestidor para usar su armadura.', 2.2);
      return;
    }
    this.ironManSuitTarget = this.ironManSuitTarget > 0.5 ? 0 : 1;
    if (this.ironManSuitTarget === 0) {
      this.ironManFlying = false;
      this.ironManRepulsorActive = false;
      if (this.ironManRepulsorBeam) this.ironManRepulsorBeam.visible = false;
      this.showBanner('Retirando armadura Mark VII…', 2.2);
    } else {
      this.showBanner('Desplegando armadura Mark VII…', 2.2);
    }
    this.applyPlayerCharacterVisibility();
  }

  private toggleIronManFlight() {
    if (this.playerCharacter !== 'ironman' || this.ironManSuitProgress < 0.75 || this.ironManSuitTarget < 0.75) {
      this.showBanner('El vuelo requiere la armadura Mark VII desplegada al 75%.', 2.4);
      return;
    }
    if (this.ironManFlying) {
      this.ironManFlying = false;
      this.pvy = 0;
      if (this.ironManAssetRoot) this.ironManAssetRoot.rotation.x = 0;
      this.showBanner('Repulsores apagados · descenso normal', 2.0);
      return;
    }
    const surfaceY = groundHeightAt(this.px, this.pz);
    if (this.activeVehicle || this.flyingAircraft || this.isSwimming || this.playerRagdoll || this.insideInteriorId || this.swing || this.py < surfaceY - 1.25) {
      this.showBanner('Despega desde una zona exterior y estando a pie.', 2.4);
      return;
    }
    this.releaseSwing();
    this.inCover = false;
    this.ironManFlying = true;
    this.grounded = false;
    this.ironManFlightAltitude = Math.max(this.py + 4.2, surfaceY + 3.5);
    this.pvy = Math.max(this.pvy, 2.5);
    this.showBanner('Vuelo Mark VII · WASD dirección · Espacio subir · Ctrl bajar · Shift turbo · B aterrizar', 4.2);
  }

  private updateIronManSuitDeployment(dt: number) {
    const delta = this.ironManSuitTarget - this.ironManSuitProgress;
    if (Math.abs(delta) > 0.0001) {
      const step = this.ironManDeploySpeed * dt;
      this.ironManSuitProgress += Math.sign(delta) * Math.min(Math.abs(delta), step);
    }
    this.ironManSuitProgress = THREE.MathUtils.clamp(this.ironManSuitProgress, 0, 1);

    const stageWindows: Array<[number, number]> = [
      [0, 0.25],
      [0.18, 0.52],
      [0.38, 0.82],
      [0.72, 1],
    ];
    if (this.ironManDeployParts.length > 0) {
      for (const part of this.ironManDeployParts) {
        const [start, end] = stageWindows[part.stageIndex] ?? stageWindows[2];
        const raw = THREE.MathUtils.clamp((this.ironManSuitProgress - start) / (end - start), 0, 1);
        const eased = raw * raw * (3 - 2 * raw);
        part.mesh.visible = eased > 0.01;
        part.mesh.scale.copy(part.baseScale).multiplyScalar(eased).addScalar(0.001 * (1 - eased));
        part.mesh.position.copy(part.basePosition).addScaledVector(part.offset, 1 - eased);
      }
    } else if (this.ironManAssetRoot) {
      // Si el GLB trae una sola malla, se revela como una pieza completa:
      // no fingimos separar casco, torso y extremidades que no existan en el archivo.
      this.ironManAssetRoot.scale.setScalar(this.ironManBaseScale * Math.max(0.001, this.ironManSuitProgress));
    }

    if (this.ironManAssetRoot) {
      this.ironManAssetRoot.visible = this.playerCharacter === 'ironman' && this.ironManSuitProgress > 0.01;
    }
    if (this.ironManSuitProgress < 0.75) {
      this.ironManFlying = false;
      this.ironManRepulsorActive = false;
      if (this.ironManRepulsorBeam) this.ironManRepulsorBeam.visible = false;
    }
    if (this.ironManSuitProgress <= 0.001 && this.ironManSuitTarget <= 0.001) {
      this.applyPlayerCharacterVisibility();
    }
  }

  private updateIronManFlightMovement(dt: number, wishX: number, wishZ: number) {
    const boosting = !!(this.keys['ShiftLeft'] || this.keys['ShiftRight']);
    const speed = boosting ? 22 : 13.5;
    this.pvx = THREE.MathUtils.damp(this.pvx, wishX * speed, 4.2, dt);
    this.pvz = THREE.MathUtils.damp(this.pvz, wishZ * speed, 4.2, dt);

    const verticalInput = (this.keys['Space'] ? 1 : 0) - (this.keys['ControlLeft'] || this.keys['ControlRight'] ? 1 : 0);
    const floorY = groundHeightAt(this.px, this.pz);
    const climbSpeed = boosting ? 22 : 12;
    this.ironManFlightAltitude += verticalInput * climbSpeed * dt;
    this.ironManFlightAltitude = THREE.MathUtils.clamp(this.ironManFlightAltitude, floorY + 2.2, floorY + 145);
    const desiredVerticalSpeed = THREE.MathUtils.clamp((this.ironManFlightAltitude - this.py) * 2.6, -10, 10);
    this.pvy = THREE.MathUtils.damp(this.pvy, desiredVerticalSpeed, 4.8, dt);

    const intendedX = this.px + this.pvx * dt;
    const intendedZ = this.pz + this.pvz * dt;
    const resolved = this.resolveBuildingCollision(intendedX, this.py, intendedZ, 0.42);
    if (Math.abs(resolved[0] - intendedX) > 0.02) this.pvx = 0;
    if (Math.abs(resolved[1] - intendedZ) > 0.02) this.pvz = 0;
    this.px = resolved[0];
    this.pz = resolved[1];
    this.py += this.pvy * dt;
    const currentFloor = groundHeightAt(this.px, this.pz);
    if (this.py < currentFloor + 1.8) {
      this.py = currentFloor + 1.8;
      this.pvy = Math.max(0, this.pvy);
      this.ironManFlightAltitude = Math.max(this.ironManFlightAltitude, currentFloor + 2.2);
    }

    const horizontalSpeed = Math.hypot(this.pvx, this.pvz);
    if (horizontalSpeed > 0.7) {
      const targetAngle = Math.atan2(this.pvx, this.pvz);
      let diff = targetAngle - this.pAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.pAngle += diff * Math.min(1, dt * 7.5);
    }
    this.grounded = false;
    this.playerRig.group.position.set(this.px, this.py, this.pz);
    this.playerRig.group.rotation.y = this.pAngle;

    const forwardLean = Math.min(0.42, horizontalSpeed * 0.018);
    const verticalLean = verticalInput > 0 ? -0.12 : verticalInput < 0 ? 0.1 : 0;
    if (this.ironManAssetRoot) {
      this.ironManAssetRoot.rotation.x = THREE.MathUtils.damp(this.ironManAssetRoot.rotation.x, -forwardLean + verticalLean, 5.5, dt);
      this.ironManAssetRoot.rotation.z = THREE.MathUtils.damp(this.ironManAssetRoot.rotation.z, -wishX * 0.12, 5.5, dt);
    }
    this.playerRig.bodyPivot.rotation.x = THREE.MathUtils.damp(this.playerRig.bodyPivot.rotation.x, -0.28 - forwardLean, 7, dt);
    this.playerRig.leftArmPivot.rotation.x = THREE.MathUtils.damp(this.playerRig.leftArmPivot.rotation.x, -1.18, 7, dt);
    this.playerRig.rightArmPivot.rotation.x = THREE.MathUtils.damp(this.playerRig.rightArmPivot.rotation.x, -1.18, 7, dt);
    this.playerRig.leftElbow.rotation.x = THREE.MathUtils.damp(this.playerRig.leftElbow.rotation.x, -0.12, 7, dt);
    this.playerRig.rightElbow.rotation.x = THREE.MathUtils.damp(this.playerRig.rightElbow.rotation.x, -0.12, 7, dt);
    this.playerRig.leftLegPivot.rotation.x = THREE.MathUtils.damp(this.playerRig.leftLegPivot.rotation.x, 0.18, 7, dt);
    this.playerRig.rightLegPivot.rotation.x = THREE.MathUtils.damp(this.playerRig.rightLegPivot.rotation.x, 0.18, 7, dt);
  }

  private updateIronManRepulsor() {
    const canFire = this.ironManRepulsorActive && this.playerCharacter === 'ironman' &&
      this.ironManSuitProgress >= 0.75 && this.ironManSuitTarget >= 0.75;
    if (!canFire) {
      if (this.ironManRepulsorBeam) this.ironManRepulsorBeam.visible = false;
      return;
    }
    if (!this.ironManRepulsorBeam) {
      const geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const material = new THREE.LineBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.ironManRepulsorBeam = new THREE.Line(geometry, material);
      this.ironManRepulsorBeam.frustumCulled = false;
      this.ironManRepulsorBeam.renderOrder = 8;
      this.scene.add(this.ironManRepulsorBeam);
    }

    const hand = this.ironManRightHand ?? this.playerRig.rightWrist ?? this.playerRig.rightArmPivot;
    hand.updateWorldMatrix(true, false);
    hand.getWorldPosition(this.ironManRepulsorOrigin);
    this.camera.getWorldDirection(this.ironManRepulsorDirection).normalize();
    this.ironManRepulsorEnd.copy(this.ironManRepulsorOrigin).addScaledVector(this.ironManRepulsorDirection, 38);
    const positions = this.ironManRepulsorBeam.geometry.getAttribute('position') as THREE.BufferAttribute;
    positions.setXYZ(0, this.ironManRepulsorOrigin.x, this.ironManRepulsorOrigin.y, this.ironManRepulsorOrigin.z);
    positions.setXYZ(1, this.ironManRepulsorEnd.x, this.ironManRepulsorEnd.y, this.ironManRepulsorEnd.z);
    positions.needsUpdate = true;
    this.ironManRepulsorBeam.visible = true;
  }

  private setIronManAnimation(name: string | null) {
    if (!this.ironManMixer) return;
    if (!name) {
      if (this.ironManCurrentAction) {
        this.ironManCurrentAction.fadeOut(0.16);
        this.ironManCurrentAction = null;
      }
      return;
    }
    const action = this.ironManActions.get(name);
    if (!action || action === this.ironManCurrentAction) return;
    action.reset();
    action.setLoop(THREE.LoopRepeat, Infinity);
    action.fadeIn(0.18).play();
    this.ironManCurrentAction?.fadeOut(0.18);
    this.ironManCurrentAction = action;
  }

  private updateIronManAnimation(dt: number) {
    if (this.playerCharacter !== 'ironman' || !this.ironManMixer || !this.ironManAssetRoot?.visible) return;
    const clips = [...this.ironManActions.keys()];
    const findClip = (patterns: RegExp[]) => clips.find((name) => patterns.some((pattern) => pattern.test(name))) ?? null;
    let target: string | null = null;

    // Los nombres detectados en el .blend incluyen "Walking" y "Forwards Running".
    if (this.ironManFlying) {
      target = findClip([/fly|flight|hover|jet/]) ??
        (Math.hypot(this.pvx, this.pvz) > 0.6
          ? findClip([/forwards running/]) ?? findClip([/^running$/]) ?? findClip([/^run$/]) ?? findClip([/running|run/])
          : findClip([/idle|standing|stand|t pose/]));
    } else if (this.playerRagdoll) {
      target = findClip([/fall|knock|hit|stumble/]);
    } else if (this.meleeSwingTimer > 0) {
      target = findClip([/punch|attack|combat|fight/]);
    } else if (this.dashTimer > 0 || ((this.keys['ShiftLeft'] || this.keys['ShiftRight']) && Math.hypot(this.pvx, this.pvz) > 4.2)) {
      target = findClip([/forwards running/]) ?? findClip([/^running$/]) ?? findClip([/^run$/]) ?? findClip([/running|run/]);
    } else if (this.isSwimming) {
      target = findClip([/swim|floating/]);
    } else if (!this.grounded) {
      target = findClip([/jump|fall|air/]);
    } else if (Math.hypot(this.pvx, this.pvz) > 0.55) {
      target = findClip([/walking|walk/]);
    } else {
      target = findClip([/idle|standing|stand|t pose/]);
    }
    this.setIronManAnimation(target);
    this.ironManMixer.update(Math.min(dt, 0.05));
    if (this.ironManFlying && this.ironManFlightPoseBones.length > 0) {
      const poseBlend = Math.min(1, dt * 8);
      for (const part of this.ironManFlightPoseBones) part.bone.quaternion.slerp(part.target, poseBlend);
      this.ironManFlightPoseApplied = true;
    } else if (this.ironManFlightPoseApplied) {
      // Devolver los huesos sin pista animada a su pose de reposo al apagar el vuelo.
      for (const part of this.ironManFlightPoseBones) part.bone.quaternion.copy(part.rest);
      this.ironManFlightPoseApplied = false;
    }
    if (!this.ironManFlying) {
      this.ironManAssetRoot.rotation.x = THREE.MathUtils.damp(this.ironManAssetRoot.rotation.x, 0, 7, dt);
      this.ironManAssetRoot.rotation.z = THREE.MathUtils.damp(this.ironManAssetRoot.rotation.z, 0, 7, dt);
    }
  }

  private applyPlayerCharacterVisibility() {
    if (!this.playerRig) return;
    const armored = this.playerCharacter === 'ironman' && (this.ironManSuitTarget > 0.01 || this.ironManSuitProgress > 0.01);
    const useOriginalModel = armored && !!this.ironManAssetRoot;
    for (const part of this.playerRig.baseCharacterParts) part.visible = !armored;
    const riggedBody = this.playerRig.group.getObjectByName('rigged-body');
    if (riggedBody) riggedBody.visible = !armored;
    for (const part of this.playerRig.ironManArmorParts) part.visible = armored && !useOriginalModel;
    if (this.ironManAssetRoot) this.ironManAssetRoot.visible = useOriginalModel && this.ironManSuitProgress > 0.01;
    // El disco de sombra y el soporte de armas se conservan en ambos personajes.
  }

  /** Aspecto fijo del Vigía: traje negro con detalles azules y visor. Se reaplica tras cada apply() del guardarropa. */
  private applyHeroLook() {
    const rig = this.playerRig;
    if (!rig) return;
    const hero = this.playerCharacter === 'vigia';
    if (!this.heroVisor) {
      const g = new THREE.Group();
      const m = new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x0ea5e9, emissiveIntensity: 0.9, roughness: 0.35 });
      for (const side of [-1, 1]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.026, 0.03), m);
        bar.position.set(side * 0.064, 0.158, 0.149);
        bar.rotation.set(0, side * -0.45, side * 0.24);
        g.add(bar);
      }
      // Emblema propio: rombo azul en el pecho (se mueve con el torso).
      const em = new THREE.Mesh(new THREE.CircleGeometry(0.075, 4), new THREE.MeshStandardMaterial({ color: 0x1d4ed8, emissive: 0x1e40af, emissiveIntensity: 0.7, roughness: 0.4 }));
      em.rotation.z = Math.PI / 4 * 0 + Math.PI / 2 * 0;
      em.scale.set(0.8, 1.15, 1);
      em.position.set(0, 1.33, this.playerRig.bodyReady ? 0.142 : 0.19);
      em.name = 'hero-emblem';
      rig.bodyPivot.add(em);
      this.heroEmblem = em;
      rig.headGroup.add(g);
      this.heroVisor = g;
    }
    if (!this.heroDetails) this.heroDetails = createHeroDetails(rig);
    const suit = HERO_SUITS[this.heroSuitIndex] ?? HERO_SUITS[0];
    for (const o of this.heroDetails.objects) o.visible = hero;
    this.heroDetails.accent.color.setHex(suit.accent);
    this.heroDetails.accent.emissive.setHex(suit.accent);
    this.heroDetails.plate.color.setHex(suit.plate);
    this.heroVisor.visible = hero;
    this.heroVisor.traverse((o) => { const mm = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (mm && (o as THREE.Mesh).isMesh) { mm.color.setHex(suit.accent); mm.emissive.setHex(suit.accent); } });
    if (this.heroEmblem) {
      this.heroEmblem.visible = hero;
      const em = this.heroEmblem.material as THREE.MeshStandardMaterial;
      em.color.setHex(suit.accent); em.emissive.setHex(suit.accent);
    }
    rig.hairMaterial.visible = !hero;
    if (!hero) return;
    const flat = (m: THREE.Material, color: number) => {
      const sm = m as THREE.MeshStandardMaterial;
      sm.color.setHex(color);
      if (sm.map) { sm.map = null; sm.needsUpdate = true; }
      sm.roughness = 0.5;
    };
    flat(rig.skinMaterial, suit.skin);
    flat(rig.outfitMaterials.jacket, suit.jacket);
    flat(rig.outfitMaterials.pants, suit.pants);
    flat(rig.outfitMaterials.shoes, suit.shoes);
    const info = this.wardrobe.fitInfo();
    const fixed = (it: typeof info.torso, extra: Record<string, unknown>) => ({ ...it, ...extra }) as typeof info.torso;
    rig.refreshOutfit?.({
      ...info,
      torso: fixed(info.torso, { loose: false, lapel: false, bare: false, hood: false, sleeves: 'long' }),
      legs: fixed(info.legs, { shorts: false, id: 'legs_heroe' }),
      shoes: fixed(info.shoes, { shoeStyle: 'boot' }),
      hair: fixed(info.hair, { hairStyle: 'bald' }),
    });
    // sin capucha ni gorra para que se vea la máscara
    rig.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && mesh.geometry.type === 'TorusGeometry' && mesh.material === rig.outfitMaterials.jacket) mesh.visible = false;
    });
  }

  private beamColors() {
    if (this.playerCharacter === 'ironman') return { main: 0xffb13b, core: 0xfff4d6 };
    const accent = HERO_SUITS[this.heroSuitIndex]?.accent ?? 0x38bdf8;
    return { main: accent, core: 0xeaf8ff };
  }

  private beginBeamCharge() {
    if (this.playerCharacter === 'diego') return;
    if (this.beam || this.transform || this.activeVehicle || this.isSwimming || this.wardrobeOpen || this.playerRagdoll || this.flyingAircraft) return;
    if (this.beamCooldown > 0) return;
    if (this.stamina < 25) { this.showBanner('Sin energía suficiente para el rayo', 1.2); return; }
    if (this.swing) this.releaseSwing();   // se suelta el cable y el rayo se carga en el aire
    this.beam = { phase: 'charge', t: 0, charge: 0, dirX: 0, dirY: 0, dirZ: 1, hitTimer: 0, boomTimer: 0, len: 0, endX: 0, endY: 0, endZ: 0 };
    this.combatReady = 4;
    if (!this.beamFx) {
      const group = new THREE.Group();
      const mat = (color: number, op: number, side: THREE.Side = THREE.FrontSide) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side });
      const cylZ = () => { const g = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true); g.rotateX(Math.PI / 2); g.translate(0, 0, 0.5); return g; };
      const orb = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), mat(0xffffff, 0.95));
      const orbGlow = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), mat(0xffffff, 0.4));
      const core = new THREE.Mesh(cylZ(), mat(0xffffff, 0.95, THREE.DoubleSide));
      const glow = new THREE.Mesh(cylZ(), mat(0xffffff, 0.4, THREE.DoubleSide));
      const impact = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), mat(0xffffff, 0.6));
      const rings = Array.from({ length: 6 }, () => new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 6, 24), mat(0xffffff, 0.7)));
      for (const m of [orb, orbGlow, core, glow, impact, ...rings]) { m.frustumCulled = false; m.renderOrder = 9; m.visible = false; group.add(m); }
      this.scene.add(group);
      this.beamFx = { group, orb, orbGlow, core, glow, rings, impact };
    }
    const c = this.beamColors();
    const fx = this.beamFx;
    (fx.orb.material as THREE.MeshBasicMaterial).color.setHex(c.core);
    (fx.orbGlow.material as THREE.MeshBasicMaterial).color.setHex(c.main);
    (fx.core.material as THREE.MeshBasicMaterial).color.setHex(c.core);
    (fx.glow.material as THREE.MeshBasicMaterial).color.setHex(c.main);
    (fx.impact.material as THREE.MeshBasicMaterial).color.setHex(c.main);
    for (const r of fx.rings) (r.material as THREE.MeshBasicMaterial).color.setHex(c.main);
  }

  private releaseBeam() {
    const b = this.beam;
    if (!b || b.phase !== 'charge') return;
    if (b.charge < 0.35) { this.cancelBeam(); return; }
    // Dirección del disparo: hacia donde mira la cámara.
    const cp = Math.cos(this.camPitch), sp = Math.sin(this.camPitch);
    b.dirX = -Math.sin(this.camYaw) * cp; b.dirZ = -Math.cos(this.camYaw) * cp; b.dirY = -sp;
    b.phase = 'fire'; b.t = 0; b.hitTimer = 0; b.boomTimer = 0; b.len = 0;
    this.stamina = Math.max(0, this.stamina - 20);
    this.camShake = Math.max(this.camShake, 0.6);
    soundEngine.playCollision(0.6);
  }

  private cancelBeam() {
    this.beam = null;
    if (this.beamFx) this.beamFx.group.visible = false;
  }

  private stepEnergyBeam(dt: number) {
    this.beamCooldown = Math.max(0, this.beamCooldown - dt);
    const b = this.beam, fx = this.beamFx;
    const wasPose = this.beamPose;
    this.beamPose = THREE.MathUtils.damp(this.beamPose, b ? 1 : 0, b ? 14 : 9, dt);
    if (!b || !fx || this.playerCharacter === 'diego') {
      if (b) this.cancelBeam();
      if (wasPose > 0.01) this.applyBeamPose(null);
      return;
    }
    if (this.activeVehicle || this.isSwimming || this.playerRagdoll) { this.cancelBeam(); return; }
    // El personaje mira hacia donde apunta la cámara.
    const targetAng = this.camYaw + Math.PI;
    let diff = targetAng - this.pAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.pAngle += diff * Math.min(1, dt * 16);
    this.playerRig.group.rotation.y = this.pAngle;
    // En el aire el personaje queda suspendido mientras carga y dispara (sin caer ni seguir la inercia).
    if (!this.grounded) {
      this.pvy = THREE.MathUtils.damp(this.pvy, 0, 9, dt);
      this.pvx = THREE.MathUtils.damp(this.pvx, 0, 2.5, dt);
      this.pvz = THREE.MathUtils.damp(this.pvz, 0, 2.5, dt);
    }
    fx.group.visible = true;
    const fwdX = Math.sin(this.pAngle), fwdZ = Math.cos(this.pAngle);
    const ox = this.px + fwdX * 0.55, oy = this.py + 1.12, oz = this.pz + fwdZ * 0.55;
    const c = this.beamColors();
    const tNow = this.timer.getElapsed();
    if (b.phase === 'charge') {
      b.charge = Math.min(1.6, b.charge + dt);
      this.stamina = Math.max(0, this.stamina - 6 * dt);
      const k = Math.min(1, b.charge / 1.2);
      const r = 0.1 + k * 0.38 + Math.sin(tNow * 30) * 0.015;
      fx.orb.visible = fx.orbGlow.visible = true;
      fx.core.visible = fx.glow.visible = fx.impact.visible = false;
      for (const rg of fx.rings) rg.visible = false;
      fx.orb.position.set(ox, oy, oz); fx.orb.scale.setScalar(r);
      fx.orbGlow.position.set(ox, oy, oz); fx.orbGlow.scale.setScalar(r * (1.9 + Math.sin(tNow * 17) * 0.15));
      fx.group.position.set(0, 0, 0); fx.group.rotation.set(0, 0, 0); fx.group.scale.setScalar(1);
      // chispas que convergen en la esfera
      if (Math.random() < 0.6) this.spawnParticles(ox + (Math.random() - 0.5) * 1.6, oy + (Math.random() - 0.3) * 1.2, oz + (Math.random() - 0.5) * 1.6, c.main, 1);
      if (b.charge >= 1.6 || this.stamina <= 1) this.releaseBeam();
      this.camShake = Math.max(this.camShake, 0.05 + k * 0.1);
      this.applyBeamPose(b);
      return;
    }
    // ---- disparo sostenido
    const dur = 0.7 + b.charge * 0.7;
    b.t += dt;
    const fade = 1 - THREE.MathUtils.smoothstep(b.t, dur - 0.25, dur);
    const radius = (0.16 + b.charge * 0.2) * (0.8 + 0.2 * fade);
    // Largo: marcha por el rayo hasta chocar con suelo, edificio o límite.
    const maxLen = 70;
    let hitLen = maxLen;
    for (let d = 1.5; d <= maxLen; d += 1.5) {
      const x = ox + b.dirX * d, y = oy + b.dirY * d, z = oz + b.dirZ * d;
      if (y < groundHeightAt(x, z) + 0.05) { hitLen = d; break; }
      let blocked = false;
      for (const wc of this.solidCollidersAt(x, z)) {
        if (Math.abs(x - wc.x) < wc.w / 2 && Math.abs(z - wc.z) < wc.d / 2 && y > wc.y && y < wc.y + wc.h) { blocked = true; break; }
      }
      if (blocked) { hitLen = d; break; }
    }
    b.len = Math.min(hitLen, b.len + 260 * dt);
    b.endX = ox + b.dirX * b.len; b.endY = oy + b.dirY * b.len; b.endZ = oz + b.dirZ * b.len;
    fx.orb.visible = fx.orbGlow.visible = false;
    fx.group.position.set(ox, oy, oz);
    fx.group.lookAt(ox + b.dirX, oy + b.dirY, oz + b.dirZ);
    fx.group.scale.setScalar(1);
    fx.core.visible = fx.glow.visible = true;
    const pulse = 1 + Math.sin(tNow * 50) * 0.08;
    fx.core.scale.set(radius * 0.55 * pulse, radius * 0.55 * pulse, b.len);
    fx.glow.scale.set(radius * 1.35 * pulse, radius * 1.35 * pulse, b.len);
    (fx.core.material as THREE.MeshBasicMaterial).opacity = 0.95 * fade;
    (fx.glow.material as THREE.MeshBasicMaterial).opacity = 0.45 * fade;
    fx.rings.forEach((rg, i) => {
      rg.visible = true;
      const z = (((tNow * 45 + i * (b.len / fx.rings.length)) % Math.max(1, b.len)));
      rg.position.set(0, 0, z);
      rg.scale.setScalar(radius * 1.6);
      (rg.material as THREE.MeshBasicMaterial).opacity = 0.6 * fade;
    });
    const ended = b.len >= hitLen - 0.01;
    fx.impact.visible = ended;
    fx.impact.position.set(0, 0, 0);
    if (ended) {
      // El punto de impacto vive en coordenadas del mundo: se saca del grupo mediante posición relativa.
      fx.impact.position.copy(fx.group.worldToLocal(new THREE.Vector3(b.endX, b.endY, b.endZ)));
      fx.impact.scale.setScalar((radius * 3 + Math.sin(tNow * 40) * 0.15) * (0.6 + 0.4 * fade));
      (fx.impact.material as THREE.MeshBasicMaterial).opacity = 0.6 * fade;
    }
    // Daño en línea y en el punto de impacto
    b.hitTimer -= dt; b.boomTimer -= dt;
    if (b.hitTimer <= 0) {
      b.hitTimer = 0.1;
      const lineDmg = 10 + b.charge * 12;
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const en = this.enemies[i];
        if (!en) continue;
        const ex = en.x - ox, ez = en.z - oz, ey = (en.mesh?.position.y ?? this.py) + 1 - oy;
        const along = ex * b.dirX + ey * b.dirY + ez * b.dirZ;
        if (along < 0 || along > b.len + 1.5) continue;
        const px = ex - b.dirX * along, py = ey - b.dirY * along, pz = ez - b.dirZ * along;
        if (Math.hypot(px, py, pz) < 1.3 + radius * 2) this.damageEnemy(i, lineDmg, b.dirX * 5, b.dirZ * 5);
      }
    }
    if (ended && b.boomTimer <= 0) {
      b.boomTimer = 0.22;
      this.spawnExplosionVisual(b.endX, b.endY, b.endZ, 1.8 + b.charge * 1.6);
      this.spawnParticles(b.endX, b.endY, b.endZ, c.main, 8);
      this.camShake = Math.max(this.camShake, 0.45);
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const en = this.enemies[i];
        if (en && Math.hypot(en.x - b.endX, en.z - b.endZ) < 4.5 + b.charge * 2) this.damageEnemy(i, 12 + b.charge * 10, (en.x - b.endX) * 1.2, (en.z - b.endZ) * 1.2);
      }
    }
    this.camShake = Math.max(this.camShake, 0.18 * fade);
    // retroceso leve
    this.pvx -= b.dirX * 1.4 * dt * 10 * fade * (b.t < 0.2 ? 1 : 0.15);
    this.pvz -= b.dirZ * 1.4 * dt * 10 * fade * (b.t < 0.2 ? 1 : 0.15);
    this.applyBeamPose(b);
    if (b.t >= dur) {
      this.beam = null; this.beamCooldown = 1.2;
      fx.group.visible = false;
    }
  }

  /** Pose: carga con las manos en copa junto a la cadera; disparo con ambos brazos estirados hacia el blanco. */
  private applyBeamPose(b: { phase: 'charge' | 'fire' } | null) {
    const w = this.beamPose;
    if (w < 0.01) return;
    const rig = this.playerRig;
    const fire = b?.phase === 'fire';
    const S = (obj: THREE.Object3D, axis: 'x' | 'y' | 'z', target: number) => { obj.rotation[axis] += (target - obj.rotation[axis]) * w; };
    const pitchAim = THREE.MathUtils.clamp(-this.camPitch, -0.6, 0.6);
    if (fire) {
      S(rig.rightArmPivot, 'x', -Math.PI / 2 + pitchAim * 0.9); S(rig.leftArmPivot, 'x', -Math.PI / 2 + pitchAim * 0.9);
      S(rig.rightArmPivot, 'z', -0.08); S(rig.leftArmPivot, 'z', 0.08);
      S(rig.rightElbow, 'x', -0.06); S(rig.leftElbow, 'x', -0.06);
      S(rig.bodyPivot, 'x', -0.12);
      S(rig.headGroup, 'x', 0.0);
    } else {
      S(rig.rightArmPivot, 'x', -0.55); S(rig.leftArmPivot, 'x', -0.55);
      S(rig.rightArmPivot, 'z', 0.3); S(rig.leftArmPivot, 'z', -0.3);
      S(rig.rightElbow, 'x', -1.45); S(rig.leftElbow, 'x', -1.45);
      S(rig.bodyPivot, 'x', 0.1);
    }
    S(rig.rightLegPivot, 'x', 0.18); S(rig.leftLegPivot, 'x', -0.1);
    S(rig.rightLegPivot, 'z', -0.2); S(rig.leftLegPivot, 'z', 0.2);
    S(rig.rightKnee, 'x', 0.35); S(rig.leftKnee, 'x', 0.3);
    rig.bodyPivot.position.y += (-0.07 - rig.bodyPivot.position.y) * w;
    rig.bodyPivot.position.z *= 1 - w;
  }

  private startTransform(color: number, onMid: () => void) {
    if (this.transform && !this.transform.swapped) this.transform.onMid();   // si había un cambio a medias, se completa
    if (!this.transformFx) {
      const group = new THREE.Group();
      const mk = (geo: THREE.BufferGeometry) => {
        const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
        m.frustumCulled = false;
        group.add(m);
        return m;
      };
      const rings = [0, 1, 2].map(() => { const r = mk(new THREE.TorusGeometry(0.5, 0.035, 8, 40)); r.rotation.x = Math.PI / 2; return r; });
      const column = mk(new THREE.CylinderGeometry(0.55, 0.7, 3.4, 24, 1, true));
      const flash = mk(new THREE.SphereGeometry(1, 20, 14));
      group.visible = false;
      this.scene.add(group);
      this.transformFx = { group, rings, column, flash };
    }
    for (const m of [...this.transformFx.rings, this.transformFx.column, this.transformFx.flash]) (m.material as THREE.MeshBasicMaterial).color.setHex(color);
    this.transformFx.group.visible = true;
    this.transform = { t: 0, color, onMid, swapped: false, spark: 0 };
    this.releaseSwing();
    this.showBanner('Cambiando de traje…', 1.2);
  }

  private stepTransform(dt: number) {
    const tr = this.transform, fx = this.transformFx;
    if (!tr || !fx) return;
    const T = 1.4, MID = 0.55;
    tr.t += dt;
    if (!tr.swapped && tr.t >= MID) { tr.swapped = true; tr.onMid(); }
    const t = tr.t;
    const sstep = (a: number, b: number, x: number) => { const k = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
    // ---- efectos de luz
    fx.group.position.set(this.px, this.py, this.pz);
    fx.rings.forEach((ring, i) => {
      const u = THREE.MathUtils.clamp((t - (0.1 + 0.16 * i)) / 0.75, 0, 1);
      const on = u > 0 && u < 1;
      ring.visible = on;
      ring.scale.setScalar(0.5 + u * 2.6);
      ring.position.y = 0.05 + u * 2.3;
      (ring.material as THREE.MeshBasicMaterial).opacity = on ? (1 - u) * 0.9 : 0;
    });
    const colEnv = Math.sin(Math.PI * THREE.MathUtils.clamp(t / T, 0, 1));
    fx.column.position.y = 1.7;
    fx.column.scale.set(0.6 + colEnv * 0.6, 0.4 + colEnv * 0.6, 0.6 + colEnv * 0.6);
    (fx.column.material as THREE.MeshBasicMaterial).opacity = colEnv * 0.3;
    const fu = THREE.MathUtils.clamp((t - MID) / 0.4, 0, 1);
    fx.flash.visible = t >= MID && fu < 1;
    fx.flash.position.y = 1.0;
    fx.flash.scale.setScalar(0.4 + fu * 1.7);
    (fx.flash.material as THREE.MeshBasicMaterial).opacity = (1 - fu) * 0.38;
    tr.spark -= dt;
    if (tr.spark <= 0 && t < T - 0.3) {
      tr.spark = 0.05;
      this.spawnParticles(this.px + (Math.random() - 0.5) * 0.8, this.py + 0.2 + Math.random() * 1.7, this.pz + (Math.random() - 0.5) * 0.8, tr.color, t < MID ? 2 : 5);
    }
    // ---- pose: concentración (brazos cruzados, rodillas flexionadas) → estallido (brazos abiertos, pecho afuera) → suelta
    const env = sstep(0, 0.18, t) * (1 - sstep(0.95, T, t));
    const b = sstep(MID - 0.1, MID + 0.08, t);
    const mixAB = (a: number, c: number) => a * (1 - b) + c * b;
    const rig = this.playerRig;
    const S = (obj: THREE.Object3D, axis: 'x' | 'y' | 'z', target: number) => { obj.rotation[axis] += (target - obj.rotation[axis]) * env; };
    const twist = Math.sin(t * 9) * 0.05 * (1 - b);
    S(rig.rightArmPivot, 'x', mixAB(-0.95, -0.3)); S(rig.leftArmPivot, 'x', mixAB(-0.95, -0.3));
    S(rig.rightArmPivot, 'z', mixAB(0.4, -1.3)); S(rig.leftArmPivot, 'z', mixAB(-0.4, 1.3));
    S(rig.rightElbow, 'x', mixAB(-1.95, -0.15)); S(rig.leftElbow, 'x', mixAB(-1.95, -0.15));
    S(rig.rightLegPivot, 'x', mixAB(-0.2, 0.05)); S(rig.leftLegPivot, 'x', mixAB(-0.2, 0.05));
    S(rig.rightKnee, 'x', mixAB(0.5, 0.05)); S(rig.leftKnee, 'x', mixAB(0.5, 0.05));
    S(rig.rightLegPivot, 'z', mixAB(0, -0.12)); S(rig.leftLegPivot, 'z', mixAB(0, 0.12));
    S(rig.bodyPivot, 'x', mixAB(0.22, -0.12)); S(rig.bodyPivot, 'y', twist);
    S(rig.headGroup, 'x', mixAB(0.1, -0.3));
    rig.bodyPivot.position.y += (mixAB(-0.1, 0.1) - rig.bodyPivot.position.y) * env;
    if (t >= T) {
      this.transform = null;
      fx.group.visible = false;
    }
  }

  public selectHeroSuit(index: number) {
    if (index < 0 || index >= HERO_SUITS.length) return;
    if (index === this.heroSuitIndex) return;
    const apply = () => {
      this.heroSuitIndex = index;
      try { localStorage.setItem('nueva-lima-hero-suit-v1', String(index)); } catch { /* opcional */ }
      if (this.playerCharacter === 'vigia') this.wardrobe.refreshVisuals();
      this.showBanner(`Traje ${HERO_SUITS[index].name}`, 1.6);
      this.pushHUD(true);
    };
    if (this.playerCharacter === 'vigia') this.startTransform(HERO_SUITS[index].accent, apply);
    else apply();
  }

  // ---------- Columpio de cable (Vigía Nocturno) ----------
  private findSwingAnchor(): { ax: number; ay: number; az: number } | null {
    const fx = -Math.sin(this.camYaw), fz = -Math.cos(this.camYaw);
    let best: { ax: number; ay: number; az: number; score: number } | null = null;
    for (const d of [8, 14, 20, 26, 32, 38, 46]) {
      for (const a of [0, -0.5, 0.5, -1.0, 1.0]) {
        const ca = Math.cos(a), sa = Math.sin(a);
        const dx = fx * ca - fz * sa, dz = fx * sa + fz * ca;
        const sx = this.px + dx * d, sz = this.pz + dz * d;
        for (const wc of this.solidCollidersAt(sx, sz)) {
          if (wc.tag.startsWith('torre_escalera_')) continue;
          const top = wc.y + wc.h;
          if (top < this.py + 9) continue;
          const cx = THREE.MathUtils.clamp(this.px, wc.x - wc.w / 2, wc.x + wc.w / 2);
          const cz = THREE.MathUtils.clamp(this.pz, wc.z - wc.d / 2, wc.z + wc.d / 2);
          const hx = cx - this.px, hz = cz - this.pz;
          const hd = Math.hypot(hx, hz);
          if (hd < 5 || hd > 54) continue;
          if ((hx * fx + hz * fz) / hd < 0.3) continue;
          const ay = Math.min(top - 0.6, this.py + 26);
          if (ay < this.py + 7) continue;
          const score = hd + Math.abs(a) * 12 + Math.abs(ay - (this.py + 20)) * 0.4;
          if (!best || score < best.score) best = { ax: cx - (hx / hd) * 2.2, ay, az: cz - (hz / hd) * 2.2, score };
        }
      }
    }
    return best;
  }

  private tryAttachSwing() {
    if (this.swing || this.grounded || this.playerCharacter !== 'vigia') return;
    const a = this.findSwingAnchor();
    if (!a) {
      if (this.swingFailCooldown <= 0) { this.showBanner('No hay dónde enganchar el cable: apunta la cámara hacia un edificio alto', 1.6); this.swingFailCooldown = 1.2; }
      return;
    }
    const len = THREE.MathUtils.clamp(Math.hypot(a.ax - this.px, a.ay - this.py, a.az - this.pz), 8, 44);
    this.swingRight = !this.swingRight;
    this.swingPrevX = this.px; this.swingPrevZ = this.pz;
    this.swing = { ax: a.ax, ay: a.ay, az: a.az, len, len0: len, t: 0, stuck: 0 };
    soundEngine.playJump();
  }

  private releaseSwing() {
    if (!this.swing) return;
    const h = Math.hypot(this.pvx, this.pvz);
    if (h > 3) { this.pvx *= 1.06; this.pvz *= 1.06; }
    if (this.pvy > 0) this.pvy += 2.5;
    if (this.keys['Space'] === false && this.pvy > -3) this.pvy += 1.5;
    this.swing = null;
    this.swingBlend = 0;
    if (this.swingRope) this.swingRope.visible = false;
    if (this.swingAnchor) this.swingAnchor.visible = false;
  }

  /** Péndulo: cuerda de largo fijo (restricción esférica) + empuje al pasar bajo el ancla + control aéreo suave. */
  private stepSwing(dt: number, wishX: number, wishZ: number) {
    const sw = this.swing;
    if (!sw) return;
    sw.t += dt;
    const prevX = this.swingPrevX, prevZ = this.swingPrevZ;
    let dx = this.px - sw.ax, dy = this.py - sw.ay, dz = this.pz - sw.az;
    let dist = Math.hypot(dx, dy, dz) || 1;
    // la cuerda se recoge un poco para no arrastrar al suelo
    // Recoge cable para mantener al menos 3.5 m de altura sobre el suelo bajo el jugador (el arco no llega a tocar la calle).
    const targetLen = Math.max(8, Math.min(sw.len0, sw.ay - (groundHeightAt(this.px, this.pz) + 3.5)));
    sw.len = THREE.MathUtils.damp(sw.len, targetLen, 6, dt);
    if (dist > sw.len) {
      const nx = dx / dist, ny = dy / dist, nz = dz / dist;
      this.px = sw.ax + nx * sw.len; this.py = sw.ay + ny * sw.len; this.pz = sw.az + nz * sw.len;
      const vr = this.pvx * nx + this.pvy * ny + this.pvz * nz;
      if (vr > 0) { this.pvx -= vr * nx; this.pvy -= vr * ny; this.pvz -= vr * nz; }
      dist = sw.len; dx = this.px - sw.ax; dy = this.py - sw.ay; dz = this.pz - sw.az;
    }
    const h = Math.hypot(this.pvx, this.pvz);
    if (h > 1 && this.py < sw.ay - 3) {
      const k = 9 * dt / h;
      this.pvx += this.pvx * k; this.pvz += this.pvz * k;
    }
    this.pvx += wishX * 7 * dt; this.pvz += wishZ * 7 * dt;
    // Atascado contra una pared: velocidad alta pero sin avanzar → soltar el cable.
    const moved = Math.hypot(this.px - prevX, this.pz - prevZ) / Math.max(dt, 1e-4);
    if (sw.t > 0.5 && Math.hypot(this.pvx, this.pvz) > 6 && moved < 1.5) sw.stuck += dt; else sw.stuck = 0;
    this.swingPrevX = this.px; this.swingPrevZ = this.pz;
    if (sw.stuck > 0.25) { this.releaseSwing(); return; }
    const sp = Math.hypot(this.pvx, this.pvy, this.pvz);
    if (sp > 36) { const f = 36 / sp; this.pvx *= f; this.pvy *= f; this.pvz *= f; }
  }

  /**
   * Poses de vuelo libre del Vigía según el ángulo de la trayectoria (estudio de movimiento de la referencia):
   * picada (cabeza abajo, brazos al frente), planeo (cuerpo casi horizontal con brazos y piernas abiertos)
   * y ascenso (brazos arriba, rodillas recogidas).
   */
  private applyAirPose(dt: number) {
    const rig = this.playerRig;
    const sp = Math.hypot(this.pvx, this.pvy, this.pvz);
    const hs = Math.hypot(this.pvx, this.pvz);
    const sstep = (a: number, b: number, x: number) => { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    const gamma = Math.atan2(this.pvy, Math.max(0.5, hs));
    const active = sstep(5, 11, sp);
    this.airBlend = THREE.MathUtils.damp(this.airBlend, active, 6, dt);
    const w = this.airBlend;
    if (w < 0.02) return;
    const wDive = sstep(-0.3, -0.75, gamma);
    const wRise = sstep(0.3, 0.7, gamma);
    const wGlide = Math.max(0, 1 - wDive - wRise);
    const t = this.timer.getElapsed();
    const flutter = Math.sin(t * 5.2) * 0.03 * w;
    const mix = (glide: number, dive: number, rise: number) => glide * wGlide + dive * wDive + rise * wRise;
    // Cada articulación tiene su propio valor suavizado; así la marcha (que corre antes) no la arrastra de vuelta.
    const B = (key: string, obj: THREE.Object3D, axis: 'x' | 'y' | 'z', target: number, k = 8) => {
      let st = this.airState.get(key);
      if (st === undefined || this.airBlend < 0.06) st = obj.rotation[axis];
      st = THREE.MathUtils.damp(st, target, k, dt);
      this.airState.set(key, st);
      obj.rotation[axis] += (st - obj.rotation[axis]) * w;
    };
    // El cuerpo se alinea con la trayectoria, cabeza al frente: horizontal (~90°) en planeo, cabeza abajo en picada.
    const alignPitch = THREE.MathUtils.clamp((Math.PI / 2 - gamma) * 0.9, 0.15, 2.7);
    B('body.x', rig.bodyPivot, 'x', alignPitch, 7);
    B('body.z', rig.bodyPivot, 'z', THREE.MathUtils.clamp(-(this.pvx * Math.cos(this.pAngle) - this.pvz * Math.sin(this.pAngle)) * 0.02, -0.3, 0.3), 6);
    B('head.x', rig.headGroup, 'x', -THREE.MathUtils.clamp(alignPitch * 0.7, 0, 1.2), 6);
    // brazos: abiertos en planeo, al frente en picada, arriba al subir (derecho = z negativo hacia afuera)
    const armX = mix(-0.55, -2.7, -1.7), armZ = mix(1.15, 0.12, 0.35);
    B('rarm.x', rig.rightArmPivot, 'x', armX + flutter);
    B('larm.x', rig.leftArmPivot, 'x', armX - flutter);
    B('rarm.z', rig.rightArmPivot, 'z', -armZ);
    B('larm.z', rig.leftArmPivot, 'z', armZ);
    const elb = mix(-0.25, -0.08, -0.5);
    B('rel', rig.rightElbow, 'x', elb);
    B('lel', rig.leftElbow, 'x', elb);
    // piernas: abiertas y atrás en planeo, juntas y rectas en picada, recogidas al subir
    const hipX = mix(0.25, 0.1, -0.65), kneeX = mix(0.3, 0.08, 1.05), spread = mix(0.32, 0.03, 0.12);
    B('rleg.x', rig.rightLegPivot, 'x', hipX + flutter);
    B('lleg.x', rig.leftLegPivot, 'x', hipX - flutter);
    B('rleg.z', rig.rightLegPivot, 'z', -spread);
    B('lleg.z', rig.leftLegPivot, 'z', spread);
    B('rkn', rig.rightKnee, 'x', kneeX);
    B('lkn', rig.leftKnee, 'x', kneeX * 0.9);
    B('rank', rig.rightAnkle, 'x', 0.3);
    B('lank', rig.leftAnkle, 'x', 0.3);
    // El tronco gira alrededor de la cadera (no de los pies): se compensa la posición del pivote.
    const th = rig.bodyPivot.rotation.x;
    rig.bodyPivot.position.y += (0.9 * (1 - Math.cos(th)) - rig.bodyPivot.position.y) * w;
    rig.bodyPivot.position.z = -0.9 * Math.sin(th) * w;
  }

  private updateSwingVisual() {
    if (!this.swing) {
      if (this.swingRope) this.swingRope.visible = false;
      if (this.swingAnchor) this.swingAnchor.visible = false;
      return;
    }
    if (!this.swingRope) {
      const geo = new THREE.CylinderGeometry(0.06, 0.06, 1, 6);
      geo.rotateX(Math.PI / 2);
      this.swingRope = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x7dd3fc }));
      this.swingRope.frustumCulled = false;
      this.scene.add(this.swingRope);
      this.swingAnchor = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
      this.scene.add(this.swingAnchor);
    }
    const hand = new THREE.Vector3();
    ((this.swingRight ? this.playerRig.rightWrist : this.playerRig.leftWrist) ?? (this.swingRight ? this.playerRig.rightArmPivot : this.playerRig.leftArmPivot)).getWorldPosition(hand);
    const a = new THREE.Vector3(this.swing!.ax, this.swing!.ay, this.swing!.az);
    const len = hand.distanceTo(a);
    this.swingRope.visible = true;
    this.swingRope.position.copy(hand).lerp(a, 0.5);
    this.swingRope.scale.set(1, 1, len);
    this.swingRope.lookAt(a);
    this.swingAnchor!.visible = true;
    this.swingAnchor!.position.copy(a);
  }

  private applySwingPose(dt: number) {
    const rig = this.playerRig;
    const sw = this.swing!;
    // Entrada gradual (0.3 s) para que el cuerpo no "salte" a la pose al enganchar.
    this.swingBlend = Math.min(1, this.swingBlend + dt / 0.3);
    const w = this.swingBlend * this.swingBlend * (3 - 2 * this.swingBlend);
    const d = (cur: number, to: number, k = 7) => THREE.MathUtils.damp(cur, cur + (to - cur) * w, k, dt);
    const t = this.timer.getElapsed();
    const horiz = Math.hypot(sw.ax - this.px, sw.az - this.pz);
    const climb = Math.atan2(sw.ay - this.py, horiz);
    const fwd = this.pvx * Math.sin(this.pAngle) + this.pvz * Math.cos(this.pAngle);
    const side = this.pvx * Math.cos(this.pAngle) - this.pvz * Math.sin(this.pAngle);
    const speed = Math.hypot(this.pvx, this.pvy, this.pvz);
    const flex = THREE.MathUtils.clamp(speed / 14, 0, 1);
    // Fase del arco: subiendo (+1) o bajando (-1), suavizada para evitar cambios bruscos.
    this.swingRise = THREE.MathUtils.damp(this.swingRise, THREE.MathUtils.clamp(this.pvy / 9, -1, 1), 3.5, dt);
    const rise = this.swingRise;
    const up = Math.max(0, rise), down = Math.max(0, -rise);
    const sway = Math.sin(t * 2.3) * 0.035, sway2 = Math.sin(t * 1.7 + 1.3) * 0.03;

    // Tronco: se echa hacia atrás al bajar y se encoge al subir; balanceo lateral según el movimiento.
    rig.bodyPivot.rotation.x = d(rig.bodyPivot.rotation.x, 0.12 + THREE.MathUtils.clamp(fwd * 0.01, -0.25, 0.25) - down * 0.18 * flex + up * 0.2 * flex + flex * 0.3 * (1 - up), 5);
    rig.bodyPivot.rotation.z = d(rig.bodyPivot.rotation.z, THREE.MathUtils.clamp(-side * 0.022, -0.26, 0.26) + sway * 0.4, 5);
    rig.bodyPivot.rotation.y = d(rig.bodyPivot.rotation.y, 0.12 + sway2 * 0.4, 5);
    rig.headGroup.rotation.x = d(rig.headGroup.rotation.x, -THREE.MathUtils.clamp(climb * 0.4, 0, 0.45) - rig.bodyPivot.rotation.x * 0.5, 6);
    rig.headGroup.rotation.y = d(rig.headGroup.rotation.y, -rig.bodyPivot.rotation.y * 0.8, 6);

    // Brazo del cable (alterna en cada enganche): apunta al ancla; el codo se tensa al bajar.
    const R = this.swingRight;
    const act = R ? { arm: rig.rightArmPivot, el: rig.rightElbow, wr: rig.rightWrist } : { arm: rig.leftArmPivot, el: rig.leftElbow, wr: rig.leftWrist };
    const fre = R ? { arm: rig.leftArmPivot, el: rig.leftElbow, wr: rig.leftWrist } : { arm: rig.rightArmPivot, el: rig.rightElbow, wr: rig.rightWrist };
    const sg = R ? 1 : -1;   // signo lateral: el brazo derecho abre con z negativo, el izquierdo con positivo
    act.arm.rotation.x = d(act.arm.rotation.x, -(Math.PI / 2 + climb * 0.75) + sway * 0.3, 8);
    act.arm.rotation.z = d(act.arm.rotation.z, -0.08 * sg, 6);
    act.el.rotation.x = d(act.el.rotation.x, -0.22 + down * 0.12, 7);
    if (act.wr) act.wr.rotation.x = d(act.wr.rotation.x, 0.15, 7);
    // Brazo libre: se abre para equilibrar y cambia con el arco (atrás al bajar, al frente al subir).
    fre.arm.rotation.x = d(fre.arm.rotation.x, -0.2 - up * 0.55 + down * 0.35 + sway2, 5);
    fre.arm.rotation.z = d(fre.arm.rotation.z, -(0.38 + flex * 0.3) * sg, 5);
    fre.el.rotation.x = d(fre.el.rotation.x, -0.5 - up * 0.3, 6);
    if (fre.wr) fre.wr.rotation.x = d(fre.wr.rotation.x, 0.05, 6);

    // Piernas: se arrastran atrás al bajar/acelerar y se adelantan al subir; desfasadas para que no sean simétricas.
    const trail = 0.55 * flex * (1 - up) + 0.12;        // positivo = hacia atrás
    const reach = 0.7 * flex * up;                       // hacia adelante al subir
    const rHip = trail - reach + sway2 * 0.5;
    const lHip = trail * 0.45 - reach * 0.6 - 0.1 - sway * 0.5;
    const rKnee = 0.35 + flex * 0.75 - up * 0.2;
    const lKnee = 0.25 + flex * 0.35 + down * 0.15;
    rig.rightLegPivot.rotation.x = d(rig.rightLegPivot.rotation.x, rHip, 5);
    rig.leftLegPivot.rotation.x = d(rig.leftLegPivot.rotation.x, lHip, 5);
    rig.rightKnee.rotation.x = d(rig.rightKnee.rotation.x, rKnee, 6);
    rig.leftKnee.rotation.x = d(rig.leftKnee.rotation.x, lKnee, 6);
    // Los pies compensan cadera y rodilla (punta algo hacia abajo en el aire).
    rig.rightAnkle.rotation.x = d(rig.rightAnkle.rotation.x, -(rHip + rKnee) * 0.35 + 0.18, 6);
    rig.leftAnkle.rotation.x = d(rig.leftAnkle.rotation.x, -(lHip + lKnee) * 0.35 + 0.18, 6);
    if (rig.rightToe) rig.rightToe.rotation.x = d(rig.rightToe.rotation.x, 0.15 + 0.15 * flex, 6);
    if (rig.leftToe) rig.leftToe.rotation.x = d(rig.leftToe.rotation.x, 0.12 + 0.1 * flex, 6);
  }

  public setMarketMenuOpen(open: boolean, restaurant = false) {
    if (!this.started || this.gameOver || this.cinematicActive) open = false;
    if (open && this.insideInteriorId !== 'bodega_lucho' && !(restaurant && this.insideInteriorId === 'cevicheria_muelle')) open = false;
    if (this.marketMenuOpen === open && (!open || this.marketMenuRestaurant === restaurant)) return;
    this.marketMenuOpen = open;
    this.marketMenuRestaurant = open && restaurant;
    if (open) {
      this.supplyMenuOpen = false;
      this.weaponWheelOpen = false;
      this.pauseMenuOpen = false;
      this.isMouseFiring = false;
      this.isAiming = false;
      this.isAimToggle = false;
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
    }
    this.pushHUD(true);
  }

  public setSupplyMenuOpen(open: boolean) {
    if (!this.started || this.gameOver || this.cinematicActive) open = false;
    if (this.supplyMenuOpen === open) return;
    this.supplyMenuOpen = open;
    if (open) {
      this.weaponWheelOpen = false;
      this.pauseMenuOpen = false;
      this.isMouseFiring = false;
      this.isAiming = false;
      this.isAimToggle = false;
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
    }
    this.pushHUD(true);
  }

  public setPauseMenuOpen(open: boolean) {
    if (!this.started || this.gameOver || this.cinematicActive) open = false;
    if (this.pauseMenuOpen === open) return;
    this.pauseMenuOpen = open;
    if (open) {
      this.weaponWheelOpen = false;
      this.supplyMenuOpen = false;
      this.isMouseFiring = false;
      this.isAiming = false;
      this.isAimToggle = false;
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
    }
    this.pushHUD(true);
  }

  public setWaypoint(wp: MapWaypoint | null) {
    this.waypoint = wp;
    soundEngine.playWheelTick();
    if (wp) {
      this.pushNotification(`Ruta GPS fijada: ${wp.label}`, 'info');
    } else {
      this.pushNotification('Marcador GPS eliminado', 'info');
    }
    this.pushHUD(true);
  }

  public setRadioStation(station: RadioStationId) {
    soundEngine.unlock();
    this.radioStation = station;
    soundEngine.setRadioStation(station);
    const labels: Record<RadioStationId, string> = {
      costa_verde_fm: 'Radio: Costa Verde FM (Indie Costero)',
      onda_centro: 'Radio: Onda Centro (Cumbia & Criolla)',
      norte_urbano: 'Radio: Norte Urbano (Beats 2026)',
      off: 'Radio apagada',
    };
    this.pushNotification(labels[station], 'info');
    this.pushHUD(true);
  }

  public toggleShoulderSide() {
    this.shoulderSide = this.shoulderSide === 'right' ? 'left' : 'right';
    this.pushNotification(
      `Cámara sobre hombro ${this.shoulderSide === 'right' ? 'derecho' : 'izquierdo'}`,
      'info'
    );
    this.pushHUD(true);
  }

  public toggleSoftLock() {
    this.softLockEnabled = !this.softLockEnabled;
    this.pushNotification(
      `Asistencia de apuntado (Soft Lock): ${this.softLockEnabled ? 'Activada' : 'Desactivada'}`,
      'info'
    );
    this.pushHUD(true);
  }

  public toggleMute() {
    soundEngine.setMuted(!soundEngine.muted);
    this.pushHUD(true);
  }

  public toggleFreeCamera() {
    this.freeCamera = !this.freeCamera;
    if (this.freeCamera) {
      this.freeCamX = this.camera.position.x;
      this.freeCamY = Math.max(this.camera.position.y, groundHeightAt(this.camera.position.x, this.camera.position.z) + 1.5);
      this.freeCamZ = this.camera.position.z;
      this.freeCamFov = this.currentFov;
      this.isMouseFiring = false;
      this.isAiming = false;
      this.isAimToggle = false;
      this.supplyMenuOpen = false;
      this.showBanner('Cámara Libre · WASD Volar · Espacio/C Altura · Shift Turbo · L Salir', 3.2);
    } else {
      this.camPitch = THREE.MathUtils.clamp(this.camPitch, -1.3, 1.12);
      this.showBanner('Cámara de jugador restaurada', 1.6);
    }
    this.pushHUD(true);
  }

  public resetCamera() {
    this.freeCamera = false;
    this.camYaw = this.activeVehicle ? this.activeVehicle.angle + Math.PI : this.pAngle + Math.PI;
    this.camPitch = 0.22;
    this.camDist = this.activeVehicle ? 7.8 : 5.0;
    this.pushHUD(true);
  }

  public depositBank() {
    if (this.money <= 0) {
      this.showBanner('No llevas efectivo para depositar', 1.8);
      return;
    }
    this.bankMoney += this.money;
    this.showBanner(`Depositado S/ ${this.money} en cuenta bancaria`, 2.0);
    this.money = 0;
    soundEngine.playPickup();
    this.pushHUD(true);
  }

  public bribePolice() {
    if (this.wanted <= 0) {
      this.showBanner('No tienes nivel de búsqueda activo', 1.8);
      return;
    }
    const cost = this.wanted * 200;
    const total = this.money + this.bankMoney;
    if (total < cost) {
      this.showBanner(`Necesitas S/ ${cost} para sobornar a la unidad`, 2.0);
      return;
    }
    if (this.money >= cost) {
      this.money -= cost;
    } else {
      const rem = cost - this.money;
      this.money = 0;
      this.bankMoney -= rem;
    }
    this.wanted = 0;
    this.wantedCooldown = 0;
    this.clearPolicePursuit();
    soundEngine.playPickup();
    this.showBanner(`Búsqueda anulada (-S/ ${cost})`, 2.4);
    this.pushHUD(true);
  }

  private spendFunds(cost: number, payment: PaymentMethod = 'auto'): boolean {
    if (payment === 'cash') {
      if (this.money < cost) return false;
      this.money -= cost;
      return true;
    }
    if (payment === 'bank') {
      if (this.bankMoney < cost) return false;
      this.bankMoney -= cost;
      return true;
    }
    if (this.money + this.bankMoney < cost) return false;
    if (this.money >= cost) this.money -= cost;
    else {
      this.bankMoney -= cost - this.money;
      this.money = 0;
    }
    return true;
  }

  public buySupplyItem(itemId: SupplyItemId) {
    if (!this.started || this.gameOver) return;

    if (itemId === 'medkit') {
      if (this.health >= this.maxHealth) {
        this.pushNotification('Tu salud ya está al 100%', 'info');
        return;
      }
      if (!this.spendFunds(80)) {
        this.showBanner('Fondos insuficientes (S/ 80)', 1.8);
        return;
      }
      this.health = Math.min(this.maxHealth, this.health + 50);
      soundEngine.playPickup();
      this.pushNotification('Botiquín aplicado: +50 Salud (-S/ 80)', 'success');
    } else if (itemId === 'vest') {
      if (this.armor >= this.maxArmor) {
        this.pushNotification('Tu blindaje ya está al 100%', 'info');
        return;
      }
      if (!this.spendFunds(120)) {
        this.showBanner('Fondos insuficientes (S/ 120)', 1.8);
        return;
      }
      this.armor = Math.min(this.maxArmor, this.armor + 60);
      soundEngine.playPickup();
      this.pushNotification('Chaleco Kevlar equipado: +60 Blindaje (-S/ 120)', 'success');
    } else if (itemId === 'ammo') {
      if (!this.spendFunds(100)) {
        this.showBanner('Fondos insuficientes (S/ 100)', 1.8);
        return;
      }
      this.weapons.forEach((ws) => {
        const spec = WEAPONS_BY_ID[ws.id];
        if (spec.magSize > 0) {
          ws.reserveAmmo = Math.min(spec.maxReserve, ws.reserveAmmo + spec.magSize * 2);
        }
      });
      soundEngine.playReload();
      this.pushNotification('Munición mixta reabastecida (-S/ 100)', 'success');
    } else {
      if (!this.spendFunds(250)) {
        this.showBanner('Fondos insuficientes (S/ 250)', 1.8);
        return;
      }
      this.armor = Math.min(this.maxArmor, this.armor + 60);
      this.health = Math.min(this.maxHealth, this.health + 40);
      this.weapons.forEach((ws) => {
        const spec = WEAPONS_BY_ID[ws.id];
        if (spec.magSize > 0) {
          ws.reserveAmmo = Math.min(spec.maxReserve, ws.reserveAmmo + spec.magSize * 2);
        }
      });
      soundEngine.playPickup();
      this.pushNotification('Paquete táctico entregado (-S/ 250)', 'success');
    }

    this.pushHUD(true);
  }

  /** Asiento libre más cercano (banca o silla) a menos de 1,8 m y a la misma altura. */
  private nearestSeat() {
    if (this.seatedAt || this.activeVehicle || this.isSwimming || this.metroRide || this.flyingAircraft) return null;
    const seats = (this.scene.userData.sittableSeats ?? []) as Array<{x:number;y:number;z:number;yaw:number;venueId:string;label:string;exitYaw?:number}>;
    let best: (typeof seats)[number] | null = null; let bd = 1.8;
    for (const sp of seats) {
      if (Math.abs(sp.y - this.py) > 1.2) continue;
      const d = Math.hypot(sp.x - this.px, sp.z - this.pz);
      if (d < bd) { bd = d; best = sp; }
    }
    return best;
  }

  private sitOnSeat(seat: {x:number;y:number;z:number;yaw:number;venueId:string;label:string;exitYaw?:number}) {
    if(this.activeVehicle || this.isSwimming || this.metroRide || this.flyingAircraft) return;
    // Se sienta con una transición: gira hacia el asiento, el cuerpo baja y las articulaciones se doblan.
    this.seatFrom = { x: this.px, y: this.py, z: this.pz };
    this.seatedAt={x:seat.x,y:seat.y,z:seat.z,yaw:seat.yaw,exitYaw:seat.exitYaw};
    this.seatBlend = 0; this.seatStanding = false;
    this.pvx=this.pvy=this.pvz=0; this.grounded=true;
    this.playerRig.group.visible=true;
    this.showBanner('Sentado · Pulsa E para levantarte',2.4);
    this.pushHUD(true);
  }

  /** Vuelve codos, rodillas y tobillos a la pose recta/relajada. */
  private resetJoints(elbow = 0) {
    const r = this.playerRig;
    r.leftElbow.rotation.set(-elbow, 0, 0); r.rightElbow.rotation.set(-elbow, 0, 0);
    for (const j of [r.leftKnee, r.rightKnee, r.leftAnkle, r.rightAnkle]) j.rotation.set(0, 0, 0);
  }

  private standFromSeat() {
    if(!this.seatedAt || this.seatStanding) return;
    const seat = this.seatedAt;
    const ex = seat.exitYaw ?? seat.yaw + Math.PI;
    this.seatFrom = { x: seat.x + Math.sin(ex) * 0.9, y: seat.y, z: seat.z + Math.cos(ex) * 0.9 };
    this.seatStanding = true;
  }

  private finishStand() {
    if(!this.seatedAt) return;
    const seat=this.seatedAt; this.seatedAt=null; this.seatStanding = false; this.seatBlend = 0;
    const ex2 = seat.exitYaw ?? seat.yaw + Math.PI;
    this.px=seat.x+Math.sin(ex2)*0.9;
    this.pz=seat.z+Math.cos(ex2)*0.9;
    this.py=seat.y; this.pvx=this.pvy=this.pvz=0; this.grounded=true;
    this.playerRig.group.position.set(this.px,this.py,this.pz);
    this.playerRig.group.rotation.y=this.pAngle;
    this.playerRig.bodyPivot.position.y=0;
    this.playerRig.bodyPivot.rotation.set(0,0,0);
    this.playerRig.leftLegPivot.rotation.set(0,0,0);
    this.playerRig.rightLegPivot.rotation.set(0,0,0);
    this.playerRig.leftArmPivot.rotation.set(0,0,0);
    this.playerRig.rightArmPivot.rotation.set(0,0,0);
    this.resetJoints();
    this.showBanner('Te has levantado',1.5);
    this.pushHUD(true);
  }

  public buyMarketItem(itemId: MarketItemId, payment: PaymentMethod = 'cash') {
    if (!this.started || this.gameOver || !this.marketMenuOpen) return;
    const catalog: Record<MarketItemId, { price: number; label: string; color?: number; pantsColor?: number; shoeColor?: number }> = {
      sandwich: { price: 18, label: 'Sánguche de pollo' },
      water: { price: 5, label: 'Agua embotellada' },
      menu: { price: 16, label: 'Menú del día' },
      ceviche: { price: 28, label: 'Ceviche clásico' },
      chicharron_pescado: { price: 32, label: 'Chicharrón de pescado' },
      leche_tigre: { price: 12, label: 'Leche de tigre' },
      hoodie: { price: 95, label: 'Polera urbana', color: 0x2563eb, pantsColor: 0x1e293b, shoeColor: 0xe2e8f0 },
      jacket: { price: 140, label: 'Casaca deportiva', color: 0x15803d, pantsColor: 0x475569, shoeColor: 0x334155 },
      shirt: { price: 55, label: 'Polo clásico', color: 0xb45309, pantsColor: 0x334155, shoeColor: 0xf1f5f9 },
    };
    const item = catalog[itemId];
    if (!item) return;
    if (itemId === 'hoodie' || itemId === 'jacket' || itemId === 'shirt') {
      if (this.ownedOutfits.has(itemId)) {
        if (this.playerRig.torso.material instanceof THREE.MeshStandardMaterial && item.color !== undefined) {
          this.playerRig.outfitMaterials.jacket.color.setHex(item.color ?? 0x647078); this.playerRig.outfitMaterials.pants.color.setHex(item.pantsColor ?? 0x34495e); this.playerRig.outfitMaterials.shoes.color.setHex(item.shoeColor ?? 0xd6d4cc);
        }
        this.pushNotification(`${item.label} equipado`, 'success');
        this.pushHUD(true);
        return;
      }
    }
    if (!this.spendFunds(item.price, payment)) {
      this.showBanner(`${payment === 'cash' ? 'Efectivo' : 'Saldo bancario'} insuficiente · S/ ${item.price}`, 2);
      this.pushHUD(true);
      return;
    }
    // La comida afecta saciedad, salud y energía, nunca el peso o la forma corporal.
    if (itemId === 'sandwich') {
      this.health = Math.min(this.maxHealth, this.health + 18);
      this.stamina = Math.min(100, this.stamina + 24);
      this.hunger = Math.min(100, this.hunger + 30);
    } else if (itemId === 'water') {
      this.stamina = Math.min(100, this.stamina + 35);
      this.hunger = Math.min(100, this.hunger + 8);
    } else if (itemId === 'menu') {
      this.health = Math.min(this.maxHealth, this.health + 32);
      this.stamina = Math.min(100, this.stamina + 40);
      this.hunger = Math.min(100, this.hunger + 55);
    } else if (itemId === 'ceviche') {
      this.health = Math.min(this.maxHealth,this.health+28);
      this.stamina = Math.min(100,this.stamina+38);
      this.hunger = Math.min(100,this.hunger+52);
    } else if (itemId === 'chicharron_pescado') {
      this.health = Math.min(this.maxHealth,this.health+22);
      this.stamina = Math.min(100,this.stamina+30);
      this.hunger = Math.min(100,this.hunger+48);
    } else if (itemId === 'leche_tigre') {
      this.stamina = Math.min(100,this.stamina+18);
      this.hunger = Math.min(100,this.hunger+18);
    } else {
      this.ownedOutfits.add(itemId);
      if (this.playerRig.torso.material instanceof THREE.MeshStandardMaterial && item.color !== undefined) {
        this.playerRig.outfitMaterials.jacket.color.setHex(item.color ?? 0x647078); this.playerRig.outfitMaterials.pants.color.setHex(item.pantsColor ?? 0x34495e); this.playerRig.outfitMaterials.shoes.color.setHex(item.shoeColor ?? 0xd6d4cc);
      }
    }
    soundEngine.playCashRegister();
    this.pushNotification(`${item.label} ${itemId === 'sandwich' || itemId === 'water' || itemId === 'menu' ? 'consumido' : 'comprada y equipada'} · -S/ ${item.price}`, 'success');
    this.pushHUD(true);
  }

  public buySupplyPack() {
    this.buySupplyItem('tactical_pack');
  }

  private executeCheatCommand(rawCommand: string) {
    const command = rawCommand.trim().toUpperCase().replace(/\s+/g, '');
    switch (command) {
      case 'SALUD':
        this.health = this.maxHealth;
        this.gameOver = false;
    this.clearPlayerRagdoll();
        this.showBanner('Comando SALUD: vida restaurada al 100%', 2.5);
        break;
      case 'ARMADURA':
      case 'BLINDAJE':
        this.armor = this.maxArmor;
        this.showBanner('Comando ARMADURA: blindaje al 100%', 2.5);
        break;
      case 'DINERO':
      case 'PLATA':
        this.money += 5000;
        this.showBanner('Comando DINERO: +S/ 5,000', 2.5);
        break;
      case 'REPARAR':
        this.repairVehicleAtWorkshop();
        break;
      case 'GUARDAR':
        this.saveGameAtProperty();
        break;
      case 'CARGAR':
        this.loadGameAtJato();
        break;
      default:
        this.showBanner('Comando no reconocido. Prueba SALUD, ARMADURA, DINERO, REPARAR, GUARDAR o CARGAR.', 3.5);
        break;
    }
    this.pushHUD(true);
  }

  private repairVehicleAtWorkshop() {
    if (!this.activeVehicle) {
      this.showBanner('Taller Lima: primero sube a un vehículo.', 2.2);
      return;
    }
    if (Math.hypot(this.activeVehicle.x - 130, this.activeVehicle.z + 300) > 24) {
      this.showBanner('Acércate al marcador del Taller Lima para reparar.', 2.4);
      return;
    }
    this.activeVehicle.hp = this.activeVehicle.maxHp;
    this.activeVehicle.isDestroyed = false;
    this.activeVehicle.mesh.visible = true;
    this.activeVehicle.speed = 0;
    this.activeVehicle.vx = 0;
    this.activeVehicle.vy = 0;
    this.activeVehicle.vz = 0;
    this.activeVehicle.steerVisual = 0;
    this.activeVehicle.pitchVisual = 0;
    this.activeVehicle.rollVisual = 0;
    this.activeVehicle.driftFactor = 0;
    this.activeVehicle.mesh.position.set(this.activeVehicle.x, this.activeVehicle.y, this.activeVehicle.z);
    this.activeVehicle.mesh.rotation.set(0, this.activeVehicle.angle, 0);
    this.showBanner('Taller Lima: vehículo reparado al 100%', 2.5);
    soundEngine.playPickup();
    this.pushHUD(true);
  }

  private saveGameAtProperty() {
    try {
      const save = {
        version: 1,
        px: this.px,
        pz: this.pz,
        health: this.health,
        armor: this.armor,
        stamina: this.stamina,
        nitro: this.nitro,
        money: this.money,
        bankMoney: this.bankMoney,
        score: this.score,
        kills: this.kills,
        missionsCompleted: this.missionsCompleted,
        missionIdCounter: this.missionIdCounter,
        missionProgress: this.mission ? {
          id: this.mission.id,
          missionKey: this.mission.missionKey ?? null,
          stageIndex: this.mission.stageIndex ?? 0,
          remainingTargets: this.mission.remainingTargets,
          legacy: this.mission.missionKey ? null : {
            title: this.mission.title,
            description: this.mission.description,
            type: this.mission.type,
            targetX: this.mission.targetX,
            targetZ: this.mission.targetZ,
            reward: this.mission.reward,
          },
        } : null,
        currentWeaponId: this.currentWeaponId,
        weapons: this.weapons.map((weapon) => ({ ...weapon })),
        ownedOutfits: [...this.ownedOutfits],
        character: { wardrobe: this.wardrobe.serialize(), body: this.body.serialize() },
        personalCar: (() => {
          const car = this.vehicles.find((vehicle) => vehicle.isPersonal);
          return car ? {
            x: car.x,
            z: car.z,
            angle: car.angle,
            hp: car.hp,
            isDestroyed: car.isDestroyed,
            damageZones: car.damageZones ?? [0, 0, 0, 0, 0, 0],
            glassStates: car.glassStates ?? {},
            detachedPartIds: car.detachedPartIds ?? [],
            isOnFire: car.isOnFire ?? false,
            criticalFireTimer: car.criticalFireTimer ?? 0,
            criticalExplosionDone: car.criticalExplosionDone ?? false,
          } : null;
        })(),
        weather: this.weather,
        timeOfDayHours: this.timeOfDayHours,
      };
      localStorage.setItem('nueva-lima-city-save-v1', JSON.stringify(save));
      this.showBanner('Propiedad: partida guardada correctamente.', 2.5);
      soundEngine.playPickup();
    } catch {
      this.showBanner('No se pudo guardar. Revisa el almacenamiento del navegador.', 3);
    }
  }

  private loadGameAtJato() {
    try {
      const raw = localStorage.getItem('nueva-lima-city-save-v1');
      if (!raw) {
        this.showBanner('JATO: todavía no tienes una partida guardada.', 2.5);
        return;
      }
      const save = JSON.parse(raw) as Record<string, unknown>;
      const numberValue = (key: string, fallback: number) =>
        typeof save[key] === 'number' && Number.isFinite(save[key]) ? save[key] as number : fallback;
      this.px = THREE.MathUtils.clamp(numberValue('px', 65), -900, HILLS_MAX_X - 12);
      this.pz = THREE.MathUtils.clamp(numberValue('pz', -595), -1078, 560);
      this.py = groundHeightAt(this.px, this.pz);
      this.pvx = this.pvy = this.pvz = 0;
      this.health = THREE.MathUtils.clamp(numberValue('health', this.maxHealth), 1, this.maxHealth);
      this.armor = THREE.MathUtils.clamp(numberValue('armor', 50), 0, this.maxArmor);
      this.stamina = THREE.MathUtils.clamp(numberValue('stamina', 100), 0, 100);
      this.nitro = THREE.MathUtils.clamp(numberValue('nitro', 100), 0, 100);
      this.money = Math.max(0, numberValue('money', 450));
      this.bankMoney = Math.max(0, numberValue('bankMoney', 1200));
      this.score = Math.max(0, numberValue('score', 0));
      this.kills = Math.max(0, numberValue('kills', 0));
      this.missionsCompleted = Math.max(0, numberValue('missionsCompleted', 0));
      this.missionIdCounter = Math.max(1, Math.floor(numberValue('missionIdCounter', 1)));

      // Restaurar la misión activa usando el catálogo actual para evitar datos incompatibles.
      this.clearMissionStageEnemies();
      this.clearMissionCompanions();
      this.mission = null;
      this.activeMissionDefinition = null;
      const savedMission = save.missionProgress && typeof save.missionProgress === 'object'
        ? save.missionProgress as Record<string, unknown>
        : null;
      if (savedMission) {
        const restoredId = typeof savedMission.id === 'number' && Number.isFinite(savedMission.id)
          ? Math.max(1, Math.floor(savedMission.id))
          : Math.max(1, this.missionIdCounter - 1);
        if (typeof savedMission.missionKey === 'string') {
          const definition = getMissionDefinition(savedMission.missionKey);
          const stageIndex = typeof savedMission.stageIndex === 'number' && Number.isFinite(savedMission.stageIndex)
            ? Math.floor(savedMission.stageIndex)
            : 0;
          const stage = definition?.stages[stageIndex];
          if (definition && stage) {
            this.activeMissionDefinition = definition;
            this.mission = {
              id: restoredId,
              missionKey: definition.id,
              title: definition.title,
              description: definition.description,
              type: stage.type,
              targetX: stage.targetX,
              targetZ: stage.targetZ,
              reward: stage.reward,
              remainingTargets: typeof savedMission.remainingTargets === 'number' && Number.isFinite(savedMission.remainingTargets)
                ? THREE.MathUtils.clamp(Math.floor(savedMission.remainingTargets), 0, stage.remainingTargets)
                : stage.remainingTargets,
              stageIndex,
              stageCount: definition.stages.length,
              stageTitle: stage.title,
            };
          }
        } else if (savedMission.legacy && typeof savedMission.legacy === 'object') {
          const legacy = savedMission.legacy as Record<string, unknown>;
          const validType = legacy.type === 'home' || legacy.type === 'courier' ||
            legacy.type === 'eliminate' || legacy.type === 'checkpoint';
          const validText = typeof legacy.title === 'string' && typeof legacy.description === 'string';
          const validNumbers = ['targetX', 'targetZ', 'reward'].every((key) =>
            typeof legacy[key] === 'number' && Number.isFinite(legacy[key])
          );
          if (validType && validText && validNumbers) {
            this.mission = {
              id: restoredId,
              title: legacy.title as string,
              description: legacy.description as string,
              type: legacy.type as MissionState['type'],
              targetX: legacy.targetX as number,
              targetZ: legacy.targetZ as number,
              reward: Math.max(0, legacy.reward as number),
              remainingTargets: typeof savedMission.remainingTargets === 'number' && Number.isFinite(savedMission.remainingTargets)
                ? THREE.MathUtils.clamp(Math.floor(savedMission.remainingTargets), 0, 20)
                : 0,
            };
          }
        }
      }
      // Las partidas antiguas o completadas sin misión pendiente continúan con la siguiente.
      if (!this.mission) this.spawnNextMission();

      // Restaurar armas con validación para aceptar partidas antiguas y datos parciales.
      if (Array.isArray(save.weapons)) {
        const restoredWeapons: WeaponState[] = [];
        for (const entry of save.weapons) {
          if (!entry || typeof entry !== 'object') continue;
          const weapon = entry as Record<string, unknown>;
          const id = weapon.id;
          if (typeof id !== 'string' || !Object.prototype.hasOwnProperty.call(WEAPONS_BY_ID, id)) continue;
          const spec = WEAPONS_BY_ID[id as WeaponId];
          const ammoInMag = typeof weapon.ammoInMag === 'number' && Number.isFinite(weapon.ammoInMag)
            ? Math.max(0, Math.min(spec.magSize, Math.floor(weapon.ammoInMag)))
            : 0;
          const reserveAmmo = typeof weapon.reserveAmmo === 'number' && Number.isFinite(weapon.reserveAmmo)
            ? Math.max(0, Math.min(9999, Math.floor(weapon.reserveAmmo)))
            : 0;
          restoredWeapons.push({ id: id as WeaponId, ammoInMag, reserveAmmo });
        }
        if (!restoredWeapons.some((w) => w.id === 'fists')) restoredWeapons.unshift({ id: 'fists', ammoInMag: 0, reserveAmmo: 0 });
        if (restoredWeapons.length > 1) this.weapons = restoredWeapons;
      }
      if (typeof save.currentWeaponId === 'string' &&
          Object.prototype.hasOwnProperty.call(WEAPONS_BY_ID, save.currentWeaponId)) {
        this.currentWeaponId = save.currentWeaponId as WeaponId;
        Object.entries(this.weaponMeshes).forEach(([id, mesh]) => {
          if (mesh) mesh.visible = id === this.currentWeaponId;
        });
      }
      if (save.character && typeof save.character === 'object') {
        const ch = save.character as { wardrobe?: unknown; body?: unknown };
        this.body.restore(ch.body);
        this.wardrobe.restore(ch.wardrobe);
        this.wardrobe.updateBodyMorph(this.body.morph());
      }
      if (Array.isArray(save.ownedOutfits)) {
        this.ownedOutfits = new Set(save.ownedOutfits.filter(
          (id): id is string => typeof id === 'string' && ['hoodie', 'jacket', 'shirt'].includes(id)
        ));
      }

      // Restaurar el vehículo personal incluso con partidas antiguas que no guardaban su estado.
      const personalCar = this.vehicles.find((vehicle) => vehicle.isPersonal);
      const savedPersonalCar = save.personalCar && typeof save.personalCar === 'object'
        ? save.personalCar as Record<string, unknown>
        : {};
      const personalCarNumber = (key: string, fallback: number) =>
        typeof savedPersonalCar[key] === 'number' && Number.isFinite(savedPersonalCar[key])
          ? savedPersonalCar[key] as number
          : fallback;
      if (personalCar) {
        personalCar.x = THREE.MathUtils.clamp(personalCarNumber('x', 86), -900, HILLS_MAX_X);
        personalCar.z = THREE.MathUtils.clamp(personalCarNumber('z', -621), -890, 560);
        personalCar.y = groundHeightAt(personalCar.x, personalCar.z);
        personalCar.angle = personalCarNumber('angle', Math.PI / 2);
        personalCar.hp = THREE.MathUtils.clamp(personalCarNumber('hp', personalCar.maxHp), 0, personalCar.maxHp);
        personalCar.damageZones = Array.isArray(savedPersonalCar.damageZones)
          ? savedPersonalCar.damageZones.slice(0, 6).map((value) => typeof value === 'number' ? THREE.MathUtils.clamp(value, 0, 1) : 0)
          : [0, 0, 0, 0, 0, 0];
        while (personalCar.damageZones.length < 6) personalCar.damageZones.push(0);
        personalCar.glassStates = savedPersonalCar.glassStates && typeof savedPersonalCar.glassStates === 'object'
          ? savedPersonalCar.glassStates as VehicleEntity['glassStates']
          : {};
        personalCar.detachedPartIds = [];
        personalCar.isOnFire = savedPersonalCar.isOnFire === true;
        personalCar.criticalFireTimer = personalCar.isOnFire
          ? THREE.MathUtils.clamp(personalCarNumber('criticalFireTimer', 4), 0, 4)
          : 0;
        personalCar.criticalExplosionDone = savedPersonalCar.criticalExplosionDone === true;
        personalCar.isDestroyed = savedPersonalCar.isDestroyed === true || personalCar.criticalExplosionDone;
        personalCar.speed = 0;
        this.applyVehicleZoneDeformation(personalCar);
        const glassStates = personalCar.glassStates ?? {};
        for (const [glassName, glassState] of Object.entries(glassStates)) {
          if (glassState === 1) this.damageVehicleGlassByName(personalCar, glassName, 1);
          else if (glassState === 2) this.damageVehicleGlassByName(personalCar, glassName, 2);
        }
        const detached = Array.isArray(savedPersonalCar.detachedPartIds)
          ? savedPersonalCar.detachedPartIds.filter((name): name is string => typeof name === 'string')
          : [];
        for (const partName of detached) this.detachVehiclePart(personalCar, partName, 0);
        if (personalCar.hp <= 0 && !personalCar.isDestroyed && !personalCar.isOnFire) {
          personalCar.isOnFire = true;
          personalCar.criticalFireTimer = 4;
        }
        personalCar.speed = 0;
        personalCar.vx = 0;
        personalCar.vz = 0;
        personalCar.mesh.position.set(personalCar.x, personalCar.y, personalCar.z);
        personalCar.mesh.rotation.y = personalCar.angle;
        personalCar.mesh.visible = !personalCar.isDestroyed;
        this.emptied.add(personalCar.id);
      }

      const savedWeather = save.weather;
      if (savedWeather === 'panza_de_burro' || savedWeather === 'garua_nocturna' || savedWeather === 'verano_costa_verde') this.weather = savedWeather;
      this.timeOfDayHours = THREE.MathUtils.clamp(numberValue('timeOfDayHours', 15), 0, 24);
      this.activeVehicle = null;
      this.configureMissionMarker();
      if (this.mission?.type === 'eliminate' && this.mission.remainingTargets > 0) this.spawnMissionStageEnemies();
      this.playerRig.group.visible = true;
      this.playerRig.group.position.set(this.px, this.py, this.pz);
      this.applyWeatherVisuals(this.weather);
      this.showBanner('JATO: partida cargada. ¡Bienvenido de vuelta!', 2.8);
      soundEngine.playPickup();
      this.pushHUD(true);
    } catch {
      this.showBanner('La partida guardada está dañada o no es compatible.', 3);
    }
  }

  private pushNotification(text: string, accent: 'info' | 'warning' | 'success' = 'info') {
    this.notifications.unshift({ id: this.nextNotifId++, text, accent, ttl: 4.0 });
    if (this.notifications.length > 3) {
      this.notifications.length = 3;
    }
  }

  private showBanner(msg: string, duration = 2.4) {
    this.bannerMessage = msg;
    this.bannerTimer = duration;
    this.pushNotification(msg, 'info');
  }

  // =========================================================
  // EVENTS
  // =========================================================
  private onKeyDown = (e: KeyboardEvent) => {
    this.keys[e.code] = true;
    if (e.code === 'F5') {
      e.preventDefault();
      if (!e.repeat) this.togglePerfOverlay();
      return;
    }
    if (!this.started || this.gameOver) return;
    if (this.marketMenuOpen && e.code !== 'Escape') { e.preventDefault(); return; }
    if (this.wardrobeOpen && e.code !== 'Escape' && e.code !== 'KeyO') { e.preventDefault(); return; }
    soundEngine.unlock();

    if (e.code === 'KeyT' && !e.repeat) this.beginBeamCharge();
    if (e.code === 'F8' && !e.repeat) {
      // Ver / ocultar el esqueleto del personaje (depuración).
      if (this.skeletonHelper) { this.scene.remove(this.skeletonHelper); this.skeletonHelper.dispose(); this.skeletonHelper = null; }
      else {
        const h = new THREE.SkeletonHelper(this.playerRig.group);
        const m = h.material as THREE.LineBasicMaterial;
        m.depthTest = false; m.depthWrite = false; m.color.set(0x38bdf8); m.linewidth = 2;
        h.renderOrder = 999;
        this.skeletonHelper = h;
        this.scene.add(h);
      }
    }
    if (e.code === 'F10' && !e.repeat) {
      e.preventDefault();
      const command = window.prompt('Comandos de Nueva Lima City: SALUD, ARMADURA, DINERO, REPARAR, GUARDAR, CARGAR');
      if (command) this.executeCheatCommand(command);
      return;
    }

    if (this.cinematicActive) {
      if ((e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') && !e.repeat) {
        e.preventDefault();
        this.skipCinematic();
      }
      return;
    }

    if ((e.code === 'KeyM' || e.code === 'KeyP') && !e.repeat) {
      e.preventDefault();
      this.setPauseMenuOpen(!this.pauseMenuOpen);
      return;
    }

    if (e.code === 'KeyU' && !e.repeat) {
      e.preventDefault();
      this.setSupplyMenuOpen(!this.supplyMenuOpen);
      return;
    }

    if (e.code === 'KeyO' && !e.repeat && !this.pauseMenuOpen && !this.supplyMenuOpen && !this.marketMenuOpen) {
      e.preventDefault();
      this.setWardrobeOpen(!this.wardrobeOpen);
      return;
    }

    if (e.code === 'Escape' && !e.repeat) {
      if (this.wardrobeOpen) {
        this.setWardrobeOpen(false);
        return;
      }
      if (this.pauseMenuOpen) {
        this.setPauseMenuOpen(false);
        return;
      }
      if (this.supplyMenuOpen) {
        this.setSupplyMenuOpen(false);
        return;
      }
      if (this.marketMenuOpen) {
        this.setMarketMenuOpen(false);
        return;
      }
      if (this.weaponWheelOpen) {
        this.setWeaponWheelOpen(false);
        return;
      }
      this.setPauseMenuOpen(true);
      return;
    }

    if (this.supplyMenuOpen || this.marketMenuOpen || this.pauseMenuOpen || this.wardrobeOpen || this.carjack) return;

    if (e.code === 'Tab') {
      e.preventDefault();
      if (!e.repeat) {
        this.setWeaponWheelOpen(true);
      }
      return;
    }

    if (e.code === 'KeyL') {
      this.toggleFreeCamera();
      return;
    }
    if (this.freeCamera) return;

    // Teclas libres para el equipo Iron Man; R y F se reservan para recarga y vehículos.
    if (e.code === 'KeyV' && !e.repeat) {
      e.preventDefault();
      this.toggleIronManSuit();
      return;
    }
    if (e.code === 'KeyB' && !e.repeat) {
      e.preventDefault();
      this.toggleIronManFlight();
      return;
    }

    if (e.code === 'Digit1') {
      const meleeOrder: WeaponId[] = ['fists', 'bat', 'crowbar'];
      const mi = meleeOrder.indexOf(this.currentWeaponId);
      this.selectWeapon(meleeOrder[mi < 0 ? 0 : (mi + 1) % meleeOrder.length]);
    } else if (e.code === 'KeyH') {
      this.selectWeapon('fists');
      this.showBanner('Guardas el arma · Puños', 1.4);
    } else if (e.code === 'Digit2') this.selectWeapon('pistol');
    else if (e.code === 'Digit3') this.selectWeapon('uzi');
    else if (e.code === 'Digit4') this.selectWeapon('shotgun');
    else if (e.code === 'Digit5') this.selectWeapon('rifle');
    else if (e.code === 'Digit6') this.selectWeapon('sniper');
    else if (e.code === 'Digit7') this.selectWeapon('rpg');
    else if (e.code === 'Digit8') {
      this.selectWeapon(this.currentWeaponId === 'grenade' ? 'molotov' : 'grenade');
    } else if (e.code === 'KeyR') this.startReload();
    else if (e.code === 'KeyF') {
      if (this.flyingAircraft) this.exitAircraft();
      else this.toggleVehicle();
    }
    else if (e.code === 'KeyQ') {
      if (this.currentWeaponId === 'fists' && !this.activeVehicle && !this.isSwimming) {
        if (!e.repeat) {
          this.meleeGuardHeld = true;
          this.meleeGuardTimer = 0;
          this.inCover = false;
        }
      } else this.toggleCover();
    }
    else if (e.code === 'KeyX') this.toggleShoulderSide();
    else if (e.code === 'KeyG') this.toggleSoftLock();
    else if (e.code === 'KeyZ' && !e.repeat && !this.activeVehicle) {
      const styles = ['ninja', 'wingchun', 'kickboxing'] as const;
      const labels = ['Ninja', 'Wing Chun', 'Kickboxing'] as const;
      const next = (styles.indexOf(this.meleeStyle) + 1) % styles.length;
      this.meleeStyle = styles[next];
      this.selectWeapon('fists');
      this.meleeCombo = 0;
      this.meleeComboTimer = 0;
      this.meleeKick = false;
      this.showBanner(`Estilo de combate: ${labels[next]}`, 1.8);
    }
    else if (e.code === 'KeyE') {
      if (this.flyingAircraft) return;
      if (this.activeVehicle && Math.hypot(this.activeVehicle.x - 130, this.activeVehicle.z + 300) > 24) this.triggerHorn();
      else this.interactInteriorOrDoor();
    } else if (e.code === 'KeyC' && !this.isSwimming) this.triggerDodgeRoll();
    else if (e.code === 'KeyV' && this.metroRide) {
      this.metroCameraMode = this.metroCameraMode === 'outside' ? 'inside' : 'outside';
      this.updateMetroCameraVisibility();
      this.showBanner(this.metroCameraMode === 'inside' ? 'Cámara interior del metro' : 'Cámara exterior del metro', 2.0);
    } else if (e.code === 'KeyV') {
      this.isAimToggle = !this.isAimToggle;
      this.isAiming = this.isAimToggle;
      if (this.isAiming) {
        this.weaponHudTimer = 3.8;
        this.trySoftLockOn();
      }
    } else if (e.code === 'KeyB') this.bribePolice();
    else if (e.code === 'Space' && !this.activeVehicle && !this.isSwimming) {
      if (this.playerCharacter === 'vigia' && !this.grounded) this.tryAttachSwing();
      else if (!e.repeat) this.triggerJumpOrClimb();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false;
    if (e.code === 'KeyQ') this.meleeGuardHeld = false;
    if (e.code === 'Space') this.releaseSwing();
    if (e.code === 'KeyT') this.releaseBeam();
    if (e.code === 'Tab') {
      e.preventDefault();
      this.setWeaponWheelOpen(false);
    }
  };

  private onMouseDown = (e: MouseEvent) => {
    if (!this.started || this.gameOver || this.weaponWheelOpen || this.supplyMenuOpen || this.marketMenuOpen || this.pauseMenuOpen || this.wardrobeOpen || this.cinematicActive) return;
    const target = e.target as HTMLElement;
    if (target !== this.renderer.domElement) return;
    soundEngine.unlock();

    // Try Pointer Lock for seamless 360° free aim (falls back cleanly if iframe blocks it)
    if (document.pointerLockElement !== this.renderer.domElement) {
      try {
        const res = this.renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch {
        // Fallback free-hover mouse look stays active
      }
    }

    if (this.freeCamera) {
      this.isDraggingCam = true;
      return;
    }

    if (e.button === 0) {
      if (this.playerCharacter === 'ironman' && this.ironManSuitProgress >= 0.75 && this.ironManSuitTarget >= 0.75) {
        this.ironManRepulsorActive = true;
        this.isDraggingCam = true;
        this.weaponHudTimer = 3.8;
        this.updateIronManRepulsor();
      } else {
        this.isMouseFiring = true;
        this.isDraggingCam = true;
        this.tryFireWeapon();
      }
    } else if (e.button === 2) {
      this.isAimToggle = false;
      const wasAiming = this.isAiming;
      this.isAiming = true;
      this.isDraggingCam = true;
      this.weaponHudTimer = 3.8;
      if (!wasAiming) {
        this.trySoftLockOn();
      }
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) {
      this.isMouseFiring = false;
      this.ironManRepulsorActive = false;
      if (this.ironManRepulsorBeam) this.ironManRepulsorBeam.visible = false;
    }
    if (e.button === 2) {
      this.isAimToggle = false;
      this.isAiming = false;
    }
    if (!this.isMouseFiring && !this.isAiming) {
      this.isDraggingCam = false;
    }
  };

  private onMouseMove = (e: MouseEvent) => {
    if (!this.started || this.gameOver || this.weaponWheelOpen || this.supplyMenuOpen || this.marketMenuOpen || this.pauseMenuOpen || this.wardrobeOpen || this.cinematicActive) return;
    this.lastCamInput = performance.now();
    const isSniperAim = this.isAiming && this.currentWeaponId === 'sniper';
    const sensitivity = isSniperAim ? 0.0014 : this.isAiming ? 0.0028 : 0.0048;
    const minPitch = this.freeCamera ? -1.45 : -1.3;
    const maxPitch = this.freeCamera ? 1.45 : 1.12;

    if (document.pointerLockElement === this.renderer.domElement) {
      this.camYaw -= e.movementX * sensitivity;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + e.movementY * sensitivity * 0.85, minPitch, maxPitch);
      this.edgeTurnDir = 0;
      return;
    }

    const onCanvas = e.target === this.renderer.domElement || this.isDraggingCam;
    if (!onCanvas) {
      this.lastMouseX = null;
      this.lastMouseY = null;
      this.edgeTurnDir = 0;
      return;
    }

    if (this.lastMouseX !== null && this.lastMouseY !== null) {
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      if (Math.abs(dx) < 120 && Math.abs(dy) < 120) {
        this.camYaw -= dx * sensitivity;
        this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * sensitivity * 0.85, minPitch, maxPitch);
      }
    }
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;

    // Gentle edge-of-screen rotation when pointer lock isn't engaged
    const w = window.innerWidth || 1;
    const normX = e.clientX / w;
    if (normX < 0.08) this.edgeTurnDir = 1 - normX / 0.08;
    else if (normX > 0.92) this.edgeTurnDir = -((normX - 0.92) / 0.08);
    else this.edgeTurnDir = 0;
  };

  private onWheel = (e: WheelEvent) => {
    if (!this.started || this.weaponWheelOpen || this.supplyMenuOpen || this.pauseMenuOpen || this.cinematicActive) return;
    const target = e.target as HTMLElement;
    if (target !== this.renderer.domElement) return;
    if (this.freeCamera) {
      this.freeCamFov = THREE.MathUtils.clamp(this.freeCamFov + e.deltaY * 0.025, 28, 92);
      return;
    }
    if (this.keys['ShiftLeft'] || this.keys['ShiftRight']) {
      this.camDist = THREE.MathUtils.clamp(this.camDist + e.deltaY * 0.01, 3.2, 16);
    } else {
      const idx = WEAPON_LIST.findIndex((w) => w.id === this.currentWeaponId);
      const nextIdx = (idx + (e.deltaY > 0 ? 1 : -1) + WEAPON_LIST.length) % WEAPON_LIST.length;
      this.selectWeapon(WEAPON_LIST[nextIdx].id);
    }
  };

  private onContextMenu = (e: MouseEvent) => {
    if (e.target === this.renderer.domElement) e.preventDefault();
  };

  private onResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.timeoutId);
    this.frameId = 0;
    this.timeoutId = 0;
    this.showBanner('Gráficos pausados · esperando recuperar WebGL', 3);
  };

  private onWindowBlur = () => {
    this.keys = {};
    this.isMouseFiring = false;
    this.ironManRepulsorActive = false;
    if (this.ironManRepulsorBeam) this.ironManRepulsorBeam.visible = false;
    this.isDraggingCam = false;
    this.isAiming = false;
    this.isAimToggle = false;
    this.lastMouseX = null;
    this.lastMouseY = null;
    this.edgeTurnDir = 0;
  };

  private onVisibilityChange = () => {
    if (document.hidden) this.onWindowBlur();
  };

  private onContextRestored = () => {
    if (!this.disposed) this.loop();
  };

  private bindEvents() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  // F5: panel de rendimiento (FPS, tiempo de fotograma, llamadas de dibujo, triángulos, GPU, calidad).
  private perfEl: HTMLDivElement | null = null;
  private perfAcc = 0;
  private perfFrames = 0;
  private perfWorst = 0;
  private gpuName = '';

  private togglePerfOverlay() {
    if (this.perfEl) {
      this.perfEl.remove();
      this.perfEl = null;
      return;
    }
    const el = document.createElement('div');
    el.style.cssText = 'position:fixed;top:8px;left:8px;z-index:99999;padding:8px 10px;border-radius:8px;background:rgba(8,10,18,.78);color:#9ef0b0;font:12px/1.45 Consolas,monospace;white-space:pre;pointer-events:none;border:1px solid rgba(158,240,176,.35)';
    document.body.appendChild(el);
    this.perfEl = el;
    if (!this.gpuName) {
      try {
        const gl = this.renderer.getContext();
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        this.gpuName = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '?');
      } catch { this.gpuName = '?'; }
    }
    this.perfAcc = 0; this.perfFrames = 0; this.perfWorst = 0;
    el.textContent = 'Midiendo...';
  }

  private updatePerfOverlay(dt: number) {
    if (!this.perfEl) return;
    this.perfAcc += dt;
    this.perfFrames++;
    this.perfWorst = Math.max(this.perfWorst, dt);
    if (this.perfAcc < 0.5) return;
    const fps = this.perfFrames / this.perfAcc;
    const info = this.renderer.info;
    const sectorStats = this.scene.userData.getCityStreamingStats?.();
    this.perfEl.style.color = fps >= 50 ? '#9ef0b0' : fps >= 30 ? '#ffe08a' : '#ff8a8a';
    this.perfEl.textContent =
      `FPS: ${fps.toFixed(0)}   (${(1000 / Math.max(fps, 0.1)).toFixed(1)} ms, peor ${(this.perfWorst * 1000).toFixed(0)} ms)\n` +
      `Llamadas: ${info.render.calls}   Triángulos: ${(info.render.triangles / 1000).toFixed(0)}k\n` +
      `Memoria GPU: ${info.memory.geometries} geom, ${info.memory.textures} tex\n` +
      (sectorStats ? `Ciudad: ${sectorStats.loadedSectors}/${sectorStats.totalSectors} sectores, ${sectorStats.loadedBuildings} edificios, ${sectorStats.activeBuildingColliders} colisiones, ${sectorStats.cachedMaterials} materiales\n` : '') +
      `Resolución: x${this.renderer.getPixelRatio().toFixed(2)}   Sombras: ${this.renderer.shadowMap.enabled ? 'sí' : 'no'}\n` +
      `GPU: ${this.isSoftwareGl ? '(SOFTWARE) ' : ''}${this.gpuName}\n` +
      `[F5] ocultar`;
    this.perfAcc = 0; this.perfFrames = 0; this.perfWorst = 0;
  }

  public dispose() {
    this.disposed = true;
    this.perfEl?.remove();
    this.perfEl = null;
    if (this.ironManRepulsorBeam) {
      this.scene.remove(this.ironManRepulsorBeam);
      this.ironManRepulsorBeam.geometry.dispose();
      (this.ironManRepulsorBeam.material as THREE.Material).dispose();
      this.ironManRepulsorBeam = null;
    }
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.timeoutId);
    this.frameId = 0;
    this.timeoutId = 0;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);
    this.timer.dispose();
    const cityStreamer = this.scene?.userData.citySectorStreamer as { dispose?: () => void } | undefined;
    cityStreamer?.dispose?.();
    this.particleMaterials.forEach((material) => material.dispose());
    this.particleMaterials.clear();
    this.renderer.dispose();
  }

  // =========================================================
  // PLAYER ACTIONS: JUMP/CLIMB, COVER, DODGE, VEHICLE, HORNS
  // =========================================================
  private triggerJumpOrClimb() {
    if (!this.grounded) return;
    this.inCover = false;
    const nearWall = COVER_WALLS.some(
      (cw) => Math.abs(this.px - cw.x) < cw.w / 2 + 1.2 && Math.abs(this.pz - cw.z) < cw.d / 2 + 1.2
    );
    this.pvy = (nearWall ? 10.6 : 8.4) * this.body.modifiers().jumpHeight;
    this.grounded = false;
    soundEngine.playJump();
  }

  private toggleCover() {
    if (this.activeVehicle || this.isSwimming) return;
    if (this.inCover) {
      this.inCover = false;
      this.pushHUD(true);
      return;
    }
    const nearWall = COVER_WALLS.some(
      (cw) => Math.abs(this.px - cw.x) < cw.w / 2 + 1.6 && Math.abs(this.pz - cw.z) < cw.d / 2 + 1.6
    );
    const nearVehicle = this.vehicles.some(
      (v) => !v.isDestroyed && Math.hypot(v.x - this.px, v.z - this.pz) < 3.8
    );
    if (nearWall || nearVehicle) {
      this.inCover = true;
      this.showBanner('En cobertura táctica (-75% daño recibido)', 1.5);
    } else {
      this.inCover = true;
      this.showBanner('Posición agachada táctica', 1.2);
    }
    this.pushHUD(true);
  }

  private triggerDodgeRoll() {
    const ninjaDodge = this.currentWeaponId === 'fists' && this.meleeStyle === 'ninja';
    const staminaCost = ninjaDodge ? 16 : 22;
    if (this.activeVehicle || this.isSwimming || this.dashCooldown > 0 || this.stamina < staminaCost) return;
    this.inCover = false;
    this.stamina -= staminaCost;
    this.dashTimer = ninjaDodge ? 0.32 : 0.28;
    this.dashCooldown = ninjaDodge ? 0.48 : 0.72;
    soundEngine.playDash();
    this.spawnParticles(this.px, this.py + 0.3, this.pz, 0xcbd5e1, 6);
  }

  private triggerHorn() {
    soundEngine.playHorn();
    this.vehicles.forEach((v) => {
      if (v === this.activeVehicle || v.isDestroyed) return;
      const dist = Math.hypot(v.x - this.px, v.z - this.pz);
      if (dist < 42) {
        v.aiTargetAngle += (Math.random() > 0.5 ? 1 : -1) * 0.65;
        v.speed = Math.min(v.maxSpeed * 0.75, v.speed + 8);
      }
    });
  }

  private toggleVehicle() {
    if (this.playerRagdoll) return;
    if (this.activeVehicle) {
      const v = this.activeVehicle;
      const exitX = v.x + Math.cos(v.angle) * (v.halfWidth + 1.15);
      const exitZ = v.z - Math.sin(v.angle) * (v.halfWidth + 1.15);
      const [safeX, safeZ] = this.resolveBuildingCollision(exitX, v.y, exitZ, 0.42, true);
      this.px = safeX;
      this.pz = safeZ;
      this.py = groundHeightAt(this.px, this.pz);
      this.pvx = 0;
      this.pvz = 0;
      this.pvy = 0;
      this.activeVehicle = null;
      this.releaseMissionCompanions(v);
      this.endRiderPose();
      this.playerRig.group.visible = true;
      this.camDist = 5.0;
      soundEngine.playEnterVehicle();
      this.pushHUD(true);
      return;
    }

    let nearest: VehicleEntity | null = null;
    let bestDist = 5.2;
    for (const v of this.vehicles) {
      if (v.isDestroyed) continue;
      const d = Math.hypot(v.x - this.px, v.z - this.pz);
      if (d < bestDist) {
        bestDist = d;
        nearest = v;
      }
    }

    if (nearest) {
      this.inCover = false;
      this.isSwimming = false;
      this.isAiming = false;
      this.isAimToggle = false;
      this.isMouseFiring = false;
      this.playerRig.bodyPivot.rotation.set(0, 0, 0);
      nearest.isPoliceChaser = false;
      nearest.speed = 0;
      nearest.vx = 0;
      nearest.vz = 0;
      this.carjack = {
        vehicle: nearest,
        time: 0,
        startX: this.px,
        startZ: this.pz,
        occupied: !this.emptied.has(nearest.id),
        ejected: false,
        door: createDoor(nearest),
      };
    }
  }

  /** Caminar a la puerta, abrirla, sacar al conductor y subir. */
  private updateCarjack(dt: number) {
    const job = this.carjack!;
    const v = job.vehicle;
    if (v.isDestroyed) {
      this.cancelCarjack();
      return;
    }
    job.time += dt;
    v.mesh.position.set(v.x, v.y, v.z);
    v.mesh.rotation.y = v.angle;
    const t = job.time;
    const lerp = THREE.MathUtils.lerp;
    const part = (from: number, to: number) => THREE.MathUtils.smoothstep(t, from, to);
    const rig = this.playerRig;
    // Lado del conductor
    const sideX = Math.cos(v.angle);
    const sideZ = -Math.sin(v.angle);
    const doorX = v.x + sideX * (v.halfWidth + 0.75);
    const doorZ = v.z + sideZ * (v.halfWidth + 0.75);

    const walk = part(0, 0.4);
    const climb = part(1.0, CARJACK_DURATION);
    this.px = lerp(lerp(job.startX, doorX, walk), v.x, climb);
    this.pz = lerp(lerp(job.startZ, doorZ, walk), v.z, climb);
    this.py = groundHeightAt(this.px, this.pz);
    this.pvx = 0;
    this.pvz = 0;
    this.pAngle = Math.atan2(-sideX, -sideZ);
    rig.group.position.set(this.px, this.py, this.pz);
    rig.group.rotation.y = this.pAngle;
    rig.bodyPivot.position.y = -0.45 * climb;
    rig.bodyPivot.rotation.x = 0.35 * climb;
    const stride = walk < 1 ? Math.sin(t * 22) * 0.7 : 0;
    rig.leftLegPivot.rotation.x = stride;
    rig.rightLegPivot.rotation.x = -stride;
    const pull = part(0.35, 0.55) - part(0.85, 1.05);
    rig.leftArmPivot.rotation.x = -1.5 * pull;
    rig.rightArmPivot.rotation.x = -1.5 * pull;
    if (job.door) job.door.rotation.y = -1.15 * (part(0.4, 0.65) - part(1.3, CARJACK_DURATION));

    if (job.occupied && !job.ejected && t >= 0.65) {
      job.ejected = true;
      this.emptied.add(v.id);
      let driver: EnemyEntity;
      const pulled = v.rider;
      if (pulled) {
        this.releaseRider(pulled, false);
        this.resetNpcRig(pulled);
        pulled.x = v.x + sideX * (v.halfWidth + 1.2); pulled.z = v.z + sideZ * (v.halfWidth + 1.2);
        pulled.y = groundHeightAt(pulled.x, pulled.z);
        pulled.mesh.position.set(pulled.x, pulled.y, pulled.z);
        pulled.mesh.rotation.set(0, pulled.angle, 0);
        driver = pulled;
      } else {
        driver = this.spawnEnemy('citizen', v.x + sideX * (v.halfWidth + 1.8), v.z + sideZ * (v.halfWidth + 1.8));
      }
      driver.vx = sideX * 9;
      driver.vz = sideZ * 9;
      driver.staggerTimer = 0.9;
      driver.alertScore = 100;
      driver.behaviorState = 'fleeing';
      soundEngine.playCollision(0.35);
      this.showBanner('¡Oye, mi carro!', 1.6);
    }
    if (t >= CARJACK_DURATION) this.enterVehicle(v);
  }

  private cancelCarjack() {
    if (!this.carjack) return;
    disposeDoor(this.carjack.door);
    this.carjack = null;
    const rig = this.playerRig;
    rig.bodyPivot.position.y = 0;
    rig.bodyPivot.rotation.set(0, 0, 0);
    for (const limb of [rig.leftArmPivot, rig.rightArmPivot, rig.leftLegPivot, rig.rightLegPivot]) limb.rotation.x = 0;
    this.resetJoints();
  }

  /** Los aliados de la misión viajan con Diego en lugar de quedarse corriendo por la carretera. */
  private boardMissionCompanions() {
    let boarded = 0;
    for (const companion of this.enemies) {
      if (!companion.isMissionCompanion || companion.companionMode === 'contact' || companion.isRidingWithPlayer) continue;
      companion.isRidingWithPlayer = true;
      companion.vx = 0;
      companion.vz = 0;
      companion.mesh.visible = false;
      boarded++;
    }
    return boarded;
  }

  /** Al bajar, los compañeros aparecen junto al vehículo y retoman el seguimiento a pie. */
  private releaseMissionCompanions(vehicle: VehicleEntity) {
    for (const companion of this.enemies) {
      if (!companion.isMissionCompanion || !companion.isRidingWithPlayer) continue;
      const slot = companion.companionSlot ?? 0;
      const side = slot % 2 === 0 ? -1 : 1;
      const row = Math.floor(slot / 2);
      const offsetX = Math.cos(vehicle.angle) * (vehicle.halfWidth + 1.8 + row * 1.1) * side;
      const offsetZ = -Math.sin(vehicle.angle) * (vehicle.halfWidth + 1.8 + row * 1.1) * side;
      const [safeX, safeZ] = this.resolveBuildingCollision(vehicle.x + offsetX, vehicle.y, vehicle.z + offsetZ, 0.48, true);
      companion.x = safeX;
      companion.z = safeZ;
      companion.y = groundHeightAt(safeX, safeZ);
      companion.homeX = safeX;
      companion.homeZ = safeZ;
      companion.vx = 0;
      companion.vz = 0;
      companion.angle = vehicle.angle;
      companion.isRidingWithPlayer = false;
      companion.mesh.position.set(safeX, companion.y, safeZ);
      companion.mesh.rotation.set(0, companion.angle, 0);
      companion.mesh.visible = true;
    }
  }

  private enterVehicle(v: VehicleEntity) {
    this.cancelCarjack();
    this.emptied.add(v.id);
    this.activeVehicle = v;
    v.chassisGroup.rotation.z = 0; v.rollVisual = 0;
    const boarded = this.boardMissionCompanions();
    this.playerRig.group.visible = v.type === 'moto' || v.type === 'delivery';
    this.setRiderHelmet(v.type === 'moto' || v.type === 'delivery');
    this.camDist = 7.8;
    soundEngine.playEnterVehicle();
    this.showBanner(boarded > 0 ? `Conduciendo: ${v.name} · ${boarded} acompañante(s) a bordo` : `Conduciendo: ${v.name}`, 2.4);
    if (v.type === 'police' && this.wanted < 2) {
      this.raiseWanted(2);
    }
    this.pushHUD(true);
  }

  // =========================================================
  // WEAPONS & BALLISTICS
  // =========================================================
  private startReload() {
    const spec = WEAPONS_BY_ID[this.currentWeaponId];
    const ws = this.weapons.find((w) => w.id === this.currentWeaponId);
    if (!ws || spec.magSize === 0 || this.isReloading) return;
    if (ws.ammoInMag >= spec.magSize || ws.reserveAmmo <= 0) return;
    this.isReloading = true;
    this.reloadTimer = spec.reloadTime;
    soundEngine.playReload();
  }


  private enterAircraft() {
    if (!this.controllableAircraft || this.activeVehicle || this.isSwimming) return;
    this.flyingAircraft = true;
    this.controllableAircraft.speed = 0;
    this.playerRig.group.visible = false;
    this.px = this.controllableAircraft.x;
    this.py = this.controllableAircraft.y;
    this.pz = this.controllableAircraft.z;
    this.camDist = 26;
    this.showBanner('Avión comercial · W acelera, S frena, A/D giran, Espacio asciende, Ctrl desciende, F baja', 4.5);
    this.pushHUD(true);
  }

  private exitAircraft() {
    if (!this.controllableAircraft) return;
    const plane = this.controllableAircraft;
    // Solo permitir bajar cuando el avión está detenido y sobre el suelo.
    if (plane.speed > 2 || plane.airborne || plane.y > 3.2) {
      this.showBanner('Aterriza y detén el avión antes de bajar.', 2.2);
      return;
    }
    this.flyingAircraft = false;
    plane.speed = 0;
    this.px = plane.x + Math.cos(plane.heading) * 5;
    this.pz = plane.z - Math.sin(plane.heading) * 5;
    this.py = groundHeightAt(this.px, this.pz);
    this.playerRig.group.visible = true;
    this.playerRig.group.position.set(this.px, this.py, this.pz);
    this.camDist = 5;
    this.showBanner('Has bajado del avión.', 1.8);
    this.pushHUD(true);
  }

  private updateAircraft(dt: number) {
    const plane = this.controllableAircraft;
    if (!plane) return;
    const throttle = (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0) - (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0);
    const steer = (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0) - (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0);
    const climb = (this.keys['Space'] ? 1 : 0) - (this.keys['ControlLeft'] || this.keys['ControlRight'] ? 1 : 0);
    stepAircraft(plane, { throttle, steer, climb }, dt);
    this.px = plane.x;
    this.py = plane.y;
    this.pz = plane.z;
    this.pAngle = plane.heading;
    this.camYaw = plane.heading + Math.PI;
    this.camDist = THREE.MathUtils.damp(this.camDist, 30, 2.5, dt);
    this.surfaceLabel = plane.airborne ? 'En vuelo' : 'Pista de aterrizaje';
    this.pushHUD(false);
  }

  private updateTowRecovery(dt: number) {
    if (this.towTargetId === null) return;
    this.towTimer = Math.max(0, this.towTimer - dt);
    const vehicle = this.vehicles.find((v) => v.id === this.towTargetId);
    if (!vehicle) { this.towTargetId = null; return; }
    if (this.towTimer <= 0) {
      const stored = this.vehicles.filter((v) => v.isDestroyed && v.x > 418 && v.x < 492 && v.z > -819 && v.z < -751).length;
      // Cinco columnas dentro del cercado; el vehículo nunca aparece sobre la avenida.
      vehicle.x = 425 + (stored % 5) * 14;
      vehicle.z = -757 - Math.floor(stored / 5) * 12.5;
      vehicle.y = groundHeightAt(vehicle.x, vehicle.z);
      vehicle.speed = vehicle.vx = vehicle.vy = vehicle.vz = 0;
      vehicle.mesh.position.set(vehicle.x, vehicle.y, vehicle.z);
      vehicle.mesh.rotation.y = vehicle.angle;
      vehicle.mesh.visible = true;
      this.towTargetId = null;
      this.showBanner('Grúa: vehículo trasladado al Deshuesadero Lima Norte.', 3);
      this.pushNotification('Vehículo destruido almacenado en el deshuesadero', 'success');
      this.pushHUD(true);
    }
  }

  private l2TrainDocked(sz: number): boolean {
    return Math.abs(this.world.metroUndergroundTrain.position.z - sz) < 70;
  }

  /** Entradas peatonales al metro subterráneo (calle ⇄ andén). Las escaleras quedan tapadas por la calle, así que se baja con [E]. */
  private metroEntranceAt(): { kind: 'down' | 'up' | 'wait'; label: string; tx: number; ty: number; tz: number; sz: number; line: 2 | 3; lift?: boolean } | null {
    if (this.activeVehicle || this.metroRide || this.flyingAircraft) return null;
    for (const sz of [-430, -320, 230]) {
      const central = sz === -320;
      // La entrada central usa la terminal grande construida en superficie,
      // no el antiguo punto (-337) que dejaba al jugador en una zona sin estación.
      const ez = central ? -279 : sz;
      const entranceX = central ? 201 : 172;
      const inCentralTransfer = central && this.py < -9 && this.px >= 138.5 && this.px <= 196 && this.pz > -309 && this.pz < -301;
      if (!inCentralTransfer && this.py > -3 && Math.hypot(this.px - entranceX, this.pz - ez) < 9) {
        return central
          ? { kind: 'down', label: 'Línea 2 · Estación Central', tx: 201, ty: -12.15, tz: -270, sz, line: 2 }
          : { kind: 'down', label: 'Línea 2', tx: 146, ty: -12.2, tz: sz + 8, sz, line: 2 };
      }
      if (!central && this.py < -9 && this.px >= 100 && this.px <= 150 && Math.abs(this.pz - sz) < 17) {
        if (this.l2TrainDocked(sz)) return null;
        if (this.px >= 140) return { kind: 'up', label: 'Línea 2', tx: 172, ty: groundHeightAt(172, ez), tz: ez, sz, line: 2 };
        return { kind: 'wait', label: 'Línea 2', tx: 0, ty: 0, tz: 0, sz, line: 2 };
      }
    }
    // Salida común de la terminal central: retorna al vestíbulo de la estación grande,
    // nunca a las coordenadas antiguas del parque.
    if (this.py < -9 && this.px >= 181 && this.px <= 209 && this.pz >= -286 && this.pz <= -238) {
      return { kind: 'up', label: 'Estación Central', tx: 201, ty: groundHeightAt(201, -279), tz: -279, sz: -320, line: 2 };
    }
    // Accesos L3 unificados: todas las estaciones serranas conectan la entrada
    // de superficie con el andén lateral, sin depender de la altura de la ladera.
    for (let i = 0; i < SIERRA_METRO_STATIONS.length; i++) {
      const st = SIERRA_METRO_STATIONS[i];
      const en = sierraEntrance(i);
      const platformX = st.x + 6.2;
      const platformZ = st.z + 12;
      if (this.py > -3 && Math.hypot(this.px - en.x, this.pz - en.z) < 9) {
        return {
          kind: 'down',
          label: 'Línea 3 · ' + st.name,
          tx: platformX, ty: -12.15, tz: platformZ, sz: i, line: 3,
        };
      }
      if (
        this.py < -9 &&
        Math.abs(this.px - platformX) < 7 &&
        Math.abs(this.pz - platformZ) < 8
      ) {
        return {
          kind: 'up',
          label: 'Línea 3 · ' + st.name,
          tx: en.x, ty: groundHeightAt(en.x, en.z), tz: en.z, sz: i, line: 3,
        };
      }
    }
    return null;
  }

  private interactInteriorOrDoor() {
    if (this.freeCamera || this.metroBoardingTimer > 0 || this.liftTimer > 0) return;
    if (this.seatedAt) { this.standFromSeat(); return; }

    if (this.insideInteriorId === 'cevicheria_muelle') {
      const counterX=-760+26*0.22, counterZ=-220-20*0.22;
      if (Math.hypot(this.px-counterX,this.pz-counterZ)<3.6) {
        this.setMarketMenuOpen(!this.marketMenuOpen,true);
        return;
      }
      const seats=(this.scene.userData.sittableSeats ?? []) as Array<{x:number;y:number;z:number;yaw:number;venueId:string;label:string}>;
      const seat=seats.filter(s=>s.venueId==='cevicheria_muelle').sort((a,b)=>Math.hypot(a.x-this.px,a.z-this.pz)-Math.hypot(b.x-this.px,b.z-this.pz))[0];
      if(seat && Math.hypot(seat.x-this.px,seat.z-this.pz)<2.5){this.sitOnSeat(seat);return;}
    }
    const mallShop = this.mallShopNear();
    if (mallShop) {
      this.setWardrobeOpen(true, mallShop.shop);
      return;
    }
    if (this.metroRide && this.metroRideLine === 'sierra') {
      const st = sierraMetroState(this.timer.getElapsed() - this.sierraPhase);
      if (st.station < 0) {
        this.showBanner('El tren está en marcha · espera la próxima estación', 1.8);
        return;
      }
      const station = SIERRA_METRO_STATIONS[st.station];
      this.metroRide = false;
      this.metroCameraMode = 'outside';
      this.updateMetroCameraVisibility();
      this.playerRig.group.visible = true;
      // Se baja al andén (no a la calle): desde ahí se camina a las escaleras o al pasillo de combinación.
      this.px = station.x + 5.8;
      this.pz = station.z + 12;
      this.py = -12.15;
      this.pvx = this.pvy = this.pvz = 0;
      this.showBanner('Estación ' + station.name + ' · Metro L3' + (st.station === 0 ? ' · Combinación con L2 por el pasillo oeste' : (sierraStationIsDeep(st.station) ? ' · Pasillo y escalera helicoidal al pabellón de superficie (o [E] ascensor rápido)' : ' · Escaleras al norte')), 3.5);
      this.pushHUD(true);
      return;
    }
    if (!this.activeVehicle && !this.metroRide) {
      // La salida L3 tiene prioridad sobre la detección de espera/embarque del tren.
      const l3State = sierraMetroState(this.timer.getElapsed() - this.sierraPhase);
      // La salida L3 ya no teletransporta: el jugador debe recorrer la escalera física
      // desde el andén hasta la superficie, incluso si el tren está detenido en otra estación.
      const idx = SIERRA_METRO_STATIONS.findIndex((st) =>
        this.py < -9 &&
        Math.abs(this.px - st.x) < 9.5 &&
        Math.abs(this.pz - st.z) < 17.5
      );
      if (idx >= 0) {
        const state = sierraMetroState(this.timer.getElapsed() - this.sierraPhase);
        if (state.station !== idx) {
          this.showBanner('Metro L3: el tren llega en ' + Math.ceil(sierraSecondsUntilDock(this.timer.getElapsed() - this.sierraPhase, idx)) + ' s', 2.4);
          return;
        }
        this.metroRideLine = 'sierra';
        this.metroBoardingStart.set(this.px, this.py, this.pz);
        this.metroBoardingTarget.set(this.world.sierraMetroTrain?.position.x ?? state.x, -9.75, this.world.sierraMetroTrain?.position.z ?? state.z);
        this.metroBoardingTimer = this.metroBoardingDuration;
        this.playerRig.group.visible = true;
        this.pvx = this.pvy = this.pvz = 0;
        this.showBanner('Metro L3 · Embarcando...', 1.4);
        this.pushHUD(true);
        return;
      }
    }
    if (this.metroRide) {
      const train = this.metroRideLine === 'elevated' ? this.world.metroTrain : this.world.metroUndergroundTrain;
      const towardNorth = train.position.z < -100;
      this.metroRide = false;
      this.metroCameraMode = 'outside';
      this.updateMetroCameraVisibility();
      this.playerRig.group.visible = true;
      this.px = this.metroRideLine === 'elevated' ? 260 : 140;
      this.pz = towardNorth ? 230 : -430;
      this.py = this.metroRideLine === 'elevated' ? groundHeightAt(this.px, this.pz) : -12.2; // L2: se baja al andén
      this.pvx = this.pvy = this.pvz = 0;
      this.showBanner((this.metroRideLine === 'elevated' ? 'Línea elevada' : 'Línea subterránea') + ' · Estación ' + (towardNorth ? 'Norte' : 'Sur'), 3.0);
      this.pushHUD(true);
      return;
    }
    if (!this.activeVehicle) {
      const ferryNotice = this.ferry.use(this.px, this.pz);
      if (ferryNotice) {
        this.pvx = this.pvy = this.pvz = 0;
        this.showBanner(ferryNotice, 2.4);
        this.pushHUD(true);
        return;
      }
      // Acceso en ambos sentidos entre la calle y cada andén elevado L1.
      const elevatedStationZ = [-430, -320, 230].find((z) =>
        Math.hypot(this.px - 302, this.pz - (z === -320 ? -337 : z)) < 8 && this.py > -3
      );
      if (elevatedStationZ !== undefined) {
        this.px = 276.5;
        this.py = 15.8;
        this.pz = elevatedStationZ;
        this.pvx = this.pvy = this.pvz = 0;
        this.showBanner('Metro L1 · Andén elevado. Acércate al tren y pulsa E para subir.', 3);
        this.pushHUD(true);
        return;
      }
      const elevatedExitZ = [-430, -320, 230].find((z) =>
        this.py > 13.5 &&
        this.px >= 276 && this.px <= 301 &&
        Math.abs(this.pz - (z === -320 ? -337 : z)) < 4
      );
      if (elevatedExitZ !== undefined) {
        const streetZ = elevatedExitZ === -320 ? -337 : elevatedExitZ;
        this.beginEntryTransition(
          new THREE.Vector3(this.px, this.py + 1.1, this.pz),
          { x: 302, y: groundHeightAt(302, streetZ), z: streetZ }
        );
        this.showBanner('Salida del Metro L1 · bajando a la calle', 2.2);
        return;
      }
      // El embarque L2 tiene prioridad sobre la salida de escaleras:
      // la franja x=140..150 pertenece al andén y antes se interpretaba como salida.
      const l2Stations = [-430, -320, 230];
      const l2PlatformZ = l2Stations.find((z) =>
        this.py < -9 && this.px >= 100 && this.px <= 150 &&
        !(z === -320 && this.px >= 138.5 && this.pz > -309 && this.pz < -301) &&
        Math.abs(this.pz - z) < 20 && this.l2TrainDocked(z)
      );
      if (l2PlatformZ !== undefined) {
        this.metroRideLine = 'underground';
        this.metroBoardingStart.set(this.px, this.py, this.pz);
        this.metroBoardingTarget.set(130, -12.2, l2PlatformZ);
        this.metroBoardingTimer = this.metroBoardingDuration;
        this.playerRig.group.visible = true;
        this.pvx = this.pvy = this.pvz = 0;
        this.showBanner('Metro subterráneo Línea 2 · Embarcando...', 1.4);
        this.pushHUD(true);
        return;
      }
      const entrance = this.metroEntranceAt();
      if (entrance) {
        if ((entrance.line === 2 || entrance.line === 3) && !entrance.lift) {
          this.showBanner('Usa las escaleras de la estación para subir o bajar; el recorrido es peatonal.', 2.2);
          return;
        }
        if (entrance.kind === 'wait') {
          this.showBanner('Metro L2 · espera el tren en el andén', 1.8);
          return;
        }
        if (entrance.lift) {
          this.liftFrom.set(this.px, this.py, this.pz);
          this.liftTo.set(entrance.tx, entrance.ty, entrance.tz);
          this.liftDur = Math.min(5, 1.2 + Math.abs(entrance.ty - this.py) * 0.035);
          this.liftTimer = this.liftDur;
          this.pvx = this.pvy = this.pvz = 0;
          this.showBanner(entrance.kind === 'down' ? 'Ascensor · bajando al andén...' : 'Ascensor · subiendo a la superficie...', Math.min(4, this.liftDur));
          return;
        }
        this.beginEntryTransition(
          new THREE.Vector3(this.px, this.py + 1.1, this.pz),
          { x: entrance.tx, y: entrance.ty, z: entrance.tz }
        );
        this.showBanner(entrance.kind === 'down' ? 'Acceso al Metro ' + entrance.label : 'Salida del Metro ' + entrance.label, 2.4);
        return;
      }
      const stationZs = [-430, -320, 230];
      const elevatedNear = this.py > 13.5 && stationZs.some((z) => Math.hypot(this.px - 260, this.pz - z) < 25);
      const undergroundNear = this.py < -9 && stationZs.some((z) => Math.abs(this.pz - z) < 20 && this.px >= 100 && this.px <= 150 && !(z === -320 && this.px >= 138.5 && this.pz > -309 && this.pz < -301) && this.l2TrainDocked(z));
      if (elevatedNear || undergroundNear) {
        this.metroRideLine = elevatedNear ? 'elevated' : 'underground';
        const stationZ = stationZs.reduce((best,z) =>
          Math.abs(z-this.pz) < Math.abs(best-this.pz) ? z : best, stationZs[0]);
        this.metroBoardingStart.set(this.px, this.py, this.pz);
        this.metroBoardingTarget.set(elevatedNear ? 260 : 130, elevatedNear ? 15.8 : -12.2, stationZ);
        this.metroBoardingTimer = this.metroBoardingDuration;
        this.playerRig.group.visible = true;
        this.pvx = this.pvy = this.pvz = 0;
        this.showBanner((elevatedNear ? 'Metro elevado Línea 1' : 'Metro subterráneo Línea 2') + ' · Embarcando...', 1.4);
        this.pushHUD(true);
        return;
      }
    }
    if (this.activeVehicle && Math.hypot(this.activeVehicle.x - 130, this.activeVehicle.z + 300) <= 24) {
      this.repairVehicleAtWorkshop();
      return;
    }
    if (this.activeVehicle) return;
    const destroyedVehicle = this.vehicles.find((v) => v.isDestroyed && Math.hypot(v.x - this.px, v.z - this.pz) < 5.5);
    if (destroyedVehicle) {
      this.towTargetId = destroyedVehicle.id;
      this.towTimer = 4.5;
      this.showBanner('Grúa solicitada · Trasladando vehículo al deshuesadero', 3.2);
      this.pushHUD(true);
      return;
    }
    if (this.controllableAircraft && Math.hypot(this.px - this.controllableAircraft.x, this.pz - this.controllableAircraft.z) < 13) {
      this.enterAircraft();
      return;
    }
    if (this.insideInteriorId === 'bodega_lucho') {
      this.setMarketMenuOpen(!this.marketMenuOpen);
      return;
    }
    for (const spot of this.world.interiorLootSpots) {
      if (spot.cooldown > 0) continue;
      if (Math.hypot(spot.x - this.px, spot.z - this.pz) < 2.6) {
        if (spot.kind === 'home') {
          this.health = this.maxHealth;
          this.stamina = 100;
          this.armor = Math.min(this.maxArmor, this.armor + 25);
          this.timeOfDayHours = (this.timeOfDayHours + 8) % 24;
          this.saveGameAtProperty();
          spot.cooldown = 6;
          soundEngine.playPickup();
          this.showBanner('Casa: descansaste 8 horas, recuperaste salud y guardaste la partida.', 3.2);
          this.pushNotification('Casa segura · Salud, resistencia y descanso restaurados', 'success');
        } else if (spot.kind === 'stash') {
          const deposited = this.money;
          this.bankMoney += deposited;
          this.money = 0;
          this.health = this.maxHealth;
          this.armor = Math.min(this.maxArmor, this.armor + 50);
          this.saveGameAtProperty();
          spot.cooldown = 8;
          soundEngine.playPickup();
          this.pushNotification(
            deposited > 0
              ? `JATO: partida guardada, S/ ${deposited} depositados y salud restaurada`
              : 'JATO: partida guardada, salud y chaleco restaurados',
            'success'
          );
        } else {
          const duration = spot.kind === 'vault' ? 8 : 5;
          this.activeRobbery = { spotId: spot.id, elapsed: 0, duration };
          this.showBanner(`Evento iniciado: ${spot.kind === 'vault' ? 'bóveda' : 'caja registradora'} · Mantente en la zona`, 2.4);
        }
        this.pushHUD(true);
        return;
      }
    }

    for (const door of this.world.interiorDoors) {
      const doorCenterX = door.hingeX + Math.cos(door.baseAngle) * (door.width * 0.5);
      const doorCenterZ = door.hingeZ - Math.sin(door.baseAngle) * (door.width * 0.5);
      if (Math.hypot(doorCenterX - this.px, doorCenterZ - this.pz) < 3.4) {
        door.isOpen = !door.isOpen;
        door.targetAngle = door.isOpen ? 1.48 : 0;
        soundEngine.playDoorCreak();
        if (door.isOpen) {
          this.beginEntryTransition(
            new THREE.Vector3(doorCenterX, this.py + 1.35, doorCenterZ)
          );
        }
        this.pushHUD(true);
        return;
      }
    }
    const bench = this.nearestSeat();
    if (bench) this.sitOnSeat(bench);
  }

  private trySoftLockOn() {
    if (!this.softLockEnabled || this.activeVehicle || this.freeCamera) return;
    const lookX = -Math.sin(this.camYaw) * Math.cos(this.camPitch);
    const lookY = -Math.sin(this.camPitch);
    const lookZ = -Math.cos(this.camYaw) * Math.cos(this.camPitch);

    let bestEnemy: EnemyEntity | null = null;
    let bestScore = 0.99;

    for (const e of this.enemies) {
      const dx = e.x - this.camera.position.x;
      const dy = e.y + 1.15 - this.camera.position.y;
      const dz = e.z - this.camera.position.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > 85 || dist < 1.5) continue;
      const dot = (dx * lookX + dy * lookY + dz * lookZ) / dist;
      if (dot > bestScore && this.hasLineOfSight(this.px, this.pz, e.x, e.z)) {
        bestScore = dot;
        bestEnemy = e;
      }
    }

    if (bestEnemy) {
      const shoulderOffset = (this.shoulderSide === 'right' ? 1 : -1) * 0.72;
      const rightX = Math.cos(this.camYaw);
      const rightZ = -Math.sin(this.camYaw);
      const originX = this.px + rightX * shoulderOffset;
      const originZ = this.pz + rightZ * shoulderOffset;
      const dx = bestEnemy.x - originX;
      const dz = bestEnemy.z - originZ;
      const horiz = Math.hypot(dx, dz) || 1;
      const dy = bestEnemy.y + 1.15 - (this.py + 1.48);

      this.camYaw = Math.atan2(-dx, -dz);
      this.camPitch = THREE.MathUtils.clamp(-Math.atan2(dy, horiz), -0.48, 0.95);
      soundEngine.playLockOn();
    }
  }

  private tryFireWeapon() {
    if (this.carjack || this.fireCooldown > 0 || this.isReloading || this.isSwimming || this.freeCamera || this.weaponWheelOpen || this.supplyMenuOpen || this.pauseMenuOpen || this.cinematicActive) return;
    const spec = WEAPONS_BY_ID[this.currentWeaponId];
    const ws = this.weapons.find((w) => w.id === this.currentWeaponId)!;
    this.weaponHudTimer = 3.8;

    if (this.activeVehicle && !spec.driveByAllowed) {
      const usable = (['uzi', 'pistol'] as WeaponId[]).find((id) => {
        const w = this.weapons.find((x) => x.id === id);
        return w && w.ammoInMag + w.reserveAmmo > 0;
      });
      if (usable) {
        this.selectWeapon(usable);
        this.showBanner(`Desde el vehículo: ${WEAPONS_BY_ID[usable].shortName}`, 1.6);
      }
      return;
    }

    if (spec.fireMode === 'melee') {
      const fistsNow = spec.id === 'fists';
      const style = this.meleeStyle;
      const comboMax = fistsNow && style !== 'kickboxing' ? 4 : 3;
      this.meleeCombo = this.meleeCombo >= comboMax ? 1 : this.meleeCombo + 1;
      const kick = fistsNow && style === 'kickboxing' && this.meleeCombo === 3;
      const heavy = kick || this.meleeCombo === comboMax;
      this.meleeKind = this.meleeCombo > 3 ? 2 : this.meleeCombo;
      this.meleeKick = kick;
      if (fistsNow) {
        this.fireCooldown = style === 'ninja' ? 0.19 : style === 'wingchun' ? 0.22 : kick ? 0.42 : 0.3;
        this.punchHand = this.punchHand === 1 ? 0 : 1;
        if (kick) this.punchHand = 1;
      } else {
        this.fireCooldown = 1 / spec.fireRate;
      }
      this.meleeSwingDur = !fistsNow ? 0.5
        : style === 'ninja' ? 0.25
        : style === 'wingchun' ? 0.27
        : kick ? 0.52 : 0.34;
      this.meleeSwingTimer = this.meleeSwingDur;
      soundEngine.playWeaponFire(spec.id);
      this.meleeComboTimer = fistsNow ? (style === 'kickboxing' ? 1.25 : 0.95) : 1.1;
      const meleeMul = Math.min(1.3, this.body.modifiers().meleeDamage);
      const styleMul = !fistsNow ? 1 : style === 'ninja' ? 0.88 : style === 'wingchun' ? 0.96 : 1.08;
      const range = spec.range + (kick ? 0.9 : fistsNow && style === 'ninja' ? 0.12 : 0);
      this.meleePending = {
        damage: spec.damage * meleeMul * styleMul * (heavy ? (kick ? 1.25 : 1.18) : 1),
        range, heavy, kick, style,
      };
      this.meleeHitTimer = this.meleeSwingDur * (kick ? 0.62 : fistsNow ? 0.36 : 0.42);
      // Imán de combate: gira hacia el enemigo más cercano frente a ti y ajusta el avance para no pasarse.
      let magnetDist = 99;
      {
        let best = -1, bestScore = 1e9;
        for (let i = 0; i < this.enemies.length; i++) {
          const en = this.enemies[i];
          if (en.hp <= 0 || !en.mesh.visible) continue;
          const dx = en.x - this.px, dz = en.z - this.pz;
          const d = Math.hypot(dx, dz);
          if (d > 3.8 || d < 0.01) continue;
          let da = Math.atan2(dx, dz) - this.pAngle;
          da = Math.atan2(Math.sin(da), Math.cos(da));
          if (Math.abs(da) > 1.05) continue;
          const score = d + Math.abs(da) * 1.4;
          if (score < bestScore) { bestScore = score; best = i; }
        }
        if (best >= 0) {
          const en = this.enemies[best];
          const dx = en.x - this.px, dz = en.z - this.pz;
          let da = Math.atan2(dx, dz) - this.pAngle;
          da = Math.atan2(Math.sin(da), Math.cos(da));
          this.pAngle += da * 0.85;
          magnetDist = Math.hypot(dx, dz);
        }
      }
      const lunge0 = !fistsNow ? (heavy ? 3.4 : 2.0)
        : kick ? 2.8
        : style === 'ninja' ? 2.15
        : style === 'wingchun' ? 1.65
        : heavy ? 2.3 : 1.8;
      const lunge = magnetDist < 1.3 ? lunge0 * 0.25 : magnetDist < 2.2 ? lunge0 * 0.7 : lunge0 * (magnetDist < 3.8 ? 1.25 : 1);
      this.pvx += Math.sin(this.pAngle) * lunge;
      this.pvz += Math.cos(this.pAngle) * lunge;
      return;
    }

    if (ws.ammoInMag <= 0) {
      this.startReload();
      return;
    }

    ws.ammoInMag--;
    this.fireCooldown = 1 / spec.fireRate;
    this.sprayHeat = Math.min(10, this.sprayHeat + 1);
    const heatMul = 1 + Math.min(this.sprayHeat, 8) * 0.11;
    this.recoilOffset = Math.min(0.42, this.recoilOffset + spec.recoilKick);
    if (!this.activeVehicle) {
      this.camPitch = THREE.MathUtils.clamp(this.camPitch - spec.recoilKick * (this.isAiming ? 0.045 : 0.07) * heatMul, -1.3, 1.12);
      // Desvío lateral aleatorio que crece al mantener el gatillo.
      this.camYaw += (Math.random() - 0.5) * spec.recoilKick * (this.isAiming ? 0.03 : 0.06) * heatMul;
    }
    this.fovPunch = Math.min(this.fovPunch, -Math.min(3.2, spec.recoilKick * 14));
    {
      const mf = this.playerRig.muzzleFlash;
      mf.scale.setScalar(0.75 + Math.random() * 0.8);
      mf.rotation.z = Math.random() * Math.PI * 2;
    }
    this.crosshairSpread = Math.min(26, this.crosshairSpread + spec.recoilKick * 95);
    this.camShake = Math.max(
      this.camShake,
      spec.id === 'rpg' ? 0.55 : spec.id === 'sniper' ? 0.36 : spec.id === 'shotgun' ? 0.28 : 0.08
    );
    this.muzzleFlashTimer = spec.fireMode === 'throw' ? 0 : 0.055;
    soundEngine.playWeaponFire(spec.id);

    const aimPoint = this.computeCrosshairAimPoint(spec.range);
    const aimYaw = this.camYaw + Math.PI;
    if (!this.activeVehicle) {
      this.pAngle = aimYaw;
    }

    const forwardX = Math.sin(aimYaw);
    const forwardZ = Math.cos(aimYaw);
    const shoulderSign = this.shoulderSide === 'right' ? 1 : -1;
    const rightX = Math.cos(this.camYaw) * shoulderSign;
    const rightZ = -Math.sin(this.camYaw) * shoulderSign;
    const muzzle = this.activeVehicle ? this.activeVehicle.halfWidth + 0.5 : 0.65;
    const spawnX = (this.activeVehicle ? this.activeVehicle.x : this.px) + forwardX * muzzle + rightX * (this.activeVehicle ? 0 : 0.22);
    const spawnY = (this.activeVehicle ? this.activeVehicle.y : this.py) + (this.activeVehicle ? 1.7 : this.inCover ? 0.96 : 1.38);
    const spawnZ = (this.activeVehicle ? this.activeVehicle.z : this.pz) + forwardZ * muzzle + rightZ * (this.activeVehicle ? 0 : 0.22);

    const baseDir = _vec3A.set(aimPoint.x - spawnX, aimPoint.y - spawnY, aimPoint.z - spawnZ).normalize();
    const baseYaw = Math.atan2(baseDir.x, baseDir.z);
    const basePitch = Math.asin(THREE.MathUtils.clamp(baseDir.y, -0.98, 0.98));
    // La escopeta conserva su abanico; el resto es casi exacto al apuntar
    const effectiveSpread = spec.spread * (spec.pellets > 1 ? (this.isAiming ? 0.36 : 1) : this.isAiming ? 0.075 : 0.38) * (1 + Math.min(this.sprayHeat, 10) * 0.05);

    if (spec.fireMode === 'throw') {
      const dirX = Math.sin(baseYaw) * Math.cos(basePitch);
      const dirY = Math.sin(basePitch);
      const dirZ = Math.cos(baseYaw) * Math.cos(basePitch);
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 24, 16),
        new THREE.MeshBasicMaterial({ color: spec.tracerColor })
      );
      mesh.position.set(spawnX, spawnY, spawnZ);
      this.scene.add(mesh);
      this.projectiles.push({
        mesh,
        x: spawnX,
        y: spawnY,
        z: spawnZ,
        vx: dirX * spec.projectileSpeed,
        vy: dirY * spec.projectileSpeed + 7.5,
        vz: dirZ * spec.projectileSpeed,
        damage: spec.damage,
        fromPlayer: true,
        isRocket: false,
        isThrowable: true,
        fuseTimer: 1.45,
        explosiveRadius: spec.explosiveRadius,
        life: 1.5,
      });
    } else {
      for (let i = 0; i < spec.pellets; i++) {
        const spreadYaw = (Math.random() - 0.5) * effectiveSpread;
        const spreadPitch = (Math.random() - 0.5) * effectiveSpread * 0.75;
        const yaw = baseYaw + spreadYaw;
        const pitch = basePitch + spreadPitch;
        const dirX = Math.sin(yaw) * Math.cos(pitch);
        const dirY = Math.sin(pitch);
        const dirZ = Math.cos(yaw) * Math.cos(pitch);

        const isRocket = spec.id === 'rpg';
        let tracerMat = this.tracerMats.get(spec.tracerColor);
        if (!tracerMat) { tracerMat = new THREE.MeshBasicMaterial({ color: spec.tracerColor }); this.tracerMats.set(spec.tracerColor, tracerMat); }
        const mesh = new THREE.Mesh(isRocket ? this.rocketGeo : this.tracerGeo, tracerMat);
        if (isRocket) {
          mesh.rotation.x = Math.PI / 2 - pitch;
          mesh.rotation.z = -yaw;
        } else {
          // Estela alargada en la dirección del disparo (más larga en armas rápidas).
          mesh.scale.z = spec.id === 'sniper' ? 4 : spec.id === 'shotgun' ? 0.9 : 2.2;
          mesh.lookAt(spawnX + dirX, spawnY + dirY, spawnZ + dirZ);
        }
        mesh.position.set(spawnX, spawnY, spawnZ);
        this.scene.add(mesh);

        this.projectiles.push({
          mesh,
          x: spawnX,
          y: spawnY,
          z: spawnZ,
          vx: dirX * spec.projectileSpeed,
          vy: dirY * spec.projectileSpeed,
          vz: dirZ * spec.projectileSpeed,
          damage: spec.damage,
          fromPlayer: true,
          isRocket,
          explosiveRadius: spec.explosiveRadius,
          life: spec.range / spec.projectileSpeed,
        });
      }
    }

    if (spec.fireMode !== 'throw') {
      this.spawnParticles(spawnX, spawnY, spawnZ, spec.tracerColor, spec.id === 'shotgun' ? 6 : 3);
      if (spec.id !== 'rpg') this.spawnCasing(spawnX - forwardX * 0.35, spawnY - 0.08, spawnZ - forwardZ * 0.35, rightX, rightZ, spec.id === 'shotgun' ? 0xdc2626 : 0xd4a017);
      // Contextual NPC panic/alert radius from gunfire sound
      for (const npc of this.enemies) {
        const dNpc = Math.hypot(npc.x - this.px, npc.z - this.pz);
        if (dNpc < 46) {
          if (npc.kind === 'citizen' || npc.kind === 'merchant') {
            npc.alertScore = Math.min(100, npc.alertScore + 60);
            npc.behaviorState = 'fleeing';
          } else if (npc.kind === 'gang' && dNpc < 28) {
            npc.alertScore = Math.min(100, npc.alertScore + 42);
            npc.behaviorState = npc.alertScore >= 55 ? 'hostile' : 'defensive';
          }
        }
      }
    }
    if (this.wanted === 0 && Math.random() < 0.35) {
      this.raiseWanted(1);
    }
    if (ws.ammoInMag === 0 && ws.reserveAmmo > 0) {
      this.startReload();
    }
  }

  private computeCrosshairAimPoint(maxRange: number): THREE.Vector3 {
    const camPos = this.camera.position;
    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);

    let bestT = maxRange;
    // Empezar a buscar por delante del jugador, nunca entre la cámara y él
    const minT = this.activeVehicle
      ? this.camDist + this.activeVehicle.halfWidth + 1
      : Math.max(1.6, Math.hypot(camPos.x - this.px, camPos.z - this.pz) + 0.6);

    // 1. Ray vs Enemy 1.80 m human hitboxes
    for (const e of this.enemies) {
      const ex = e.x - camPos.x;
      const ey = e.y + 1.05 - camPos.y;
      const ez = e.z - camPos.z;
      const proj = ex * camDir.x + ey * camDir.y + ez * camDir.z;
      if (proj < minT || proj > bestT) continue;
      const cx = camPos.x + camDir.x * proj;
      const cy = camPos.y + camDir.y * proj;
      const cz = camPos.z + camDir.z * proj;
      if (Math.hypot(cx - e.x, cz - e.z) < 0.72 && Math.abs(cy - (e.y + 1.05)) < 0.95) {
        bestT = proj;
      }
    }

    // 2. Ray vs Destructible Barrels
    for (const prop of this.world.props) {
      if (prop.hp <= 0) continue;
      const px = prop.x - camPos.x;
      const py = prop.y + 0.55 - camPos.y;
      const pz = prop.z - camPos.z;
      const proj = px * camDir.x + py * camDir.y + pz * camDir.z;
      if (proj < minT || proj > bestT) continue;
      const cx = camPos.x + camDir.x * proj;
      const cy = camPos.y + camDir.y * proj;
      const cz = camPos.z + camDir.z * proj;
      if (Math.hypot(cx - prop.x, cz - prop.z) < 0.65 && Math.abs(cy - (prop.y + 0.55)) < 0.75) {
        bestT = proj;
      }
    }

    // 3. Ray vs Vehicles
    for (const v of this.vehicles) {
      if (v === this.activeVehicle || v.isDestroyed) continue;
      const vx = v.x - camPos.x;
      const vy = v.y + 0.9 - camPos.y;
      const vz = v.z - camPos.z;
      const proj = vx * camDir.x + vy * camDir.y + vz * camDir.z;
      if (proj < minT || proj > bestT) continue;
      const cx = camPos.x + camDir.x * proj;
      const cy = camPos.y + camDir.y * proj;
      const cz = camPos.z + camDir.z * proj;
      if (Math.hypot(cx - v.x, cz - v.z) < v.halfWidth + 0.7 && Math.abs(cy - (v.y + 0.9)) < 1.3) {
        bestT = proj;
      }
    }

    // 4. March against Terrain, Buildings & World Colliders
    for (let t = minT; t <= bestT; t += 0.4) {
      const rx = camPos.x + camDir.x * t;
      const ry = camPos.y + camDir.y * t;
      const rz = camPos.z + camDir.z * t;
      if (ry <= groundHeightAt(rx, rz)) {
        bestT = t;
        break;
      }
      let hitSolid = false;
      for (const b of LIMA_BUILDINGS) {
        const baseY = b.baseY ?? 0;
        const footprintW = b.style === 'modern' ? b.w * 0.9 : b.w;
        const footprintD = b.style === 'modern' ? b.d * 0.9 : b.d;
        if (ry >= baseY && ry <= baseY + b.h && Math.abs(rx - b.x) < footprintW / 2 && Math.abs(rz - b.z) < footprintD / 2) {
          bestT = t;
          hitSolid = true;
          break;
        }
      }
      if (!hitSolid) {
        for (const wc of WORLD_COLLIDERS) {
          if (ry >= wc.y && ry <= wc.y + wc.h && Math.abs(rx - wc.x) < wc.w / 2 && Math.abs(rz - wc.z) < wc.d / 2) {
            bestT = t;
            hitSolid = true;
            break;
          }
        }
      }
      if (hitSolid) break;
    }

    return new THREE.Vector3(
      camPos.x + camDir.x * bestT,
      camPos.y + camDir.y * bestT,
      camPos.z + camDir.z * bestT
    );
  }

  private performMeleeStrike(
    damage: number,
    range: number,
    heavy = false,
    kick = false,
    style: 'ninja' | 'wingchun' | 'kickboxing' = this.meleeStyle
  ) {
    let hitAny = false;
    const fwdX = Math.sin(this.pAngle), fwdZ = Math.cos(this.pAngle);
    const hitReach = range + 0.65;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const dx = e.x - this.px, dz = e.z - this.pz;
      const dist = Math.hypot(dx, dz);
      const facing = dist > 0.001 ? (dx * fwdX + dz * fwdZ) / dist : 1;
      if (dist <= hitReach && facing > -0.08) {
        const kb = kick ? 13 : heavy ? (style === 'ninja' ? 9 : 11) : style === 'wingchun' ? 4.5 : 6;
        this.damageEnemy(i, damage, fwdX * kb, fwdZ * kb);
        hitAny = true;
        this.body.onMeleeHit();
        this.spawnParticles(e.x - fwdX * 0.25, e.y + 1.25, e.z - fwdZ * 0.25, kick || heavy ? 0xfff1a8 : 0xffffff, kick || heavy ? 12 : 6);
      }
    }
    for (const prop of this.world.props) {
      if (prop.hp <= 0) continue;
      const dx = prop.x - this.px, dz = prop.z - this.pz;
      const dist = Math.hypot(dx, dz);
      const facing = dist > 0.001 ? (dx * fwdX + dz * fwdZ) / dist : 1;
      if (dist <= hitReach && facing > -0.08) {
        this.damageProp(prop, damage);
        hitAny = true;
      }
    }
    if (hitAny) {
      soundEngine.playMeleeImpact();
      this.hitMarkerAlpha = 1;
      this.camShake = Math.max(this.camShake, kick ? 0.5 : heavy ? 0.44 : 0.22);
      // Pausa de impacto + golpe de FOV; el remate del combo entra en cámara lenta breve.
      this.hitStopTimer = Math.max(this.hitStopTimer, kick ? 0.12 : heavy ? 0.1 : 0.055);
      this.fovPunch = kick || heavy ? -5 : -2.5;
      if (heavy) this.finisherSlowTimer = Math.max(this.finisherSlowTimer, 0.45);
    }
  }

  private raiseWanted(targetStars: number) {
    if (targetStars > this.wanted) {
      this.wanted = Math.min(6, targetStars);
      this.wantedCooldown = 0;
      this.showBanner(getWantedTierLabel(this.wanted), 2.2);
    }
  }

  private clearPolicePursuit() {
    for (const unit of this.armoredPursuers) this.scene.remove(unit.mesh);
    this.armoredPursuers = [];
    if (this.activeSpikeStrip) { this.scene.remove(this.activeSpikeStrip.mesh); this.scene.remove(this.activeSpikeStrip.officer.mesh); }
    this.activeSpikeStrip = null;
    this.spikeStripTimer = 0;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (this.enemies[i].kind === 'police' || this.enemies[i].kind === 'suat') {
        this.scene.remove(this.enemies[i].mesh);
        this.enemies.splice(i, 1);
      }
    }
    this.vehicles.forEach((v) => {
      if (v.type === 'police') v.isPoliceChaser = false;
    });
  }

  // =========================================================
  // COLLISION & LINE OF SIGHT HELPERS
  // =========================================================
  // Rejilla espacial de colisionadores sólidos: cada consulta mira solo los de su celda (celdas de 16 m, margen 4 m).
  private solidGrid = new Map<number, typeof WORLD_COLLIDERS>();
  private solidGridCount = -1;
  private static readonly NO_COLLIDERS: typeof WORLD_COLLIDERS = [];
  private solidCollidersAt(x: number, z: number): typeof WORLD_COLLIDERS {
    if (this.solidGridCount !== WORLD_COLLIDERS.length) {
      this.solidGridCount = WORLD_COLLIDERS.length;
      this.solidGrid.clear();
      for (const c of WORLD_COLLIDERS) {
        const x0 = Math.floor((c.x - c.w / 2 - 4) / 16), x1 = Math.floor((c.x + c.w / 2 + 4) / 16);
        const z0 = Math.floor((c.z - c.d / 2 - 4) / 16), z1 = Math.floor((c.z + c.d / 2 + 4) / 16);
        for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
          const k = gx * 4096 + gz;
          const list = this.solidGrid.get(k);
          if (list) list.push(c); else this.solidGrid.set(k, [c]);
        }
      }
    }
    return this.solidGrid.get(Math.floor(x / 16) * 4096 + Math.floor(z / 16)) ?? NuevaLimaEngine.NO_COLLIDERS;
  }

  private resolveBuildingCollision(x: number, y: number, z: number, radius: number, isPlayerFoot = false): [number, number] {
    let nx = x;
    let nz = z;
    const entityHeight = 1.75;

    // No usar LIMA_BUILDINGS como colisión: en el mundo nuevo esa lista conserva
    // recetas del mapa antiguo que ya no tienen malla. Sus cajas producían edificios invisibles.
    // Los edificios actuales se colisionan exclusivamente mediante WORLD_COLLIDERS,
    // sincronizados con la carga y descarga de cada sector.

    // Walk-in interior perimeter walls (including transom lintels at y=2.55)
    for (const iw of INTERIOR_WALLS) {
      if (y >= iw.y + iw.h || y + entityHeight <= iw.y) continue;
      const hw = iw.w / 2 + radius;
      const hd = iw.d / 2 + radius;
      const dx = nx - iw.x;
      const dz = nz - iw.z;
      if (Math.abs(dx) < hw && Math.abs(dz) < hd) {
        const ox = hw - Math.abs(dx);
        const oz = hd - Math.abs(dz);
        if (ox < oz) nx += dx > 0 ? ox : -ox;
        else nz += dz > 0 ? oz : -oz;
      }
    }

    // World static colliders (stations, BRT barriers, Metro piers/entrances, roadworks, monuments, cranes, counters)
    for (const wc of this.solidCollidersAt(nx, nz)) {
      // La escalera se resuelve como una rampa continua en floorY; sus cajas visuales no deben bloquear al jugador.
      if (wc.tag.startsWith('torre_escalera_')) continue;
      if (y >= wc.y + wc.h - 0.15 || y + entityHeight <= wc.y) continue;
      const hw = wc.w / 2 + radius;
      const hd = wc.d / 2 + radius;
      const dx = nx - wc.x;
      const dz = nz - wc.z;
      if (Math.abs(dx) < hw && Math.abs(dz) < hd) {
        const ox = hw - Math.abs(dx);
        const oz = hd - Math.abs(dz);
        if (ox < oz) nx += dx > 0 ? ox : -ox;
        else nz += dz > 0 ? oz : -oz;
      }
    }

    // Physical swinging doors (auto-push open if player on foot bumps into them!)
    for (const door of this.world.interiorDoors) {
      if (door.isOpen || Math.abs(door.currentAngle) > 0.65) continue;
      const cx = door.hingeX + Math.cos(door.baseAngle) * (door.width * 0.5);
      const cz = door.hingeZ - Math.sin(door.baseAngle) * (door.width * 0.5);
      const isHorizontal = Math.abs(Math.sin(door.baseAngle)) < 0.5;
      const w = isHorizontal ? door.width : door.thickness;
      const d = isHorizontal ? door.thickness : door.width;
      const hw = w / 2 + radius;
      const hd = d / 2 + radius;
      const dx = nx - cx;
      const dz = nz - cz;
      if (Math.abs(dx) < hw && Math.abs(dz) < hd && y < door.height) {
        if (isPlayerFoot) {
          door.isOpen = true;
          door.targetAngle = 1.48;
          soundEngine.playDoorCreak();
        } else {
          const ox = hw - Math.abs(dx);
          const oz = hd - Math.abs(dz);
          if (ox < oz) nx += dx > 0 ? ox : -ox;
          else nz += dz > 0 ? oz : -oz;
        }
      }
    }

    // Low cover walls (step over cleanly if jumped higher than cw.y + cw.h)
    for (const cw of COVER_WALLS) {
      if (y >= cw.y + cw.h - 0.12) continue;
      const hw = cw.w / 2 + radius;
      const hd = cw.d / 2 + radius;
      const dx = nx - cw.x;
      const dz = nz - cw.z;
      if (Math.abs(dx) < hw && Math.abs(dz) < hd) {
        const ox = hw - Math.abs(dx);
        const oz = hd - Math.abs(dz);
        if (ox < oz) nx += dx > 0 ? ox : -ox;
        else nz += dz > 0 ? oz : -oz;
      }
    }
    return [THREE.MathUtils.clamp(nx, -900, HILLS_MAX_X - 12), THREE.MathUtils.clamp(nz, -1078, 560)];
  }

  private hasLineOfSight(ax: number, az: number, bx: number, bz: number): boolean {
    const steps = 8;
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const sx = ax + (bx - ax) * t;
      const sz = az + (bz - az) * t;
      for (const b of LIMA_BUILDINGS) {
        const footprintW = b.style === 'modern' ? b.w * 0.9 : b.w;
        const footprintD = b.style === 'modern' ? b.d * 0.9 : b.d;
        if (Math.abs(sx - b.x) < footprintW * 0.48 && Math.abs(sz - b.z) < footprintD * 0.48) {
          return false;
        }
      }
      for (const iw of INTERIOR_WALLS) {
        if (iw.y < 1.8 && Math.abs(sx - iw.x) < iw.w * 0.5 && Math.abs(sz - iw.z) < iw.d * 0.5) {
          return false;
        }
      }
      for (const wc of WORLD_COLLIDERS) {
        if (wc.h >= 1.8 && Math.abs(sx - wc.x) < wc.w * 0.48 && Math.abs(sz - wc.z) < wc.d * 0.48) {
          return false;
        }
      }
    }
    return true;
  }

  private triggerExplosion(x: number, y: number, z: number, radius: number, maxDamage: number) {
    soundEngine.playExplosion();
    this.camShake = Math.max(this.camShake, Math.min(1.25, 0.55 + radius * 0.045));
    this.spawnExplosionVisual(x, y, z, radius);
    // Capas de fuego, chispas y humo para que la detonación tenga volumen y duración.
    this.spawnParticles(x, y + 0.8, z, 0xff3b0a, 34);
    this.spawnParticles(x, y + 1.2, z, 0xff9f1c, 26);
    this.spawnParticles(x, y + 1.8, z, 0xffef9a, 18);
    this.spawnParticles(x, y + 1.4, z, 0x4b5563, 20);
    // Los civiles cercanos se asustan y huyen del estallido (no del jugador).
    for (const npc of this.enemies) {
      if (npc.kind !== 'citizen' && npc.kind !== 'merchant') continue;
      if (Math.hypot(npc.x - x, npc.z - z) > 70 + radius * 2) continue;
      npc.alertScore = 100; npc.behaviorState = 'fleeing';
      npc.fearX = x; npc.fearZ = z; npc.fearTimer = 7;
    }

    for (const v of this.vehicles) {
      if (v.isDestroyed) continue;
      const dx = v.x - x;
      const dz = v.z - z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.01 && dist < radius * 1.45) {
        const falloff = 1 - dist / (radius * 1.45);
        const impulse = 22 * falloff;
        v.vx += (dx / dist) * impulse;
        v.vz += (dz / dist) * impulse;
        if (dist < radius) this.damageVehicle(v, maxDamage * (1 - dist / radius), x, z);
      }
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const dist = Math.hypot(e.x - x, e.z - z);
      if (dist < radius) {
        const dmg = maxDamage * (1 - dist / radius);
        const pushX = ((e.x - x) / Math.max(1, dist)) * 28;
        const pushZ = ((e.z - z) / Math.max(1, dist)) * 28;
        this.damageEnemy(i, dmg, pushX, pushZ);
      }
    }

    for (const prop of this.world.props) {
      if (prop.hp <= 0) continue;
      const dist = Math.hypot(prop.x - x, prop.z - z);
      if (dist < radius) {
        this.damageProp(prop, maxDamage * 0.8);
      }
    }
  }

  private spawnExplosionVisual(x: number, y: number, z: number, radius: number) {
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(1, 24, 16),
      new THREE.MeshBasicMaterial({ color: 0xff6a00, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(1, 24, 16),
      new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.48, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide })
    );
    const shockwave = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.055, 8, 64),
      new THREE.MeshBasicMaterial({ color: 0xffe6a6, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    shockwave.rotation.x = Math.PI / 2;
    const dustRing = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.12, 7, 64),
      new THREE.MeshBasicMaterial({ color: 0xb6a28a, transparent: true, opacity: 0.7, depthWrite: false })
    );
    dustRing.rotation.x = Math.PI / 2;
    const floor = groundHeightAt(x, z) + 0.22;
    core.position.set(x, y + 1.2, z);
    shell.position.copy(core.position);
    shockwave.position.set(x, floor, z);
    dustRing.position.set(x, floor + 0.04, z);
    this.scene.add(core, shell, shockwave, dustRing);
    this.explosionVisuals.push({ core, shell, shockwave, dustRing, life: 1.35, maxLife: 1.35, radiusScale: THREE.MathUtils.clamp(radius / 12, 0.75, 1.8) });
    // Onda visible amplia, incluso en explosiones medianas.
    core.scale.setScalar(0.25);
    shell.scale.setScalar(0.35);
    shockwave.scale.set(0.45, 0.45, 0.45);
    dustRing.scale.set(0.5, 0.5, 0.5);
  }

  private updateExplosionVisuals(dt: number) {
    for (let i = this.explosionVisuals.length - 1; i >= 0; i--) {
      const fx = this.explosionVisuals[i];
      fx.life -= dt;
      const age = 1 - Math.max(0, fx.life) / fx.maxLife;
      const burst = Math.min(1, age * 5);
      const fade = Math.max(0, fx.life / fx.maxLife);
      const waveScale = 0.45 + age * 7.5 * fx.radiusScale;
      fx.core.scale.setScalar(0.25 + burst * (1.1 + age * 0.8));
      fx.shell.scale.setScalar(0.35 + burst * (1.7 + age * 1.2));
      fx.shockwave.scale.set(waveScale, waveScale, waveScale);
      const dustScale = 0.5 + age * 5.8 * fx.radiusScale;
      fx.dustRing.scale.set(dustScale, dustScale, dustScale);
      const coreMat = fx.core.material as THREE.MeshBasicMaterial;
      const shellMat = fx.shell.material as THREE.MeshBasicMaterial;
      const waveMat = fx.shockwave.material as THREE.MeshBasicMaterial;
      const dustMat = fx.dustRing.material as THREE.MeshBasicMaterial;
      coreMat.opacity = fade * (age < 0.18 ? 1 : 0.7);
      shellMat.opacity = fade * 0.48;
      waveMat.opacity = fade * 0.95;
      dustMat.opacity = fade * 0.62;
      if (fx.life <= 0) {
        for (const mesh of [fx.core, fx.shell, fx.shockwave, fx.dustRing]) {
          this.scene.remove(mesh);
          mesh.geometry.dispose();
          (mesh.material as THREE.Material).dispose();
        }
        this.explosionVisuals.splice(i, 1);
      }
    }
  }

  /** Decide la zona herida (cabeza, pecho, vientre, brazo, pierna) y arranca la reacción de dolor. */
  private startHitReaction(e: EnemyEntity, dmg: number, knockX: number, knockZ: number, h: number) {
    const sn = Math.sin(e.angle), cs = Math.cos(e.angle);
    const kl = Math.hypot(knockX, knockZ) || 1;
    const front = -((knockX / kl) * sn + (knockZ / kl) * cs);   // >0: el disparo llega de frente
    let lateral = 0;
    if (this.lastHitXZ) lateral = (this.lastHitXZ.x - e.x) * cs - (this.lastHitXZ.z - e.z) * sn;
    const leftSign = Math.sign(e.leftArm.position.x) || 1;
    let zone: NonNullable<EnemyEntity['hitReact']>['zone'];
    if (h >= 1.42) zone = 'head';
    else if (h < 0.78) zone = (lateral * leftSign >= 0 ? 'legL' : 'legR');
    else if (Math.abs(lateral) > 0.2 && h > 0.85) zone = lateral * leftSign >= 0 ? 'armL' : 'armR';
    else zone = h > 1.12 ? 'chest' : 'belly';
    const sev = Math.min(1, dmg / Math.max(10, e.hp + dmg));
    e.hitReact = { t: 0, dur: THREE.MathUtils.clamp(0.9 + sev * 1.6, 0.9, 2.2), zone, front, sev: Math.max(0.35, sev), seed: Math.random() * 6.28 };
    if (zone === 'legL' || zone === 'legR') { e.vx *= 0.35; e.vz *= 0.35; }
    soundEngine.playNpcPain(0.8 + (e.expressionSeed % 1) * 0.5);
    if (Math.random() < 0.65) this.say(e, ['¡Ay! ¡Me dieron!', '¡Ay, carajo!', '¡Me duele!', '¡No dispares!', '¡Auxilio, estoy herido!']);
  }

  /** Animación de dolor: gesto facial, manos a la herida, columna doblada, pierna que cede. */
  private applyHitReaction(e: EnemyEntity, dt: number) {
    const hr = e.hitReact;
    if (!hr) return;
    hr.t += dt;
    if (hr.t >= hr.dur) { e.hitReact = undefined; e.mouth.scale.x = 1; return; }
    const sm = (a: number, b: number, x: number) => { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    const w = sm(0, 0.07, hr.t) * (1 - sm(hr.dur * 0.55, hr.dur, hr.t));
    if (w <= 0.001) return;
    const armed = (e.kind === 'gang' || e.kind === 'police' || e.kind === 'suat') && e.behaviorState !== 'peaceful';
    const aw = armed ? w * 0.6 : w;
    const mix = (o: THREE.Object3D, axis: 'x' | 'y' | 'z', target: number, k = w) => { o.rotation[axis] = THREE.MathUtils.lerp(o.rotation[axis], target, k); };
    const sev = hr.sev;
    const tremble = Math.sin(hr.t * 38 + hr.seed) * 0.03 * w;
    const leftSign = Math.sign(e.leftArm.position.x) || 1;
    const clutchArm = (arm: THREE.Object3D, elbow: THREE.Object3D, wrist: THREE.Object3D | undefined, fingers: THREE.Object3D | undefined, pitch: number, bend: number, inward: number, k: number) => {
      const sx = Math.sign(arm.position.x) || 1;
      mix(arm, 'x', pitch, k); mix(elbow, 'x', bend, k); mix(arm, 'z', -sx * inward, k);
      if (wrist) mix(wrist, 'x', 0.25, k);
      if (fingers) mix(fingers, 'x', -0.9, k);
    };
    const lw = e.leftWrist, rw = e.rightWrist, lf = e.leftFingers, rf = e.rightFingers;
    const fwdBend = hr.front >= 0 ? 1 : -0.6;     // de frente te doblas; de espalda te arqueas
    const spine = e.spine, neck = e.neck;
    switch (hr.zone) {
      case 'head':
        clutchArm(e.leftArm, e.leftElbow, lw, lf, -2.35, -1.55, 0.28, aw);
        clutchArm(e.rightArm, e.rightElbow, rw, rf, -2.35, -1.55, 0.28, aw);
        if (spine) mix(spine, 'x', 0.25 * fwdBend);
        mix(e.headGroup, 'x', -0.45 * Math.max(0, hr.front) + 0.35 * Math.max(0, -hr.front) + tremble * 3);
        mix(e.headGroup, 'z', Math.sin(hr.seed) * 0.25);
        break;
      case 'chest':
      case 'belly':
        clutchArm(e.leftArm, e.leftElbow, lw, lf, -0.85, -2.0, 0.42, aw);
        clutchArm(e.rightArm, e.rightElbow, rw, rf, -0.85, -2.0, 0.42, aw);
        if (spine) { mix(spine, 'x', (hr.zone === 'belly' ? 0.75 : 0.5) * sev * 1.2 * fwdBend + tremble); mix(spine, 'y', Math.sin(hr.seed) * 0.15); }
        mix(e.headGroup, 'x', 0.35 * fwdBend);
        mix(e.leftKnee, 'x', 0.35 * sev, w * 0.8); mix(e.rightKnee, 'x', 0.35 * sev, w * 0.8);
        break;
      case 'armL':
      case 'armR': {
        const hurtLeft = hr.zone === 'armL';
        const hurt = hurtLeft ? e.leftArm : e.rightArm, hurtEl = hurtLeft ? e.leftElbow : e.rightElbow;
        const other = hurtLeft ? e.rightArm : e.leftArm, otherEl = hurtLeft ? e.rightElbow : e.leftElbow;
        mix(hurt, 'x', 0.35, aw); mix(hurtEl, 'x', -0.25, aw);
        clutchArm(other, otherEl, hurtLeft ? rw : lw, hurtLeft ? rf : lf, -0.95, -1.75, 0.75, aw);
        if (spine) { mix(spine, 'x', 0.32 * sev + 0.12); mix(spine, 'z', (hurtLeft ? 1 : -1) * leftSign * 0.18); }
        mix(e.headGroup, 'z', (hurtLeft ? 1 : -1) * leftSign * 0.22);
        break;
      }
      case 'legL':
      case 'legR': {
        const hurtLeft = hr.zone === 'legL';
        const hip = hurtLeft ? e.leftLeg : e.rightLeg, knee = hurtLeft ? e.leftKnee : e.rightKnee, ankle = hurtLeft ? e.leftAnkle : e.rightAnkle;
        mix(hip, 'x', -0.5); mix(knee, 'x', 1.1 * (0.6 + sev)); mix(ankle, 'x', -0.4);
        e.mesh.position.y -= 0.14 * w * (0.6 + sev);
        if (spine) mix(spine, 'x', 0.45 * sev + 0.25);
        clutchArm(e.leftArm, e.leftElbow, lw, lf, -0.55, -0.7, 0.05, aw);
        clutchArm(e.rightArm, e.rightElbow, rw, rf, -0.55, -0.7, 0.05, aw);
        mix(e.headGroup, 'x', 0.25);
        break;
      }
    }
    if (neck && spine) mix(neck, 'x', -spine.rotation.x * 0.6, w * 0.7);
    // Gesto de dolor: ojos entrecerrados, cejas fruncidas hacia el centro, boca abierta gritando
    e.eyes.forEach((eye) => { eye.scale.y = THREE.MathUtils.lerp(eye.scale.y, 0.16, w); });
    e.brows.forEach((brow, index) => { brow.rotation.z = THREE.MathUtils.lerp(brow.rotation.z, (index === 0 ? 1 : -1) * 0.55, w) });
    e.mouth.scale.y = THREE.MathUtils.lerp(e.mouth.scale.y, 2.4 + Math.sin(hr.t * 22) * 0.3, w);
    e.mouth.scale.x = THREE.MathUtils.lerp(e.mouth.scale.x, 1.25, w);
  }

  /** Frase de un NPC con voz del sistema (volumen por distancia; no pisa diálogos). */
  private say(e: EnemyEntity, lines: string[]) {
    const dist = Math.hypot(e.x - this.px, e.z - this.pz);
    if (dist > 34 || this.cinematicActive) return;
    const female = (e.id % 3) === 0 || e.kind === 'merchant' && e.id % 2 === 0;
    soundEngine.bark(lines[Math.floor(Math.random() * lines.length)], dist, e.id * 7 + (e.expressionSeed * 10 | 0), !female);
  }

  /** Barks según el estado: pánico, amenazas, policía, vendedores y charla. */
  private updateBarks(e: EnemyEntity, dt: number, dist: number) {
    e.barkCd = (e.barkCd ?? (3 + Math.random() * 8)) - dt;
    const prev = e.lastBehavior;
    e.lastBehavior = e.behaviorState;
    if (dist > 34 || e.isMissionCompanion) return;
    if (prev !== undefined && prev !== e.behaviorState) {
      if (e.behaviorState === 'fleeing' && (e.kind === 'citizen' || e.kind === 'merchant')) {
        this.say(e, ['¡Auxilio!', '¡Ay Dios mío!', '¡Llamen a la policía!', '¡Corran, corran!', '¡Socorro!', '¡Un loco!']);
        e.barkCd = 6 + Math.random() * 6;
      } else if (e.behaviorState === 'hostile' && e.kind === 'gang') {
        this.say(e, ['¡Te vas a morir, causa!', '¡Ya fuiste!', '¡Aquí no entras!', '¡Te voy a quebrar!']);
        e.barkCd = 5 + Math.random() * 5;
      } else if (e.behaviorState === 'hostile' && (e.kind === 'police' || e.kind === 'suat')) {
        this.say(e, ['¡Alto, policía!', '¡Suelte el arma!', '¡Manos arriba!', '¡Deténgase ahora!']);
        e.barkCd = 6 + Math.random() * 6;
      }
      return;
    }
    if (e.barkCd > 0) return;
    e.barkCd = 8 + Math.random() * 14;
    if (e.behaviorState === 'hostile' && e.kind === 'gang') this.say(e, ['¡Dispárale, dispárale!', '¡No se escapa!', '¡Ríndete, pues!']);
    else if (e.behaviorState === 'hostile' && (e.kind === 'police')) this.say(e, ['¡Alto ahí!', '¡Quédese quieto!', '¡Refuerzos, refuerzos!']);
    else if (e.kind === 'merchant' && e.behaviorState === 'peaceful' && dist < 20) this.say(e, ['¡Lleve, lleve, a un sol!', '¡Anticuchos calientitos!', '¡Pase, pase, joven!', '¡Barato, barato, caserito!', '¡Choclo con queso!']);
    else if (e.kind === 'citizen' && e.behaviorState === 'peaceful' && dist < 11 && Math.random() < 0.35) this.say(e, ['¿Qué tal, causa?', 'Todo bien, hermano.', 'Oe, ya me voy pues.', '¡Chévere!', 'Qué día, ¿no?']);
  }

  private thudAt(x: number, z: number, k: number) {
    const d = Math.hypot(x - this.px, z - this.pz);
    const g = Math.pow(Math.max(0, 1 - d / 60), 1.2) * k;
    if (g < 0.03) return;
    const pan = d > 0.5 ? THREE.MathUtils.clamp(((x - this.px) * this.listenerRight.x + (z - this.pz) * this.listenerRight.z) / d, -1, 1) * 0.8 : 0;
    this.soundscape.bodyThud(soundEngine.getBus(), g, pan);
  }

  /** Alimenta el paisaje sonoro: ambiente, motores, sirenas, helicóptero. */
  private updateSoundscape(dt: number) {
    if (!this.started) return;
    this.impactSoundCd -= dt;
    this.camera.updateMatrixWorld();
    const me = this.camera.matrixWorld.elements;
    const rl = Math.hypot(me[0], me[2]) || 1;
    this.listenerRight = { x: me[0] / rl, z: me[2] / rl };
    this.coastTimer -= dt;
    if (this.coastTimer <= 0) {
      this.coastTimer = 0.5;
      let w = 0, n = 0;
      for (const r of [18, 40, 75]) for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        n++;
        if (waterSurfaceAt(this.px + Math.cos(a) * r, this.pz + Math.sin(a) * r) !== null) w += (r === 18 ? 1.4 : r === 40 ? 1 : 0.6);
      }
      this.coastLevel = THREE.MathUtils.clamp(w / (n * 0.55), 0, 1);
    }
    const mapVehicle = (v: VehicleEntity) => ({
      x: v.x, z: v.z, vx: v.vx, vz: v.vz, speed: v.speed, maxSpeed: v.maxSpeed, type: v.type, id: v.id,
      siren: !!v.sirenLight && v.sirenLight.intensity > 0.5 && !v.isDestroyed,
    });
    const near: ReturnType<typeof mapVehicle>[] = [];
    for (const v of this.vehicles) {
      if (v.isDestroyed || Math.abs(v.x - this.px) > 180 || Math.abs(v.z - this.pz) > 180) continue;
      near.push(mapVehicle(v));
    }
    const av = this.activeVehicle && !this.activeVehicle.isDestroyed ? mapVehicle(this.activeVehicle) : null;
    const heli = this.helicopterGroup.visible ? { x: this.helicopterGroup.position.x, z: this.helicopterGroup.position.z } : null;
    this.soundscape.update(dt, {
      hour: this.timeOfDayHours,
      weather: this.weather,
      indoors: !!this.insideInteriorId,
      coast: this.coastLevel,
      density: THREE.MathUtils.clamp(trafficZoneFactor(this.px, this.pz) / 1.5, 0.12, 1),
      listener: { x: this.px, z: this.pz, rightX: this.listenerRight.x, rightZ: this.listenerRight.z },
      player: {
        vehicle: av,
        throttle: (this.keys['KeyW'] || this.keys['ArrowUp']) ? 1 : (this.keys['KeyS'] || this.keys['ArrowDown']) ? 0.5 : 0,
        boosting: !!(this.keys['ShiftLeft'] || this.keys['ShiftRight']) && this.nitro > 4,
      },
      vehicles: near,
      helicopter: heli,
    }, this.pauseMenuOpen ? null : soundEngine.getBus());
  }

  /** Atropellos: el jugador y el tráfico arrollan peatones (caja del vehículo, no un radio). */
  private resolveRoadkill() {
    const cars: VehicleEntity[] = [];
    for (const v of this.vehicles) {
      if (v.isDestroyed || !v.mesh.visible) continue;
      if (Math.abs(v.speed) < 4.5) continue;
      if (Math.abs(v.x - this.px) > 95 || Math.abs(v.z - this.pz) > 95) continue;
      cars.push(v);
    }
    if (!cars.length) return;
    // El jugador a pie también puede ser atropellado.
    if (!this.activeVehicle && !this.gameOver && this.runOverCooldown <= 0 && this.dashTimer <= 0) {
      for (const v of cars) {
        const dx = this.px - v.x, dz = this.pz - v.z;
        const sn = Math.sin(v.angle), cs = Math.cos(v.angle);
        const lz = dx * sn + dz * cs, lx = dx * cs - dz * sn;
        if (Math.abs(lz) > v.halfLength + 0.3 || Math.abs(lx) > v.halfWidth + 0.4) continue;
        if (this.py > v.y + 2.2) continue;
        const dirSign = v.speed >= 0 ? 1 : -1;
        if (lz * dirSign < -v.halfLength * 0.4) continue;
        const spd = Math.abs(v.speed);
        const side = Math.sign(lx) || 1;
        const kx = sn * dirSign * spd * 0.9 + cs * side * spd * 0.25;
        const kz = cs * dirSign * spd * 0.9 - sn * side * spd * 0.25;
        this.lastHitKick = { vx: kx, vz: kz };
        this.runOverCooldown = 1.2;
        this.pvx = kx * 0.8; this.pvz = kz * 0.8; this.pvy = 3 + spd * 0.18;
        this.camShake = Math.max(this.camShake, 0.6);
        this.damagePlayer(Math.min(120, spd * 4.2));
        if (!this.gameOver) this.showBanner('¡Te atropellaron!', 1.5);
        break;
      }
    }
    if (this.runOverCooldown > 0) this.runOverCooldown -= 1 / 60;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.isRidingWithPlayer || e.ridingBike || e.knock) continue;
      for (const v of cars) {
        const dx = e.x - v.x, dz = e.z - v.z;
        if (Math.abs(dx) > v.halfLength + 2 || Math.abs(dz) > v.halfLength + 2) continue;
        const sn = Math.sin(v.angle), cs = Math.cos(v.angle);
        const lz = dx * sn + dz * cs;       // a lo largo del coche
        const lx = dx * cs - dz * sn;       // lateral
        if (Math.abs(lz) > v.halfLength + 0.3 || Math.abs(lx) > v.halfWidth + 0.35) continue;
        // Solo atropella si el peatón está delante en el sentido de la marcha (o el coche lo barre de lado)
        const dirSign = v.speed >= 0 ? 1 : -1;
        if (lz * dirSign < -v.halfLength * 0.4) continue;
        const spd = Math.abs(v.speed);
        const mass = e.kind === 'gang' || e.kind === 'police' || e.kind === 'suat' ? 1.0 : 1.7;
        const fx = sn * dirSign, fz = cs * dirSign;
        const side = Math.sign(lx) || 1;
        const kx = fx * spd * 0.95 + cs * side * spd * 0.25;
        const kz = fz * spd * 0.95 - sn * side * spd * 0.25;
        this.damageEnemy(i, Math.min(160, spd * 6.5 * mass * (v === this.activeVehicle ? 1.1 : 0.9)), kx, kz, false, 0.75);
        if (v === this.activeVehicle) { this.camShake = Math.max(this.camShake, Math.min(0.5, spd * 0.02)); v.speed *= 0.93; }
        break;
      }
    }
  }

  private damageEnemy(index: number, dmg: number, knockX = 0, knockZ = 0, headshot = false, hitHeight?: number, fromBike = false) {
    const e = this.enemies[index];
    if (!e) return;
    let dropBike: VehicleEntity | undefined = e.knock?.bike;
    if (e.ridingBike) {
      // Un golpe o un balazo lo tumba de la moto.
      const bike = e.ridingBike;
      dropBike = bike;
      this.releaseRider(e, true, Math.abs(bike.speed));
      fromBike = true;
      knockX += bike.vx * 0.5; knockZ += bike.vz * 0.5;
    }
    e.remountBike = undefined;
    e.hp -= dmg;
    e.vx += knockX;
    e.vz += knockZ;
    e.hitFlash = 0.14;
    e.staggerTimer = 0.44;
    e.alertScore = 100;
    this.hitMarkerAlpha = 1;
    soundEngine.playHitMarker(headshot);

    if (e.kind === 'citizen' || e.kind === 'merchant') {
      e.behaviorState = 'fleeing';
      if (this.wanted < 1) this.raiseWanted(1);
    } else if (e.kind === 'gang') {
      e.behaviorState = 'hostile';
      // Alert nearby gang members within 18m
      for (const other of this.enemies) {
        if (other !== e && other.kind === 'gang' && Math.hypot(other.x - e.x, other.z - e.z) < 18) {
          other.alertScore = Math.max(other.alertScore, 75);
          other.behaviorState = 'hostile';
        }
      }
    }

    if (e.hp > 0 && dmg > 0) {
      if (fromBike) this.startRiderKnock(e, knockX, knockZ, dropBike);
      else if (!e.knock) this.startHitReaction(e, dmg, knockX, knockZ, hitHeight ?? (headshot ? 1.6 : 1.2));
    }
    this.lastHitXZ = null;
    if (e.hp <= 0) {
      if (Math.random() < 0.7) this.say(e, ['¡Aaay!', '¡No...!', '¡Me mataron!']);
      this.spawnParticles(e.x, e.y + 1.0, e.z, 0xf43f5e, 10);
      e.knock = undefined;
      if (!this.startNpcRagdoll(e, knockX, knockZ, headshot, hitHeight)) this.scene.remove(e.mesh);
      this.enemies.splice(index, 1);
      this.kills++;
      this.score += e.kind === 'suat' ? 300 : e.kind === 'gang' || e.kind === 'police' ? 150 : 25;
      this.money += e.kind === 'suat' ? 220 : e.kind === 'gang' || e.kind === 'police' ? 110 : 35;
      if (this.wanted < 6 && (e.kind === 'police' || e.kind === 'suat')) {
        this.raiseWanted(Math.min(6, this.wanted + 1));
      }
      if (e.kind === 'gang' && this.mission?.type === 'eliminate' && this.mission.remainingTargets > 0) {
        this.mission.remainingTargets = Math.max(0, this.mission.remainingTargets - 1);
        if (this.mission.remainingTargets === 0) {
          this.advanceMissionStage();
        }
      }
    }
  }

  /** El NPC abatido se convierte en ragdoll (fase activa estilo Euphoria + muñeco de trapo). */
  private npcRagdollRig(e: EnemyEntity): RagdollRig {
    return {
      root: e.mesh, leftArm: e.leftArm, rightArm: e.rightArm, leftElbow: e.leftElbow, rightElbow: e.rightElbow,
      leftWrist: e.leftWrist, rightWrist: e.rightWrist, leftLeg: e.leftLeg, rightLeg: e.rightLeg,
      leftKnee: e.leftKnee, rightKnee: e.rightKnee, leftAnkle: e.leftAnkle, rightAnkle: e.rightAnkle, head: e.headGroup,
    };
  }

  private startNpcRagdoll(e: EnemyEntity, knockX: number, knockZ: number, headshot: boolean, hitHeight?: number): boolean {
    if (!e.mesh.visible || e.isRidingWithPlayer || Math.hypot(e.x - this.px, e.z - this.pz) > 120) return false;
    const knock = Math.hypot(knockX, knockZ);
    const hit: RagdollHit = {
      vx: knockX * 0.9, vz: knockZ * 0.9,
      height: hitHeight ?? (headshot ? 1.62 : 1.2),
      lift: knock > 9 ? 2.5 + knock * 0.22 : 0,
      bodyVx: e.vx * 0.6, bodyVz: e.vz * 0.6,
    };
    e.mesh.visible = true;
    e.mesh.rotation.x = 0;
    const rd = new Ragdoll(this.npcRagdollRig(e), hit, groundHeightAt);
    rd.onImpact = (k) => this.thudAt(e.mesh.position.x, e.mesh.position.z, k);
    this.ragdolls.push({ rd, mesh: e.mesh, life: 16 });
    while (this.ragdolls.length > (this.isSoftwareGl ? 6 : 12)) {
      const old = this.ragdolls.shift();
      if (old) this.scene.remove(old.mesh);
    }
    return true;
  }

  /** Desprendimiento arcade de piezas de muñeco: sin sangre ni daño adicional al NPC. */
  private detachNpcToyPart(e: EnemyEntity, speed: number, fwdX: number, fwdZ: number) {
    const candidates: THREE.Object3D[] = [e.leftArm, e.rightArm, e.leftLeg, e.rightLeg, e.headGroup];
    const available = candidates.filter((part) => part.visible && !part.userData.toyPartDetached);
    if (!available.length || this.detachedNpcToyParts.length >= 24) return;
    const source = available[Math.floor(Math.random() * available.length)];
    source.updateWorldMatrix(true, true);
    const position = source.getWorldPosition(new THREE.Vector3());
    const quaternion = source.getWorldQuaternion(new THREE.Quaternion());
    const scale = source.getWorldScale(new THREE.Vector3());
    const piece = source.clone(true);
    source.visible = false;
    source.userData.toyPartDetached = true;
    this.scene.add(piece);
    piece.position.copy(position);
    piece.quaternion.copy(quaternion);
    piece.scale.copy(scale);
    const side = Math.random() < 0.5 ? -1 : 1;
    const kick = THREE.MathUtils.clamp((speed - 10) * 0.22, 1.2, 4.2);
    this.detachedNpcToyParts.push({
      mesh: piece,
      vx: e.vx + fwdX * kick + side * fwdZ * kick * 0.42,
      vy: 2.2 + Math.random() * 2.1,
      vz: e.vz + fwdZ * kick - side * fwdX * kick * 0.42,
      spin: side * (3 + Math.random() * 5),
      life: 5.5,
    });
  }

  /** Rebote ligero de las piezas de muñeco; reutiliza geometrías/materiales del NPC. */
  private updateDetachedNpcToyParts(dt: number) {
    for (let i = this.detachedNpcToyParts.length - 1; i >= 0; i--) {
      const part = this.detachedNpcToyParts[i];
      part.life -= dt;
      part.vy -= 15 * dt;
      part.mesh.position.x += part.vx * dt;
      part.mesh.position.y += part.vy * dt;
      part.mesh.position.z += part.vz * dt;
      part.mesh.rotation.x += part.spin * dt * 0.55;
      part.mesh.rotation.z += part.spin * dt * 0.38;
      const floor = groundHeightAt(part.mesh.position.x, part.mesh.position.z) + 0.07;
      if (part.mesh.position.y < floor) {
        part.mesh.position.y = floor;
        part.vy = Math.abs(part.vy) * 0.2;
        part.vx *= 0.68;
        part.vz *= 0.68;
        part.spin *= 0.56;
      }
      if (part.life <= 0) {
        this.scene.remove(part.mesh);
        this.detachedNpcToyParts.splice(i, 1);
      }
    }
  }

  private updateRagdolls(dt: number) {
    for (let i = this.ragdolls.length - 1; i >= 0; i--) {
      const r = this.ragdolls[i];
      const dx = r.mesh.position.x - this.px, dz = r.mesh.position.z - this.pz;
      if (dx * dx + dz * dz < 150 * 150) r.rd.update(dt);
      r.mesh.visible = dx * dx + dz * dz < 125 * 125;
      r.life -= dt * (r.rd.settled ? 1 : 0.25);
      if (r.life <= 0) {
        this.scene.remove(r.mesh);
        this.ragdolls.splice(i, 1);
      }
    }
    this.playerRagdoll?.update(dt);
  }

  private endRiderPose() {
    this.setRiderHelmet(false);
    const r = this.playerRig;
    r.weaponMount.visible = true;
    r.group.quaternion.identity();
    r.bodyPivot.rotation.set(0, 0, 0);
    r.bodyPivot.position.y = 0;
    r.leftArmPivot.rotation.z = 0; r.rightArmPivot.rotation.z = 0;
    r.headGroup.rotation.set(0, 0, 0);
    for (const f of [r.leftFingers, r.rightFingers]) if (f) f.rotation.x = -0.32;
  }

  private setRiderHelmet(on: boolean) {
    const h = this.playerRig.headGroup.getObjectByName('riderHelmet');
    if (h) h.visible = on;
  }

  /** Brazo/pierna de dos huesos hacia un punto del mundo (IK plana); pole = dirección del codo/rodilla. */
  private solveLimb(pivot: THREE.Object3D, mid: THREE.Object3D, endLen: number, target: THREE.Vector3, pole: THREE.Vector3, leg: boolean, dt: number) {
    const parent = pivot.parent!;
    const d = parent.worldToLocal(target.clone()).sub(pivot.position);
    const Lu = mid.position.length(), Lf = endLen;
    const r = THREE.MathUtils.clamp(d.length(), Math.abs(Lu - Lf) + 0.03, Lu + Lf - 0.004);
    const dh = d.normalize();
    const A = Math.acos(THREE.MathUtils.clamp((Lu * Lu + r * r - Lf * Lf) / (2 * Lu * r), -1, 1));
    const flex = Math.PI - Math.acos(THREE.MathUtils.clamp((Lu * Lu + Lf * Lf - r * r) / (2 * Lu * Lf), -1, 1));
    const n = pole.clone().addScaledVector(dh, -pole.dot(dh)).normalize();
    const u = dh.clone().multiplyScalar(Math.cos(A)).addScaledVector(n, Math.sin(A));
    const thz = Math.asin(THREE.MathUtils.clamp(u.x, -1, 1));
    const thx = Math.atan2(-u.z, -u.y);
    pivot.rotation.x = THREE.MathUtils.damp(pivot.rotation.x, thx, 22, dt);
    pivot.rotation.z = THREE.MathUtils.damp(pivot.rotation.z, thz, 22, dt);
    mid.rotation.x = THREE.MathUtils.damp(mid.rotation.x, leg ? flex : -flex, 22, dt);
  }

  /** Piloto sentado en la moto: torso inclinado, manos en los puños y pies en los estribos (IK). */
  private poseRiderOnBike(v: VehicleEntity, dt: number, steer: number, throttle: number) {
    const r = this.playerRig;
    this.playerRig.group.visible = true;
    r.weaponMount.visible = false;
    this.poseRiderRig(v, {
      group: r.group, body: r.bodyPivot, bodyY0: 0, head: r.headGroup,
      lArm: r.leftArmPivot, rArm: r.rightArmPivot, lArmPos: r.leftArmPivot, rArmPos: r.rightArmPivot,
      lElbow: r.leftElbow, rElbow: r.rightElbow, lWrist: r.leftWrist, rWrist: r.rightWrist,
      lLeg: r.leftLegPivot, rLeg: r.rightLegPivot, lKnee: r.leftKnee, rKnee: r.rightKnee,
      lAnkle: r.leftAnkle, rAnkle: r.rightAnkle, lFingers: r.leftFingers, rFingers: r.rightFingers,
    }, dt, steer, throttle);
  }

  /** Rig genérico (jugador o NPC) sentado en una moto con IK de brazos y piernas. */
  private poseRiderRig(v: VehicleEntity, r: RiderRig, dt: number, steer: number, throttle: number) {
    const rider = v.chassisGroup.userData.rider as { gripA: THREE.Object3D; gripB: THREE.Object3D; pegA: THREE.Object3D; pegB: THREE.Object3D; seat: THREE.Object3D } | undefined;
    if (!rider) return;
    const spd = Math.abs(v.speed) / Math.max(1, v.maxSpeed);
    const lean = 0.34 + spd * 0.3;
    const bp = r.body;
    bp.position.y = THREE.MathUtils.damp(bp.position.y, r.bodyY0 - 0.12, 12, dt);
    bp.rotation.x = THREE.MathUtils.damp(bp.rotation.x, lean, 8, dt);
    bp.rotation.z = THREE.MathUtils.damp(bp.rotation.z, -steer * 0.1, 6, dt);
    bp.rotation.y = THREE.MathUtils.damp(bp.rotation.y, steer * 0.08, 8, dt);
    r.head.rotation.x = THREE.MathUtils.damp(r.head.rotation.x, -lean * 0.8, 8, dt);
    r.head.rotation.y = THREE.MathUtils.damp(r.head.rotation.y, steer * 0.25, 6, dt);
    // El rig gira con el chasis; la cadera se ancla al asiento
    v.chassisGroup.updateMatrixWorld(true);
    const chassisQ = v.chassisGroup.getWorldQuaternion(new THREE.Quaternion());
    r.group.quaternion.copy(chassisQ);
    r.group.updateMatrixWorld(true);
    const seatW = rider.seat.getWorldPosition(new THREE.Vector3());
    const hipW = r.lLeg.getWorldPosition(new THREE.Vector3()).add(r.rLeg.getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5);
    r.group.position.add(seatW.sub(hipW));
    r.group.updateMatrixWorld(true);
    // Manos y pies sobre sus puntos (el lado se decide por la posición x del pivote)
    const pick = (a: THREE.Object3D, b: THREE.Object3D, pivot: THREE.Object3D) => (pivot.position.x >= 0 ? a : b).getWorldPosition(new THREE.Vector3());
    const sides: Array<{ arm: THREE.Object3D; armPos: THREE.Object3D; elbow: THREE.Object3D; wrist?: THREE.Object3D; leg: THREE.Object3D; knee: THREE.Object3D; ankle: THREE.Object3D }> = [
      { arm: r.lArm, armPos: r.lArmPos, elbow: r.lElbow, wrist: r.lWrist, leg: r.lLeg, knee: r.lKnee, ankle: r.lAnkle },
      { arm: r.rArm, armPos: r.rArmPos, elbow: r.rElbow, wrist: r.rWrist, leg: r.rLeg, knee: r.rKnee, ankle: r.rAnkle },
    ];
    for (const { arm, armPos, elbow, wrist, leg, knee, ankle } of sides) {
      const sx = Math.sign(armPos.position.x) || 1;
      const forearm = (wrist ? wrist.position.length() : 0.29) + 0.045;
      this.solveLimb(arm, elbow, forearm, pick(rider.gripA, rider.gripB, armPos), new THREE.Vector3(sx * 0.55, -0.85, -0.25), false, dt);
      const ankleTarget = pick(rider.pegA, rider.pegB, leg);
      const up = new THREE.Vector3(0, 0.1, -0.02).applyQuaternion(chassisQ);
      this.solveLimb(leg, knee, ankle.position.length(), ankleTarget.add(up), new THREE.Vector3(sx * 0.18, 0.05, 1), true, dt);
      ankle.rotation.x = THREE.MathUtils.damp(ankle.rotation.x, -(leg.rotation.x + knee.rotation.x) + 0.08, 14, dt);
    }
    for (const f of [r.lFingers, r.rFingers]) if (f) f.rotation.x = THREE.MathUtils.damp(f.rotation.x, -1.25, 10, dt);
    void throttle;
    r.group.updateMatrixWorld(true);
  }

  /** El motociclista sale despedido; la moto cae de lado. Se levanta solo tras unos segundos. */
  /** Inicia un vuelco: el vehículo gira sobre su eje largo y cae de costado o sobre el techo. */
  private startFlip(v: VehicleEntity, dir: number, energy: number) {
    if (v.flip || v.isDestroyed || this.isTwoWheeler(v) || v.type === 'metropolitano') return;
    const e = THREE.MathUtils.clamp(energy, 0.35, 1.3);
    const target = e < 0.55 ? Math.PI / 2 : e < 0.95 ? Math.PI : Math.PI * 3;
    v.flip = { state: 'air', t: 0, dur: 0.7 + 0.32 * (target / Math.PI), from: 0, to: dir * target, hop: 0.8 + e * 1.5 };
    v.flipTimer = 0;
    this.camShake = Math.max(this.camShake, 0.8);
    soundEngine.playCollision(1);
    if (v === this.activeVehicle) {
      this.damagePlayer(5 + e * 9);
      this.showBanner('¡Volcaste!', 1.6);
    }
    this.spawnParticles(v.x, v.y + 0.5, v.z, 0xfacc15, 10);
  }

  private rightVehicle(v: VehicleEntity) {
    if (!v.flip || v.flip.state !== 'down') return;
    let cur = v.flip.to;
    cur = Math.atan2(Math.sin(cur), Math.cos(cur));
    v.flip = { state: 'righting', t: 0, dur: 0.9, from: cur, to: 0, hop: 0.9 };
  }

  private updateVehicleFlips(dt: number) {
    for (const v of this.vehicles) {
      const f = v.flip;
      if (!f) continue;
      f.t += dt;
      const k = THREE.MathUtils.clamp(f.t / f.dur, 0, 1);
      const ease = f.state === 'air' ? 1 - Math.pow(1 - k, 2.2) : f.state === 'righting' ? k * k * (3 - 2 * k) : 1;
      const roll = f.state === 'down' ? f.to : f.from + (f.to - f.from) * ease;
      const hop = f.state === 'down' ? 0 : f.hop * Math.sin(Math.PI * k) * (f.state === 'air' ? 1 : 0.45);
      if (f.state !== 'righting') {
        // Desliza mientras vuelca y se frena al quedar tumbado
        const fr = Math.exp(-(f.state === 'air' ? 0.5 : 3.2) * dt);
        v.vx *= fr; v.vz *= fr; v.speed *= fr;
        const nx0 = v.x + v.vx * dt, nz0 = v.z + v.vz * dt;
        const [rx, rz] = this.resolveBuildingCollision(nx0, v.y, nz0, v.halfWidth + 0.3);
        v.x = rx; v.z = rz;
      } else { v.vx = v.vz = v.speed = 0; }
      v.y = vehicleGroundAt(v.x, v.z);
      // Todo el vehículo (carrocería y ruedas) gira sobre su eje largo alrededor de su centro.
      const cy = 0.72;
      const s = Math.sin(roll), c = Math.cos(roll);
      const sideLift = Math.max(0, v.halfWidth - cy) * s * s;
      const lx = cy * s;
      v.mesh.rotation.order = 'YXZ';
      v.mesh.rotation.set(0, v.angle, roll);
      v.mesh.position.set(v.x + lx * Math.cos(v.angle), v.y + cy * (1 - c) + sideLift + hop, v.z - lx * Math.sin(v.angle));
      v.chassisGroup.rotation.z = 0;
      v.chassisGroup.rotation.x = 0;
      if (k >= 1) {
        if (f.state === 'air') {
          f.state = 'down'; f.t = 0; f.dur = 1;
          f.to = Math.atan2(Math.sin(f.to), Math.cos(f.to));
          const d = Math.hypot(v.x - this.px, v.z - this.pz);
          this.thudAt(v.x, v.z, 1);
          soundEngine.playCollision(Math.max(0.3, 1 - d / 60));
          this.spawnParticles(v.x, v.y + 0.3, v.z, 0xfacc15, 12);
          this.damageVehicle(v, v.maxHp * 0.15);
          this.damageVehicleGlass(v, 0.6);
          if (v === this.activeVehicle) this.camShake = Math.max(this.camShake, 0.6);
        } else if (f.state === 'righting') {
          v.flip = undefined;
          v.mesh.rotation.order = 'XYZ';
          v.mesh.rotation.set(0, v.angle, 0);
          v.mesh.position.set(v.x, v.y, v.z);
          v.chassisGroup.position.set(0, 0, 0);
          v.speed = 0;
        }
      }
    }
  }

  private isTwoWheeler(v: VehicleEntity) { return v.type === 'moto' || v.type === 'delivery' || v.type === 'mototaxi'; }

  private crashFromBike(v: VehicleEntity, severity: number, _why: string) {
    if (this.activeVehicle !== v || this.playerRagdoll) return;
    const spd = Math.abs(v.speed);
    const bvx = v.vx, bvz = v.vz;
    this.activeVehicle = null;
    this.releaseMissionCompanions(v);
    soundEngine.setTireSqueal(0);
    soundEngine.playCollision(Math.min(1, severity / 30));
    this.playerRig.group.visible = true;
    if (v.type === 'mototaxi') {
      // El mototaxi no muestra piloto: sale despedido desde el asiento, de pie.
      this.endRiderPose();
      this.playerRig.group.position.set(v.x - Math.sin(v.angle) * 0.1, v.y + 0.35, v.z - Math.cos(v.angle) * 0.1);
      this.playerRig.group.rotation.set(0, v.angle, 0);
    }
    this.playerRig.group.updateMatrixWorld(true);
    this.px = v.x; this.py = v.y; this.pz = v.z;
    this.pvx = this.pvy = this.pvz = 0;
    this.lastHitKick = { vx: bvx * 0.55, vz: bvz * 0.55 };
    this.startPlayerRagdoll(2.5 + spd * 0.14);
    this.camDist = 5.0;
    this.camShake = Math.max(this.camShake, 0.7);
    // Moto tumbada
    const side = Math.random() < 0.5 ? -1 : 1;
    v.speed *= 0.3; v.vx *= 0.3; v.vz *= 0.3;
    v.rollVisual = side * 1.35;
    v.chassisGroup.rotation.z = side * 1.35;
    v.mesh.position.set(v.x, v.y, v.z);
    this.spawnParticles(v.x, v.y + 0.4, v.z, 0xfacc15, 8);
    this.knockdownRest = 0;
    this.knockdownClock = 0;
    this.damagePlayer(Math.min(70, 8 + severity * 1.5));
    if (!this.gameOver) this.showBanner('¡Te caíste de la moto!', 1.8);
  }

  // =========================================================
  // CONDUCTORES NPC EN MOTO
  // =========================================================
  private npcRiderRig(e: EnemyEntity): RiderRig {
    return {
      group: e.mesh, body: e.spine!, bodyY0: 0.95, head: e.headGroup,
      lArm: e.leftArm, rArm: e.rightArm, lArmPos: e.leftShoulder ?? e.leftArm, rArmPos: e.rightShoulder ?? e.rightArm,
      lElbow: e.leftElbow, rElbow: e.rightElbow, lWrist: e.leftWrist, rWrist: e.rightWrist,
      lLeg: e.leftLeg, rLeg: e.rightLeg, lKnee: e.leftKnee, rKnee: e.rightKnee,
      lAnkle: e.leftAnkle, rAnkle: e.rightAnkle, lFingers: e.leftFingers, rFingers: e.rightFingers,
    };
  }

  private npcHelmet(e: EnemyEntity, on: boolean) {
    let h = e.headGroup.getObjectByName('npcRiderHelmet');
    if (!h && on) {
      const g = new THREE.Group();
      g.name = 'npcRiderHelmet';
      const colors = [0xf1f5f9, 0x111827, 0xdc2626, 0xf59e0b, 0x2563eb];
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), new THREE.MeshStandardMaterial({ color: colors[Math.floor(Math.random() * colors.length)], roughness: 0.3, metalness: 0.15 }));
      shell.scale.set(0.98, 1.04, 1.12);
      shell.position.set(0, 0.175, -0.015);
      const visor = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.08, metalness: 0.5 }));
      visor.scale.set(1.6, 0.6, 0.55);
      visor.position.set(0, 0.185, 0.125);
      g.add(shell, visor);
      e.headGroup.add(g);
      h = g;
    }
    if (h) h.visible = on;
  }

  private mountRider(e: EnemyEntity, v: VehicleEntity) {
    e.ridingBike = v;
    e.remountBike = undefined;
    e.knock = undefined;
    v.rider = e;
    v.riderChecked = true;
    v.downTimer = 0;
    v.righting = 1.2;
    v.riderPrevAngle = v.angle;
    e.behaviorState = 'peaceful';
    e.vx = 0; e.vz = 0;
    e.mesh.userData.fingerRest = [e.leftFingers?.rotation.x ?? 0, e.rightFingers?.rotation.x ?? 0];
    const disc = e.mesh.children[0];
    if (disc) disc.visible = false;
    this.npcHelmet(e, true);
  }

  /** Deja la postura de piloto y vuelve a la de peatón. */
  private resetNpcRig(e: EnemyEntity) {
    resetRigPose(this.npcRagdollRig(e));
    e.spine?.rotation.set(0, 0, 0);
    if (e.spine) e.spine.position.y = 0.95;
    e.neck?.rotation.set(0, 0, 0);
    e.leftShoulder?.rotation.set(0, 0, 0); e.rightShoulder?.rotation.set(0, 0, 0);
    e.leftWrist?.rotation.set(0, 0, 0); e.rightWrist?.rotation.set(0, 0, 0);
    e.leftAnkle.rotation.set(0, 0, 0); e.rightAnkle.rotation.set(0, 0, 0);
    const fr = e.mesh.userData.fingerRest as number[] | undefined;
    if (e.leftFingers) e.leftFingers.rotation.x = fr?.[0] ?? 0;
    if (e.rightFingers) e.rightFingers.rotation.x = fr?.[1] ?? 0;
    this.npcHelmet(e, false);
    const disc = e.mesh.children[0];
    if (disc) disc.visible = true;
  }

  /** El conductor deja de ir en la moto. Si `tumble`, la moto cae de costado. Devuelve la moto. */
  private releaseRider(e: EnemyEntity, tumble: boolean, spd = 0): VehicleEntity | undefined {
    const v = e.ridingBike;
    e.ridingBike = undefined;
    if (!v) return undefined;
    v.rider = undefined;
    if (tumble) {
      const side = Math.random() < 0.5 ? -1 : 1;
      v.downTimer = 12 + Math.random() * 6;
      v.rollVisual = side * 1.35;
      v.chassisGroup.rotation.z = side * 1.35;
      v.speed *= 0.3; v.vx *= 0.3; v.vz *= 0.3;
      this.spawnParticles(v.x, v.y + 0.4, v.z, 0xfacc15, 6);
    } else {
      this.emptied.add(v.id);
    }
    void spd;
    return v;
  }

  /** Cae al suelo con ragdoll propio; luego se levanta y, si puede, vuelve a su moto. */
  private startRiderKnock(e: EnemyEntity, kx: number, kz: number, bike?: VehicleEntity) {
    const dist = Math.hypot(e.x - this.px, e.z - this.pz);
    if (!e.mesh.visible || dist > 120) {
      this.resetNpcRig(e);
      e.mesh.position.set(e.x, groundHeightAt(e.x, e.z), e.z);
      e.mesh.rotation.set(0, e.angle, 0);
      e.behaviorState = 'fleeing';
      return;
    }
    const k = Math.hypot(kx, kz);
    const hit: RagdollHit = {
      vx: kx * 0.8, vz: kz * 0.8, height: 1.1,
      lift: 2.2 + Math.min(4, k * 0.2),
      bodyVx: kx * 0.5, bodyVz: kz * 0.5,
    };
    const rd = new Ragdoll(this.npcRagdollRig(e), hit, groundHeightAt);
    rd.onImpact = (i) => this.thudAt(e.mesh.position.x, e.mesh.position.z, i);
    e.knock = { rd, clock: 0, rest: 0, bike };
    e.vx = 0; e.vz = 0;
    e.staggerTimer = 0;
    e.behaviorState = 'peaceful';
    if (Math.random() < 0.85) this.say(e, ['¡Aaay!', '¡Mi moto!', '¡Fíjate, pues!', '¡Carajo!']);
  }

  private updateNpcKnock(e: EnemyEntity, dt: number) {
    const k = e.knock!;
    const dist = Math.hypot(e.x - this.px, e.z - this.pz);
    e.mesh.visible = dist < 125;
    if (dist < 150) k.rd.update(dt);
    const hip = k.rd.hip(new THREE.Vector3());
    e.x = hip.x; e.z = hip.z; e.y = groundHeightAt(hip.x, hip.z);
    e.vx = 0; e.vz = 0;
    k.clock += dt;
    if (k.clock > 1.6 && (k.rd.settled || k.clock > 5)) k.rest += dt;
    if (k.rest <= 0.8 && dist < 150) return;
    // Se levanta
    const bike = k.bike;
    e.knock = undefined;
    this.resetNpcRig(e);
    e.mesh.position.set(e.x, e.y, e.z);
    e.mesh.rotation.set(0, e.angle, 0);
    e.staggerTimer = 0;
    if (bike && !bike.isDestroyed && !bike.rider && Math.hypot(bike.x - e.x, bike.z - e.z) < 40 && e.hp > 0) {
      e.remountBike = bike;
      e.remountT = 0;
      e.behaviorState = 'peaceful';
      e.alertScore = 0;
      this.say(e, ['¡Mi moto!', 'A ver, mi moto...']);
    } else {
      e.behaviorState = 'fleeing';
      e.fearTimer = 5;
    }
  }

  /** Camina hasta la moto caída y se sube de nuevo. */
  private stepRemount(e: EnemyEntity, dt: number) {
    const v = e.remountBike!;
    e.remountT = (e.remountT ?? 0) + dt;
    if (v.isDestroyed || v.rider || v === this.activeVehicle || e.remountT > 30 || this.emptied.has(v.id)) {
      e.remountBike = undefined;
      return;
    }
    const dx = v.x - e.x, dz = v.z - e.z;
    const d = Math.hypot(dx, dz);
    if (d < 1.2) {
      this.mountRider(e, v);
      return;
    }
    const ang = Math.atan2(dx, dz);
    e.angle = ang;
    e.vx = THREE.MathUtils.damp(e.vx, Math.sin(ang) * 2.3, 5, dt);
    e.vz = THREE.MathUtils.damp(e.vz, Math.cos(ang) * 2.3, 5, dt);
  }

  /** Choque de una moto con conductor NPC: sale despedido (con crédito si lo provocó el jugador). */
  private crashRider(v: VehicleEntity, severity: number, byPlayer: boolean, kx: number, kz: number) {
    const e = v.rider;
    if (!e) return;
    const idx = this.enemies.indexOf(e);
    if (idx < 0) { v.rider = undefined; return; }
    const dmg = Math.min(80, 8 + severity * 1.3);
    if (byPlayer) {
      this.damageEnemy(idx, dmg, kx, kz, false, 1.0, true);
      return;
    }
    const bike = this.releaseRider(e, true);
    e.hp -= dmg;
    e.hitFlash = 0.14;
    if (e.hp <= 0) {
      this.spawnParticles(e.x, e.y + 1.0, e.z, 0xf43f5e, 8);
      if (!this.startNpcRagdoll(e, kx, kz, false, 1.0)) this.scene.remove(e.mesh);
      this.enemies.splice(idx, 1);
    } else {
      this.startRiderKnock(e, kx, kz, bike);
    }
  }

  private updateBikeRiders(dt: number) {
    const cap = this.isSoftwareGl ? 4 : 8;
    let n = 0;
    for (const e of this.enemies) if (e.ridingBike) n++;
    for (const v of this.vehicles) {
      if (v.type !== 'moto' && v.type !== 'delivery') continue;
      if (v === this.activeVehicle || v === this.carjack?.vehicle) continue;
      if (v.rider && !this.enemies.includes(v.rider)) { v.rider = undefined; v.riderChecked = false; }
      if (v.isDestroyed) {
        if (v.rider) this.crashRider(v, 30, false, v.vx * 0.5, v.vz * 0.5);
        continue;
      }
      const dist = Math.hypot(v.x - this.px, v.z - this.pz);
      if ((v.downTimer ?? 0) > 0) {
        v.downTimer! -= dt;
        v.speed = 0; v.vx = 0; v.vz = 0;
        v.chassisGroup.rotation.z = v.rollVisual;
        v.mesh.position.set(v.x, vehicleGroundAt(v.x, v.z), v.z);
        if (v.downTimer! <= 0) {
          if (this.enemies.some((o) => o.remountBike === v || o.knock?.bike === v)) v.downTimer = 1; // espera a su dueño
          else { this.emptied.add(v.id); v.rollVisual = 0; v.righting = 1.2; }
        }
        continue;
      }
      if ((v.righting ?? 0) > 0) {
        v.righting! -= dt;
        v.chassisGroup.rotation.z = THREE.MathUtils.damp(v.chassisGroup.rotation.z, 0, 6, dt);
        v.rollVisual = v.chassisGroup.rotation.z;
      }
      if (!v.rider && !v.riderChecked && v.mesh.visible && dist < 100 && n < cap && !this.emptied.has(v.id) && !v.isPoliceChaser &&
        (v.isAmbientTraffic || Math.abs(v.speed) > 2)) {
        v.riderChecked = true;
        const e = this.spawnEnemy('citizen', v.x, v.z);
        e.isAmbient = false;
        this.mountRider(e, v);
        n++;
      }
      const e = v.rider;
      if (!e) continue;
      e.x = v.x; e.z = v.z; e.y = v.y; e.vx = v.vx; e.vz = v.vz; e.angle = v.angle;
      const vis = v.mesh.visible && dist < 125;
      e.mesh.visible = vis;
      if (!vis) continue;
      const dAng = v.angle - (v.riderPrevAngle ?? v.angle);
      v.riderPrevAngle = v.angle;
      const steer = THREE.MathUtils.clamp(-dAng / Math.max(dt, 1e-3) * 0.5, -1, 1);
      this.poseRiderRig(v, this.npcRiderRig(e), dt, steer, 0);
    }
  }

  /** Mientras el jugador está en el suelo: sigue al cuerpo y se levanta cuando se detiene. */
  private updateKnockdown(dt: number) {
    const rd = this.playerRagdoll!;
    const hip = rd.hip(new THREE.Vector3());
    this.px = hip.x; this.pz = hip.z;
    this.py = groundHeightAt(hip.x, hip.z);
    this.pvx = this.pvy = this.pvz = 0;
    this.knockdownClock += dt;
    if (this.knockdownClock > 1.8 && (rd.settled || this.knockdownClock > 5)) this.knockdownRest += dt;
    if (this.knockdownRest > 0.9) {
      const yaw = this.playerRig.group.rotation.y;
      this.clearPlayerRagdoll();
      this.endRiderPose();
      this.playerRig.group.rotation.y = yaw;
      this.playerRig.group.position.set(this.px, this.py, this.pz);
      this.pvx = this.pvy = this.pvz = 0;
      this.knockdownRest = 0;
      this.knockdownClock = 0;
    }
  }

  private startPlayerRagdoll(lift = 0) {
    if (this.playerRagdoll || this.activeVehicle) return;
    const r = this.playerRig;
    const rig: RagdollRig = {
      root: r.group, leftArm: r.leftArmPivot, rightArm: r.rightArmPivot, leftElbow: r.leftElbow, rightElbow: r.rightElbow,
      leftWrist: r.leftWrist, rightWrist: r.rightWrist, leftLeg: r.leftLegPivot, rightLeg: r.rightLegPivot,
      leftKnee: r.leftKnee, rightKnee: r.rightKnee, leftAnkle: r.leftAnkle, rightAnkle: r.rightAnkle, head: r.headGroup,
    };
    const k = this.lastHitKick;
    this.playerRagdoll = new Ragdoll(rig, {
      vx: k.vx, vz: k.vz, height: 1.25, lift, bodyVx: this.pvx * 0.6, bodyVz: this.pvz * 0.6,
    }, groundHeightAt);
    this.playerRagdoll.onImpact = (k2) => this.thudAt(this.px, this.pz, k2);
  }

  private clearPlayerRagdoll() {
    this.runOverCooldown = 0;
    if (!this.playerRagdoll) return;
    this.playerRagdoll = null;
    const r = this.playerRig;
    resetRigPose({
      root: r.group, leftArm: r.leftArmPivot, rightArm: r.rightArmPivot, leftElbow: r.leftElbow, rightElbow: r.rightElbow,
      leftLeg: r.leftLegPivot, rightLeg: r.rightLegPivot, leftKnee: r.leftKnee, rightKnee: r.rightKnee,
      leftAnkle: r.leftAnkle, rightAnkle: r.rightAnkle, head: r.headGroup,
    });
    r.group.scale.set(1, 1, 1);
  }

  private damageVehicle(v: VehicleEntity, dmg: number, hitX = v.x, hitZ = v.z) {
    if (v.isDestroyed) return;
    v.hp -= dmg;
    this.damageVehicleGlass(v, dmg / Math.max(1, v.maxHp) * 2.2);
    if (v.hp / Math.max(1, v.maxHp) < 0.38) {
      this.detachVehiclePart(v, 'vehicle-part-front-bumper', 3.5);
      if (v.hp / Math.max(1, v.maxHp) < 0.2) {
        this.detachVehiclePart(v, 'vehicle-part-rear-bumper', 4.5);
        this.detachVehiclePart(v, 'vehicle-part-hood', 5.5);
      }
      if (v.hp / Math.max(1, v.maxHp) < 0.12) this.detachVehiclePart(v, 'vehicle-door-left', 5);
    }
    const zone = v.damageZones ?? (v.damageZones = [0, 0, 0, 0, 0, 0]);
    const hitDx = hitX - v.x;
    const hitDz = hitZ - v.z;
    const localX = hitDx * Math.cos(v.angle) - hitDz * Math.sin(v.angle);
    const localZ = hitDx * Math.sin(v.angle) + hitDz * Math.cos(v.angle);
    const section = localZ > v.halfLength * 0.18 ? 0 : localZ < -v.halfLength * 0.18 ? 2 : 1;
    const zoneIndex = section * 2 + (localX < 0 ? 0 : 1);
    zone[zoneIndex] = Math.min(1, zone[zoneIndex] + Math.min(0.32, dmg / Math.max(1, v.maxHp) * 0.9));
    this.applyVehicleZoneDeformation(v);
    if (v.hp / Math.max(1, v.maxHp) < 0.6) v.engineSmokeTimer = Math.max(v.engineSmokeTimer, 0.8);
    this.hitMarkerAlpha = 1;
    if (v.hp <= 0 && !v.isOnFire && !v.criticalExplosionDone) {
      v.isOnFire = true;
      v.criticalFireTimer = 4.0;
      v.speed = 0;
      v.vx = 0;
      v.vz = 0;
      if (this.activeVehicle === v) soundEngine.setTireSqueal(0);
    }
    if (v.hp <= 0 && v.isOnFire) {
      v.engineSmokeTimer = 4.0;
    }
    if (v.isDestroyed) return;
  }

  private detachVehiclePart(v: VehicleEntity, name: string, impulse = 5) {
    const existing = v.detachedPartIds ?? (v.detachedPartIds = []);
    if (existing.includes(name)) return;
    let target: THREE.Object3D | null = null;
    v.chassisGroup.traverse((object) => {
      if (!target && object.name === name) target = object;
    });
    if (!target) return;
    const part = target as THREE.Object3D;
    const worldPosition = new THREE.Vector3();
    const worldQuaternion = new THREE.Quaternion();
    part.getWorldPosition(worldPosition);
    part.getWorldQuaternion(worldQuaternion);
    v.chassisGroup.remove(part);
    this.scene.add(part);
    part.position.copy(worldPosition);
    part.quaternion.copy(worldQuaternion);
    part.userData.detachedVehiclePart = true;
    const side = Math.random() < 0.5 ? -1 : 1;
    this.detachedVehicleParts.push({
      mesh: part,
      vx: v.vx + Math.sin(v.angle) * impulse + Math.cos(v.angle) * side * impulse * 0.35,
      vy: 2.5 + Math.random() * 2.8,
      vz: v.vz + Math.cos(v.angle) * impulse - Math.sin(v.angle) * side * impulse * 0.35,
      spin: side * (2 + Math.random() * 5),
      life: 14,
    });
    existing.push(name);
  }

  private detachVehiclePanels(v: VehicleEntity, impulse = 6) {
    for (const name of ['vehicle-part-front-bumper', 'vehicle-part-rear-bumper', 'vehicle-part-hood', 'vehicle-door-left', 'vehicle-door-right']) {
      this.detachVehiclePart(v, name, impulse);
    }
  }

  private updateDetachedVehicleParts(dt: number) {
    for (let i = this.detachedVehicleParts.length - 1; i >= 0; i--) {
      const part = this.detachedVehicleParts[i];
      part.life -= dt;
      part.vy -= 18 * dt;
      part.mesh.position.x += part.vx * dt;
      part.mesh.position.y += part.vy * dt;
      part.mesh.position.z += part.vz * dt;
      part.mesh.rotation.x += part.spin * dt * 0.45;
      part.mesh.rotation.z += part.spin * dt * 0.28;
      const floor = groundHeightAt(part.mesh.position.x, part.mesh.position.z) + 0.08;
      if (part.mesh.position.y < floor) {
        part.mesh.position.y = floor;
        part.vy = Math.abs(part.vy) * 0.22;
        part.vx *= 0.72;
        part.vz *= 0.72;
        part.spin *= 0.58;
      }
      if (part.life <= 0) {
        this.scene.remove(part.mesh);
        part.mesh.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.geometry.dispose();
            const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            materials.forEach((material) => material.dispose());
          }
        });
        this.detachedVehicleParts.splice(i, 1);
      }
    }
  }

  private damageVehicleGlassByName(v: VehicleEntity, glassName: string, state: 1 | 2) {
    v.chassisGroup.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh || mesh.name !== glassName) return;
      if (state === 1) {
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        materials.forEach((material) => {
          const glass = material as THREE.MeshPhysicalMaterial;
          glass.color?.setHex(0x94a3b8);
          glass.opacity = 0.72;
          glass.transparent = true;
          glass.needsUpdate = true;
        });
        mesh.scale.set(0.985, 0.985, 0.985);
      } else {
        mesh.visible = false;
      }
    });
  }

  private damageVehicleGlass(v: VehicleEntity, amount: number) {
    const states = v.glassStates ?? (v.glassStates = {});
    v.chassisGroup.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh || !mesh.name.startsWith('vehicle-glass-')) return;
      const state = states[mesh.name] ?? 0;
      const next = amount > 0.24 ? 2 : Math.max(state, 1);
      if (next === state) return;
      states[mesh.name] = next as 1 | 2;
      if (next === 1) {
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        materials.forEach((material) => {
          const glass = material as THREE.MeshPhysicalMaterial;
          glass.color?.setHex(0x94a3b8);
          glass.opacity = 0.72;
          glass.transparent = true;
          glass.needsUpdate = true;
        });
        mesh.scale.set(0.985, 0.985, 0.985);
      } else {
        const world = new THREE.Vector3();
        mesh.getWorldPosition(world);
        this.spawnParticles(world.x, world.y, world.z, 0xb9d7e8, 5);
        mesh.visible = false;
      }
    });
  }

  private updateCriticalVehicleDamage(dt: number) {
    for (const v of this.vehicles) {
      // Daño progresivo del motor: humo blanco <50 %, humo negro <25 %, capó en llamas <10 % (5 s para explotar).
      if (!v.isDestroyed && !v.isOnFire && v.maxHp > 0 && Math.hypot(v.x - this.px, v.z - this.pz) < 70) {
        const hr = v.hp / v.maxHp;
        const hx = v.x + Math.sin(v.angle) * v.halfLength * 0.55;
        const hz = v.z + Math.cos(v.angle) * v.halfLength * 0.55;
        if (hr < 0.5 && Math.random() < (hr < 0.25 ? 0.5 : 0.25)) {
          this.spawnParticles(hx, v.y + 1.1, hz, hr < 0.25 ? 0x1f2937 : 0xe5e7eb, 1);
        }
        if (hr > 0 && hr < 0.1) {
          v.hoodFireTimer = (v.hoodFireTimer ?? 5) - dt;
          if (Math.random() < 0.7) this.spawnParticles(hx + (Math.random() - 0.5), v.y + 1.1 + Math.random() * 0.4, hz + (Math.random() - 0.5), Math.random() < 0.6 ? 0xff6b1a : 0xfacc15, 1);
          if (v.hoodFireTimer <= 0) { v.isOnFire = true; v.criticalFireTimer = 0.05; }
        } else if (hr >= 0.1) {
          v.hoodFireTimer = undefined;
        }
      }
      if (!v.isOnFire || v.criticalExplosionDone) continue;
      v.criticalFireTimer = Math.max(0, (v.criticalFireTimer ?? 4) - dt);
      if (Math.random() < 0.8) {
        this.spawnParticles(
          v.x + (Math.random() - 0.5) * v.halfWidth,
          v.y + 0.7 + Math.random() * 0.8,
          v.z + (Math.random() - 0.5) * v.halfLength,
          Math.random() < 0.55 ? 0xff6b1a : 0x374151,
          1
        );
      }
      v.speed = 0;
      v.vx *= 0.96;
      v.vz *= 0.96;
      if ((v.criticalFireTimer ?? 0) <= 0) {
        v.criticalExplosionDone = true;
        this.detachVehiclePanels(v, 9);
        v.isDestroyed = true;
        this.triggerExplosion(v.x, v.y, v.z, 12, 90);
        this.score += 250;
        if (this.wanted < 4) this.raiseWanted(this.wanted + 1);
        if (this.activeVehicle === v) {
          this.toggleVehicle();
          this.damagePlayer(25);
        }
      }
    }
  }

  private applyVehicleZoneDeformation(v: VehicleEntity) {
    const damage = v.damageZones ?? [];
    v.chassisGroup.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh || mesh.name !== 'vehicle-body-shell') return;
      const geometry = mesh.geometry as THREE.BufferGeometry;
      const position = geometry.getAttribute('position') as THREE.BufferAttribute;
      if (!position) return;
      const userData = mesh.userData as { originalDamagePositions?: Float32Array };
      if (!userData.originalDamagePositions) userData.originalDamagePositions = new Float32Array(position.array as ArrayLike<number>);
      const original = userData.originalDamagePositions;
      for (let i = 0; i < position.count; i++) {
        const offset = i * 3;
        const ox = original[offset], oy = original[offset + 1], oz = original[offset + 2];
        const side = ox < 0 ? 0 : 1;
        const section = oz > v.halfLength * 0.18 ? 0 : oz < -v.halfLength * 0.18 ? 2 : 1;
        const amount = THREE.MathUtils.clamp(damage[section * 2 + side] ?? 0, 0, 1);
        const edge = THREE.MathUtils.smoothstep(Math.abs(ox), 0, v.halfWidth * 0.9);
        const longitudinal = THREE.MathUtils.smoothstep(Math.abs(oz), 0, v.halfLength);
        const deformation = amount * edge * longitudinal;
        position.setXYZ(i, ox * (1 - deformation * 0.12), oy - deformation * 0.2, oz - Math.sign(oz || 1) * deformation * 0.12);
      }
      position.needsUpdate = true;
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
    });
  }

  private damageProp(prop: { mesh: THREE.Group; x: number; y: number; z: number; hp: number; explosive: boolean; respawnTimer: number }, dmg: number) {
    if (prop.hp <= 0) return;
    prop.hp -= dmg;
    if (prop.hp <= 0) {
      prop.mesh.visible = false;
      prop.respawnTimer = 25;
      if (prop.explosive) {
        this.triggerExplosion(prop.x, prop.y, prop.z, 14, 120);
      } else {
        this.spawnParticles(prop.x, prop.y + 1, prop.z, 0x38bdf8, 10);
      }
    }
  }

  private damagePlayer(dmg: number, source: 'melee' | 'projectile' | 'impact' | 'other' = 'other', attacker?: EnemyEntity) {
    this.combatReady = 5;
    if (this.gameOver || this.dashTimer > 0) return;
    let effectiveDmg = this.inCover ? dmg * 0.25 : dmg;
    if (
      source === 'melee' && attacker && this.meleeGuardHeld &&
      this.currentWeaponId === 'fists' && this.stamina > 0
    ) {
      const dx = attacker.x - this.px, dz = attacker.z - this.pz;
      const dist = Math.hypot(dx, dz) || 1;
      const facing = (dx * Math.sin(this.pAngle) + dz * Math.cos(this.pAngle)) / dist;
      if (facing > 0.12) {
        const perfectWindow = this.meleeStyle === 'wingchun' ? 0.3 : 0.2;
        if (this.meleeGuardTimer <= perfectWindow) {
          effectiveDmg = 0;
          attacker.staggerTimer = Math.max(attacker.staggerTimer, 0.95);
          this.stamina = Math.max(0, this.stamina - 8);
          if (this.stamina <= 0) this.meleeGuardHeld = false;
          this.showBanner('¡Bloqueo perfecto!', 1.0);
          soundEngine.playMeleeImpact();
        } else {
          effectiveDmg *= 0.42;
          attacker.staggerTimer = Math.max(attacker.staggerTimer, 0.18);
          this.stamina = Math.max(0, this.stamina - 3);
          if (this.stamina <= 0) this.meleeGuardHeld = false;
        }
      }
    }
    if (effectiveDmg <= 0) return;
    soundEngine.playPlayerHurt();
    this.camShake = Math.max(this.camShake, 0.22);

    if (this.armor > 0) {
      const absorbed = Math.min(this.armor, effectiveDmg * 0.7);
      this.armor -= absorbed;
      this.health -= effectiveDmg - absorbed;
    } else {
      this.health -= effectiveDmg;
    }

    if (this.health <= 0) {
      this.health = 0;
      this.gameOver = true;
      this.isMouseFiring = false;
      this.startPlayerRagdoll();
      this.pushHUD(true);
    }
  }

  private completeMission() {
    if (!this.mission || this.missionCinematic) return;
    const completedMission = { ...this.mission };
    soundEngine.playMissionComplete();
    this.money += completedMission.reward;
    this.score += completedMission.reward * 2;
    this.missionsCompleted++;
    if (completedMission.type === 'home') {
      this.health = this.maxHealth;
      this.armor = this.maxArmor;
      this.mission = null;
      this.activeMissionDefinition = null;
      this.clearMissionStageEnemies();
      this.saveGameAtProperty();
    }
    // Hold the next mission until the story sequence has played.
    this.completedMissionForCutscene = completedMission;
    this.cinPhaseKey = -1;
    this.unstageCutscene();
    this.missionBeacon.visible = false;
    this.missionRing.visible = false;
    this.missionCinematic = true;
    this.cinematicActive = true;
    this.cinematicElapsed = 0;
    this.cinematicCaption = 'CAPÍTULO · LA RECUPERACIÓN DEL IMPERIO';
    this.isMouseFiring = false;
    this.isAiming = false;
    this.isAimToggle = false;
    this.pvx = this.pvy = this.pvz = 0;
    if (this.activeVehicle) this.activeVehicle.speed = 0;
    if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock?.();
    this.pushHUD(true);
  }

  /** Casquillo expulsado hacia el lado del tirador. */
  private spawnCasing(x: number, y: number, z: number, rightX: number, rightZ: number, colorHex: number) {
    const maxParticles = this.isSoftwareGl ? 120 : 420;
    let mat = this.particleMaterials.get(colorHex);
    if (!mat) { mat = new THREE.MeshBasicMaterial({ color: colorHex }); this.particleMaterials.set(colorHex, mat); }
    if (this.particles.length >= maxParticles) {
      const oldest = this.particles.shift();
      if (oldest) this.scene.remove(oldest.mesh);
    }
    const m = new THREE.Mesh(this.casingGeo, mat);
    m.position.set(x, y, z);
    m.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    this.scene.add(m);
    const side = 2.2 + Math.random() * 1.6;
    this.particles.push({
      mesh: m, vx: rightX * side + (Math.random() - 0.5), vy: 2.4 + Math.random() * 1.6, vz: rightZ * side + (Math.random() - 0.5),
      life: 0.75, maxLife: 0.75,
    });
  }

  private spawnParticles(x: number, y: number, z: number, colorHex: number, count: number) {
    const maxParticles = this.isSoftwareGl ? 120 : 420;
    let mat = this.particleMaterials.get(colorHex);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color: colorHex });
      this.particleMaterials.set(colorHex, mat);
    }
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= maxParticles) {
        const oldest = this.particles.shift();
        if (oldest) this.scene.remove(oldest.mesh);
      }
      const m = new THREE.Mesh(this.particleGeo, mat);
      m.position.set(x, y, z);
      this.scene.add(m);
      const maxLife = 0.35 + Math.random() * 0.35;
      this.particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 16,
        vy: 3 + Math.random() * 11,
        vz: (Math.random() - 0.5) * 16,
        life: maxLife,
        maxLife,
      });
    }
  }

  // =========================================================
  // MAIN SIMULATION & RENDER LOOP
  // =========================================================
  private loop = () => {
    if (this.disposed) return;
    this.timer.update();
    const dt = Math.min(this.timer.getDelta(), 0.05);
    const elapsed = this.timer.getElapsed();

    this.updateWorldAnimations(dt, elapsed);
    if (this.started && !this.gameOver) {
      this.updateGame(dt, elapsed);
      (this.playerRig as { syncBody?: () => void }).syncBody?.();
    } else {
      this.updatePreviewCamera(dt);
    }
    this.updateIronManSuitDeployment(dt);
    this.updateIronManAnimation(dt);
    this.updateIronManRepulsor();
    this.updateVehicleFlips(dt);
    this.updateRagdolls(dt);
    this.updateSoundscape(dt);
    this.updateDetachedVehicleParts(dt);
    this.updateDetachedNpcToyParts(dt);
    this.updateCriticalVehicleDamage(dt);
    this.updateExplosionVisuals(dt);
    this.updateParticles(dt);

    this.followSun();
    this.cullDistant();
    this.lightPool?.update(Math.min(0.1, dt), this.px, this.py, this.pz);
    this.distanceCuller?.update(dt, this.cullFocusX(), this.cullFocusZ(), this.isSoftwareGl ? 520 : 760);
    this.adaptQuality(dt);
    this.staticFreezer.update(this.scene);
    // La sombra se redibuja un fotograma de cada dos: la mitad de coste en la pasada de sombras.
    this.renderer.shadowMap.autoUpdate = false;
    if ((this.shadowFrame++ & 1) === 0) this.renderer.shadowMap.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
    this.updatePerfOverlay(dt);
    this.pushHUD(false);

    if (this.isSoftwareGl) {
      this.afterDraw(this.loop);
    } else {
      this.frameId = requestAnimationFrame(this.loop);
    }
  };

  /** Vehículos y personas lejanos no se dibujan: la neblina ya casi los oculta. */
  private cullDistant() {
    const x = this.px;
    const z = this.pz;
    const vehLod = this.isSoftwareGl ? 45 : 70;
    const npcLod = this.isSoftwareGl ? 24 : 38;
    const npcRange = this.isSoftwareGl ? 100 : 125;
    for (const o of this.vehicles) {
      const dx = Math.abs(o.x - x), dz = Math.abs(o.z - z);
      o.mesh.visible = dx < 185 && dz < 185;
      o.mesh.matrixWorldAutoUpdate = o.mesh.visible; // oculto = sin recomponer sus ~60 matrices
      if (o.mesh.visible) applyDetailLod(o.mesh, Math.max(dx, dz) > vehLod && o !== this.activeVehicle, 0.16, [o.sirenRed, o.sirenBlue, ...o.wheels, ...o.frontWheelPivots]);
    }
    for (const o of this.enemies) {
      const dx = Math.abs(o.x - x), dz = Math.abs(o.z - z);
      o.mesh.visible = !o.isRidingWithPlayer && dx < npcRange && dz < npcRange;
      o.mesh.matrixWorldAutoUpdate = o.mesh.visible;
      if (o.mesh.visible) applyDetailLod(o.mesh, Math.max(dx, dz) > npcLod && !o.isMissionCompanion, 0.075);
    }
    // Decoración por celdas: fuera del radio activo no participa en el render.
    for (const c of STREETSCAPE_CELLS) c.mesh.visible = Math.abs(c.cx - x) < 165 && Math.abs(c.cz - z) < 165;
    // Streaming real: crea/retira geometría y sincroniza las colisiones del sector.
    const updateCitySectors = this.scene.userData.updateCitySectors as ((x: number, z: number, targetX?: number, targetZ?: number) => void) | undefined;
    updateCitySectors?.(this.px, this.pz, this.mission?.targetX, this.mission?.targetZ);
    // Los LOD activos mantienen tres niveles de detalle; los sectores descargados
    // ya no conservan meshes ni colliders en memoria.
    const cityLodObjects = this.scene.userData.cityLodObjects as THREE.LOD[] | undefined;
    if (cityLodObjects) {
      for (const lod of cityLodObjects) {
        const dx = Math.abs(lod.position.x - x);
        const dz = Math.abs(lod.position.z - z);
        lod.visible = dx < 450 && dz < 450;
        lod.matrixWorldAutoUpdate = lod.visible;
      }
    }
  }

  /** Centro del dibujado: el jugador, o la cámara cuando está en cinemática/cámara libre. */
  private cullFocusX() { return this.started && !this.cinematicActive && !this.freeCamera ? this.px : this.camera.position.x; }
  private cullFocusZ() { return this.started && !this.cinematicActive && !this.freeCamera ? this.pz : this.camera.position.z; }

  private followSun() {
    // Redondeado para que las sombras no tiemblen al moverse
    const focus = this.started && !this.cinematicActive && !this.freeCamera
      ? _vec3A.set(this.px, this.py, this.pz)
      : _vec3A.copy(this.camera.position).setY(0);
    focus.set(Math.round(focus.x / 4) * 4, Math.round(focus.y / 4) * 4, Math.round(focus.z / 4) * 4);
    this.dirLight.target.position.copy(focus);
    this.dirLight.position.copy(focus).add(this.sunOffset);
  }

  /** Baja la resolución si el equipo no da abasto y la recupera cuando puede. */
  private adaptQuality(dt: number) {
    if (dt <= 0) return;
    this.frameAvg += (dt - this.frameAvg) * 0.05;
    this.qualityTimer += dt;
    if (this.qualityTimer < 3) return;
    this.qualityTimer = 0;
    const max = Math.min(window.devicePixelRatio || 1, this.isSoftwareGl ? 0.75 : 1.05);
    const current = this.renderer.getPixelRatio();
    let next = current;
    // Prioriza estabilidad: baja resolución antes de que los tirones sean constantes.
    if (this.frameAvg > 1 / 50) next = Math.max(Math.min(0.62, max), current - 0.12);
    else if (this.frameAvg < 1 / 59) next = Math.min(max, current + 0.04);
    if (next !== current) {
      this.renderer.setPixelRatio(next);
      this.onResize();
    }

    // Si la GPU sigue por debajo de ~38 FPS, desactiva sombras dinámicas;
    // solo se reactivan tras varios segundos de margen estable para evitar parpadeos.
    if (this.frameAvg > 1 / 38) {
      this.lowPerformanceTime += 3;
      this.stablePerformanceTime = 0;
      if (this.lowPerformanceTime >= 6 && this.renderer.shadowMap.enabled) {
        this.renderer.shadowMap.enabled = false;
        this.dirLight.castShadow = false;
      }
    } else if (this.frameAvg < 1 / 55) {
      this.stablePerformanceTime += 3;
      this.lowPerformanceTime = 0;
      if (this.stablePerformanceTime >= 12 && !this.isSoftwareGl && !this.renderer.shadowMap.enabled) {
        this.renderer.shadowMap.enabled = true;
        this.dirLight.castShadow = true;
        this.renderer.shadowMap.needsUpdate = true;
      }
    } else {
      this.lowPerformanceTime = 0;
      this.stablePerformanceTime = 0;
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.timeoutId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.timeoutId = window.setTimeout(cb, 33);
      }
    };
    this.timeoutId = window.setTimeout(poll, 5);
  }

  private updatePreviewCamera(dt: number) {
    this.camYaw += dt * 0.16;
    const cx = 45 + Math.sin(this.camYaw) * 95;
    const cz = Math.cos(this.camYaw) * 95;
    this.camera.position.set(cx, 38, cz);
    this.camera.lookAt(0, 12, 0);
  }

  private updateWorldAnimations(dt: number, elapsed: number) {
    // Sirenas de ambulancia: destellan solo mientras el jugador la conduce.
    for (const v of this.vehicles) {
      if (v.type !== 'ambulance' || !v.sirenRed || !v.sirenBlue || !v.sirenLight) continue;
      if (v === this.activeVehicle && !v.isDestroyed) {
        const flash = Math.sin(elapsed * 12) > 0;
        v.sirenRed.visible = flash; v.sirenBlue.visible = !flash;
        v.sirenLight.color.setHex(flash ? 0xef4444 : 0x3b82f6); v.sirenLight.intensity = 2.2;
      } else { v.sirenRed.visible = true; v.sirenBlue.visible = true; v.sirenLight.intensity = 0; }
    }
    this.world.oceanUniforms.uTime.value = elapsed;
    this.textures.ocean.offset.x = Math.sin(elapsed * 0.7) * 0.04;
    this.textures.ocean.offset.y = elapsed * 0.03;

    this.world.lighthouseTop.rotation.y += dt * 1.4;
    this.updateFerry(dt, elapsed);
    this.updateIslandCrates(elapsed);
    this.world.updateAirport?.(elapsed);
    for (const f of IDLE_ANIMATORS) f(elapsed, this.px, this.pz);
    if (this.liftTimer > 0) {
      this.liftTimer = Math.max(0, this.liftTimer - dt);
      const k = 1 - this.liftTimer / this.liftDur;
      const sm = k * k * (3 - 2 * k);
      this.px = THREE.MathUtils.lerp(this.liftFrom.x, this.liftTo.x, sm);
      this.py = THREE.MathUtils.lerp(this.liftFrom.y, this.liftTo.y, sm);
      this.pz = THREE.MathUtils.lerp(this.liftFrom.z, this.liftTo.z, sm);
      this.playerRig.group.position.set(this.px, this.py, this.pz);
    }
    if (this.metroBoardingTimer > 0) {
      this.metroBoardingTimer = Math.max(0, this.metroBoardingTimer - dt);
      const t = 1 - this.metroBoardingTimer / this.metroBoardingDuration;
      const smooth = t * t * (3 - 2 * t);
      this.px = THREE.MathUtils.lerp(this.metroBoardingStart.x, this.metroBoardingTarget.x, smooth);
      this.py = THREE.MathUtils.lerp(this.metroBoardingStart.y, this.metroBoardingTarget.y, smooth);
      this.pz = THREE.MathUtils.lerp(this.metroBoardingStart.z, this.metroBoardingTarget.z, smooth);
      const stepMotion = Math.sin(Math.PI * t) * 0.28;
      this.playerRig.group.position.set(this.px, this.py + stepMotion, this.pz);
      this.playerRig.group.rotation.y = this.pAngle;
      if (this.metroBoardingTimer <= 0) {
        this.metroRide = true;
        this.metroCameraMode = 'outside';
        this.updateMetroCameraVisibility();
        this.playerRig.group.visible = false;
      }
    }
    // L1 y L2 comparten estaciones, pero tienen horarios desfasados y paradas reales.
    const l1State = linearMetroState(elapsed, 0);
    this.world.metroTrain.position.set(260, 16.15, l1State.z);
    this.world.metroTrain.rotation.y = l1State.direction > 0 ? Math.PI / 2 : -Math.PI / 2;
    if (this.world.sierraMetroTrain) {
      const st = sierraMetroState(elapsed - this.sierraPhase);
      this.world.sierraMetroTrain.position.set(st.x, -11.45, st.z);
      this.world.sierraMetroTrain.rotation.y = st.yaw;
    }
    const l2State = linearMetroState(elapsed, 3.4);
    this.world.metroUndergroundTrain.position.set(130, -11.45, l2State.z);
    this.world.metroUndergroundTrain.rotation.y = l2State.direction > 0 ? Math.PI / 2 : -Math.PI / 2;

    if (this.missionBeacon) {
      this.missionBeacon.rotation.y += dt * 2.4;
      const my = groundHeightAt(this.missionBeacon.position.x, this.missionBeacon.position.z);
      this.missionBeacon.position.y = my + 5 + Math.sin(elapsed * 3.8) * 1.2;
      this.missionRing.scale.setScalar(1 + Math.sin(elapsed * 4.5) * 0.14);
    }

    this.world.cats.forEach((cat, idx) => {
      cat.rotation.y += Math.sin(elapsed * 0.8 + idx) * dt * 0.4;
    });

    for (const p of this.world.pickups) {
      if (!p.active) {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) {
          p.active = true;
          p.mesh.visible = true;
        }
      } else {
        p.mesh.children[1].rotation.y += dt * 2.2;
        p.mesh.children[1].position.y = 0.85 + Math.sin(elapsed * 3.5 + p.id) * 0.14;
      }
    }

    for (const prop of this.world.props) {
      if (prop.hp <= 0) {
        prop.respawnTimer -= dt;
        if (prop.respawnTimer <= 0) {
          prop.hp = 35;
          prop.mesh.visible = true;
        }
      }
    }
  }

  private getSurfaceInfo(x: number, z: number): {
    label: string;
    gripMult: number;
    drag: number;
    particleColor: number | null;
    bumpiness: number;
  } {
    if (x > 405) {
      // La sierra contiene tanto laderas de tierra como carreteras asfaltadas.
      // Antes toda la zona al este de Lima se clasificaba como tierra: eso
      // aplicaba drag 1.55 y limitaba la velocidad máxima incluso sobre el asfalto.
      const onMountainRoad = roadDistanceAt(x, z) <= 13.5;
      if (onMountainRoad) {
        return {
          label: 'Asfalto de carretera serrana',
          gripMult: 1.08,
          drag: 1.0,
          particleColor: null,
          bumpiness: 0.005,
        };
      }
      return {
        label: 'Tierra / Ladera de Cerro',
        gripMult: 0.58,
        drag: 1.55,
        particleColor: 0xb49574,
        bumpiness: 0.045,
      };
    }
    if (x < -290 && x >= -386 && Math.abs(x + 335) > 15) {
      return {
        label: 'Ripio / Playa de Piedras',
        gripMult: 0.52,
        drag: 1.85,
        particleColor: 0xc2a878,
        bumpiness: 0.055,
      };
    }
    if (isOnBridge(x, z)) {
      return {
        label: 'Puente Río Rímac',
        gripMult: 0.94,
        drag: 1.0,
        particleColor: null,
        bumpiness: 0.01,
      };
    }
    const isWet = this.weather === 'garua_nocturna' || this.weather === 'panza_de_burro';
    return isWet
      ? {
          label: 'Asfalto Húmedo (Garúa)',
          gripMult: 0.74,
          drag: 0.92,
          particleColor: 0x94a3b8,
          bumpiness: 0.008,
        }
      : {
          label: 'Asfalto Seco',
          gripMult: 1.08,
          drag: 1.0,
          particleColor: null,
          bumpiness: 0.005,
        };
  }

  private updateOpeningCinematic(dt: number) {
    this.cinematicElapsed += dt;
    const t = this.cinematicElapsed;
    const lerp = THREE.MathUtils.lerp;
    const sstep = (a: number) => a * a * (3 - 2 * a);
    const part = (from: number, to: number) => THREE.MathUtils.clamp((t - from) / (to - from), 0, 1);
    const cam = this.camera.position;
    if (!this.airliner) {
      this.airliner = createAirliner();
      this.scene.add(this.airliner);
    }
    const plane = this.airliner;
    // El marcador de misión no debe verse dentro de la cinemática.
    this.missionBeacon.visible = false;
    this.missionRing.visible = false;
    const rig = this.playerRig;
    const rg = rig.group;
    const standX = -195;
    const standZ = -912;
    // Cámara en mano: temblor leve en los planos con Diego en tierra.
    const shake = (amount: number) => {
      const h = handheld(t, amount * 2.6);
      cam.x += h.x; cam.y += h.y; cam.z += h.z;
      this.camera.rotateZ(h.roll);
    };
    let caption = '';
    let subtitle = '';
    // Mientras no es plano de Diego, el avatar está oculto/quieto.
    const idlePose = (breathAmp = 0.012) => {
      rig.bodyPivot.position.y = Math.sin(t * 2.1) * breathAmp;
      rig.leftArmPivot.rotation.x = Math.sin(t * 1.3) * 0.03;
      rig.rightArmPivot.rotation.x = -Math.sin(t * 1.3) * 0.03;
      rig.leftLegPivot.rotation.x = 0;
      rig.rightLegPivot.rotation.x = 0;
      for (const j of [rig.leftKnee, rig.rightKnee, rig.leftAnkle, rig.rightAnkle]) j.rotation.x = 0;
      rig.leftElbow.rotation.x = -0.12; rig.rightElbow.rotation.x = -0.12;
    };

    if (t < 7) {
      // 1 · Vuelo sobre el Pacífico, órbita lenta alrededor del avión.
      const a = part(0, 7);
      caption = 'Después de escapar a España, Diego vuelve a su país.';
      subtitle = 'Vuelo Madrid → Lima · Sobre el Pacífico';
      plane.position.set(lerp(-900, -640, a), lerp(130, 92, a), lerp(-600, AIRPORT.runwayZ, a));
      plane.rotation.set(0.02, lerp(2.3, Math.PI / 2, a), Math.sin(t) * 0.03);
      const ang = lerp(2.7, 0.8, a);
      cam.set(plane.position.x + Math.sin(ang) * 40, plane.position.y + lerp(7, 15, a), plane.position.z + Math.cos(ang) * 40);
      this.camera.lookAt(plane.position.x + 4, plane.position.y - 1, plane.position.z);
      rg.visible = false;
    } else if (t < 14) {
      // 2 · Pasada rasante sobre la costa: cámara fija abajo, el avión cruza.
      const a = part(7, 14);
      caption = 'Lima, Perú · 6:40 p.m. · La garúa cubre el Callao';
      subtitle = 'Costa Verde · Aproximación final';
      plane.position.set(lerp(-700, -420, sstep(a)), lerp(70, 40, a), AIRPORT.runwayZ);
      plane.rotation.set(0, Math.PI / 2, Math.sin(t * 0.8) * 0.02);
      cam.set(-560, 14 + a * 3, AIRPORT.runwayZ + 52);
      this.camera.lookAt(plane.position.x, plane.position.y, plane.position.z);
      rg.visible = false;
    } else if (t < 20) {
      // 3 · Aterrizaje, travelling lateral que acompaña la carrera de aterrizaje.
      const a = part(14, 20);
      caption = 'Aeropuerto Internacional Jorge Chávez';
      subtitle = 'Pista 15 · Callao';
      const touch = THREE.MathUtils.smoothstep(a, 0, 0.62);
      plane.position.set(lerp(-380, 40, 1 - (1 - a) * (1 - a)), lerp(30, 3.2, touch), AIRPORT.runwayZ);
      plane.rotation.set(lerp(0.05, 0, touch), Math.PI / 2, 0);
      cam.set(plane.position.x + lerp(-26, 10, a), lerp(6, 3.2, a), AIRPORT.runwayZ + lerp(34, 22, a));
      this.camera.lookAt(plane.position.x + 2, plane.position.y + 1, plane.position.z);
      rg.visible = false;
    } else if (t < 27) {
      // 4 · Diego sale de la terminal; travelling lateral siguiendo el paso.
      const a = part(20, 27);
      caption = a < 0.55 ? '' : 'Diego: «Tres años… y Lima sigue oliendo a garúa y a pollo a la brasa»';
      subtitle = 'Salida de pasajeros · Terminal';
      plane.position.set(40, 3.2, AIRPORT.runwayZ);
      const z = lerp(standZ - 21, standZ, sstep(Math.min(1, a / 0.9)));
      const walking = a < 0.9;
      const ph = t * 7.2;
      this.px = standX; this.pz = z; this.py = groundHeightAt(standX, z);
      rg.visible = true; rg.position.set(standX, this.py, z); rg.rotation.y = 0;
      rig.bodyPivot.position.y = walking ? Math.abs(Math.sin(ph)) * 0.05 : 0;
      rig.leftLegPivot.rotation.x = walking ? Math.sin(ph) * 0.7 : 0;
      rig.rightLegPivot.rotation.x = walking ? -Math.sin(ph) * 0.7 : 0;
      rig.leftArmPivot.rotation.x = walking ? -Math.sin(ph) * 0.5 : 0;
      rig.rightArmPivot.rotation.x = walking ? Math.sin(ph) * 0.5 : 0;
      rig.leftKnee.rotation.x = walking ? 0.1 + Math.max(0, -Math.cos(ph + 0.45)) * 0.55 : 0;
      rig.rightKnee.rotation.x = walking ? 0.1 + Math.max(0, Math.cos(ph + 0.45)) * 0.55 : 0;
      rig.leftAnkle.rotation.x = 0; rig.rightAnkle.rotation.x = 0;
      rig.leftElbow.rotation.x = walking ? -0.15 : -0.1; rig.rightElbow.rotation.x = walking ? -0.15 : -0.1;
      cam.set(standX + lerp(5.4, 3.2, a), this.py + lerp(1.0, 1.7, a), z + lerp(1.0, 3.4, a));
      this.camera.lookAt(standX, this.py + 1.25, z + 0.6);
      shake(0.012);
    } else if (t < 33) {
      // 5 · Primer plano: mira la ciudad y respira hondo.
      const a = part(27, 33);
      caption = a < 0.15 ? '' : 'Diego: «Mamá decía que Lima te cobra lo que le debes. Esta vez vengo a cobrarme yo»';
      subtitle = 'Miraflores · Lima';
      this.px = standX; this.pz = standZ; this.py = groundHeightAt(standX, standZ);
      rg.visible = true; rg.position.set(standX, this.py, standZ); rg.rotation.y = 0;
      idlePose(0.018);
      rig.headGroup.rotation.y = Math.sin(a * Math.PI * 1.6) * 0.5;
      rig.headGroup.rotation.x = -0.06 + Math.sin(a * 3) * 0.04;
      cam.set(standX + lerp(-0.7, -0.35, a), this.py + 1.66, standZ + lerp(2.4, 1.35, sstep(a)));
      this.camera.lookAt(standX, this.py + 1.62, standZ);
      shake(0.004);
    } else if (t < 40) {
      // 6 · Llamada del Tío Lucho: saca el celular y contesta.
      const a = part(33, 40);
      this.px = standX; this.pz = standZ; this.py = groundHeightAt(standX, standZ);
      rg.visible = true; rg.position.set(standX, this.py, standZ); rg.rotation.y = 0;
      if (!this.phoneProp) {
        this.phoneProp = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.014), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.5 }));
        const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.1), new THREE.MeshBasicMaterial({ color: 0x7dd3fc }));
        screen.position.z = 0.0075; this.phoneProp.add(screen);
        this.phoneProp.position.set(0, -0.27, 0.04);
        rig.rightElbow.add(this.phoneProp);
      }
      const ringing = a < 0.2;
      const up = sstep(THREE.MathUtils.clamp((a - 0.1) / 0.12, 0, 1)) * (1 - sstep(THREE.MathUtils.clamp((a - 0.9) / 0.1, 0, 1)));
      caption = ringing ? 'Llamada entrante · Tío Lucho'
        : a < 0.55 ? 'Tío Lucho: «¡Sobrino! Bienvenido. Los de Armendáriz se han adueñado de medio Miraflores».'
          : 'Tío Lucho: «Ven a verme al parque Kennedy. Aquí hay mucho por recuperar»';
      subtitle = 'Llamada · Tío Lucho';
      idlePose(0.012);
      rig.rightArmPivot.rotation.x = -1.35 * up;
      rig.rightElbow.rotation.x = -1.6 * up - 0.12 * (1 - up);
      rig.rightArmPivot.rotation.z = -0.55 * up;
      rig.headGroup.rotation.z = -0.1 * up;
      rig.headGroup.rotation.y = 0.12 * up;
      cam.set(standX + lerp(-2.6, -1.9, a), this.py + 1.4, standZ + lerp(3.4, 2.7, a));
      this.camera.lookAt(standX, this.py + 1.45, standZ);
      shake(0.006);
    } else if (t < 46) {
      // 7 · Grúa: órbita ascendente alrededor de Diego con la ciudad detrás.
      const a = part(40, 46);
      caption = 'Diego: «Esta vez no voy a huir. Vengo a recuperar lo mío»';
      subtitle = 'Lima · Perú';
      if (this.phoneProp) { this.phoneProp.parent?.remove(this.phoneProp); this.phoneProp = null; }
      this.px = standX; this.pz = standZ; this.py = groundHeightAt(standX, standZ);
      rg.visible = true; rg.position.set(standX, this.py, standZ); rg.rotation.y = 0;
      idlePose(0.015);
      rig.headGroup.rotation.set(-0.04, 0, 0);
      rig.rightArmPivot.rotation.z = 0;
      const ang = lerp(-0.2, -2.2, sstep(a));
      const rad = lerp(4.2, 9.5, a);
      cam.set(standX + Math.sin(ang) * rad, this.py + lerp(1.3, 5.2, sstep(a)), standZ + Math.cos(ang) * rad);
      this.camera.lookAt(standX, this.py + lerp(1.55, 3.4, a), standZ);
      shake(0.004);
    } else if (t < PROLOGUE_DURATION) {
      // 8 · La cámara vuelve a la espalda del jugador y cede el control.
      const a = part(46, PROLOGUE_DURATION);
      const ease = sstep(a);
      caption = 'Parque Kennedy, Miraflores · Diego está de regreso';
      subtitle = 'El juego empieza';
      rg.visible = true; rg.position.set(this.px, this.py, this.pz); rg.rotation.y = this.pAngle;
      idlePose(0.01);
      const fromX = standX + Math.sin(-2.2) * 9.5, fromY = this.py + 5.2, fromZ = standZ + Math.cos(-2.2) * 9.5;
      cam.set(
        lerp(fromX, this.px + Math.sin(this.camYaw) * this.camDist, ease),
        lerp(fromY, this.py + 1.48 + Math.sin(this.camPitch) * this.camDist, ease),
        lerp(fromZ, this.pz + Math.cos(this.camYaw) * this.camDist, ease)
      );
      this.camera.lookAt(lerp(standX, this.px, ease), lerp(this.py + 3.4, this.py + 1.48, ease), lerp(standZ, this.pz, ease));
    } else {
      this.skipCinematic();
      return;
    }

    // Lente por plano: teleobjetivo en la costa, focal normal en el aterrizaje, lente larga en primeros planos.
    {
      const lp = (a: number, b: number, f: number, to: number) => lerp(a, b, part(f, to));
      const fovNow = t < 7 ? lp(46, 38, 0, 7) : t < 14 ? lp(30, 24, 7, 14) : t < 20 ? lp(38, 46, 14, 20)
        : t < 27 ? lp(40, 34, 20, 27) : t < 33 ? lp(34, 28, 27, 33) : t < 40 ? lp(32, 36, 33, 40)
        : t < 46 ? lp(40, 46, 40, 46) : lerp(46, this.currentFov, easeInOut(part(46, PROLOGUE_DURATION)));
      this.camera.fov = fovNow;
      this.camera.updateProjectionMatrix();
    }
    // Subtítulos, voces y fundidos a negro entre planos.
    if (caption !== this.cinematicCaption) {
      this.cinematicCaption = caption;
      const spoken = caption.match(/^([^:]{2,48}):\s*«([\s\S]+)»\.?$/);
      if (spoken) void soundEngine.playVoiceLine(spoken[1].trim(), spoken[2].trim());
      else soundEngine.stopVoice();
    }
    this.cinematicSubtitle = subtitle;
    let fade = Math.max(0, 1 - t / 1.6);
    for (const cut of [7, 14, 20, 27, 33, 40]) fade = Math.max(fade, THREE.MathUtils.clamp(1 - Math.abs(t - cut) / 0.4, 0, 1) * 0.9);
    this.cinematicFade = fade;
    this.scene.getObjectByName('sky')?.position.set(cam.x, 0, cam.z);
    this.pushHUD(false);
  }

  private endPrologue() {
    if (this.airliner) {
      this.scene.remove(this.airliner);
      this.airliner = null;
    }
    this.playerRig.group.visible = true;
    this.playerRig.group.position.set(this.px, this.py, this.pz);
    this.playerRig.group.rotation.y = this.pAngle;
    if (this.phoneProp) { this.phoneProp.parent?.remove(this.phoneProp); this.phoneProp = null; }
    const r = this.playerRig;
    for (const arm of [r.leftArmPivot, r.rightArmPivot]) arm.rotation.set(0, 0, 0);
    for (const leg of [r.leftLegPivot, r.rightLegPivot]) leg.rotation.set(0, 0, 0);
    this.resetJoints();
    r.headGroup.rotation.set(0, 0, 0);
    r.bodyPivot.rotation.set(0, 0, 0);
    r.bodyPivot.position.y = 0;
    soundEngine.stopVoice();
    this.cinematicSubtitle = '';
    this.cinematicFade = 0;
    if (this.mission) { this.missionBeacon.visible = true; this.missionRing.visible = true; }
  }

  private beginEntryTransition(
    focus: THREE.Vector3,
    destination: { x: number; y: number; z: number } | null = null
  ) {
    if (this.entryTransition || this.cinematicActive) return;
    const target = destination
      ? new THREE.Vector3(destination.x + Math.sin(this.camYaw) * 3.2, destination.y + 2.1, destination.z + Math.cos(this.camYaw) * 3.2)
      : new THREE.Vector3(focus.x + 2.8, focus.y + 2.1, focus.z + 4.2);
    this.entryTransition = {
      elapsed: 0,
      duration: destination ? 1.05 : 1.25,
      fromCamera: this.camera.position.clone(),
      toCamera: target,
      focus: focus.clone(),
      destination,
      arrived: false,
    };
    this.pvx = this.pvy = this.pvz = 0;
    this.cinematicFade = 0;
    this.pushHUD(false);
  }

  private updateEntryTransition(dt: number) {
    const transition = this.entryTransition;
    if (!transition) return;
    transition.elapsed = Math.min(transition.duration, transition.elapsed + dt);
    const t = transition.elapsed / transition.duration;
    const smooth = t * t * (3 - 2 * t);
    if (transition.destination && !transition.arrived && t >= 0.5) {
      this.px = transition.destination.x;
      this.py = transition.destination.y;
      this.pz = transition.destination.z;
      this.playerRig.group.position.set(this.px, this.py, this.pz);
      this.playerRig.group.rotation.y = this.pAngle;
      this.pvx = this.pvy = this.pvz = 0;
      transition.arrived = true;
      transition.fromCamera.copy(transition.toCamera);
      transition.toCamera.set(this.px + Math.sin(this.camYaw) * this.camDist, this.py + 2.0, this.pz + Math.cos(this.camYaw) * this.camDist);
      transition.focus.set(this.px, this.py + 1.15, this.pz);
    }
    this.camera.position.lerpVectors(transition.fromCamera, transition.toCamera, smooth);
    this.camera.lookAt(transition.focus);
    this.cinematicFade = THREE.MathUtils.clamp(1 - Math.abs(t - 0.5) / 0.13, 0, 0.92);
    this.scene.getObjectByName('sky')?.position.set(this.camera.position.x, 0, this.camera.position.z);
    this.pushHUD(false);
    if (t >= 1) {
      this.entryTransition = null;
      this.cinematicFade = 0;
      this.pushHUD(true);
    }
  }

  private ugBlend = 0;
  private ugCeiling: THREE.Mesh | null = null;
  private ugSavedBg: THREE.Color | null = null;
  private ugSavedFog: THREE.FogExp2 | null = null;

  /** Subterráneo cerrado: sin cielo ni ciudad a la vista, techo oscuro, niebla corta y luz fría. */
  private updateUndergroundAmbience(dt: number) {
    const under = this.py < -9 && !this.freeCamera;
    this.ugBlend = THREE.MathUtils.damp(this.ugBlend, under ? 1 : 0, 6, dt);
    if (!this.ugCeiling) {
      const mat = new THREE.MeshBasicMaterial({ color: 0x141a22, side: THREE.FrontSide });
      this.ugCeiling = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000).rotateX(Math.PI / 2), mat);
      this.ugCeiling.position.set(900, -6.6, -200);
      this.ugCeiling.visible = false;
      this.scene.add(this.ugCeiling);
    }
    this.ugCeiling.visible = this.ugBlend > 0.4 && this.py < -9.5;
    if (this.ugBlend > 0.02) {
      if (!this.ugSavedBg) { this.ugSavedBg = (this.scene.background as THREE.Color).clone(); this.ugSavedFog = this.scene.fog as THREE.FogExp2; }
      const dark = new THREE.Color(0x0d131a);
      const bg = this.scene.background as THREE.Color;
      bg.copy(this.ugSavedBg).lerp(dark, this.ugBlend);
      const fog = this.scene.fog as THREE.FogExp2;
      fog.color.copy(bg);
      fog.density = THREE.MathUtils.lerp(0.0011, 0.011, this.ugBlend);
    } else if (this.ugSavedBg) {
      this.ugSavedBg = null; this.ugSavedFog = null;
      this.applyWeatherVisuals(this.weather);
    }
  }

  private updateGame(dt: number, elapsed: number) {
    if (this.wardrobeOpen) {
      this.updateWardrobeScene(dt, elapsed);
      this.stepTransform(dt);
      return;
    }
    this.body.tick(dt);
    this.updateUndergroundAmbience(dt);
    // La saciedad baja gradualmente; no modifica peso ni apariencia del personaje.
    this.hunger = Math.max(0, this.hunger - 0.018 * dt);
    this.wardrobe.tick(dt);
    this.wardrobeMorphTimer += dt;
    if (this.wardrobeMorphTimer > 1.5) {
      this.wardrobeMorphTimer = 0;
      this.wardrobe.updateBodyMorph(this.body.morph());
    }
    this.updateReactions(dt);
    // Freeze active simulation when full-screen Pause/Map menu is open
    if (this.pauseMenuOpen) {
      this.updateInteriorsAndDoors(dt * 0.15);
      return;
    }

    // Continuous 24-hour Lima day-night cycle (1 full 24h cycle ~ 240 real seconds)
    if (this.autoTimeCycle && !this.weaponWheelOpen) {
      this.timeOfDayHours = (this.timeOfDayHours + dt * 0.1) % 24;
      this.applyWeatherVisuals(this.weather);
    }

    if (this.entryTransition) {
      this.updateTrafficAI(dt, elapsed);
      this.updateInteriorsAndDoors(dt);
      this.updateEntryTransition(dt);
      return;
    }

    // Story cinematics freeze gameplay but leave the city traffic alive in the background.
    if (this.cinematicActive) {
      this.updateTrafficAI(dt, elapsed);
      if (this.missionCinematic) this.updateMissionCinematic(dt);
      else this.updateOpeningCinematic(dt);
      return;
    }

    if (this.flyingAircraft && this.controllableAircraft) {
      this.updateAircraft(dt);
      this.updateTrafficAI(dt, elapsed);
      this.updateInteriorsAndDoors(dt);
      this.updateCamera(dt);
      return;
    }

    if (this.metroRide) {
      const train = this.metroRideLine === 'sierra' ? this.world.sierraMetroTrain! : this.metroRideLine === 'elevated' ? this.world.metroTrain : this.world.metroUndergroundTrain;
      this.px = train.position.x;
      this.py = this.metroRideLine === 'elevated' ? 17.4 : -9.75;
      this.pz = train.position.z;
      this.pvx = this.pvy = this.pvz = 0;
      this.playerRig.group.visible = false;
      this.updateCamera(dt);
      return;
    }
    if (this.metroBoardingTimer > 0 || this.liftTimer > 0 || this.ferry.passenger) {
      this.pvx = this.pvy = this.pvz = 0;
      this.updateCamera(dt);
      return;
    }
    if(this.seatedAt) {
      this.pvx=this.pvy=this.pvz=0;
      const seat = this.seatedAt;
      this.seatBlend = THREE.MathUtils.clamp(this.seatBlend + (this.seatStanding ? -dt / 0.45 : dt / 0.6), 0, 1);
      const b = this.seatBlend * this.seatBlend * (3 - 2 * this.seatBlend);
      const hop = Math.sin(Math.PI * this.seatBlend) * 0.1;
      this.px = this.seatFrom.x + (seat.x - this.seatFrom.x) * b;
      this.pz = this.seatFrom.z + (seat.z - this.seatFrom.z) * b;
      this.py = this.seatFrom.y + (seat.y - this.seatFrom.y) * b;
      this.pAngle = seat.yaw;
      const r = this.playerRig;
      r.group.position.set(this.px, this.py + hop, this.pz);
      // Gira suavemente hacia la orientación del asiento
      let dy = seat.yaw - r.group.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      r.group.rotation.y += dy * Math.min(1, dt * 12);
      const tt = this.timer.getElapsed();
      const calm = b > 0.95 ? 1 : 0;
      const breath = Math.sin(tt * 1.6) * 0.008 * calm;
      // Cambio de postura ocasional: el cuerpo se recuesta o se inclina un poco
      const shift = Math.sin(tt * 0.23) * Math.sin(tt * 0.61) * 0.05 * calm;
      r.bodyPivot.position.y = THREE.MathUtils.damp(r.bodyPivot.position.y, -0.22 * b + breath, 14, dt);
      r.bodyPivot.rotation.x = THREE.MathUtils.damp(r.bodyPivot.rotation.x, -0.1 * b + shift, 6, dt);
      r.bodyPivot.rotation.y = THREE.MathUtils.damp(r.bodyPivot.rotation.y, Math.sin(tt * 0.31) * 0.05 * calm, 4, dt);
      const j = (o: THREE.Object3D, v: number, k = 12) => { o.rotation.x = THREE.MathUtils.damp(o.rotation.x, v, k, dt); };
      j(r.leftLegPivot, -1.5 * b + 0.03 * Math.sin(tt * 0.4) * calm); j(r.rightLegPivot, -1.5 * b - 0.03 * Math.sin(tt * 0.4) * calm);
      j(r.leftKnee, 1.5 * b); j(r.rightKnee, 1.5 * b);
      j(r.leftAnkle, 0); j(r.rightAnkle, 0);
      j(r.leftArmPivot, -0.5 * b); j(r.rightArmPivot, -0.5 * b);
      j(r.leftElbow, -0.75 * b); j(r.rightElbow, -0.75 * b);
      r.headGroup.rotation.y = THREE.MathUtils.damp(r.headGroup.rotation.y, Math.sin(tt * 0.37) * 0.16 * calm, 3, dt);
      r.headGroup.rotation.x = THREE.MathUtils.damp(r.headGroup.rotation.x, 0.06 * b + Math.sin(tt * 0.9) * 0.02 * calm, 4, dt);
      if (this.seatStanding && this.seatBlend <= 0) this.finishStand();
      this.updateTrafficAI(dt,elapsed);
      this.updateInteriorsAndDoors(dt);
      this.updateCamera(dt);
      return;
    }

    // Bullet Time (0.25x dilation) while Weapon Wheel is held open
    this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
    this.finisherSlowTimer = Math.max(0, this.finisherSlowTimer - dt);
    this.fovPunch = THREE.MathUtils.damp(this.fovPunch, 0, 9, dt);
    const targetDilation = this.weaponWheelOpen ? 0.25 : this.hitStopTimer > 0 ? 0.05 : this.finisherSlowTimer > 0 ? 0.3 : 1.0;
    this.timeDilation = THREE.MathUtils.damp(this.timeDilation, targetDilation, 14, dt);
    const simDt = dt * this.timeDilation;

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.bannerMessage = null;
    }
    for (let i = this.notifications.length - 1; i >= 0; i--) {
      this.notifications[i].ttl -= dt;
      if (this.notifications[i].ttl <= 0) {
        this.notifications.splice(i, 1);
      }
    }

    if (!this.isAiming && !this.isMouseFiring && !this.isReloading && !this.weaponWheelOpen) {
      this.weaponHudTimer = Math.max(0, this.weaponHudTimer - dt);
    } else {
      this.weaponHudTimer = 3.8;
    }

    this.fireCooldown = Math.max(0, this.fireCooldown - simDt);
    this.dashCooldown = Math.max(0, this.dashCooldown - simDt);
    if (this.meleeGuardHeld) this.meleeGuardTimer += simDt;
    this.meleeSwingTimer = Math.max(0, this.meleeSwingTimer - simDt);
    if (this.meleePending) {
      this.meleeHitTimer -= simDt;
      if (this.meleeHitTimer <= 0) {
        const m = this.meleePending; this.meleePending = null;
        this.performMeleeStrike(m.damage, m.range, m.heavy, m.kick, m.style);
      }
    }
    if (this.meleeComboTimer > 0 && (this.meleeComboTimer -= simDt) <= 0) this.meleeCombo = 0;
    this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - simDt);
    this.collisionCooldown = Math.max(0, this.collisionCooldown - simDt);
    this.swimSplashCooldown = Math.max(0, this.swimSplashCooldown - simDt);
    this.hitMarkerAlpha = Math.max(0, this.hitMarkerAlpha - dt * 4.5);
    this.recoilOffset = THREE.MathUtils.damp(this.recoilOffset, 0, 14, dt);
    this.sprayHeat = Math.max(0, this.sprayHeat - dt * 4.5);
    this.crosshairSpread = THREE.MathUtils.damp(this.crosshairSpread, 0, 10, dt);
    this.camShake = Math.max(0, this.camShake - dt * 1.8);
    this.cinematicBlend = Math.max(0, this.cinematicBlend - dt * 0.9);

    this.playerRig.muzzleFlash.visible = this.muzzleFlashTimer > 0;

    if (this.isReloading) {
      this.reloadTimer -= simDt;
      if (this.reloadTimer <= 0) {
        this.isReloading = false;
        const spec = WEAPONS_BY_ID[this.currentWeaponId];
        const ws = this.weapons.find((w) => w.id === this.currentWeaponId);
        if (ws && spec.magSize > 0) {
          const needed = spec.magSize - ws.ammoInMag;
          const take = Math.min(needed, ws.reserveAmmo);
          ws.ammoInMag += take;
          ws.reserveAmmo -= take;
        }
      }
    }

    if (!this.freeCamera) {
      if (this.isMouseFiring && WEAPONS_BY_ID[this.currentWeaponId].fireMode === 'auto') {
        this.tryFireWeapon();
      }
      if (this.carjack) {
        this.updateCarjack(simDt);
      } else if (this.playerRagdoll) {
        this.updateKnockdown(simDt);
      } else if (!this.activeVehicle) {
        this.updatePlayerOnFoot(simDt, elapsed);
        this.stepTransform(simDt);
        this.stepEnergyBeam(simDt);
      } else {
        if (this.transform) { if (!this.transform.swapped) this.transform.onMid(); this.transform = null; if (this.transformFx) this.transformFx.group.visible = false; }
        this.updatePlayerDriving(simDt);
      }
    }

    this.surfaceLabel = this.getSurfaceInfo(this.px, this.pz).label;

    this.updateTowRecovery(dt);
    this.updateInteriorsAndDoors(dt);
    this.updateRobbery(dt);
    this.trafficAiAccumulator += simDt;
    if (this.trafficAiAccumulator >= 1 / 30) {
      const trafficDt = Math.min(this.trafficAiAccumulator, 0.1);
      this.trafficAiAccumulator = 0;
      this.updateTrafficAI(trafficDt, elapsed);
    }
    this.resolveAllVehicleCollisions();
    this.policeAiAccumulator += simDt;
    if (this.policeAiAccumulator >= 1 / 30) {
      const policeDt = Math.min(this.policeAiAccumulator, 0.1);
      this.policeAiAccumulator = 0;
      this.updatePendingCompanions(policeDt);
      this.updateEnemiesAndPolice(policeDt, elapsed);
    }
    this.updateHelicopter(simDt, elapsed);
    this.updateProjectiles(simDt);
    this.checkPickupsAndMissions();

    const curDistrict = this.freeCamera
      ? getDistrictName(this.freeCamX, this.freeCamZ)
      : getDistrictName(this.px, this.pz);
    if (this.lastDistrictName && curDistrict !== this.lastDistrictName) {
      this.pushNotification(`Zona: ${curDistrict}`, 'info');
    }
    this.lastDistrictName = curDistrict;

    if (this.freeCamera) {
      this.updateFreeCamera(dt);
    } else {
      this.updateCamera(dt);
      this.checkCrosshairOverEnemy();
    }
  }

  /** Objetivo del robo en curso: caja/bóveda del mapa o caja virtual de un empleado. */
  private activeRobberySpot() {
    const r = this.activeRobbery;
    if (!r) return undefined;
    return r.virtual ?? this.world.interiorLootSpots.find((entry) => entry.id === r.spotId);
  }

  /** Robo apuntando a un empleado (cajero, vendedor, mozo...): usa la caja cercana o una caja virtual. */
  private tryThreatenAttendant(camPos: THREE.Vector3, camDir: THREE.Vector3, minT: number, maxT: number): boolean {
    for (const e of this.enemies) {
      if (!e.post || e.hp <= 0 || /Boletería|Recepcionista/.test(e.post.label)) continue;
      const tx = e.x, ty = e.y + 1.1, tz = e.z;
      const dx = tx - camPos.x, dy = ty - camPos.y, dz = tz - camPos.z;
      const proj = dx * camDir.x + dy * camDir.y + dz * camDir.z;
      if (proj < minT || proj > Math.min(maxT, 26)) continue;
      const miss = Math.hypot(camPos.x + camDir.x * proj - tx, camPos.y + camDir.y * proj - ty, camPos.z + camDir.z * proj - tz);
      if (miss > 0.95) continue;
      const interiorId = this.insideInteriorId;
      // Caja o bóveda más cercana al empleado dentro del mismo local.
      let best: InteriorLootSpot | null = null; let bestD = 14;
      for (const sp of this.world.interiorLootSpots) {
        if ((sp.kind !== 'register' && sp.kind !== 'vault') || sp.interiorId !== interiorId) continue;
        const d = Math.hypot(sp.x - e.x, sp.z - e.z);
        if (d < bestD) { best = sp; bestD = d; }
      }
      const who = e.post.label.split(' · ')[0].toLowerCase();
      if (best) {
        if (best.cooldown > 0) continue;
        this.aimTargetEnemy = false; this.aimTargetEntityId = null;
        const duration = best.kind === 'vault' ? 8 : 5;
        this.activeRobbery = { spotId: best.id, elapsed: 0, duration, radius: 11, attendantId: e.id };
        this.aimTargetLabel = `${e.post.label} · Robo iniciado`;
      } else {
        if (this.attendantRobberyCooldown.has(e.id)) continue;
        this.aimTargetEnemy = false; this.aimTargetEntityId = null;
        const reward = 220 + (e.id * 37) % 160;
        this.activeRobbery = {
          spotId: 'att_' + e.id, elapsed: 0, duration: 5, radius: 11, attendantId: e.id,
          virtual: { id: 'att_' + e.id, kind: 'register', interiorId: interiorId as string, x: e.x, z: e.z, rewardCash: reward, wantedIncrease: 1, cooldown: 0 },
        };
        this.aimTargetLabel = `${e.post.label} · Robo iniciado`;
      }
      this.showBanner(`¡Estás robando! ${who.charAt(0).toUpperCase() + who.slice(1)} entrega la caja: mantén el arma apuntada y quédate cerca.`, 3.2);
      this.pushHUD(true);
      return true;
    }
    return false;
  }

  private updateRobbery(dt: number) {
    for (const [id, t] of this.attendantRobberyCooldown) {
      if (t - dt <= 0) this.attendantRobberyCooldown.delete(id); else this.attendantRobberyCooldown.set(id, t - dt);
    }
    if (!this.activeRobbery) return;
    const spot = this.activeRobberySpot();
    if (!spot) {
      this.activeRobbery = null;
      this.pushHUD(true);
      return;
    }
    const att = this.activeRobbery.attendantId != null ? this.enemies.find((e) => e.id === this.activeRobbery!.attendantId) : undefined;
    const attGone = this.activeRobbery.attendantId != null && (!att || att.hp <= 0);
    if (attGone || Math.hypot(spot.x - this.px, spot.z - this.pz) > (this.activeRobbery.radius ?? 4.8) || this.activeVehicle || this.insideInteriorId !== spot.interiorId) {
      this.activeRobbery = null;
      this.showBanner(attGone ? 'Robo cancelado: el empleado ya no está' : 'Evento cancelado: saliste del área', 2.2);
      this.pushHUD(true);
      return;
    }
    this.activeRobbery.elapsed = Math.min(this.activeRobbery.duration, this.activeRobbery.elapsed + dt);
    if (this.activeRobbery.elapsed >= this.activeRobbery.duration) {
      this.money += spot.rewardCash;
      this.score += spot.rewardCash;
      spot.cooldown = spot.kind === 'vault' ? 90 : 55;
      if (this.activeRobbery.attendantId != null) this.attendantRobberyCooldown.set(this.activeRobbery.attendantId, 55);
      this.activeRobbery = null;
      soundEngine.playCashRegister();
      this.pushNotification(`Evento completado: +S/ ${spot.rewardCash}`, 'warning');
      if (spot.wantedIncrease > 0) {
        this.raiseWanted(Math.min(6, Math.max(this.wanted, spot.wantedIncrease)));
      }
      this.pushHUD(true);
    }
  }

  private updateInteriorsAndDoors(dt: number) {
    // Animate swinging doors smoothly & auto-close when player leaves far away
    for (const door of this.world.interiorDoors) {
      const cx = door.hingeX + Math.cos(door.baseAngle) * (door.width * 0.5);
      const cz = door.hingeZ - Math.sin(door.baseAngle) * (door.width * 0.5);
      if (door.isOpen && Math.hypot(cx - this.px, cz - this.pz) > 15) {
        door.isOpen = false;
        door.targetAngle = 0;
      }
      door.currentAngle = THREE.MathUtils.damp(door.currentAngle, door.targetAngle, 8, dt);
      door.pivot.rotation.y = door.baseAngle + door.currentAngle;
    }

    for (const spot of this.world.interiorLootSpots) {
      if (spot.cooldown > 0) {
        spot.cooldown = Math.max(0, spot.cooldown - dt);
      }
      spot.markerMesh.visible = spot.cooldown <= 0;
    }

    // Carga anticipada de interiores cercanos; mantiene montado el interior actual.
    const updateInteriorBundles = this.scene.userData.updateInteriorBundles as ((x: number, z: number, activeId?: string | null) => void) | undefined;
    updateInteriorBundles?.(this.px, this.pz, this.insideInteriorId);

    // Detect whether player is inside a seamless interior zone
    const activeZone = this.world.interiorZones.find(
      (z) => this.px >= z.minX && this.px <= z.maxX && this.pz >= z.minZ && this.pz <= z.maxZ && this.py < z.roofY
    );
    const prevId = this.insideInteriorId;
    this.insideInteriorId = activeZone ? activeZone.id : null;
    this.insideInteriorName = activeZone ? activeZone.name : null;
    updateInteriorBundles?.(this.px, this.pz, this.insideInteriorId);

    if (activeZone && prevId !== activeZone.id) {
      this.pushNotification(`Entraste a ${activeZone.name}`, 'success');
    }

    // Smooth Post-Processing Exposure transition between street and warm interior
    const targetExp = activeZone ? this.baseExposure + 0.24 : this.baseExposure;
    this.renderer.toneMappingExposure = THREE.MathUtils.damp(
      this.renderer.toneMappingExposure,
      targetExp,
      6,
      dt
    );

    // Web Audio Low-Pass Filter: Bullet Time (480 Hz) > Closed-door Interior Occlusion (950 Hz) > Open (22 kHz)
    if (this.weaponWheelOpen) {
      soundEngine.setAudioLowPass(480);
    } else if (activeZone) {
      const zoneDoor = this.world.interiorDoors.find((d) => d.interiorId === activeZone.id);
      const muffled = zoneDoor && !zoneDoor.isOpen;
      soundEngine.setAudioLowPass(muffled ? 950 : 2800);
    } else {
      soundEngine.setAudioLowPass(22000);
    }
  }

  private checkCrosshairOverEnemy() {
    if (this.freeCamera || this.isSwimming || this.weaponWheelOpen || this.supplyMenuOpen || this.pauseMenuOpen || this.cinematicActive) {
      this.aimTargetEnemy = false;
      this.aimTargetLabel = null;
      this.aimTargetEntityId = null;
      return;
    }
    const camPos = this.camera.position;
    const camDir = _vec3A;
    this.camera.getWorldDirection(camDir);
    const minT = this.activeVehicle ? this.camDist + this.activeVehicle.halfWidth + 1 : 1.6;
    const maxT = WEAPONS_BY_ID[this.currentWeaponId].range;

    // Robo contextual: al apuntar con un arma de fuego directamente a la caja
    // registradora o bóveda dentro de su local, inicia el evento sin pulsar E.
    const canThreatenRegister = this.isAiming && !this.activeVehicle && !this.metroRide &&
      this.currentWeaponId !== 'fists' && this.currentWeaponId !== 'bat' && this.currentWeaponId !== 'crowbar' &&
      !this.marketMenuOpen && !this.wardrobeOpen;
    if (canThreatenRegister && !this.activeRobbery) {
      if (this.tryThreatenAttendant(camPos, camDir, minT, maxT)) return;
      for (const spot of this.world.interiorLootSpots) {
        if ((spot.kind !== 'register' && spot.kind !== 'vault') ||
            spot.cooldown > 0 || this.insideInteriorId !== spot.interiorId) continue;
        const targetY = spot.y + 1.05;
        const dx = spot.x - camPos.x, dy = targetY - camPos.y, dz = spot.z - camPos.z;
        const proj = dx * camDir.x + dy * camDir.y + dz * camDir.z;
        if (proj < minT || proj > Math.min(maxT, 32)) continue;
        const cx = camPos.x + camDir.x * proj;
        const cy = camPos.y + camDir.y * proj;
        const cz = camPos.z + camDir.z * proj;
        if (Math.hypot(cx - spot.x, cy - targetY, cz - spot.z) > 1.35) continue;
        // La línea de visión se valida contra geometría antigua del mapa y puede
        // marcar como bloqueada una caja que está dentro de una tienda válida.
        // La detección ya exige mira alineada, distancia corta y mismo interior.
        const duration = spot.kind === 'vault' ? 8 : 5;
        this.activeRobbery = { spotId: spot.id, elapsed: 0, duration };
        this.aimTargetEnemy = false;
        this.aimTargetLabel = spot.kind === 'vault' ? 'Bóveda · Robo iniciado' : 'Caja registradora · Robo iniciado';
        this.aimTargetEntityId = null;
        this.showBanner('¡Estás robando! Mantén el arma apuntada y permanece en el local.', 3.0);
        this.pushHUD(true);
        return;
      }
    }

    let foundHostile = false;
    let targetLabel: string | null = null;
    let targetId: number | null = null;

    for (const e of this.enemies) {
      const ex = e.x - camPos.x;
      const ey = e.y + 1.05 - camPos.y;
      const ez = e.z - camPos.z;
      const proj = ex * camDir.x + ey * camDir.y + ez * camDir.z;
      if (proj < minT || proj > maxT) continue;
      const cx = camPos.x + camDir.x * proj;
      const cy = camPos.y + camDir.y * proj;
      const cz = camPos.z + camDir.z * proj;
      if (Math.hypot(cx - e.x, cz - e.z) < 0.72 && Math.abs(cy - (e.y + 1.05)) < 0.95) {
        if (this.hasLineOfSight(this.px, this.pz, e.x, e.z)) {
          targetId = e.id;
          foundHostile =
            e.behaviorState === 'hostile' ||
            e.behaviorState === 'defensive' ||
            ((e.kind === 'police' || e.kind === 'suat') && this.wanted > 0);
          if (e.kind === 'citizen') {
            targetLabel = e.behaviorState === 'fleeing' ? 'Ciudadano · Huyendo' : 'Ciudadano · Pacífico';
          } else if (e.kind === 'merchant') {
            targetLabel = e.behaviorState === 'fleeing' ? 'Comerciante · Huyendo' : 'Comerciante · Pacífico';
          } else if (e.kind === 'gang') {
            targetLabel =
              e.behaviorState === 'hostile'
                ? 'Hostil · Banda'
                : e.behaviorState === 'defensive'
                ? 'Alerta · Banda'
                : 'Civil / Banda · Neutral';
          } else {
            targetLabel = this.wanted > 0 ? 'PNP / SUAT · Hostil' : 'Efectivo PNP · Patrulla';
          }
          break;
        }
      }
    }
    this.aimTargetEnemy = foundHostile;
    this.aimTargetLabel = targetLabel;
    this.aimTargetEntityId = targetId;
  }

  private updatePlayerOnFoot(dt: number, elapsed: number) {
    // Kill-Z & NaN safety net
    if (!Number.isFinite(this.py) || !Number.isFinite(this.px) || !Number.isFinite(this.pz) || this.py < -36) {
      this.px = 65;
      this.pz = -595;
      this.py = groundHeightAt(this.px, this.pz);
      this.pvx = 0;
      this.pvy = 0;
      this.pvz = 0;
      this.isSwimming = false;
      this.pushNotification('Reubicación automática por seguridad (Kill-Z)', 'warning');
    }

    const moveFwd = (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0) - (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0);
    const moveRight = (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0) - (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0);

    const waterY = waterSurfaceAt(this.px, this.pz);
    const floorBefore = metroFloorAt(this.px, this.pz, this.py) ?? sierraMetroFloorAt(this.px, this.pz, this.py, groundHeightAt) ?? groundHeightAt(this.px, this.pz);
    const deepWater = waterY !== null && floorBefore < waterY - 1.1;
    const wasSwimming = this.isSwimming;

    if (deepWater && (this.isSwimming || this.py <= waterY - 0.85)) {
      this.isSwimming = true;
      this.inCover = false;
      this.grounded = false;
      if (!wasSwimming) {
        soundEngine.playSplash();
        this.spawnParticles(this.px, waterY, this.pz, 0xbae6fd, 12);
        this.showBanner('Nadando · Shift Nado rápido · Espacio Orilla/Superficie · C Bucear', 2.4);
      }
    } else if (this.isSwimming && (waterY === null || floorBefore >= waterY - 0.85)) {
      this.isSwimming = false;
      this.swimDiveOffset = 0;
      this.playerRig.bodyPivot.rotation.set(0, 0, 0);
      this.playerRig.leftArmPivot.rotation.set(0, 0, 0);
    }

    const meleeGuarding = this.meleeGuardHeld && this.currentWeaponId === 'fists' && !this.activeVehicle && !this.isSwimming && this.stamina > 0;
    const sprinting = (this.keys['ShiftLeft'] || this.keys['ShiftRight']) && !this.inCover && !meleeGuarding && this.stamina > 5 && (moveFwd !== 0 || moveRight !== 0);
    if (meleeGuarding) {
      this.stamina = Math.max(0, this.stamina - 9 * dt);
      if (this.stamina <= 0) this.meleeGuardHeld = false;
    } else if (sprinting) {
      const bm = this.body.modifiers();
      this.stamina = Math.max(0, this.stamina - (this.isSwimming ? 16 : 22) * bm.staminaDrain * dt);
      if (!this.isSwimming) this.body.onSprint(dt);
    } else {
      const hungerRegen = this.hunger < 15 ? 0.55 : this.hunger < 35 ? 0.78 : 1;
      this.stamina = Math.min(100, this.stamina + 16 * this.body.modifiers().staminaRegen * hungerRegen * dt);
    }

    let wishX = 0;
    let wishZ = 0;
    if (moveFwd !== 0 || moveRight !== 0) {
      const fwdX = -Math.sin(this.camYaw);
      const fwdZ = -Math.cos(this.camYaw);
      const rightX = Math.cos(this.camYaw);
      const rightZ = -Math.sin(this.camYaw);
      wishX = fwdX * moveFwd + rightX * moveRight;
      wishZ = fwdZ * moveFwd + rightZ * moveRight;
      const len = Math.hypot(wishX, wishZ) || 1;
      wishX /= len;
      wishZ /= len;
    }

    if (this.ironManFlying && this.playerCharacter === 'ironman' && this.ironManSuitProgress >= 0.75) {
      this.updateIronManFlightMovement(dt, wishX, wishZ);
      return;
    }

    if (this.transform || this.beam) { wishX = 0; wishZ = 0; }

    if (this.isSwimming && waterY !== null) {
      const swimSpeed = sprinting ? 7.0 : 4.2;
      this.pvx = THREE.MathUtils.damp(this.pvx, wishX * swimSpeed, 5.5, dt);
      this.pvz = THREE.MathUtils.damp(this.pvz, wishZ * swimSpeed, 5.5, dt);

      if (this.keys['KeyC']) {
        this.swimDiveOffset = Math.min(1.6, this.swimDiveOffset + 1.8 * dt);
      } else {
        this.swimDiveOffset = THREE.MathUtils.damp(this.swimDiveOffset, 0, 5, dt);
      }

      if (this.keys['Space']) {
        this.swimDiveOffset = 0;
        if (floorBefore > waterY - 1.55) {
          this.isSwimming = false;
          this.pvy = 7.5;
          soundEngine.playSplash();
        }
      }

      this.px += this.pvx * dt;
      this.pz += this.pvz * dt;
      [this.px, this.pz] = this.resolveBuildingCollision(this.px, this.py, this.pz, 0.42);
      const floorY = groundHeightAt(this.px, this.pz);
      const targetWaterPy = Math.max(
        floorY + 0.25,
        waterY - 1.08 - this.swimDiveOffset + Math.sin(elapsed * 2.8) * 0.08
      );
      this.py = THREE.MathUtils.damp(this.py, targetWaterPy, 7, dt);
      this.pvy = 0;

      const horizSpeed = Math.hypot(this.pvx, this.pvz);
      if (horizSpeed > 0.4) {
        const targetAng = Math.atan2(this.pvx, this.pvz);
        let diff = targetAng - this.pAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.pAngle += diff * Math.min(1, dt * 8);
      }

      // Swimming posture & freestyle crawl strokes
      this.playerRig.group.position.set(this.px, this.py, this.pz);
      this.playerRig.group.rotation.y = this.pAngle;
      this.playerRig.bodyPivot.position.y = THREE.MathUtils.damp(this.playerRig.bodyPivot.position.y, 0, 10, dt);
      const swimTilt = horizSpeed > 0.6 ? 0.96 : 0.28;
      this.playerRig.bodyPivot.rotation.x = THREE.MathUtils.damp(this.playerRig.bodyPivot.rotation.x, swimTilt, 8, dt);

      this.walkCycle += dt * (horizSpeed > 0.6 ? (sprinting ? 11.5 : 8) : 3.2);
      const stroke = Math.sin(this.walkCycle);
      this.playerRig.leftArmPivot.rotation.x = -Math.PI * 0.55 + stroke * 1.15;
      this.playerRig.rightArmPivot.rotation.x = -Math.PI * 0.55 - stroke * 1.15;
      this.playerRig.leftLegPivot.rotation.x = -stroke * 0.55;
      this.playerRig.rightLegPivot.rotation.x = stroke * 0.55;
      this.playerRig.leftKnee.rotation.x = 0.25 + Math.max(0, stroke) * 0.5;
      this.playerRig.rightKnee.rotation.x = 0.25 + Math.max(0, -stroke) * 0.5;
      this.playerRig.leftElbow.rotation.x = -0.15 - Math.max(0, -stroke) * 0.9;
      this.playerRig.rightElbow.rotation.x = -0.15 - Math.max(0, stroke) * 0.9;

      if (horizSpeed > 0.8 && this.swimSplashCooldown <= 0) {
        this.swimSplashCooldown = sprinting ? 0.14 : 0.28;
        this.spawnParticles(this.px, waterY + 0.1, this.pz, 0xe0f2fe, 3);
      }
    } else {
      // Realistic metric locomotion speeds: walk 6.2 m/s, sprint 10.2 m/s, cover 3.8 m/s
      const baseSpeed = this.inCover ? 3.8 : sprinting ? 10.2 * this.body.modifiers().sprintSpeed : 6.2;
      if (this.dashTimer > 0) {
        this.dashTimer -= dt;
        const dashDirX = wishX !== 0 || wishZ !== 0 ? wishX : Math.sin(this.pAngle);
        const dashDirZ = wishX !== 0 || wishZ !== 0 ? wishZ : Math.cos(this.pAngle);
        this.pvx = dashDirX * 17.5;
        this.pvz = dashDirZ * 17.5;
      } else if (!this.swing) {
        const dampLambda = this.grounded ? 14 : 5;
        this.pvx = THREE.MathUtils.damp(this.pvx, wishX * baseSpeed, dampLambda, dt);
        this.pvz = THREE.MathUtils.damp(this.pvz, wishZ * baseSpeed, dampLambda, dt);
      }

      this.px += this.pvx * dt;
      this.pz += this.pvz * dt;
      const intendedX = this.px;
      const intendedZ = this.pz;
      [this.px, this.pz] = this.resolveBuildingCollision(this.px, this.py, this.pz, 0.42, true);

      // Si el cuerpo choca con una pared/objeto sólido, convertir la corrección
      // espacial del colisionador en un tropiezo breve y graduado por velocidad.
      const blockedX = intendedX - this.px;
      const blockedZ = intendedZ - this.pz;
      const blockedDistance = Math.hypot(blockedX, blockedZ);
      const collisionImpulse = blockedDistance / Math.max(dt, 1e-4);
      if (blockedDistance > 0.025 && collisionImpulse > 1.15 && this.playerStumbleTimer <= 0.08) {
        const sideImpulse = blockedX * Math.cos(this.pAngle) - blockedZ * Math.sin(this.pAngle);
        const direction = Math.sign(sideImpulse || (blockedX * Math.sin(this.pAngle) + blockedZ * Math.cos(this.pAngle)) || 1);
        this.playerStumbleTimer = THREE.MathUtils.clamp(0.16 + collisionImpulse * 0.018, 0.16, 0.48);
        this.playerStumbleStrength = direction * THREE.MathUtils.clamp(collisionImpulse * 0.012, 0.025, 0.19);
        this.playerRollVelocity += this.playerStumbleStrength * 2.2;
      }

      const towerStoryHeight = 4.2;
      const towerBaseY = groundHeightAt(0, -195);
      let towerFloor: number | null = null;
      const insideTower = Math.abs(this.px) <= 16.4 && Math.abs(this.pz + 195) <= 15.4;
      if (insideTower) {
        const level = THREE.MathUtils.clamp(Math.floor(Math.max(0, this.py - towerBaseY) / towerStoryHeight + 0.03), 0, 17);
        towerFloor = towerBaseY + level * towerStoryHeight;
        const stairFloor = towerStairFloor(this.px, this.pz, this.py, towerBaseY);
        if (stairFloor !== null) towerFloor = stairFloor;
      }
      const metroFloor = metroFloorAt(this.px, this.pz, this.py);
      const sierraFloor = sierraMetroFloorAt(this.px, this.pz, this.py, groundHeightAt);
      // Dentro de la caja transitable de Estación Central, la cota válida es
      // siempre la del andén; nunca se debe usar el terreno de superficie como fallback.
      const inCentralUnderground = this.py < -8 &&
        this.px >= 181 && this.px <= 209 &&
        this.pz >= -286 && this.pz <= -238;
      const floorY = towerFloor ?? metroFloor ?? sierraFloor ??
        (inCentralUnderground ? -12.15 : groundHeightAt(this.px, this.pz));
      this.pvy -= 22 * dt;
      this.py += this.pvy * dt;
      this.swingFailCooldown = Math.max(0, this.swingFailCooldown - dt);
      if (this.swing) this.stepSwing(dt, wishX, wishZ);

      if (this.py <= floorY) {
        this.py = floorY;
        this.pvy = 0;
        this.grounded = true;
        if (this.swing) this.releaseSwing();
      } else {
        this.grounded = false;
      }

      // Solid vehicle push-out & hit-and-run collision when on foot
      for (const v of this.vehicles) {
        if (v.isDestroyed) continue;
        const dx = this.px - v.x;
        const dz = this.pz - v.z;
        const cosA = Math.cos(-v.angle);
        const sinA = Math.sin(-v.angle);
        const localX = dx * cosA - dz * sinA;
        const localZ = dx * sinA + dz * cosA;
        const padW = v.halfWidth + 0.42;
        const padL = v.halfLength + 0.42;
        if (Math.abs(localX) < padW && Math.abs(localZ) < padL && Math.abs(this.py - v.y) < 2.2) {
          const ox = padW - Math.abs(localX);
          const oz = padL - Math.abs(localZ);
          let pushLX = 0;
          let pushLZ = 0;
          if (ox < oz) pushLX = localX >= 0 ? ox : -ox;
          else pushLZ = localZ >= 0 ? oz : -oz;
          const invCos = Math.cos(v.angle);
          const invSin = Math.sin(v.angle);
          this.px += pushLX * invCos - pushLZ * invSin;
          this.pz += pushLX * invSin + pushLZ * invCos;

          const carSpd = Math.abs(v.speed);
          if (carSpd > 8) {
            const kDist = Math.hypot(dx, dz) || 1;
            this.pvx = (dx / kDist) * carSpd * 0.7;
            this.pvz = (dz / kDist) * carSpd * 0.7;
            this.pvy = 4.5;
            this.playerStumbleTimer = 0.42;
            this.playerStumbleStrength = Math.min(0.22, carSpd * 0.009) * (dx * Math.cos(this.pAngle) - dz * Math.sin(this.pAngle) >= 0 ? 1 : -1);
            this.grounded = false;
            if (this.collisionCooldown <= 0) {
              this.collisionCooldown = 0.35;
              soundEngine.playCollision(Math.min(1, carSpd / 28));
              this.damagePlayer(Math.min(26, Math.round(carSpd * 0.85)));
            }
          }
        }
      }

      const horizSpeed = Math.hypot(this.pvx, this.pvz);
      const angleBeforeTurn = this.pAngle;
      if ((this.currentWeaponId !== 'bat' && this.currentWeaponId !== 'fists') || this.isAiming || this.isMouseFiring) {
        const targetAng = this.camYaw + Math.PI;
        let diff = targetAng - this.pAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.pAngle += diff * Math.min(1, dt * (this.isAiming || this.isMouseFiring ? 22 : 12));
      } else if (horizSpeed > 0.6) {
        const targetAng = Math.atan2(this.pvx, this.pvz);
        let diff = targetAng - this.pAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.pAngle += diff * Math.min(1, dt * 12);
      }

      let turnDelta = this.pAngle - angleBeforeTurn;
      while (turnDelta > Math.PI) turnDelta -= Math.PI * 2;
      while (turnDelta < -Math.PI) turnDelta += Math.PI * 2;
      this.playerYawRate = THREE.MathUtils.damp(this.playerYawRate, turnDelta / Math.max(dt, 1e-4), 10, dt);
      this.playerStumbleTimer = Math.max(0, this.playerStumbleTimer - dt);
      this.playerStumbleStrength = THREE.MathUtils.damp(this.playerStumbleStrength, 0, 5, dt);
      this.playerRig.group.position.set(this.px, this.py, this.pz);
      this.playerRig.group.rotation.y = this.pAngle;

      const movingOnFoot = horizSpeed > 0.7 && this.grounded;
      // Zona de peldaños de las estaciones elevadas y subterráneas. Se usa una
      // zancada más alta y balanceo compensado para que el personaje parezca subir.
      const stairStations = [-430, -320, 230];
      const onMetroStairs =
        ((this.px >= 147 && this.px <= 168) || (this.px >= 277 && this.px <= 298)) &&
        stairStations.some((z) => Math.abs(this.pz - (z === -320 ? -337 : z)) <= 3.2);
      // --- Marcha natural: amplitud y cadencia siguen la velocidad real (sin frenazos ni patinaje) ---
      const gaitTarget = movingOnFoot ? THREE.MathUtils.clamp(horizSpeed / 6.2, 0.35, 1.7) : 0;
      this.playerGaitAmp = THREE.MathUtils.damp(this.playerGaitAmp, gaitTarget, movingOnFoot ? 10 : 7, dt);
      const amp = this.playerGaitAmp;
      const gaitOn = amp > 0.03;
      if (gaitOn) this.walkCycle += dt * (onMetroStairs ? 9.6 : (6.2 + 2.4 * Math.min(1.7, horizSpeed / 6.2)) * (sprinting ? 1.15 : 1));
      const phase = this.walkCycle;
      const stepSign = Math.sign(Math.sin(phase));
      if (gaitOn && stepSign !== this.lastStepSign && this.grounded && !this.isSwimming && horizSpeed > 0.8) {
        this.soundscape.footstep(soundEngine.getBus(), this.surfaceLabel, horizSpeed, !!this.insideInteriorId, stepSign > 0);
      }
      this.lastStepSign = stepSign;
      const run = sprinting ? 1 : 0;
      const stride = Math.sin(phase) + 0.12 * Math.sin(2 * phase + 0.6);       // el paso no es una senoide pura
      const ampN = Math.min(1.25, amp);
      const legSwing = stride * ampN * (onMetroStairs ? 0.62 : 0.34 + run * 0.2);
      const armSwing = Math.sin(phase - 0.35) * ampN * (onMetroStairs ? 0.4 : 0.26 + run * 0.2);  // los brazos van un poco desfasados
      const rig = this.playerRig;
      // Modo combate: solo mientras pelea, apunta, recarga, esquiva o lo golpean; después de unos segundos vuelve a manos libres.
      if (this.isAiming || this.isMouseFiring || this.isReloading || this.meleeSwingTimer > 0 || this.meleeGuardHeld || this.dashTimer > 0 || this.playerStumbleTimer > 0 || this.weaponWheelOpen) this.combatReady = 4;
      else this.combatReady = Math.max(0, this.combatReady - dt);
      const relaxedArms = this.combatReady <= 0 && !this.swing && !this.inCover;
      { const wm = this.weaponMeshes[this.currentWeaponId]; if (wm) wm.visible = !(relaxedArms || this.swing); }
      // Flexión de rodilla: máxima al despegar el pie (primera mitad de la fase de balanceo)
      const swingBump = (ph: number) => Math.pow(Math.max(0, -Math.cos(ph + 0.45)), 1.25);
      // En escaleras el pie necesita despejar cada peldaño: aumenta la flexión
      // durante la fase de balanceo, sin alterar la zancada en terreno llano.
      const stairKneeLift = onMetroStairs ? 0.24 : 0;
      const kneeK = (0.5 + run * 0.65 + stairKneeLift) * ampN;
      const lKnee = 0.07 * Math.min(1, ampN) + kneeK * swingBump(phase);
      const rKnee = 0.07 * Math.min(1, ampN) + kneeK * swingBump(phase + Math.PI);
      const hipL = legSwing, hipR = -legSwing;
      rig.leftLegPivot.rotation.x = THREE.MathUtils.damp(rig.leftLegPivot.rotation.x, hipL, 18, dt);
      rig.rightLegPivot.rotation.x = THREE.MathUtils.damp(rig.rightLegPivot.rotation.x, hipR, 18, dt);
      rig.leftKnee.rotation.x = THREE.MathUtils.damp(rig.leftKnee.rotation.x, lKnee, 20, dt);
      rig.rightKnee.rotation.x = THREE.MathUtils.damp(rig.rightKnee.rotation.x, rKnee, 20, dt);
      // El pie intenta quedar plano: compensa cadera + rodilla (y levanta la punta al despegar)
      const stairToeClearance = onMetroStairs ? 0.12 : 0;
      rig.leftAnkle.rotation.x = THREE.MathUtils.damp(rig.leftAnkle.rotation.x, -(hipL + lKnee) * 0.8 + Math.max(0, hipL) * 0.25 - stairToeClearance * swingBump(phase), 20, dt);
      rig.rightAnkle.rotation.x = THREE.MathUtils.damp(rig.rightAnkle.rotation.x, -(hipR + rKnee) * 0.8 + Math.max(0, hipR) * 0.25 - stairToeClearance * swingBump(phase + Math.PI), 20, dt);
      // Codos: ligera flexión al caminar, brazos doblados al correr (más al adelantar el brazo)
      const elbowBase = 0.12 * Math.min(1, ampN) + run * 0.75 * Math.min(1, ampN);
      const lForward = Math.max(0, Math.sin(phase - 0.35));
      rig.leftArmPivot.rotation.x = THREE.MathUtils.damp(rig.leftArmPivot.rotation.x, -armSwing - (gaitOn ? 0.06 : 0), 12, dt);
      rig.leftElbow.rotation.x = THREE.MathUtils.damp(rig.leftElbow.rotation.x, -(elbowBase + lForward * ampN * (0.22 + run * 0.35) + (gaitOn ? 0 : 0.1)), 14, dt);
      rig.rightElbow.rotation.x = THREE.MathUtils.damp(rig.rightElbow.rotation.x, this.currentWeaponId === 'bat' || this.currentWeaponId === 'crowbar' ? -0.35 : -0.06, 12, dt);
      // Rebote del cuerpo: más alto con la pierna recta (apoyo medio), más bajo al contacto
      const bob = (0.5 + 0.5 * Math.cos(2 * phase)) * ampN * (onMetroStairs ? 0.05 : sprinting ? 0.05 : 0.03);
      // Respiración y cambio de peso cuando está quieto
      const t = this.timer.getElapsed();
      const idle = 1 - Math.min(1, amp * 2.5);
      const breath = Math.sin(t * 1.7) * 0.006 * idle;
      const targetBodyY = this.inCover ? -0.44 : bob + breath;
      rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, targetBodyY, 14, dt);
      const targetPitch = this.dashTimer > 0 ? -0.16 : this.inCover ? 0.24 : onMetroStairs && movingOnFoot ? -0.13 : -Math.min(0.14, amp * 0.07 * (1 + run * 0.7));
      rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, targetPitch, 7, dt);
      // Torsión de hombros contra caderas y cabeza estabilizada
      rig.bodyPivot.rotation.y = THREE.MathUtils.damp(rig.bodyPivot.rotation.y, -Math.sin(phase) * ampN * 0.07 + Math.sin(t * 0.5) * 0.012 * idle, 12, dt);
      const headLook = Math.sin(t * 0.37) * 0.07 * idle;
      rig.headGroup.rotation.x = THREE.MathUtils.damp(rig.headGroup.rotation.x, Math.sin(phase * 2) * 0.014 * ampN + Math.sin(t * 0.9) * 0.012 * idle, 5, dt);
      rig.headGroup.rotation.y = THREE.MathUtils.damp(rig.headGroup.rotation.y, -rig.bodyPivot.rotation.y * 0.9 + headLook, 6, dt);
      // La cadera contragira respecto al torso (el cuerpo gira entero, las piernas no).
      rig.leftLegPivot.rotation.y = THREE.MathUtils.damp(rig.leftLegPivot.rotation.y, -rig.bodyPivot.rotation.y * 0.75, 14, dt);
      rig.rightLegPivot.rotation.y = THREE.MathUtils.damp(rig.rightLegPivot.rotation.y, -rig.bodyPivot.rotation.y * 0.75, 14, dt);
      // Manos y pies: dedos semiflexionados, puño cerrado con puños o arma, punta del pie al despegar.
      if (rig.leftWrist && rig.rightWrist && rig.leftFingers && rig.rightFingers && rig.leftToe && rig.rightToe) {
        const fistMode = this.currentWeaponId === 'fists' && !relaxedArms;
        const hasGrip = fistMode || this.currentWeaponId === 'bat' || this.currentWeaponId === 'crowbar' || true;
        const relaxed = -0.32 - Math.sin(t * 0.9) * 0.04 - ampN * 0.1;
        rig.leftFingers.rotation.x = THREE.MathUtils.damp(rig.leftFingers.rotation.x, fistMode ? -1.45 : relaxed, 16, dt);
        rig.rightFingers.rotation.x = THREE.MathUtils.damp(rig.rightFingers.rotation.x, relaxedArms ? relaxed : hasGrip ? (fistMode ? -1.45 : -1.15) : relaxed, 16, dt);
        rig.leftWrist.rotation.x = THREE.MathUtils.damp(rig.leftWrist.rotation.x, -rig.leftElbow.rotation.x * 0.3 + 0.08, 10, dt);
        rig.rightWrist.rotation.x = THREE.MathUtils.damp(rig.rightWrist.rotation.x, fistMode ? 0 : -rig.rightElbow.rotation.x * 0.3 + 0.08, 10, dt);
        rig.leftToe.rotation.x = THREE.MathUtils.damp(rig.leftToe.rotation.x, -Math.max(0, -hipL) * 1.1, 16, dt);
        rig.rightToe.rotation.x = THREE.MathUtils.damp(rig.rightToe.rotation.x, -Math.max(0, -hipR) * 1.1, 16, dt);
      }
      if (!gaitOn) {
        rig.leftArmPivot.rotation.x = THREE.MathUtils.damp(rig.leftArmPivot.rotation.x, Math.sin(t * 1.3) * 0.025, 6, dt);
      }

      if (relaxedArms && (this.currentWeaponId === 'fists' || this.currentWeaponId === 'bat' || this.currentWeaponId === 'crowbar' || true)) {
        // Manos tranquilas: los brazos cuelgan y se balancean con el paso; sin guardia ni arma en la mano.
        const rg = this.playerRig;
        rg.rightArmPivot.rotation.x = THREE.MathUtils.damp(rg.rightArmPivot.rotation.x, armSwing + (gaitOn ? 0.06 : Math.sin(t * 1.1 + 1) * 0.025), 9, dt);
        rg.rightArmPivot.rotation.z = THREE.MathUtils.damp(rg.rightArmPivot.rotation.z, -0.06, 8, dt);
        rg.rightElbow.rotation.x = THREE.MathUtils.damp(rg.rightElbow.rotation.x, -(elbowBase + Math.max(0, -Math.sin(phase - 0.35)) * ampN * (0.22 + run * 0.35) + (gaitOn ? 0 : 0.1)), 12, dt);
      } else if (this.currentWeaponId === 'fists' || this.currentWeaponId === 'bat' || this.currentWeaponId === 'crowbar') {
        // Fases del golpe: preparación (0-30%), impacto rápido (30-55%), recuperación.
        const dur = this.meleeSwingDur;
        const u = this.meleeSwingTimer > 0 ? 1 - this.meleeSwingTimer / dur : 1;
        const swinging = this.meleeSwingTimer > 0;
        const ease = (x: number) => x * x * (3 - 2 * x);
        const wind = !swinging ? 0 : u < 0.3 ? ease(u / 0.3) : Math.max(0, 1 - (u - 0.3) / 0.12);
        const hit = !swinging ? 0 : u < 0.3 ? 0 : u < 0.55 ? ease((u - 0.3) / 0.25) : 1 - ease(Math.min(1, (u - 0.55) / 0.45));
        const rg = this.playerRig;
        const kind = this.meleeKind;
        if (this.currentWeaponId === 'fists') {
          const rp = this.punchHand === 1, lp = !rp;
          const cross = this.meleeStyle === 'wingchun' ? 0.82 : kind === 2 ? 1.35 : 1;
          const hook = kind === 3 && this.meleeStyle !== 'wingchun';
          const R = (on: boolean, v: number) => on ? v : 0;
          // Brazo que golpea: se echa atrás (preparación), dispara hacia delante (impacto).
          const armRaise = (on: boolean) => -1.0 + R(on, wind * 0.55 - hit * (hook ? 0.2 : 0.85) * cross);
          const elbow = (on: boolean) => -1.75 + R(on, -wind * 0.5 + hit * (hook ? 1.1 : 1.65));
          const side = (on: boolean, sgn: number) => sgn * 0.14 + R(on, sgn * (hook ? -(wind * 0.3) + hit * 0.95 : hit * 0.12));
          rg.rightArmPivot.rotation.x = THREE.MathUtils.damp(rg.rightArmPivot.rotation.x, armRaise(rp), 30, dt);
          rg.rightElbow.rotation.x = THREE.MathUtils.damp(rg.rightElbow.rotation.x, elbow(rp), 30, dt);
          rg.rightArmPivot.rotation.z = THREE.MathUtils.damp(rg.rightArmPivot.rotation.z, side(rp, -1), 20, dt);
          rg.leftArmPivot.rotation.x = THREE.MathUtils.damp(rg.leftArmPivot.rotation.x, armRaise(lp), 30, dt);
          rg.leftElbow.rotation.x = THREE.MathUtils.damp(rg.leftElbow.rotation.x, elbow(lp), 30, dt);
          rg.leftArmPivot.rotation.z = THREE.MathUtils.damp(rg.leftArmPivot.rotation.z, side(lp, 1), 20, dt);
          // Torso: gira hacia atrás al preparar y entra con el hombro al pegar; se inclina al frente.
          const dir = rp ? -1 : 1;
          const twist = (-wind * 0.22 + hit * 0.5 * cross) * dir;
          rg.bodyPivot.rotation.y += (twist - rg.bodyPivot.rotation.y) * Math.min(1, dt * 26) * (swinging ? 1 : 0);
          rg.bodyPivot.rotation.x += (hit * (hook ? 0.28 : 0.2) - wind * 0.06) * Math.min(1, dt * 22);
          if (kind === 3 && swinging) rg.bodyPivot.rotation.z += (dir * hit * 0.18) * Math.min(1, dt * 18);
          if (this.meleeKick && swinging) {
            const kickLeg = rp ? rg.rightLegPivot : rg.leftLegPivot;
            const kickKnee = rp ? rg.rightKnee : rg.leftKnee;
            const supportLeg = rp ? rg.leftLegPivot : rg.rightLegPivot;
            kickLeg.rotation.x = THREE.MathUtils.damp(kickLeg.rotation.x, -1.18 * hit + 0.28 * wind, 26, dt);
            kickKnee.rotation.x = THREE.MathUtils.damp(kickKnee.rotation.x, 0.62 - 0.42 * hit, 24, dt);
            supportLeg.rotation.x = THREE.MathUtils.damp(supportLeg.rotation.x, 0.16 * hit, 18, dt);
            rg.bodyPivot.rotation.y += (dir * hit * 0.28 - rg.bodyPivot.rotation.y) * Math.min(1, dt * 14);
          } else if (!swinging) {
            const stanceX = this.meleeStyle === 'ninja' ? -0.88 : this.meleeStyle === 'wingchun' ? -0.78 : -1.02;
            const guard = this.meleeGuardHeld;
            rg.leftArmPivot.rotation.x = THREE.MathUtils.damp(rg.leftArmPivot.rotation.x, guard ? -1.45 : stanceX, 18, dt);
            rg.rightArmPivot.rotation.x = THREE.MathUtils.damp(rg.rightArmPivot.rotation.x, guard ? -1.45 : stanceX, 18, dt);
            rg.leftArmPivot.rotation.z = THREE.MathUtils.damp(rg.leftArmPivot.rotation.z, guard ? 0.28 : 0.12, 16, dt);
            rg.rightArmPivot.rotation.z = THREE.MathUtils.damp(rg.rightArmPivot.rotation.z, guard ? -0.28 : -0.12, 16, dt);
            rg.leftElbow.rotation.x = THREE.MathUtils.damp(rg.leftElbow.rotation.x, guard ? -1.55 : -1.18, 18, dt);
            rg.rightElbow.rotation.x = THREE.MathUtils.damp(rg.rightElbow.rotation.x, guard ? -1.55 : -1.18, 18, dt);
          }
        } else {
          // Bate / pata de cabra: arma sobre el hombro, tajo diagonal con giro de cintura.
          const overhead = kind === 3;
          const ang = !swinging ? -0.28
            : -0.28 - wind * (overhead ? 2.6 : 1.9) + hit * (overhead ? 3.7 : 3.0);
          rg.rightArmPivot.rotation.x = THREE.MathUtils.damp(rg.rightArmPivot.rotation.x, ang, 34, dt);
          rg.rightArmPivot.rotation.z = THREE.MathUtils.damp(rg.rightArmPivot.rotation.z, swinging ? (overhead ? -0.1 : -0.55 + hit * 0.9) : -0.06, 22, dt);
          rg.rightElbow.rotation.x = THREE.MathUtils.damp(rg.rightElbow.rotation.x, swinging ? -0.6 - wind * 0.9 + hit * 0.8 : -0.15, 24, dt);
          rg.leftArmPivot.rotation.x = THREE.MathUtils.damp(rg.leftArmPivot.rotation.x, swinging ? ang * 0.55 - 0.2 : -0.1, 26, dt);
          if (swinging) {
            rg.bodyPivot.rotation.y += (-wind * 0.5 + hit * 0.95 - rg.bodyPivot.rotation.y) * Math.min(1, dt * 22);
            rg.bodyPivot.rotation.x += (hit * 0.3 - wind * 0.1) * Math.min(1, dt * 20);
          }
        }
      } else {
        const aimArmTarget = -Math.PI / 2 + this.camPitch * 0.72 - this.recoilOffset;
        this.playerRig.rightArmPivot.rotation.x = THREE.MathUtils.damp(this.playerRig.rightArmPivot.rotation.x, aimArmTarget, 9, dt);
      }

      // Inercia corporal: el torso y la cabeza compensan los cambios laterales de velocidad.
      // El resorte amortiguado evita giros rígidos y no depende de clips prefabricados.
      const lateralSpeed = this.pvx * Math.cos(this.pAngle) - this.pvz * Math.sin(this.pAngle);
      const turnLean = THREE.MathUtils.clamp(-this.playerYawRate * Math.min(0.055, horizSpeed * 0.006), -0.16, 0.16);
      const stumbleLean = this.playerStumbleStrength * (this.playerStumbleTimer > 0 ? 1 : 0);
      const targetRoll = THREE.MathUtils.clamp(-lateralSpeed * 0.032 + turnLean, -0.22, 0.22) + Math.cos(this.walkCycle) * Math.min(1.25, this.playerGaitAmp) * 0.03 + Math.sin(this.timer.getElapsed() * 0.45) * 0.01 * (1 - Math.min(1, this.playerGaitAmp * 2.5)) + stumbleLean;
      const [roll, rollVelocity] = stepPoseSpring(
        this.playerRig.bodyPivot.rotation.z, this.playerRollVelocity, targetRoll, 46, 12, dt
      );
      this.playerRollVelocity = rollVelocity;
      this.playerRig.bodyPivot.rotation.z = roll;
      this.playerRig.headGroup.rotation.z = THREE.MathUtils.damp(
        this.playerRig.headGroup.rotation.z, -roll * 0.22, 10, dt
      );
      this.playerRig.leftArmPivot.rotation.z = THREE.MathUtils.damp(
        this.playerRig.leftArmPivot.rotation.z, roll * 0.35, 9, dt
      );
    }

    if (this.swing) this.applySwingPose(dt);
    else if (this.playerCharacter === 'vigia' && !this.grounded && !this.isSwimming) this.applyAirPose(dt);
    else { this.airBlend = THREE.MathUtils.damp(this.airBlend, 0, 10, dt); this.airState.clear(); this.playerRig.bodyPivot.position.z = THREE.MathUtils.damp(this.playerRig.bodyPivot.position.z, 0, 12, dt); }
    this.updateSwingVisual();

    if (this.edgeTurnDir !== 0 && document.pointerLockElement !== this.renderer.domElement) {
      this.camYaw += this.edgeTurnDir * dt * 2.1;
    }
  }

  private updatePlayerDriving(dt: number) {
    const v = this.activeVehicle!;
    if (v.isOnFire || v.isDestroyed) {
      v.speed = 0;
      v.vx = 0;
      v.vz = 0;
      soundEngine.setTireSqueal(0);
      return;
    }
    if (v.flip) {
      // Volcado: sin control. Espacio endereza el vehículo cuando está tumbado.
      soundEngine.setTireSqueal(0);
      this.px = v.x; this.py = v.y; this.pz = v.z;
      this.pvx = this.pvy = this.pvz = 0;
      if (v.flip.state === 'down') {
        if (!v.flip.hint) { v.flip.hint = true; this.showBanner('Vehículo volcado · ESPACIO para enderezarlo · F para bajar', 3.2); }
        if (this.keys['Space']) this.rightVehicle(v);
      }
      return;
    }
    const wDown = !!(this.keys['KeyW'] || this.keys['ArrowUp']);
    const sDown = !!(this.keys['KeyS'] || this.keys['ArrowDown']);
    // Quemar llanta: acelerador + freno a la vez desde casi parado.
    const burnout = wDown && sDown && Math.abs(v.speed) < 4 && v.type !== 'moto' && v.type !== 'mototaxi';
    const throttle = burnout ? 0 : (wDown ? 1 : 0) - (sDown ? 1 : 0);
    const steerRaw = (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0) - (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0);
    // Volante con inercia estilo GTA Vice City: gira rápido hacia el tope y vuelve al centro más rápido.
    this.steerInput = THREE.MathUtils.damp(this.steerInput, steerRaw, steerRaw === 0 ? 15 : 9, dt);
    const steer = Math.abs(this.steerInput) < 0.01 ? 0 : this.steerInput;
    const handbrake = !!this.keys['Space'];
    const boosting = (this.keys['ShiftLeft'] || this.keys['ShiftRight']) && this.nitro > 4 && throttle > 0;

    if (boosting) {
      this.nitro = Math.max(0, this.nitro - 28 * dt);
      if (Math.random() < 0.65) {
        this.spawnParticles(
          v.x - Math.sin(v.angle) * v.halfLength,
          v.y + 0.35,
          v.z - Math.cos(v.angle) * v.halfLength,
          0x38bdf8,
          2
        );
      }
    } else {
      this.nitro = Math.min(100, this.nitro + 12 * dt);
    }

    const surface = this.getSurfaceInfo(v.x, v.z);
    const healthRatio = THREE.MathUtils.clamp(v.hp / Math.max(1, v.maxHp), 0, 1);
    const damageSpeedFactor = healthRatio < 0.3 ? 0.62 : healthRatio < 0.6 ? 0.84 : 1;
    const effectiveMax = (boosting ? v.maxSpeed * 1.38 : v.maxSpeed) * damageSpeedFactor * (surface.drag > 1.3 ? 0.78 : 1.0);
    const T = VEHICLE_TUNING;
    this.launchTimer = Math.max(0, this.launchTimer - dt);
    const launchMul = 1 + T.burnoutLaunchBoost * (this.launchTimer / T.burnoutLaunchTime);
    const effectiveAccel = (boosting ? v.accel * 1.7 : v.accel) * launchMul;
    if (burnout) {
      this.burnoutTimer = Math.min(1.5, this.burnoutTimer + dt);
      v.speed = THREE.MathUtils.damp(v.speed, 0, 12, dt);
      for (const sgn of [-1, 1]) {
        if (Math.random() < 0.8) {
          this.spawnParticles(
            v.x - Math.sin(v.angle) * v.halfLength * 0.7 + Math.cos(v.angle) * sgn * v.halfWidth * 0.72,
            v.y + 0.22,
            v.z - Math.cos(v.angle) * v.halfLength * 0.7 - Math.sin(v.angle) * sgn * v.halfWidth * 0.72,
            0xe2e8f0, 1
          );
        }
      }
      v.wheels.forEach((w, i) => { if (i >= v.wheels.length / 2) w.rotation.x += 45 * dt; });
      this.camShake = Math.max(this.camShake, 0.08);
    } else {
      if (this.burnoutTimer > 0.5 && wDown) this.launchTimer = T.burnoutLaunchTime;
      this.burnoutTimer = 0;
    }

    if (throttle !== 0) {
      // S frena primero mientras avanzas; solo entra la marcha atrás al casi detenerse.
      const brakingAgainstMotion = Math.abs(v.speed) > 1.5 && Math.sign(throttle) !== Math.sign(v.speed);
      if (brakingAgainstMotion) {
        {
          // Frenada lineal (≈1.7 g, más fuerte al ir rápido) en vez de un amortiguador exponencial que clavaba el coche.
          const dec = (T.brakeDecel + Math.abs(v.speed) * 0.25 + (handbrake ? 6 : 0)) * surface.gripMult * dt;
          v.speed -= Math.sign(v.speed) * Math.min(Math.abs(v.speed), dec);
        }
      } else {
        // Arranque con mucho empuje y caída suave cerca de la punta (aceleración estilo Vice City).
        const ratio = THREE.MathUtils.clamp(Math.abs(v.speed) / Math.max(1, effectiveMax), 0, 1);
        const gearMul = T.gearTorque[Math.min(5, Math.max(1, v.gear))] ?? 0.8;
        const punch = throttle > 0 ? gearMul * (v.shiftTimer > 0 ? 0.4 : 1) * (1 - 0.62 * ratio * ratio) : 0.9;
        v.speed += throttle * effectiveAccel * punch * dt;
      }
    } else {
      v.speed = THREE.MathUtils.damp(v.speed, 0, 1.6 * surface.drag, dt);
    }
    if (handbrake) {
      v.speed = THREE.MathUtils.damp(v.speed, 0, 0.9, dt);
    }
    v.speed = THREE.MathUtils.clamp(v.speed, -v.maxSpeed * 0.42, effectiveMax);
    // Caja automática arcade con breve caída de RPM al subir de marcha.
    const speedForGear = Math.abs(v.speed);
    const nextGear = speedForGear < 8 ? 1 : speedForGear < 16 ? 2 : speedForGear < 25 ? 3 : speedForGear < 34 ? 4 : 5;
    v.shiftTimer = Math.max(0, v.shiftTimer - dt);
    if (nextGear !== v.gear && v.shiftTimer <= 0) {
      v.gear = nextGear;
      v.shiftTimer = 0.2;
    }
    const gearRpm = 900 + THREE.MathUtils.clamp(speedForGear / Math.max(1, v.maxSpeed), 0, 1) * 5700;
    v.rpm = THREE.MathUtils.damp(v.rpm, v.shiftTimer > 0 ? gearRpm * 0.62 : gearRpm, v.shiftTimer > 0 ? 2.4 : 5.2, dt);
    if (v.engineSmokeTimer > 0) {
      v.engineSmokeTimer = Math.max(0, v.engineSmokeTimer - dt);
      if (Math.random() < 0.28) {
        this.spawnParticles(v.x + Math.sin(v.angle) * v.halfLength * 0.38, v.y + 1.05, v.z + Math.cos(v.angle) * v.halfLength * 0.38, 0x94a3b8, 1);
      }
    }

    const speedAbs = Math.abs(v.speed);
    const speedRatio = THREE.MathUtils.clamp(speedAbs / Math.max(1, v.maxSpeed), 0, 1);
    this.isDrifting =
      (handbrake && speedAbs > 5) ||
      (surface.gripMult < 0.78 && speedAbs > 10 && Math.abs(steer) > 0.12);

    // Dirección progresiva: más respuesta a baja velocidad y menos giro brusco
    // a alta velocidad, como en un arcade de conducción con inercia.
    const lowSpeedAgility = THREE.MathUtils.lerp(T.steerLowSpeed, T.steerHighSpeed, Math.pow(speedRatio, 0.75));
    const driftSteering = handbrake ? 1.6 : this.isDrifting ? 1.3 : 1;
    if (speedAbs > 0.35) {
      // Giro limitado por agarre lateral: a baja velocidad el volante es ágil; a alta, la velocidad
      // de guiñada máxima baja como a/v (evita trompos y vuelcos a 150 km/h).
      const rawYaw = steer * v.handling * lowSpeedAgility * driftSteering;
      const yawCap = (T.lateralGrip * (handbrake ? 1.7 : this.isDrifting ? 1.35 : 1) * surface.gripMult) / Math.max(7, speedAbs);
      const yaw = THREE.MathUtils.clamp(rawYaw, -yawCap, yawCap);
      v.angle += yaw * (v.speed >= 0 ? 1 : -1) * dt;
    }

    const fwdX = Math.sin(v.angle);
    const fwdZ = Math.cos(v.angle);
    const rightX = Math.cos(v.angle);
    const rightZ = -Math.sin(v.angle);
    // Separar velocidad longitudinal y lateral conserva la inercia del chasis.
    // El freno de mano y las superficies de poco agarre permiten deslizar el eje trasero.
    const longitudinal = v.vx * fwdX + v.vz * fwdZ;
    const lateral = v.vx * rightX + v.vz * rightZ;
    const lateralTarget = steer * speedAbs * (this.isDrifting ? 0.24 : 0.045) *
      (v.speed >= 0 ? 1 : -1);
    if (this.prevHandbrake && !handbrake) this.driftRelease = 0.7;
    this.prevHandbrake = handbrake;
    this.driftRelease = Math.max(0, this.driftRelease - dt);
    if (!handbrake && T.counterSteerAssist > 0 && v.speed > 7 && Math.abs(lateral) > 1.5) {
      // Contravolante asistido: alinea el morro con la dirección real de la marcha.
      const velAng = Math.atan2(v.vx, v.vz);
      let diff = velAng - v.angle;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      if (Math.abs(diff) < 1.25) {
        const k = T.counterSteerAssist * (Math.abs(steer) < 0.2 ? 1 : 0.4) * (this.driftRelease > 0 ? 1.7 : 1);
        v.angle += diff * Math.min(1, k * dt);
      }
    }
    const powerSlide = throttle > 0.5 && Math.abs(steer) > 0.6 && speedAbs > 14 ? 0.7 : 1; // cola suelta al acelerar girando
    const lateralGrip = (this.isDrifting ? 1.4 : v.lateralGrip) * surface.gripMult * powerSlide *
      (handbrake ? v.handbrakeGrip : 1);
    const nextLateral = THREE.MathUtils.damp(lateral, lateralTarget, lateralGrip, dt);
    const nextLongitudinal = THREE.MathUtils.damp(longitudinal, v.speed, 8.5 * surface.gripMult, dt);
    v.vx = fwdX * nextLongitudinal + rightX * nextLateral;
    v.vz = fwdZ * nextLongitudinal + rightZ * nextLateral;
    v.driftFactor = THREE.MathUtils.damp(v.driftFactor,
      THREE.MathUtils.clamp(Math.abs(nextLateral) / Math.max(5, speedAbs), 0, 1), 5, dt);
    v.rollVisual = THREE.MathUtils.damp(v.rollVisual,
      this.isDrifting ? -steer * 0.22 : -steer * (0.055 + speedRatio * 0.065), v.suspensionStiffness, dt);
    soundEngine.setTireSqueal(burnout ? 0.9 : this.isDrifting ? THREE.MathUtils.clamp(v.driftFactor * (speedAbs / 18), 0, 1) : 0);
    this.updateTireMarks(v, this.isDrifting ? v.driftFactor : 0);
    if (this.isDrifting && Math.random() < 0.72) {
      const rearX = v.x - fwdX * v.halfLength * 0.7;
      const rearZ = v.z - fwdZ * v.halfLength * 0.7;
      const rearOffsetX = rightX * v.halfWidth * 0.72;
      const rearOffsetZ = rightZ * v.halfWidth * 0.72;
      const smokeChance = THREE.MathUtils.clamp(v.driftFactor * speedAbs / 24, 0.08, 0.82);
      if (Math.random() < smokeChance) {
        this.spawnParticles(rearX - rearOffsetX, v.y + 0.22, rearZ - rearOffsetZ, 0xcbd5e1, 1);
      }
      if (Math.random() < smokeChance) {
        this.spawnParticles(rearX + rearOffsetX, v.y + 0.22, rearZ + rearOffsetZ, 0xcbd5e1, 1);
      }
    }

    if (surface.particleColor !== null && Math.abs(v.speed) > 10 && Math.random() < (surface.drag > 1.2 ? 0.55 : 0.28)) {
      this.spawnParticles(v.x - fwdX * v.halfLength, v.y + 0.22, v.z - fwdZ * v.halfLength, surface.particleColor, 1);
    }
    if (surface.bumpiness > 0.02 && Math.abs(v.speed) > 8) {
      v.pitchVisual += (Math.random() - 0.5) * surface.bumpiness;
    }

    const prevX = v.x;
    const prevZ = v.z;
    v.x += v.vx * dt;
    v.z += v.vz * dt;
    const [rx, rz] = this.resolveBuildingCollision(v.x, v.y, v.z, v.halfWidth + 0.35);

    const pushDist = Math.hypot(rx - v.x, rz - v.z);
    if (pushDist > 0.04) {
      const nx = (rx - v.x) / pushDist;
      const nz = (rz - v.z) / pushDist;
      const impact = Math.abs(v.vx * nx + v.vz * nz);
      v.x = rx;
      v.z = rz;
      const vn = v.vx * nx + v.vz * nz;
      if (vn < 0) {
        // Rebote corto en el eje de impacto; la fricción reduce el deslizamiento
        // lateral después del choque sin anular toda la velocidad del vehículo.
        v.vx -= 1.22 * vn * nx;
        v.vz -= 1.22 * vn * nz;
        const forwardX = Math.sin(v.angle);
        const forwardZ = Math.cos(v.angle);
        const postImpactForward = v.vx * forwardX + v.vz * forwardZ;
        const postImpactSide = v.vx * Math.cos(v.angle) - v.vz * Math.sin(v.angle);
        v.speed = THREE.MathUtils.clamp(postImpactForward * 0.82, -v.maxSpeed * 0.35, v.maxSpeed * 0.82);
        v.vx = forwardX * v.speed + Math.cos(v.angle) * postImpactSide * 0.58;
        v.vz = forwardZ * v.speed - Math.sin(v.angle) * postImpactSide * 0.58;
      }
      v.driftFactor = Math.min(1, v.driftFactor + impact * 0.018);
      if (v === this.activeVehicle && !this.isTwoWheeler(v) && impact > 17 && Math.abs(nx * Math.cos(v.angle) - nz * Math.sin(v.angle)) > 0.62 && Math.random() < 0.7) {
        const side = Math.sign(v.vx * Math.cos(v.angle) - v.vz * Math.sin(v.angle)) || 1;
        this.startFlip(v, side, Math.min(1.2, impact / 30));
        return;
      }
      if (v === this.activeVehicle && this.isTwoWheeler(v) && impact > (v.type === 'mototaxi' ? 9 : 7.5)) {
        this.crashFromBike(v, impact * 1.6, 'choque');
        return;
      }
      if (impact > 9 && this.collisionCooldown <= 0) {
        this.collisionCooldown = 0.25;
        this.camShake = Math.max(this.camShake, Math.min(0.6, impact / 40));
        v.pitchVisual = 0.14;
        soundEngine.playCollision(Math.min(1, impact / 32));
        this.spawnParticles(v.x - nx * v.halfWidth, v.y + 0.7, v.z - nz * v.halfWidth, 0xfacc15, 7);
        if (impact > 15) {
          this.damageVehicle(v, impact * 0.85, v.x - nx * v.halfWidth, v.z - nz * v.halfWidth);
        }
      }
    } else {
      v.x = rx;
      v.z = rz;
    }

    const floorY = vehicleGroundAt(v.x, v.z);
    // Pegado al suelo al bajar pendientes
    const hugging = v.vy <= 0 && v.y - floorY < 0.5;
    const prevFloor = v.lastFloorY ?? floorY;
    v.lastFloorY = floorY;
    v.vy -= 24 * dt;
    v.y += v.vy * dt;
    if (v.y <= floorY || hugging) {
      // En el parque de trucos la subida de la rampa se convierte en impulso vertical: se salta al llegar al borde.
      const rise = inStuntPark(v.x, v.z) ? (floorY - prevFloor) / Math.max(dt, 1e-3) : 0;
      v.y = floorY;
      v.vy = rise > 2.5 ? Math.min(15, rise) : 0;
    }

    const waterY = waterSurfaceAt(v.x, v.z);
    if (waterY !== null && floorY < waterY - 1.3) {
      soundEngine.playSplash();
      this.spawnParticles(v.x, waterY + 0.3, v.z, 0xbae6fd, 14);
      v.speed = 0;
      v.vx = 0;
      v.vz = 0;
      this.activeVehicle = null;
      this.px = prevX;
      this.pz = prevZ;
      this.py = waterY - 1.08;
      this.isSwimming = true;
      this.playerRig.group.visible = true;
      this.camDist = 5.0;
      this.showBanner('Vehículo inundado · Nadando a salvo', 2.4);
      this.pushHUD(true);
      return;
    }

    for (const sb of SPEED_BUMPS) {
      if (Math.abs(v.x - sb.x) < 12 && Math.abs(v.z - sb.z) < 1.2 && Math.abs(v.speed) > 9) {
        v.pitchVisual = -0.12;
        v.vy = Math.max(v.vy, Math.min(2, Math.abs(v.speed) * 0.08));
      }
    }

    if (this.isDrifting && Math.random() < 0.7) {
      this.spawnParticles(v.x - fwdX * v.halfLength, v.y + 0.2, v.z - fwdZ * v.halfLength, 0xcbd5e1, 1);
    }

    v.steerVisual = THREE.MathUtils.damp(v.steerVisual, steer * 0.45, 14, dt);
    this.driveAccel = THREE.MathUtils.damp(this.driveAccel, (v.speed - this.prevDriveSpeed) / Math.max(dt, 1e-3), 8, dt);
    this.prevDriveSpeed = v.speed;
    const accelNorm = THREE.MathUtils.clamp(this.driveAccel / Math.max(6, v.accel), -1.3, 1.3);
    v.pitchVisual = THREE.MathUtils.damp(v.pitchVisual, -accelNorm * T.pitchGain - (burnout ? 0.07 : 0) - (handbrake ? 0.03 : 0), v.suspensionStiffness, dt);
    const targetRoll = (steer * Math.abs(v.speed) / v.maxSpeed) * (v.type === 'moto' || v.type === 'mototaxi' ? 0.38 : 0.23) * (1.18 - v.centerOfGravity * 0.35) * T.rollGain;
    v.rollVisual = THREE.MathUtils.damp(v.rollVisual, targetRoll, 10, dt);
    if (!this.isTwoWheeler(v) && v.type !== 'metropolitano' && v === this.activeVehicle) {
      const spdF = Math.abs(v.speed) / Math.max(1, v.maxSpeed);
      const tall = v.type === 'combi' || v.type === 'delivery' ? 0.12 : 0;
      const risky = spdF > 0.66 - tall && Math.abs(steer) > 0.8 && v.driftFactor > 0.42;
      v.flipTimer = risky ? (v.flipTimer ?? 0) + dt * (0.6 + v.centerOfGravity) : Math.max(0, (v.flipTimer ?? 0) - dt * 2);
      if ((v.flipTimer ?? 0) > 0.9) {
        v.flipTimer = 0;
        this.startFlip(v, steer > 0 ? -1 : 1, spdF * 1.15);
        return;
      }
    }
    if (this.isTwoWheeler(v) && v === this.activeVehicle) {
      const spd = Math.abs(v.speed);
      const taxi = v.type === 'mototaxi';
      const risky = spd > (taxi ? 15 : 24) && Math.abs(steer) > 0.75 ? 1 : handbrake && spd > (taxi ? 12 : 20) && Math.abs(steer) > 0.5 ? 1.6 : 0;
      this.bikeSlip = risky > 0 ? this.bikeSlip + dt * risky : Math.max(0, this.bikeSlip - dt * 1.5);
      if (this.bikeSlip > 0.8) { this.bikeSlip = 0; this.crashFromBike(v, spd * 0.9, 'derrape'); return; }
    }

    const airborne = v.y - floorY > 0.8;
    const trickBike = v === this.activeVehicle && (v.type === 'moto' || v.type === 'delivery');
    if (trickBike) {
      this.updateTricks(v, airborne, steer, throttle, dt);
      if (this.activeVehicle !== v) return;
    }
    if (airborne && !trickBike) {
      // En el aire: control ligero de cabeceo y alabeo para caer sobre las cuatro ruedas.
      this.airPitch = THREE.MathUtils.clamp(this.airPitch + throttle * T.airPitchRate * dt, -0.6, 0.6);
      this.airRoll = THREE.MathUtils.clamp(this.airRoll - steer * T.airRollRate * dt, -0.7, 0.7);
    } else {
      this.airPitch = THREE.MathUtils.damp(this.airPitch, 0, 9, dt);
      this.airRoll = THREE.MathUtils.damp(this.airRoll, 0, 9, dt);
    }
    v.mesh.position.set(v.x, v.y, v.z);
    v.mesh.rotation.y = v.angle;
    if (airborne) this.groundSlope = THREE.MathUtils.damp(this.groundSlope, 0, 1.3, dt);
    else this.groundSlope = this.slopePitch(v);
    v.chassisGroup.rotation.x = v.pitchVisual + this.groundSlope + this.airPitch + (trickBike ? this.trickPitch : 0);
    v.chassisGroup.rotation.z = v.rollVisual + this.airRoll + (trickBike ? this.trickRoll : 0);
    if (trickBike && (Math.abs(this.trickPitch) > 0.02 || Math.abs(this.trickRoll) > 0.02)) {
      // Gira alrededor del centro de masa de la moto, no de la rueda.
      const off = new THREE.Vector3(0, 0.62, 0);
      off.applyEuler(v.chassisGroup.rotation);
      v.chassisGroup.position.set(-off.x, 0.62 - off.y, -off.z);
    } else if (trickBike) v.chassisGroup.position.set(0, 0, 0);
    v.frontWheelPivots.forEach((p) => (p.rotation.y = v.steerVisual));
    v.wheels.forEach((w) => (w.rotation.x += v.speed * dt * 2.6));

    if (v.type === 'moto' || v.type === 'delivery') this.poseRiderOnBike(v, dt, steer, throttle);
    this.px = v.x;
    this.py = v.y;
    this.pz = v.z;
    this.pAngle = v.angle;

    if (this.edgeTurnDir !== 0 && document.pointerLockElement !== this.renderer.domElement) {
      this.camYaw += this.edgeTurnDir * dt * 2.1;
    }
  }

  private updateTireMarks(v: VehicleEntity, intensity: number) {
    const strength = THREE.MathUtils.clamp(intensity, 0, 1);
    if (strength < 0.3 || Math.abs(v.speed) < 8 || v.type === 'moto' || v.type === 'delivery') {
      this.lastTireMarkPositions.delete(v.id);
      return;
    }
    const fx = Math.sin(v.angle);
    const fz = Math.cos(v.angle);
    const rearX = v.x - fx * v.halfLength * 0.68;
    const rearZ = v.z - fz * v.halfLength * 0.68;
    const sideX = Math.cos(v.angle) * v.halfWidth * 0.72;
    const sideZ = -Math.sin(v.angle) * v.halfWidth * 0.72;
    const left = new THREE.Vector3(rearX - sideX, v.y + 0.035, rearZ - sideZ);
    const right = new THREE.Vector3(rearX + sideX, v.y + 0.035, rearZ + sideZ);
    const previous = this.lastTireMarkPositions.get(v.id);
    this.lastTireMarkPositions.set(v.id, { left, right });
    if (!previous) return;
    for (const [from, to] of [[previous.left, left], [previous.right, right]] as Array<[THREE.Vector3, THREE.Vector3]>) {
      if (from.distanceToSquared(to) < 0.012) continue;
      const geometry = new THREE.BufferGeometry().setFromPoints([from, to]);
      const material = new THREE.LineBasicMaterial({ color: 0x111827, transparent: true, opacity: 0.18 + strength * 0.25, depthWrite: false });
      const mark = new THREE.Line(geometry, material);
      mark.renderOrder = 2;
      this.scene.add(mark);
      this.tireMarkLines.push(mark);
    }
    while (this.tireMarkLines.length > 260) {
      const old = this.tireMarkLines.shift();
      if (!old) break;
      this.scene.remove(old);
      old.geometry.dispose();
      (old.material as THREE.Material).dispose();
    }
  }

  /** Trucos en moto: flips con W/S, barrel roll con A/D; aterrizar mal es caída. */
  private updateTricks(v: VehicleEntity, airborne: boolean, steer: number, throttle: number, dt: number) {
    const TAU = Math.PI * 2;
    if (airborne) {
      this.wasAir = true;
      this.airTime += dt;
      if (this.airTime > 0.12 && this.keys['Space']) {
        this.trickPitch += throttle * 8.6 * dt;
        this.trickRoll -= steer * 7.2 * dt;
      }
      if (!this.trickHintShown && this.airTime > 0.25 && inStuntPark(v.x, v.z)) {
        this.trickHintShown = true;
        this.showBanner('En el aire: mantén ESPACIO + S backflip · W frontflip · A/D barrel roll', 4);
      }
      this.airPitch = 0; this.airRoll = 0;
      return;
    }
    if (!this.wasAir) {
      this.trickPitch = THREE.MathUtils.damp(this.trickPitch, 0, 14, dt);
      this.trickRoll = THREE.MathUtils.damp(this.trickRoll, 0, 14, dt);
      return;
    }
    // Aterrizaje
    this.wasAir = false;
    const air = this.airTime;
    this.airTime = 0;
    if (air < 0.3) return;
    const wrap = (a: number) => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
    const pe = Math.abs(wrap(this.trickPitch)), re = Math.abs(wrap(this.trickRoll));
    const flips = Math.round(Math.abs(this.trickPitch) / TAU);
    const rolls = Math.round(Math.abs(this.trickRoll) / TAU);
    const backward = this.trickPitch < 0;
    if (pe > 1.05 || re > 1.05) {
      this.trickPitch = 0; this.trickRoll = 0;
      v.chassisGroup.position.set(0, 0, 0);
      this.crashFromBike(v, 30 + air * 10, 'aterrizaje');
      this.stuntTotal = 0;
      return;
    }
    this.trickPitch = wrap(this.trickPitch) * 0.0 + 0;
    this.trickRoll = 0;
    const pts = Math.round(air * 140 + flips * 500 + rolls * 350 + (flips && rolls ? 300 : 0));
    if (pts < 60) return;
    this.stuntTotal += pts;
    this.stuntBest = Math.max(this.stuntBest, this.stuntTotal);
    this.score += pts;
    this.money += Math.round(pts / 20);
    const parts: string[] = [];
    if (flips) parts.push(`${backward ? 'BACKFLIP' : 'FRONTFLIP'}${flips > 1 ? ' x' + flips : ''}`);
    if (rolls) parts.push(`BARREL ROLL${rolls > 1 ? ' x' + rolls : ''}`);
    if (!parts.length) parts.push(air > 1.1 ? 'SALTO LARGO' : 'SALTO');
    this.showBanner(`¡${parts.join(' + ')}! +${pts} · Racha ${this.stuntTotal}`, 2.4);
    this.camShake = Math.max(this.camShake, 0.18);
    soundEngine.playCollision(0.25);
  }

  private slopePitch(v: VehicleEntity): number {
    const dx = Math.sin(v.angle) * v.halfLength;
    const dz = Math.cos(v.angle) * v.halfLength;
    const rise = groundHeightAt(v.x + dx, v.z + dz) - groundHeightAt(v.x - dx, v.z - dz);
    const lim = inStuntPark(v.x, v.z) ? 0.8 : 0.35;
    return -THREE.MathUtils.clamp(Math.atan2(rise, v.halfLength * 2), -lim, lim);
  }

  private ambientTrafficTimer = 0;
  private lightPool: LightPool | null = null;
  private distanceCuller: DistanceCuller | null = null;
  private staticFreezer = new StaticFreezer();

  /** Crea y retira vehículos alrededor del jugador según la zona y la hora; nunca a la vista cercana. */
  private maintainAmbientTraffic(dt: number) {
    this.ambientTrafficTimer -= dt;
    if (this.ambientTrafficTimer > 0) return;
    this.ambientTrafficTimer = 0.45;
    const hour = this.timeOfDayHours;
    const base = this.isSoftwareGl ? 20 : 40;
    const zone = trafficZoneFactor(this.px, this.pz);
    const target = Math.min(this.isSoftwareGl ? 34 : 72, Math.round(base * trafficTimeFactor(hour) * zone * 0.62));
    let count = 0;
    for (const v of this.vehicles) if (v.isAmbientTraffic && !v.isDestroyed) count++;

    // Retira los que están lejos (o sobran al bajar la densidad) y no se ven.
    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      const v = this.vehicles[i];
      if (!v.isAmbientTraffic || v === this.activeVehicle || this.emptied.has(v.id) || v.isPoliceChaser) continue;
      const d = Math.hypot(v.x - this.px, v.z - this.pz);
      const excess = count > target * 1.15 + 2 && d > 95;
      if (d > 215 || excess) {
        if (v.rider) {
          const ri = this.enemies.indexOf(v.rider);
          this.scene.remove(v.rider.mesh);
          if (ri >= 0) this.enemies.splice(ri, 1);
          v.rider = undefined;
        }
        this.scene.remove(v.mesh);
        v.mesh.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry?.dispose(); });
        this.routes.delete(v.id);
        this.vehicles.splice(i, 1);
        count--;
      }
    }

    // Añade como máximo 2 por pasada, lejos de la cámara y con probabilidad según la zona.
    for (let n = 0; n < 2 && count < target; n++) {
      const spot = randomRoadSpot(this.px, this.pz, 85, 190, (x, z) => Math.random() < trafficZoneFactor(x, z) / 2);
      if (!spot) break;
      if (this.vehicles.some((o) => Math.hypot(o.x - spot.x, o.z - spot.z) < 9)) continue;
      const type = pickAmbientType(spot.x, spot.z, hour);
      const lane = laneStart(spot.route, spot.x, spot.z);
      const car = createVehicleModel(this.nextEntityId++, type, lane.x, groundHeightAt(lane.x, lane.z), lane.z, Math.atan2(lane.fx, lane.fz), this.textures.contactShadow);
      car.aiMode = type === 'combi' || type === 'mototaxi' || type === 'delivery' ? 'weave' : 'grid';
      car.isAmbientTraffic = true;
      car.mesh.position.set(car.x, car.y, car.z);
      car.mesh.visible = false; // cullDistant lo muestra cuando entra en rango
      this.routes.set(car.id, spot.route);
      this.scene.add(car.mesh);
      this.vehicles.push(car);
      count++;
    }
  }

  private updateTrafficAI(dt: number, elapsed: number) {
    this.updateBikeRiders(dt);
    // Tránsito según la hora del juego: hora punta lenta y densa, noche fluida y escasa.
    const hourFactor = trafficTimeFactor(this.timeOfDayHours);
    const phase = trafficPhase(this.timeOfDayHours);
    let congestionMult = 1.0;
    if (phase === 'peak') {
      this.trafficPhase = 'Hora Punta · Congestión Javier Prado / Evitamiento';
      congestionMult = 0.66;
    } else if (phase === 'normal') {
      this.trafficPhase = 'Flujo Moderado · Corredores Activos';
      congestionMult = 1.0;
    } else {
      this.trafficPhase = 'Tránsito Ligero · Reparto Nocturno';
      congestionMult = 1.2;
    }
    // La densidad local también frena: en Gamarra o la Vía Expresa se circula más despacio.
    congestionMult *= THREE.MathUtils.clamp(1.25 - trafficZoneFactor(this.px, this.pz) * 0.2, 0.8, 1.1);
    void hourFactor;
    this.maintainAmbientTraffic(dt);

    // Índice espacial por celdas: evita comparar cada vehículo con toda la flota.
    const trafficCells = new Map<string, VehicleEntity[]>();
    const trafficCellSize = 32;
    for (const vehicle of this.vehicles) {
      if (vehicle.isDestroyed) continue;
      const key = `${Math.floor(vehicle.x / trafficCellSize)},${Math.floor(vehicle.z / trafficCellSize)}`;
      const bucket = trafficCells.get(key);
      if (bucket) bucket.push(vehicle);
      else trafficCells.set(key, [vehicle]);
    }

    for (const v of this.vehicles) {
      if (v === this.activeVehicle || v === this.carjack?.vehicle || v.isDestroyed || v.flip) continue;

      if ((v.downTimer ?? 0) > 0) { v.speed = 0; v.vx = 0; v.vz = 0; continue; }

      if (this.emptied.has(v.id) && !(v.isPoliceChaser && this.wanted > 0)) {
        v.speed = 0;
        v.y = vehicleGroundAt(v.x, v.z);
        v.mesh.position.set(v.x, v.y, v.z);
        continue;
      }

      if (v.isPoliceChaser && this.wanted > 0) {
        // Persecución por la red vial: la patrulla sigue calles y cruces en vez
        // de apuntar en línea recta contra fachadas, plazas o manzanas.
        let chaseRoute = this.routes.get(v.id);
        if (!chaseRoute) {
          chaseRoute = nearestRoute(v.x, v.z, v.angle, false);
          this.routes.set(v.id, chaseRoute);
        }
        let chaseGuide = steer(chaseRoute, v.x, v.z);
        if (chaseGuide.lost) {
          chaseRoute = nearestRoute(v.x, v.z, v.angle, false);
          this.routes.set(v.id, chaseRoute);
          chaseGuide = steer(chaseRoute, v.x, v.z);
        }
        let dist = Math.hypot(this.px - v.x, this.pz - v.z);
        // Nunca se quedan atrás: si la patrulla se pierde muy lejos, reaparece en un anillo cercano.
        if (dist > 170 && !this.activeVehicle?.isDestroyed) {
          const a = Math.random() * Math.PI * 2;
          const rx = THREE.MathUtils.clamp(this.px + Math.cos(a) * 95, -360, HILLS_MAX_X - 30);
          const rz = THREE.MathUtils.clamp(this.pz + Math.sin(a) * 95, -880, 380);
          const safe = this.resolveBuildingCollision(rx, groundHeightAt(rx, rz), rz, v.halfWidth + 1);
          v.x = safe[0]; v.z = safe[1]; v.y = vehicleGroundAt(v.x, v.z);
          v.angle = Math.atan2(this.px - v.x, this.pz - v.z);
          v.speed = Math.max(v.speed, 14);
          this.routes.set(v.id, nearestRoute(v.x, v.z, v.angle, false));
          dist = Math.hypot(this.px - v.x, this.pz - v.z);
        }
        // Persecución agresiva: apunta al punto de intercepción (donde estará el jugador)
        // y, cerca, embiste directamente contra su vehículo.
        const tvx = this.activeVehicle ? this.activeVehicle.vx : this.pvx;
        const tvz = this.activeVehicle ? this.activeVehicle.vz : this.pvz;
        const lead = THREE.MathUtils.clamp(dist / Math.max(12, v.maxSpeed), 0, 1.6);
        const aimX = this.px + tvx * lead;
        const aimZ = this.pz + tvz * lead;
        let chaseHeading = chaseGuide.heading;
        const ramming = dist < 38 || (dist < 70 && this.hasLineOfSight(v.x, v.z, this.px, this.pz));
        if (ramming) chaseHeading = Math.atan2(aimX - v.x, aimZ - v.z);
        v.aiTargetAngle = chaseHeading;
        let diff = chaseHeading - v.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const turnRate = ramming ? 3.4 : chaseGuide.turning ? 2.1 : 2.6;
        v.angle += THREE.MathUtils.clamp(diff * 3, -turnRate, turnRate) * dt;
        const onFoot = !this.activeVehicle;
        let chaseSpeed = dist > 90 ? v.maxSpeed * 1.25 : dist > 40 ? v.maxSpeed * 1.08 : v.maxSpeed * 1.0;
        if (onFoot && dist < 9) chaseSpeed = 7;
        if (ramming && Math.abs(diff) > 1.2) chaseSpeed *= 0.6; // frena solo para girar, luego vuelve a acelerar
        v.speed = THREE.MathUtils.damp(v.speed, chaseSpeed, 3.6, dt);

        if (v.sirenRed && v.sirenBlue && v.sirenLight) {
          const flash = Math.sin(elapsed * 16 + v.id) > 0;
          v.sirenRed.visible = flash;
          v.sirenBlue.visible = !flash;
          v.sirenLight.color.setHex(flash ? 0xef4444 : 0x3b82f6);
          v.sirenLight.intensity = 2.6;
        }
      } else {
        if (v.sirenLight) v.sirenLight.intensity = 0;

        const isBus = v.type === 'metropolitano';
        let route = this.routes.get(v.id);
        if (!route) {
          route = nearestRoute(v.x, v.z, v.angle, isBus);
          this.routes.set(v.id, route);
        }
        let guide = steer(route, v.x, v.z);
        if (guide.lost) {
          Object.assign(route, nearestRoute(v.x, v.z, v.angle, isBus));
          guide = steer(route, v.x, v.z);
        }
        v.aiTargetAngle = guide.heading;

        const cruise = isBus
          ? Math.abs(v.z + 125) < 7 || Math.abs(v.z - 115) < 7 ? 5 : 17
          : (v.type === 'delivery' || v.type === 'moto' ? 18 : v.type === 'mototaxi' ? 12 : 15) * congestionMult;
        let desiredSpeed = guide.turning ? Math.min(cruise, 7) : cruise;

        // Frenar si hay otro vehículo delante en el mismo carril
        const fx = Math.sin(v.angle);
        const fz = Math.cos(v.angle);
        const cellX = Math.floor(v.x / trafficCellSize);
        const cellZ = Math.floor(v.z / trafficCellSize);
        let blocked = false;
        for (let ox = -1; ox <= 1 && !blocked; ox++) {
          for (let oz = -1; oz <= 1 && !blocked; oz++) {
            const nearby = trafficCells.get(`${cellX + ox},${cellZ + oz}`);
            if (!nearby) continue;
            for (const o of nearby) {
              if (o === v || o.isDestroyed) continue;
              const dx = o.x - v.x;
              const dz = o.z - v.z;
              const ahead = dx * fx + dz * fz;
              if (ahead <= 0 || ahead >= v.halfLength + o.halfLength + 5) continue;
              const side = Math.abs(dx * fz - dz * fx);
              if (side < v.halfWidth + o.halfWidth) { blocked = true; break; }
            }
          }
        }
        // Tras esperar demasiado, avanza despacio para no formar un nudo
        route.waiting = blocked ? route.waiting + dt : 0;
        if (blocked) desiredSpeed = route.waiting > 4 ? 3 : 0;
        if (blocked && route.waiting > 1.6 && Math.random() < dt * 0.35) {
          const hd = Math.hypot(v.x - this.px, v.z - this.pz);
          if (hd < 85) {
            const pan = hd > 0.5 ? THREE.MathUtils.clamp(((v.x - this.px) * this.listenerRight.x + (v.z - this.pz) * this.listenerRight.z) / hd, -1, 1) * 0.9 : 0;
            this.soundscape.honk(soundEngine.getBus(), hd, pan, v.type === 'moto' || v.type === 'mototaxi');
          }
        }
        v.speed = THREE.MathUtils.damp(v.speed, desiredSpeed, 3.5, dt);

        let diff = v.aiTargetAngle - v.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        v.angle += THREE.MathUtils.clamp(diff * 2.5, -3, 3) * dt;
      }

      v.vx = Math.sin(v.angle) * v.speed;
      v.vz = Math.cos(v.angle) * v.speed;
      const nextX = v.x + v.vx * dt;
      const nextZ = v.z + v.vz * dt;
      const [rx, rz] = this.resolveBuildingCollision(nextX, v.y, nextZ, v.halfWidth + 0.35);
      const aheadWater = waterSurfaceAt(rx, rz);
      const inWater = aheadWater !== null && groundHeightAt(rx, rz) < aheadWater - 1.2;
      const pushed = Math.hypot(rx - nextX, rz - nextZ) > 0.05;
      if (!inWater) {
        v.x = rx;
        v.z = rz;
      }
      const route = this.routes.get(v.id);
      if (route) {
        route.stuck = pushed || inWater ? route.stuck + dt : Math.max(0, route.stuck - dt);
        if (route.stuck > 2.5) {
          reverseRoute(route);
          route.stuck = 0;
        }
      }
      v.y = vehicleGroundAt(v.x, v.z);
      v.pitchVisual = THREE.MathUtils.damp(v.pitchVisual, 0, 8, dt);
      v.mesh.position.set(v.x, v.y, v.z);
      v.mesh.rotation.y = v.angle;
      v.chassisGroup.rotation.x = v.pitchVisual + this.slopePitch(v);
      v.wheels.forEach((w) => (w.rotation.x += v.speed * dt * 2.6));
    }
  }

  private resolveAllVehicleCollisions() {
    // Broadphase espacial: solo se prueban pares que comparten celdas vecinas.
    const cellSize = 32;
    const cells = new Map<string, Array<{ vehicle: VehicleEntity; index: number }>>();
    for (let index = 0; index < this.vehicles.length; index++) {
      const vehicle = this.vehicles[index];
      if (vehicle.isDestroyed) continue;
      const key = `${Math.floor(vehicle.x / cellSize)},${Math.floor(vehicle.z / cellSize)}`;
      const bucket = cells.get(key);
      if (bucket) bucket.push({ vehicle, index });
      else cells.set(key, [{ vehicle, index }]);
    }

    for (let i = 0; i < this.vehicles.length; i++) {
      const a = this.vehicles[i];
      if (a.isDestroyed) continue;
      const cellX = Math.floor(a.x / cellSize);
      const cellZ = Math.floor(a.z / cellSize);
      for (let ox = -1; ox <= 1; ox++) {
        for (let oz = -1; oz <= 1; oz++) {
          const nearby = cells.get(`${cellX + ox},${cellZ + oz}`);
          if (!nearby) continue;
          for (const entry of nearby) {
            if (entry.index <= i || entry.vehicle.isDestroyed) continue;
            this.resolveVehiclePairCollision(a, entry.vehicle);
          }
        }
      }

      // 2. Vehicles vs Destructible Barrels & Props
      if (Math.abs(a.speed) > 8) {
        const nearbyProps = this.propCollisionGrid.get(`${Math.floor(a.x / 32)},${Math.floor(a.z / 32)}`) ?? [];
        for (const propIndex of nearbyProps) {
          const prop = this.world.props[propIndex];
          if (prop.hp <= 0) continue;
          const dist = Math.hypot(a.x - prop.x, a.z - prop.z);
          if (dist < a.halfWidth + prop.radius + 0.7 && Math.abs(a.y - prop.y) < 3.0) {
            this.damageProp(prop, 45);
            a.speed *= 0.85;
            if (a === this.activeVehicle && this.collisionCooldown <= 0) {
              this.collisionCooldown = 0.2;
              soundEngine.playCollision(0.45);
              this.camShake = Math.max(this.camShake, 0.2);
            }
          }
        }
      }
    }
  }

  private resolveVehiclePairCollision(a: VehicleEntity, b: VehicleEntity) {
    const quickDist = Math.hypot(b.x - a.x, b.z - a.z);
    if (quickDist > a.halfLength + b.halfLength + 1.5) return;

    const aOff = a.halfLength * 0.45;
    const bOff = b.halfLength * 0.45;
    const aRad = a.halfWidth * 1.05;
    const bRad = b.halfWidth * 1.05;
    const aSin = Math.sin(a.angle);
    const aCos = Math.cos(a.angle);
    const bSin = Math.sin(b.angle);
    const bCos = Math.cos(b.angle);

    let bestOverlap = 0;
    let bestNx = 0;
    let bestNz = 0;
    let hitX = 0;
    let hitZ = 0;

    for (const sa of [-1, 1]) {
      const ax = a.x + aSin * aOff * sa;
      const az = a.z + aCos * aOff * sa;
      for (const sb of [-1, 1]) {
        const bx = b.x + bSin * bOff * sb;
        const bz = b.z + bCos * bOff * sb;
        const dx = bx - ax;
        const dz = bz - az;
        const d = Math.hypot(dx, dz) || 0.001;
        const minSum = aRad + bRad;
        const overlap = minSum - d;
        if (overlap > bestOverlap) {
          bestOverlap = overlap;
          bestNx = dx / d;
          bestNz = dz / d;
          hitX = (ax + bx) * 0.5;
          hitZ = (az + bz) * 0.5;
        }
      }
    }

    if (bestOverlap <= 0) return;

    const massA = (a.type === 'combi' || a.type === 'ambulance') ? 2.1 : a.type === 'moto' || a.type === 'mototaxi' ? 0.65 : 1.15;
    const massB = (b.type === 'combi' || b.type === 'ambulance') ? 2.1 : b.type === 'moto' || b.type === 'mototaxi' ? 0.65 : 1.15;
    const invMassA = 1 / massA;
    const invMassB = 1 / massB;
    const invMassSum = invMassA + invMassB;

    a.x -= bestNx * bestOverlap * (invMassA / invMassSum);
    a.z -= bestNz * bestOverlap * (invMassA / invMassSum);
    b.x += bestNx * bestOverlap * (invMassB / invMassSum);
    b.z += bestNz * bestOverlap * (invMassB / invMassSum);

    const avx = a === this.activeVehicle ? a.vx : Math.sin(a.angle) * a.speed;
    const avz = a === this.activeVehicle ? a.vz : Math.cos(a.angle) * a.speed;
    const bvx = b === this.activeVehicle ? b.vx : Math.sin(b.angle) * b.speed;
    const bvz = b === this.activeVehicle ? b.vz : Math.cos(b.angle) * b.speed;

    const rvx = bvx - avx;
    const rvz = bvz - avz;
    const relAlongNormal = rvx * bestNx + rvz * bestNz;

    if (relAlongNormal < 0) {
      const impact = -relAlongNormal;
      const restitution = 0.42;
      const jImpulse = (-(1 + restitution) * relAlongNormal) / invMassSum;

      a.vx -= jImpulse * invMassA * bestNx;
      a.vz -= jImpulse * invMassA * bestNz;
      b.vx += jImpulse * invMassB * bestNx;
      b.vz += jImpulse * invMassB * bestNz;

      a.speed *= 0.68;
      b.speed *= 0.68;
      b.aiTargetAngle += (Math.random() > 0.5 ? 1 : -1) * Math.min(0.85, impact * 0.015);
      a.pitchVisual = -0.1;
      b.pitchVisual = -0.1;

      if (impact > 12) {
        this.spawnParticles(hitX, Math.max(a.y, b.y) + 1.1, hitZ, 0xfacc15, 7);
        const involvesPlayer = a === this.activeVehicle || b === this.activeVehicle;
        if (involvesPlayer && this.collisionCooldown <= 0) {
          this.collisionCooldown = 0.22;
          soundEngine.playCollision(Math.min(1, impact / 60));
          this.camShake = Math.max(this.camShake, Math.min(0.65, impact / 75));
        }
        if (involvesPlayer && impact > 9) {
          const bike = a === this.activeVehicle ? a : b;
          if (this.isTwoWheeler(bike)) this.crashFromBike(bike, impact * 1.3, 'choque');
        }
        for (const w of [a, b]) {
          if (!w.rider || w === this.activeVehicle) continue;
          const o = w === a ? b : a;
          const ddx = w.x - o.x, ddz = w.z - o.z, dl = Math.hypot(ddx, ddz) || 1;
          this.crashRider(w, impact * 1.2, o === this.activeVehicle, w.vx * 0.55 + ddx / dl * impact * 0.18, w.vz * 0.55 + ddz / dl * impact * 0.18);
        }
        if (impact > 30) {
          for (const w of [a, b]) {
            const heavy = w.type === 'combi' || w.type === 'metropolitano' || w.type === 'ambulance';
            if (!heavy && !this.isTwoWheeler(w) && w.speed !== undefined && Math.random() < 0.55) {
              this.startFlip(w, Math.random() < 0.5 ? -1 : 1, Math.min(1.2, impact / 45));
            }
          }
        }
        if (impact > 22) {
          const dmg = impact * 0.48;
          this.damageVehicle(a, dmg * (invMassA / invMassSum), hitX, hitZ);
          this.damageVehicle(b, dmg * (invMassB / invMassSum), hitX, hitZ);
          if (involvesPlayer && this.wanted === 0 && (a.type === 'police' || b.type === 'police' || impact > 42)) {
            this.raiseWanted(1);
          }
        }
      }
    }

    a.mesh.position.set(a.x, a.y, a.z);
    b.mesh.position.set(b.x, b.y, b.z);
  }

  private spawnArmoredPursuer() {
    const angle = Math.random() * Math.PI * 2;
    const x = THREE.MathUtils.clamp(this.px + Math.cos(angle) * 105, -360, HILLS_MAX_X - 30);
    const z = THREE.MathUtils.clamp(this.pz + Math.sin(angle) * 105, -880, 380);
    const mesh = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x46534a, roughness: 0.88, metalness: 0.24 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x202923, roughness: 0.92 });
    const hull = new THREE.Mesh(new THREE.BoxGeometry(3.1, 1.15, 5.2), hullMat);
    hull.position.y = 1.05;
    hull.castShadow = true;
    mesh.add(hull);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.7, 2.7), hullMat);
    upper.position.set(0, 1.92, -0.15);
    upper.castShadow = true;
    mesh.add(upper);
    const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.82, 0.42, 20), darkMat);
    turret.position.set(0, 2.38, 0.1);
    mesh.add(turret);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 1.8, 20), darkMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 2.43, 1.18);
    mesh.add(barrel);
    for (const side of [-1, 1]) {
      for (const axle of [-1.7, -0.55, 0.65, 1.72]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.34, 20), darkMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(side * 1.62, 0.55, axle);
        mesh.add(wheel);
      }
    }
    mesh.position.set(x, groundHeightAt(x, z), z);
    mesh.rotation.y = angle;
    this.scene.add(mesh);
    this.armoredPursuers.push({ mesh, x, z, angle, speed: 0, route: nearestRoute(x, z, angle, false) });
  }

  private updatePursuitSupport(dt: number, elapsed: number) {
    // Banda de pinchos: un policía aparece junto a la vía, se prepara y la lanza en arco; se despliega al caer.
    if (this.wanted >= 4 && this.activeVehicle && !this.activeSpikeStrip) {
      this.spikeStripTimer -= dt;
      if (this.spikeStripTimer <= 0) {
        this.spikeStripTimer = 18;
        const car = this.activeVehicle;
        const ang = car.angle;
        const dist = THREE.MathUtils.clamp(Math.abs(car.speed) * 3.8, 46, 95);
        const x = car.x + Math.sin(ang) * dist;
        const z = car.z + Math.cos(ang) * dist;
        const strip = new THREE.Group();
        const base = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.05, 0.46), new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.6, metalness: 0.6 }));
        base.position.y = 0.03;
        strip.add(base);
        const spikeMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.25, metalness: 0.95 });
        const spikes = new THREE.InstancedMesh(new THREE.ConeGeometry(0.035, 0.2, 6), spikeMat, 36);
        const m4 = new THREE.Matrix4();
        for (let i = 0; i < 36; i++) {
          m4.makeTranslation(-2.65 + (i % 18) * 0.31, 0.15, (i < 18 ? -0.1 : 0.1));
          spikes.setMatrixAt(i, m4);
        }
        strip.add(spikes);
        for (const sx of [-1, 1]) {
          const cap = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.5), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
          cap.position.set(sx * 2.95, 0.06, 0);
          cap.name = 'stripBeacon';
          strip.add(cap);
        }
        strip.visible = false;
        strip.position.set(x, groundHeightAt(x, z) + 0.02, z);
        strip.rotation.y = ang;
        this.scene.add(strip);
        const officer = createEnemyModel('police', this.textures.contactShadow, 'lima');
        const ox = x + Math.cos(ang) * 5.4, oz = z - Math.sin(ang) * 5.4;
        officer.mesh.position.set(ox, groundHeightAt(ox, oz), oz);
        officer.mesh.rotation.y = Math.atan2(x - ox, z - oz);
        this.scene.add(officer.mesh);
        this.activeSpikeStrip = { mesh: strip, x, z, ttl: 14, phase: 'wind', t: 0, officer, from: new THREE.Vector3(), angle: ang };
        this.pushNotification('¡Policía adelante! Preparan una banda de pinchos', 'warning');
        soundEngine.bark('¡Alto! ¡Deténgase!', Math.hypot(ox - car.x, oz - car.z), 7, true);
      }
    }
    if (this.activeSpikeStrip) {
      const strip = this.activeSpikeStrip;
      strip.ttl -= dt;
      strip.t += dt;
      const o = strip.officer;
      const smooth = (k: number) => k * k * (3 - 2 * k);
      if (strip.phase === 'wind') {
        // Brazo atrás, torso girado y el otro brazo señalando a la vía
        const k = smooth(THREE.MathUtils.clamp(strip.t / 0.9, 0, 1));
        o.rightArm.rotation.x = THREE.MathUtils.lerp(o.rightArm.rotation.x, 1.25 * k, 0.4);
        o.rightElbow.rotation.x = THREE.MathUtils.lerp(o.rightElbow.rotation.x, -0.5 * k, 0.4);
        o.leftArm.rotation.x = THREE.MathUtils.lerp(o.leftArm.rotation.x, -1.7 * k, 0.3);
        if (o.spine) { o.spine.rotation.y = 0.5 * k; o.spine.rotation.x = -0.15 * k; }
        if (strip.t >= 1.15) {
          // Suelta la banda desde la mano
          const hand = (o.rightWrist ?? o.rightElbow).getWorldPosition(new THREE.Vector3());
          strip.from.copy(hand);
          strip.mesh.visible = true;
          strip.mesh.scale.set(0.12, 1, 1);
          strip.phase = 'flight'; strip.t = 0;
          const d = Math.hypot(hand.x - this.px, hand.z - this.pz);
          this.soundscape.throwWhoosh(soundEngine.getBus(), d, 0);
        }
      } else if (strip.phase === 'flight') {
        const k = THREE.MathUtils.clamp(strip.t / 0.55, 0, 1);
        // Brazo que lanza hacia adelante
        o.rightArm.rotation.x = THREE.MathUtils.lerp(1.25, -2.0, smooth(Math.min(1, k * 2.2)));
        o.rightElbow.rotation.x = THREE.MathUtils.lerp(-0.5, -0.15, k);
        if (o.spine) o.spine.rotation.y = THREE.MathUtils.lerp(0.5, -0.35, smooth(Math.min(1, k * 2.2)));
        const gy = groundHeightAt(strip.x, strip.z) + 0.05;
        const px = THREE.MathUtils.lerp(strip.from.x, strip.x, k);
        const pz = THREE.MathUtils.lerp(strip.from.z, strip.z, k);
        const py = THREE.MathUtils.lerp(strip.from.y, gy, k) + Math.sin(Math.PI * k) * 2.4;
        strip.mesh.position.set(px, py, pz);
        strip.mesh.rotation.set(0, strip.angle, k * 5.5 * (1 - k * 0.2));
        if (k >= 1) {
          strip.mesh.position.set(strip.x, gy, strip.z);
          strip.mesh.rotation.set(0, strip.angle, 0);
          strip.phase = 'unroll'; strip.t = 0;
          this.spawnParticles(strip.x, gy + 0.2, strip.z, 0xd1d5db, 6);
          const d = Math.hypot(strip.x - this.px, strip.z - this.pz);
          const pan = d > 0.5 ? THREE.MathUtils.clamp(((strip.x - this.px) * this.listenerRight.x + (strip.z - this.pz) * this.listenerRight.z) / d, -1, 1) * 0.8 : 0;
          this.soundscape.stripClatter(soundEngine.getBus(), d, pan);
        }
      } else if (strip.phase === 'unroll') {
        const k = THREE.MathUtils.clamp(strip.t / 0.4, 0, 1);
        const bounce = 1 + Math.sin(k * Math.PI) * 0.06;
        strip.mesh.scale.set(THREE.MathUtils.lerp(0.12, 1, smooth(k)) * bounce, 1, 1);
        o.rightArm.rotation.x = THREE.MathUtils.lerp(o.rightArm.rotation.x, 0.1, 0.15);
        o.leftArm.rotation.x = THREE.MathUtils.lerp(o.leftArm.rotation.x, -0.2, 0.15);
        if (o.spine) o.spine.rotation.y = THREE.MathUtils.lerp(o.spine.rotation.y, 0, 0.15);
        if (k >= 1) { strip.phase = 'armed'; strip.t = 0; }
      } else {
        o.rightArm.rotation.x = THREE.MathUtils.lerp(o.rightArm.rotation.x, 0.05, 0.1);
        o.leftArm.rotation.x = THREE.MathUtils.lerp(o.leftArm.rotation.x, 0.05, 0.1);
      }
      // Balizas rojas parpadeantes en los extremos
      const blink = Math.sin(elapsed * 14) > 0;
      strip.mesh.traverse((c) => { if (c.name === 'stripBeacon') (c as THREE.Mesh).visible = blink; });
      const hit = strip.phase === 'armed' && this.activeVehicle && Math.hypot(this.activeVehicle.x - strip.x, this.activeVehicle.z - strip.z) < 3.1;
      if (hit && this.activeVehicle) {
        const car = this.activeVehicle;
        if (car.spikeOriginalMaxSpeed === undefined) car.spikeOriginalMaxSpeed = car.maxSpeed;
        car.spikeSlowTimer = 9;
        car.maxSpeed = Math.min(car.maxSpeed, car.spikeOriginalMaxSpeed * 0.48);
        car.speed *= 0.42;
        this.camShake = Math.max(this.camShake, 0.7);
        soundEngine.playCollision(0.7);
        this.soundscape.tireBurst(soundEngine.getBus());
        this.spawnParticles(car.x, car.y + 0.3, car.z, 0xfacc15, 10);
        this.showBanner('¡Pinchos! Neumáticos reventados · velocidad reducida', 3);
        this.scene.remove(strip.mesh); this.scene.remove(o.mesh);
        this.activeSpikeStrip = null;
      } else if (strip.ttl <= 0 || this.wanted < 4) {
        this.scene.remove(strip.mesh); this.scene.remove(o.mesh);
        this.activeSpikeStrip = null;
      }
    }
    const damagedCar = this.activeVehicle;
    if (damagedCar && damagedCar.spikeSlowTimer !== undefined && damagedCar.spikeSlowTimer > 0) {
      damagedCar.spikeSlowTimer = Math.max(0, damagedCar.spikeSlowTimer - dt);
      if (damagedCar.spikeSlowTimer === 0 && damagedCar.spikeOriginalMaxSpeed !== undefined) {
        damagedCar.maxSpeed = damagedCar.spikeOriginalMaxSpeed;
        damagedCar.spikeOriginalMaxSpeed = undefined;
        this.showBanner('Neumáticos reparados', 2);
      }
    }

    if (this.wanted >= 6) {
      while (this.armoredPursuers.length < 2) this.spawnArmoredPursuer();
    } else if (this.armoredPursuers.length) {
      for (const unit of this.armoredPursuers) this.scene.remove(unit.mesh);
      this.armoredPursuers = [];
    }
    for (const unit of this.armoredPursuers) {
      const guide = steer(unit.route, unit.x, unit.z);
      if (guide.lost) unit.route = nearestRoute(unit.x, unit.z, unit.angle, false);
      let desired = guide.heading;
      const distance = Math.hypot(this.px - unit.x, this.pz - unit.z);
      if (distance < 28 && this.hasLineOfSight(unit.x, unit.z, this.px, this.pz)) {
        desired = Math.atan2(this.px - unit.x, this.pz - unit.z);
      }
      let diff = desired - unit.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      unit.angle += THREE.MathUtils.clamp(diff * 1.5, -0.72, 0.72) * dt;
      unit.speed = THREE.MathUtils.damp(unit.speed, distance > 24 ? 8.5 : 4.2, 1.8, dt);
      unit.x += Math.sin(unit.angle) * unit.speed * dt;
      unit.z += Math.cos(unit.angle) * unit.speed * dt;
      unit.mesh.position.set(unit.x, groundHeightAt(unit.x, unit.z), unit.z);
      unit.mesh.rotation.y = unit.angle;
      unit.mesh.rotation.z = Math.sin(elapsed * 2 + unit.x) * 0.012;
    }
  }

  // ---- IA de NPC: sondeo de obstáculos con rejilla espacial (no recorre todos los colliders) ----
  private npcGrid = new Map<number, typeof WORLD_COLLIDERS>();
  private npcGridCount = -1;
  private npcGridCell(cx: number, cz: number) { return cx * 4096 + cz; }
  private ensureNpcGrid() {
    if (this.npcGridCount === WORLD_COLLIDERS.length) return;
    this.npcGridCount = WORLD_COLLIDERS.length;
    this.npcGrid.clear();
    for (const c of WORLD_COLLIDERS) {
      if (c.tag.startsWith('torre_escalera_') || c.h < 0.5) continue;
      const x0 = Math.floor((c.x - c.w / 2 - 1) / 16), x1 = Math.floor((c.x + c.w / 2 + 1) / 16);
      const z0 = Math.floor((c.z - c.d / 2 - 1) / 16), z1 = Math.floor((c.z + c.d / 2 + 1) / 16);
      for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
        const k = this.npcGridCell(gx, gz);
        const list = this.npcGrid.get(k);
        if (list) list.push(c); else this.npcGrid.set(k, [c]);
      }
    }
  }
  private npcBlockedAt(x: number, y: number, z: number, r = 0.55): boolean {
    const list = this.npcGrid.get(this.npcGridCell(Math.floor(x / 16), Math.floor(z / 16)));
    if (list) {
      for (const c of list) {
        if (y >= c.y + c.h - 0.2 || y + 1.7 <= c.y) continue;
        if (Math.abs(x - c.x) < c.w / 2 + r && Math.abs(z - c.z) < c.d / 2 + r) return true;
      }
    }
    const water = waterSurfaceAt(x, z);
    return water !== null && groundHeightAt(x, z) < water - 0.8;
  }
  /** Rumbo deseado → rumbo libre de obstáculos (esquiva paredes, postes, mostradores y agua). */
  private npcSteer(e: EnemyEntity, desired: number, dt: number, look = 1.8): number {
    this.ensureNpcGrid();
    e.steerTimer = (e.steerTimer ?? 0) - dt;
    if (e.steerTimer <= 0 || e.steerAngle === undefined) {
      e.steerTimer = 0.14 + Math.random() * 0.06;
      const clear = (a: number) =>
        !this.npcBlockedAt(e.x + Math.sin(a) * look, e.y, e.z + Math.cos(a) * look) &&
        !this.npcBlockedAt(e.x + Math.sin(a) * look * 0.5, e.y, e.z + Math.cos(a) * look * 0.5);
      let best = desired;
      if (!clear(desired)) {
        const pref = e.steerSide ?? (e.id % 2 ? 1 : -1);
        best = desired + pref * 3; // ninguna salida: media vuelta
        for (const off of [0.55, 1.1, 1.65, 2.2]) {
          if (clear(desired + pref * off)) { best = desired + pref * off; break; }
          if (clear(desired - pref * off)) { best = desired - pref * off; e.steerSide = -pref; break; }
        }
      }
      e.steerAngle = best;
    }
    return e.steerAngle ?? desired;
  }

  private updateEnemiesAndPolice(dt: number, elapsed: number) {
    this.updatePursuitSupport(dt, elapsed);
    this.ambientPopulationTimer -= dt;
    if(this.ambientPopulationTimer<=0) {
      this.ambientPopulationTimer=2.4;
      this.maintainAmbientPopulation();
    }
    // Respuesta escalonada: primero agentes a pie; las patrullas llegan desde la tercera estrella.
    if (this.wanted > 0) {
      const responseByStar = [
        { officers: 0, patrols: 0 },
        { officers: 1, patrols: 0 },
        { officers: 2, patrols: 0 },
        { officers: 2, patrols: 1 },
        { officers: 3, patrols: 2 },
        { officers: 4, patrols: 3 },
        { officers: 6, patrols: 5 },
      ];
      const response = responseByStar[Math.min(6, this.wanted)];
      const targetUnits = response.officers;
      const desiredPatrols = response.patrols;
      const activeCops = this.enemies.filter((e) => e.kind === 'police' || e.kind === 'suat').length;
      const activePatrols = this.vehicles.filter((v) => v.type === 'police' && v.isPoliceChaser && !v.isDestroyed).length;
      this.policeSpawnTimer -= dt;
      if ((activeCops < targetUnits || activePatrols < desiredPatrols) && this.policeSpawnTimer <= 0) {
        // Un refuerzo por intervalo: la respuesta se siente progresiva y no aparece toda de golpe.
        this.policeSpawnTimer = this.wanted >= 6 ? 1.8 : 2.6;
        if (activeCops < targetUnits) {
          const ang = Math.random() * Math.PI * 2;
          const sx = THREE.MathUtils.clamp(this.px + Math.cos(ang) * 65, -360, HILLS_MAX_X - 30);
          const sz = THREE.MathUtils.clamp(this.pz + Math.sin(ang) * 65, -380, 380);
          const kind = this.wanted >= 5 ? 'suat' : 'police';
          if (this.wanted >= 6 && activeCops === 0) this.pushNotification('Alerta máxima: despliegue especial en la zona', 'warning');
          this.spawnEnemy(kind, sx, sz);
        } else if (activePatrols < desiredPatrols) {
          // Activa solo una patrulla por intervalo; las siguientes llegan conforme sube la presión.
          const car = this.vehicles
            .filter((v) => v.type === 'police' && !v.isDestroyed && v !== this.activeVehicle && !v.isPoliceChaser)
            .sort((a, b) => Math.hypot(a.x - this.px, a.z - this.pz) - Math.hypot(b.x - this.px, b.z - this.pz))[0];
          let patrolCar = car;
          if (!patrolCar) {
            const spawnAngle = Math.random() * Math.PI * 2;
            const spawnX = THREE.MathUtils.clamp(this.px + Math.cos(spawnAngle) * 82, -360, HILLS_MAX_X - 30);
            const spawnZ = THREE.MathUtils.clamp(this.pz + Math.sin(spawnAngle) * 82, -880, 380);
            const safe = this.resolveBuildingCollision(spawnX, groundHeightAt(spawnX, spawnZ), spawnZ, 2.1);
            patrolCar = createVehicleModel(this.nextEntityId++, 'police', safe[0], groundHeightAt(safe[0], safe[1]), safe[1], spawnAngle, this.textures.contactShadow);
            patrolCar.aiMode = 'grid';
            this.scene.add(patrolCar.mesh);
            this.vehicles.push(patrolCar);
          }
          patrolCar.isPoliceChaser = true;
          patrolCar.speed = Math.max(patrolCar.speed, 3);
          this.emptied.delete(patrolCar.id);
          this.routes.set(patrolCar.id, nearestRoute(patrolCar.x, patrolCar.z, patrolCar.angle, false));
          if (activePatrols === 0) this.pushNotification('Primera patrulla en persecución', 'warning');
        }
      }
    }

    let anyPoliceLoS = false;
    // Civiles que ya huyen: contagian el pánico a quienes los ven cerca.
    const panicked: Array<[number, number]> = [];
    for (const o of this.enemies) if ((o.kind === 'citizen' || o.kind === 'merchant') && o.behaviorState === 'fleeing' && !o.metroPassenger) panicked.push([o.x, o.z]);

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.metroPassenger) {
        const passenger = e.metroPassenger;
        const trainState = passenger.line === 3
          ? sierraMetroState(elapsed - this.sierraPhase)
          : linearMetroState(elapsed, passenger.line === 1 ? 0 : 3.4);
        const stationCount = passenger.line === 3 ? SIERRA_METRO_STATIONS.length : LINEAR_METRO_STATIONS.length;
        const platformY = passenger.line === 1 ? 15.1 : passenger.line === 2 ? -10.36 : -11.91;
        if (passenger.phase === 'aboard') {
          e.mesh.visible = false;
          if (trainState.station === passenger.destination) {
            passenger.station = passenger.destination;
            passenger.direction = passenger.station >= stationCount - 1 ? -1
              : passenger.station <= 0 ? 1 : passenger.direction;
            passenger.destination = passenger.station + passenger.direction;
            passenger.phase = 'waiting';
            passenger.waitTimer = 5 + (e.id % 5) * 1.5;
            if (passenger.line === 3) {
              const platform = SIERRA_METRO_STATIONS[passenger.station];
              const side=e.id%2===0?-1:1;
              e.x = platform.x + side*6.5;
              e.z = platform.z + (e.id%3===0?-12:12);
            } else {
              const side=e.id%2===0?-1:1;
              e.x = (passenger.line === 1 ? 260 : 130) + (passenger.line===2?side*5.6:side*5.2);
              e.z = LINEAR_METRO_STATIONS[passenger.station] + (passenger.line===2?(e.id%3===0?-12:12):(e.id%3===0?-5.5:5.5));
            }
            e.y = platformY;
            e.vx = 0; e.vz = 0;
            e.mesh.position.set(e.x, e.y, e.z);
            if(passenger.line!==1) {
              this.poseNpcSeated(e);
            }
            e.mesh.visible = true;
          }
          continue;
        }
        e.mesh.visible = true;
        passenger.waitTimer -= dt;
        e.vx = 0; e.vz = 0;
        e.y = platformY;
        e.mesh.position.set(e.x, e.y, e.z);
        if(passenger.line!==1) {
          this.poseNpcSeated(e);
        }
        if (passenger.waitTimer <= 0 && trainState.station === passenger.station) {
          passenger.phase = 'aboard';
          e.mesh.visible = false;
        }
        continue;
      }
      if (e.isRidingWithPlayer) {
        e.mesh.visible = false;
        continue;
      }
      if (e.ridingBike) continue; // se anima en updateBikeRiders
      if (e.knock) { this.updateNpcKnock(e, dt); continue; }
      const dx = this.px - e.x;
      const dz = this.pz - e.z;
      const dist = Math.hypot(dx, dz);
      const isMissionCritical = e.isMissionCompanion || e.kind === 'police' || e.kind === 'suat' || e.kind === 'gang';
      // Los peatones lejanos se ocultan y reaparecen al acercarse el jugador.
      const npcVisibleRange = isMissionCritical ? 210 : 148;
      e.mesh.visible = dist <= npcVisibleRange;
      if (dist > npcVisibleRange) continue;
      // Los civiles distantes quedan en pausa hasta que el jugador se acerque:
      // reduce IA, colisiones, animación facial y trabajo por frame.
      if (!isMissionCritical && dist > 88) continue;
      const isAimedAt = this.isAiming && this.aimTargetEntityId === e.id && dist < 34;

      // Physical hit stagger recovery (brief knockback tilt before regaining posture)
      if (e.staggerTimer > 0) {
        e.staggerTimer = Math.max(0, e.staggerTimer - dt);
        const tumble = THREE.MathUtils.smoothstep(e.staggerTimer, 0, 0.95);
        e.mesh.rotation.x = -Math.sin((e.staggerTimer / 0.95) * Math.PI) * THREE.MathUtils.lerp(0.32, 0.82, tumble);
        e.mesh.rotation.z = THREE.MathUtils.damp(e.mesh.rotation.z, Math.sin((e.staggerTimer / 0.95) * Math.PI) * 0.58, 9, dt);
      } else {
        e.mesh.rotation.x = THREE.MathUtils.damp(e.mesh.rotation.x, 0, 12, dt);
        e.mesh.rotation.z = THREE.MathUtils.damp(e.mesh.rotation.z, 0, 12, dt);
      }

      // Los acompañantes de historia no reaccionan como civiles ni se vuelven hostiles.
      if (e.isMissionCompanion) {
        e.behaviorState = 'peaceful';
        e.alertScore = 0;
      } else if (e.kind === 'police' || e.kind === 'suat') {
        if (this.wanted > 0) {
          e.behaviorState = 'hostile';
          e.alertScore = 100;
          if (dist < 92 && this.hasLineOfSight(e.x, e.z, this.px, this.pz)) {
            anyPoliceLoS = true;
          }
        } else {
          e.behaviorState = 'peaceful';
          e.alertScore = Math.max(0, e.alertScore - 15 * dt);
        }
      } else if (e.kind === 'citizen' || e.kind === 'merchant') {
        let scared = false;
        if (e.behaviorState !== 'fleeing') for (const [fx, fz] of panicked) {
          if (Math.abs(fx - e.x) < 12 && Math.abs(fz - e.z) < 12) { scared = true; break; }
        }
        // Si un auto a gran velocidad viene hacia ellos, se lanzan a un costado.
        const car = this.activeVehicle;
        if ((e.dodgeTimer ?? 0) <= 0) {
          e.dodgeTimer = undefined;
          if (car && Math.abs(car.speed) > 7) {
            const fwdX = Math.sin(car.angle) * Math.sign(car.speed), fwdZ = Math.cos(car.angle) * Math.sign(car.speed);
            const rx = e.x - car.x, rz = e.z - car.z;
            const ahead = rx * fwdX + rz * fwdZ;
            const lateral = rx * fwdZ - rz * fwdX;
            const speed = Math.abs(car.speed);
            const inBumperZone =
              ahead > car.halfLength * 0.45 &&
              ahead < car.halfLength + 0.7 &&
              Math.abs(lateral) < car.halfWidth + 0.38;
            if (inBumperZone && speed > 9) {
              // Impacto arcade no gráfico: impulso frontal + desplazamiento lateral y tropiezo amplio.
              const side = lateral >= 0 ? 1 : -1;
              const impact = THREE.MathUtils.clamp((speed - 8) * 0.34, 1.8, 7.5);
              e.vx = fwdX * impact + fwdZ * side * impact * 0.42;
              e.vz = fwdZ * impact - fwdX * side * impact * 0.42;
              e.staggerTimer = 0.95;
              e.dodgeTimer = 1.2;
              e.alertScore = 100;
              e.behaviorState = 'fleeing';
              e.panicTimer = 4;
              this.camShake = Math.max(this.camShake, Math.min(0.16, speed * 0.006));
              soundEngine.playCollision(Math.min(0.8, speed / 28));
              if (speed > 13) this.detachNpcToyPart(e, speed, fwdX, fwdZ);
            } else if (ahead > 1 && ahead < 5 + speed * 0.7 && Math.abs(lateral) < 2.6) {
              const side = lateral >= 0 ? 1 : -1;
              e.vx = fwdZ * side * 6.2; e.vz = -fwdX * side * 6.2;
              e.dodgeTimer = 0.6;
              e.alertScore = Math.min(100, e.alertScore + 30);
              e.panicTimer = 3;
            }
          }
        }
        if (e.dodgeTimer !== undefined) e.dodgeTimer -= dt;
        if (isAimedAt || (this.wanted >= 2 && dist < 24)) {
          e.alertScore = Math.min(100, e.alertScore + 75 * dt);
        } else if (scared) {
          e.alertScore = Math.min(100, e.alertScore + 48 * dt);
        } else if (dist > 34) {
          e.alertScore = Math.max(0, e.alertScore - 14 * dt);
        } else {
          e.alertScore = Math.max(0, e.alertScore - 5 * dt);
        }
        e.behaviorState =
          e.alertScore >= 45 ? 'fleeing' : e.alertScore >= 18 ? 'curious' : 'peaceful';
      } else if (e.kind === 'gang') {
        const isElimMissionHostile =
          this.mission?.type === 'eliminate' &&
          Math.hypot(e.x - this.mission.targetX, e.z - this.mission.targetZ) < 34 &&
          dist < 32;

        if (isElimMissionHostile || isAimedAt) {
          e.alertScore = Math.min(100, e.alertScore + 52 * dt);
        } else if (dist < 7.5 && !this.activeVehicle && this.currentWeaponId !== 'fists' && this.currentWeaponId !== 'bat' && this.currentWeaponId !== 'crowbar') {
          // Threatening personal space with firearm drawn
          e.alertScore = Math.min(100, e.alertScore + 34 * dt);
        } else if (dist > 38 || (!this.isAiming && !this.isMouseFiring)) {
          e.alertScore = Math.max(0, e.alertScore - 8 * dt);
        }
        e.behaviorState =
          e.alertScore >= 58 ? 'hostile' : e.alertScore >= 24 ? 'defensive' : 'peaceful';
      }

      // Los aliados siguen al jugador con separación lateral, corren para alcanzarlo
      // y se detienen cerca; nunca disparan ni se alejan a vagar como peatones.
      if (e.isMissionCompanion && e.companionMode === 'contact' && e.staggerTimer <= 0) {
        // Contacto de la misión: espera en su sitio y se gira hacia ti cuando te acercas.
        e.vx = THREE.MathUtils.damp(e.vx, 0, 7, dt);
        e.vz = THREE.MathUtils.damp(e.vz, 0, 7, dt);
        if (dist < 28) e.angle = Math.atan2(dx, dz);
      } else if (e.isMissionCompanion && e.staggerTimer <= 0) {
        const slot = e.companionSlot ?? 0;
        const side = slot % 2 === 0 ? -1 : 1;
        const followDistance = 3.2 + Math.floor(slot / 2) * 1.7;
        const targetX = this.px - Math.sin(this.pAngle) * followDistance + Math.cos(this.pAngle) * side * 2.2;
        const targetZ = this.pz - Math.cos(this.pAngle) * followDistance - Math.sin(this.pAngle) * side * 2.2;
        const followX = targetX - e.x;
        const followZ = targetZ - e.z;
        const followDist = Math.hypot(followX, followZ);
        if (followDist > 1.8) {
          const followSpeed = Math.min(8.5, 3.8 + followDist * 0.42);
          const followAng = this.npcSteer(e, Math.atan2(followX, followZ), dt, 2.2);
          e.angle = followAng;
          e.vx = THREE.MathUtils.damp(e.vx, Math.sin(followAng) * followSpeed, 5.5, dt);
          e.vz = THREE.MathUtils.damp(e.vz, Math.cos(followAng) * followSpeed, 5.5, dt);
        } else {
          e.vx = THREE.MathUtils.damp(e.vx, 0, 7, dt);
          e.vz = THREE.MathUtils.damp(e.vz, 0, 7, dt);
          e.angle = THREE.MathUtils.damp(e.angle, this.pAngle + Math.PI, 3, dt);
        }
        e.leftArm.rotation.x = THREE.MathUtils.damp(e.leftArm.rotation.x, 0, 7, dt);
        e.rightArm.rotation.x = THREE.MathUtils.damp(e.rightArm.rotation.x, 0, 7, dt);
      } else if (
        e.behaviorState === 'hostile' && e.kind === 'gang' &&
        this.currentWeaponId === 'fists' && !this.activeVehicle &&
        dist < 18 && e.staggerTimer <= 0
      ) {
        const toward = Math.atan2(dx, dz);
        e.angle = toward;
        if (dist > 1.55) {
          const moveAng = this.npcSteer(e, toward, dt, 2.2);
          const speed = THREE.MathUtils.clamp((dist - 1.2) * 0.72, 1.3, 4.6);
          e.vx = THREE.MathUtils.damp(e.vx, Math.sin(moveAng) * speed, 7, dt);
          e.vz = THREE.MathUtils.damp(e.vz, Math.cos(moveAng) * speed, 7, dt);
          e.rightArm.rotation.x = THREE.MathUtils.damp(e.rightArm.rotation.x, -0.8, 10, dt);
          e.leftArm.rotation.x = THREE.MathUtils.damp(e.leftArm.rotation.x, -0.35, 10, dt);
        } else {
          e.vx = THREE.MathUtils.damp(e.vx, 0, 10, dt);
          e.vz = THREE.MathUtils.damp(e.vz, 0, 10, dt);
          e.fireCooldown -= dt;
          e.rightArm.rotation.x = THREE.MathUtils.damp(e.rightArm.rotation.x, -1.25, 14, dt);
          e.leftArm.rotation.x = THREE.MathUtils.damp(e.leftArm.rotation.x, -0.85, 14, dt);
          if (e.fireCooldown <= 0 && this.grounded) {
            e.fireCooldown = 1.0 + Math.random() * 0.28;
            this.damagePlayer(8, 'melee', e);
          }
        }
      } else if (e.behaviorState === 'hostile' && dist > 1.2 && e.staggerTimer <= 0) {
        e.angle = Math.atan2(dx, dz);
        const lowHp = e.kind === 'gang' && e.hp < e.maxHp * 0.3;
        // Cada atacante prefiere una distancia distinta, para que no formen una fila.
        const desiredRange = (e.kind === 'suat' ? 16 : 20) * (0.7 + (e.id % 5) * 0.12);
        const moveSpd = e.kind === 'suat' ? 5.8 : 4.6;
        e.strafeTimer = (e.strafeTimer ?? 0) - dt;
        if (e.strafeTimer <= 0 || e.strafeDir === undefined) { e.strafeTimer = 1.2 + Math.random() * 2.2; e.strafeDir = Math.random() < 0.5 ? -1 : 1; }
        const toward = Math.atan2(dx, dz);
        let moveAng = toward;
        let speed = 0;
        if (lowHp) {                 // herido: se repliega mientras sigue disparando
          moveAng = toward + Math.PI; speed = moveSpd * 0.9;
        } else if (dist > desiredRange * 1.25) {   // lejos: avanza
          speed = moveSpd;
        } else if (dist < desiredRange * 0.45) {   // demasiado cerca: retrocede
          moveAng = toward + Math.PI; speed = moveSpd * 0.7;
        } else {                     // a distancia de tiro: se mueve de lado
          moveAng = toward + (e.strafeDir ?? 1) * Math.PI / 2; speed = moveSpd * 0.45;
        }
        if (speed > 0) {
          const steered = this.npcSteer(e, moveAng, dt, 2.0);
          if (Math.abs(Math.atan2(Math.sin(steered - moveAng), Math.cos(steered - moveAng))) > 0.5 && e.strafeTimer < 1.0) { e.strafeDir = -(e.strafeDir ?? 1); e.strafeTimer = 1.6; }
          e.vx = THREE.MathUtils.damp(e.vx, Math.sin(steered) * speed, 7, dt);
          e.vz = THREE.MathUtils.damp(e.vz, Math.cos(steered) * speed, 7, dt);
        } else {
          e.vx = THREE.MathUtils.damp(e.vx, 0, 10, dt);
          e.vz = THREE.MathUtils.damp(e.vz, 0, 10, dt);
        }
        e.rightArm.rotation.x = THREE.MathUtils.damp(e.rightArm.rotation.x, -Math.PI * 0.45, 10, dt);

        e.fireCooldown -= dt;
        if (e.fireCooldown <= 0 && dist < 64 && this.hasLineOfSight(e.x, e.z, this.px, this.pz)) {
          e.fireCooldown = (e.kind === 'suat' ? 0.45 : 1.15) * (0.85 + Math.random() * 0.4);
          this.fireEnemyProjectile(e);
        }
      } else if (e.behaviorState === 'fleeing' && e.staggerTimer <= 0) {
        // Run away from player along opposite vector
        // Huye en dirección contraria, con algo de zigzag, esquivando paredes y agua.
        e.panicTimer = (e.panicTimer ?? 0) + dt;
        e.fearTimer = (e.fearTimer ?? 0) - dt;
        const fromX = e.fearTimer > 0 && e.fearX !== undefined ? e.fearX - e.x : dx;
        const fromZ = e.fearTimer > 0 && e.fearZ !== undefined ? e.fearZ - e.z : dz;
        const awayAng = this.npcSteer(e, Math.atan2(-fromX, -fromZ) + Math.sin(elapsed * 1.7 + e.expressionSeed) * 0.35, dt, 2.4);
        e.angle = awayAng;
        const fleeSpeed = 4.8 + (e.id % 4) * 0.3;
        e.vx = THREE.MathUtils.damp(e.vx, Math.sin(awayAng) * fleeSpeed, 8, dt);
        e.vz = THREE.MathUtils.damp(e.vz, Math.cos(awayAng) * fleeSpeed, 8, dt);
        e.leftArm.rotation.x = -0.9;
        e.rightArm.rotation.x = -0.9;
      } else if ((e.behaviorState === 'defensive' || e.behaviorState === 'curious') && dist > 0.5) {
        // Turn toward player & hold warning posture without firing yet
        e.angle = Math.atan2(dx, dz);
        e.vx = THREE.MathUtils.damp(e.vx, 0, 9, dt);
        e.vz = THREE.MathUtils.damp(e.vz, 0, 9, dt);
        e.rightArm.rotation.x = THREE.MathUtils.damp(
          e.rightArm.rotation.x,
          e.behaviorState === 'defensive' ? -0.65 : 0,
          8,
          dt
        );
      } else {
        // Los peatones ambientales visitan ocasionalmente comercios próximos.
        if(e.isAmbient && !e.ambientShopping && !e.remountBike) {
          e.wanderTimer-=dt;
          if(e.wanderTimer<=0) {
            e.wanderTimer=4+Math.random()*6;
            if(Math.random()<0.22) {
              const nearby=this.ambientShopTargets
                .map(shop=>({shop,d:Math.hypot(shop.x-e.x,shop.z-e.z)}))
                .filter(entry=>entry.d>5&&entry.d<72)
                .sort((a,b)=>a.d-b.d)[0];
              if(nearby) e.ambientShopping={phase:'toShop',x:nearby.shop.x,z:nearby.shop.z,timer:5+Math.random()*8};
            }
          }
        }
        if(e.remountBike) {
          this.stepRemount(e, dt);
        } else if(e.isAmbient && e.ambientShopping) {
          const activity=e.ambientShopping;
          if(activity.phase==='browsing') {
            activity.timer-=dt;
            e.vx=THREE.MathUtils.damp(e.vx,0,7,dt);
            e.vz=THREE.MathUtils.damp(e.vz,0,7,dt);
            // Gesto breve de elegir/pagar; la compra se registra en la economía ambiental,
            // sin instanciar productos ni abrir interfaces para NPC fuera de cámara.
            e.rightArm.rotation.x=THREE.MathUtils.damp(e.rightArm.rotation.x,-0.42+Math.sin(elapsed*4+e.expressionSeed)*0.08,6,dt);
            e.leftArm.rotation.x=THREE.MathUtils.damp(e.leftArm.rotation.x,-0.18,6,dt);
            if(activity.timer<=0) {
              if(!activity.purchaseRecorded) {
                activity.purchaseRecorded=true;
                this.ambientPurchaseCount++;
              }
              activity.phase='returning';
              activity.x=e.homeX; activity.z=e.homeZ;
            }
          } else {
            const dxShop=activity.x-e.x,dzShop=activity.z-e.z;
            const distance=Math.hypot(dxShop,dzShop);
            if(distance<2.2) {
              if(activity.phase==='toShop') {
                // Permanecer frente al local simula elegir y pagar; no abre menús ni crea objetos.
                activity.phase='browsing';
                activity.timer=5+Math.random()*9;
                e.vx=0;e.vz=0;
              } else {
                e.ambientShopping=undefined;
                e.wanderTimer=3+Math.random()*4;
              }
            } else {
              const shopAng=distance>6?this.npcSteer(e,Math.atan2(dxShop,dzShop),dt,1.6):Math.atan2(dxShop,dzShop);
              e.angle=shopAng;
              e.vx=THREE.MathUtils.damp(e.vx,Math.sin(shopAng)*1.25,4.5,dt);
              e.vz=THREE.MathUtils.damp(e.vz,Math.cos(shopAng)*1.25,4.5,dt);
            }
          }
        } else {
          // Paseo ligero alrededor de su punto de barrio.
          e.wanderTimer -= dt;
          if (e.idleTimer !== undefined && e.idleTimer > 0) e.idleTimer -= dt;
          if (e.wanderTimer <= 0) {
            e.wanderTimer = 2.5 + Math.random() * 4.5;
            const distHome = Math.hypot(e.x - e.homeX, e.z - e.homeZ);
            if (distHome > 14) e.wanderAngle = Math.atan2(e.homeX - e.x, e.homeZ - e.z);
            else e.wanderAngle += (Math.random() - 0.5) * 2.2;
            // A veces se detienen unos segundos a mirar alrededor o esperar.
            if (e.kind !== 'merchant' && Math.random() < 0.26) e.idleTimer = 2 + Math.random() * 5;
          }
          const walkSpd = e.kind === 'merchant' ? 0.4 : 1.35 + (e.id % 5) * 0.08;
          if (e.idleTimer !== undefined && e.idleTimer > 0) {
            e.vx = THREE.MathUtils.damp(e.vx, 0, 6, dt);
            e.vz = THREE.MathUtils.damp(e.vz, 0, 6, dt);
            e.angle += Math.sin(elapsed * 0.6 + e.expressionSeed * 3) * 0.6 * dt;
          } else if (e.kind !== 'merchant' || Math.hypot(e.x - e.homeX, e.z - e.homeZ) > 2) {
            const walkAng = this.npcSteer(e, e.wanderAngle, dt, 1.6);
            if (walkAng !== e.wanderAngle && Math.abs(walkAng - e.wanderAngle) > 0.5) e.wanderAngle = walkAng; // elige otro camino
            e.angle = walkAng;
            e.vx = THREE.MathUtils.damp(e.vx, Math.sin(walkAng) * walkSpd, 5, dt);
            e.vz = THREE.MathUtils.damp(e.vz, Math.cos(walkAng) * walkSpd, 5, dt);
          } else {
            e.vx = THREE.MathUtils.damp(e.vx, 0, 6, dt);
            e.vz = THREE.MathUtils.damp(e.vz, 0, 6, dt);
          }
        }
        e.leftArm.rotation.x = THREE.MathUtils.damp(e.leftArm.rotation.x, 0, 8, dt);
        e.rightArm.rotation.x = THREE.MathUtils.damp(e.rightArm.rotation.x, 0, 8, dt);
      }

      if (e.post) {
        // Un golpe o disparo los saca de su puesto: pasan a ser civiles que huyen.
        if (e.hp < e.maxHp - 0.01) { e.post = undefined; e.alertScore = 100; }
        else { e.vx = 0; e.vz = 0; e.x = e.post.x; e.z = e.post.z; }
      }
      e.x += e.vx * dt;
      e.z += e.vz * dt;
      if (!e.post) [e.x, e.z] = this.resolveBuildingCollision(e.x, e.y, e.z, 0.45);
      e.y = groundHeightAt(e.x, e.z);

      e.mesh.position.set(e.x, e.y, e.z);
      e.mesh.rotation.y = e.angle;

      const spd = Math.hypot(e.vx, e.vz);
      // Respuesta inercial de NPC: inclinación lateral con resorte y recuperación amortiguada.
      const npcLateralSpeed = e.vx * Math.cos(e.angle) - e.vz * Math.sin(e.angle);
      const npcTargetLean = THREE.MathUtils.clamp(-npcLateralSpeed * 0.038, -0.2, 0.2);
      const [npcLean, npcLeanVelocity] = stepPoseSpring(
        e.mesh.rotation.z, this.npcLeanVelocities.get(e.id) ?? 0, npcTargetLean, 38, 10, dt
      );
      this.npcLeanVelocities.set(e.id, npcLeanVelocity);
      e.mesh.rotation.z = npcLean;
      // Mirada, parpadeos y microgestos: cada ciudadano tiene un ritmo propio.
      const facePhase = elapsed * 1.35 + e.expressionSeed;
      const talking = Math.max(0, Math.sin(elapsed * 2.15 + e.expressionSeed * 2.7));
      const blink = Math.pow(Math.max(0, Math.sin(elapsed * 0.73 + e.expressionSeed * 4.1)), 34);
      e.headGroup.rotation.y = THREE.MathUtils.damp(e.headGroup.rotation.y, Math.sin(facePhase * 0.47) * 0.11, 3.2, dt);
      e.headGroup.rotation.x = THREE.MathUtils.damp(e.headGroup.rotation.x, Math.sin(facePhase * 0.71) * 0.035, 3.5, dt);
      e.eyes.forEach((eye) => { eye.scale.y = THREE.MathUtils.damp(eye.scale.y, 0.78 * (1 - blink * 0.92), 24, dt); });
      e.brows.forEach((brow, index) => {
        const side = index === 0 ? -1 : 1;
        brow.rotation.z = THREE.MathUtils.damp(brow.rotation.z, side * (0.035 + talking * 0.055), 4.5, dt);
      });
      e.mouth.scale.y = THREE.MathUtils.damp(e.mouth.scale.y, 0.65 + talking * 0.65, 5, dt);
      {
        // Marcha natural por NPC: la amplitud sigue la velocidad (arranque y frenada suaves)
        const nAmpTarget = spd > 0.35 ? THREE.MathUtils.clamp(spd / 2.6, 0.4, 1.6) : 0;
        const nAmp = THREE.MathUtils.damp(e.gaitAmp ?? 0, nAmpTarget, nAmpTarget > 0 ? 9 : 6, dt);
        e.gaitAmp = nAmp;
        const seed = e.expressionSeed;
        if (nAmp > 0.03) e.walkCycle += dt * (spd > 3.5 ? 9.0 : 4.6 + Math.min(2.2, spd * 0.9));
        const ph = e.walkCycle;
        const run = spd > 3.5 ? 1 : 0;
        const stride = Math.sin(ph) + 0.12 * Math.sin(2 * ph + 0.6);
        const a = Math.min(1.25, nAmp);
        const swing = stride * a * (0.3 + run * 0.22);
        const aSwing = Math.sin(ph - 0.35) * a * (0.22 + run * 0.2);
        e.leftLeg.rotation.x = THREE.MathUtils.damp(e.leftLeg.rotation.x, swing, 14, dt);
        e.rightLeg.rotation.x = THREE.MathUtils.damp(e.rightLeg.rotation.x, -swing, 14, dt);
        const bump = (q: number) => Math.pow(Math.max(0, -Math.cos(q + 0.45)), 1.25);
        const kneeK = (0.5 + run * 0.65) * a;
        const lK = 0.07 * Math.min(1, a) + kneeK * bump(ph);
        const rK = 0.07 * Math.min(1, a) + kneeK * bump(ph + Math.PI);
        e.leftKnee.rotation.x = THREE.MathUtils.damp(e.leftKnee.rotation.x, lK, 18, dt);
        e.rightKnee.rotation.x = THREE.MathUtils.damp(e.rightKnee.rotation.x, rK, 18, dt);
        e.leftAnkle.rotation.x = THREE.MathUtils.damp(e.leftAnkle.rotation.x, -(swing + lK) * 0.8 + Math.max(0, swing) * 0.25, 18, dt);
        e.rightAnkle.rotation.x = THREE.MathUtils.damp(e.rightAnkle.rotation.x, -(-swing + rK) * 0.8 + Math.max(0, -swing) * 0.25, 18, dt);
        const eb = 0.12 * Math.min(1, a) + run * 0.7 * Math.min(1, a);
        e.leftElbow.rotation.x = THREE.MathUtils.damp(e.leftElbow.rotation.x, -(eb + Math.max(0, Math.sin(ph - 0.35)) * a * (0.2 + run * 0.3)), 12, dt);
        if (!(e.kind === 'gang' || e.kind === 'police' || e.kind === 'suat') || e.behaviorState === 'peaceful') {
          e.rightElbow.rotation.x = THREE.MathUtils.damp(e.rightElbow.rotation.x, -(eb + Math.max(0, -Math.sin(ph - 0.35)) * a * (0.2 + run * 0.3)), 12, dt);
        }
        const idle = 1 - Math.min(1, nAmp * 2.5);
        const sway = Math.sin(elapsed * 1.3 + seed) * 0.03 * idle;
        e.leftArm.rotation.x = THREE.MathUtils.damp(e.leftArm.rotation.x, -aSwing + sway, 10, dt);
        e.rightArm.rotation.x = THREE.MathUtils.damp(e.rightArm.rotation.x, aSwing - sway, 10, dt);
        e.mesh.position.y += (0.5 + 0.5 * Math.cos(2 * ph)) * a * (run ? 0.04 : 0.024) + Math.sin(elapsed * 1.6 + seed) * 0.004 * idle;
        e.mesh.rotation.x = THREE.MathUtils.damp(e.mesh.rotation.x, -Math.min(0.12, a * 0.05 * (1 + run * 0.8)), 6, dt);
        e.headGroup.rotation.y = THREE.MathUtils.damp(e.headGroup.rotation.y, Math.sin(elapsed * 0.4 + seed * 3) * 0.12 * idle, 4, dt);
        // Articulaciones secundarias: columna, cuello, clavículas, muñecas, dedos y puntas de pie.
        if (e.spine && e.neck && e.leftShoulder && e.rightShoulder && e.leftWrist && e.rightWrist && e.leftFingers && e.rightFingers && e.leftToe && e.rightToe) {
          const armed = (e.kind === 'gang' || e.kind === 'police' || e.kind === 'suat') && e.behaviorState !== 'peaceful';
          const breath = Math.sin(elapsed * 1.5 + seed * 2) * 0.012;
          // La columna gira contra la cadera y se inclina al correr; la cadera contragira.
          const twist = -Math.sin(ph) * a * (0.09 + run * 0.07);
          e.spine.rotation.y = THREE.MathUtils.damp(e.spine.rotation.y, twist, 12, dt);
          e.spine.rotation.z = THREE.MathUtils.damp(e.spine.rotation.z, Math.sin(ph) * a * 0.03, 10, dt);
          e.spine.rotation.x = THREE.MathUtils.damp(e.spine.rotation.x, breath + run * a * 0.1 + (armed ? 0.05 : 0), 8, dt);
          e.leftLeg.rotation.y = THREE.MathUtils.damp(e.leftLeg.rotation.y, -twist * 0.7, 12, dt);
          e.rightLeg.rotation.y = THREE.MathUtils.damp(e.rightLeg.rotation.y, -twist * 0.7, 12, dt);
          // El cuello mantiene la mirada nivelada y sigue a la cabeza con retraso.
          e.neck.rotation.x = THREE.MathUtils.damp(e.neck.rotation.x, -e.spine.rotation.x * 0.7 + e.headGroup.rotation.x * 0.4, 9, dt);
          e.neck.rotation.y = THREE.MathUtils.damp(e.neck.rotation.y, -e.spine.rotation.y * 0.6 + e.headGroup.rotation.y * 0.4, 9, dt);
          // Clavículas: acompañan el vaivén del brazo, se encogen al huir o con las manos arriba.
          const raised = THREE.MathUtils.clamp(-(e.leftArm.rotation.x + e.rightArm.rotation.x) * 0.5 - 0.6, 0, 1);
          e.leftShoulder.rotation.y = THREE.MathUtils.damp(e.leftShoulder.rotation.y, -e.leftArm.rotation.x * 0.18, 12, dt);
          e.rightShoulder.rotation.y = THREE.MathUtils.damp(e.rightShoulder.rotation.y, e.rightArm.rotation.x * 0.18, 12, dt);
          e.leftShoulder.rotation.z = THREE.MathUtils.damp(e.leftShoulder.rotation.z, -0.03 - raised * 0.12 + breath, 8, dt);
          e.rightShoulder.rotation.z = THREE.MathUtils.damp(e.rightShoulder.rotation.z, 0.03 + raised * 0.12 - breath, 8, dt);
          // Muñecas con retardo y dedos semiflexionados; el brazo armado cierra la mano.
          e.leftWrist.rotation.x = THREE.MathUtils.damp(e.leftWrist.rotation.x, e.leftElbow.rotation.x * -0.35 + 0.1, 10, dt);
          e.rightWrist.rotation.x = THREE.MathUtils.damp(e.rightWrist.rotation.x, armed ? 0.0 : e.rightElbow.rotation.x * -0.35 + 0.1, 10, dt);
          const relaxed = -0.32 - Math.sin(elapsed * 0.9 + seed) * 0.04;
          e.leftFingers.rotation.x = THREE.MathUtils.damp(e.leftFingers.rotation.x, relaxed - a * 0.12, 10, dt);
          e.rightFingers.rotation.x = THREE.MathUtils.damp(e.rightFingers.rotation.x, armed ? -1.25 : relaxed - a * 0.12, 14, dt);
          // Despegue del pie: la punta se dobla cuando el talón se levanta.
          e.leftToe.rotation.x = THREE.MathUtils.damp(e.leftToe.rotation.x, -Math.max(0, -swing) * 1.1, 16, dt);
          e.rightToe.rotation.x = THREE.MathUtils.damp(e.rightToe.rotation.x, -Math.max(0, swing) * 1.1, 16, dt);
        }
      }

      if (e.post) {
        // Postura de atención: mira al cliente cercano; con arma apuntada o robo en curso levanta las manos.
        const robSpot = this.activeRobberySpot();
        const robberyNear = !!robSpot && Math.hypot(robSpot.x - e.x, robSpot.z - e.z) < 14;
        const handsUp = robberyNear || isAimedAt || e.behaviorState === 'fleeing';
        e.angle = dist < 9 || handsUp ? Math.atan2(dx, dz) : e.post.angle;
        e.mesh.rotation.y = e.angle;
        const bob = Math.sin(elapsed * 1.7 + e.expressionSeed);
        if (handsUp) {
          e.leftArm.rotation.x = THREE.MathUtils.damp(e.leftArm.rotation.x, -2.75, 9, dt);
          e.rightArm.rotation.x = THREE.MathUtils.damp(e.rightArm.rotation.x, -2.75, 9, dt);
          e.mouth.scale.y = 1.5;
          e.mesh.rotation.x = -0.08;
        } else {
          e.leftArm.rotation.x = THREE.MathUtils.damp(e.leftArm.rotation.x, -0.55 + bob * 0.08, 6, dt);
          e.rightArm.rotation.x = THREE.MathUtils.damp(e.rightArm.rotation.x, -0.75 + Math.sin(elapsed * 2.3 + e.expressionSeed) * 0.18, 6, dt);
        }
      }

      // Respuesta corporal activa inspirada en Euphoria: el torso absorbe el impacto,
      // los brazos se abren para recuperar equilibrio y la cabeza/piernas compensan.
      // Es una capa procedural ligera sobre la marcha existente, no un ragdoll completo.
      if (e.staggerTimer > 0) {
        // La reacción usa la misma ventana temporal del impacto del vehículo:
        // primero pierde el equilibrio, abre los brazos y después recupera la postura.
        const recover = THREE.MathUtils.clamp(e.staggerTimer / 0.95, 0, 1);
        const pulse = Math.sin((1 - recover) * Math.PI) * (0.55 + 0.45 * recover);
        const lateral = e.vx * Math.cos(e.angle) - e.vz * Math.sin(e.angle);
        const side = Math.sign(lateral || 1);
        e.mesh.rotation.x = THREE.MathUtils.damp(e.mesh.rotation.x, -0.34 * pulse, 11, dt);
        e.mesh.rotation.z = THREE.MathUtils.damp(e.mesh.rotation.z, -side * 0.3 * pulse, 10, dt);
        e.leftArm.rotation.z = THREE.MathUtils.damp(e.leftArm.rotation.z, 0.62 * pulse, 10, dt);
        e.rightArm.rotation.z = THREE.MathUtils.damp(e.rightArm.rotation.z, -0.62 * pulse, 10, dt);
        e.leftArm.rotation.x = THREE.MathUtils.damp(e.leftArm.rotation.x, -0.38 * pulse, 10, dt);
        e.rightArm.rotation.x = THREE.MathUtils.damp(e.rightArm.rotation.x, -0.38 * pulse, 10, dt);
        e.leftElbow.rotation.x = THREE.MathUtils.damp(e.leftElbow.rotation.x, -0.72 * pulse, 10, dt);
        e.rightElbow.rotation.x = THREE.MathUtils.damp(e.rightElbow.rotation.x, -0.72 * pulse, 10, dt);
        e.leftKnee.rotation.x = THREE.MathUtils.damp(e.leftKnee.rotation.x, 0.42 * pulse, 10, dt);
        e.rightKnee.rotation.x = THREE.MathUtils.damp(e.rightKnee.rotation.x, 0.42 * pulse, 10, dt);
        e.leftAnkle.rotation.x = THREE.MathUtils.damp(e.leftAnkle.rotation.x, -0.2 * pulse, 10, dt);
        e.rightAnkle.rotation.x = THREE.MathUtils.damp(e.rightAnkle.rotation.x, -0.2 * pulse, 10, dt);
        e.headGroup.rotation.z = THREE.MathUtils.damp(e.headGroup.rotation.z, side * 0.16 * pulse, 11, dt);
        if (e.spine) {
          e.spine.rotation.x = THREE.MathUtils.damp(e.spine.rotation.x, -0.24 * pulse, 10, dt);
          e.spine.rotation.z = THREE.MathUtils.damp(e.spine.rotation.z, -side * 0.22 * pulse, 10, dt);
        }
      }

      this.applyHitReaction(e, dt);
      this.updateBarks(e, dt, dist);

      if (e.hitFlash > 0) {
        e.hitFlash -= dt;
        e.mesh.position.y += Math.sin(elapsed * 60) * 0.04;
      }

    }
    this.resolveRoadkill();

    if (this.wanted >= 5 && this.helicopterGroup.visible) {
      const hDist = Math.hypot(this.helicopterGroup.position.x - this.px, this.helicopterGroup.position.z - this.pz);
      if (hDist < 42 && this.hasLineOfSight(this.helicopterGroup.position.x, this.helicopterGroup.position.z, this.px, this.pz)) {
        anyPoliceLoS = true;
      }
    }

    // Una patrulla pegada a ti cuenta como contacto aunque haya una esquina de por medio.
    if (this.wanted > 0 && this.vehicles.some((v) => v.type === 'police' && v.isPoliceChaser && !v.isDestroyed && Math.hypot(v.x - this.px, v.z - this.pz) < 55)) anyPoliceLoS = true;
    this.hasPoliceLoS = anyPoliceLoS;
    if (this.wanted > 0) {
      if (!anyPoliceLoS) {
        this.wantedCooldown += dt / 30;
        if (this.wantedCooldown >= 1) {
          this.wanted = 0;
          this.wantedCooldown = 0;
          this.clearPolicePursuit();
          this.showBanner('Perdiste la línea de visión policial', 2.6);
        }
      } else {
        this.wantedCooldown = Math.max(0, this.wantedCooldown - dt * 0.3);
      }
    }
  }

  private fireEnemyProjectile(e: EnemyEntity) {
    const dx = this.px - e.x;
    const dy = this.py + (this.inCover ? 0.92 : 1.32) - (e.y + 1.36);
    const dz = this.pz - e.z;
    const len = Math.hypot(dx, dy, dz) || 1;
    const spd = 95;

    const mesh = new THREE.Mesh(
      this.bulletGeo,
      new THREE.MeshBasicMaterial({ color: 0xff3b30 })
    );
    mesh.position.set(e.x, e.y + 1.36, e.z);
    this.scene.add(mesh);

    this.projectiles.push({
      mesh,
      x: e.x,
      y: e.y + 1.36,
      z: e.z,
      vx: (dx / len) * spd + (Math.random() - 0.5) * 6,
      vy: (dy / len) * spd,
      vz: (dz / len) * spd + (Math.random() - 0.5) * 6,
      damage: e.kind === 'suat' ? 12 : 7,
      fromPlayer: false,
      isRocket: false,
      explosiveRadius: 0,
      life: 1.4,
    });
  }

  private updateHelicopter(dt: number, elapsed: number) {
    if (this.wanted >= 5) {
      this.helicopterGroup.visible = true;
      const orbitX = this.px + Math.cos(elapsed * 0.55) * 32;
      const orbitZ = this.pz + Math.sin(elapsed * 0.55) * 32;
      this.helicopterGroup.position.x = THREE.MathUtils.damp(this.helicopterGroup.position.x, orbitX, 2.5, dt);
      this.helicopterGroup.position.z = THREE.MathUtils.damp(this.helicopterGroup.position.z, orbitZ, 2.5, dt);
      this.helicopterGroup.position.y = this.py + 58;
      this.helicopterGroup.lookAt(this.px, this.py, this.pz);
      this.helicopterRotor.rotation.y += dt * 30;
      this.helicopterRotorCross.rotation.y += dt * 30;
      this.helicopterTailRotor.rotation.z += dt * 42;
      const navPulse = 0.35 + Math.abs(Math.sin(elapsed * 5.5)) * 0.65;
      this.helicopterNavLights.forEach((light) => ((light.material as THREE.MeshBasicMaterial).opacity = navPulse));
      this.helicopterSpot.rotation.y = Math.sin(elapsed * 0.42) * 0.22;
    } else {
      this.helicopterGroup.visible = false;
    }
  }

  private buildProjectileBuildingIndex() {
    const cellSize = 32;
    for (let index = 0; index < LIMA_BUILDINGS.length; index++) {
      const building = LIMA_BUILDINGS[index];
      const minX = Math.floor((building.x - building.w / 2) / cellSize);
      const maxX = Math.floor((building.x + building.w / 2) / cellSize);
      const minZ = Math.floor((building.z - building.d / 2) / cellSize);
      const maxZ = Math.floor((building.z + building.d / 2) / cellSize);
      for (let x = minX; x <= maxX; x++) {
        for (let z = minZ; z <= maxZ; z++) {
          const key = `${x},${z}`;
          const bucket = this.buildingCollisionGrid.get(key);
          if (bucket) bucket.push(index);
          else this.buildingCollisionGrid.set(key, [index]);
        }
      }
    }
    for (let index = 0; index < this.world.props.length; index++) {
      const prop = this.world.props[index];
      // Margen adicional para vehículos: permite consultar solo la celda ocupada.
      const radius = Math.max(0.5, prop.radius ?? 1) + 8;
      const minX = Math.floor((prop.x - radius) / cellSize);
      const maxX = Math.floor((prop.x + radius) / cellSize);
      const minZ = Math.floor((prop.z - radius) / cellSize);
      const maxZ = Math.floor((prop.z + radius) / cellSize);
      for (let x = minX; x <= maxX; x++) {
        for (let z = minZ; z <= maxZ; z++) {
          const key = `${x},${z}`;
          const bucket = this.propCollisionGrid.get(key);
          if (bucket) bucket.push(index);
          else this.propCollisionGrid.set(key, [index]);
        }
      }
    }
  }

  private updateProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (p.isThrowable) {
        p.vy -= 32 * dt;
        p.fuseTimer = (p.fuseTimer ?? 1.4) - dt;
      }

      if (p.isRocket && Math.random() < 0.85) {
        this.spawnParticles(p.x, p.y, p.z, 0x94a3b8, 1);
      } else if (p.isThrowable && Math.random() < 0.45) {
        this.spawnParticles(p.x, p.y, p.z, 0xf97316, 1);
      }

      // Avance en tramos cortos para que una bala rápida no atraviese el blanco
      let hit = false;
      const steps = Math.max(1, Math.ceil((Math.hypot(p.vx, p.vy, p.vz) * dt) / 0.4));
      const stepDt = dt / steps;
      for (let step = 0; step < steps && !hit && p.life > 0; step++) {
      p.x += p.vx * stepDt;
      p.y += p.vy * stepDt;
      p.z += p.vz * stepDt;
      p.life -= stepDt;
      const floorY = groundHeightAt(p.x, p.z);
      if (p.y <= floorY) {
        if (p.isThrowable) {
          p.y = floorY + 0.25;
          p.vy = Math.abs(p.vy) * 0.42;
          p.vx *= 0.65;
          p.vz *= 0.65;
        } else {
          hit = true;
        }
      }

      // Building & interior wall hit
      if (!hit) {
        const buildingCell = this.buildingCollisionGrid.get(`${Math.floor(p.x / 32)},${Math.floor(p.z / 32)}`) ?? [];
        for (const buildingIndex of buildingCell) {
          const b = LIMA_BUILDINGS[buildingIndex];
          const baseY = b.baseY ?? 0;
          if (
            p.y >= baseY &&
            p.y <= baseY + b.h &&
            Math.abs(p.x - b.x) < b.w / 2 &&
            Math.abs(p.z - b.z) < b.d / 2
          ) {
            hit = true;
            break;
          }
        }
      }
      if (!hit) {
        for (const iw of INTERIOR_WALLS) {
          if (
            p.y >= iw.y &&
            p.y <= iw.y + iw.h &&
            Math.abs(p.x - iw.x) < iw.w / 2 &&
            Math.abs(p.z - iw.z) < iw.d / 2
          ) {
            hit = true;
            break;
          }
        }
      }
      if (!hit) {
        for (const wc of WORLD_COLLIDERS) {
          if (
            p.y >= wc.y &&
            p.y <= wc.y + wc.h &&
            Math.abs(p.x - wc.x) < wc.w / 2 &&
            Math.abs(p.z - wc.z) < wc.d / 2
          ) {
            hit = true;
            break;
          }
        }
      }

      if (!hit && p.fromPlayer) {
        for (let ei = this.enemies.length - 1; ei >= 0; ei--) {
          const e = this.enemies[ei];
          if (Math.hypot(p.x - e.x, p.z - e.z) < 0.65 && p.y >= e.y && p.y <= e.y + 1.85) {
            hit = true;
            if (!p.isRocket && !p.isThrowable) {
              const isHeadshot = p.y >= e.y + 1.42;
              const finalDmg = isHeadshot ? Math.round(p.damage * 1.8) : p.damage;
              this.lastHitXZ = { x: p.x, z: p.z };
              this.damageEnemy(ei, finalDmg, p.vx * 0.04, p.vz * 0.04, isHeadshot, p.y - e.y);
            }
            break;
          }
        }
        if (!hit && !p.isThrowable) {
          for (const v of this.vehicles) {
            if (v === this.activeVehicle || v.isDestroyed) continue;
            if (Math.hypot(p.x - v.x, p.z - v.z) < v.halfWidth + 0.6 && p.y <= v.y + 2.2) {
              hit = true;
              if (!p.isRocket) this.damageVehicle(v, p.damage, p.x, p.z);
              break;
            }
          }
        }
        if (!hit && !p.isThrowable) {
          const nearbyProps = this.propCollisionGrid.get(`${Math.floor(p.x / 32)},${Math.floor(p.z / 32)}`) ?? [];
          for (const propIndex of nearbyProps) {
            const prop = this.world.props[propIndex];
            if (prop.hp <= 0) continue;
            if (Math.hypot(p.x - prop.x, p.z - prop.z) < prop.radius + 0.45 && p.y <= prop.y + 1.2) {
              hit = true;
              if (!p.isRocket) this.damageProp(prop, p.damage);
              break;
            }
          }
        }
      } else if (!hit && !p.fromPlayer) {
        if (Math.hypot(p.x - this.px, p.z - this.pz) < (this.activeVehicle ? 1.75 : 0.65)) {
          hit = true;
          if (this.activeVehicle) {
            this.damageVehicle(this.activeVehicle, p.damage * 0.7);
          } else {
            this.damagePlayer(p.damage);
          }
        }
      }

      }
      p.mesh.position.set(p.x, p.y, p.z);

      const fuseExpired = p.isThrowable && (p.fuseTimer ?? 0) <= 0;
      if (hit || fuseExpired || p.life <= 0) {
        if ((hit && p.isRocket) || p.isThrowable) {
          this.triggerExplosion(p.x, p.y, p.z, p.explosiveRadius, p.damage);
        } else if (hit) {
          this.spawnParticles(p.x, p.y, p.z, 0xfef08a, 4);
          this.spawnParticles(p.x, p.y, p.z, 0xb9b3a6, 3);
          if (this.impactSoundCd <= 0) {
            this.impactSoundCd = 0.06;
            const d = Math.hypot(p.x - this.px, p.z - this.pz);
            const pan = d > 0.5 ? THREE.MathUtils.clamp(((p.x - this.px) * this.listenerRight.x + (p.z - this.pz) * this.listenerRight.z) / d, -1, 1) * 0.8 : 0;
            this.soundscape.bulletImpact(soundEngine.getBus(), d, pan);
          }
        }
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.vy -= 22 * dt;
      p.life -= dt;
      const ratio = Math.max(0.01, p.life / p.maxLife);
      p.mesh.scale.setScalar(ratio * 1.1);
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      }
    }
  }

  private checkPickupsAndMissions() {
    for (const p of this.world.pickups) {
      if (!p.active) continue;
      if (Math.hypot(this.px - p.x, this.pz - p.z) < 2.2) {
        p.active = false;
        p.mesh.visible = false;
        p.respawnTimer = 28;
        soundEngine.playPickup();

        if (p.kind === 'health') {
          this.health = Math.min(this.maxHealth, this.health + 50);
        } else if (p.kind === 'armor') {
          this.armor = Math.min(this.maxArmor, this.armor + 50);
        } else if (p.kind === 'cash') {
          this.money += 500;
        } else if (p.kind === 'ammo') {
          this.weapons.forEach((ws) => {
            const sp = WEAPONS_BY_ID[ws.id];
            if (sp.magSize > 0) ws.reserveAmmo = Math.min(sp.maxReserve, ws.reserveAmmo + sp.magSize * 2);
          });
        } else if (p.kind === 'weapon_shotgun') {
          const ws = this.weapons.find((w) => w.id === 'shotgun');
          if (ws) ws.reserveAmmo = Math.min(48, ws.reserveAmmo + 16);
          this.selectWeapon('shotgun');
        } else if (p.kind === 'weapon_rpg') {
          const ws = this.weapons.find((w) => w.id === 'rpg');
          if (ws) ws.reserveAmmo = Math.min(8, ws.reserveAmmo + 3);
          this.selectWeapon('rpg');
        }
        this.showBanner(`Recogido: ${p.label}`, 2.0);
      }
    }

    if (this.mission && this.mission.type !== 'eliminate') {
      const dist = Math.hypot(this.px - this.mission.targetX, this.pz - this.mission.targetZ);
      const deliveryReady = this.mission.type !== 'courier' || this.activeVehicle !== null;
      if (dist < 4.8 && deliveryReady) {
        this.advanceMissionStage();
      }
    }
  }

  private updateFreeCamera(dt: number) {
    this.currentFov = THREE.MathUtils.damp(this.currentFov, this.freeCamFov, 10, dt);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    if (this.edgeTurnDir !== 0 && document.pointerLockElement !== this.renderer.domElement) {
      this.camYaw += this.edgeTurnDir * dt * 2.1;
    }

    const fwd = (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0) - (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0);
    const right = (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0) - (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0);
    const up = (this.keys['Space'] || this.keys['KeyE'] ? 1 : 0) - (this.keys['KeyC'] || this.keys['ControlLeft'] ? 1 : 0);
    const flySpeed = this.keys['ShiftLeft'] || this.keys['ShiftRight'] ? 92 : 36;

    const lookX = -Math.sin(this.camYaw) * Math.cos(this.camPitch);
    const lookY = -Math.sin(this.camPitch);
    const lookZ = -Math.cos(this.camYaw) * Math.cos(this.camPitch);
    const rightX = Math.cos(this.camYaw);
    const rightZ = -Math.sin(this.camYaw);

    this.freeCamX = THREE.MathUtils.clamp(this.freeCamX + (lookX * fwd + rightX * right) * flySpeed * dt, -760, 560);
    this.freeCamZ = THREE.MathUtils.clamp(this.freeCamZ + (lookZ * fwd + rightZ * right) * flySpeed * dt, -980, 500);
    // La cámara libre debe poder atravesar la cota del terreno para inspeccionar
    // túneles, andenes y recintos subterráneos; solo conserva un límite inferior global.
    this.freeCamY = THREE.MathUtils.clamp(
      this.freeCamY + (lookY * fwd + up) * flySpeed * dt,
      -32,
      260
    );

    this.camera.position.set(this.freeCamX, this.freeCamY, this.freeCamZ);
    _camTarget.set(this.freeCamX + lookX * 20, this.freeCamY + lookY * 20, this.freeCamZ + lookZ * 20);
    this.camera.lookAt(_camTarget);
  }

  // Cámara de persecución: se retrasa al acelerar (resorte), se abre hacia el costado en derrapes
  // y se recentra sola tras 1.5 s sin mover el mouse.
  private updateChaseCamera(dt: number) {
    const v = this.activeVehicle;
    if (!v || this.freeCamera || this.cinematicActive) return;
    const T = VEHICLE_TUNING;
    const idle = (performance.now() - this.lastCamInput) / 1000;
    const fwdX = Math.sin(v.angle), fwdZ = Math.cos(v.angle);
    const lateral = v.vx * Math.cos(v.angle) - v.vz * Math.sin(v.angle);
    const slide = THREE.MathUtils.clamp(lateral / 14, -1, 1);
    this.camDrift = THREE.MathUtils.damp(this.camDrift, slide * T.chaseCamDriftOpen, 4, dt);
    if (idle < T.chaseCamRecenterDelay) return;
    const speedAbs = Math.abs(v.speed);
    // mezcla morro y trayectoria real: en derrape la cámara mira más hacia donde va el coche
    const travel = speedAbs > 4 ? Math.atan2(v.vx, v.vz) : v.angle;
    let blend = Math.atan2(Math.sin(travel - v.angle), Math.cos(travel - v.angle)) * 0.4;
    const reverse = v.speed < -2 ? Math.PI : 0;
    const target = v.angle + reverse + blend + Math.PI - this.camDrift * (this.activeVehicle ? 1 : 0);
    let diff = target - this.camYaw;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    const ease = Math.min(1, (idle - T.chaseCamRecenterDelay) * 1.5);
    this.camYaw += diff * Math.min(1, T.chaseCamRecenterRate * ease * dt);
    const pitchTarget = 0.2;
    this.camPitch += (pitchTarget - this.camPitch) * Math.min(1, 1.2 * ease * dt);
    void fwdX; void fwdZ;
  }

  private updateMetroCameraVisibility() {
    const activeTrain = this.metroRideLine === 'sierra' ? this.world.sierraMetroTrain : this.metroRideLine === 'elevated' ? this.world.metroTrain : this.world.metroUndergroundTrain;
    const trains = [this.world.metroTrain,this.world.metroUndergroundTrain,this.world.sierraMetroTrain].filter(Boolean) as THREE.Group[];
    for (const train of trains) {
      const isActive = train === activeTrain;
      const body=train.getObjectByName('metro-exterior-body');
      const stripe=train.getObjectByName('metro-exterior-stripe');
      const interior=train.getObjectByName('metro-interior-fittings');
      if (body) body.visible = !isActive || this.metroCameraMode === 'outside';
      if (stripe) stripe.visible = !isActive || this.metroCameraMode === 'outside';
      if (interior) interior.visible = isActive && this.metroCameraMode === 'inside';
    }
  }

  private updateCamera(dt: number) {
    this.scene.getObjectByName('sky')?.position.set(this.camera.position.x, 0, this.camera.position.z);
    const activeSpec = WEAPONS_BY_ID[this.currentWeaponId];
    let targetFov = 68;
    if (this.activeVehicle) {
      const vt = VEHICLE_TUNING;
      const sr = Math.min(1.3, Math.abs(this.activeVehicle.speed) / Math.max(1, this.activeVehicle.maxSpeed));
      targetFov = vt.fovBase + sr * sr * vt.fovSpeedGain + (this.launchTimer > 0 ? 4 : 0);
      this.updateChaseCamera(dt);
    } else if (this.swing) {
      // Planos más abiertos al ganar velocidad en el columpio.
      targetFov = 68 + Math.min(1, Math.hypot(this.pvx, this.pvy, this.pvz) / 30) * 10;
    } else if (this.isAiming) {
      targetFov = activeSpec.aimFov ?? 48;
    } else if ((this.keys['ShiftLeft'] || this.keys['ShiftRight']) && Math.hypot(this.pvx, this.pvz) > 7.5) {
      targetFov = 74;
    }

    this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov + this.fovPunch, 9, dt);

    if (this.metroRide) {
      const train = this.metroRideLine === 'sierra' ? this.world.sierraMetroTrain! : this.metroRideLine === 'elevated' ? this.world.metroTrain : this.world.metroUndergroundTrain;
      if (this.metroCameraMode === 'inside') {
        _vec3A.set(0,2.08,0);
        train.localToWorld(_vec3A);
        this.camera.position.lerp(_vec3A,1-Math.exp(-8*dt));
        this.metroCameraLookAt.set(8,1.72,0);
        train.localToWorld(this.metroCameraLookAt);
        this.camera.lookAt(this.metroCameraLookAt);
      } else {
        _vec3A.set(0,5.4,14.5);
        train.localToWorld(_vec3A);
        this.camera.position.lerp(_vec3A,1-Math.exp(-4.5*dt));
        this.metroCameraLookAt.set(0,1.8,0);
        train.localToWorld(this.metroCameraLookAt);
        this.camera.lookAt(this.metroCameraLookAt);
      }
      return;
    }

    // Travesía en ferry: cámara cinematográfica que rodea el barco
    if (this.ferry.passenger && this.world.ferryBoat) {
      const boat = this.world.ferryBoat.position;
      const a = this.timer.getElapsed() * 0.22;
      _vec3A.set(boat.x + Math.cos(a) * 30, boat.y + 7 + Math.sin(a * 1.7) * 3, boat.z + Math.sin(a) * 30);
      this.camera.position.lerp(_vec3A, 1 - Math.exp(-3 * dt));
      this.camera.lookAt(boat.x, boat.y + 3, boat.z);
      return;
    }
    if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    // Metric focus height: 1.48m standing eye/shoulder, 0.96m crouch cover, 1.15m driving, 1.02m swimming
    const tall = this.activeVehicle?.type === 'metropolitano' || this.activeVehicle?.type === 'combi' || this.activeVehicle?.type === 'ambulance';
    // La mira debe pasar por encima del propio vehículo
    const driveFocus = tall ? 4.2 : 2.5;
    const focusY = this.py + (this.activeVehicle ? driveFocus : this.isSwimming ? 1.02 : this.inCover ? 0.96 : 1.48);
    const insideFactor = this.insideInteriorId ? 0.65 : 1.0;
    const speedPull = this.activeVehicle ? Math.min(1.3, Math.abs(this.activeVehicle.speed) / Math.max(1, this.activeVehicle.maxSpeed)) * 1.4 : 0;
    const dist = this.isAiming && !this.activeVehicle ? 2.35 : this.camDist * insideFactor + speedPull;

    const shoulderSign = this.shoulderSide === 'right' ? 1 : -1;
    const targetShoulder = this.activeVehicle ? 0 : (this.isAiming ? 0.78 : 0.54) * shoulderSign;
    this.currentShoulderX = THREE.MathUtils.damp(this.currentShoulderX, targetShoulder, 12, dt);

    const rightX = Math.cos(this.camYaw);
    const rightZ = -Math.sin(this.camYaw);
    const targetX = this.px + rightX * this.currentShoulderX;
    const targetZ = this.pz + rightZ * this.currentShoulderX;

    _vec3A.set(
      targetX + Math.sin(this.camYaw) * Math.cos(this.camPitch) * dist,
      focusY + Math.sin(this.camPitch) * dist,
      targetZ + Math.cos(this.camYaw) * Math.cos(this.camPitch) * dist
    );

    let lookLift = 0;
    // La cámara debe poder bajar al túnel; el clamp del terreno solo aplica en superficie.
    if (!(this.metroRide && this.metroRideLine !== 'elevated') && this.py > groundHeightAt(this.px, this.pz) - 0.8) {
      const terrainUnderCam = groundHeightAt(_vec3A.x, _vec3A.z);
      const waterUnderCam = waterSurfaceAt(_vec3A.x, _vec3A.z);
      // En tierra, la cámara permanece sobre el agua; nadando puede sumergirse
      // junto al jugador para que la acción de bucear también sea visible.
      const waterCameraFloor = !this.isSwimming && waterUnderCam !== null
        ? waterUnderCam + 0.45
        : -999;
      const minCamY = Math.max(terrainUnderCam + 0.55, waterCameraFloor);
      if (_vec3A.y < minCamY) {
        if (this.camPitch < 0) lookLift = minCamY - _vec3A.y;
        _vec3A.y = minCamY;
      }
    }

    if (this.insideInteriorId) {
      const zone = this.world.interiorZones.find((z) => z.id === this.insideInteriorId);
      if (zone) {
        _vec3A.y = Math.min(_vec3A.y, zone.roofY - 0.35);
      }
    }

    if (this.camShake > 0) {
      _vec3A.x += (Math.random() - 0.5) * this.camShake * 0.6;
      _vec3A.y += (Math.random() - 0.5) * this.camShake * 0.6;
    }

    const camLerpRate = this.cinematicBlend > 0.01 ? 6 : 20;
    this.camera.position.lerp(_vec3A, 1 - Math.exp(-camLerpRate * dt));
    _camTarget.set(targetX, focusY + lookLift, targetZ);
    this.camera.lookAt(_camTarget);
  }

  private computeInteractionPrompt(): string | null {
    if (this.freeCamera || this.cinematicActive) return null;
    if (this.flyingAircraft) return 'Avión en vuelo · W/S acelerar/frenar · A/D girar · Espacio/Ctrl altura · F aterrizar y bajar';
    if (this.towTargetId !== null) return 'Grúa en camino al deshuesadero...';
    if (this.marketMenuOpen) return null;
    if (this.activeRobbery) return '¡ROBO EN CURSO! · Mantente junto a la caja y dentro del local';
    if (!this.activeVehicle && this.isAiming === false) {
      const robberySpot = this.world.interiorLootSpots.find((spot) =>
        (spot.kind === 'register' || spot.kind === 'vault') &&
        spot.cooldown <= 0 && this.insideInteriorId === spot.interiorId &&
        Math.hypot(spot.x - this.px, spot.z - this.pz) < 12
      );
      if (robberySpot) return 'Apunta con un arma al empleado o a la ' + (robberySpot.kind === 'vault' ? 'bóveda' : 'caja registradora') + ' para iniciar el robo';
    }
    if (this.metroRide && this.metroRideLine === 'sierra') {
      const st = sierraMetroState(this.timer.getElapsed() - this.sierraPhase);
      return st.station >= 0
        ? '[E] Bajar aquí · ' + SIERRA_METRO_STATIONS[st.station].name + ' (o espera para seguir a ' + SIERRA_METRO_STATIONS[st.next].name + ')'
        : 'Metro L3 · en marcha → ' + SIERRA_METRO_STATIONS[st.next].name + ' (sigue a bordo para ir a la Sierra)';
    }
    const mallShop = this.mallShopNear();
    if (mallShop) return '[E] Entrar · ' + mallShop.name;
    const entrancePrompt = this.metroEntranceAt();
    if (entrancePrompt) {
      return entrancePrompt.lift
        ? (entrancePrompt.kind === 'down' ? '[E] Bajar en ascensor · ' + entrancePrompt.label : '[E] Subir en ascensor a superficie')
        : 'Escaleras · Camina para subir o bajar · ' + entrancePrompt.label;
    }
    if (!this.activeVehicle && !this.metroRide && this.py < -9 && this.px >= 138.5 && this.px < 200 && this.pz > -340 && this.pz < -296 && !(this.px > 180 && this.pz > -300)) {
      return 'Estación Central · Combinación Línea 2 ↔ Línea 3';
    }
    if (!this.activeVehicle && !this.metroRide) {
      const platformIndex = SIERRA_METRO_STATIONS.findIndex((st, i) =>
        this.py < -9 &&
        Math.abs(this.px - (st.x + 6.2)) < 7 &&
        Math.abs(this.pz - (st.z + 12)) < 8
      );
      if (platformIndex >= 0) {
        const state = sierraMetroState(this.timer.getElapsed() - this.sierraPhase);
        if (state.station === platformIndex) return '[E] Subir al tren · Metro L3 → ' + SIERRA_METRO_STATIONS[state.next].name;
        const eta = Math.ceil(sierraSecondsUntilDock(this.timer.getElapsed() - this.sierraPhase, platformIndex));
        return 'Metro L3 · ' + SIERRA_METRO_STATIONS[platformIndex].name + ' · el tren llega en ' + eta + ' s';
      }
      const l3SurfaceEntrance = SIERRA_METRO_STATIONS.findIndex((st, i) => i > 0 && Math.hypot(this.px - sierraEntrance(i).x, this.pz - sierraEntrance(i).z) < 9 && this.py > -3);
      if (l3SurfaceEntrance >= 0) return '[E] Entrar al Metro L3 · ' + SIERRA_METRO_STATIONS[l3SurfaceEntrance].name;
      const l3PlatformExit = SIERRA_METRO_STATIONS.findIndex((st, i) => i > 0 && this.py < -9 && Math.abs(this.px - (st.x + 6.2)) < 7 && Math.abs(this.pz - (st.z + 12)) < 8);
      if (l3PlatformExit >= 0) return '[E] Subir a la superficie · Metro L3 ' + SIERRA_METRO_STATIONS[l3PlatformExit].name;
    }
    if (this.metroRide) return '[V] Cambiar vista (' + (this.metroCameraMode === 'outside' ? 'exterior' : 'interior') + ') · [E] Bajar en la próxima estación · Metro ' + (this.metroRideLine === 'elevated' ? 'elevado' : 'subterráneo');
    const ferryPrompt = this.activeVehicle ? null : this.ferry.prompt(this.px, this.pz);
    if (ferryPrompt) return ferryPrompt;
    if (this.metroBoardingTimer > 0) return 'Embarcando al tren...';
    const stationZs = [-430, -320, 230];
    const elevatedEntranceZ = stationZs.find((z) => Math.hypot(this.px - 302, this.pz - (z === -320 ? -337 : z)) < 8);
    if (!this.activeVehicle && elevatedEntranceZ !== undefined && this.py > -3) return '[E] Subir al andén · Metro elevado Línea 1';
    if (!this.activeVehicle && this.py > 13.5 && stationZs.some((z) => this.px >= 276 && this.px <= 301 && Math.abs(this.pz - (z === -320 ? -337 : z)) < 4)) return '[E] Bajar a la calle · Metro elevado Línea 1';
    if (!this.activeVehicle && stationZs.some((z) => Math.hypot(this.px - 260, this.pz - z) < 25 && this.py > 13.5)) return '[E] Subir al tren · Metro elevado Línea 1';
    if (!this.activeVehicle && this.py < -9 && stationZs.some((z) => Math.abs(this.pz - z) < 20 && this.px >= 100 && this.px <= 150 && !(z === -320 && this.px >= 138.5 && this.pz > -309 && this.pz < -301) && this.l2TrainDocked(z))) return '[E] Subir al Metro subterráneo · Línea 2';
    if(this.seatedAt) return '[E] Levantarte';
    if(this.insideInteriorId==='cevicheria_muelle') {
      const counterX=-760+26*0.22, counterZ=-220-20*0.22;
      if(Math.hypot(this.px-counterX,this.pz-counterZ)<3.6) return '[E] Ver carta · Cevichería El Muelle';
      const seats=(this.scene.userData.sittableSeats ?? []) as Array<{x:number;y:number;z:number;venueId:string}>;
      const seat=seats.filter(s=>s.venueId==='cevicheria_muelle').sort((a,b)=>Math.hypot(a.x-this.px,a.z-this.pz)-Math.hypot(b.x-this.px,b.z-this.pz))[0];
      if(seat && Math.hypot(seat.x-this.px,seat.z-this.pz)<2.5) return '[E] Sentarse · Cevichería El Muelle';
    }
    if (this.activeVehicle && Math.hypot(this.activeVehicle.x - 130, this.activeVehicle.z + 300) <= 24) {
      return '[E] Reparar vehículo en Taller Lima';
    }
    if (this.activeVehicle) return null;
    if (this.controllableAircraft && Math.hypot(this.px - this.controllableAircraft.x, this.pz - this.controllableAircraft.z) < 13) return '[E] Subir al avión · Aeropuerto Jorge Chávez';
    const wreck = this.vehicles.find((v) => v.isDestroyed && Math.hypot(v.x - this.px, v.z - this.pz) < 5.5);
    if (wreck) return '[E] Solicitar grúa · Llevar al deshuesadero';
    if (Math.hypot(this.px - 130, this.pz + 300) < 10) return '[E] Taller Lima · Acércate con un vehículo';

    for (const spot of this.world.interiorLootSpots) {
      if (spot.cooldown <= 0 && Math.hypot(spot.x - this.px, spot.z - this.pz) < 2.6) {
        return spot.label;
      }
    }

    for (const door of this.world.interiorDoors) {
      const doorCenterX = door.hingeX + Math.cos(door.baseAngle) * (door.width * 0.5);
      const doorCenterZ = door.hingeZ - Math.sin(door.baseAngle) * (door.width * 0.5);
      if (Math.hypot(doorCenterX - this.px, doorCenterZ - this.pz) < 3.4) {
        return door.isOpen ? '[E] Cerrar puerta' : '[E] Abrir puerta';
      }
    }

    for (const v of this.vehicles) {
      if (v.isDestroyed) continue;
      if (Math.hypot(v.x - this.px, v.z - this.pz) < 5.2) {
        return `[F] Subir a ${v.name}`;
      }
    }
    const bench = this.nearestSeat();
    if (bench) return '[E] Sentarte · ' + bench.label;
    return null;
  }

  private pushHUD(force: boolean) {
    const now = performance.now();
    if (!force && now - this.lastHudPush < 50) return;
    this.lastHudPush = now;

    const spec = WEAPONS_BY_ID[this.currentWeaponId];
    const reloadProgress =
      this.isReloading && spec.reloadTime > 0
        ? 1 - Math.max(0, this.reloadTimer) / spec.reloadTime
        : 0;

    const blips: MinimapBlip[] = [];
    if (this.mission) {
      blips.push({ x: this.mission.targetX, z: this.mission.targetZ, kind: 'mission' });
    }
    if (this.waypoint) {
      blips.push({ x: this.waypoint.x, z: this.waypoint.z, kind: 'waypoint' });
    }
    for (const loc of INTERIOR_MARKER_LOCATIONS) {
      blips.push({ x: loc.x, z: loc.z, kind: 'interior' });
    }
    for (const e of this.enemies) {
      const blipKind: MinimapBlip['kind'] =
        e.kind === 'police' || e.kind === 'suat'
          ? 'police'
          : e.behaviorState === 'hostile' || e.behaviorState === 'defensive'
          ? 'enemy'
          : 'citizen';
      blips.push({ x: e.x, z: e.z, yaw: e.angle, kind: blipKind });
    }
    for (const v of this.vehicles) {
      if (v !== this.activeVehicle && !v.isDestroyed) {
        blips.push({
          x: v.x,
          z: v.z,
          yaw: v.angle,
          kind: v.isPoliceChaser ? 'police' : 'vehicle',
        });
      }
    }
    for (const p of this.world.pickups) {
      if (p.active) blips.push({ x: p.x, z: p.z, kind: 'pickup' });
    }

    this.onHUDUpdate({
      playerCharacter: this.playerCharacter,
      heroSuit: this.heroSuitIndex,
      started: this.started,
      gameOver: this.gameOver,
      weather: this.weather,
      health: Math.round(this.health),
      maxHealth: this.maxHealth,
      armor: Math.round(this.armor),
      maxArmor: this.maxArmor,
      stamina: Math.round(this.stamina),
      hunger: Math.round(this.hunger),
      nitro: Math.round(this.nitro),
      money: this.money,
      bankMoney: this.bankMoney,
      wanted: this.wanted,
      wantedTierLabel: getWantedTierLabel(this.wanted),
      wantedCooldownProgress: this.wantedCooldown,
      hasPoliceLineOfSight: this.hasPoliceLoS,
      inCover: this.inCover,
      isSwimming: this.isSwimming,
      freeCamera: this.freeCamera,
      score: this.score,
      kills: this.kills,
      missionsCompleted: this.missionsCompleted,
      inVehicle: !!this.activeVehicle || this.flyingAircraft,
      vehicleName: this.flyingAircraft ? 'Avión comercial' : this.activeVehicle?.name ?? '',
      vehicleSpeedKmh: this.flyingAircraft && this.controllableAircraft ? Math.round(this.controllableAircraft.speed * 3.6) : this.activeVehicle ? Math.round(Math.abs(this.activeVehicle.speed) * 3.6) : 0,
      vehicleHp: this.activeVehicle ? Math.max(0, Math.round((this.activeVehicle.hp / this.activeVehicle.maxHp) * 100)) : 100,
      isDrifting: this.isDrifting,
      currentWeaponId: this.currentWeaponId,
      weapons: this.weapons.map((w) => ({ ...w })),
      isReloading: this.isReloading,
      reloadProgress,
      isAiming: this.isAiming,
      aimTargetEnemy: this.aimTargetEnemy,
      aimTargetLabel: this.aimTargetLabel,
      shoulderSide: this.shoulderSide,
      softLockEnabled: this.softLockEnabled,
      weaponHudVisible: this.weaponHudTimer > 0 || this.isAiming || this.isReloading || this.weaponWheelOpen,
      weaponWheelOpen: this.weaponWheelOpen,
      supplyMenuOpen: this.supplyMenuOpen,
      marketMenuOpen: this.marketMenuOpen,
      marketMenuRestaurant: this.marketMenuRestaurant,
      wardrobeOpen: this.wardrobeOpen,
      character: this.buildCharacterHUD(),
      robbery: this.activeRobbery ? {
        label: this.activeRobbery.spotId === 'loot_banco_vault' ? 'Evento de bóveda' : 'Evento de caja registradora',
        progress: this.activeRobbery.elapsed / this.activeRobbery.duration,
        secondsLeft: Math.max(0, this.activeRobbery.duration - this.activeRobbery.elapsed),
      } : null,
      pauseMenuOpen: this.pauseMenuOpen,
      cinematicActive: this.cinematicActive,
      cinematicCaption: this.cinematicCaption,
      cinematicSubtitle: this.cinematicSubtitle,
      cinematicFade: this.cinematicFade,
      timeOfDayHours: this.timeOfDayHours,
      autoTimeCycle: this.autoTimeCycle,
      radioStation: this.radioStation,
      surfaceLabel: this.surfaceLabel,
      waypoint: this.waypoint ? { ...this.waypoint } : null,
      timeDilation: this.timeDilation,
      insideInteriorName: this.insideInteriorName,
      crosshairSpread: this.crosshairSpread,
      hitMarkerAlpha: this.hitMarkerAlpha,
      interactionPrompt: this.computeInteractionPrompt(),
      bannerMessage: this.bannerMessage,
      notifications: this.notifications.map(({ id, text, accent }) => ({ id, text, accent })),
      mission: this.mission ? { ...this.mission } : null,
      missionDistance: this.mission ? Math.round(Math.hypot(this.px - this.mission.targetX, this.pz - this.mission.targetZ)) : 0,
      muted: soundEngine.muted,
      playerX: this.px,
      playerZ: this.pz,
      playerYaw: this.pAngle,
      camYaw: this.camYaw,
      blips,
      districtName: this.freeCamera
        ? getDistrictName(this.freeCamX, this.freeCamZ)
        : getDistrictName(this.px, this.pz),
      trafficPhase: this.trafficPhase,
      factionControl: this.freeCamera
        ? getFactionControl(this.freeCamX, this.freeCamZ)
        : getFactionControl(this.px, this.pz),
    });
  }
}
