import * as THREE from 'three';
import type { WorldColliderDef } from './world';

export interface InteriorBundleBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface InteriorBundle {
  id: string;
  name: string;
  root: THREE.Group;
  bounds: InteriorBundleBounds;
  /** Referencias a las colisiones del mundo que pertenecen a este interior. */
  colliders: WorldColliderDef[];
  /** Fase 1: todos permanecen residentes; fases posteriores cambiarán este estado. */
  residency: 'resident' | 'unloaded';
}

/**
 * Registro de paquetes de interiores independientes.
 * No descarga recursos todavía: conserva una unidad clara de geometría,
 * materiales, luces y colisiones para implementar carga bajo demanda después.
 */
export class InteriorBundleRegistry {
  private readonly bundles = new Map<string, InteriorBundle>();

  register(input: Omit<InteriorBundle, 'residency'>): InteriorBundle {
    if (this.bundles.has(input.id)) {
      throw new Error('Interior bundle duplicado: ' + input.id);
    }
    const bundle: InteriorBundle = { ...input, residency: 'resident' };
    bundle.root.userData.interiorId = bundle.id;
    bundle.root.userData.residency = bundle.residency;
    this.bundles.set(bundle.id, bundle);
    return bundle;
  }

  get(id: string): InteriorBundle | undefined {
    return this.bundles.get(id);
  }

  list(): readonly InteriorBundle[] {
    return Array.from(this.bundles.values());
  }

  getStats() {
    let meshes = 0;
    let lights = 0;
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    for (const bundle of this.bundles.values()) {
      bundle.root.traverse((object) => {
        if ((object as THREE.Mesh).isMesh) {
          const mesh = object as THREE.Mesh;
          meshes++;
          if (mesh.geometry) geometries.add(mesh.geometry);
          if (Array.isArray(mesh.material)) mesh.material.forEach((material) => materials.add(material));
          else if (mesh.material) materials.add(mesh.material);
        }
        if ((object as THREE.Light).isLight) lights++;
      });
    }
    return { bundles: this.bundles.size, meshes, lights, geometries: geometries.size, materials: materials.size };
  }
}