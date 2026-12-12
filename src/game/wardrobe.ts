import * as THREE from 'three';
import type { PlayerRig } from './models';
import { createMuscularLimbGeometry, limbProfileFor, updateAthleticTorso, UPPER_ARM_PROFILE, FOREARM_PROFILE, LEG_PROFILE } from './models';
import type { BodyMorph, BodyState } from './bodyStats';
import type { VehicleType } from './types';

// ============================================================
// Catálogo, tiendas por nivel, tatuajes, reputación visual y
// CharacterCustomizer (ranuras de malla + deformación corporal).
// ============================================================

export type SlotId =
  | 'hair' | 'facial' | 'torso' | 'legs' | 'shoes'
  | 'cap' | 'glasses' | 'watch' | 'chain' | 'backpack' | 'ring' | 'earring';
export type StoreId = 'barrio' | 'urbano' | 'elegante' | 'barberia' | 'tatuajes';
export type TattooZone = 'chest' | 'back' | 'armL' | 'armR';
export type TattooArt = 'tribal' | 'calavera' | 'alas' | 'rosa' | 'ancla' | 'lima' | 'estrella' | 'cruz' | 'brujula' | 'rayo' | 'ola' | 'sol' | 'geometrico' | 'corona' | 'serpiente' | 'condor' | 'leon' | 'dragon' | 'fenix' | 'reloj' | 'daga' | 'mandala' | 'montanas' | 'puma' | 'mariposa' | 'rosas' | 'caligrafia' | 'laberinto' | 'tigre';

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
  bare?: boolean;  // torso descubierto (deja ver tatuajes del pecho y la espalda)
  pattern?: PatternKind; // estampado (usa color y color2)
  loose?: boolean;       // prenda holgada: no marca pecho/abdomen
  tie?: number;          // corbata (color)
  lapel?: boolean;       // solapas de saco
  zip?: boolean;         // cierre frontal
  shoeStyle?: 'sneaker' | 'boot' | 'high' | 'dress' | 'sandal';
  capStyle?: 'cap' | 'capBack' | 'beanie' | 'chullo' | 'straw' | 'visor';
  glassStyle?: 'shades' | 'aviator' | 'round' | 'sport' | 'none';
  pendant?: boolean;
  jewelStyle?: 'band' | 'gem' | 'hoop' | 'stud' | 'pearl';
  shortLen?: number;     // largo del short (0.55 corto · 0.8 bermuda)
  openFront?: boolean; // blazer abierto: solapas visibles y pecho descubierto
  shorts?: boolean;
  hairStyle?: 'short' | 'buzz' | 'bald' | 'pompadour' | 'long' | 'mohawk' | 'fade' | 'crew' | 'undercut' | 'curly' | 'afro' | 'braids' | 'sidepart' | 'slickback' | 'mullet' | 'bun';
  facialStyle?: 'none' | 'goatee' | 'full' | 'mustache' | 'stubble' | 'sideburns';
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
  I({ id: 'torso_blazer_abierto', slot: 'torso', store: 'elegante', name: 'Blazer abierto · sin polo', price: 620, respect: 17, appeal: 15, color: 0x111827, sleeves: 'long', bare: true, openFront: true }),
  I({ id: 'torso_blazer_abierto_azul', slot: 'torso', store: 'elegante', name: 'Blazer azul abierto · sin polo', price: 590, respect: 16, appeal: 14, color: 0x1e3a8a, sleeves: 'long', bare: true, openFront: true }),
  I({ id: 'torso_casaca_cuero', loose: true, slot: 'torso', store: 'urbano', name: 'Casaca de cuero', price: 340, respect: 9, appeal: 8, color: 0x292524, sleeves: 'long', tee: true }),
  I({ id: 'torso_camisa_abierta', slot: 'torso', store: 'urbano', name: 'Camisa abierta', price: 160, respect: 5, appeal: 6, color: 0x0f766e, sleeves: 'long', bare: true, openFront: true }),
  I({ id: 'torso_polo_vino', slot: 'torso', store: 'barrio', name: 'Polo color vino', price: 35, respect: 1, appeal: 2, color: 0x7f1d1d, sleeves: 'short' }),
  I({ id: 'torso_polo_verde', slot: 'torso', store: 'barrio', name: 'Polo verde', price: 35, respect: 1, appeal: 2, color: 0x166534, sleeves: 'short' }),
  I({ id: 'torso_chaqueta_denim', loose: true, slot: 'torso', store: 'urbano', name: 'Chaqueta denim', price: 240, respect: 7, appeal: 6, color: 0x1d4ed8, sleeves: 'long', tee: true }),
  I({ id: 'torso_polo_estampado', slot: 'torso', store: 'urbano', name: 'Polo estampado', price: 125, respect: 4, appeal: 5, color: 0x7c3aed, sleeves: 'short' }),
  // ---- Piernas ----
  I({ id: 'legs_default', slot: 'legs', store: 'barrio', name: 'Jean azul', price: 0, respect: 1, appeal: 0, color: 0x34495e }),
  I({ id: 'legs_jean_negro', slot: 'legs', store: 'barrio', name: 'Jean negro', price: 45, respect: 2, appeal: 1, color: 0x111827 }),
  I({ id: 'legs_short', slot: 'legs', store: 'barrio', name: 'Short de playa', price: 30, respect: 0, appeal: 2, color: 0x0ea5e9, shorts: true }),
  I({ id: 'legs_jogger', slot: 'legs', store: 'urbano', name: 'Jogger gris', price: 95, respect: 4, appeal: 3, color: 0x6b7280 }),
  I({ id: 'legs_short_dep', slot: 'legs', store: 'urbano', name: 'Short deportivo', price: 70, respect: 3, appeal: 4, color: 0x16a34a, shorts: true }),
  I({ id: 'legs_cargo', slot: 'legs', store: 'urbano', name: 'Pantalón cargo', price: 120, respect: 5, appeal: 2, color: 0x57534e }),
  I({ id: 'legs_sastre_negro', slot: 'legs', store: 'elegante', name: 'Pantalón de vestir negro', price: 300, respect: 9, appeal: 8, color: 0x0f172a }),
  I({ id: 'legs_sastre_gris', slot: 'legs', store: 'elegante', name: 'Pantalón de vestir gris', price: 280, respect: 8, appeal: 8, color: 0x475569 }),
  I({ id: 'legs_cargo_oliva', slot: 'legs', store: 'urbano', name: 'Cargo verde oliva', price: 145, respect: 5, appeal: 3, color: 0x4d5b36 }),
  I({ id: 'legs_jogger_negro', slot: 'legs', store: 'urbano', name: 'Jogger negro', price: 105, respect: 4, appeal: 4, color: 0x18181b }),
  I({ id: 'legs_sastre_azul', slot: 'legs', store: 'elegante', name: 'Pantalón de vestir azul', price: 310, respect: 9, appeal: 8, color: 0x172554 }),
  // ---- Calzado ----
  I({ id: 'shoes_default', slot: 'shoes', store: 'barrio', name: 'Zapatillas blancas', price: 0, respect: 1, appeal: 0, color: 0xd6d4cc }),
  I({ id: 'shoes_negras', slot: 'shoes', store: 'barrio', name: 'Zapatillas negras', price: 55, respect: 1, appeal: 1, color: 0x111827 }),
  I({ id: 'shoes_rojas', slot: 'shoes', store: 'urbano', name: 'Zapatillas rojas de marca', price: 220, respect: 6, appeal: 5, color: 0xdc2626 }),
  I({ id: 'shoes_botines', slot: 'shoes', store: 'urbano', name: 'Botines', price: 170, respect: 5, appeal: 3, color: 0x78350f }),
  I({ id: 'shoes_zapato_negro', slot: 'shoes', store: 'elegante', name: 'Zapatos negros', price: 340, respect: 9, appeal: 8, color: 0x030712 }),
  I({ id: 'shoes_zapato_marron', slot: 'shoes', store: 'elegante', name: 'Zapatos marrones', price: 320, respect: 8, appeal: 8, color: 0x5b3a1e }),
  I({ id: 'shoes_runner_azul', slot: 'shoes', store: 'urbano', name: 'Running azul', price: 195, respect: 5, appeal: 5, color: 0x1d4ed8 }),
  I({ id: 'shoes_botas_negras', slot: 'shoes', store: 'urbano', name: 'Botas negras', price: 210, respect: 6, appeal: 4, color: 0x292524 }),
  // ---- Accesorios ----
  I({ id: 'cap_none', slot: 'cap', store: 'barrio', name: 'Sin gorra', price: 0, respect: 0, appeal: 0 }),
  I({ id: 'cap_negra', slot: 'cap', store: 'barrio', name: 'Gorra negra', price: 35, respect: 2, appeal: 1, color: 0x111827 }),
  I({ id: 'cap_roja', slot: 'cap', store: 'urbano', name: 'Gorra roja de marca', price: 90, respect: 4, appeal: 3, color: 0xdc2626 }),
  I({ id: 'cap_azul', slot: 'cap', store: 'urbano', name: 'Gorra azul', price: 85, respect: 3, appeal: 3, color: 0x1d4ed8 }),
  I({ id: 'cap_blanca', slot: 'cap', store: 'urbano', name: 'Gorra blanca', price: 85, respect: 3, appeal: 3, color: 0xf8fafc }),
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
  I({ id: 'hair_fade', slot: 'hair', store: 'barberia', name: 'Degradado bajo', price: 55, respect: 3, appeal: 5, hairStyle: 'fade' }),
  I({ id: 'hair_crew', slot: 'hair', store: 'barberia', name: 'Crew cut', price: 45, respect: 3, appeal: 4, hairStyle: 'crew' }),
  I({ id: 'hair_undercut', slot: 'hair', store: 'barberia', name: 'Undercut texturizado', price: 75, respect: 4, appeal: 6, hairStyle: 'undercut' }),
  I({ id: 'hair_curly', slot: 'hair', store: 'barberia', name: 'Rizos naturales', price: 70, respect: 2, appeal: 6, hairStyle: 'curly' }),
  I({ id: 'hair_afro', slot: 'hair', store: 'barberia', name: 'Afro redondo', price: 65, respect: 2, appeal: 5, hairStyle: 'afro' }),
  I({ id: 'hair_braids', slot: 'hair', store: 'barberia', name: 'Trenzas', price: 110, respect: 5, appeal: 7, hairStyle: 'braids' }),
  I({ id: 'hair_sidepart', slot: 'hair', store: 'barberia', name: 'Raya al costado', price: 60, respect: 4, appeal: 6, hairStyle: 'sidepart' }),
  I({ id: 'hair_slickback', slot: 'hair', store: 'barberia', name: 'Peinado hacia atrás', price: 85, respect: 6, appeal: 7, hairStyle: 'slickback' }),
  I({ id: 'hair_mullet', slot: 'hair', store: 'barberia', name: 'Mullet moderno', price: 80, respect: 3, appeal: 6, hairStyle: 'mullet' }),
  I({ id: 'hair_bun', slot: 'hair', store: 'barberia', name: 'Moño alto', price: 90, respect: 3, appeal: 6, hairStyle: 'bun' }),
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
  I({ id: 'tat_brujula_chest', slot: 'tattoo', store: 'tatuajes', name: 'Brújula · pecho', price: 135, respect: 5, appeal: 5, tattooZone: 'chest', tattooArt: 'brujula' }),
  I({ id: 'tat_rayo_chest', slot: 'tattoo', store: 'tatuajes', name: 'Rayo · pecho', price: 95, respect: 4, appeal: 4, tattooZone: 'chest', tattooArt: 'rayo' }),
  I({ id: 'tat_sol_chest', slot: 'tattoo', store: 'tatuajes', name: 'Sol andino · pecho', price: 115, respect: 4, appeal: 5, tattooZone: 'chest', tattooArt: 'sol' }),
  I({ id: 'tat_geometrico_back', slot: 'tattoo', store: 'tatuajes', name: 'Geometría · espalda', price: 180, respect: 7, appeal: 6, tattooZone: 'back', tattooArt: 'geometrico' }),
  I({ id: 'tat_condor_back', slot: 'tattoo', store: 'tatuajes', name: 'Cóndor · espalda', price: 220, respect: 8, appeal: 7, tattooZone: 'back', tattooArt: 'condor' }),
  I({ id: 'tat_serpiente_armL', slot: 'tattoo', store: 'tatuajes', name: 'Serpiente · brazo izquierdo', price: 155, respect: 6, appeal: 5, tattooZone: 'armL', tattooArt: 'serpiente' }),
  I({ id: 'tat_corona_armL', slot: 'tattoo', store: 'tatuajes', name: 'Corona · brazo izquierdo', price: 100, respect: 5, appeal: 4, tattooZone: 'armL', tattooArt: 'corona' }),
  I({ id: 'tat_ola_armR', slot: 'tattoo', store: 'tatuajes', name: 'Ola · brazo derecho', price: 90, respect: 3, appeal: 5, tattooZone: 'armR', tattooArt: 'ola' }),
  I({ id: 'tat_rayo_armR', slot: 'tattoo', store: 'tatuajes', name: 'Rayo · brazo derecho', price: 95, respect: 4, appeal: 4, tattooZone: 'armR', tattooArt: 'rayo' }),
  I({ id: 'tat_leon_chest', slot: 'tattoo', store: 'tatuajes', name: 'León · pecho', price: 190, respect: 8, appeal: 6, tattooZone: 'chest', tattooArt: 'leon' }),
  I({ id: 'tat_dragon_back', slot: 'tattoo', store: 'tatuajes', name: 'Dragón oriental · espalda', price: 280, respect: 9, appeal: 8, tattooZone: 'back', tattooArt: 'dragon' }),
  I({ id: 'tat_fenix_back', slot: 'tattoo', store: 'tatuajes', name: 'Fénix · espalda', price: 260, respect: 8, appeal: 8, tattooZone: 'back', tattooArt: 'fenix' }),
  I({ id: 'tat_reloj_armL', slot: 'tattoo', store: 'tatuajes', name: 'Reloj romano · brazo izquierdo', price: 170, respect: 6, appeal: 6, tattooZone: 'armL', tattooArt: 'reloj' }),
  I({ id: 'tat_daga_armR', slot: 'tattoo', store: 'tatuajes', name: 'Daga · brazo derecho', price: 165, respect: 6, appeal: 5, tattooZone: 'armR', tattooArt: 'daga' }),
  I({ id: 'tat_mandala_back', slot: 'tattoo', store: 'tatuajes', name: 'Mandala · espalda', price: 210, respect: 6, appeal: 9, tattooZone: 'back', tattooArt: 'mandala' }),
  I({ id: 'tat_montanas_armL', slot: 'tattoo', store: 'tatuajes', name: 'Cordillera andina · brazo izquierdo', price: 125, respect: 5, appeal: 6, tattooZone: 'armL', tattooArt: 'montanas' }),
  I({ id: 'tat_puma_armR', slot: 'tattoo', store: 'tatuajes', name: 'Puma · brazo derecho', price: 155, respect: 7, appeal: 6, tattooZone: 'armR', tattooArt: 'puma' }),
  I({ id: 'tat_mariposa_chest', slot: 'tattoo', store: 'tatuajes', name: 'Mariposa · pecho', price: 105, respect: 2, appeal: 7, tattooZone: 'chest', tattooArt: 'mariposa' }),
  I({ id: 'tat_rosas_armL', slot: 'tattoo', store: 'tatuajes', name: 'Ramo de rosas · brazo izquierdo', price: 145, respect: 4, appeal: 8, tattooZone: 'armL', tattooArt: 'rosas' }),
  I({ id: 'tat_caligrafia_chest', slot: 'tattoo', store: 'tatuajes', name: 'Caligrafía · pecho', price: 115, respect: 4, appeal: 5, tattooZone: 'chest', tattooArt: 'caligrafia' }),
  I({ id: 'tat_laberinto_back', slot: 'tattoo', store: 'tatuajes', name: 'Laberinto geométrico · espalda', price: 195, respect: 6, appeal: 6, tattooZone: 'back', tattooArt: 'laberinto' }),
  I({ id: 'tat_tigre_armR', slot: 'tattoo', store: 'tatuajes', name: 'Tigre · brazo derecho', price: 175, respect: 7, appeal: 6, tattooZone: 'armR', tattooArt: 'tigre' }),
  // ---- Ropa nueva y detallada ----
  I({ id: 'torso_cuadros', slot: 'torso', store: 'barrio', name: 'Camisa a cuadros', price: 55, respect: 2, appeal: 3, color: 0xb91c1c, color2: 0x111827, pattern: 'plaid', sleeves: 'long' }),
  I({ id: 'torso_polo_rayas', slot: 'torso', store: 'barrio', name: 'Polo marinero a rayas', price: 40, respect: 1, appeal: 3, color: 0xf8fafc, color2: 0x1e3a8a, pattern: 'stripes', sleeves: 'short' }),
  I({ id: 'torso_chompa', slot: 'torso', store: 'barrio', name: 'Chompa de alpaca andina', price: 130, respect: 4, appeal: 3, color: 0x7c2d12, color2: 0xfacc15, pattern: 'andino', sleeves: 'long', loose: true }),
  I({ id: 'torso_hawaiana', slot: 'torso', store: 'barrio', name: 'Camisa hawaiana', price: 70, respect: 1, appeal: 5, color: 0x0ea5e9, color2: 0xfde047, pattern: 'hawaii', sleeves: 'short' }),
  I({ id: 'torso_blanquirroja', slot: 'torso', store: 'urbano', name: 'Camiseta de hinchada', price: 85, respect: 3, appeal: 3, color: 0xdc2626, color2: 0xf8fafc, pattern: 'vstripes', sleeves: 'short' }),
  I({ id: 'torso_gym_tank', slot: 'torso', store: 'urbano', name: 'Musculosa gym negra', price: 45, respect: 2, appeal: 6, color: 0x111827, sleeves: 'none' }),
  I({ id: 'torso_gym_neon', slot: 'torso', store: 'urbano', name: 'Musculosa neón', price: 55, respect: 2, appeal: 7, color: 0x84cc16, sleeves: 'none' }),
  I({ id: 'torso_camo', slot: 'torso', store: 'urbano', name: 'Polo camuflado', price: 100, respect: 5, appeal: 3, color: 0x3f6212, color2: 0x1c1917, pattern: 'camo', sleeves: 'short' }),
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

  I({ id: 'facial_stubble', slot: 'facial', store: 'barberia', name: 'Barba de 3 días', price: 15, respect: 3, appeal: 6, facialStyle: 'stubble' }),
  I({ id: 'facial_patillas', slot: 'facial', store: 'barberia', name: 'Patillas y bigote', price: 30, respect: 4, appeal: 4, facialStyle: 'sideburns' }),
  I({ id: 'ring_none', slot: 'ring', store: 'elegante', name: 'Sin anillos', price: 0, respect: 0, appeal: 0 }),
  I({ id: 'ring_plata', slot: 'ring', store: 'elegante', name: 'Anillo de plata', price: 120, respect: 3, appeal: 2, color: 0xd1d5db, jewelStyle: 'band' }),
  I({ id: 'ring_oro', slot: 'ring', store: 'elegante', name: 'Anillo de oro', price: 320, respect: 7, appeal: 4, color: 0xfacc15, jewelStyle: 'band' }),
  I({ id: 'ring_rubi', slot: 'ring', store: 'elegante', name: 'Anillo de oro con rubí', price: 650, respect: 11, appeal: 7, color: 0xfacc15, color2: 0xdc2626, jewelStyle: 'gem' }),
  I({ id: 'ring_diamante', slot: 'ring', store: 'elegante', name: 'Anillo con diamante', price: 1400, respect: 16, appeal: 10, color: 0xe5e7eb, color2: 0x7dd3fc, jewelStyle: 'gem' }),
  I({ id: 'earring_none', slot: 'earring', store: 'elegante', name: 'Sin aretes', price: 0, respect: 0, appeal: 0 }),
  I({ id: 'earring_perla', slot: 'earring', store: 'elegante', name: 'Arete de perla', price: 110, respect: 2, appeal: 4, color: 0xf8fafc, jewelStyle: 'pearl' }),
  I({ id: 'earring_aro_plata', slot: 'earring', store: 'elegante', name: 'Aros de plata', price: 150, respect: 4, appeal: 5, color: 0xd1d5db, jewelStyle: 'hoop' }),
  I({ id: 'earring_aro_oro', slot: 'earring', store: 'elegante', name: 'Aros de oro', price: 380, respect: 7, appeal: 7, color: 0xfacc15, jewelStyle: 'hoop' }),
  I({ id: 'earring_diamante', slot: 'earring', store: 'elegante', name: 'Aretes de diamante', price: 900, respect: 10, appeal: 9, color: 0xbae6fd, jewelStyle: 'stud' }),
];
export const ITEMS_BY_ID: Record<string, WardrobeItem> = Object.fromEntries(CATALOG.map((i) => [i.id, i]));

export const DEFAULT_EQUIPPED: Record<SlotId, string> = {
  hair: 'hair_short', facial: 'facial_none', torso: 'torso_default', legs: 'legs_default', shoes: 'shoes_default',
  cap: 'cap_none', glasses: 'glasses_shades', watch: 'watch_none', chain: 'chain_none', backpack: 'backpack_default', ring: 'ring_none', earring: 'earring_none',
};
const HAIR_GROW: Record<string, number> = { curly: 1.35, afro: 1.5 };
export const HAIR_COLORS = [0x181512, 0x4a2f1b, 0x8b5a2b, 0xd4b06a, 0xb91c1c, 0x6d28d9, 0xe5e7eb, 0x78350f, 0x9f1239, 0x475569, 0x0f766e, 0x2563eb, 0x9ca3af];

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
    case 'cruz':
      ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(0, s); ctx.moveTo(-s * 0.55, -s * 0.35); ctx.lineTo(s * 0.55, -s * 0.35); ctx.stroke();
      break;
    case 'brujula':
      ctx.beginPath(); ctx.arc(0, 0, s * 0.82, 0, Math.PI * 2); ctx.stroke();
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; ctx.beginPath(); ctx.moveTo(Math.cos(a) * s * 0.18, Math.sin(a) * s * 0.18); ctx.lineTo(Math.cos(a) * s * 0.72, Math.sin(a) * s * 0.72); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(0, 0, s * 0.12, 0, Math.PI * 2); ctx.fill();
      break;
    case 'rayo':
      ctx.beginPath(); ctx.moveTo(s * 0.18, -s); ctx.lineTo(-s * 0.48, s * 0.02); ctx.lineTo(-s * 0.02, s * 0.02); ctx.lineTo(-s * 0.2, s); ctx.lineTo(s * 0.52, -s * 0.18); ctx.lineTo(s * 0.08, -s * 0.18); ctx.closePath(); ctx.fill();
      break;
    case 'ola':
      for (let r = -1; r <= 1; r++) { ctx.beginPath(); ctx.moveTo(-s, r * s * 0.35); ctx.bezierCurveTo(-s * 0.35, r * s * 0.35 - s * 0.55, s * 0.15, r * s * 0.35 + s * 0.55, s, r * s * 0.35); ctx.stroke(); }
      break;
    case 'sol':
      ctx.beginPath(); ctx.arc(0, 0, s * 0.38, 0, Math.PI * 2); ctx.stroke();
      for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; ctx.beginPath(); ctx.moveTo(Math.cos(a) * s * 0.55, Math.sin(a) * s * 0.55); ctx.lineTo(Math.cos(a) * s, Math.sin(a) * s); ctx.stroke(); }
      break;
    case 'geometrico':
      ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * 0.78, 0); ctx.lineTo(0, s); ctx.lineTo(-s * 0.78, 0); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -s * 0.55); ctx.lineTo(s * 0.42, 0); ctx.lineTo(0, s * 0.55); ctx.lineTo(-s * 0.42, 0); ctx.closePath(); ctx.stroke();
      break;
    case 'corona':
      ctx.beginPath(); ctx.moveTo(-s * 0.8, s * 0.45); ctx.lineTo(-s * 0.65, -s * 0.45); ctx.lineTo(-s * 0.2, -s * 0.02); ctx.lineTo(0, -s * 0.72); ctx.lineTo(s * 0.2, -s * 0.02); ctx.lineTo(s * 0.65, -s * 0.45); ctx.lineTo(s * 0.8, s * 0.45); ctx.closePath(); ctx.stroke();
      break;
    case 'serpiente':
      ctx.beginPath(); ctx.moveTo(-s * 0.3, -s); ctx.bezierCurveTo(s * 0.9, -s * 0.65, -s * 0.9, -s * 0.1, s * 0.25, s * 0.18); ctx.bezierCurveTo(s * 0.9, s * 0.45, -s * 0.3, s * 0.72, s * 0.35, s); ctx.stroke();
      ctx.beginPath(); ctx.arc(-s * 0.3, -s, s * 0.12, 0, Math.PI * 2); ctx.fill();
      break;
    case 'condor':
      ctx.beginPath(); ctx.moveTo(0, -s * 0.15); ctx.quadraticCurveTo(-s * 0.6, -s, -s, -s * 0.15); ctx.quadraticCurveTo(-s * 0.45, -s * 0.32, 0, s * 0.35); ctx.quadraticCurveTo(s * 0.45, -s * 0.32, s, -s * 0.15); ctx.quadraticCurveTo(s * 0.6, -s, 0, -s * 0.15); ctx.stroke();
      break;
    case 'leon':
     case 'puma':
     case 'tigre': {
       ctx.beginPath(); ctx.ellipse(0,0,s*.62,s*.72,0,0,Math.PI*2); ctx.stroke();
       ctx.beginPath(); ctx.arc(-s*.24,-s*.12,s*.08,0,Math.PI*2); ctx.arc(s*.24,-s*.12,s*.08,0,Math.PI*2); ctx.stroke();
       ctx.moveTo(-s*.22,s*.2); ctx.quadraticCurveTo(0,s*.42,s*.22,s*.2); ctx.stroke();
       for(let q=-2;q<=2;q++){ctx.beginPath();ctx.moveTo(q*s*.13,-s*.5);ctx.lineTo(q*s*.2,-s*.82);ctx.stroke();} break;
     }
     case 'dragon':
     case 'fenix':
       for(const side of [-1,1]){ctx.beginPath();ctx.moveTo(0,-s*.65);ctx.bezierCurveTo(side*s*1.1,-s*.9,side*s*.45,s*.1,side*s*.9,s*.65);ctx.bezierCurveTo(side*s*.35,s*.45,side*s*.22,s*.9,0,s*.55);ctx.stroke();} break;
     case 'reloj':
       ctx.beginPath();ctx.arc(0,0,s*.65,0,Math.PI*2);ctx.stroke();
       for(let q=0;q<12;q++){const ang=q*Math.PI/6;ctx.beginPath();ctx.moveTo(Math.cos(ang)*s*.52,Math.sin(ang)*s*.52);ctx.lineTo(Math.cos(ang)*s*.62,Math.sin(ang)*s*.62);ctx.stroke();}
       ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(s*.12,-s*.38);ctx.moveTo(0,0);ctx.lineTo(s*.35,s*.12);ctx.stroke();break;
     case 'daga':
       ctx.beginPath();ctx.moveTo(0,-s);ctx.lineTo(s*.22,s*.25);ctx.lineTo(0,s*.08);ctx.lineTo(-s*.22,s*.25);ctx.closePath();ctx.stroke();
       ctx.beginPath();ctx.moveTo(-s*.38,s*.28);ctx.lineTo(s*.38,s*.28);ctx.moveTo(0,s*.28);ctx.lineTo(0,s);ctx.stroke();break;
     case 'mandala':
       for(let ring=1;ring<=3;ring++){ctx.beginPath();ctx.arc(0,0,s*ring*.25,0,Math.PI*2);ctx.stroke();}
       for(let q=0;q<12;q++){const ang=q*Math.PI/6;ctx.beginPath();ctx.ellipse(Math.cos(ang)*s*.52,Math.sin(ang)*s*.52,s*.16,s*.3,ang,0,Math.PI*2);ctx.stroke();}break;
     case 'montanas':
       ctx.beginPath();ctx.moveTo(-s,s*.5);ctx.lineTo(-s*.45,-s*.35);ctx.lineTo(-s*.12,s*.05);ctx.lineTo(s*.35,-s*.7);ctx.lineTo(s,s*.5);ctx.stroke();break;
     case 'mariposa':
       for(const side of [-1,1]){ctx.beginPath();ctx.ellipse(side*s*.34,-s*.18,s*.34,s*.48,side*.45,0,Math.PI*2);ctx.ellipse(side*s*.28,s*.38,s*.22,s*.3,side*.4,0,Math.PI*2);ctx.stroke();}
       ctx.beginPath();ctx.moveTo(0,-s*.5);ctx.lineTo(0,s*.65);ctx.stroke();break;
     case 'rosas':
       for(const side of [-1,1]){ctx.beginPath();for(let q=0;q<5;q++){const ang=q*Math.PI*2/5;ctx.moveTo(side*s*.25,0);ctx.quadraticCurveTo(side*s*.25+Math.cos(ang)*s*.55,Math.sin(ang)*s*.55,side*s*.25+Math.cos(ang+.7)*s*.32,Math.sin(ang+.7)*s*.32);}ctx.stroke();}break;
     case 'caligrafia':
       ctx.font = `italic bold ${Math.round(h*.22)}px serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('Familia',0,0);break;
     case 'laberinto':
       for(let q=0;q<4;q++){const d=s*(.22+q*.2);ctx.strokeRect(-d,-d,d*2,d*2);}
       ctx.beginPath();ctx.moveTo(-s*.65,0);ctx.lineTo(-s*.25,0);ctx.lineTo(-s*.25,s*.4);ctx.lineTo(s*.25,s*.4);ctx.lineTo(s*.25,-s*.4);ctx.lineTo(s*.65,-s*.4);ctx.stroke();break;
  }

  // Segunda pasada de flash tradicional: líneas finas, tramas, puntos y pequeños ornamentos.
  // Se mantiene tinta azul marino; los acentos azules/rojos de las referencias se reservan
  // para diseños concretos y no se convierten en colores chillones sobre la piel.
  ctx.save();
  ctx.strokeStyle = 'rgba(18,24,58,0.82)';
  ctx.fillStyle = 'rgba(18,24,58,0.82)';
  ctx.lineWidth = Math.max(1, w * 0.009);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const fine = Math.max(1, w * 0.006);
  const dot = (x: number, y: number, r = w * 0.006) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); };
  const sparkle = (x: number, y: number, r: number) => {
    ctx.beginPath(); ctx.moveTo(x, y-r); ctx.lineTo(x+r*.18,y-r*.18); ctx.lineTo(x+r,y);
    ctx.lineTo(x+r*.18,y+r*.18); ctx.lineTo(x,y+r); ctx.lineTo(x-r*.18,y+r*.18);
    ctx.lineTo(x-r,y); ctx.lineTo(x-r*.18,y-r*.18); ctx.closePath(); ctx.fill();
  };
  const leaf = (x: number, y: number, a: number, r: number) => {
    ctx.save(); ctx.translate(x,y); ctx.rotate(a);
    ctx.beginPath(); ctx.moveTo(0,0); ctx.quadraticCurveTo(r*.95,-r*.8,r*1.55,0);
    ctx.quadraticCurveTo(r*.8,r*.8,0,0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0,0); ctx.quadraticCurveTo(r*.7,0,r*1.48,0); ctx.stroke();
    for(let q=1;q<=3;q++){ctx.beginPath();ctx.moveTo(r*q*.32,0);ctx.lineTo(r*q*.38,-r*.18);ctx.moveTo(r*q*.32,0);ctx.lineTo(r*q*.38,r*.18);ctx.stroke();}
    ctx.restore();
  };
  const hatch = (x: number, y: number, count: number, gap: number, len: number) => {
    for(let q=0;q<count;q++){ctx.beginPath();ctx.moveTo(x+q*gap,y);ctx.lineTo(x+q*gap-len,y+len*.72);ctx.stroke();}
  };
  switch (art) {
    case 'rosa':
    case 'rosas':
      // Pétalos superpuestos, nervaduras y hojas grabadas.
      for(let ring=1;ring<=3;ring++){
        ctx.beginPath(); ctx.ellipse(0,-s*.18,s*(.13+ring*.105),s*(.1+ring*.075),ring*.22,0,Math.PI*2); ctx.stroke();
      }
      for(let q=0;q<8;q++){const a=q*Math.PI/4;ctx.beginPath();ctx.moveTo(Math.cos(a)*s*.12, -s*.18+Math.sin(a)*s*.1);ctx.quadraticCurveTo(Math.cos(a)*s*.42,-s*.18+Math.sin(a)*s*.42,Math.cos(a)*s*.62,-s*.18+Math.sin(a)*s*.55);ctx.stroke();}
      leaf(-s*.48,s*.52,-.65,s*.42); leaf(s*.12,s*.62,-2.55,s*.38);
      hatch(-s*.4,s*.5,5,s*.055,s*.12);
      break;
    case 'calavera':
      ctx.beginPath();ctx.ellipse(0,-s*.12,s*.78,s*.82,0,0,Math.PI*2);ctx.stroke();
      ctx.beginPath();ctx.moveTo(-s*.12,s*.18);ctx.lineTo(0,s*.36);ctx.lineTo(s*.12,s*.18);ctx.closePath();ctx.stroke();
      ctx.beginPath();ctx.moveTo(-s*.42,s*.58);ctx.quadraticCurveTo(0,s*.78,s*.42,s*.58);ctx.stroke();
      for(let q=-3;q<=3;q++){ctx.beginPath();ctx.moveTo(q*s*.12,s*.43);ctx.lineTo(q*s*.12,s*.66);ctx.stroke();}
      for(let q=-2;q<=2;q++){dot(q*s*.19,-s*.78,s*.018);}
      hatch(-s*.68,s*.28,5,s*.07,s*.15);
      break;
    case 'alas':
    case 'condor':
      for(const side of [-1,1]){
        for(let q=0;q<7;q++){
          const y=-s*.28+q*s*.17;
          ctx.beginPath();ctx.moveTo(side*s*.08,y);ctx.quadraticCurveTo(side*s*(.55+q*.035),y-s*.18,side*s*(.98-q*.055),y+s*.22);ctx.stroke();
          ctx.beginPath();ctx.moveTo(side*s*.25,y+s*.02);ctx.lineTo(side*s*(.78-q*.035),y+s*.2);ctx.stroke();
        }
      }
      break;
    case 'ancla':
      for(let q=0;q<7;q++){const y=-s*.52+q*s*.16;ctx.beginPath();ctx.ellipse(0,y,s*.09,s*.045,0,0,Math.PI*2);ctx.stroke();}
      ctx.beginPath();ctx.arc(0,s*.25,s*.58,.12,Math.PI-.12);ctx.stroke();
      hatch(-s*.4,s*.3,5,s*.075,s*.12);
      break;
    case 'serpiente':
    case 'dragon':
    case 'tigre':
      for(let q=0;q<7;q++){
        const y=-s*.62+q*s*.19;
        ctx.beginPath();ctx.arc(0,y,s*(.32+(q%2)*.04),Math.PI*.08,Math.PI*.92);ctx.stroke();
        ctx.beginPath();ctx.moveTo(-s*.22,y+s*.06);ctx.lineTo(-s*.36,y+s*.13);ctx.moveTo(s*.22,y+s*.06);ctx.lineTo(s*.36,y+s*.13);ctx.stroke();
      }
      for(let q=0;q<5;q++){dot(-s*.52+q*s*.26,s*.78,s*.014);}
      break;
    case 'leon':
    case 'puma':
      for(let q=0;q<12;q++){const a=q*Math.PI/6;ctx.beginPath();ctx.moveTo(Math.cos(a)*s*.48,Math.sin(a)*s*.48);ctx.quadraticCurveTo(Math.cos(a)*s*.82,Math.sin(a)*s*.82,Math.cos(a)*s*.92,Math.sin(a)*s*.92);ctx.stroke();}
      for(const side of [-1,1]){ctx.beginPath();ctx.moveTo(side*s*.12,s*.12);ctx.quadraticCurveTo(side*s*.48,s*.22,side*s*.58,s*.06);ctx.stroke();for(let q=0;q<3;q++)dot(side*s*(.48+q*.07),s*(.18+q*.06),s*.012);}
      break;
    case 'brujula':
    case 'mandala':
    case 'geometrico':
    case 'laberinto':
      for(let ring=1;ring<=3;ring++){ctx.beginPath();ctx.arc(0,0,s*(.22+ring*.18),0,Math.PI*2);ctx.stroke();}
      for(let q=0;q<16;q++){const a=q*Math.PI/8;ctx.beginPath();ctx.moveTo(Math.cos(a)*s*.68,Math.sin(a)*s*.68);ctx.lineTo(Math.cos(a)*s*.78,Math.sin(a)*s*.78);ctx.stroke();}
      break;
    case 'mariposa':
      for(const side of [-1,1]){for(let q=0;q<5;q++){ctx.beginPath();ctx.moveTo(0,-s*.2);ctx.quadraticCurveTo(side*s*(.2+q*.1),-s*(.55-q*.04),side*s*(.55+q*.07),-s*(.28-q*.05));ctx.stroke();}}
      break;
    case 'sol':
      for(let q=0;q<24;q++){const a=q*Math.PI/12;ctx.beginPath();ctx.moveTo(Math.cos(a)*s*.58,Math.sin(a)*s*.58);ctx.lineTo(Math.cos(a)*s*.72,Math.sin(a)*s*.72);ctx.stroke();}
      break;
    case 'reloj':
      for(let q=0;q<60;q++){const a=q*Math.PI/30;const r=q%5===0?s*.58:s*.62;ctx.beginPath();ctx.moveTo(Math.cos(a)*r,Math.sin(a)*r);ctx.lineTo(Math.cos(a)*s*.68,Math.sin(a)*s*.68);ctx.stroke();}
      break;
    case 'montanas':
      for(let q=0;q<5;q++){ctx.beginPath();ctx.moveTo(-s*.42+q*s*.13,s*.35);ctx.lineTo(-s*.12+q*s*.13,-s*.1);ctx.stroke();}
      break;
    default:
      // Microtrama de sombreado lateral y puntos de acabado para el resto del catálogo.
      hatch(-s*.52,s*.42,6,s*.09,s*.16);
      for(let q=0;q<5;q++)dot(s*.58+q*s*.035,-s*.35+q*s*.12,s*.012);
      break;
  }
  // Destellos pequeños estilo lámina de tatuajes tradicional.
  sparkle(-s*.92,-s*.72,s*.075);
  sparkle(s*.92,s*.58,s*.06);
  dot(-s*.78,s*.82,s*.018); dot(s*.78,-s*.82,s*.018);
  ctx.restore();
  ctx.restore();
}

const patternCache = new Map<string, THREE.CanvasTexture>();
const hex6 = (n: number) => '#' + n.toString(16).padStart(6, '0');
/** Textura de estampado en lienzo (128 px) repetible: telas con cuadros, rayas, camuflado, etc. */
export function patternTexture(kind: PatternKind, c1: number, c2: number): THREE.CanvasTexture {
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
  private forearms: THREE.Mesh[] = [];
  private limbKey = -1;
  private torsoKey = '';
  private legMeshes: THREE.Mesh[] = [];
  private skinLowerLegs: THREE.Mesh[] = [];
  private shoeMeshes: THREE.Mesh[] = [];
  private belly: THREE.Mesh;
  private blazerPanels = new THREE.Group();
  private blazerMaterial!: THREE.MeshStandardMaterial;
  private hem!: THREE.Mesh;
  private vMat = new THREE.MeshStandardMaterial({ color: 0xb87a55, roughness: 0.8 });
  private taper = 0;
  private baseTorsoPos = new WeakMap<THREE.BufferGeometry, Float32Array>();
  private jewels = new THREE.Group();
  private jewelMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.9, roughness: 0.22 });
  private gemMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, metalness: 0.2, roughness: 0.08 });
  private earMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.9, roughness: 0.22 });
  private earGem = new THREE.MeshStandardMaterial({ color: 0xbae6fd, metalness: 0.2, roughness: 0.08 });
  private chestOpen!: THREE.Mesh;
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
    pecs: THREE.Mesh[]; abs: THREE.Mesh[]; obl: THREE.Mesh[]; vlines: THREE.Mesh[]; lats: THREE.Mesh[]; traps: THREE.Mesh[];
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

    // Blazer de sastrería: tejido procedural + dos delanteros anchos,
    // solapas dobladas con volumen y botones. No son simples trazos planos.
    const fabricCanvas = document.createElement('canvas');
    fabricCanvas.width = 128; fabricCanvas.height = 128;
    const fabricCtx = fabricCanvas.getContext('2d');
    if (fabricCtx) {
      fabricCtx.fillStyle = '#b8b8b8';
      fabricCtx.fillRect(0, 0, 128, 128);
      for (let p = 0; p < 128; p += 4) {
        fabricCtx.strokeStyle = p % 8 === 0 ? 'rgba(20,24,30,0.12)' : 'rgba(255,255,255,0.10)';
        fabricCtx.lineWidth = 1;
        fabricCtx.beginPath(); fabricCtx.moveTo(p, 0); fabricCtx.lineTo(p, 128); fabricCtx.stroke();
        fabricCtx.beginPath(); fabricCtx.moveTo(0, p); fabricCtx.lineTo(128, p); fabricCtx.stroke();
      }
    }
    const fabricTexture = new THREE.CanvasTexture(fabricCanvas);
    fabricTexture.colorSpace = THREE.SRGBColorSpace;
    fabricTexture.wrapS = fabricTexture.wrapT = THREE.RepeatWrapping;
    fabricTexture.repeat.set(2, 3);
    this.blazerMaterial = new THREE.MeshStandardMaterial({
      color: 0x111827, map: fabricTexture, roughness: 0.84, metalness: 0.015,
      side: THREE.DoubleSide,
    });
    const frontPanel = (side: number) => {
      const shape = new THREE.Shape();
      shape.moveTo(side * 0.235, 0.275);
      shape.lineTo(side * 0.075, 0.265);
      shape.lineTo(side * 0.045, 0.205);
      shape.lineTo(side * 0.125, 0.115);
      shape.lineTo(side * 0.078, -0.255);
      shape.lineTo(side * 0.218, -0.285);
      shape.lineTo(side * 0.232, -0.015);
      shape.lineTo(side * 0.175, 0.105);
      shape.closePath();
      return shape;
    };
    const lapelFold = (side: number) => {
      const shape = new THREE.Shape();
      shape.moveTo(side * 0.075, 0.265);
      shape.lineTo(side * 0.045, 0.205);
      shape.lineTo(side * 0.125, 0.115);
      shape.lineTo(side * 0.178, 0.205);
      shape.lineTo(side * 0.235, 0.275);
      shape.lineTo(side * 0.155, 0.255);
      shape.closePath();
      return shape;
    };
    const tailoredExtrude = (shape: THREE.Shape) => new THREE.ExtrudeGeometry(shape, {
      depth: 0.014, bevelEnabled: true, bevelSegments: 2,
      steps: 1, bevelSize: 0.006, bevelThickness: 0.006,
    });
    for (const side of [-1, 1]) {
      const panel = new THREE.Mesh(tailoredExtrude(frontPanel(side)), this.blazerMaterial);
      panel.position.set(0, 1.15, 0.132);
      panel.renderOrder = 3;
      panel.castShadow = true;
      panel.receiveShadow = true;
      this.blazerPanels.add(panel);
      const fold = new THREE.Mesh(tailoredExtrude(lapelFold(side)), this.blazerMaterial);
      fold.position.set(0, 1.15, 0.151);
      fold.renderOrder = 4;
      fold.castShadow = true;
      this.blazerPanels.add(fold);
    }
    const buttonMat = new THREE.MeshStandardMaterial({ color: 0x292524, metalness: 0.38, roughness: 0.42 });
    for (const y of [0.035, -0.055, -0.145]) {
      const button = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), buttonMat);
      button.position.set(0.092, 1.15 + y, 0.17);
      button.scale.set(1, 1, 0.45);
      this.blazerPanels.add(button);
    }
    this.blazerPanels.visible = false;
    body.add(this.blazerPanels);
    // Faldón del saco/blazer (cubre la cadera) y V de piel entre las solapas sobre el torso de tela.
    this.hem = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.2, 0.2, 24), this.jacketMat);
    this.hem.scale.set(1.28, 1, 0.82); this.hem.position.set(0, 0.79, 0); this.hem.visible = false; this.hem.castShadow = true;
    body.add(this.hem);
    const vShape = new THREE.Shape();
    vShape.moveTo(-0.09, 0.28); vShape.lineTo(0.09, 0.28); vShape.lineTo(0.082, -0.27); vShape.lineTo(-0.082, -0.27); vShape.closePath();
    this.chestOpen = new THREE.Mesh(new THREE.ShapeGeometry(vShape), this.skinMat);
    this.chestOpen.position.set(0, 1.15, 0.1305); this.chestOpen.visible = false; this.chestOpen.renderOrder = 2;
    body.add(this.chestOpen);

    this.buildGlasses(rig);
    this.buildDetails(rig);
    this.buildMuscles(rig);
    this.buildJewelry(rig);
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
    this.hairExtra.add(pomp, longBack, mohawk);
    // Peinados adicionales con siluetas 3D distintas y mechones.
    const addStyle = (name: string, parts: Array<{x:number;y:number;z:number;sx:number;sy:number;sz:number;strand?:boolean;r?:number}>) => {
      const group = new THREE.Group(); group.name = 'hair-' + name;
      for (const p of parts) {
        const geo = p.strand ? new THREE.CapsuleGeometry(0.018,0.12,3,7) : new THREE.SphereGeometry(p.r ?? 0.075,12,9);
        const mesh = new THREE.Mesh(geo,hairMat); mesh.position.set(p.x,p.y,p.z); mesh.scale.set(p.sx,p.sy,p.sz); group.add(mesh);
      }
      const f = HAIR_GROW[name] ?? 1;
      group.scale.setScalar(f); group.position.set(0, 0.18 * (1 - f), 0);
      group.visible = false; this.hairExtra.add(group);
    };
    // Cascos de pelo que sí envuelven la cabeza (la esfera del cráneo mide ~0.15 de radio): corto a los lados, más volumen arriba.
    const addHairDome = (name:string,sy:number,y:number,z:number) =>
      addStyle(name,[{x:0,y,z,sx:.98,sy,sz:.93,r:.148},{x:-.1,y:y-.07,z:z-.01,sx:.55,sy:.9,sz:.75},{x:.1,y:y-.07,z:z-.01,sx:.55,sy:.9,sz:.75}]);
    addHairDome('fade',.92,.225,-.03); addHairDome('crew',.84,.222,-.03);
    addHairDome('undercut',1.0,.23,-.03); addHairDome('slickback',1.0,.228,-.045); addHairDome('sidepart',.95,.226,-.03);
    addStyle('curly',[...Array.from({length:13},(_,i)=>({x:Math.cos(i*Math.PI*2/13)*.095,y:.24+Math.sin(i*Math.PI*2/13)*.045,z:Math.sin(i*Math.PI*2/13)*.075,sx:.72,sy:.72,sz:.72})),{x:0,y:.285,z:.015,sx:1.05,sy:.65,sz:1}]);
    addStyle('afro',[...Array.from({length:19},(_,i)=>({x:Math.cos(i*Math.PI*2/19)*.105,y:.26+Math.sin(i*Math.PI*2/19)*.055,z:Math.sin(i*Math.PI*2/19)*.085,sx:.78,sy:.78,sz:.78})),{x:0,y:.27,z:0,sx:1.28,sy:.82,sz:1.2}]);
    addStyle('braids',[{x:0,y:.225,z:-.03,sx:.98,sy:.9,sz:.93,r:.148},...Array.from({length:9},(_,i)=>{const th=(65+i*(230/8))*Math.PI/180;return {x:Math.sin(th)*.135,y:.085,z:Math.cos(th)*.12,sx:1,sy:1.7,sz:1,strand:true};})]);
    addStyle('mullet',[{x:0,y:.228,z:-.03,sx:.98,sy:1.0,sz:.93,r:.148},{x:0,y:.07,z:-.12,sx:1.5,sy:1.9,sz:.9,r:.075},{x:-.11,y:.11,z:-.06,sx:.55,sy:1.2,sz:.8},{x:.11,y:.11,z:-.06,sx:.55,sy:1.2,sz:.8}]);
    addStyle('bun',[{x:0,y:.225,z:-.03,sx:.98,sy:.9,sz:.93,r:.148},{x:0,y:.365,z:-.07,sx:1,sy:1,sz:1,r:.075}]);
    rig.headGroup.add(this.hairExtra);

    // tatuajes: un lienzo transparente por zona
    const mk = (): [HTMLCanvasElement, THREE.CanvasTexture] => {
      const c = document.createElement('canvas');
      c.width = 512; c.height = 512;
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
      for (const c of pivot.children) { const fm = c as THREE.Mesh; if (fm.isMesh && fm.material === this.skinMat) this.forearms.push(fm); }
      const upper = new THREE.Mesh(createMuscularLimbGeometry(0.3, limbProfileFor(UPPER_ARM_PROFILE, 0.17)), this.skinMat);
      upper.position.y = -0.14; upper.visible = false;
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
      const lower = new THREE.Mesh(createMuscularLimbGeometry(0.76, limbProfileFor(LEG_PROFILE, 0.17), 18, 26), this.skinMat);
      lower.position.y = -0.38; lower.visible = false;
      pivot.add(lower);
      this.skinLowerLegs.push(lower);
    }
  }

  /** Joyería: anillos en ambas manos y aretes en ambas orejas; solo se muestra el estilo equipado. */
  private buildJewelry(rig: PlayerRig) {
    const J = this.jewelMat, G = this.gemMat;
    for (const pivot of [rig.leftArmPivot, rig.rightArmPivot]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.008, 8, 18), J);
      band.rotation.x = Math.PI / 2; band.position.set(0.0, -0.515, 0.0); band.name = 'j-band';
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.016, 0), G);
      gem.position.set(0.0, -0.515, 0.036); gem.name = 'j-gem';
      for (const m of [band, gem]) { m.visible = false; pivot.add(m); }
    }
    for (const sd of [-1, 1]) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.004, 8, 16), this.earMat);
      hoop.position.set(sd * 0.13, 0.135, 0.005); hoop.rotation.y = Math.PI / 2; hoop.name = 'j-hoop';
      const stud = new THREE.Mesh(new THREE.OctahedronGeometry(0.011, 0), this.earGem);
      stud.position.set(sd * 0.133, 0.15, 0.005); stud.name = 'j-stud';
      const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), this.earMat);
      pearl.position.set(sd * 0.133, 0.15, 0.005); pearl.name = 'j-pearl';
      for (const m of [hoop, stud, pearl]) { m.visible = false; rig.headGroup.add(m); }
    }
  }

  private applyJewelry() {
    const ring = this.item('ring'), ear = this.item('earring');
    const rs = ring.id === 'ring_none' ? '' : ring.jewelStyle ?? 'band';
    const es = ear.id === 'earring_none' ? '' : ear.jewelStyle ?? 'stud';
    const metal = ring.color ?? 0xfacc15;
    // anillo: el metal y la gema vienen del anillo; aretes usan su propio color
    const toggle = (root: THREE.Object3D) => root.children.forEach((c) => {
      if (c.name === 'j-band') c.visible = rs !== '';
      else if (c.name === 'j-gem') c.visible = rs === 'gem';
      else if (c.name === 'j-hoop') c.visible = es === 'hoop';
      else if (c.name === 'j-stud') c.visible = es === 'stud';
      else if (c.name === 'j-pearl') c.visible = es === 'pearl';
    });
    toggle(this.rig.leftArmPivot); toggle(this.rig.rightArmPivot); toggle(this.rig.headGroup);
    this.jewelMat.color.setHex(metal);
    this.gemMat.color.setHex(ring.color2 ?? 0xdc2626);
    this.earMat.color.setHex(ear.color ?? 0xfacc15);
    this.earGem.color.setHex(ear.color ?? 0xbae6fd);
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
      abs: Array.from({ length: 8 }, () => mk(0.042, body)),
      obl: [mk(0.06, body), mk(0.06, body)],
      vlines: [0, 1, 2].map(() => { const v = new THREE.Mesh(new THREE.CapsuleGeometry(0.007, 0.1, 3, 6), this.vMat); v.visible = false; body.add(v); return v; }),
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

  /** Estrecha la parte baja de una malla de torso (x' = x·(1 + t·y/0.28)); conserva las posiciones base. */
  private warpTaper(mesh: THREE.Mesh, t: number) {
    const geo = mesh.geometry as THREE.BufferGeometry;
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    let base = this.baseTorsoPos.get(geo);
    if (!base) { base = Float32Array.from(pos.array as ArrayLike<number>); this.baseTorsoPos.set(geo, base); (geo.userData as { taper?: number }).taper = -1; }
    const ud = geo.userData as { taper?: number };
    if (ud.taper !== undefined && Math.abs(ud.taper - t) < 0.002) return;
    ud.taper = t;
    const yc = mesh.position.y - 1.15; // la camiseta está unos cm más arriba
    for (let i = 0; i < pos.count; i++) {
      const y = base[i * 3 + 1];
      pos.setX(i, base[i * 3] * (1 + t * ((y + yc) / 0.28)));
      pos.setY(i, y); pos.setZ(i, base[i * 3 + 2]);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
  }

  /** Reconstruye brazos y piernas cuando cambia el desarrollo muscular (el grosor global lo da la escala del pivote). */
  private refreshLimbs(sMus: number) {
    const key = Math.round(sMus * 10);
    if (key === this.limbKey) return;
    this.limbKey = key;
    const mus = key / 10;
    const swap = (mesh: THREE.Mesh | undefined, geo: THREE.BufferGeometry) => { if (!mesh) return; mesh.geometry.dispose(); mesh.geometry = geo; };
    const upper = limbProfileFor(UPPER_ARM_PROFILE, mus);
    const fore = limbProfileFor(FOREARM_PROFILE, mus);
    const leg = limbProfileFor(LEG_PROFILE, mus);
    for (const i of [0, 2]) { swap(this.sleeves[i], createMuscularLimbGeometry(0.3, upper)); swap(this.skinArms[i], createMuscularLimbGeometry(0.3, upper)); }
    for (const f of this.forearms) swap(f, createMuscularLimbGeometry(0.28, fore));
    for (const l of this.legMeshes) swap(l, createMuscularLimbGeometry(0.76, leg, 18, 26));
    for (const l of this.skinLowerLegs) swap(l, createMuscularLimbGeometry(0.76, leg, 18, 26));
  }

  private updateMuscles() {
    const M = this.muscles;
    if (!M) return;
    // Los músculos ahora forman parte de las mallas del torso y los miembros: se ocultan las piezas superpuestas antiguas.
    for (const group of Object.values(M)) for (const mesh of group as THREE.Mesh[]) mesh.visible = false;
    this.belly.visible = false;
    return;
    // eslint-disable-next-line no-unreachable
    const m = this.morph;
    const s = Math.min(1, Math.max(0, (m.muscle - 0.1) / 0.9));
    const k = 0.5 + 0.8 * s;
    const torso = this.item('torso');
    const legs = this.item('legs');
    const bare = !!torso.bare;
    const sleeve = torso.sleeves ?? 'long';
    const tMat = bare && !torso.openFront ? this.skinMat : this.jacketMat;
    const tight = bare || !torso.loose;
    const side = (i: number) => (i === 0 ? -1 : 1);
    const set = (mesh: THREE.Mesh, vis: boolean, mat: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
      mesh.visible = vis; mesh.material = mat; mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz);
    };
    const tp = this.taper;
    const tw = (y: number) => 1 + tp * ((y - 1.15) / 0.28); // ancho de la V a cada altura
    M.pecs.forEach((p, i) => set(p, tight && !torso.openFront && s > 0.4, tMat, side(i) * 0.108 * m.chest * tw(1.3), 1.3, 0.1 * m.depth, k * 1.3, k * 1.0, k * 0.66));
    const def = 0.3 + 0.7 * m.lean;
    const showAbs = tight && s > 0.3 && m.lean > 0.3 && m.belly < 0.2;
    M.abs.forEach((a, i) => {
      const row = Math.floor(i / 2), col = i % 2 ? 1 : -1, y = 1.215 - row * 0.068;
      set(a, showAbs, torso.openFront ? this.skinMat : tMat, col * (0.046 - row * 0.003) * m.chest * tw(y), y, 0.114 * m.depth, k * 1.3, k * 1.0, 0.62 * k * def);
    });
    M.obl.forEach((o, i) => set(o, showAbs && s > 0.5, torso.openFront ? this.skinMat : tMat, side(i) * 0.15 * m.chest * tw(1.03), 1.03, 0.06 * m.depth, 0.55 * k, 1.5, 0.8));
    // la "V" ilíaca: dos surcos que bajan hacia la cadera
    M.vlines.forEach((v, i) => {
      if (i === 2) {
        // línea central entre pectorales y abdominales
        v.visible = showAbs && s > 0.45 && bare && !torso.openFront;
        v.position.set(0, 1.17, 0.131 * m.depth); v.rotation.set(0, 0, 0); v.scale.set(1, 3.3, 1);
        return;
      }
      v.visible = showAbs && s > 0.45 && bare && !torso.openFront;
      v.material = this.vMat; v.position.set(side(i) * 0.075 * m.chest * tw(0.93), 0.93, 0.131 * m.depth); v.rotation.set(0, 0, side(i) * 0.75); v.scale.set(1.2, 1.3, 1.2);
    });
    M.lats.forEach((l, i) => set(l, s > 0.2, tMat, side(i) * 0.222 * m.chest * tw(1.22), 1.22, -0.02, 0.55 * k, 1.3, 0.85));
    M.traps.forEach((t, i) => set(t, s > 0.3, tMat, side(i) * 0.085, 1.445, -0.01, 1.4 * k, 0.65 * k, 1.1 * k));
    const armMat = sleeve === 'long' ? this.jacketMat : this.skinMat;
    M.delt.forEach((d, i) => set(d, s > 0.45, sleeve === 'none' ? this.skinMat : this.jacketMat, 0, -0.005, 0, k * 0.78, k * 0.74, k * 0.78));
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
    this.blazerPanels.scale.set(m.chest, 1, m.depth);
    this.hem.scale.set(1.28 * m.chest, 1, 0.82 * m.depth);
    this.chestOpen.scale.set(m.chest, 1, 1); this.chestOpen.position.z = 0.1305 * m.depth;
    this.chain.scale.set(m.chest, 1, m.depth);
    this.details.scale.set(m.chest, 1, m.depth);
    // Forma de V: hombros/pecho anchos y cintura estrecha (se deforma la malla del torso y la camiseta interior).
    const lean = Math.min(1, Math.max(0, (m.muscle - 0.1) / 0.9));
    const sMusArm = lean;
    this.taper = lean * 0.2 * (0.55 + 0.45 * m.lean) * (1 - Math.min(1, m.belly * 1.5));
    if (this.tee) this.warpTaper(this.tee, this.taper);
    // Torso y miembros: la malla se reconstruye según músculo, definición y barriga (mínimo al inicio).
    const sMus = Math.min(1, Math.max(0, (m.muscle - 0.1) / 0.9));
    const tKey = Math.round(sMus * 20) + '|' + Math.round(m.lean * 10) + '|' + Math.round(m.belly * 20);
    if (tKey !== this.torsoKey) {
      this.torsoKey = tKey;
      updateAthleticTorso(r.torso.geometry, 0.46, 0.56, 0.26, { muscle: sMus, lean: m.lean, belly: m.belly });
    }
    this.refreshLimbs(sMus);
    // el hombro del torso ya trae la forma en V: el brazo se coloca pegado a su borde
    const armX = 0.23 * (0.98 + 0.09 * sMusArm) * m.chest + 0.05 * m.arm;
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
    rig.torso.material = bare && !torso.openFront ? this.skinMat : this.jacketMat;
    const blazer = !!torso.lapel || (!!torso.openFront && torso.id.startsWith('torso_blazer'));
    this.hem.visible = blazer;
    this.chestOpen.visible = !!torso.openFront;
    if (torso.color !== undefined) {
      if (!bare || torso.openFront) this.setPattern(this.jacketMat, torso, 0x647078);
      if (torso.openFront) { this.jacketMat.map = this.blazerMaterial.map; this.jacketMat.needsUpdate = true; }
      this.blazerMaterial.color.setHex(torso.color);
    }
    this.details.children.forEach((c) => {
      c.visible = !bare && ((c.name === 'tie' && torso.tie !== undefined) || (c.name === 'lapel' && !!torso.lapel) || (c.name === 'zip' && !!torso.zip));
    });
    if (torso.tie !== undefined) this.detailMats.tie.color.setHex(torso.tie);
    if (torso.color !== undefined) this.detailMats.lapel.color.setHex(torso.color).multiplyScalar(0.55);
    if (this.tee) this.tee.visible = !bare && !!torso.tee;
    this.blazerPanels.visible = !!torso.openFront;
    if (this.belt) this.belt.visible = !blazer;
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
      m.scale.set(legs.shorts ? 1.05 : 1, sl, legs.shorts ? 1.05 : 1); m.position.y = -0.38 * sl;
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
    this.applyJewelry();
    this.applyHairStyle();
    this.applyGrowth();
    this.applyTattoos(bare, sleeve);
    this.updateBodyMorph(this.morph);
  }

  private applyHairStyle() {
    const hair = this.item('hair');
    const style = hair.hairStyle ?? 'short';
    const cap = this.cap.visible;
    for (const m of this.baseHair) m.visible = !cap && (style === 'short' || style === 'buzz' || style === 'long' || style === 'pompadour');
    const byName = (n: string) => this.hairExtra.getObjectByName(n);
    byName('hair-pompadour')!.visible = !cap && style === 'pompadour';
    byName('hair-long')!.visible = style === 'long';
    byName('hair-mohawk')!.visible = !cap && style === 'mohawk';
    for (const extra of ['fade','crew','undercut','curly','afro','braids','sidepart','slickback','mullet','bun']) {
      const mesh = byName('hair-' + extra);
      if (mesh) mesh.visible = !cap && style === extra;
    }
    const f = this.item('facial').facialStyle ?? 'none';
    this.beard.visible = f !== 'none';
    this.beard.children.forEach((c) => (c.visible = c.name === 'beard-' + f));
  }

  private applyGrowth() {
    const style = this.item('hair').hairStyle ?? 'short';
    const g = this.hairGrowth;
    if (style === 'buzz') for (const m of this.baseHair) m.scale.set(0.95 * (0.8 + 0.2 * g), 0.55 + 0.45 * g, 1.02 * (0.8 + 0.2 * g));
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
