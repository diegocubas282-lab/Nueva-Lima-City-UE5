/** Eje de la Bajada Armendáriz: una curva suave (arco hacia tierra) del borde urbano a la Costa Verde. */
export const ARM = { z0: 55, z1: 225, x0: -265, x1: -335, bow: 26, halfRoad: 13, yTop: 0.12, yBottom: -23.68 };

export const armT = (z: number) => Math.min(1, Math.max(0, (z - ARM.z0) / (ARM.z1 - ARM.z0)));

export function armendarizCenterX(z: number): number {
  const t = armT(z);
  return ARM.x0 + (ARM.x1 - ARM.x0) * t + ARM.bow * Math.sin(Math.PI * t) ** 2;
}

export const armendarizHeight = (z: number) => ARM.yTop + (ARM.yBottom - ARM.yTop) * armT(z);

/** Puntos del eje para rutas de tráfico, GPS y mapas. */
export function armendarizPath(steps = 8): Array<[number, number]> {
  return Array.from({ length: steps + 1 }, (_, i): [number, number] => {
    const z = ARM.z0 + ((ARM.z1 - ARM.z0) * i) / steps;
    return [armendarizCenterX(z), z];
  });
}
