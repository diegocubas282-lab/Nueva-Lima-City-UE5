import * as THREE from 'three';
import { createAirliner } from './cinematic';
import { AIRPORT } from './airportLayout';

/** Avión controlable separado de los vehículos terrestres. Coordenadas en metros. */
export interface AircraftState {
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  verticalSpeed: number;
  airborne: boolean;
}

export function createControllableAircraft(scene: THREE.Scene): AircraftState {
  const mesh = createAirliner();
  mesh.name = 'avion-jugable-jorge-chavez';
  mesh.scale.setScalar(1.18);
  mesh.position.set(-205, 2.8, AIRPORT.apronZ + 4);
  mesh.rotation.y = Math.PI / 2;
  scene.add(mesh);
  return { mesh, x: -205, y: 2.8, z: AIRPORT.apronZ + 4, heading: Math.PI / 2, speed: 0, verticalSpeed: 0, airborne: false };
}

export function stepAircraft(state: AircraftState, input: { throttle: number; steer: number; climb: number }, dt: number) {
  const d = Math.min(dt, 1 / 30);
  state.speed = THREE.MathUtils.clamp(state.speed + input.throttle * 12 * d - (input.throttle <= 0 ? 2.2 * d : 0), 0, 78);
  if (state.speed > 18) state.heading += input.steer * Math.min(0.8, state.speed / 48) * d;
  const lift = state.speed > 27 ? (state.speed - 27) * 0.16 : 0;
  if (state.y > 4 || state.airborne) {
    state.airborne = true;
    state.verticalSpeed += (input.climb * 15 + lift * 0.12 - 2.8) * d;
    state.verticalSpeed = THREE.MathUtils.clamp(state.verticalSpeed, -12, 12);
    state.y += state.verticalSpeed * d;
    if (state.y <= 2.8) { state.y = 2.8; state.verticalSpeed = 0; state.airborne = false; }
  } else if (state.speed > 30 && input.climb > 0) {
    state.airborne = true;
    state.verticalSpeed = 2.2;
  }
  const distance = state.speed * d;
  state.x += Math.sin(state.heading) * distance;
  state.z += Math.cos(state.heading) * distance;
  // Mantener el avión dentro del espacio aéreo de la escena para evitar perderlo fuera del mundo.
  state.x = THREE.MathUtils.clamp(state.x, -980, 980);
  state.z = THREE.MathUtils.clamp(state.z, -1450, 760);
  state.mesh.position.set(state.x, state.y, state.z);
  state.mesh.rotation.set(-THREE.MathUtils.clamp(state.verticalSpeed * 0.025, -0.22, 0.22), state.heading, -input.steer * Math.min(0.22, state.speed / 220));
}
