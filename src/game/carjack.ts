import * as THREE from 'three';
import type { VehicleEntity } from './types';

export interface Carjack {
  vehicle: VehicleEntity;
  time: number;
  startX: number;
  startZ: number;
  occupied: boolean;
  ejected: boolean;
  door: THREE.Group | null;
}

export const CARJACK_DURATION = 1.5;

/** Puerta que se abre durante la animación (las motos no tienen). */
export function createDoor(v: VehicleEntity): THREE.Group | null {
  if (v.type === 'moto') return null;
  const door = new THREE.Group();
  door.position.set(v.halfWidth + 0.05, 0.95, 0.65);
  const panel = new THREE.Mesh(
    new THREE.BoxGeometry(0.09, 0.8, 1.15),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.5 })
  );
  panel.position.z = -0.575;
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.45, 0.85),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.7 })
  );
  glass.position.set(0, 0.62, -0.6);
  door.add(panel, glass);
  v.mesh.add(door);
  return door;
}

export function disposeDoor(door: THREE.Group | null) {
  if (!door) return;
  door.removeFromParent();
  door.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.dispose();
    (m.material as THREE.Material).dispose();
  });
}
