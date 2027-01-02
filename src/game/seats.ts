import * as THREE from 'three';

export interface SeatSpot { x: number; y: number; z: number; yaw: number; venueId: string; label: string; exitYaw?: number }

/** Registra un asiento (banca, silla) donde el jugador puede sentarse con [E]. `y` es la cota de los pies. */
export function addSeat(scene: THREE.Object3D, x: number, y: number, z: number, yaw: number, label = 'Banca', exitYaw = yaw) {
  const list = (scene.userData.sittableSeats ??= []) as SeatSpot[];
  list.push({ x, y, z, yaw, venueId: 'bench', label, exitYaw });
}
