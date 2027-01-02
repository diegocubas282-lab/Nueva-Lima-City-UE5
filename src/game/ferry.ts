import * as THREE from 'three';

/** Ferry entre la Costa Verde y la isla: el pasajero viaja a bordo del mismo modelo. */
export const FERRY_Z = -220;
const BERTH = { coast: -439, island: -628 };
export const PIER = { coast: { x: -421, z: FERRY_Z }, island: { x: -646, z: FERRY_Z } };
const SPEED_SECONDS = 14;

export type Shore = keyof typeof BERTH;

export class Ferry {
  docked: Shore = 'coast';
  private progress = 1;
  passenger = false;

  get moving() {
    return this.progress < 1;
  }

  /** Muelle en cuyo alcance está el jugador. */
  shoreAt(x: number, z: number): Shore | null {
    return (['coast', 'island'] as Shore[]).find((s) => Math.hypot(x - PIER[s].x, z - PIER[s].z) < 15) ?? null;
  }

  prompt(x: number, z: number): string | null {
    if (this.passenger) return 'Navegando en el ferry...';
    const shore = this.shoreAt(x, z);
    if (!shore) return null;
    if (this.moving) return 'El ferry está en camino';
    if (this.docked !== shore) return '[E] Llamar al ferry';
    return shore === 'coast' ? '[E] Subir al ferry · Isla Costa Verde' : '[E] Regresar en ferry · Costa Verde';
  }

  /** Acción con E en un muelle. Devuelve un aviso o null si no corresponde. */
  use(x: number, z: number): string | null {
    const shore = this.shoreAt(x, z);
    if (!shore || this.moving || this.passenger) return null;
    const aboard = this.docked === shore;
    this.docked = this.docked === 'coast' ? 'island' : 'coast';
    this.progress = 0;
    this.passenger = aboard;
    return aboard ? 'A bordo del ferry' : 'El ferry viene en camino';
  }

  reset() {
    this.docked = 'coast';
    this.progress = 1;
    this.passenger = false;
  }

  /** Mueve la embarcación; si hay pasajero devuelve su posición y avisa al llegar. */
  update(boat: THREE.Object3D, dt: number, elapsed: number) {
    this.progress = Math.min(1, this.progress + dt / SPEED_SECONDS);
    const from = BERTH[this.docked === 'coast' ? 'island' : 'coast'];
    const k = this.progress * this.progress * (3 - 2 * this.progress);
    const x = THREE.MathUtils.lerp(from, BERTH[this.docked], k);
    boat.position.set(x, -23.4 + Math.sin(elapsed * 1.8) * 0.12, FERRY_Z);
    boat.rotation.set(Math.sin(elapsed * 1.3) * 0.015, 0, 0);
    // La proa mira hacia el destino
    boat.rotation.y = this.docked === 'island' ? Math.PI : 0;
    if (!this.passenger) return null;
    const arrived = this.progress >= 1;
    const shore = this.docked;
    if (arrived) this.passenger = false;
    // En cubierta, junto a la cabina
    return arrived
      ? { x: PIER[shore].x, y: -22.9, z: FERRY_Z, arrived: shore }
      : { x: x + (shore === 'island' ? -5.5 : 5.5), y: boat.position.y + 0.95, z: FERRY_Z, arrived: null };
  }
}
