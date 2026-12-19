import * as THREE from 'three';
import type { WorldColliderDef } from './world';

export interface InteriorBundleBounds { minX: number; maxX: number; minZ: number; maxZ: number; }

export interface InteriorBundle {
  id: string;
  name: string;
  root: THREE.Group;
  bounds: InteriorBundleBounds;
  colliders: WorldColliderDef[];
  residency: 'resident' | 'unloaded';
}

/** Mantiene la geometría CPU como receta reutilizable, pero libera buffers GPU al descargar. */
export class InteriorBundleRegistry {
  private readonly bundles = new Map<string, InteriorBundle>();
  private readonly scene: THREE.Scene;
  private readonly worldColliders: WorldColliderDef[];
  private initialized = false;
  private readonly loadRadius: number;
  private readonly unloadRadius: number;

  constructor(scene: THREE.Scene, worldColliders: WorldColliderDef[], loadRadius = 95, unloadRadius = 125) {
    this.scene = scene;
    this.worldColliders = worldColliders;
    this.loadRadius = loadRadius;
    this.unloadRadius = Math.max(loadRadius + 10, unloadRadius);
  }

  register(input: Omit<InteriorBundle, 'residency'>): InteriorBundle {
    if (this.bundles.has(input.id)) throw new Error('Interior bundle duplicado: ' + input.id);
    const bundle: InteriorBundle = { ...input, residency: 'resident' };
    bundle.root.userData.interiorId = bundle.id;
    bundle.root.userData.residency = bundle.residency;
    this.bundles.set(bundle.id, bundle);
    return bundle;
  }

  initialize(x: number, z: number, loadRadius = this.loadRadius) {
    this.initialized = true;
    for (const bundle of this.bundles.values()) {
      const distance = this.distanceToBounds(bundle, x, z);
      this.setResident(bundle, distance <= loadRadius);
    }
  }

  update(x: number, z: number, activeId?: string | null) {
    if (!this.initialized) this.initialize(x, z);
    for (const bundle of this.bundles.values()) {
      const distance = this.distanceToBounds(bundle, x, z);
      const mustStayLoaded = bundle.id === activeId;
      if (mustStayLoaded || (bundle.residency === 'unloaded' && distance <= this.loadRadius)) {
        this.setResident(bundle, true);
      } else if (bundle.residency === 'resident' && distance > this.unloadRadius) {
        this.setResident(bundle, false);
      }
    }
  }

  private distanceToBounds(bundle: InteriorBundle, x: number, z: number) {
    const dx = Math.max(bundle.bounds.minX - x, 0, x - bundle.bounds.maxX);
    const dz = Math.max(bundle.bounds.minZ - z, 0, z - bundle.bounds.maxZ);
    return Math.hypot(dx, dz);
  }

  private setResident(bundle: InteriorBundle, resident: boolean) {
    if ((bundle.residency === 'resident') === resident) return;
    if (resident) {
      this.scene.add(bundle.root);
      for (const collider of bundle.colliders) {
        if (!this.worldColliders.includes(collider)) this.worldColliders.push(collider);
      }
      bundle.residency = 'resident';
      bundle.root.userData.residency = 'resident';
      return;
    }
    bundle.root.removeFromParent();
    const colliderSet = new Set(bundle.colliders);
    for (let i = this.worldColliders.length - 1; i >= 0; i--) {
      if (colliderSet.has(this.worldColliders[i])) this.worldColliders.splice(i, 1);
    }
    const disposed = new Set<THREE.BufferGeometry>();
    bundle.root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.isMesh && mesh.geometry && !disposed.has(mesh.geometry)) {
        disposed.add(mesh.geometry);
        mesh.geometry.dispose();
      }
    });
    bundle.residency = 'unloaded';
    bundle.root.userData.residency = 'unloaded';
  }

  get(id: string) { return this.bundles.get(id); }
  list(): readonly InteriorBundle[] { return Array.from(this.bundles.values()); }

  getStats() {
    let loadedBundles = 0, unloadedBundles = 0, loadedMeshes = 0, retainedGeometries = 0;
    for (const bundle of this.bundles.values()) {
      if (bundle.residency === 'resident') {
        loadedBundles++;
        bundle.root.traverse((object) => { if ((object as THREE.Mesh).isMesh) loadedMeshes++; });
      } else {
        unloadedBundles++;
        bundle.root.traverse((object) => { if ((object as THREE.Mesh).isMesh) retainedGeometries++; });
      }
    }
    return { totalBundles: this.bundles.size, loadedBundles, unloadedBundles, loadedMeshes, retainedCpuGeometryObjects: retainedGeometries };
  }
}