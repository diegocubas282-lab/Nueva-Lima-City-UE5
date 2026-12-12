// Estadísticas corporales dinámicas estilo GTA: San Andreas.
// muscle / fat / stamina (0..100) cambian con los hábitos del jugador y alteran modelo 3D y jugabilidad.

export interface BodyState {
  muscle: number;
  fat: number;
  stamina: number;
}

export interface BodyModifiers {
  meleeDamage: number;   // multiplicador de daño cuerpo a cuerpo
  sprintSpeed: number;   // multiplicador de velocidad de sprint
  jumpHeight: number;    // multiplicador de impulso de salto
  staminaDrain: number;  // multiplicador del gasto de energía al correr
  staminaRegen: number;  // multiplicador de la recuperación de energía
}

export interface BodyMorph {
  chest: number;   // ensanchamiento del torso (x)
  depth: number;   // profundidad del torso (z)
  arm: number;     // grosor de brazos
  leg: number;     // grosor de piernas
  belly: number;   // 0..1 volumen de barriga
  shoulder: number; // separación de hombros
  muscle: number;  // 0..1 definición muscular (músculos 3D visibles)
  lean: number;    // 0..1 qué tan marcado se ve (poca grasa = más definición)
}

const clamp = (v: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, v));

export type FoodKind = 'light' | 'normal' | 'fastfood';

export class BodyStatsManager {
  state: BodyState;
  /** Se acumula al correr/entrenar y se consume al "digerir": evita saltos bruscos. */
  private sprintSeconds = 0;

  constructor(initial?: Partial<BodyState>) {
    this.state = {
      muscle: clamp(initial?.muscle ?? 25),
      fat: clamp(initial?.fat ?? 30),
      stamina: clamp(initial?.stamina ?? 30),
    };
  }

  /** Multiplicadores de jugabilidad derivados de las tres estadísticas. */
  modifiers(): BodyModifiers {
    const { muscle, fat, stamina } = this.state;
    const overweight = Math.max(0, fat - 40) / 60; // 0..1 a partir de 40 % de grasa
    return {
      meleeDamage: 1 + (muscle / 100) * 0.9 + (fat > 70 ? 0.05 : 0),
      sprintSpeed: 1 + (stamina / 100) * 0.05 - overweight * 0.22,
      jumpHeight: 1 + (muscle / 100) * 0.04 - overweight * 0.3,
      staminaDrain: Math.max(0.35, 1.25 - (stamina / 100) * 0.7 + (fat / 100) * 0.25),
      staminaRegen: 0.8 + (stamina / 100) * 0.6,
    };
  }

  /** Parámetros de deformación (escala de huesos / blend shapes) para el modelo. */
  morph(): BodyMorph {
    const m = this.state.muscle / 100;
    const f = this.state.fat / 100;
    return {
      chest: 0.94 + m * 0.24 + f * 0.3,
      depth: 0.96 + m * 0.16 + f * 0.55,
      arm: 0.9 + m * 0.3 + f * 0.22,
      leg: 0.95 + m * 0.2 + f * 0.28,
      belly: Math.max(0, (f - 0.28) / 0.72),
      shoulder: 0.97 + m * 0.14,
      muscle: m,
      lean: Math.min(1, Math.max(0, 1 - (f - 0.2) / 0.35)),
    };
  }

  /** Llamar cada fotograma mientras el jugador corre a pie. */
  onSprint(dt: number) {
    this.sprintSeconds += dt;
    this.state.fat = clamp(this.state.fat - 0.06 * dt);
    this.state.stamina = clamp(this.state.stamina + 0.12 * dt);
  }

  /** Cada golpe cuerpo a cuerpo que conecta entrena un poco. */
  onMeleeHit() {
    this.state.muscle = clamp(this.state.muscle + 0.25);
  }

  onEat(kind: FoodKind) {
    const fatGain = kind === 'fastfood' ? 2.2 : kind === 'normal' ? 0.9 : 0.1;
    this.state.fat = clamp(this.state.fat + fatGain);
  }

  /** Sesión de gimnasio: músculo y resistencia suben, grasa baja. */
  trainSession(kind: 'weights' | 'cardio' | 'mobility' | 'circuit') {
    if (kind === 'weights') {
      this.state.muscle = clamp(this.state.muscle + 4);
      this.state.fat = clamp(this.state.fat - 0.8);
      this.state.stamina = clamp(this.state.stamina + 0.8);
    } else if (kind === 'cardio') {
      this.state.stamina = clamp(this.state.stamina + 4);
      this.state.fat = clamp(this.state.fat - 2.4);
      this.state.muscle = clamp(this.state.muscle + 0.4);
    } else if (kind === 'mobility') {
      // Sesión suave de movilidad: mejora recuperación y aguante sin alterar la apariencia.
      this.state.stamina = clamp(this.state.stamina + 2.5);
    } else {
      // Circuito general: beneficio moderado de resistencia, sin cambios bruscos de morfología.
      this.state.stamina = clamp(this.state.stamina + 3.2);
    }
  }

  /** Desgaste lento: el músculo se pierde sin entrenar y la grasa sube un poco sola. */
  tick(dt: number) {
    this.state.muscle = clamp(this.state.muscle - 0.0006 * dt);
    this.state.fat = clamp(this.state.fat + 0.0004 * dt);
  }

  serialize(): BodyState {
    return { ...this.state };
  }

  restore(data: unknown) {
    if (!data || typeof data !== 'object') return;
    const d = data as Partial<BodyState>;
    if (typeof d.muscle === 'number') this.state.muscle = clamp(d.muscle);
    if (typeof d.fat === 'number') this.state.fat = clamp(d.fat);
    if (typeof d.stamina === 'number') this.state.stamina = clamp(d.stamina);
  }
}
