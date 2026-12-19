import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const CITY_SECTOR_SIZE = 128;
// Activar temporalmente para inspeccionar las huellas físicas de los edificios cargados.
export const DEBUG_COLLIDERS = false;
export interface CityBuildingRecipe {
  readonly id: string; readonly kind: 'fixed' | 'filler'; readonly x: number; readonly z: number;
  readonly width: number; readonly depth: number; readonly height: number; readonly baseY: number;
  readonly style: string; readonly color: number; readonly seed: number;
}
export interface CitySectorDefinition {
  readonly key: string; readonly centerX: number; readonly centerZ: number; readonly buildings: CityBuildingRecipe[];
}
export type CitySectorRegistry = Map<string, CitySectorDefinition>;
export interface CitySectorCollider { x: number; y: number; z: number; w: number; h: number; d: number; tag: string; }

export function citySectorKey(x: number, z: number): string {
  return `city:${Math.floor(x / CITY_SECTOR_SIZE)}:${Math.floor(z / CITY_SECTOR_SIZE)}`;
}
export function registerCityBuilding(registry: CitySectorRegistry, recipe: CityBuildingRecipe): void {
  const key = citySectorKey(recipe.x, recipe.z);
  let sector = registry.get(key);
  if (!sector) {
    const [sx, sz] = key.split(':').slice(1).map(Number);
    sector = { key, centerX: (sx + 0.5) * CITY_SECTOR_SIZE, centerZ: (sz + 0.5) * CITY_SECTOR_SIZE, buildings: [] };
    registry.set(key, sector);
  }
  sector.buildings.push(Object.freeze({ ...recipe }));
}

/** Construye y destruye geometría urbana sin perder recetas ni colisiones de cada sector. */
export class CitySectorStreamer {
  private readonly loaded = new Map<string, THREE.Group>();
  private readonly materialsBySector = new Map<string, Set<THREE.Material>>();
  private readonly materialRefCounts = new Map<THREE.Material, number>();
  private readonly collidersBySector = new Map<string, CitySectorCollider[]>();
  private readonly colliderHelpersBySector = new Map<string, THREE.Box3Helper[]>();
  private readonly materialCache = new Map<string, THREE.Material>();
  private readonly definitions = new Map<string, CitySectorDefinition>();
  private readonly pinned = new Set<string>();
  private lastUpdateX = Number.NaN;
  private lastUpdateZ = Number.NaN;
  private lastSampleX = Number.NaN;
  private lastSampleZ = Number.NaN;
  private headingX = 0;
  private headingZ = 0;
  private readonly activeLods: THREE.LOD[];
  private readonly colliderList: CitySectorCollider[];
  private readonly scene: THREE.Scene;
  private readonly textures: Record<string, THREE.Texture | undefined>;
  private readonly roofMaterial: THREE.Material;
  private readonly loadRadius = 420;
  private readonly unloadRadius = 540;

  constructor(args: { scene: THREE.Scene; definitions: CitySectorDefinition[]; colliders: CitySectorCollider[];
    lods: THREE.LOD[]; textures: Record<string, THREE.Texture | undefined>; roofMaterial: THREE.Material }) {
    this.scene = args.scene; this.activeLods = args.lods; this.colliderList = args.colliders;
    this.textures = args.textures; this.roofMaterial = args.roofMaterial;
    for (const sector of args.definitions) this.definitions.set(sector.key, sector);
    const buildingTags = new Set(['new_building', 'new_residential_building']);
    const retained: CitySectorCollider[] = [];
    for (const collider of this.colliderList) {
      if (!buildingTags.has(collider.tag)) { retained.push(collider); continue; }
      const key = citySectorKey(collider.x, collider.z);
      const bucket = this.collidersBySector.get(key) ?? [];
      bucket.push(collider); this.collidersBySector.set(key, bucket);
    }
    this.colliderList.splice(0, this.colliderList.length, ...retained);
  }

  update(x: number, z: number): void {
    // No recorrer el registro completo en cada frame: reevaluar cada 24 m.
    if (Number.isFinite(this.lastUpdateX) && Math.hypot(x - this.lastUpdateX, z - this.lastUpdateZ) < 24) return;
    this.lastUpdateX = x;
    this.lastUpdateZ = z;
    if (Number.isFinite(this.lastSampleX)) {
      const moveX = x - this.lastSampleX, moveZ = z - this.lastSampleZ;
      const moveLength = Math.hypot(moveX, moveZ);
      if (moveLength > 0.5 && moveLength < 350) {
        this.headingX = moveX / moveLength;
        this.headingZ = moveZ / moveLength;
      } else if (moveLength >= 350) {
        this.headingX = 0;
        this.headingZ = 0;
      }
    }
    this.lastSampleX = x;
    this.lastSampleZ = z;
    // Precarga 170 m por delante para reducir la aparición tardía al conducir.
    const aheadX = x + this.headingX * 240;
    const aheadZ = z + this.headingZ * 240;
    for (const sector of this.definitions.values()) {
      const dx = Math.abs(sector.centerX - x), dz = Math.abs(sector.centerZ - z);
      const aheadDx = Math.abs(sector.centerX - aheadX), aheadDz = Math.abs(sector.centerZ - aheadZ);
      const nearPlayer = dx <= this.loadRadius && dz <= this.loadRadius;
      const nearAhead = aheadDx <= 300 && aheadDz <= 300;
      if (this.pinned.has(sector.key) || nearPlayer || nearAhead) {
        if (!this.loaded.has(sector.key)) this.loadSector(sector);
      } else if (!this.pinned.has(sector.key) &&
        (dx > this.unloadRadius || dz > this.unloadRadius) &&
        (aheadDx > 440 || aheadDz > 440) && this.loaded.has(sector.key)) {
        this.unloadSector(sector.key);
      }
    }
  }

  private materialFor(recipe: CityBuildingRecipe, level: 'high' | 'medium' | 'far'): THREE.Material {
    const key = `${recipe.style}:${recipe.color}:${level}`;
    const cached = this.materialCache.get(key); if (cached) return cached;
    const texture = recipe.style === 'modern' || recipe.style === 'miraflores' ? this.textures.modernBuilding
      : recipe.style === 'colonial' || recipe.style === 'centro' ? this.textures.colonialBuilding
      : recipe.style === 'gamarra' ? this.textures.gamarraBuilding
      : recipe.style === 'smp' ? this.textures.smpBuilding
      : recipe.style === 'cerro' ? this.textures.cerroBrick
      : recipe.style === 'port' || recipe.style === 'callao' ? this.textures.portContainer : this.textures.concrete;
    const material = level === 'high'
      ? new THREE.MeshStandardMaterial({ color: 0xffffff, map: texture, roughness: 0.86, metalness: recipe.style === 'modern' ? 0.16 : 0.035 })
      : level === 'medium' ? new THREE.MeshStandardMaterial({ color: recipe.color, roughness: 0.95 })
      : new THREE.MeshBasicMaterial({ color: recipe.color });
    this.materialCache.set(key, material); return material;
  }

  private buildBuilding(recipe: CityBuildingRecipe): THREE.LOD {
    const lod = new THREE.LOD(); lod.name = `city-building:${recipe.id}`;
    lod.position.set(recipe.x, recipe.baseY, recipe.z);
    const radius = THREE.MathUtils.clamp(Math.min(recipe.width, recipe.depth) * 0.05, 0.3, 1.1);
    const bodyGeometry = recipe.kind === 'fixed'
      ? new RoundedBoxGeometry(recipe.width, recipe.height, recipe.depth, 2, radius)
      : new THREE.BoxGeometry(recipe.width, recipe.height, recipe.depth);
    const high = new THREE.Group();
    const body = new THREE.Mesh(bodyGeometry, this.materialFor(recipe, 'high'));
    body.position.y = recipe.height * 0.5; body.castShadow = true; body.receiveShadow = true;
    body.name = 'nuevo-edificio-sector'; high.add(body);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(recipe.width + 0.8, 0.45, recipe.depth + 0.8), this.roofMaterial);
    roof.position.y = recipe.height + 0.18; roof.castShadow = true; high.add(roof);
    // Detalles que pertenecen al mismo edificio y se liberan con su sector.
    if (recipe.kind === 'fixed' && !['cerro', 'port', 'airport', 'gamarra'].includes(recipe.style) && recipe.height >= 12) {
      const slabMat = this.sharedMaterial('balcony-slab', () => new THREE.MeshStandardMaterial({ color: 0xb8b4aa, roughness: 0.88 }));
      const railMat = this.sharedMaterial('balcony-rail', () => new THREE.MeshStandardMaterial({ color: 0x565d60, metalness: 0.62, roughness: 0.48 }));
      const floors = Math.min(5, Math.floor(recipe.height / 6.2));
      for (let floor = 1; floor <= floors; floor += 2) {
        const y = floor * 3.1 + 0.25;
        const slab = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.18, 1.15), slabMat);
        slab.position.set(0, y, recipe.depth / 2 + 0.68); slab.castShadow = true; high.add(slab);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.82, 0.09), railMat);
        rail.position.set(0, y + 0.48, recipe.depth / 2 + 1.22); high.add(rail);
      }
    }
    if (recipe.kind === 'fixed' && ['cerro', 'port', 'airport'].includes(recipe.style)) {
      const shutterMat = this.sharedMaterial('shutter', () => new THREE.MeshStandardMaterial({ color: 0xd5d0c5, roughness: 0.88 }));
      const shutter = new THREE.Mesh(new THREE.BoxGeometry(Math.min(12, recipe.width * 0.55), 3.2, 0.18), shutterMat);
      shutter.position.set(0, 2.1, recipe.depth / 2 + 0.12); high.add(shutter);
    }
    if (recipe.height > 24) {
      const tankMat = this.sharedMaterial('roof-tank', () => new THREE.MeshStandardMaterial({ color: 0xd5d0c5, roughness: 0.9 }));
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 2.8, 20), tankMat);
      tank.position.set(recipe.width * 0.23, recipe.height + 1.7, -recipe.depth * 0.18);
      tank.castShadow = true; high.add(tank);
    }
    if (recipe.kind === 'filler') {
      const tankMat = this.sharedMaterial('filler-roof-tank', () => new THREE.MeshStandardMaterial({ color: 0xd5d0c5, roughness: 0.9 }));
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 1.8, 20), tankMat);
      tank.position.set(recipe.width * 0.22, recipe.height + 1.1, -recipe.depth * 0.18);
      high.add(tank);
    }
    lod.addLevel(high, 0);
    const medium = new THREE.Group();
    const mediumBody = new THREE.Mesh(bodyGeometry, this.materialFor(recipe, 'medium'));
    mediumBody.position.y = recipe.height * 0.5; medium.add(mediumBody); lod.addLevel(medium, 80);
    const far = new THREE.Group();
    const farBody = new THREE.Mesh(bodyGeometry, this.materialFor(recipe, 'far'));
    farBody.position.y = recipe.height * 0.5; far.add(farBody); lod.addLevel(far, 190);
    return lod;
  }

  private sharedMaterial(key: string, create: () => THREE.Material): THREE.Material {
    const cached = this.materialCache.get(key);
    if (cached) return cached;
    const material = create(); this.materialCache.set(key, material); return material;
  }

  private loadSector(sector: CitySectorDefinition): void {
    const group = new THREE.Group(); group.name = `city-sector:${sector.key}`;
    for (const recipe of sector.buildings) {
      const lod = this.buildBuilding(recipe); group.add(lod); this.activeLods.push(lod);
    }
    const sectorMaterials = new Set<THREE.Material>();
    group.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (Array.isArray(mesh.material)) mesh.material.forEach((material) => sectorMaterials.add(material));
      else if (mesh.material) sectorMaterials.add(mesh.material);
    });
    sectorMaterials.delete(this.roofMaterial);
    this.materialsBySector.set(sector.key, sectorMaterials);
    sectorMaterials.forEach((material) => this.materialRefCounts.set(material, (this.materialRefCounts.get(material) ?? 0) + 1));
    this.scene.add(group); this.loaded.set(sector.key, group);
    const sectorColliders = this.collidersBySector.get(sector.key) ?? [];
    for (const collider of sectorColliders) {
      if (!this.colliderList.includes(collider)) this.colliderList.push(collider);
    }
    if (DEBUG_COLLIDERS) {
      const helpers = sectorColliders.map((collider) => {
        const box = new THREE.Box3(
          new THREE.Vector3(collider.x - collider.w / 2, collider.y, collider.z - collider.d / 2),
          new THREE.Vector3(collider.x + collider.w / 2, collider.y + collider.h, collider.z + collider.d / 2),
        );
        const helper = new THREE.Box3Helper(box, 0xff00ff);
        helper.name = "debug-collider:" + collider.tag;
        this.scene.add(helper);
        return helper;
      });
      this.colliderHelpersBySector.set(sector.key, helpers);
    }
  }

  private unloadSector(key: string): void {
    const group = this.loaded.get(key); if (!group) return;
    const geometries = new Set<THREE.BufferGeometry>();
    const lods: THREE.LOD[] = [];
    group.traverse((object) => {
      if ((object as THREE.LOD).isLOD) lods.push(object as THREE.LOD);
      const mesh = object as THREE.Mesh; if (mesh.geometry) geometries.add(mesh.geometry);
    });
    group.removeFromParent();
    for (const lod of lods) { const i = this.activeLods.indexOf(lod); if (i >= 0) this.activeLods.splice(i, 1); }
    geometries.forEach((geometry) => geometry.dispose());
    const sectorMaterials = this.materialsBySector.get(key);
    if (sectorMaterials) {
      for (const material of sectorMaterials) {
        const remaining = (this.materialRefCounts.get(material) ?? 1) - 1;
        if (remaining <= 0) {
          material.dispose();
          this.materialRefCounts.delete(material);
          for (const [cacheKey, cached] of this.materialCache) {
            if (cached === material) this.materialCache.delete(cacheKey);
          }
        } else this.materialRefCounts.set(material, remaining);
      }
      this.materialsBySector.delete(key);
    }
    for (const helper of this.colliderHelpersBySector.get(key) ?? []) {
      helper.removeFromParent();
      helper.dispose();
    }
    this.colliderHelpersBySector.delete(key);
    const owned = new Set(this.collidersBySector.get(key) ?? []);
    for (let i = this.colliderList.length - 1; i >= 0; i--) if (owned.has(this.colliderList[i])) this.colliderList.splice(i, 1);
    this.loaded.delete(key);
  }

  pinSector(key: string): void {
    if (!this.definitions.has(key)) return;
    this.pinned.add(key);
    const sector = this.definitions.get(key)!;
    if (!this.loaded.has(key)) this.loadSector(sector);
  }

  unpinSector(key: string): void {
    this.pinned.delete(key);
    this.lastUpdateX = Number.NaN;
    this.lastUpdateZ = Number.NaN;
  }

  getStats() {
    let loadedBuildings = 0;
    for (const group of this.loaded.values()) loadedBuildings += group.children.length;
    let activeBuildingColliders = 0;
    for (const colliders of this.collidersBySector.values()) {
      for (const collider of colliders) if (this.colliderList.includes(collider)) activeBuildingColliders++;
    }
    return {
      totalSectors: this.definitions.size,
      loadedSectors: this.loaded.size,
      loadedBuildings,
      activeBuildingColliders,
      pinnedSectors: this.pinned.size,
      cachedMaterials: this.materialCache.size,
      retainedSectorMaterials: this.materialRefCounts.size,
    };
  }

  getLoadedSectorKeys(): string[] { return Array.from(this.loaded.keys()).sort(); }
  getPinnedSectorKeys(): string[] { return Array.from(this.pinned).sort(); }

  dispose(): void {

    for (const key of Array.from(this.loaded.keys())) this.unloadSector(key);
    this.materialCache.forEach((material) => material.dispose()); this.materialCache.clear();
    this.materialRefCounts.clear(); this.materialsBySector.clear();
    this.roofMaterial.dispose();
    this.pinned.clear();
    this.definitions.clear();
    this.collidersBySector.clear();
    this.activeLods.length = 0;
    if (this.scene.userData.citySectorStreamer === this) {
      delete this.scene.userData.citySectorStreamer;
      delete this.scene.userData.getCityStreamingStats;
      delete this.scene.userData.updateCitySectors;
      delete this.scene.userData.citySectorDefinitions;
      delete this.scene.userData.cityLodObjects;
    }
  }
}
