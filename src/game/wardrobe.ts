import * as THREE from 'three';
import type { PlayerRig } from './models';
import type { BodyMorph, BodyState } from './bodyStats';
import type { VehicleType } from './types';

// ============================================================
// Catálogo, tiendas por nivel, tatuajes, reputación visual y
// CharacterCustomizer (ranuras de malla + deformación corporal).
// ============================================================

export type SlotId =
  | 'hair' | 'facial' | 'torso' | 'legs' | 'shoes'
  | 'cap' | 'glasses' | 'watch' | 'chain' | 'backpack';
export type StoreId = 'barrio' | 'urbano' | 'elegante' | 'barberia' | 'tatuajes';
export type TattooZone = 'chest' | 'back' | 'armL' | 'armR';
export type TattooArt = 'tribal' | 'calavera' | 'alas' | 'rosa' | 'ancla' | 'lima' | 'estrella' | 'cruz' | 'sol' | 'condor' | 'corazon' | 'serpiente';
export type PatternKind = 'stripes' | 'vstripes' | 'plaid' | 'hawaii' | 'camo' | 'andino' | 'cuero';

export interface WardrobeItem {
  id: string;
  slot: SlotId | 'tattoo';
  store: StoreId;
  name: string;
  price: number;
  respect: number;
  appeal: number;
  color?: number;
  color2?: number;
  sleeves?: 'long' | 'short' | 'none';
  hood?: boolean;
  tee?: boolean;   // muestra la camiseta interior bajo la prenda
  bare?: boolean;  // torso desnudo (deja ver tatuajes del pecho y la espalda)
  shorts?: boolean;
  hairStyle?: 'short' | 'buzz' | 'bald' | 'pompadour' | 'long' | 'mohawk' | 'fade' | 'afro' | 'ponytail' | 'undercut' | 'curly' | 'mullet' | 'locks';
  facialStyle?: 'none' | 'goatee' | 'full' | 'mustache' | 'stubble' | 'sideburns';
  pattern?: PatternKind; // estampado (usa color y color2)
  loose?: boolean;       // prenda holgada: no marca pecho/abdomen
  tie?: number;          // corbata (color)
  lapel?: boolean;       // solapas de saco
  zip?: boolean;         // cierre frontal
  shoeStyle?: 'sneaker' | 'boot' | 'high' | 'dress' | 'sandal';
  capStyle?: 'cap' | 'capBack' | 'beanie' | 'chullo' | 'straw' | 'visor';
  glassStyle?: 'shades' | 'aviator' | 'round' | 'sport' | 'none';
  pendant?: boolean;
  shortLen?: number;     // largo del short (0.55 corto · 0.8 bermuda)
  tattooZone?: TattooZone;
  tattooArt?: TattooArt;
}

export const STORES: Record<StoreId, { name: string; tier: string; blurb: string }> = {
  barrio: { name: 'Tienda Doña Mari', tier: 'Básico · Callejero', blurb: 'Ropa económica de barrio' },
  urbano: { name: 'Urban Lima Sport', tier: 'Urbano · Deportivo', blurb: 'Marcas deportivas y streetwear' },
  elegante: { name: 'Elegante Miraflores', tier: 'Lujo · Elegante', blurb: 'Sastrería y relojes de lujo' },
  barberia: { name: 'Barbería El Faro', tier: 'Peluquería', blurb: 'Cortes, barba y tinte' },
  tatuajes: { name: 'Tattoo Inti', tier: 'Estudio de tatuajes', blurb: 'Tinta permanente' },
};

const I = (i: WardrobeItem) => i;
export const CATALOG: WardrobeItem[] = [
  // ---- Torso ----
  I({ id: 'torso_default', loose: true, slot: 'torso', store: 'barrio', name: 'Casaca gris con capucha', price: 0, respect: 1, appeal: 0, color: 0x647078, sleeves: 'long', hood: true, tee: true }),
  I({ id: 'torso_bare', slot: 'torso', store: 'barrio', name: 'Sin polo', price: 0, respect: 0, appeal: 2, bare: true, sleeves: 'none' }),
  I({ id: 'torso_polo_blanco', slot: 'torso', store: 'barrio', name: 'Polo blanco', price: 25, respect: 0, appeal: 1, color: 0xe5e7eb, sleeves: 'short' }),
  I({ id: 'torso_polo_negro', slot: 'torso', store: 'barrio', name: 'Polo negro', price: 25, respect: 1, appeal: 1, color: 0x1f2937, sleeves: 'short' }),
  I({ id: 'torso_tank', slot: 'torso', store: 'barrio', name: 'Camiseta sin mangas', price: 20, respect: 0, appeal: 3, color: 0xdc2626, sleeves: 'none' }),
  I({ id: 'torso_buzo', loose: true, slot: 'torso', store: 'barrio', name: 'Buzo con capucha', price: 60, respect: 2, appeal: 0, color: 0x6b7280, sleeves: 'long', hood: true, tee: true }),
  I({ id: 'torso_polera_dep', slot: 'torso', store: 'urbano', name: 'Polera deportiva', price: 110, respect: 4, appeal: 4, color: 0x2563eb, sleeves: 'short' }),
  I({ id: 'torso_bomber', loose: true, zip: true, slot: 'torso', store: 'urbano', name: 'Casaca bomber', price: 190, respect: 7, appeal: 5, color: 0x15803d, sleeves: 'long', tee: true }),
  I({ id: 'torso_hoodie_neon', loose: true, slot: 'torso', store: 'urbano', name: 'Hoodie neón', price: 150, respect: 5, appeal: 6, color: 0xdb2777, sleeves: 'long', hood: true, tee: true }),
  I({ id: 'torso_camisa', slot: 'torso', store: 'elegante', name: 'Camisa blanca', price: 260, respect: 8, appeal: 9, color: 0xf8fafc, sleeves: 'long' }),
  I({ id: 'torso_saco_negro', loose: true, lapel: true, slot: 'torso', store: 'elegante', name: 'Saco negro', price: 520, respect: 16, appeal: 14, color: 0x111827, sleeves: 'long', tee: true }),
  I({ id: 'torso_saco_azul', loose: true, lapel: true, slot: 'torso', store: 'elegante', name: 'Saco azul marino', price: 480, respect: 14, appeal: 13, color: 0x1e3a8a, sleeves: 'long', tee: true }),
  // ---- Piernas ----
  I({ id: 'legs_default', slot: 'legs', store: 'barrio', name: 'Jean azul', price: 0, respect: 1, appeal: 0, color: 0x34495e }),
  I({ id: 'legs_jean_negro', slot: 'legs', store: 'barrio', name: 'Jean negro', price: 45, respect: 2, appeal: 1, color: 0x111827 }),
  I({ id: 'legs_short', slot: 'legs', store: 'barrio', name: 'Short de playa', price: 30, respect: 0, appeal: 2, color: 0x0ea5e9, shorts: true }),
  I({ id: 'legs_jogger', slot: 'legs', store: 'urbano', name: 'Jogger gris', price: 95, respect: 4, appeal: 3, color: 0x6b7280 }),
  I({ id: 'legs_short_dep', slot: 'legs', store: 'urbano', name: 'Short deportivo', price: 70, respect: 3, appeal: 4, color: 0x16a34a, shorts: true }),
  I({ id: 'legs_cargo', slot: 'legs', store: 'urbano', name: 'Pantalón cargo', price: 120, respect: 5, appeal: 2, color: 0x57534e }),
  I({ id: 'legs_sastre_negro', slot: 'legs', store: 'elegante', name: 'Pantalón de vestir negro', price: 300, respect: 9, appeal: 8, color: 0x0f172a }),
  I({ id: 'legs_sastre_gris', slot: 'legs', store: 'elegante', name: 'Pantalón de vestir gris', price: 280, respect: 8, appeal: 8, color: 0x475569 }),
  // ---- Calzado ----
  I({ id: 'shoes_default', slot: 'shoes', store: 'barrio', name: 'Zapatillas blancas', price: 0, respect: 1, appeal: 0, color: 0xd6d4cc }),
  I({ id: 'shoes_negras', slot: 'shoes', store: 'barrio', name: 'Zapatillas negras', price: 55, respect: 1, appeal: 1, color: 0x111827 }),
  I({ id: 'shoes_rojas', slot: 'shoes', store: 'urbano', name: 'Zapatillas rojas de marca', price: 220, respect: 6, appeal: 5, color: 0xdc2626 }),
  I({ id: 'shoes_botines', slot: 'shoes', store: 'urbano', name: 'Botines', price: 170, respect: 5, appeal: 3, color: 0x78350f }),
  I({ id: 'shoes_zapato_negro', slot: 'shoes', store: 'elegante', name: 'Zapatos negros', price: 340, respect: 9, appeal: 8, color: 0x030712 }),
  I({ id: 'shoes_zapato_marron', slot: 'shoes', store: 'elegante', name: 'Zapatos marrones', price: 320, respect: 8, appeal: 8, color: 0x5b3a1e }),
  // ---- Accesorios ----
  I({ id: 'cap_none', slot: 'cap', store: 'barrio', name: 'Sin gorra', price: 0, respect: 0, appeal: 0 }),
  I({ id: 'cap_negra', slot: 'cap', store: 'barrio', name: 'Gorra negra', price: 35, respect: 2, appeal: 1, color: 0x111827 }),
  I({ id: 'cap_roja', slot: 'cap', store: 'urbano', name: 'Gorra roja de marca', price: 90, respect: 4, appeal: 3, color: 0xdc2626 }),
  I({ id: 'glasses_shades', slot: 'glasses', store: 'barrio', name: 'Lentes oscuros', price: 0, respect: 1, appeal: 1 }),
  I({ id: 'glasses_none', slot: 'glasses', store: 'barrio', name: 'Sin lentes', price: 0, respect: 0, appeal: 0 }),
  I({ id: 'watch_none', slot: 'watch', store: 'barrio', name: 'Sin reloj', price: 0, respect: 0, appeal: 0 }),
  I({ id: 'watch_dep', slot: 'watch', store: 'urbano', name: 'Reloj deportivo', price: 140, respect: 4, appeal: 3, color: 0x111827 }),
  I({ id: 'watch_oro', slot: 'watch', store: 'elegante', name: 'Reloj de oro', price: 900, respect: 15, appeal: 10, color: 0xfacc15 }),
  I({ id: 'chain_none', slot: 'chain', store: 'barrio', name: 'Sin cadena', price: 0, respect: 0, appeal: 0 }),
  I({ id: 'chain_oro', slot: 'chain', store: 'urbano', name: 'Cadena de oro', price: 450, respect: 12, appeal: 7, color: 0xfacc15 }),
  I({ id: 'backpack_default', slot: 'backpack', store: 'barrio', name: 'Mochila', price: 0, respect: 0, appeal: 0 }),
  I({ id: 'backpack_none', slot: 'backpack', store: 'barrio', name: 'Sin mochila', price: 0, respect: 0, appeal: 1 }),
  // ---- Barbería ----
  I({ id: 'hair_short', slot: 'hair', store: 'barberia', name: 'Corte clásico', price: 0, respect: 1, appeal: 1, hairStyle: 'short' }),
  I({ id: 'hair_buzz', slot: 'hair', store: 'barberia', name: 'Rapado (crece con el tiempo)', price: 15, respect: 3, appeal: 2, hairStyle: 'buzz' }),
  I({ id: 'hair_bald', slot: 'hair', store: 'barberia', name: 'Calvo', price: 20, respect: 4, appeal: 0, hairStyle: 'bald' }),
  I({ id: 'hair_pompadour', slot: 'hair', store: 'barberia', name: 'Pompadour', price: 45, respect: 3, appeal: 7, hairStyle: 'pompadour' }),
  I({ id: 'hair_long', slot: 'hair', store: 'barberia', name: 'Cabello largo', price: 40, respect: 1, appeal: 5, hairStyle: 'long' }),
  I({ id: 'hair_mohawk', slot: 'hair', store: 'barberia', name: 'Mohicano', price: 60, respect: 5, appeal: 3, hairStyle: 'mohawk' }),
  I({ id: 'facial_none', slot: 'facial', store: 'barberia', name: 'Afeitado', price: 0, respect: 0, appeal: 1, facialStyle: 'none' }),
  I({ id: 'facial_mustache', slot: 'facial', store: 'barberia', name: 'Bigote', price: 20, respect: 3, appeal: 3, facialStyle: 'mustache' }),
  I({ id: 'facial_goatee', slot: 'facial', store: 'barberia', name: 'Barba de candado', price: 25, respect: 4, appeal: 4, facialStyle: 'goatee' }),
  I({ id: 'facial_full', slot: 'facial', store: 'barberia', name: 'Barba completa (crece)', price: 35, respect: 6, appeal: 5, facialStyle: 'full' }),
  // ---- Tatuajes ----
  I({ id: 'tat_tribal_chest', slot: 'tattoo', store: 'tatuajes', name: 'Tribal · pecho', price: 120, respect: 6, appeal: 4, tattooZone: 'chest', tattooArt: 'tribal' }),
  I({ id: 'tat_estrella_chest', slot: 'tattoo', store: 'tatuajes', name: 'Estrella · pecho', price: 70, respect: 2, appeal: 3, tattooZone: 'chest', tattooArt: 'estrella' }),
  I({ id: 'tat_calavera_back', slot: 'tattoo', store: 'tatuajes', name: 'Calavera · espalda', price: 160, respect: 8, appeal: 3, tattooZone: 'back', tattooArt: 'calavera' }),
  I({ id: 'tat_alas_back', slot: 'tattoo', store: 'tatuajes', name: 'Alas · espalda', price: 200, respect: 6, appeal: 6, tattooZone: 'back', tattooArt: 'alas' }),
  I({ id: 'tat_rosa_armL', slot: 'tattoo', store: 'tatuajes', name: 'Rosa · brazo izquierdo', price: 90, respect: 2, appeal: 5, tattooZone: 'armL', tattooArt: 'rosa' }),
  I({ id: 'tat_lima_armL', slot: 'tattoo', store: 'tatuajes', name: 'LIMA · brazo izquierdo', price: 80, respect: 5, appeal: 2, tattooZone: 'armL', tattooArt: 'lima' }),
  I({ id: 'tat_ancla_armR', slot: 'tattoo', store: 'tatuajes', name: 'Ancla · brazo derecho', price: 85, respect: 4, appeal: 3, tattooZone: 'armR', tattooArt: 'ancla' }),
  I({ id: 'tat_cruz_armR', slot: 'tattoo', store: 'tatuajes', name: 'Cruz · brazo derecho', price: 75, respect: 3, appeal: 2, tattooZone: 'armR', tattooArt: 'cruz' }),

  // ---- Ropa nueva y detallada ----
  I({ id: 'torso_cuadros', slot: 'torso', store: 'barrio', name: 'Camisa a cuadros', price: 55, respect: 2, appeal: 3, color: 0xb91c1c, color2: 0x111827, pattern: 'plaid', sleeves: 'long' }),
  I({ id: 'torso_polo_rayas', slot: 'torso', store: 'barrio', name: 'Polo marinero a rayas', price: 40, respect: 1, appeal: 3, color: 0xf8fafc, color2: 0x1e3a8a, pattern: 'stripes', sleeves: 'short' }),
  I({ id: 'torso_chompa', slot: 'torso', store: 'barrio', name: 'Chompa de alpaca andina', price: 130, respect: 4, appeal: 3, color: 0x7c2d12, color2: 0xfacc15, pattern: 'andino', sleeves: 'long', loose: true }),
  I({ id: 'torso_hawaiana', slot: 'torso', store: 'barrio', name: 'Camisa hawaiana', price: 70, respect: 1, appeal: 5, color: 0x0ea5e9, color2: 0xfde047, pattern: 'hawaii', sleeves: 'short' }),
  I({ id: 'torso_blanquirroja', slot: 'torso', store: 'urbano', name: 'Camiseta de hinchada', price: 85, respect: 3, appeal: 3, color: 0xdc2626, color2: 0xf8fafc, pattern: 'vstripes', sleeves: 'short' }),
  I({ id: 'torso_gym_tank', slot: 'torso', store: 'urbano', name: 'Musculosa gym negra', price: 45, respect: 2, appeal: 6, color: 0x111827, sleeves: 'none' }),
  I({ id: 'torso_gym_neon', slot: 'torso', store: 'urbano', name: 'Musculosa neón', price: 55, respect: 2, appeal: 7, color: 0x84cc16, sleeves: 'none' }),
  I({ id: 'torso_camo', slot: 'torso', store: 'urbano', name: 'Polo camuflado', price: 100, respect: 5, appeal: 3, color: 0x3f6212, color2: 0x1c1917, pattern: 'camo', sleeves: 'short' }),
  I({ id: 'torso_cuero', slot: 'torso', store: 'urbano', name: 'Casaca de cuero', price: 340, respect: 11, appeal: 9, color: 0x1c1917, pattern: 'cuero', sleeves: 'long', tee: true, loose: true, zip: true }),
  I({ id: 'torso_puffer', slot: 'torso', store: 'urbano', name: 'Chaleco puffer', price: 160, respect: 5, appeal: 4, color: 0xf97316, sleeves: 'none', tee: true, loose: true, zip: true }),
  I({ id: 'torso_camisa_celeste', slot: 'torso', store: 'elegante', name: 'Camisa celeste con corbata', price: 300, respect: 10, appeal: 10, color: 0x93c5fd, sleeves: 'long', tie: 0x7f1d1d }),
  I({ id: 'torso_terno_guinda', slot: 'torso', store: 'elegante', name: 'Terno guinda', price: 640, respect: 18, appeal: 15, color: 0x7f1d1d, sleeves: 'long', tee: true, lapel: true, tie: 0xf8fafc, loose: true }),
  I({ id: 'torso_terno_cuadros', slot: 'torso', store: 'elegante', name: 'Saco gris de cuadros', price: 580, respect: 17, appeal: 14, color: 0x9ca3af, color2: 0x374151, pattern: 'plaid', sleeves: 'long', tee: true, lapel: true, loose: true }),
  I({ id: 'torso_terno_negro_corbata', slot: 'torso', store: 'elegante', name: 'Terno negro con corbata', price: 700, respect: 20, appeal: 16, color: 0x0b0f19, sleeves: 'long', tee: true, lapel: true, tie: 0xdc2626, loose: true }),

  I({ id: 'legs_jean_claro', slot: 'legs', store: 'barrio', name: 'Jean desgastado claro', price: 50, respect: 2, appeal: 2, color: 0x6b8cae }),
  I({ id: 'legs_bermuda', slot: 'legs', store: 'barrio', name: 'Bermuda jean', price: 40, respect: 1, appeal: 2, color: 0x4b6584, shorts: true, shortLen: 0.8 }),
  I({ id: 'legs_buzo', slot: 'legs', store: 'barrio', name: 'Pantalón de buzo', price: 55, respect: 2, appeal: 1, color: 0x1f2937 }),
  I({ id: 'legs_camo', slot: 'legs', store: 'urbano', name: 'Pantalón camuflado', price: 130, respect: 6, appeal: 3, color: 0x3f6212, color2: 0x1c1917, pattern: 'camo' }),
  I({ id: 'legs_cuero', slot: 'legs', store: 'urbano', name: 'Pantalón de cuero', price: 260, respect: 8, appeal: 7, color: 0x1c1917, pattern: 'cuero' }),
  I({ id: 'legs_boxeo', slot: 'legs', store: 'urbano', name: 'Short de boxeo', price: 80, respect: 4, appeal: 5, color: 0xdc2626, shorts: true, shortLen: 0.62 }),
  I({ id: 'legs_beige', slot: 'legs', store: 'elegante', name: 'Pantalón de vestir beige', price: 290, respect: 8, appeal: 8, color: 0xd6c7a1 }),
  I({ id: 'legs_terno_guinda', slot: 'legs', store: 'elegante', name: 'Pantalón guinda de terno', price: 300, respect: 9, appeal: 8, color: 0x7f1d1d }),

  I({ id: 'shoes_sandalias', slot: 'shoes', store: 'barrio', name: 'Sandalias', price: 25, respect: 0, appeal: 1, color: 0x92400e, shoeStyle: 'sandal' }),
  I({ id: 'shoes_botas', slot: 'shoes', store: 'urbano', name: 'Botas de cuero', price: 280, respect: 8, appeal: 6, color: 0x44301f, shoeStyle: 'boot' }),
  I({ id: 'shoes_altas', slot: 'shoes', store: 'urbano', name: 'Zapatillas altas blancas', price: 240, respect: 6, appeal: 6, color: 0xf8fafc, shoeStyle: 'high' }),
  I({ id: 'shoes_neon', slot: 'shoes', store: 'urbano', name: 'Zapatillas neón', price: 210, respect: 5, appeal: 6, color: 0x22d3ee, shoeStyle: 'sneaker' }),
  I({ id: 'shoes_mocasin', slot: 'shoes', store: 'elegante', name: 'Zapatos de charol', price: 420, respect: 11, appeal: 10, color: 0x0a0a0a, shoeStyle: 'dress' }),

  I({ id: 'cap_reves', slot: 'cap', store: 'barrio', name: 'Gorra al revés', price: 40, respect: 2, appeal: 3, color: 0x2563eb, capStyle: 'capBack' }),
  I({ id: 'cap_beanie', slot: 'cap', store: 'barrio', name: 'Gorro beanie', price: 30, respect: 1, appeal: 2, color: 0x4b5563, capStyle: 'beanie' }),
  I({ id: 'cap_chullo', slot: 'cap', store: 'barrio', name: 'Chullo andino', price: 60, respect: 3, appeal: 3, color: 0xdc2626, color2: 0xfacc15, capStyle: 'chullo' }),
  I({ id: 'cap_visera', slot: 'cap', store: 'urbano', name: 'Visera deportiva', price: 50, respect: 2, appeal: 3, color: 0xf8fafc, capStyle: 'visor' }),
  I({ id: 'cap_sombrero', slot: 'cap', store: 'elegante', name: 'Sombrero de paja fino', price: 220, respect: 8, appeal: 8, color: 0xe7d29a, capStyle: 'straw' }),

  I({ id: 'glasses_aviador', slot: 'glasses', store: 'urbano', name: 'Lentes aviador', price: 120, respect: 5, appeal: 6, glassStyle: 'aviator' }),
  I({ id: 'glasses_sport', slot: 'glasses', store: 'urbano', name: 'Lentes deportivos', price: 150, respect: 5, appeal: 5, glassStyle: 'sport' }),
  I({ id: 'glasses_redondos', slot: 'glasses', store: 'elegante', name: 'Lentes redondos de oro', price: 380, respect: 9, appeal: 9, glassStyle: 'round' }),

  I({ id: 'chain_plata', slot: 'chain', store: 'urbano', name: 'Cadena de plata', price: 180, respect: 6, appeal: 4, color: 0xd1d5db }),
  I({ id: 'chain_dije', slot: 'chain', store: 'elegante', name: 'Cadena de oro con dije', price: 780, respect: 16, appeal: 10, color: 0xfacc15, pendant: true }),
  I({ id: 'watch_plata', slot: 'watch', store: 'elegante', name: 'Reloj de acero', price: 460, respect: 9, appeal: 6, color: 0xd1d5db }),
  I({ id: 'backpack_roja', slot: 'backpack', store: 'urbano', name: 'Mochila roja', price: 90, respect: 2, appeal: 2, color: 0xb91c1c }),
  I({ id: 'backpack_azul', slot: 'backpack', store: 'barrio', name: 'Mochila azul', price: 45, respect: 1, appeal: 1, color: 0x1d4ed8 }),

  I({ id: 'hair_fade', slot: 'hair', store: 'barberia', name: 'Fade (degradado)', price: 40, respect: 4, appeal: 7, hairStyle: 'fade' }),
  I({ id: 'hair_undercut', slot: 'hair', store: 'barberia', name: 'Undercut peinado atrás', price: 55, respect: 4, appeal: 8, hairStyle: 'undercut' }),
  I({ id: 'hair_afro', slot: 'hair', store: 'barberia', name: 'Afro', price: 50, respect: 3, appeal: 6, hairStyle: 'afro' }),
  I({ id: 'hair_curly', slot: 'hair', store: 'barberia', name: 'Rizos', price: 45, respect: 2, appeal: 6, hairStyle: 'curly' }),
  I({ id: 'hair_ponytail', slot: 'hair', store: 'barberia', name: 'Cola de caballo', price: 40, respect: 2, appeal: 5, hairStyle: 'ponytail' }),
  I({ id: 'hair_mullet', slot: 'hair', store: 'barberia', name: 'Mullet', price: 45, respect: 2, appeal: 4, hairStyle: 'mullet' }),
  I({ id: 'hair_locks', slot: 'hair', store: 'barberia', name: 'Rastas', price: 80, respect: 4, appeal: 6, hairStyle: 'locks' }),
  I({ id: 'facial_stubble', slot: 'facial', store: 'barberia', name: 'Barba de 3 días', price: 15, respect: 3, appeal: 6, facialStyle: 'stubble' }),
  I({ id: 'facial_patillas', slot: 'facial', store: 'barberia', name: 'Patillas y bigote', price: 30, respect: 4, appeal: 4, facialStyle: 'sideburns' }),

  I({ id: 'tat_sol_chest', slot: 'tattoo', store: 'tatuajes', name: 'Sol Inti · pecho', price: 140, respect: 6, appeal: 5, tattooZone: 'chest', tattooArt: 'sol' }),
  I({ id: 'tat_condor_back', slot: 'tattoo', store: 'tatuajes', name: 'Cóndor · espalda', price: 220, respect: 9, appeal: 5, tattooZone: 'back', tattooArt: 'condor' }),
  I({ id: 'tat_corazon_armL', slot: 'tattoo', store: 'tatuajes', name: 'Corazón · brazo izquierdo', price: 70, respect: 1, appeal: 5, tattooZone: 'armL', tattooArt: 'corazon' }),
  I({ id: 'tat_serpiente_armR', slot: 'tattoo', store: 'tatuajes', name: 'Serpiente · brazo derecho', price: 110, respect: 6, appeal: 4, tattooZone: 'armR', tattooArt: 'serpiente' }),
];
export const ITEMS_BY_ID: Record<string, WardrobeItem> = Object.fromEntries(CATALOG.map((i) => [i.id, i]));

export const DEFAULT_EQUIPPED: Record<SlotId, string> = {
  hair: 'hair_short', facial: 'facial_none', torso: 'torso_default', legs: 'legs_default', shoes: 'shoes_default',
  cap: 'cap_none', glasses: 'glasses_shades', watch: 'watch_none', chain: 'chain_none', backpack: 'backpack_default',
};
export const HAIR_COLORS = [0x181512, 0x4a2f1b, 0x8b5a2b, 0xd4b06a, 0xb91c1c, 0x6d28d9, 0xe5e7eb];

// ---------------- Reputación visual ----------------
const VEHICLE_REP: Partial<Record<VehicleType, [number, number]>> = {
  sports: [14, 16], moto: [10, 12], police: [8, 2], taxi: [0, 1], combi: [-3, -2],
  metropolitano: [-6, -6], delivery: [-4, -3], mototaxi: [-2, 0],
};

export interface Reputation { respect: number; sexAppeal: number }

/** respect / sexAppeal (0..100) = base + prendas + tatuajes + peinado + músculo/grasa + vehículo. */
export function computeReputation(
  equippedIds: string[], tattooIds: string[], body: BodyState, vehicle: VehicleType | null
): Reputation {
  let respect = 10;
  let appeal = 10;
  for (const id of [...equippedIds, ...tattooIds]) {
    const it = ITEMS_BY_ID[id];
    if (it) { respect += it.respect; appeal += it.appeal; }
  }
  // Músculo: respeto lineal; atractivo con pico alrededor de 65 (ni flaco ni exagerado).
  respect += (body.muscle / 100) * 22;
  appeal += 16 - Math.abs(body.muscle - 65) * 0.32;
  // Grasa: penaliza a partir de 45 %.
  const overweight = Math.max(0, body.fat - 45);
  respect -= overweight * 0.18;
  appeal -= overweight * 0.55;
  if (vehicle) {
    const [r, a] = VEHICLE_REP[vehicle] ?? [0, 0];
    respect += r;
    appeal += a;
  }
  const clamp = (v: number) => Math.round(Math.min(100, Math.max(0, v)));
  return { respect: clamp(respect), sexAppeal: clamp(appeal) };
}

// ---------------- Tatuajes dinámicos (decals en canvas) ----------------
function drawTattooArt(ctx: CanvasRenderingContext2D, art: TattooArt, w: number, h: number) {
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.strokeStyle = 'rgba(18,24,58,0.92)';
  ctx.fillStyle = 'rgba(18,24,58,0.92)';
  ctx.lineWidth = w * 0.045;
  ctx.lineCap = 'round';
  const s = Math.min(w, h) * 0.38;
  switch (art) {
    case 'tribal':
      ctx.lineWidth = w * 0.07;
      for (let k = -1; k <= 1; k += 2) {
        ctx.beginPath();
        ctx.moveTo(k * s * 0.15, -s);
        ctx.bezierCurveTo(k * s * 1.1, -s * 0.7, k * s * 0.2, -s * 0.1, k * s * 0.9, s * 0.4);
        ctx.bezierCurveTo(k * s * 0.5, s * 0.5, k * s * 0.4, s * 0.8, k * s * 0.1, s);
        ctx.stroke();
        ctx.beginPath(); ctx.arc(k * s * 0.55, -s * 0.35, s * 0.1, 0, Math.PI * 2); ctx.fill();
      }
      break;
    case 'calavera':
      ctx.beginPath(); ctx.ellipse(0, -s * 0.15, s * 0.7, s * 0.75, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillRect(-s * 0.35, -s * 0.3, s * 0.25, s * 0.28);
      ctx.fillRect(s * 0.1, -s * 0.3, s * 0.25, s * 0.28);
      ctx.beginPath(); ctx.moveTo(-s * 0.4, s * 0.55); ctx.lineTo(s * 0.4, s * 0.55); ctx.stroke();
      for (let t = -2; t <= 2; t++) { ctx.beginPath(); ctx.moveTo(t * s * 0.16, s * 0.45); ctx.lineTo(t * s * 0.16, s * 0.7); ctx.stroke(); }
      break;
    case 'alas':
      for (let k = -1; k <= 1; k += 2) {
        for (let r = 0; r < 4; r++) {
          ctx.beginPath();
          ctx.moveTo(k * s * 0.1, -s * 0.2 + r * s * 0.18);
          ctx.quadraticCurveTo(k * s * 1.0, -s * 0.9 + r * s * 0.35, k * s * (1.05 - r * 0.12), s * 0.1 + r * s * 0.22);
          ctx.stroke();
        }
      }
      break;
    case 'rosa':
      for (let r = 1; r <= 4; r++) { ctx.beginPath(); ctx.arc(0, -s * 0.2, s * 0.17 * r, r * 0.9, r * 0.9 + 4.6); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(0, s * 0.45); ctx.lineTo(0, s * 1.0); ctx.stroke();
      break;
    case 'ancla':
      ctx.beginPath(); ctx.arc(0, -s * 0.7, s * 0.16, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -s * 0.55); ctx.lineTo(0, s * 0.8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-s * 0.45, -s * 0.25); ctx.lineTo(s * 0.45, -s * 0.25); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, s * 0.25, s * 0.6, 0.1, Math.PI - 0.1); ctx.stroke();
      break;
    case 'lima':
      ctx.font = `bold ${Math.round(h * 0.34)}px sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('LIMA', 0, 0);
      break;
    case 'estrella': {
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const rad = k % 2 === 0 ? s : s * 0.45;
        const ang = -Math.PI / 2 + (k * Math.PI) / 5;
        ctx[k === 0 ? 'moveTo' : 'lineTo'](Math.cos(ang) * rad, Math.sin(ang) * rad);
      }
      ctx.closePath(); ctx.fill();
      break;
    }
    case 'sol':
      ctx.beginPath(); ctx.arc(0, 0, s * 0.38, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, s * 0.16, 0, Math.PI * 2); ctx.fill();
      for (let k = 0; k < 12; k++) {
        const a = (k * Math.PI) / 6;
        ctx.beginPath(); ctx.moveTo(Math.cos(a) * s * 0.5, Math.sin(a) * s * 0.5); ctx.lineTo(Math.cos(a) * s * (k % 2 ? 0.78 : 1.0), Math.sin(a) * s * (k % 2 ? 0.78 : 1.0)); ctx.stroke();
      }
      break;
    case 'condor':
      for (let k = -1; k <= 1; k += 2) {
        for (let r = 0; r < 5; r++) {
          ctx.beginPath();
          ctx.moveTo(k * s * 0.08, -s * 0.1 + r * s * 0.07);
          ctx.quadraticCurveTo(k * s * 0.7, -s * 0.75 + r * s * 0.12, k * s * (1.15 - r * 0.1), -s * 0.2 + r * s * 0.2);
          ctx.stroke();
        }
      }
      ctx.beginPath(); ctx.ellipse(0, s * 0.1, s * 0.12, s * 0.45, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(0, -s * 0.5, s * 0.11, 0, Math.PI * 2); ctx.fill();
      break;
    case 'corazon':
      ctx.beginPath();
      ctx.moveTo(0, s * 0.7);
      ctx.bezierCurveTo(-s * 1.2, -s * 0.1, -s * 0.5, -s * 0.9, 0, -s * 0.3);
      ctx.bezierCurveTo(s * 0.5, -s * 0.9, s * 1.2, -s * 0.1, 0, s * 0.7);
      ctx.closePath(); ctx.stroke();
      break;
    case 'serpiente':
      ctx.lineWidth = w * 0.07;
      ctx.beginPath();
      for (let t = 0; t <= 1; t += 0.05) {
        const y = -s + t * s * 2;
        const x = Math.sin(t * Math.PI * 3) * s * 0.4;
        t === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.beginPath(); ctx.arc(Math.sin(Math.PI * 3) * s * 0.4, s, s * 0.12, 0, Math.PI * 2); ctx.fill();
      break;
    case 'cruz':
      ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(0, s); ctx.moveTo(-s * 0.55, -s * 0.35); ctx.lineTo(s * 0.55, -s * 0.35); ctx.stroke();
      break;
  }
  ctx.restore();
}

const patternCache = new Map<string, THREE.CanvasTexture>();
const hex6 = (n: number) => '#' + n.toString(16).padStart(6, '0');
/** Textura de estampado en lienzo (128 px) repetible: telas con cuadros, rayas, camuflado, etc. */
function patternTexture(kind: PatternKind, c1: number, c2: number): THREE.CanvasTexture {
  const key = `${kind}_${c1}_${c2}`;
  const hit = patternCache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = hex6(c1); g.fillRect(0, 0, 128, 128);
  g.fillStyle = hex6(c2); g.strokeStyle = hex6(c2);
  switch (kind) {
    case 'stripes': for (let y = 0; y < 128; y += 32) g.fillRect(0, y + 8, 128, 14); break;
    case 'vstripes': for (let x = 0; x < 128; x += 32) g.fillRect(x + 8, 0, 14, 128); break;
    case 'plaid':
      g.globalAlpha = 0.55; for (const p of [16, 80]) { g.fillRect(p, 0, 22, 128); g.fillRect(0, p, 128, 22); }
      g.globalAlpha = 1; g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(60, 0, 3, 128); g.fillRect(0, 60, 128, 3);
      break;
    case 'hawaii': {
      const cols = ['#f472b6', '#fde047', '#ffffff', '#fb923c'];
      for (let i = 0; i < 9; i++) {
        const x = (i * 47) % 128, y = (i * 29 + 10) % 128;
        g.fillStyle = cols[i % 4];
        for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(x + Math.cos(k * 1.256) * 8, y + Math.sin(k * 1.256) * 8, 6, 4, k * 1.256, 0, 6.3); g.fill(); }
        g.fillStyle = '#16a34a'; g.beginPath(); g.ellipse(x + 14, y + 14, 8, 3, 0.8, 0, 6.3); g.fill();
      }
      break;
    }
    case 'camo':
      for (let i = 0; i < 16; i++) { g.beginPath(); g.ellipse((i * 53) % 128, (i * 37) % 128, 18 + (i % 3) * 6, 10 + (i % 4) * 3, i, 0, 6.3); g.fill(); }
      g.fillStyle = '#78716c'; for (let i = 0; i < 8; i++) { g.beginPath(); g.ellipse((i * 71 + 20) % 128, (i * 43 + 5) % 128, 11, 7, i * 2, 0, 6.3); g.fill(); }
      break;
    case 'andino':
      g.lineWidth = 6;
      for (let row = 0; row < 4; row++) {
        g.beginPath();
        for (let x = 0; x <= 128; x += 16) { const y = row * 32 + 16 + (x / 16 % 2 ? 8 : -8); x === 0 ? g.moveTo(x, y) : g.lineTo(x, y); }
        g.stroke();
      }
      g.fillStyle = '#f8fafc'; for (let x = 8; x < 128; x += 32) g.fillRect(x, 60, 8, 8);
      break;
    case 'cuero':
      g.fillStyle = 'rgba(255,255,255,0.07)';
      for (let i = 0; i < 60; i++) g.fillRect((i * 37) % 128, (i * 59) % 128, 8, 2);
      break;
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3.2, 3.2);
  t.anisotropy = 4;
  patternCache.set(key, t);
  return t;
}

export interface WardrobeSave {
  v: 1;
  equipped: Record<SlotId, string>;
  tattoos: string[];
  owned: string[];
  hairColor: number;
  hairGrowth: number;
  facialGrowth: number;
}

const GROWTH_SECONDS = 900; // 15 min de juego para el crecimiento completo

export class CharacterCustomizer {
  equipped: Record<SlotId, string> = { ...DEFAULT_EQUIPPED };
  tattoos: string[] = [];
  owned = new Set<string>(CATALOG.filter((i) => i.price === 0).map((i) => i.id));
  hairColor = 0x181512;
  hairGrowth = 1;
  facialGrowth = 1;

  private previewBackup: { equipped: Record<SlotId, string>; tattoos: string[] } | null = null;
  private rig: PlayerRig;
  private skinMat: THREE.MeshStandardMaterial;
  private jacketMat: THREE.MeshStandardMaterial;
  private baseHair: THREE.Mesh[] = [];
  private baseShades: THREE.Mesh[] = [];
  private tee: THREE.Mesh | null = null;
  private belt: THREE.Mesh | null = null;
  private hood: THREE.Mesh | null = null;
  private backpack: THREE.Mesh[] = [];
  private sleeves: THREE.Mesh[] = [];   // [izq manga, izq hombro, der manga, der hombro]
  private skinArms: THREE.Mesh[] = [];  // brazos de piel que aparecen sin manga
  private legMeshes: THREE.Mesh[] = [];
  private skinLowerLegs: THREE.Mesh[] = [];
  private shoeMeshes: THREE.Mesh[] = [];
  private belly: THREE.Mesh;
  private cap = new THREE.Group();
  private chain: THREE.Mesh;
  private watch: THREE.Mesh;
  private beard = new THREE.Group();
  private hairExtra = new THREE.Group();
  private tattooCanvases: Record<TattooZone, HTMLCanvasElement>;
  private tattooTex: Record<TattooZone, THREE.CanvasTexture>;
  private tattooMeshes: Record<TattooZone, THREE.Mesh>;
  private morph: BodyMorph = { chest: 1, depth: 1, arm: 1, leg: 1, belly: 0, shoulder: 1, muscle: 0.25, lean: 0.6 };
  private capMat2 = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.9 });
  private stubbleMat: THREE.MeshStandardMaterial;
  private glassGroup = new THREE.Group();
  private details = new THREE.Group();
  private detailMats = { tie: new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.5 }), lapel: new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.7 }) };
  private shafts: THREE.Mesh[] = [];
  private muscles!: {
    pecs: THREE.Mesh[]; abs: THREE.Mesh[]; lats: THREE.Mesh[]; traps: THREE.Mesh[];
    delt: THREE.Mesh[]; bicep: THREE.Mesh[]; tricep: THREE.Mesh[]; fore: THREE.Mesh[];
    quad: THREE.Mesh[]; calf: THREE.Mesh[];
  };

  constructor(rig: PlayerRig) {
    this.rig = rig;
    this.skinMat = rig.skinMaterial;
    this.jacketMat = rig.outfitMaterials.jacket;
    this.discover();

    const body = rig.bodyPivot;
    this.belly = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 14), this.skinMat);
    this.belly.position.set(0, 0.98, 0.1);
    this.belly.visible = false;
    body.add(this.belly);

    this.buildGlasses(rig);
    this.buildDetails(rig);
    this.buildMuscles(rig);
    // accesorios: gorras y sombreros (cada estilo es un grupo; se muestra solo el equipado)
    const capMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.8 });
    const capMat2 = this.capMat2;
    const named = (n: string) => { const g = new THREE.Group(); g.name = n; this.cap.add(g); return g; };
    const hemi = (r: number, mat: THREE.Material) => new THREE.Mesh(new THREE.SphereGeometry(r, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), mat);
    const ring = (r: number, t: number, mat: THREE.Material, y: number) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, t, 8, 24), mat); m.rotation.x = Math.PI / 2; m.position.y = y; return m; };
    const halfBrim = (len: number) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.012, 20, 1, false, -Math.PI / 2, Math.PI), capMat); b.scale.set(1, 1, len); b.position.set(0, 0.215, 0.1); return b; };
    const gCap = named('c-cap');
    const dome = hemi(0.152, capMat); dome.position.set(0, 0.215, 0);
    gCap.add(dome, halfBrim(1.25), ring(0.15, 0.006, capMat2, 0.222));
    const gBeanie = named('c-beanie');
    const bDome = hemi(0.158, capMat); bDome.scale.y = 1.15; bDome.position.set(0, 0.2, 0);
    gBeanie.add(bDome, ring(0.152, 0.02, capMat, 0.205));
    const gChullo = named('c-chullo');
    const cDome = hemi(0.158, capMat); cDome.scale.y = 1.25; cDome.position.set(0, 0.2, 0);
    gChullo.add(cDome, ring(0.152, 0.018, capMat2, 0.205), ring(0.14, 0.012, capMat2, 0.25), ring(0.1, 0.01, capMat2, 0.29));
    for (const sd of [-1, 1]) {
      const flap = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.13, 4, 8), capMat);
      flap.position.set(sd * 0.135, 0.1, 0.02); flap.rotation.z = sd * -0.12; gChullo.add(flap);
      const tas = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), capMat2); tas.position.set(sd * 0.14, -0.0, 0.02); gChullo.add(tas);
    }
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), capMat2); pom.position.set(0, 0.39, 0); gChullo.add(pom);
    const gStraw = named('c-straw');
    const sDome = hemi(0.145, capMat); sDome.position.set(0, 0.21, 0);
    const sBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.01, 28), capMat); sBrim.position.set(0, 0.215, 0);
    gStraw.add(sDome, sBrim, ring(0.147, 0.012, new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.6 }), 0.235));
    const gVisor = named('c-visor');
    gVisor.add(halfBrim(1.35), ring(0.148, 0.012, capMat, 0.232));
    this.cap.userData.mat = capMat;
    this.cap.visible = false;
    rig.headGroup.add(this.cap);

    this.chain = new THREE.Mesh(
      new THREE.TorusGeometry(0.12, 0.009, 8, 24),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.9, roughness: 0.25 })
    );
    this.chain.position.set(0, 1.37, 0.04);
    this.chain.rotation.x = Math.PI / 2 + 0.35;
    this.chain.visible = false;
    const dije = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.9, roughness: 0.2 }));
    dije.position.set(0, 0.12, 0.004); dije.name = 'pendant';
    this.chain.add(dije);
    body.add(this.chain);

    this.watch = new THREE.Mesh(
      new THREE.CylinderGeometry(0.064, 0.064, 0.035, 16),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.3 })
    );
    this.watch.position.set(0, -0.5, 0);
    this.watch.visible = false;
    rig.leftArmPivot.add(this.watch);

    // barba y extras de peinado
    const hairMat = rig.hairMaterial;
    const full = new THREE.Mesh(new THREE.SphereGeometry(0.118, 16, 12), hairMat);
    full.scale.set(0.98, 0.58, 0.9); full.position.set(0, 0.105, 0.04); full.name = 'beard-full';
    const goatee = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), hairMat);
    goatee.scale.set(1, 1.2, 0.8); goatee.position.set(0, 0.075, 0.118); goatee.name = 'beard-goatee';
    const mustache = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.07, 3, 8), hairMat);
    mustache.rotation.z = Math.PI / 2; mustache.position.set(0, 0.112, 0.133); mustache.name = 'beard-mustache';
    this.stubbleMat = hairMat.clone();
    this.stubbleMat.transparent = true; this.stubbleMat.opacity = 0.42; this.stubbleMat.depthWrite = false;
    const stubble = new THREE.Mesh(new THREE.SphereGeometry(0.121, 16, 12), this.stubbleMat);
    stubble.scale.set(0.99, 0.6, 0.93); stubble.position.set(0, 0.1, 0.035); stubble.name = 'beard-stubble';
    const sb = new THREE.Group(); sb.name = 'beard-sideburns';
    for (const sd of [-1, 1]) {
      const burn = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.1, 3, 8), hairMat);
      burn.position.set(sd * 0.122, 0.135, 0.035); sb.add(burn);
    }
    const mu2 = mustache.clone(); mu2.name = 'mu'; sb.add(mu2);
    this.beard.add(full, goatee, mustache, stubble, sb);
    rig.headGroup.add(this.beard);

    const pomp = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), hairMat);
    pomp.scale.set(1.15, 0.6, 1.5); pomp.position.set(0, 0.31, 0.04); pomp.name = 'hair-pompadour';
    const longBack = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), hairMat);
    longBack.scale.set(1.0, 1.7, 0.6); longBack.position.set(0, 0.1, -0.1); longBack.name = 'hair-long';
    const mohawk = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.11, 0.27), hairMat);
    mohawk.position.set(0, 0.33, -0.01); mohawk.name = 'hair-mohawk';
    const grp = (name: string) => { const g = new THREE.Group(); g.name = name; this.hairExtra.add(g); return g; };
    const fade = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), hairMat);
    fade.scale.set(1.05, 0.5, 1.3); fade.position.set(0, 0.305, 0.0); fade.name = 'hair-fade';
    const afro = new THREE.Mesh(new THREE.SphereGeometry(0.19, 18, 14), hairMat);
    afro.scale.set(1.02, 0.95, 1.03); afro.position.set(0, 0.25, -0.015); afro.name = 'hair-afro';
    const under = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), hairMat);
    under.scale.set(0.98, 0.5, 1.4); under.position.set(0, 0.315, -0.02); under.rotation.x = -0.22; under.name = 'hair-undercut';
    const pony = grp('hair-pony');
    const tie = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.6 }));
    tie.position.set(0, 0.22, -0.14);
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.17, 4, 10), hairMat);
    tail.position.set(0, 0.12, -0.19); tail.rotation.x = 0.18;
    pony.add(tie, tail);
    const curly = grp('hair-curly');
    for (let i = 0; i < 13; i++) {
      const th = (i / 13) * Math.PI * 2, ph = 0.35 + (i % 3) * 0.28;
      const curl = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), hairMat);
      curl.position.set(Math.sin(th) * Math.sin(ph) * 0.15, 0.165 + Math.cos(ph) * 0.15, Math.cos(th) * Math.sin(ph) * 0.14 - 0.005);
      curly.add(curl);
    }
    const mullet = grp('hair-mullet');
    const mBack = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), hairMat);
    mBack.scale.set(1.15, 1.6, 0.6); mBack.position.set(0, 0.08, -0.118);
    mullet.add(mBack);
    for (const sd of [-1, 1]) { const tuft = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.07, 3, 8), hairMat); tuft.position.set(sd * 0.125, 0.12, 0.0); mullet.add(tuft); }
    const locks = grp('hair-locks');
    for (let i = 0; i < 14; i++) {
      const th = ((55 + (250 * i) / 13) * Math.PI) / 180;
      const lock = new THREE.Mesh(new THREE.CapsuleGeometry(0.017, 0.2, 3, 8), hairMat);
      lock.position.set(Math.sin(th) * 0.135, 0.12 + (i % 2) * 0.03, Math.cos(th) * 0.125);
      lock.rotation.z = Math.sin(th) * 0.12; lock.rotation.x = -Math.cos(th) * 0.12;
      locks.add(lock);
    }
    this.hairExtra.add(pomp, longBack, mohawk, fade, afro, under);
    rig.headGroup.add(this.hairExtra);

    // tatuajes: un lienzo transparente por zona
    const mk = (): [HTMLCanvasElement, THREE.CanvasTexture] => {
      const c = document.createElement('canvas');
      c.width = 128; c.height = 128;
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return [c, t];
    };
    const zones: TattooZone[] = ['chest', 'back', 'armL', 'armR'];
    this.tattooCanvases = {} as Record<TattooZone, HTMLCanvasElement>;
    this.tattooTex = {} as Record<TattooZone, THREE.CanvasTexture>;
    this.tattooMeshes = {} as Record<TattooZone, THREE.Mesh>;
    for (const z of zones) {
      const [c, t] = mk();
      this.tattooCanvases[z] = c; this.tattooTex[z] = t;
      const mat = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide });
      let mesh: THREE.Mesh;
      if (z === 'chest' || z === 'back') {
        mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), mat);
        mesh.position.set(0, 1.2, z === 'chest' ? 0.134 : -0.134);
        if (z === 'back') mesh.rotation.y = Math.PI;
        body.add(mesh);
      } else {
        mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.0575, 0.0575, 0.2, 16, 1, true), mat);
        mesh.position.set(0, -0.37, 0);
        (z === 'armL' ? rig.leftArmPivot : rig.rightArmPivot).add(mesh);
      }
      mesh.visible = false;
      this.tattooMeshes[z] = mesh;
    }
    this.apply();
  }

  /** Localiza las mallas base del rig para poder ocultarlas/cambiarlas (oclusión de malla). */
  private discover() {
    const rig = this.rig;
    rig.headGroup.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      if (m.material === rig.hairMaterial) this.baseHair.push(m);
      const mat = m.material as THREE.MeshStandardMaterial;
      if (mat.metalness > 0.7 && mat.color && mat.color.getHex() === 0x0f172a) this.baseShades.push(m);
    });
    for (const o of rig.bodyPivot.children) {
      const m = o as THREE.Mesh;
      if (!m.isMesh) continue;
      const mat = m.material as THREE.MeshStandardMaterial;
      const hex = mat.color?.getHex();
      if (hex === 0x252b30) this.tee = m;
      else if (hex === 0x090d16) this.belt = m;
      else if (hex === 0x26343a) this.backpack.push(m);
      else if (m.geometry instanceof THREE.TorusGeometry && m.material === this.jacketMat) this.hood = m;
    }
    for (const pivot of [rig.leftArmPivot, rig.rightArmPivot]) {
      const ms = pivot.children.filter((c): c is THREE.Mesh => (c as THREE.Mesh).isMesh && (c as THREE.Mesh).material === this.jacketMat);
      // orden de creación: hombro (esfera) y manga (cápsula)
      this.sleeves.push(ms[1], ms[0]);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.18, 6, 12), this.skinMat);
      upper.position.y = -0.13; upper.visible = false;
      const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.078, 16, 12), this.skinMat);
      shoulder.visible = false;
      pivot.add(upper, shoulder);
      this.skinArms.push(upper, shoulder);
    }
    for (const pivot of [rig.leftLegPivot, rig.rightLegPivot]) {
      for (const c of pivot.children) {
        const m = c as THREE.Mesh;
        if (!m.isMesh) continue;
        if (m.material === rig.outfitMaterials.pants) this.legMeshes.push(m);
        if (m.material === rig.outfitMaterials.shoes) this.shoeMeshes.push(m);
      }
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.093, 0.1, 0.2, 14), rig.outfitMaterials.shoes);
      shaft.position.set(0, -0.62, 0); shaft.visible = false;
      pivot.add(shaft);
      this.shafts.push(shaft);
      const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.28, 6, 12), this.skinMat);
      lower.position.y = -0.5; lower.visible = false;
      pivot.add(lower);
      this.skinLowerLegs.push(lower);
    }
  }

  private buildGlasses(rig: PlayerRig) {
    const head = rig.headGroup;
    const gold = new THREE.MeshStandardMaterial({ color: 0xe0b43a, metalness: 0.9, roughness: 0.25 });
    const black = new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.4, roughness: 0.4 });
    const lensGreen = new THREE.MeshStandardMaterial({ color: 0x374151, metalness: 0.6, roughness: 0.15, transparent: true, opacity: 0.82 });
    const lensClear = new THREE.MeshStandardMaterial({ color: 0xbfdbfe, metalness: 0.2, roughness: 0.1, transparent: true, opacity: 0.35 });
    const lensMirror = new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.9, roughness: 0.1 });
    const mk = (name: string, frame: THREE.Material, lens: THREE.Material, kind: 'avi' | 'round' | 'sport') => {
      const g = new THREE.Group(); g.name = name;
      if (kind === 'sport') {
        const l = new THREE.Mesh(new THREE.SphereGeometry(0.075, 18, 10), lens);
        l.scale.set(1.45, 0.4, 0.5); l.position.set(0, 0.174, 0.122); g.add(l);
        const f = new THREE.Mesh(new THREE.BoxGeometry(0.235, 0.012, 0.012), frame); f.position.set(0, 0.2, 0.133); g.add(f);
      } else {
        for (const sd of [-1, 1]) {
          const r = kind === 'round' ? 0.031 : 0.034;
          const l = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 10), lens);
          l.scale.set(1, kind === 'round' ? 1 : 0.88, 0.28); l.position.set(sd * 0.047, 0.172, 0.135); g.add(l);
          const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0045, 6, 20), frame);
          ring.scale.set(1, kind === 'round' ? 1 : 0.88, 1); ring.position.set(sd * 0.047, 0.172, 0.138); g.add(ring);
        }
        const br = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.006, 0.006), frame); br.position.set(0, 0.18, 0.14); g.add(br);
      }
      for (const sd of [-1, 1]) {
        const t = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.006, 0.13), frame);
        t.position.set(sd * 0.122, 0.18, 0.07); g.add(t);
      }
      g.visible = false; head.add(g);
    };
    mk('g-aviator', gold, lensGreen, 'avi');
    mk('g-round', gold, lensClear, 'round');
    mk('g-sport', black, lensMirror, 'sport');
  }

  private buildDetails(rig: PlayerRig) {
    const d = this.details;
    const tieKnot = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.028), this.detailMats.tie); tieKnot.position.set(0, 1.385, 0.15); tieKnot.name = 'tie';
    const tieBlade = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.27, 0.012), this.detailMats.tie); tieBlade.position.set(0, 1.24, 0.146); tieBlade.name = 'tie';
    d.add(tieKnot, tieBlade);
    for (const sd of [-1, 1]) {
      const lap = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.02), this.detailMats.lapel);
      lap.position.set(sd * 0.075, 1.3, 0.14); lap.rotation.z = sd * 0.32; lap.name = 'lapel'; d.add(lap);
    }
    const zip = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.52, 0.01), new THREE.MeshStandardMaterial({ color: 0x9ca3af, metalness: 0.8, roughness: 0.3 }));
    zip.position.set(0, 1.16, 0.136); zip.name = 'zip'; d.add(zip);
    rig.bodyPivot.add(d);
  }

  /** Músculos 3D: esferas escaladas que se adhieren al cuerpo; toman el material de la prenda (tela ajustada) o la piel. */
  private buildMuscles(rig: PlayerRig) {
    const sph = (r: number) => new THREE.SphereGeometry(r, 16, 12);
    const mk = (r: number, parent: THREE.Object3D) => { const m = new THREE.Mesh(sph(r), this.skinMat); m.castShadow = true; m.visible = false; parent.add(m); return m; };
    const body = rig.bodyPivot;
    const arms = [rig.leftArmPivot, rig.rightArmPivot];
    const legs = [rig.leftLegPivot, rig.rightLegPivot];
    this.muscles = {
      pecs: [mk(0.1, body), mk(0.1, body)],
      abs: Array.from({ length: 6 }, () => mk(0.042, body)),
      lats: [mk(0.1, body), mk(0.1, body)],
      traps: [mk(0.07, body), mk(0.07, body)],
      delt: arms.map((a) => mk(0.085, a)),
      bicep: arms.map((a) => mk(0.07, a)),
      tricep: arms.map((a) => mk(0.065, a)),
      fore: arms.map((a) => mk(0.058, a)),
      quad: legs.map((l) => mk(0.092, l)),
      calf: legs.map((l) => mk(0.07, l)),
    };
  }

  private updateMuscles() {
    const M = this.muscles;
    if (!M) return;
    const m = this.morph;
    const s = Math.min(1, Math.max(0, (m.muscle - 0.1) / 0.9));
    const k = 0.5 + 0.8 * s;
    const torso = this.item('torso');
    const legs = this.item('legs');
    const bare = !!torso.bare;
    const sleeve = torso.sleeves ?? 'long';
    const tMat = bare ? this.skinMat : this.jacketMat;
    const tight = bare || !torso.loose;
    const side = (i: number) => (i === 0 ? -1 : 1);
    const set = (mesh: THREE.Mesh, vis: boolean, mat: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
      mesh.visible = vis; mesh.material = mat; mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz);
    };
    M.pecs.forEach((p, i) => set(p, tight && s > 0.12, tMat, side(i) * 0.105 * m.chest, 1.3, 0.1 * m.depth, k * 1.05, k * 0.85, k * 0.6));
    const def = 0.3 + 0.7 * m.lean;
    M.abs.forEach((a, i) => {
      const row = Math.floor(i / 2), col = i % 2 ? 1 : -1;
      set(a, tight && s > 0.3 && m.lean > 0.3 && m.belly < 0.2, tMat, col * 0.05 * m.chest, 1.2 - row * 0.075, 0.112 * m.depth, k * 1.0, k * 0.85, 0.5 * k * def);
    });
    M.lats.forEach((l, i) => set(l, s > 0.2, tMat, side(i) * 0.222 * m.chest, 1.22, -0.02, 0.5 * k, 1.3, 0.85));
    M.traps.forEach((t, i) => set(t, s > 0.3, tMat, side(i) * 0.085, 1.445, -0.01, 1.4 * k, 0.65 * k, 1.1 * k));
    const armMat = sleeve === 'long' ? this.jacketMat : this.skinMat;
    M.delt.forEach((d, i) => set(d, s > 0.1, sleeve === 'none' ? this.skinMat : this.jacketMat, 0, -0.005, 0, k * 0.88, k * 0.85, k * 0.88));
    M.bicep.forEach((b, i) => set(b, s > 0.1, armMat, 0, sleeve === 'short' ? -0.2 : -0.14, 0.035, k * 0.8, k * 1.35, k * 0.82));
    M.tricep.forEach((t, i) => set(t, s > 0.15 && sleeve !== 'short', armMat, 0, -0.14, -0.04, k * 0.78, k * 1.3, k * 0.78));
    M.fore.forEach((f, i) => set(f, s > 0.2, this.skinMat, 0, -0.32, 0.005, 1 + 0.18 * s, 1.7, 1 + 0.18 * s));
    const pants = this.rig.outfitMaterials.pants;
    M.quad.forEach((q, i) => set(q, s > 0.15, pants, 0, -0.24, 0.028, k * 0.95, 1.9, k * 1.0));
    M.calf.forEach((c, i) => set(c, s > 0.15, legs.shorts ? this.skinMat : pants, 0, -0.56, -0.035, k * 0.9, 1.8, k * 0.9));
  }

  // ---------- API pública ----------
  item(slot: SlotId): WardrobeItem { return ITEMS_BY_ID[this.equipped[slot]] ?? ITEMS_BY_ID[DEFAULT_EQUIPPED[slot]]; }

  equipItem(slot: SlotId | 'tattoo', itemId: string): boolean {
    const it = ITEMS_BY_ID[itemId];
    if (!it || it.slot !== slot) return false;
    if (!this.owned.has(itemId)) return false;
    if (slot === 'tattoo') {
      if (!this.tattoos.includes(itemId)) this.tattoos.push(itemId);
    } else {
      this.equipped[slot] = itemId;
      if (slot === 'hair') this.hairGrowth = it.hairStyle === 'buzz' || it.hairStyle === 'bald' ? 0.05 : 0.6;
      if (slot === 'facial') this.facialGrowth = 0.4;
    }
    this.apply();
    return true;
  }

  /** Marca la prenda como comprada y la equipa. El cobro lo hace el motor. */
  addOwned(itemId: string) { this.owned.add(itemId); }

  /** Vista previa temporal (sin comprar): se revierte con endPreview() si no se confirma. */
  preview(itemId: string) {
    const it = ITEMS_BY_ID[itemId];
    if (!it) return;
    if (!this.previewBackup) this.previewBackup = { equipped: { ...this.equipped }, tattoos: [...this.tattoos] };
    if (it.slot === 'tattoo') {
      if (!this.tattoos.includes(itemId)) this.tattoos.push(itemId);
    } else {
      this.equipped[it.slot] = itemId;
    }
    this.apply();
  }

  endPreview(commit = false) {
    if (this.previewBackup && !commit) {
      this.equipped = this.previewBackup.equipped;
      this.tattoos = this.previewBackup.tattoos;
      this.apply();
    }
    this.previewBackup = null;
  }

  get isPreviewing() { return this.previewBackup !== null; }

  setHairColor(hex: number) { this.hairColor = hex; this.rig.hairMaterial.color.setHex(hex); this.stubbleMat.color.setHex(hex); }

  /** Ropa y accesorios actualmente puestos (para el cálculo de reputación). */
  equippedIds(): string[] { return Object.values(this.equipped); }

  tick(dt: number) {
    const hg = Math.min(1, this.hairGrowth + dt / GROWTH_SECONDS);
    const fg = Math.min(1, this.facialGrowth + dt / GROWTH_SECONDS);
    if (hg !== this.hairGrowth || fg !== this.facialGrowth) {
      this.hairGrowth = hg; this.facialGrowth = fg;
      this.applyGrowth();
    }
  }

  /** Deformación corporal: escala de "huesos" (pivotes). Toda la ropa cuelga de los mismos pivotes, así que se adapta sola. */
  updateBodyMorph(m: BodyMorph) {
    this.morph = m;
    const r = this.rig;
    const torsoParts = [r.torso, this.tee, this.belt, this.hood, ...this.backpack].filter(Boolean) as THREE.Mesh[];
    for (const p of torsoParts) p.scale.set(m.chest, 1, m.depth);
    this.chain.scale.set(m.chest, 1, m.depth);
    this.details.scale.set(m.chest, 1, m.depth);
    const armX = 0.31 * m.shoulder * (1 + (m.chest - 1) * 0.55);
    r.leftArmPivot.position.x = -armX; r.rightArmPivot.position.x = armX;
    r.leftArmPivot.scale.set(m.arm, 1, m.arm); r.rightArmPivot.scale.set(m.arm, 1, m.arm);
    const legX = 0.135 * (1 + (m.chest - 1) * 0.4);
    r.leftLegPivot.position.x = -legX; r.rightLegPivot.position.x = legX;
    r.leftLegPivot.scale.set(m.leg, 1, m.leg); r.rightLegPivot.scale.set(m.leg, 1, m.leg);
    this.belly.visible = m.belly > 0.04;
    const b = m.belly;
    this.belly.scale.set(0.95 * m.chest * (0.72 + b * 0.22), 0.82 + b * 0.18, 0.45 + b * 0.5);
    this.belly.position.z = 0.04 + 0.1 * m.depth;
    this.tattooMeshes.chest.position.z = 0.134 * m.depth + (this.belly.visible ? 0.0 : 0);
    this.tattooMeshes.back.position.z = -0.134 * m.depth;
    this.tattooMeshes.chest.scale.set(m.chest, 1, 1);
    this.tattooMeshes.back.scale.set(m.chest, 1, 1);
    for (const mm of this.backpack) mm.position.z = (mm.position.z < -0.25 ? -0.3 : -0.205) * m.depth;
    this.updateMuscles();
  }

  // ---------- aplicación visual ----------
  private apply() {
    const torso = this.item('torso');
    const legs = this.item('legs');
    const shoes = this.item('shoes');
    const rig = this.rig;

    // Torso: oclusión de la malla base (piel / prenda) y camiseta interior
    const bare = !!torso.bare;
    rig.torso.material = bare ? this.skinMat : this.jacketMat;
    if (!bare) this.setPattern(this.jacketMat, torso, 0x647078);
    // detalles de prenda: corbata, solapas, cierre
    this.details.children.forEach((c) => {
      c.visible = !bare && ((c.name === 'tie' && torso.tie !== undefined) || (c.name === 'lapel' && !!torso.lapel) || (c.name === 'zip' && !!torso.zip));
    });
    if (torso.tie !== undefined) this.detailMats.tie.color.setHex(torso.tie);
    if (torso.color !== undefined) this.detailMats.lapel.color.setHex(torso.color).multiplyScalar(0.55);
    if (this.tee) this.tee.visible = !bare && !!torso.tee;
    if (this.belt) this.belt.visible = true;
    if (this.hood) this.hood.visible = !!torso.hood;
    const sleeve = torso.sleeves ?? 'long';
    const bellyMat = bare ? this.skinMat : this.jacketMat;
    this.belly.material = bellyMat;
    for (let i = 0; i < 4; i += 2) {
      const [sl, sh] = [this.sleeves[i], this.sleeves[i + 1]];
      if (!sl || !sh) continue;
      sl.visible = sleeve !== 'none';
      sh.visible = sleeve !== 'none';
      if (sleeve === 'short') { sl.scale.y = 0.55; sl.position.y = -0.057; } else { sl.scale.y = 1; sl.position.y = -0.13; }
      this.skinArms[i].visible = sleeve === 'none';
      this.skinArms[i + 1].visible = sleeve === 'none';
      // al acortar la manga, el antebrazo de piel queda al descubierto con un tramo extra
      this.skinArms[i].scale.y = 1;
    }
    // Piernas: pantalón largo / short con pantorrilla de piel descubierta
    this.setPattern(rig.outfitMaterials.pants, legs, 0x34495e);
    const sl = legs.shorts ? legs.shortLen ?? 0.55 : 1;
    this.legMeshes.forEach((m, idx) => {
      m.scale.y = sl; m.position.y = -0.37 * sl;
      this.skinLowerLegs[idx].visible = !!legs.shorts;
    });
    rig.outfitMaterials.shoes.color.setHex(shoes.color ?? 0xd6d4cc);
    const ss = shoes.shoeStyle ?? 'sneaker';
    this.shoeMeshes.forEach((m) => {
      if (ss === 'dress') m.scale.set(0.88, 0.9, 1.1);
      else if (ss === 'sandal') m.scale.set(1, 0.5, 1);
      else if (ss === 'boot') m.scale.set(1.05, 1.1, 1.05);
      else m.scale.set(1, 1, 1);
    });
    this.shafts.forEach((sh) => {
      sh.visible = ss === 'boot' || ss === 'high';
      sh.scale.y = ss === 'boot' ? 1.45 : 0.9;
      sh.position.y = ss === 'boot' ? -0.6 : -0.67;
    });

    // Accesorios
    const capItem = this.item('cap');
    this.cap.visible = capItem.id !== 'cap_none';
    const capStyle = capItem.capStyle ?? 'cap';
    this.cap.rotation.y = capStyle === 'capBack' ? Math.PI : 0;
    this.cap.children.forEach((c) => (c.visible = c.name === 'c-' + (capStyle === 'capBack' ? 'cap' : capStyle)));
    if (capItem.color !== undefined) (this.cap.userData.mat as THREE.MeshStandardMaterial).color.setHex(capItem.color);
    this.capMat2.color.setHex(capItem.color2 ?? capItem.color ?? 0xfacc15);
    const glasses = this.item('glasses');
    const gs = glasses.glassStyle ?? (glasses.id === 'glasses_shades' ? 'shades' : 'none');
    this.baseShades.forEach((m) => (m.visible = gs === 'shades'));
    this.rig.headGroup.children.forEach((c) => { if (c.name.startsWith('g-')) c.visible = c.name === 'g-' + gs; });
    const chain = this.item('chain');
    this.chain.visible = chain.id !== 'chain_none' && !torso.hood;
    (this.chain.material as THREE.MeshStandardMaterial).color.setHex(chain.color ?? 0xfacc15);
    const pend = this.chain.getObjectByName('pendant');
    if (pend) pend.visible = !!chain.pendant;
    const watch = this.item('watch');
    this.watch.visible = watch.id !== 'watch_none';
    if (watch.color !== undefined) (this.watch.material as THREE.MeshStandardMaterial).color.setHex(watch.color);
    const bp = this.item('backpack');
    this.backpack.forEach((m) => { m.visible = bp.id !== 'backpack_none'; (m.material as THREE.MeshStandardMaterial).color.setHex(bp.color ?? 0x26343a); });

    // Gorra: el pelo base se oculta bajo la gorra para evitar atravesar la malla
    this.applyHairStyle();
    this.applyGrowth();
    this.applyTattoos(bare, sleeve);
    this.updateBodyMorph(this.morph);
  }

  private applyHairStyle() {
    const hair = this.item('hair');
    const style = hair.hairStyle ?? 'short';
    const capItem = this.item('cap');
    const hat = capItem.id !== 'cap_none' && (capItem.capStyle ?? 'cap') !== 'visor';
    const withBase = ['short', 'buzz', 'long', 'pompadour', 'fade', 'ponytail', 'undercut', 'curly', 'mullet', 'locks'];
    for (const m of this.baseHair) m.visible = !hat && withBase.includes(style);
    const names: Record<string, string> = { pompadour: 'hair-pompadour', long: 'hair-long', mohawk: 'hair-mohawk', fade: 'hair-fade', afro: 'hair-afro', ponytail: 'hair-pony', undercut: 'hair-undercut', curly: 'hair-curly', mullet: 'hair-mullet', locks: 'hair-locks' };
    const back = ['long', 'ponytail', 'mullet', 'locks'];
    this.hairExtra.children.forEach((c) => { c.visible = c.name === names[style] && (!hat || back.includes(style)); });
    const f = this.item('facial').facialStyle ?? 'none';
    this.beard.visible = f !== 'none';
    this.beard.children.forEach((c) => (c.visible = c.name === 'beard-' + f));
  }

  private applyGrowth() {
    const style = this.item('hair').hairStyle ?? 'short';
    const g = this.hairGrowth;
    if (style === 'buzz') for (const m of this.baseHair) m.scale.set(0.95 * (0.8 + 0.2 * g), 0.55 + 0.45 * g, 1.02 * (0.8 + 0.2 * g));
    else if (style === 'fade' || style === 'undercut') for (const m of this.baseHair) m.scale.set(0.94, 0.6 + 0.12 * g, 1.0);
    else for (const m of this.baseHair) m.scale.set(0.95, 1, 1.02);
    const fg = this.facialGrowth;
    this.beard.scale.setScalar(0.55 + 0.45 * fg);
    this.beard.position.z = -0.02 * (1 - fg);
  }

  /** Aplica color o estampado (textura de tela) a un material de ropa. */
  private setPattern(mat: THREE.MeshStandardMaterial, item: WardrobeItem, fallback: number) {
    const had = !!mat.map;
    if (item.pattern && item.color !== undefined) {
      mat.map = patternTexture(item.pattern, item.color, item.color2 ?? 0xf8fafc);
      mat.color.setHex(0xffffff);
      mat.roughness = item.pattern === 'cuero' ? 0.4 : 0.88;
      mat.metalness = item.pattern === 'cuero' ? 0.12 : 0;
    } else {
      mat.map = null;
      mat.color.setHex(item.color ?? fallback);
      mat.roughness = 0.88; mat.metalness = 0;
    }
    if (had !== !!mat.map) mat.needsUpdate = true;
  }

  private applyTattoos(bare: boolean, sleeve: 'long' | 'short' | 'none') {
    const byZone: Record<TattooZone, TattooArt[]> = { chest: [], back: [], armL: [], armR: [] };
    for (const id of this.tattoos) {
      const it = ITEMS_BY_ID[id];
      if (it?.tattooZone && it.tattooArt) byZone[it.tattooZone].push(it.tattooArt);
    }
    (Object.keys(byZone) as TattooZone[]).forEach((z) => {
      const canvas = this.tattooCanvases[z];
      const ctx = canvas.getContext('2d')!;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      byZone[z].forEach((art, i) => {
        ctx.save();
        // varios tatuajes en la misma zona: se reparten en columnas más pequeñas
        const n = byZone[z].length;
        const k = n > 1 ? 0.6 : 1;
        ctx.translate(canvas.width * ((i + 0.5) / n - 0.5), 0);
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.scale(k, k);
        ctx.translate(-canvas.width / 2, -canvas.height / 2);
        drawTattooArt(ctx, art, canvas.width, canvas.height);
        ctx.restore();
      });
      this.tattooTex[z].needsUpdate = true;
      const has = byZone[z].length > 0;
      const mesh = this.tattooMeshes[z];
      mesh.visible = has && (z === 'chest' || z === 'back' ? bare : true);
    });
    // Mangas largas cubren el antebrazo solo si el modelo base lo cubriera (aquí el antebrazo es de piel: siempre visible).
    void sleeve;
  }

  // ---------- Guardado ----------
  serialize(): WardrobeSave {
    return {
      v: 1,
      equipped: { ...this.equipped },
      tattoos: [...this.tattoos],
      owned: [...this.owned],
      hairColor: this.hairColor,
      hairGrowth: this.hairGrowth,
      facialGrowth: this.facialGrowth,
    };
  }

  restore(data: unknown) {
    if (!data || typeof data !== 'object') return;
    const d = data as Partial<WardrobeSave>;
    if (Array.isArray(d.owned)) for (const id of d.owned) if (typeof id === 'string' && ITEMS_BY_ID[id]) this.owned.add(id);
    if (d.equipped && typeof d.equipped === 'object') {
      for (const slot of Object.keys(DEFAULT_EQUIPPED) as SlotId[]) {
        const id = (d.equipped as Record<string, unknown>)[slot];
        if (typeof id === 'string' && ITEMS_BY_ID[id]?.slot === slot) this.equipped[slot] = id;
      }
    }
    if (Array.isArray(d.tattoos)) this.tattoos = d.tattoos.filter((id): id is string => typeof id === 'string' && ITEMS_BY_ID[id]?.slot === 'tattoo');
    if (typeof d.hairColor === 'number') this.setHairColor(d.hairColor);
    if (typeof d.hairGrowth === 'number') this.hairGrowth = Math.min(1, Math.max(0, d.hairGrowth));
    if (typeof d.facialGrowth === 'number') this.facialGrowth = Math.min(1, Math.max(0, d.facialGrowth));
    this.previewBackup = null;
    this.apply();
  }
}
