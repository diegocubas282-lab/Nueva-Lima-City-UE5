/**
 * Datos deterministas de arquitectura agrupados por sector espacial.
 *
 * Esta capa no crea ni destruye meshes: conserva las recetas necesarias para que
 * el siguiente paso pueda reconstruir una manzana sin depender de objetos Three.js
 * que ya hayan sido liberados.
 */
export const CITY_SECTOR_SIZE = 128;

export interface CityBuildingRecipe {
  readonly id: string;
  readonly kind: 'fixed' | 'filler';
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
  readonly height: number;
  readonly baseY: number;
  readonly style: string;
  readonly color: number;
  /** Semilla estable para cualquier variación visual futura del edificio. */
  readonly seed: number;
}

export interface CitySectorDefinition {
  readonly key: string;
  readonly centerX: number;
  readonly centerZ: number;
  readonly buildings: CityBuildingRecipe[];
}

export type CitySectorRegistry = Map<string, CitySectorDefinition>;

export function citySectorKey(x: number, z: number): string {
  const sx = Math.floor(x / CITY_SECTOR_SIZE);
  const sz = Math.floor(z / CITY_SECTOR_SIZE);
  return `city:${sx}:${sz}`;
}

export function registerCityBuilding(
  registry: CitySectorRegistry,
  recipe: CityBuildingRecipe,
): void {
  const key = citySectorKey(recipe.x, recipe.z);
  let sector = registry.get(key);
  if (!sector) {
    const [sx, sz] = key.split(':').slice(1).map(Number);
    sector = {
      key,
      centerX: (sx + 0.5) * CITY_SECTOR_SIZE,
      centerZ: (sz + 0.5) * CITY_SECTOR_SIZE,
      buildings: [],
    };
    registry.set(key, sector);
  }
  sector.buildings.push(Object.freeze({ ...recipe }));
}
