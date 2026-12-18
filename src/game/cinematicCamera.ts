/**
 * Lenguaje de cámara para las cinemáticas: planos con trayectoria propia, curvas de aceleración suaves,
 * lentes largas en primeros planos y cámara en mano con ruido suave (no senoidal).
 */
export const easeInOut = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);          // smootherstep
export const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);
export const lerpN = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
/** Ruido de valor 1D suave en [-1,1]. */
export function smoothNoise(t: number, seed = 0): number {
  const i = Math.floor(t), f = t - i;
  const u = f * f * (3 - 2 * f);
  return (lerpN(hash(i + seed * 17.3), hash(i + 1 + seed * 17.3), u)) * 2 - 1;
}
/** Cámara en mano: dos octavas de ruido suave en X/Y/Z y balanceo. */
export function handheld(t: number, amount: number) {
  const n = (s: number) => smoothNoise(t * 0.9, s) * 0.7 + smoothNoise(t * 2.3, s + 9) * 0.3;
  return { x: n(1) * amount, y: n(2) * amount * 0.7, z: n(3) * amount, roll: n(4) * amount * 0.035 };
}

export type ShotKind = 'wide' | 'closeup' | 'shoulder' | 'lowhero' | 'reveal' | 'profile';
export interface ShotInput {
  kind: ShotKind;
  u: number;                // progreso del plano 0..1 (ya lineal)
  px: number; py: number; pz: number;  // personaje
  fx: number; fz: number;   // dirección frontal unitaria del personaje
  tx: number; ty: number; tz: number;  // objetivo de la misión
  flip: number;             // ±1: lado de cámara
}
export interface ShotOut { x: number; y: number; z: number; lx: number; ly: number; lz: number; fov: number; roll: number }

/** Posición/mirada/lente de un plano. rx,rz = vector derecho del personaje. */
export function shotPose(s: ShotInput): ShotOut {
  const e = easeInOut(s.u), eo = easeOut(s.u);
  const rx = s.fz, rz = -s.fx;
  const side = s.flip;
  const at = (f: number, r: number, h: number) => ({ x: s.px + s.fx * f + rx * r * side, y: s.py + h, z: s.pz + s.fz * f + rz * r * side });
  switch (s.kind) {
    case 'closeup': {   // retrato con lente larga y empuje lento (dolly-in)
      const p = at(lerpN(2.9, 2.1, e), lerpN(1.1, 0.7, e), lerpN(1.62, 1.55, e));
      return { ...p, lx: s.px + rx * side * lerpN(-0.12, -0.05, e), ly: s.py + 1.55, lz: s.pz + rz * side * lerpN(-0.12, -0.05, e), fov: lerpN(34, 28, e), roll: 0 };
    }
    case 'shoulder': {  // sobre el hombro, mirando hacia donde va la historia, con paneo lento
      const p = at(-1.5, 0.75, 1.72);
      const reach = lerpN(7, 14, e);
      const tx = s.px + s.fx * reach + rx * side * lerpN(-2.5, 1.2, e), tz = s.pz + s.fz * reach + rz * side * lerpN(-2.5, 1.2, e);
      return { ...p, lx: tx, ly: s.py + lerpN(1.5, 2.4, e), lz: tz, fov: 40, roll: 0 };
    }
    case 'lowhero': {   // contrapicado con horizonte ligeramente inclinado
      const p = at(lerpN(5.2, 3.4, e), lerpN(1.8, 0.9, e), lerpN(0.35, 0.55, e));
      return { ...p, lx: s.px, ly: s.py + lerpN(1.5, 1.75, e), lz: s.pz, fov: lerpN(40, 34, e), roll: lerpN(0.05, 0.015, e) * side };
    }
    case 'profile': {   // perfil con seguimiento lateral
      const p = at(lerpN(-0.6, 0.7, e), 3.2, 1.5);
      return { ...p, lx: s.px + s.fx * 0.2, ly: s.py + 1.48, lz: s.pz + s.fz * 0.2, fov: 36, roll: 0 };
    }
    case 'reveal': {    // dolly lateral + grúa suave hacia el objetivo
      const k = lerpN(0.3, 0.92, e);
      const fx = lerpN(s.px, s.tx, k), fz = lerpN(s.pz, s.tz, k);
      const ang = lerpN(-0.55, 0.35, e) * side;
      const dx = s.tx - s.px, dz = s.tz - s.pz, len = Math.max(1, Math.hypot(dx, dz));
      const bx = -dx / len, bz = -dz / len;       // hacia atrás respecto al objetivo
      const cs = Math.cos(ang), sn = Math.sin(ang);
      const dist = lerpN(11, 17, eo);
      const ox = (bx * cs - bz * sn) * dist, oz = (bx * sn + bz * cs) * dist;
      return { x: fx + ox, y: s.ty + lerpN(2.6, 6.5, e), z: fz + oz, lx: fx, ly: s.ty + 2.0, lz: fz, fov: lerpN(50, 42, e), roll: 0 };
    }
    default: {          // wide / establishing: grúa descendente amplia
      const dist = lerpN(30, 20, e), h = lerpN(16, 6.5, e);
      const p = at(-dist, lerpN(10, 5, e), h);
      return { ...p, lx: lerpN(s.px, s.tx, 0.25 * e) , ly: s.py + 2.2, lz: lerpN(s.pz, s.tz, 0.25 * e), fov: lerpN(54, 46, e), roll: 0 };
    }
  }
}

/** Elige el plano según el tipo de línea de guion y su posición. */
export function pickShot(line: string, index: number, total: number, prev: ShotKind | null): ShotKind {
  const isHeading = /^[A-ZÁÉÍÓÚÑ ·.\-/0-9]{6,}$/.test(line.trim());
  const isSpeech = /^[^:]{2,48}:\s*«/.test(line);
  let kind: ShotKind;
  if (isHeading || index === 0) kind = 'wide';
  else if (index === total - 1 && !isSpeech) kind = 'reveal';
  else if (isSpeech) kind = (['closeup', 'shoulder', 'lowhero', 'profile'] as ShotKind[])[index % 4];
  else kind = 'reveal';
  if (kind === prev) kind = kind === 'closeup' ? 'shoulder' : kind === 'wide' ? 'reveal' : 'closeup';
  return kind;
}

interface BoxC { x: number; y: number; z: number; w: number; h: number; d: number }
/** Fracción 0..1 del segmento foco→cámara que queda libre de edificios (para que la cámara no atraviese muros). */
export function clearFraction(cols: readonly BoxC[], fx: number, fy: number, fz: number, cx: number, cy: number, cz: number): number {
  const len = Math.hypot(cx - fx, cy - fy, cz - fz);
  if (len < 0.01) return 1;
  const steps = Math.max(10, Math.ceil(len / 0.6));
  for (let i = 1; i <= steps; i++) {
    const k = i / steps, x = fx + (cx - fx) * k, y = fy + (cy - fy) * k, z = fz + (cz - fz) * k;
    for (const c of cols) {
      if (Math.abs(x - c.x) < c.w / 2 + 0.15 && Math.abs(z - c.z) < c.d / 2 + 0.15 && y > c.y - 0.15 && y < c.y + c.h + 0.15) {
        return Math.max(0, ((i - 1) / steps) - 0.35 / len);
      }
    }
  }
  return 1;
}
