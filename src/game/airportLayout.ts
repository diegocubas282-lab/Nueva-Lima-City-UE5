/** Plano del Aeropuerto Jorge Chávez. Lo comparten la escena, el GPS, los mapas y la cinemática. */
export const AIRPORT = {
  north: -1085,
  south: -875,
  minX: -288,
  maxX: 190,
  runwayZ: -1045,
  runwayFrom: -275,
  runwayTo: 175,
  apronZ: -982,
  terminal: { x: -195, z: -935, w: 84, d: 26, h: 12 },
  taxiwaysX: [-235, 25],
  gateX: -195,
};

/** Vías de acceso (x, z) transitables por vehículos. */
export const AIRPORT_ROADS: Array<Array<[number, number]>> = [
  [[-195, -855], [-195, -875], [-195, -905]],
  [[-195, -905], [-110, -905], [-35, -905]],
];

export const isAirport = (x: number, z: number) => z < AIRPORT.south && x > AIRPORT.minX && x < AIRPORT.maxX;
