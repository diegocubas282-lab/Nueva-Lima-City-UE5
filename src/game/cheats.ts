/** Trucos que se escriben directamente con el teclado. */
export const CHEATS = ['SALUD', 'ARMADURA', 'DINERO', 'REPARAR', 'GUARDAR', 'CARGAR'] as const;
export type Cheat = (typeof CHEATS)[number];

let typed = '';
let lastAt = 0;

/**
 * Registra una tecla. `swallow` indica que se está escribiendo un truco y la
 * tecla no debe ejecutar su función normal (abrir mapa, recargar, etc.).
 */
export function typeCheat(code: string): { cheat?: Cheat; swallow: boolean } {
  const letter = /^Key([A-Z])$/.exec(code)?.[1];
  const now = performance.now();
  if (!letter || now - lastAt > 1500) typed = '';
  if (!letter) return { swallow: false };
  lastAt = now;
  const candidates = [typed + letter, letter];
  typed = candidates.find((c) => CHEATS.some((cheat) => cheat.startsWith(c))) ?? '';
  const cheat = CHEATS.find((c) => c === typed);
  const swallow = typed.length >= 2;
  if (cheat) typed = '';
  return { cheat, swallow };
}
