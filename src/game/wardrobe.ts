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
export type TattooArt = 'tribal' | 'calavera' | 'alas' | 'rosa' | 'ancla' | 'lima' | 'estrella' | 'cruz' | 'brujula' | 'rayo' | 'ola' | 'sol' | 'geometrico' | 'corona' | 'serpiente' | 'condor' | 'leon' | 'dragon' | 'fenix' | 'reloj' | 'daga' | 'mandala' | 'montanas' | 'puma' | 'mariposa' | 'rosas' | 'caligrafia' | 'laberinto' | 'tigre';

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
  openFront?: boolean; // blazer abierto: solapas visibles y pecho descubierto
  shorts?: boolean;
  hairStyle?: 'short' | 'buzz' | 'bald' | 'pompadour' | 'long' | 'mohawk' | 'fade' | 'crew' | 'undercut' | 'curly' | 'afro' | 'braids' | 'sidepart' | 'slickback' | 'mullet' | 'bun';
  facialStyle?: 'none' | 'goatee' | 'full' | 'mustache';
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
  I({ id: 'torso_default', slot: 'torso', store: 'barrio', name: 'Casaca gris con capucha', price: 0, respect: 1, appeal: 0, color: 0x647078, sleeves: 'long', hood: true, tee: true }),
  I({ id: 'torso_bare', slot: 'torso', store: 'barrio', name: 'Sin polo', price: 0, respect: 0, appeal: 2, bare: true, sleeves: 'none' }),
  I({ id: 'torso_polo_blanco', slot: 'torso', store: 'barrio', name: 'Polo blanco', price: 25, respect: 0, appeal: 1, color: 0xe5e7eb, sleeves: 'short' }),
  I({ id: 'torso_polo_negro', slot: 'torso', store: 'barrio', name: 'Polo negro', price: 25, respect: 1, appeal: 1, color: 0x1f2937, sleeves: 'short' }),
  I({ id: 'torso_tank', slot: 'torso', store: 'barrio', name: 'Camiseta sin mangas', price: 20, respect: 0, appeal: 3, color: 0xdc2626, sleeves: 'none' }),
  I({ id: 'torso_buzo', slot: 'torso', store: 'barrio', name: 'Buzo con capucha', price: 60, respect: 2, appeal: 0, color: 0x6b7280, sleeves: 'long', hood: true, tee: true }),
  I({ id: 'torso_polera_dep', slot: 'torso', store: 'urbano', name: 'Polera deportiva', price: 110, respect: 4, appeal: 4, color: 0x2563eb, sleeves: 'short' }),
  I({ id: 'torso_bomber', slot: 'torso', store: 'urbano', name: 'Casaca bomber', price: 190, respect: 7, appeal: 5, color: 0x15803d, sleeves: 'long', tee: true }),
  I({ id: 'torso_hoodie_neon', slot: 'torso', store: 'urbano', name: 'Hoodie neón', price: 150, respect: 5, appeal: 6, color: 0xdb2777, sleeves: 'long', hood: true, tee: true }),
  I({ id: 'torso_camisa', slot: 'torso', store: 'elegante', name: 'Camisa blanca', price: 260, respect: 8, appeal: 9, color: 0xf8fafc, sleeves: 'long' }),
  I({ id: 'torso_saco_negro', slot: 'torso', store: 'elegante', name: 'Saco negro', price: 520, respect: 16, appeal: 14, color: 0x111827, sleeves: 'long', tee: true }),
  I({ id: 'torso_saco_azul', slot: 'torso', store: 'elegante', name: 'Saco azul marino', price: 480, respect: 14, appeal: 13, color: 0x1e3a8a, sleeves: 'long', tee: true }),
  I({ id: 'torso_blazer_abierto', slot: 'torso', store: 'elegante', name: 'Blazer abierto · sin polo', price: 620, respect: 17, appeal: 15, color: 0x111827, sleeves: 'long', bare: true, openFront: true }),
  I({ id: 'torso_blazer_abierto_azul', slot: 'torso', store: 'elegante', name: 'Blazer azul abierto · sin polo', price: 590, respect: 16, appeal: 14, color: 0x1e3a8a, sleeves: 'long', bare: true, openFront: true }),
  I({ id: 'torso_casaca_cuero', slot: 'torso', store: 'urbano', name: 'Casaca de cuero', price: 340, respect: 9, appeal: 8, color: 0x292524, sleeves: 'long', tee: true }),
  I({ id: 'torso_camisa_abierta', slot: 'torso', store: 'urbano', name: 'Camisa abierta', price: 160, respect: 5, appeal: 6, color: 0x0f766e, sleeves: 'long', bare: true, openFront: true }),
  I({ id: 'torso_polo_vino', slot: 'torso', store: 'barrio', name: 'Polo color vino', price: 35, respect: 1, appeal: 2, color: 0x7f1d1d, sleeves: 'short' }),
  I({ id: 'torso_polo_verde', slot: 'torso', store: 'barrio', name: 'Polo verde', price: 35, respect: 1, appeal: 2, color: 0x166534, sleeves: 'short' }),
  I({ id: 'torso_chaqueta_denim', slot: 'torso', store: 'urbano', name: 'Chaqueta denim', price: 240, respect: 7, appeal: 6, color: 0x1d4ed8, sleeves: 'long', tee: true }),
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
];
export const ITEMS_BY_ID: Record<string, WardrobeItem> = Object.fromEntries(CATALOG.map((i) => [i.id, i]));

export const DEFAULT_EQUIPPED: Record<SlotId, string> = {
  hair: 'hair_short', facial: 'facial_none', torso: 'torso_default', legs: 'legs_default', shoes: 'shoes_default',
  cap: 'cap_none', glasses: 'glasses_shades', watch: 'watch_none', chain: 'chain_none', backpack: 'backpack_default',
};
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
  ctx.restore();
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
  private blazerPanels = new THREE.Group();
  private blazerMaterial!: THREE.MeshStandardMaterial;
  private cap = new THREE.Group();
  private chain: THREE.Mesh;
  private watch: THREE.Mesh;
  private beard = new THREE.Group();
  private hairExtra = new THREE.Group();
  private tattooCanvases: Record<TattooZone, HTMLCanvasElement>;
  private tattooTex: Record<TattooZone, THREE.CanvasTexture>;
  private tattooMeshes: Record<TattooZone, THREE.Mesh>;
  private morph: BodyMorph = { chest: 1, depth: 1, arm: 1, leg: 1, belly: 0, shoulder: 1 };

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

    // accesorios
    const capMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.8 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.152, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), capMat);
    dome.position.set(0, 0.215, 0);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.012, 20, 1, false, -Math.PI / 2, Math.PI), capMat);
    brim.scale.set(1, 1, 1.25);
    brim.position.set(0, 0.215, 0.1);
    brim.rotation.y = 0;
    this.cap.add(dome, brim);
    this.cap.userData.mat = capMat;
    this.cap.visible = false;
    rig.headGroup.add(this.cap);

    this.chain = new THREE.Mesh(
      new THREE.TorusGeometry(0.12, 0.009, 8, 24),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.9, roughness: 0.25 })
    );
    this.chain.position.set(0, 1.37, 0.04);
    this.chain.rotation.x = Math.PI / 2 - 0.35;
    this.chain.visible = false;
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
    this.beard.add(full, goatee, mustache);
    rig.headGroup.add(this.beard);

    const pomp = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), hairMat);
    pomp.scale.set(1.15, 0.6, 1.5); pomp.position.set(0, 0.31, 0.04); pomp.name = 'hair-pompadour';
    const longBack = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), hairMat);
    longBack.scale.set(1.0, 1.7, 0.6); longBack.position.set(0, 0.1, -0.1); longBack.name = 'hair-long';
    const mohawk = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.11, 0.27), hairMat);
    mohawk.position.set(0, 0.33, -0.01); mohawk.name = 'hair-mohawk';
    this.hairExtra.add(pomp, longBack, mohawk);
    // Peinados adicionales con siluetas 3D distintas y mechones.
    const addStyle = (name: string, parts: Array<{x:number;y:number;z:number;sx:number;sy:number;sz:number;strand?:boolean}>) => {
      const group = new THREE.Group(); group.name = 'hair-' + name;
      for (const p of parts) {
        const geo = p.strand ? new THREE.CapsuleGeometry(0.018,0.12,3,7) : new THREE.SphereGeometry(0.075,10,8);
        const mesh = new THREE.Mesh(geo,hairMat); mesh.position.set(p.x,p.y,p.z); mesh.scale.set(p.sx,p.sy,p.sz); group.add(mesh);
      }
      group.visible = false; this.hairExtra.add(group);
    };
    const addHairDome = (name:string,rx:number,ry:number,rz:number,y:number,z:number) =>
      addStyle(name,[{x:0,y,z,sx:rx,sy:ry,sz:rz},{x:-.09,y:y-.035,z,sx:.55,sy:.5,sz:.65},{x:.09,y:y-.035,z,sx:.55,sy:.5,sz:.65}]);
    addHairDome('fade',.98,.48,.9,.25,.02); addHairDome('crew',.94,.36,.88,.245,.01);
    addHairDome('undercut',1.02,.58,.92,.265,.015); addHairDome('slickback',1.02,.55,1.05,.26,-.005); addHairDome('sidepart',.98,.48,.94,.255,.015);
    addStyle('curly',[...Array.from({length:13},(_,i)=>({x:Math.cos(i*Math.PI*2/13)*.095,y:.24+Math.sin(i*Math.PI*2/13)*.045,z:Math.sin(i*Math.PI*2/13)*.075,sx:.72,sy:.72,sz:.72})),{x:0,y:.285,z:.015,sx:1.05,sy:.65,sz:1}]);
    addStyle('afro',[...Array.from({length:19},(_,i)=>({x:Math.cos(i*Math.PI*2/19)*.105,y:.26+Math.sin(i*Math.PI*2/19)*.055,z:Math.sin(i*Math.PI*2/19)*.085,sx:.78,sy:.78,sz:.78})),{x:0,y:.27,z:0,sx:1.28,sy:.82,sz:1.2}]);
    addStyle('braids',[...Array.from({length:7},(_,i)=>({x:(i-3)*.034,y:.245,z:.065-Math.abs(i-3)*.008,sx:.34,sy:1.35,sz:.42,strand:true})),{x:0,y:.13,z:-.09,sx:.8,sy:1.3,sz:.65}]);
    addStyle('mullet',[{x:0,y:.27,z:.01,sx:1,sy:.55,sz:.92},{x:0,y:.09,z:-.12,sx:.95,sy:1.4,sz:.62},{x:-.1,y:.12,z:-.1,sx:.45,sy:1.15,sz:.65},{x:.1,y:.12,z:-.1,sx:.45,sy:1.15,sz:.65}]);
    addStyle('bun',[{x:0,y:.25,z:-.01,sx:.95,sy:.48,sz:.9},{x:0,y:.32,z:-.14,sx:.48,sy:.5,sz:.48}]);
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
      const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.28, 6, 12), this.skinMat);
      lower.position.y = -0.5; lower.visible = false;
      pivot.add(lower);
      this.skinLowerLegs.push(lower);
    }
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

  setHairColor(hex: number) { this.hairColor = hex; this.rig.hairMaterial.color.setHex(hex); }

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
    this.chain.scale.set(m.chest, 1, m.depth);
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
    if (torso.color !== undefined) {
      if (!bare || torso.openFront) this.jacketMat.color.setHex(torso.color);
      this.blazerMaterial.color.setHex(torso.color);
    }
    if (this.tee) this.tee.visible = !bare && !!torso.tee;
    this.blazerPanels.visible = !!torso.openFront;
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
    rig.outfitMaterials.pants.color.setHex(legs.color ?? 0x34495e);
    this.legMeshes.forEach((m, idx) => {
      if (legs.shorts) { m.scale.y = 0.55; m.position.y = -0.2; } else { m.scale.y = 1; m.position.y = -0.37; }
      this.skinLowerLegs[idx].visible = !!legs.shorts;
    });
    rig.outfitMaterials.shoes.color.setHex(shoes.color ?? 0xd6d4cc);

    // Accesorios
    const capItem = this.item('cap');
    this.cap.visible = capItem.id !== 'cap_none';
    if (capItem.color !== undefined) (this.cap.userData.mat as THREE.MeshStandardMaterial).color.setHex(capItem.color);
    const glasses = this.item('glasses');
    this.baseShades.forEach((m) => (m.visible = glasses.id === 'glasses_shades'));
    const chain = this.item('chain');
    this.chain.visible = chain.id !== 'chain_none' && !torso.hood;
    const watch = this.item('watch');
    this.watch.visible = watch.id !== 'watch_none';
    if (watch.color !== undefined) (this.watch.material as THREE.MeshStandardMaterial).color.setHex(watch.color);
    const bp = this.item('backpack');
    this.backpack.forEach((m) => (m.visible = bp.id === 'backpack_default'));

    // Gorra: el pelo base se oculta bajo la gorra para evitar atravesar la malla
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
