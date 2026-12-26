import * as THREE from 'three';
import { createAirliner } from './cinematic';
import { AIRPORT, AIRPORT_ROADS } from './airportLayout';

type AddCollider = (x: number, y: number, z: number, w: number, h: number, d: number, tag: string) => void;

/** Complejo del aeropuerto: terminal, plataforma, calles de rodaje, pista, hangares y perímetro. */
export function buildAirport(
  scene: THREE.Scene,
  addCollider: AddCollider,
  materials: { ground: THREE.Material; road: THREE.Material; sidewalk: THREE.Material }
): (elapsed: number) => void {
  const mat = (color: number, roughness = 0.85, metalness = 0.02) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const concrete = mat(0x9b9d98);
  const asphalt = mat(0x2d3136, 0.9);
  const white = mat(0xe8e6dc, 0.7);
  const yellow = mat(0xe5b611, 0.7);
  const steel = mat(0x6b747c, 0.45, 0.6);
  const wall = mat(0xd9dcdf, 0.75);
  const glass = new THREE.MeshStandardMaterial({ color: 0x3f6f8a, roughness: 0.12, metalness: 0.75 });
  const red = mat(0xb91c1c, 0.6);

  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, shadow = false) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  };
  const solid = (w: number, h: number, d: number, m: THREE.Material, x: number, z: number, tag: string) => {
    box(w, h, d, m, x, h / 2, z, true);
    addCollider(x, h / 2, z, w, h, d, tag);
  };

  const width = AIRPORT.maxX - AIRPORT.minX;
  const depth = AIRPORT.south - AIRPORT.north;
  const midX = (AIRPORT.maxX + AIRPORT.minX) / 2;
  box(width + 10, 0.6, depth + 2, materials.ground, midX, -0.66, (AIRPORT.north + AIRPORT.south) / 2);

  // Vías de acceso desde la avenida
  AIRPORT_ROADS.forEach((line) => {
    for (let i = 0; i + 1 < line.length; i++) {
      const [ax, az] = line[i];
      const [bx, bz] = line[i + 1];
      const along = Math.abs(bx - ax) > Math.abs(bz - az);
      const len = Math.hypot(bx - ax, bz - az) + 12;
      box(along ? len : 18, 0.12, along ? 18 : len, materials.sidewalk, (ax + bx) / 2, -0.02, (az + bz) / 2);
      box(along ? len : 12, 0.14, along ? 12 : len, materials.road, (ax + bx) / 2, 0.02, (az + bz) / 2);
    }
  });

  // Estacionamiento público con cajones pintados
  box(92, 0.1, 22, asphalt, -80, 0.02, -890);
  for (let i = 0; i <= 15; i++) box(0.18, 0.02, 8, white, -122 + i * 5.6, 0.09, -885);
  // Los autos estacionados son vehículos reales del juego (ver el motor): se pueden abordar y manejar.

  // Terminal transitable: vestíbulo interior, mostradores, sala de espera y salida peatonal.
  // Se sustituyó la caja maciza por muros perimetrales con una entrada amplia al frente.
  const t = AIRPORT.terminal;
  box(t.w - 2, 0.18, t.d - 2, concrete, t.x, 0.02, t.z, true);
  solid(1.2, t.h, t.d, wall, t.x - t.w / 2 + 0.6, t.z, 'airport_terminal_west');
  solid(1.2, t.h, t.d, wall, t.x + t.w / 2 - 0.6, t.z, 'airport_terminal_east');
  solid(t.w, t.h, 1.2, wall, t.x, t.z - t.d / 2 + 0.6, 'airport_terminal_rear');
  // Fachada frontal con dos paños acristalados y un acceso central despejado.
  solid(34, t.h - 1, 0.65, glass, t.x - 25, t.z + t.d / 2 - 0.3, 'airport_terminal_front_left');
  solid(34, t.h - 1, 0.65, glass, t.x + 25, t.z + t.d / 2 - 0.3, 'airport_terminal_front_right');
  for (const x of [t.x - 7, t.x + 7]) box(0.65, t.h, 0.8, steel, x, t.h / 2, t.z + t.d / 2, true);
  box(14.6, 0.9, 1.1, steel, t.x, t.h - 0.45, t.z + t.d / 2, true);
  // Paneles correderos abiertos a los lados: dejan un paso central de más de cuatro metros.
  box(3.6, 8.2, 0.22, glass, t.x - 4.4, 4.1, t.z + t.d / 2 - 0.2);
  box(3.6, 8.2, 0.22, glass, t.x + 4.4, 4.1, t.z + t.d / 2 - 0.2);
  box(t.w + 6, 0.65, t.d + 4, steel, t.x, t.h + 0.35, t.z, true);
  box(t.w + 2, 0.35, 4.2, white, t.x, 5.8, t.z + t.d / 2 + 2.5, true);
  for (let x = -34; x <= 34; x += 17) box(0.45, 5.2, 0.45, steel, t.x + x, 2.6, t.z + t.d / 2 + 5.2);
  // Mostradores de check-in pegados al lateral posterior, sin bloquear el pasillo central.
  for (const x of [-226, -211, -179, -164]) {
    box(8.2, 1.05, 2.4, wall, x, 0.65, -943, true);
    box(8.3, 0.12, 2.5, steel, x, 1.22, -943);
    box(2.8, 0.9, 0.08, glass, x, 1.85, -944.05);
  }
  // Asientos de espera en dos islas laterales.
  for (const x of [-225, -215, -175, -165]) {
    for (const z of [-931, -936]) {
      box(7.2, 0.42, 1.15, steel, x, 0.62, z, true);
      for (const dx of [-2.7, 2.7]) box(0.18, 1.25, 0.18, steel, x + dx, 0.72, z);
    }
  }
  // Panel de salidas y señalética del vestíbulo.
  const displayCanvas = document.createElement('canvas');
  displayCanvas.width = 1024;
  displayCanvas.height = 256;
  const displayCtx = displayCanvas.getContext('2d')!;
  displayCtx.fillStyle = '#082f49';
  displayCtx.fillRect(0, 0, 1024, 256);
  displayCtx.fillStyle = '#f8fafc';
  displayCtx.font = 'bold 64px sans-serif';
  displayCtx.textAlign = 'center';
  displayCtx.fillText('SALIDAS  ·  AEROPUERTO JORGE CHÁVEZ', 512, 82);
  displayCtx.font = '36px sans-serif';
  displayCtx.fillStyle = '#7dd3fc';
  displayCtx.fillText('LIMA  ·  PUERTAS 01–12  ·  EQUIPAJE', 512, 164);
  const displayTexture = new THREE.CanvasTexture(displayCanvas);
  displayTexture.colorSpace = THREE.SRGBColorSpace;
  const departureBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 6.5),
    new THREE.MeshBasicMaterial({ map: displayTexture })
  );
  departureBoard.position.set(t.x, 8.2, t.z - t.d / 2 + 0.72);
  scene.add(departureBoard);
  // Iluminación interior cálida y luminarias alineadas sobre el pasillo.
  const interiorLight = new THREE.PointLight(0xffe7c2, 34, 42, 2);
  interiorLight.position.set(t.x, 8.5, t.z);
  scene.add(interiorLight);
  for (const x of [-225, -195, -165]) {
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(5.5, 0.12, 0.55),
      new THREE.MeshBasicMaterial({ color: 0xfff1d6 })
    );
    lamp.position.set(x, 11.45, t.z);
    scene.add(lamp);
  }
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 1024;
  signCanvas.height = 96;
  const signCtx = signCanvas.getContext('2d')!;
  signCtx.fillStyle = '#0c4a6e';
  signCtx.fillRect(0, 0, 1024, 96);
  signCtx.fillStyle = '#fff';
  signCtx.font = 'bold 56px sans-serif';
  signCtx.textAlign = 'center';
  signCtx.textBaseline = 'middle';
  signCtx.fillText('AEROPUERTO INTERNACIONAL JORGE CHÁVEZ', 512, 50, 990);
  const signMap = new THREE.CanvasTexture(signCanvas);
  signMap.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(52, 4.9), new THREE.MeshBasicMaterial({ map: signMap }));
  sign.position.set(t.x, t.h + 3.3, t.z + t.d / 2 + 1);
  scene.add(sign);

  // Plataforma, calles de rodaje y pista
  box(300, 0.1, 40, concrete, -110, 0.02, AIRPORT.apronZ);
  for (const x of AIRPORT.taxiwaysX) {
    const from = AIRPORT.apronZ - 20;
    const len = from - AIRPORT.runwayZ;
    box(18, 0.1, len, asphalt, x, 0.015, from - len / 2);
    box(0.3, 0.02, len + 18, yellow, x, 0.09, from - len / 2 + 9);
  }
  box(280, 0.02, 0.3, yellow, -110, 0.09, AIRPORT.apronZ - 8);
  const runwayLength = AIRPORT.runwayTo - AIRPORT.runwayFrom;
  const runwayMid = (AIRPORT.runwayTo + AIRPORT.runwayFrom) / 2;
  box(runwayLength, 0.1, 36, asphalt, runwayMid, 0.03, AIRPORT.runwayZ);
  for (const side of [-16, 16]) box(runwayLength - 8, 0.02, 0.5, white, runwayMid, 0.1, AIRPORT.runwayZ + side);
  for (let x = AIRPORT.runwayFrom + 40; x < AIRPORT.runwayTo - 40; x += 18) box(10, 0.02, 0.5, white, x, 0.1, AIRPORT.runwayZ);
  for (const end of [AIRPORT.runwayFrom + 14, AIRPORT.runwayTo - 14]) {
    for (let k = -5; k <= 5; k++) if (k) box(16, 0.02, 1.4, white, end, 0.1, AIRPORT.runwayZ + k * 2.6);
  }
  const lamp = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
  for (let x = AIRPORT.runwayFrom; x <= AIRPORT.runwayTo; x += 25) {
    for (const side of [-19, 19]) box(0.45, 0.45, 0.45, lamp, x, 0.25, AIRPORT.runwayZ + side);
  }

  // Torre de control, hangares y mantenimiento
  solid(6, 26, 6, wall, -135, -940, 'control_tower');
  const cab = new THREE.Mesh(new THREE.CylinderGeometry(6, 4.6, 4.5, 20), glass);
  cab.position.set(-135, 28.2, -940);
  scene.add(cab);
  box(13, 0.6, 13, steel, -135, 30.8, -940, true);
  box(0.25, 6, 0.25, red, -135, 34, -940);
  for (const x of [-70, -20]) {
    solid(36, 9, 24, steel, x, -938, 'hangar');
    const vault = new THREE.Mesh(new THREE.CylinderGeometry(18, 18, 24, 24, 1, false, -Math.PI / 2, Math.PI), steel);
    vault.rotation.x = -Math.PI / 2;
    vault.scale.set(1, 1, 0.3);
    vault.position.set(x, 9, -938);
    vault.castShadow = true;
    scene.add(vault);
    box(28, 7.4, 0.3, asphalt, x, 3.7, -950.2);
  }
  solid(26, 6, 14, wall, 30, -932, 'maintenance');
  box(26.4, 0.7, 14.4, red, 30, 6.2, -932);

  // Aviones estacionados y un vuelo que despega periódicamente
  for (const x of [-228, -162, -70]) {
    const plane = createAirliner();
    plane.position.set(x, 3.2, AIRPORT.apronZ + (x === -70 ? 0 : 4));
    plane.rotation.y = x === -70 ? 0.5 : 0;
    scene.add(plane);
    addCollider(x, 2.5, plane.position.z, 5, 5, 24, 'parked_plane');
  }
  const flight = createAirliner();
  flight.rotation.order = 'YXZ';
  scene.add(flight);

  // Perímetro con portón y caseta de control
  const post = mat(0x4b5563, 0.6, 0.5);
  const fence = (x1: number, z1: number, x2: number, z2: number) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const along = Math.abs(x2 - x1) > Math.abs(z2 - z1);
    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;
    for (const y of [0.7, 1.6]) box(along ? len : 0.1, 0.08, along ? 0.1 : len, post, cx, y, cz);
    for (let d = 0; d <= len; d += 6) box(0.14, 2, 0.14, post, x1 + ((x2 - x1) * d) / len, 1, z1 + ((z2 - z1) * d) / len);
    addCollider(cx, 1, cz, along ? len : 0.3, 2, along ? 0.3 : len, 'airport_fence');
  };
  fence(AIRPORT.minX, AIRPORT.south, AIRPORT.gateX - 10, AIRPORT.south);
  fence(AIRPORT.gateX + 10, AIRPORT.south, AIRPORT.maxX, AIRPORT.south);
  fence(AIRPORT.minX, AIRPORT.north + 3, AIRPORT.maxX, AIRPORT.north + 3);
  fence(AIRPORT.minX, AIRPORT.north + 3, AIRPORT.minX, AIRPORT.south);
  fence(AIRPORT.maxX, AIRPORT.north + 3, AIRPORT.maxX, AIRPORT.south);
  solid(4, 3, 4, wall, AIRPORT.gateX - 13, AIRPORT.south - 4, 'gatehouse');
  box(4.4, 0.3, 4.4, red, AIRPORT.gateX - 13, 3.1, AIRPORT.south - 4);

  return (elapsed: number) => {
    // 26 s de ciclo: rueda por la pista, despega y reaparece
    const k = (elapsed % 26) / 26;
    const run = k * k;
    const climb = Math.max(0, run - 0.3);
    flight.position.set(AIRPORT.runwayFrom + 10 + run * 900, 3.2 + climb * climb * 260, AIRPORT.runwayZ);
    flight.rotation.set(-Math.min(0.22, climb), Math.PI / 2, 0);
    flight.visible = flight.position.x < 700;
  };
}
