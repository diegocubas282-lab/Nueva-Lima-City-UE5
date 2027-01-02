import { decorateMetroStation } from './metroStations';
import { createRiggedQueen } from './riggedBody';
import * as THREE from 'three';
import { ARM, armendarizNearest, armendarizSamples } from './armendariz';
import { decorateGamarraShop, decorateBodega, decorateJato, decorateBanco, decorateCasa, decorateVenue } from './interiorScenes';
import { applyWorldBoxUVs, buildLimaWorld, LIMA_BUILDINGS, INTERIOR_WALLS, COVER_WALLS, WORLD_COLLIDERS, MISSION_INTERIOR_VENUES, GAMARRA_SHOP_INTERIORS, groundHeightAt, parkReliefAt, RELIEF_PARKS, metroFloorAt, type WorldHandles, type WorldColliderDef } from './world';
import { buildHills, HILL_LINKS, HILL_VILLAGE_LINKS, hillHeightAt } from './terrain';
import { buildSierra } from './sierra';
import { buildRiverSource } from './river';
import type { ProceduralTextures } from './textures';
import { MISSION_CATALOG } from './missions';
import { CitySectorStreamer, citySectorKey, registerCityBuilding, type CitySectorRegistry } from './citySectors';
import { InteriorBundleRegistry } from './interiorBundles';

function applyBuildingUVs(geometry: THREE.BoxGeometry, width: number, height: number, depth: number, tile = 14) {
  const uv = geometry.attributes.uv as THREE.BufferAttribute;
  const faces: Array<[number, number]> = [
    [depth / tile, height / tile], [depth / tile, height / tile],
    [width / tile, depth / tile], [width / tile, depth / tile],
    [width / tile, height / tile], [width / tile, height / tile],
  ];
  for (let face = 0; face < 6; face++) {
    const [uScale, vScale] = faces[face];
    for (let vertex = 0; vertex < 4; vertex++) {
      const index = face * 4 + vertex;
      uv.setXY(index, uv.getX(index) * uScale, uv.getY(index) * vScale);
    }
  }
  uv.needsUpdate = true;
}

/**
 * NUEVO MAPA: Lima metropolitana reconstruida.
 *
 * El constructor antiguo se usa únicamente como fuente temporal de objetos
 * interactivos ya conectados al motor (puertas, botín, pickups, trenes y props).
 * Su geometría de ciudad se descarta; la escena visible se construye aquí.
 */
import { buildAirport } from './airport';
import { buildSierraMetro, sierraMetroFloorAt } from './metroSierra';
import { sealUndergroundEdges } from './undergroundSeal';
import { TOWER_STAIR, TOWER_CORE_DEPTH, buildTowerStairs } from './towerStairs';
import { buildTowerInterior } from './towerInterior';
import { createTreeMesh } from './treeKit';
import { addSeat } from './seats';
import { buildIsland } from './island';
import { buildScrapyard } from './scrapyard';
import { buildMissionLandmarks } from './missionLandmarks';
import { buildMall, MALL, MALL_SHOP_POINTS } from './mall';
import { AIRPORT } from './airportLayout';

/** Apoya sobre la loma los objetos sueltos que quedaron dentro de un parque con relieve (idempotente). */
/** Animaciones ligeras de props con esqueleto; el motor las llama cada fotograma con (tiempo, x, z del jugador). */
export const IDLE_ANIMATORS: Array<(t: number, px: number, pz: number) => void> = [];

export function settleOnParkRelief(scene: THREE.Scene): void {
  for(const [pcx,pcz,pw,pd] of RELIEF_PARKS){
    for(const o of scene.children){
      if(o.userData.noRelief||(o as THREE.InstancedMesh).isInstancedMesh) continue;
      if(Math.abs(o.position.x-pcx)>=pw/2||Math.abs(o.position.z-pcz)>=pd/2) continue;
      const lift=parkReliefAt(o.position.x,o.position.z);
      if(lift>0.02){ o.position.y+=lift; o.userData.noRelief=true; }
    }
  }
}

export function buildNuevaLimaWorld(
  scene: THREE.Scene,
  textures: ProceduralTextures,
  isSoftwareGl: boolean
): WorldHandles {
  const staging = new THREE.Scene();
  const legacy = buildLimaWorld(staging, textures, isSoftwareGl);

  // Extraer solamente los objetos que contienen estado de juego o animación.
  const keep: THREE.Object3D[] = [
    legacy.sunMesh,
    legacy.lighthouseTop,
    legacy.metroTrain,
    legacy.metroUndergroundTrain,
    ...legacy.cats,
    ...legacy.props.map((item) => item.mesh),
    ...legacy.pickups.map((item) => item.mesh),
    ...legacy.interiorDoors.filter((door) => !door.interiorId.startsWith('estacion_') && door.interiorId !== 'mercado_san_martin').map((door) => door.pivot),
    ...legacy.interiorLootSpots.map((spot) => spot.markerMesh),
    ...legacy.interiorZones.filter((zone) => !zone.id.startsWith('estacion_')).map((zone) => zone.light),
  ];
  const keepGeometries = new Set<THREE.BufferGeometry>();
  const keepMaterials = new Set<THREE.Material>();
  keep.forEach((root) => root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (mesh.geometry) keepGeometries.add(mesh.geometry);
    if (Array.isArray(mesh.material)) mesh.material.forEach((m) => keepMaterials.add(m));
    else if (mesh.material) keepMaterials.add(mesh.material);
  }));
  keepMaterials.add(legacy.skyMat);
  keepMaterials.add(legacy.oceanMat);
  keep.forEach((object) => scene.attach(object));

  // Release the discarded legacy city meshes and their GPU allocations.
  staging.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (mesh.geometry && !keepGeometries.has(mesh.geometry)) mesh.geometry.dispose();
    if (Array.isArray(mesh.material)) mesh.material.forEach((m) => {
      if (!keepMaterials.has(m)) m.dispose();
    });
    else if (mesh.material && !keepMaterials.has(mesh.material)) mesh.material.dispose();
  });
  staging.clear();
  WORLD_COLLIDERS.length = 0;

  // Aquí se pasa el centro de la caja; las colisiones del motor esperan la base.
  const addCollider = (x: number, y: number, z: number, w: number, h: number, d: number, tag: string) => {
    WORLD_COLLIDERS.push({ x, y: y - h / 2, z, w, h, d, tag });
  };

  // Lima Norte y la sierra conservan su continuidad topográfica y los accesos exteriores.
  const mountainRoadMaterial = buildHills(scene, textures.grass, groundHeightAt, textures.road);
  buildSierra(scene, addCollider);
  buildRiverSource(scene, textures.ocean, groundHeightAt);

  const skyMat = legacy.skyMat;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1800, 40, 24), skyMat);
  sky.name = 'nuevo-cielo-lima';
  scene.add(sky);

  const urbanGrassTexture = textures.grass.clone();
  urbanGrassTexture.wrapS = THREE.RepeatWrapping;
  urbanGrassTexture.wrapT = THREE.RepeatWrapping;
  urbanGrassTexture.repeat.set(1, 1);
  urbanGrassTexture.needsUpdate = true;
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0x77786f,
    map: urbanGrassTexture,
    normalMap: textures.cerroSoilNormal,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughness: 0.98,
  });
  // Piso urbano continuo con la misma escala de textura que las laderas serranas.
  // Piso urbano en bandas de 4 m en la zona de la bajada, con un corte siguiendo la calzada curva
  // (antes un solo plano tapaba la rampa y el jugador se hundía visualmente en el suelo).
  const GROUND_X0 = -290, GROUND_X1 = 470, GROUND_Z0 = -875, GROUND_Z1 = 385, GROUND_Y = -0.34;
  const gPos: number[] = [], gUv: number[] = [], gIdx: number[] = [];
  const gQuad = (x0: number, x1: number, z0: number, z1: number) => {
    if (x1 - x0 < 0.05 || z1 - z0 < 0.05) return;
    const base = gPos.length / 3;
    for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) {
      gPos.push(x, GROUND_Y, z);
      gUv.push((x - 90 + 90) / 10, (z + 245) / 10);
    }
    gIdx.push(base, base + 3, base + 1, base + 1, base + 3, base + 2);
  };
  // Región de la boca de la bajada (x -290..-236, z 52..118): celdas de 2 m, omitiendo las que pisa la calzada.
  const RX0 = GROUND_X0, RX1 = -236, RZ0 = 52, RZ1 = 118;
  gQuad(GROUND_X0, GROUND_X1, GROUND_Z0, RZ0);
  gQuad(GROUND_X0, GROUND_X1, RZ1, GROUND_Z1);
  gQuad(RX1, GROUND_X1, RZ0, RZ1);
  for (let x = RX0; x < RX1; x += 2) {
    for (let z = RZ0; z < RZ1; z += 2) {
      const near = armendarizNearest(x + 1, z + 1, ARM.halfRoad + 2.2);
      if (!near) gQuad(x, x + 2, z, z + 2);
    }
  }
  const gGeo = new THREE.BufferGeometry();
  gGeo.setAttribute('position', new THREE.Float32BufferAttribute(gPos, 3));
  gGeo.setAttribute('uv', new THREE.Float32BufferAttribute(gUv, 2));
  gGeo.setIndex(gIdx);
  gGeo.computeVertexNormals();
  const urbanGround = new THREE.Mesh(gGeo, groundMat);
  urbanGround.receiveShadow = true;
  urbanGround.name = 'nuevo-suelo-metropolitano-continuo';
  scene.add(urbanGround);

  // Franja topográfica de transición: une el piso de Lima con el primer vértice de la sierra.
  // Antes quedaban 20 m sin malla entre el borde del suelo urbano (x=470) y los cerros (x=490),
  // mientras la altura lógica del jugador ya subía de 0 a 14 m.
  const transitionGeometry = new THREE.PlaneGeometry(85, 1320, 17, 264);
  transitionGeometry.rotateX(-Math.PI / 2);
  transitionGeometry.translate(447.5, 0, -230);
  const transitionPositions = transitionGeometry.attributes.position as THREE.BufferAttribute;
  const transitionUv = transitionGeometry.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < transitionPositions.count; i++) {
    const x = transitionPositions.getX(i);
    const z = transitionPositions.getZ(i);
    transitionPositions.setY(i, groundHeightAt(x, z) + 0.015);
    transitionUv.setXY(i,x/18,z/18);
  }
  transitionUv.needsUpdate = true;
  transitionGeometry.computeVertexNormals();
  const sierraTransition = new THREE.Mesh(transitionGeometry, groundMat);
  sierraTransition.name = 'transicion-continua-lima-sierra';
  sierraTransition.receiveShadow = true;
  scene.add(sierraTransition);

  // Malecón y océano Pacífico: nueva plataforma costera, paseo y bajada a playas.
  const coastRock = new THREE.MeshStandardMaterial({
    color: 0x9d8b78, map: textures.cerroSoil, normalMap: textures.cerroSoilNormal,
    normalScale: new THREE.Vector2(0.55, 0.55), roughness: 0.96,
  });
  // Acantilado físico y visual por tramos. Se deja una abertura únicamente
  // donde cruza la Bajada Armendáriz; el resto de la Costa Verde queda cerrado.
  const cliffMinX = -327;
  const cliffMaxX = -293;
  const cliffStartZ = -880;
  const cliffEndZ = 440;
  for (let z0 = cliffStartZ; z0 < cliffEndZ; z0 += (z0 >= 40 && z0 < 240 ? 2.5 : 20)) {
    const segmentDepth = Math.min(z0 >= 40 && z0 < 240 ? 2.5 : 20, cliffEndZ - z0);
    const zc = z0 + segmentDepth * 0.5;
    const sections: Array<[number, number]> = [];
    // La abertura existe solo en el tramo real de la bajada; fuera de él
    // el acantilado se cierra por completo, sin huecos en los extremos.
    let gapMinX = 1e9, gapMaxX = -1e9;
    for (const sm of armendarizSamples) {
      // Solo abrir el acantilado cuando el eje real de Armendáriz cruza
      // esta franja. Antes bastaba coincidir en Z: los puntos de la curva
      // que aún estaban tierra adentro podían borrar tramos enteros del muro.
      const crossesCliffBand =
        sm.x >= cliffMinX - ARM.halfRoad - 4 &&
        sm.x <= cliffMaxX + ARM.halfRoad + 4;
      if (crossesCliffBand && Math.abs(sm.z - zc) <= segmentDepth * 0.5 + 1.5) {
        gapMinX = Math.min(gapMinX, sm.x - ARM.halfRoad - 2);
        gapMaxX = Math.max(gapMaxX, sm.x + ARM.halfRoad + 2);
      }
    }
    if (gapMinX > gapMaxX || gapMaxX <= cliffMinX || gapMinX >= cliffMaxX) {
      sections.push([cliffMinX, cliffMaxX]);
    } else {
      if (gapMinX > cliffMinX) sections.push([cliffMinX, Math.min(gapMinX, cliffMaxX)]);
      if (gapMaxX < cliffMaxX) sections.push([Math.max(gapMaxX, cliffMinX), cliffMaxX]);
    }
    for (const [minX, maxX] of sections) {
      const sectionWidth = maxX - minX;
      if (sectionWidth < 0.25) continue;
      const sectionGeo = new THREE.BoxGeometry(sectionWidth, 28, segmentDepth);
      applyWorldBoxUVs(sectionGeo, sectionWidth, 28, segmentDepth, 9, 9);
      const section = new THREE.Mesh(sectionGeo, coastRock);
      section.position.set((minX + maxX) * 0.5, -12.8, zc);
      section.receiveShadow = true;
      section.castShadow = true;
      section.name = 'acantilado-costa-verde-colisionable';
      scene.add(section);
      addCollider((minX + maxX) * 0.5, -12.8, zc, sectionWidth, 28, segmentDepth, 'costa_verde_cliff');
    }
  }
  // Arena clara de playa: grano fino y tonos cálidos, sin el mapa de tierra del cerro.
  const sandCanvas = document.createElement('canvas');
  sandCanvas.width = 256;
  sandCanvas.height = 256;
  const sandContext = sandCanvas.getContext('2d');
  if (sandContext) {
    sandContext.fillStyle = '#d9c391';
    sandContext.fillRect(0, 0, 256, 256);
    let sandSeed = 173;
    for (let i = 0; i < 5200; i++) {
      sandSeed = (sandSeed * 1664525 + 1013904223) >>> 0;
      const x = sandSeed % 256;
      sandSeed = (sandSeed * 1664525 + 1013904223) >>> 0;
      const y = sandSeed % 256;
      const light = (sandSeed & 1) === 0;
      sandContext.fillStyle = light ? 'rgba(255,246,220,0.32)' : 'rgba(137,112,72,0.16)';
      sandContext.fillRect(x, y, 1 + (sandSeed % 2), 1);
    }
  }
  const sandTexture = new THREE.CanvasTexture(sandCanvas);
  sandTexture.wrapS = THREE.RepeatWrapping;
  sandTexture.wrapT = THREE.RepeatWrapping;
  sandTexture.repeat.set(12, 180);
  sandTexture.colorSpace = THREE.SRGBColorSpace;
  sandTexture.anisotropy = 8;
  const beach = new THREE.Mesh(
    new THREE.PlaneGeometry(88, 1320),
    new THREE.MeshStandardMaterial({ color: 0xe0c994, map: sandTexture, roughness: 1 })
  );
  beach.rotation.x = -Math.PI / 2;
  beach.position.set(-354, -23.8, -220);
  beach.receiveShadow = true;
  scene.add(beach);
  const coastalWaterMat = new THREE.MeshStandardMaterial({
    color: 0x3989a5,
    map: textures.ocean,
    roughness: 0.28,
    metalness: 0.12,
    emissive: 0x063c55,
    emissiveIntensity: 0.08,
    side: THREE.DoubleSide,
  });
  const oceanMesh = new THREE.Mesh(new THREE.PlaneGeometry(1000, 1600, 48, 64), coastalWaterMat);
  oceanMesh.rotation.x = -Math.PI / 2;
  oceanMesh.position.set(-860, -24.2, -220);
  oceanMesh.name = 'nuevo-oceano-pacifico';
  scene.add(oceanMesh);

  // Isla nueva frente a la Costa Verde, conectada por un muelle y un ferry navegable.
  const islandSand = new THREE.MeshStandardMaterial({color:0xe0c994,roughness:1});
  const islandGrass = new THREE.MeshStandardMaterial({color:0x667d50,map:textures.grass,roughness:0.98});
  const islandRock = new THREE.MeshStandardMaterial({color:0x756d61,map:textures.cerroSoil,roughness:1});
  const islandBeach = new THREE.Mesh(new THREE.CylinderGeometry(72,78,2.4,48,1),islandSand);
  islandBeach.scale.set(1.4,1,0.92);
  islandBeach.position.set(-760,-24.1,-220);
  islandBeach.receiveShadow=true;
  scene.add(islandBeach);
  const islandInterior = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24),islandGrass);
  islandInterior.scale.set(72,4.2,50);
  islandInterior.position.set(-760,-22.9,-220);
  islandInterior.receiveShadow=true;
  scene.add(islandInterior);
  // Cerro bajo en el borde noroeste: deja libre la parcela y la fachada de la cevichería.
  const islandPeak = new THREE.Mesh(new THREE.ConeGeometry(20,8,24),islandRock);
  islandPeak.position.set(-800,groundHeightAt(-800,-235)+4,-235);
  islandPeak.castShadow=true;
  scene.add(islandPeak);
  buildIsland(scene, addCollider, groundHeightAt);
  const dockMat=new THREE.MeshStandardMaterial({color:0x766b5c,map:textures.concrete,roughness:0.88});
  const mainlandPier=new THREE.Mesh(new THREE.BoxGeometry(42,1.2,8),dockMat);
  mainlandPier.position.set(-407,-23.5,-220); scene.add(mainlandPier);
  const islandPier=new THREE.Mesh(new THREE.BoxGeometry(22,1.2,8),dockMat);
  islandPier.position.set(-650,-23.5,-220); scene.add(islandPier);
  for(const [cx,length] of [[-407,42],[-650,22]] as Array<[number,number]>){
    for(const side of [-1,1]) for(let n=0;n<Math.floor(length/12);n++){
      const post=new THREE.Mesh(new THREE.CylinderGeometry(0.34,0.4,3.6, 20),dockMat);
      post.position.set(cx-length/2+8+n*12,-25.5,-220+side*3.2); scene.add(post);
    }
  }
  const ferryBoat=new THREE.Group();
  const hullMat=new THREE.MeshStandardMaterial({color:0x263b4b,metalness:0.42,roughness:0.38});
  const cabinMat=new THREE.MeshStandardMaterial({color:0xe5e7eb,roughness:0.56});
  const hull=new THREE.Mesh(new THREE.BoxGeometry(18,2.2,6.8),hullMat);
  hull.position.y=-0.2; ferryBoat.add(hull);
  const cabin=new THREE.Mesh(new THREE.BoxGeometry(7.5,3.2,5.1),cabinMat);
  cabin.position.set(-1,2.1,0); ferryBoat.add(cabin);
  const islandWindowMat=new THREE.MeshStandardMaterial({color:0x7dd3fc,metalness:0.48,roughness:0.2,transparent:true,opacity:0.82});
  const windows=new THREE.Mesh(new THREE.BoxGeometry(7.7,1.15,5.25),islandWindowMat);
  windows.position.set(-1,2.5,0); ferryBoat.add(windows);
  const bow=new THREE.Mesh(new THREE.ConeGeometry(3.5,7,4),hullMat);
  bow.rotation.z=-Math.PI/2; bow.rotation.y=Math.PI/4; bow.position.set(9,-0.15,0); ferryBoat.add(bow);
  ferryBoat.position.set(-407,-22.9,-220);
  ferryBoat.name='ferry-isla-costa-verde';
  scene.add(ferryBoat);

  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.road, normalMap: textures.roadNormal, normalScale: new THREE.Vector2(0.35, 0.35),
    roughnessMap: textures.roadRoughness, roughness: 1, metalness: 0, envMapIntensity: 0.4,
  });
  const sidewalkMat = new THREE.MeshStandardMaterial({
    color: 0x9a9a91, map: textures.concrete, normalMap: textures.concreteNormal,
    roughness: 0.91,
  });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0xb8b7ad, roughness: 0.9 });
  const laneWhite = new THREE.MeshBasicMaterial({ color: 0xe9e6d8 });
  const roadMaterials = [roadMat, sidewalkMat, mountainRoadMaterial];

  const addRoadSegment = (
    a: THREE.Vector3, b: THREE.Vector3, width = 18, elevated = 0.12,
    shoulder = true
  ) => {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const length = Math.hypot(dx, dz);
    if (length < 1) return;
    const mx = (a.x + b.x) * 0.5;
    // Mantener la calzada continua. Los edificios que invadan el corredor vial
    // se filtran al colocar las parcelas, nunca borrando trozos de carretera.
    const pieceCount = Math.max(1, Math.ceil(length / 10));
    for (let piece = 0; piece < pieceCount; piece++) {
      const t0 = piece / pieceCount;
      const t1 = (piece + 1) / pieceCount;
      const p0x = THREE.MathUtils.lerp(a.x, b.x, t0);
      const p0z = THREE.MathUtils.lerp(a.z, b.z, t0);
      const p1x = THREE.MathUtils.lerp(a.x, b.x, t1);
      const p1z = THREE.MathUtils.lerp(a.z, b.z, t1);
      const pieceLength = Math.hypot(p1x - p0x, p1z - p0z);
      const pmx = (p0x + p1x) * 0.5;
      const pmz = (p0z + p1z) * 0.5;
      // El tablero ocupa todo el tramo z=-421..-339. Elevar solo la pieza
      // central dejaba los extremos del puente hundidos en el cauce.
      const bridgePiece = Math.abs(dx) < 1 && bridgeXs.has(Math.round(mx)) &&
        Math.min(p0z, p1z) >= -421 && Math.max(p0z, p1z) <= -339;
      // El tablero tiene su cara superior en y=0.05; compensamos el offset
      // normal de la calzada (+0.14) para que el asfalto quede a ras del puente.
      const sampleGround = (sx: number, sz: number) =>
        sx >= 490 ? hillHeightAt(sx, sz) : (bridgePiece ? -0.21 : groundHeightAt(sx, sz));
      const y0 = sampleGround(p0x, p0z) + elevated;
      const y1 = sampleGround(p1x, p1z) + elevated;
      const centerY = (y0 + y1) * 0.5;
      const pieceDir = new THREE.Vector3(p1x - p0x, y1 - y0, p1z - p0z).normalize();
      const pieceRotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), pieceDir);
      const pieceCenter = new THREE.Vector3(pmx, centerY, pmz);
      if (shoulder) {
        const pavementLength = pieceLength + 0.65;
        const pavementGeometry = new THREE.BoxGeometry(width + 7, 0.2, pavementLength);
        applyBuildingUVs(pavementGeometry, width + 7, 0.2, pavementLength, 12);
        const pavement = new THREE.Mesh(pavementGeometry, sidewalkMat);
        pavement.position.copy(pieceCenter).add(new THREE.Vector3(0, -0.035, 0));
        pavement.quaternion.copy(pieceRotation);
        pavement.receiveShadow = true;
        scene.add(pavement);
      }
      const asphaltGeometry = new THREE.BoxGeometry(width, 0.16, pieceLength + 0.35);
      applyBuildingUVs(asphaltGeometry, width, 0.16, pieceLength + 0.35, 10);
      const asphalt = new THREE.Mesh(asphaltGeometry, roadMat);
      asphalt.position.copy(pieceCenter).add(new THREE.Vector3(0, 0.06, 0));
      asphalt.quaternion.copy(pieceRotation);
      asphalt.receiveShadow = true;
      asphalt.name = 'nuevo-trazado-vial-ajustado-al-terreno';
      scene.add(asphalt);

      const dashLength = Math.min(4.5, pieceLength * 0.55);
      const dash = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.035, dashLength), laneWhite);
      dash.position.copy(pieceCenter).add(new THREE.Vector3(0, 0.16, 0));
      dash.quaternion.copy(pieceRotation);
      scene.add(dash);
    }
  };

  // NUEVO TRAZADO URBANO: manzanas ortogonales y calles alineadas con el GPS/tráfico.
  // Las casas quedan en el centro de las manzanas; ninguna avenida diagonal atraviesa sus lotes.
  const trafficX = [-265, -130, 0, 130, 260, 390];
  const trafficZ = [-855, -725, -595, -465, -325, -195, -65, 65, 195, 325];
  const bridgeXs = new Set([-130, 0, 130, 260]);
  const verticalWidth = (x:number) => x === 0 ? 26 : (x === -130 || x === 260 ? 19 : 14);
  const horizontalWidth = (z:number) => z === -855 ? 22 : (z === -595 || z === -195 ? 19 : 14);

  // Avenidas norte-sur y conexiones de barrio.
  trafficX.forEach((x) => {
    for (let i = 0; i < trafficZ.length - 1; i++) {
      const aZ = trafficZ[i], bZ = trafficZ[i + 1];
      // El cauce solo se cruza por los cuatro puentes construidos.
      if (aZ === -465 && !bridgeXs.has(x)) continue;
      if (x === 0 && aZ === -325 && bZ === -195) {
        addRoadSegment(new THREE.Vector3(x,0,aZ), new THREE.Vector3(x,0,-244), verticalWidth(x), 0.12, true);
      } else if (x === 0 && aZ === -195 && bZ === -65) {
        addRoadSegment(new THREE.Vector3(x,0,-146), new THREE.Vector3(x,0,bZ), verticalWidth(x), 0.12, true);
      } else {
        addRoadSegment(new THREE.Vector3(x,0,aZ), new THREE.Vector3(x,0,bZ), verticalWidth(x), 0.12, true);
      }
    }
  });

  // Avenidas este-oeste y calles transversales que cierran las manzanas.
  trafficZ.forEach((z) => {
    for (let i = 0; i < trafficX.length - 1; i++) {
      if (z === -195 && trafficX[i] === -130 && trafficX[i+1] === 0) {
        addRoadSegment(new THREE.Vector3(-130,0,z), new THREE.Vector3(-49,0,z), horizontalWidth(z), 0.12, true);
      } else if (z === -195 && trafficX[i] === 0 && trafficX[i+1] === 130) {
        addRoadSegment(new THREE.Vector3(49,0,z), new THREE.Vector3(130,0,z), horizontalWidth(z), 0.12, true);
      } else {
        addRoadSegment(
          new THREE.Vector3(trafficX[i],0,z),
          new THREE.Vector3(trafficX[i+1],0,z),
          horizontalWidth(z), 0.12, true
        );
      }
    }
  });

  // Tapas de intersección: evitan pequeñas juntas triangulares entre los
  // segmentos ortogonales y mantienen continua la superficie de rodadura.
  trafficX.forEach((x) => trafficZ.forEach((z) => {
    // La intersección ocupada por la Torre Corporativa se sustituye por una rotonda.
    if (x === 0 && z === -195) return;
    const y = groundHeightAt(x, z) + 0.12;
    const asphaltJunction = new THREE.Mesh(
      new THREE.BoxGeometry(verticalWidth(x) + 0.12, 0.16, horizontalWidth(z) + 0.12),
      roadMat
    );
    asphaltJunction.position.set(x, y + 0.06, z);
    asphaltJunction.receiveShadow = true;
    asphaltJunction.name = 'empalme-asfaltado-continuo';
    scene.add(asphaltJunction);
  }));

  // Rotonda de Javier Prado alrededor de la Torre Corporativa y Financiera.
  // Se elimina el cruce recto bajo el edificio y se conectan las cuatro aproximaciones
  // a un anillo continuo; el centro queda reservado para el edificio y su parcela.
  const towerRoundaboutX = 0, towerRoundaboutZ = -195;
  const towerRoundaboutY = groundHeightAt(towerRoundaboutX, towerRoundaboutZ) + 0.19;
  const roundaboutSidewalk = new THREE.Mesh(
    new THREE.RingGeometry(24.5, 32.5, 96), sidewalkMat
  );
  roundaboutSidewalk.rotation.x = -Math.PI / 2;
  roundaboutSidewalk.position.set(towerRoundaboutX, towerRoundaboutY, towerRoundaboutZ);
  roundaboutSidewalk.receiveShadow = true;
  roundaboutSidewalk.name = 'vereda-circular-torre-javier-prado';
  scene.add(roundaboutSidewalk);
  const roundaboutAsphalt = new THREE.Mesh(
    new THREE.RingGeometry(32.5, 48.5, 128), roadMat
  );
  roundaboutAsphalt.rotation.x = -Math.PI / 2;
  roundaboutAsphalt.position.set(towerRoundaboutX, towerRoundaboutY + 0.035, towerRoundaboutZ);
  roundaboutAsphalt.receiveShadow = true;
  roundaboutAsphalt.name = 'rotonda-javier-prado-anillo-vial';
  scene.add(roundaboutAsphalt);
  const roundaboutLane = new THREE.Mesh(
    new THREE.RingGeometry(39.7, 40.05, 128), laneWhite
  );
  roundaboutLane.rotation.x = -Math.PI / 2;
  roundaboutLane.position.set(towerRoundaboutX, towerRoundaboutY + 0.12, towerRoundaboutZ);
  scene.add(roundaboutLane);
  const roundaboutCurbMat = new THREE.MeshStandardMaterial({ color: 0xb7b6ac, roughness: 0.9 });
  for (const radius of [32.35, 48.55]) {
    const curb = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.28, 6, 128),
      roundaboutCurbMat
    );
    curb.rotation.x = Math.PI / 2;
    curb.position.set(towerRoundaboutX, towerRoundaboutY + 0.14, towerRoundaboutZ);
    curb.receiveShadow = true;
    scene.add(curb);
  }

  // Vía costera independiente, pegada al acantilado y fuera de los barrios residenciales.
  const coastRoadZ = [-855,-500,-150,150,325];
  for(let i=0;i<coastRoadZ.length-1;i++){
    const from=coastRoadZ[i],to=coastRoadZ[i+1];
    const pieces=Math.max(1,Math.ceil((to-from)/8));
    for(let j=0;j<pieces;j++){
      const z0=THREE.MathUtils.lerp(from,to,j/pieces);
      const z1=THREE.MathUtils.lerp(from,to,(j+1)/pieces);
      addRoadSegment(new THREE.Vector3(-335,0,z0),new THREE.Vector3(-335,0,z1),18,0.12,true);
    }
  }

  // Corredor exclusivo del Metropolitano: carril central protegido y estaciones laterales.
  const brtAccentMat = new THREE.MeshStandardMaterial({color:0x0f766e,metalness:0.32,roughness:0.44});
  const brtPlatformMat = new THREE.MeshStandardMaterial({color:0x9ca3af,map:textures.concrete,roughness:0.84});
  const brtPostMat = new THREE.MeshStandardMaterial({color:0x475569,metalness:0.7,roughness:0.45});
  // Corredor BRT abierto, sin barreras físicas entre los carriles.
  for(const side of [-1,1]){
    for(const stop of [-250,-65,65,255]){
      const platform=new THREE.Mesh(new THREE.BoxGeometry(5.2,0.34,22),brtPlatformMat);
      platform.position.set(side*16,0.17,stop);
      platform.receiveShadow=true;
      scene.add(platform);
      const shelter=new THREE.Mesh(new THREE.BoxGeometry(5.6,0.28,18),brtAccentMat);
      shelter.position.set(side*16,3.4,stop);
      scene.add(shelter);
      for(const dz of [-7,7]){
        const post=new THREE.Mesh(new THREE.BoxGeometry(0.18,3.2,0.18),brtPostMat);
        post.position.set(side*16,1.7,stop+dz);
        scene.add(post);
      }
    }
  }

  // Puentes sobre el Rímac, con tablero y barandas; las bocas permanecen despejadas.
  const bridgeMat = new THREE.MeshStandardMaterial({ color: 0x777e83, map: textures.concrete, roughness: 0.82 });
  for (const x of [-130, 0, 130, 260]) {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(34, 0.6, 82), bridgeMat);
    deck.position.set(x, -0.25, -380);
    deck.receiveShadow = true;
    deck.castShadow = true;
    scene.add(deck);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.15, 78), curbMat);
      rail.position.set(x + side * 16.8, 0.78, -380);
      scene.add(rail);
      addCollider(x + side * 16.8, 0.6, -380, 0.7, 1.2, 78, 'new_bridge_rail');
    }
  }

  // Río Rímac con ribera peatonal y muros de contención rediseñados.
  const riverBed = new THREE.Mesh(new THREE.BoxGeometry(790, 5.5, 66), sidewalkMat);
  riverBed.position.set(58, -5.2, -380);
  scene.add(riverBed);
  const riverWater = new THREE.Mesh(new THREE.PlaneGeometry(790, 58, 48, 8), coastalWaterMat);
  riverWater.rotation.x = -Math.PI / 2;
  riverWater.position.set(58, -0.10, -380);
  scene.add(riverWater);

  // El Rímac termina en el acantilado (sin cascada): el agua llega hasta la pared de la Costa Verde.
  const riverWallMat = new THREE.MeshStandardMaterial({ color: 0x747b80, map: textures.concrete, roughness: 0.88 });
  const riverBankRanges: Array<[number,number]> = [
    [-337,-145],[-115,-15],[15,115],[145,245],[275,453],
  ];
  for (const z of [-419, -341]) {
    riverBankRanges.forEach(([from,to]) => {
      const width = to - from;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(width, 5.2, 2.4), riverWallMat);
      wall.position.set((from+to)/2, -2.45, z);
      wall.receiveShadow = true;
      scene.add(wall);
    });
  }

  // Mantener despejada la zona inmediata de cada objetivo de misión.
  // Se mide la distancia entre el punto de misión y la huella rectangular del edificio,
  // no solo entre centros, para evitar que una esquina invada el radio de interacción.
  const missionAccessRadius = 22;
  const overlapsMissionAccess = (x: number, z: number, w: number, d: number) =>
    MISSION_CATALOG.some((mission) => mission.stages.some((target) => {
      const dx = Math.max(Math.abs(target.targetX - x) - w * 0.5, 0);
      const dz = Math.max(Math.abs(target.targetZ - z) - d * 0.5, 0);
      return dx * dx + dz * dz < missionAccessRadius * missionAccessRadius;
    }));

  // Urbanizaciones y distritos: arquitectura nueva usando las huellas funcionales conocidas.
  const cityLodObjects: THREE.LOD[] = [];
  scene.userData.cityLodObjects = cityLodObjects;
  // Recetas puras por sector: no dependen de meshes ni de referencias GPU.
  const citySectorDefinitions: CitySectorRegistry = new Map();
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xb8b3a8, map: textures.concrete, normalMap: textures.concreteNormal, normalScale: new THREE.Vector2(0.34, 0.34), roughness: 0.92 });

  const placedFixedBuildings: Array<{x:number;z:number;w:number;d:number}> = [];
  // El recinto aeroportuario es una parcela reservada: ningún edificio urbano
  // fijo ni de relleno puede desplazarse o generarse dentro de pista, calles de rodaje o plataforma.
  const overlapsAirport = (x:number,z:number,w:number,d:number) =>
    x + w * 0.5 > AIRPORT.minX - 12 &&
    x - w * 0.5 < AIRPORT.maxX + 12 &&
    z + d * 0.5 > AIRPORT.north - 12 &&
    z - d * 0.5 < AIRPORT.south + 12;
  const blocksStreetAt = (x:number,z:number,w:number,d:number) => {
    const orthogonalRoad = trafficX.some((roadX) => Math.abs(x - roadX) < (w + verticalWidth(roadX)) * 0.5 + 3) ||
      trafficZ.some((roadZ) => Math.abs(z - roadZ) < (d + horizontalWidth(roadZ)) * 0.5 + 3);
    // Las parcelas reubicadas también deben respetar la vía costera y la Bajada Armendáriz:
    // ambas se construyen fuera de la cuadrícula ortogonal y antes podían quedar sin protección.
    const coastalRoad = Math.abs(x + 335) < (w + 18) * 0.5 + 5 &&
      z + d * 0.5 > -855 && z - d * 0.5 < 325;
    const armendarizRoad = armendarizNearest(x, z, ARM.halfRoad + Math.hypot(w, d) * 0.5 + 5) !== null;
    return orthogonalRoad || coastalRoad || armendarizRoad;
  };
  const overlapsPlacedBuilding = (x:number,z:number,w:number,d:number) =>
    placedFixedBuildings.some((p) => Math.abs(p.x-x) < (p.w+w)*0.5+5 && Math.abs(p.z-z) < (p.d+d)*0.5+5);
  // Las parcelas con interiores propios no admiten edificios genéricos superpuestos.
  // También se reserva el mercado vecinal, cuya fachada e interior se construyen aparte.
  const functionalLots = [
    ...MISSION_INTERIOR_VENUES.map((v) => ({ x:v.x, z:v.z, w:v.w+4, d:v.d+4 })),
    ...GAMARRA_SHOP_INTERIORS.map((shop) => ({
      x:shop.x, z:shop.frontZ+shop.depth/2, w:shop.width+4, d:shop.depth+4,
    })),
    { x:65, z:-660, w:64, d:52 },
  ];
  const overlapsFunctionalLot = (x:number,z:number,w:number,d:number) =>
    functionalLots.some((p) =>
      Math.abs(p.x-x) < (p.w+w)*0.5 &&
      Math.abs(p.z-z) < (p.d+d)*0.5
    );
  // Cauce del Rímac: ningún edificio fijo ni de relleno puede ocupar el agua,
  // sus taludes o la franja de seguridad de ambas riberas.
  const overlapsRimacChannel = (x:number,z:number,w:number,d:number) =>
    x + w * 0.5 > -337 - 8 &&
    x - w * 0.5 < 405 + 8 &&
    z + d * 0.5 > -409 - 12 &&
    z - d * 0.5 < -351 + 12;

  for (const b of LIMA_BUILDINGS) {
    // Los locales con interior propio y el mercado no pueden recibir bloques genéricos:
    // sus colliders duplicados eran las barreras invisibles reportadas en Gamarra y San Martín.
    if (overlapsFunctionalLot(b.x,b.z,b.w,b.d)) {
      console.info('[World placement] Generic building omitted from functional lot:', b);
      continue;
    }
    // El aeropuerto tiene su propia terminal y hangares; no trasladar edificios urbanos a su recinto.
    if (overlapsAirport(b.x,b.z,b.w,b.d)) continue;
    // No reubicar edificios que fueron mal colocados en el cauce: se descartan para mantener el río libre.
    if (overlapsRimacChannel(b.x,b.z,b.w,b.d)) {
      console.warn('[World placement] Building removed from Río Rímac channel:', b);
      continue;
    }
    // Si la parcela original tapa una avenida, una puerta o una zona de misión,
    // buscar otra parcela libre cercana en vez de descartar el edificio (causaba edificios ausentes).
    let buildingX = b.x, buildingZ = b.z;
    const validPlot = (x:number,z:number) =>
      !overlapsAirport(x,z,b.w,b.d) &&
      !overlapsRimacChannel(x,z,b.w,b.d) &&
      !overlapsFunctionalLot(x,z,b.w,b.d) &&
      !overlapsMissionAccess(x,z,b.w+4,b.d+4) &&
      !blocksStreetAt(x,z,b.w,b.d) &&
      !overlapsPlacedBuilding(x,z,b.w,b.d);
    if (!validPlot(buildingX,buildingZ)) {
      let found = false;
      for (let radius = 42; radius <= 150 && !found; radius += 12) {
        for (let angle = 0; angle < 360; angle += 15) {
          const radians = angle * Math.PI / 180;
          const candidateX = b.x + Math.cos(radians) * radius;
          const candidateZ = b.z + Math.sin(radians) * radius;
          if (!validPlot(candidateX,candidateZ)) continue;
          buildingX = candidateX;
          buildingZ = candidateZ;
          found = true;
          break;
        }
      }
      if (!found) {
        // Si no existe una parcela segura, descartar la receta completa.
        // No se registra ni malla ni collider en la ubicación que invadía la calle.
        console.warn('[World placement] Building discarded: no vacant plot without street/venue overlap:', b);
        continue;
      }
    }
    placedFixedBuildings.push({x:buildingX,z:buildingZ,w:b.w,d:b.d});
    // Alinea la base con la cota real para evitar edificios flotantes o enterrados en laderas.
    const baseY = Math.max(b.baseY ?? 0, groundHeightAt(buildingX, buildingZ));
    registerCityBuilding(citySectorDefinitions, {
      id: `fixed:${LIMA_BUILDINGS.indexOf(b)}`, kind: 'fixed',
      x: buildingX, z: buildingZ, width: b.w, depth: b.d, height: b.h,
      baseY, style: b.style, color: b.color, seed: LIMA_BUILDINGS.indexOf(b) + 1,
    });
    addCollider(buildingX, baseY + b.h / 2, buildingZ, b.w, b.h, b.d, 'new_building');

  }

  // Relleno de manzanas: casas de dos a cuatro pisos, con variación determinista.
  let seed = 20261129;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const occupied = placedFixedBuildings.map((b) => ({ x:b.x, z:b.z, w:b.w+18, d:b.d+18 }));
  // Reservar también todas las salas de campaña y los locales anexos de Gamarra;
  // los edificios de relleno no deben tapar puertas ni atravesar interiores.
  for (const venue of MISSION_INTERIOR_VENUES) occupied.push({ x:venue.x, z:venue.z, w:venue.w+16, d:venue.d+16 });
  for (const shop of GAMARRA_SHOP_INTERIORS) occupied.push({ x:shop.x, z:shop.frontZ+shop.depth/2, w:shop.width+8, d:shop.depth+8 });
  // Reservar las parcelas de viviendas y comercios: el relleno procedural no puede invadirlas.
  occupied.push(
    { x:24, z:-96, w:34, d:34 },       // Mercado Don Lucho
    { x:65, z:-621, w:34, d:34 },     // JATO de San Martín de Porres
    { x:65, z:-660, w:64, d:52 },     // Mercado vecinal detrás del JATO
    { x:284, z:-163, w:34, d:38 },    // Banco Metropolitano
    { x:-107, z:222, w:26, d:26 },    // Casa Familiar
    { x:215, z:222, w:26, d:26 },
    { x:130, z:-300, w:36, d:32 },    // Taller Lima     // Casa Urbana
    { x:MALL.x, z:MALL.z, w:MALL.w+16, d:MALL.d+16 }, // Gran Mall Nueva Lima
  );
  const isRoadClearance = (x:number,z:number,w:number,d:number) => {
    for(const roadX of trafficX){
      const halfRoad = verticalWidth(roadX) * 0.5 + w * 0.5 + 5;
      if(Math.abs(x-roadX) < halfRoad) return false;
    }
    for(const roadZ of trafficZ){
      const halfRoad = horizontalWidth(roadZ) * 0.5 + d * 0.5 + 5;
      if(Math.abs(z-roadZ) < halfRoad) return false;
    }
    // Mantener despejados también los corredores costeros no ortogonales.
    if (Math.abs(x + 335) < (w + 18) * 0.5 + 5 && z + d * 0.5 > -855 && z - d * 0.5 < 325) return false;
    if (armendarizNearest(x, z, ARM.halfRoad + Math.hypot(w, d) * 0.5 + 5)) return false;
    return true;
  };
  const fillerZones = [
    { minX:-245, maxX:-120, minZ:-250, maxZ:300, count:34, style:'miraflores' },
    { minX:-45, maxX:165, minZ:-330, maxZ:300, count:40, style:'centro' },
    { minX:-245, maxX:-110, minZ:-850, maxZ:-490, count:26, style:'callao' },
    { minX:-45, maxX:390, minZ:-850, maxZ:-480, count:50, style:'smp' },
  ];
  let fillerRecipeIndex = 0;
  const tallFiller: Array<{ x: number; z: number }> = [];
  for (const zone of fillerZones) {
    let placed = 0;
    for (let attempt = 0; attempt < zone.count * 8 && placed < zone.count; attempt++) {
      const x = zone.minX + random() * (zone.maxX-zone.minX);
      const z = zone.minZ + random() * (zone.maxZ-zone.minZ);
      const w = 18 + random() * 16;
      const d = 18 + random() * 18;
      if (overlapsAirport(x,z,w,d)) continue;
      if (overlapsRimacChannel(x,z,w,d)) continue;
      if (!isRoadClearance(x,z,w,d)) continue;
      // Las viviendas de relleno nunca deben tapar el acceso a un objetivo de misión.
      if (overlapsMissionAccess(x, z, w + 4, d + 4)) continue;
      if (occupied.some((p) => Math.abs(p.x-x) < (p.w+w)/2 && Math.abs(p.z-z) < (p.d+d)/2)) continue;
      if (Math.abs(z + 380) < 50) continue;
      occupied.push({x,z,w:w+8,d:d+8});
      let floors = zone.style === 'miraflores' ? 4 + Math.floor(random()*4) : 2 + Math.floor(random()*3);
      // Algunos edificios suben a 9–14 pisos (28–43 m) para servir de anclas del columpio; selección determinista,
      // sin consumir el generador aleatorio (el resto del relleno no cambia de lugar) y separados entre sí.
      const tallHash = ((fillerRecipeIndex * 2654435761) >>> 0) % 100;
      if (tallHash < 60 && !tallFiller.some((m) => Math.hypot(m.x - x, m.z - z) < 30)) {
        floors = 9 + (tallHash % 7);
        tallFiller.push({ x, z });
      }
      const h = floors * 3.1;
      const terrainY = groundHeightAt(x, z);
      const color = zone.style === 'smp' ? 0xc7b79b : zone.style === 'callao' ? 0x9ca7ad : 0xc5c0b5;
      registerCityBuilding(citySectorDefinitions, {
        id: `filler:${fillerRecipeIndex}`, kind: 'filler',
        x, z, width: w, depth: d, height: h, baseY: terrainY,
        style: zone.style, color, seed: 20261129 + fillerRecipeIndex,
      });
      fillerRecipeIndex++;
      addCollider(x,terrainY+h/2,z,w,h,d,'new_residential_building');
      placed++;
    }
  }

  // Torres medianas de departamentos/oficinas (10–16 pisos, 31–50 m; no son rascacielos) repartidas por los distritos.
  // Sirven de anclas para el columpio del Vigía: van separadas entre sí para dejar arcos largos.
  {
    const midRise: Array<{ x: number; z: number }> = [];
    const palettes = [0xc5c0b5, 0xb9c4cc, 0xd1c4a8, 0xa9b3ba, 0xbfb4a3];
    const towerZones = [
      { minX:-245, maxX:-120, minZ:-250, maxZ:300, count:7, style:'miraflores' },
      { minX:-45, maxX:165, minZ:-330, maxZ:300, count:8, style:'centro' },
      { minX:-245, maxX:-110, minZ:-850, maxZ:-490, count:5, style:'callao' },
      { minX:-45, maxX:390, minZ:-850, maxZ:-480, count:9, style:'smp' },
    ];
    let towerIndex = 0;
    for (const zone of towerZones) {
      let placedTowers = 0;
      for (let attempt = 0; attempt < zone.count * 120 && placedTowers < zone.count; attempt++) {
        const x = zone.minX + random() * (zone.maxX - zone.minX);
        const z = zone.minZ + random() * (zone.maxZ - zone.minZ);
        const w = 18 + random() * 7;
        const d = 18 + random() * 7;
        if (overlapsAirport(x,z,w,d)) continue;
        if (overlapsRimacChannel(x,z,w,d)) continue;
        if (!isRoadClearance(x,z,w,d)) continue;
        if (overlapsMissionAccess(x, z, w + 4, d + 4)) continue;
        if (Math.abs(z + 380) < 50) continue;
        if (occupied.some((p) => Math.abs(p.x-x) < (p.w+w)/2 && Math.abs(p.z-z) < (p.d+d)/2)) continue;
        if (midRise.some((m) => Math.hypot(m.x-x, m.z-z) < 34)) continue;
        occupied.push({x,z,w:w+8,d:d+8});
        midRise.push({x,z});
        const floors = 10 + Math.floor(random() * 7);
        const h = floors * 3.1;
        const terrainY = groundHeightAt(x, z);
        registerCityBuilding(citySectorDefinitions, {
          id: `tower:${towerIndex}`, kind: 'filler',
          x, z, width: w, depth: d, height: h, baseY: terrainY,
          style: zone.style, color: palettes[towerIndex % palettes.length], seed: 20270101 + towerIndex,
        });
        towerIndex++;
        addCollider(x,terrainY+h/2,z,w,h,d,'new_residential_building');
        placedTowers++;
      }
    }
    console.info('[World placement] Torres medianas para columpio:', towerIndex, 'y edificios elevados:', tallFiller.length);
  }

  // Interiores reconstruidos con los mismos vanos y puertas interactivas del juego.
  const interiorWallMat = new THREE.MeshStandardMaterial({
    color: 0xd7cbb8, map: textures.concrete, normalMap: textures.concreteNormal,
    roughness: 0.88,
  });
  INTERIOR_WALLS.forEach((wall, index) => {
    const segment = new THREE.Mesh(
      new THREE.BoxGeometry(wall.w, wall.h, wall.d),
      interiorWallMat
    );
    segment.position.set(wall.x, wall.y + wall.h/2, wall.z);
    segment.castShadow = true;
    segment.receiveShadow = true;
    segment.name = 'nuevo-muro-interior';
    scene.add(segment);
    // Antes estos paños solo eran visuales: el jugador podía atravesarlos.
    // Registrar exactamente la misma caja como collider mantiene sólidos los muros
    // y respeta los vanos porque INTERIOR_WALLS ya viene dividido alrededor de puertas.
    addCollider(wall.x, wall.y + wall.h/2, wall.z, wall.w, wall.h, wall.d, `interior_wall_${index}`);
  });

  // Suelos y falsos techos para que los interiores no parezcan cajas vacías.
  const interiorFloorMat = new THREE.MeshStandardMaterial({ color: 0xc2b9a8, map: textures.concrete, normalMap: textures.concreteNormal, roughness: 0.9 });
  const interiorCeilingMat = new THREE.MeshStandardMaterial({ color: 0xe6e0d5, roughness: 0.94 });
  const interiors = [
    { x:24, z:-96, w:19.1, d:19.1, h:3.8 },
    { x:65, z:-621, w:19.1, d:19.1, h:3.8 },
    { x:284, z:-163, w:19.1, d:25.1, h:4.2 },
    { x:-107, z:222, w:15.1, d:15.1, h:3.8 },
    { x:215, z:222, w:15.1, d:15.1, h:3.8 },
  ];
  for (const interior of interiors) {
    const floor = new THREE.Mesh(new THREE.BoxGeometry(interior.w, 0.16, interior.d), interiorFloorMat);
    floor.position.set(interior.x, -0.08, interior.z);
    floor.receiveShadow = true;
    scene.add(floor);
    const ceiling = new THREE.Mesh(new THREE.BoxGeometry(interior.w, 0.12, interior.d), interiorCeilingMat);
    ceiling.position.set(interior.x, interior.h - 0.06, interior.z);
    ceiling.receiveShadow = true;
    scene.add(ceiling);
  }

  // Recuperar en el mapa nuevo los interiores de campaña: el constructor antiguo
  // conserva sus zonas/luces/puertas, pero su geometría se descarta al limpiar staging.
  const venueWallMat = new THREE.MeshStandardMaterial({ color: 0xcfc5b5, map: textures.concrete, normalMap: textures.concreteNormal, roughness: 0.86 });
  const venueFloorMat = new THREE.MeshStandardMaterial({ color: 0x8f8b83, map: textures.concrete, normalMap: textures.concreteNormal, roughness: 0.82 });
  const venueRoofMat = new THREE.MeshStandardMaterial({ color: 0xb8b2a7, map: textures.concrete, roughness: 0.9 });
  const venueFurnitureMat = new THREE.MeshStandardMaterial({ color: 0x79543a, map: textures.cerroBrick, roughness: 0.84 });
  const interiorBundles = new InteriorBundleRegistry(scene, WORLD_COLLIDERS);
  for (const venue of MISSION_INTERIOR_VENUES) {
    if (venue.id === 'gran_mall' || venue.id === 'taller_lima_interior' || venue.style === 'station') continue;
    const bundleRoot = new THREE.Group();
    const facadeRoot = new THREE.Group();
    facadeRoot.name = 'interior-exterior:' + venue.id;
    const colliderStartIndex = WORLD_COLLIDERS.length;
    bundleRoot.name = 'interior-bundle:' + venue.id;
    bundleRoot.userData.interiorId = venue.id;
    bundleRoot.userData.residency = 'resident';
    const baseY = groundHeightAt(venue.x, venue.z);
    const wallT = 0.46;
    const doorW = venue.id === 'torre_javier_prado' ? 4.5 : venue.style === 'mall' || venue.style === 'hangar' || venue.id === 'mercado_san_martin' ? 3.2 : 2.4;
    const sideW = (venue.w - doorW) / 2;
    const frontZ = venue.z + venue.d / 2 - wallT / 2;
    const walls: Array<[number,number,number,number,number,number,string]> = [
      [wallT,venue.h,venue.d,venue.x-venue.w/2+wallT/2,baseY+venue.h/2,venue.z,venue.id+'_west'],
      [wallT,venue.h,venue.d,venue.x+venue.w/2-wallT/2,baseY+venue.h/2,venue.z,venue.id+'_east'],
      [venue.w,venue.h,wallT,venue.x,baseY+venue.h/2,venue.z-venue.d/2+wallT/2,venue.id+'_rear'],
      [sideW,venue.h,wallT,venue.x-(doorW+sideW)/2,baseY+venue.h/2,frontZ,venue.id+'_front_left'],
      [sideW,venue.h,wallT,venue.x+(doorW+sideW)/2,baseY+venue.h/2,frontZ,venue.id+'_front_right'],
      [doorW,venue.h-2.65,wallT,venue.x,baseY+(venue.h+2.65)/2,frontZ,venue.id+'_front_header'],
    ];
    const facadeColliders: WorldColliderDef[] = [];
    for (const [w,h,d,x,y,z,tag] of walls) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),venueWallMat);
      // La envolvente exterior y sus colisiones no se descargan con el interior:
      // evita que los locales se conviertan en techos y columnas sueltas a distancia.
      wall.position.set(x,y,z); wall.castShadow = true; wall.receiveShadow = true; facadeRoot.add(wall);
      facadeColliders.push({ x, y: y - h / 2, z, w, h, d, tag });
    }
    const floor = new THREE.Mesh(new THREE.BoxGeometry(venue.w-0.8,0.16,venue.d-0.8),venueFloorMat);
    floor.position.set(venue.x,baseY+0.04,venue.z); floor.receiveShadow=true; bundleRoot.add(floor);

    if (venue.id === 'torre_javier_prado') {
      // La torre deja de ser una carcasa alta: cada nivel tiene losa 3D,
      // distribución interior propia y una escalera continua desde el lobby.
      const storyHeight = 4.2;
      const storyCount = 17;
      const slabThickness = 0.22;
      const towerFloorMat = new THREE.MeshStandardMaterial({ color:0xc7cbd0, map:textures.concrete, roughness:0.86 });
      const towerColumnMat = new THREE.MeshStandardMaterial({ color:0x64748b, metalness:0.42, roughness:0.48 });
      const towerPartitionMat = new THREE.MeshStandardMaterial({ color:0x9aa8b5, transparent:true, opacity:0.34, metalness:0.18, roughness:0.3 });
      const towerDeskMat = new THREE.MeshStandardMaterial({ color:0x654b38, roughness:0.76 });
      const towerScreenMat = new THREE.MeshStandardMaterial({ color:0x172b3d, emissive:0x163c59, emissiveIntensity:0.32, roughness:0.32 });
      // Hueco de escalera lateral: las losas se construyen en cuatro paños para no taparlo.
      const stairX = venue.x + TOWER_STAIR.xc;
      const stairZStart = venue.z + TOWER_STAIR.zs;
      const stairWidth = 2 * TOWER_STAIR.hx + 0.5;
      const stairLength = TOWER_CORE_DEPTH + 0.2;
      const leftEdge = venue.x - (venue.w-0.8)/2;
      const rightEdge = venue.x + (venue.w-0.8)/2;
      const frontEdge = venue.z - (venue.d-0.8)/2;
      const backEdge = venue.z + (venue.d-0.8)/2;
      const holeLeft = stairX - stairWidth/2;
      const holeRight = stairX + stairWidth/2;
      const holeBack = stairZStart + stairLength;
      const addTowerSlab = (cx:number,cz:number,w:number,d:number,y:number,tag:string) => {
        if (w <= 0.1 || d <= 0.1) return;
        const slab = new THREE.Mesh(new THREE.BoxGeometry(w,slabThickness,d),towerFloorMat);
        slab.position.set(cx,y-slabThickness/2,cz);
        slab.receiveShadow=true; slab.castShadow=true; bundleRoot.add(slab);
        addCollider(cx,y-slabThickness/2,cz,w,slabThickness,d,tag);
      };
      buildTowerStairs(bundleRoot, addCollider, venue.x, venue.z, baseY);
      for (let level=1; level<=storyCount; level++) {
        const levelY = baseY + level*storyHeight;
        // Paños laterales + extremos: abertura real para subir al siguiente piso.
        addTowerSlab((leftEdge+holeLeft)/2,venue.z,holeLeft-leftEdge,backEdge-frontEdge,levelY, 'torre_piso_'+level+'_oeste');
        addTowerSlab((holeRight+rightEdge)/2,venue.z,rightEdge-holeRight,backEdge-frontEdge,levelY, 'torre_piso_'+level+'_este');
        addTowerSlab(venue.x,(frontEdge+stairZStart)/2,venue.w-0.8,stairZStart-frontEdge,levelY,'torre_piso_'+level+'_frente');
        addTowerSlab(venue.x,(holeBack+backEdge)/2,venue.w-0.8,backEdge-holeBack,levelY,'torre_piso_'+level+'_fondo');

        // Columnas estructurales y oficinas abiertas: geometría real, no una imagen plana.
        for (const dx of [-14.2,14.2]) for (const dz of [-13.2,13.2]) {
          const column = new THREE.Mesh(new THREE.BoxGeometry(0.42,storyHeight-0.22,0.42),towerColumnMat);
          column.position.set(venue.x+dx,levelY-storyHeight/2+0.02,venue.z+dz);
          column.castShadow=true; bundleRoot.add(column);
          addCollider(column.position.x,column.position.y,column.position.z,0.42,storyHeight-0.22,0.42,'torre_columna_'+level+'_'+dx+'_'+dz);
        }
      }
      buildTowerInterior(bundleRoot, addCollider, {
        vx: venue.x, vz: venue.z, baseY, storyHeight, storyCount,
        hole: { x0: holeLeft - venue.x, x1: holeRight - venue.x, z0: stairZStart - venue.z, z1: holeBack - venue.z },
      });
    }

    const roof = new THREE.Mesh(new THREE.BoxGeometry(venue.w+0.35,0.38,venue.d+0.35),venueRoofMat);
    roof.position.set(venue.x,baseY+venue.h+0.19,venue.z); roof.receiveShadow=true; if (venue.style !== 'hangar') facadeRoot.add(roof);

    // Fachada exterior terminada: los recintos de campaña no deben verse como cajas grises provisionales.
    const front = venue.z + venue.d/2;
    const facadeAccent = new THREE.MeshStandardMaterial({ color: venue.color, roughness: 0.58, metalness: 0.12 });
    const facadeTrim = new THREE.MeshStandardMaterial({ color: 0xe8e1d4, roughness: 0.78 });
    const facadeMetal = new THREE.MeshStandardMaterial({ color: 0x263746, metalness: 0.58, roughness: 0.4 });
    const facadeGlass = new THREE.MeshStandardMaterial({ color: 0x78bfd4, roughness: 0.2, metalness: 0.12, transparent: true, opacity: 0.48 });
    const facadeBase = new THREE.Mesh(new THREE.BoxGeometry(venue.w-0.5,0.34,0.22),facadeMetal);
    facadeBase.position.set(venue.x,baseY+0.28,front+0.22); facadeRoot.add(facadeBase);
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(venue.w-0.7,0.72,0.24),facadeAccent);
    fascia.position.set(venue.x,baseY+venue.h-0.78,front+0.22); fascia.castShadow=true; facadeRoot.add(fascia);
    const roofCoping = new THREE.Mesh(new THREE.BoxGeometry(venue.w+0.65,0.22,venue.d+0.65),facadeTrim);
    roofCoping.position.set(venue.x,baseY+venue.h+0.42,venue.z); if (venue.style !== 'hangar') facadeRoot.add(roofCoping);
    if (venue.style === 'hangar') {
      // Hangar: techo abovedado de chapa, frontis semielíptico, puerta corrediza gigante y franjas de seguridad.
      const a = venue.w / 2 + 0.25, rise = 5.2, len = venue.d + 0.8;
      const archMat = new THREE.MeshStandardMaterial({ color: 0xaeb7bf, roughness: 0.45, metalness: 0.55, side: THREE.DoubleSide });
      const arch = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, len, 40, 1, true, Math.PI / 2, Math.PI), archMat);
      arch.geometry.rotateX(Math.PI / 2); arch.scale.set(a, rise, 1);
      arch.position.set(venue.x, baseY + venue.h, venue.z); arch.castShadow = true; arch.receiveShadow = true; facadeRoot.add(arch);
      const ribMat = new THREE.MeshStandardMaterial({ color: 0x4b5560, roughness: 0.5, metalness: 0.6 });
      for (let i = 0; i <= 8; i++) {
        const rib = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 6, 40, Math.PI), ribMat);
        rib.scale.set(a + 0.05, rise + 0.05, 1); rib.position.set(venue.x, baseY + venue.h, venue.z - len / 2 + 0.4 + i * ((len - 0.8) / 8)); facadeRoot.add(rib);
      }
      const tym = new THREE.Shape(); tym.absarc(0, 0, 1, 0, Math.PI, false); tym.closePath();
      for (const zEnd of [front + 0.02, venue.z - venue.d / 2 - 0.02]) {
        const t = new THREE.Mesh(new THREE.ShapeGeometry(tym, 24), new THREE.MeshStandardMaterial({ color: 0xd8dde2, roughness: 0.6, metalness: 0.3, side: THREE.DoubleSide }));
        t.scale.set(a - 0.25, rise, 1); t.position.set(venue.x, baseY + venue.h, zEnd); facadeRoot.add(t);
      }
      // Hojas de la puerta corrediza (decorativas, el vano de 3.2 m sigue libre)
      const doorMat = new THREE.MeshStandardMaterial({ color: 0x8e99a3, roughness: 0.5, metalness: 0.5 });
      const hazard = new THREE.MeshStandardMaterial({ color: 0xf5c518, roughness: 0.6 });
      const leafW = (venue.w - doorW) / 2 - 0.5;
      for (const side of [-1, 1]) {
        const lx = venue.x + side * (doorW / 2 + 0.25 + leafW / 2);
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, venue.h - 0.7, 0.14), doorMat);
        leaf.position.set(lx, baseY + (venue.h - 0.7) / 2 + 0.1, front + 0.4); leaf.castShadow = true; facadeRoot.add(leaf);
        for (let k = 1; k < 6; k++) { const seam = new THREE.Mesh(new THREE.BoxGeometry(0.06, venue.h - 0.7, 0.05), ribMat); seam.position.set(lx - leafW / 2 + k * leafW / 6, baseY + (venue.h - 0.7) / 2 + 0.1, front + 0.5); facadeRoot.add(seam); }
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.35, 0.05), hazard); stripe.position.set(lx, baseY + 0.45, front + 0.5); facadeRoot.add(stripe);
        const edge = new THREE.Mesh(new THREE.BoxGeometry(0.3, venue.h - 0.7, 0.18), hazard); edge.position.set(venue.x + side * (doorW / 2 + 0.4), baseY + (venue.h - 0.7) / 2 + 0.1, front + 0.42); facadeRoot.add(edge);
      }
      const track = new THREE.Mesh(new THREE.BoxGeometry(venue.w - 0.6, 0.3, 0.3), ribMat); track.position.set(venue.x, baseY + venue.h - 0.45, front + 0.5); facadeRoot.add(track);
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const g = cv.getContext('2d')!;
      g.fillStyle = '#0f172a'; g.fillRect(0, 0, 512, 128); g.fillStyle = '#f5c518'; g.font = 'bold 76px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('HANGAR', 256, 68);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.5), new THREE.MeshBasicMaterial({ map: tex })); sign.position.set(venue.x, baseY + venue.h + 2.2, front + 0.06); facadeRoot.add(sign);
    }
    for (const side of [-1,1]) {
      const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.34,venue.h-1.1,0.34),facadeTrim);
      pilaster.position.set(venue.x+side*(venue.w/2-0.55),baseY+(venue.h-1.1)/2+0.48,front+0.2);
      pilaster.castShadow=true; facadeRoot.add(pilaster);
    }
    // Ventanales laterales al acceso; nunca invaden el vano central de la puerta.
    const windowWidth = Math.min(venue.w*0.24,5.2);
    for (const side of venue.style === 'hangar' ? [] as number[] : [-1,1]) {
      const wx=venue.x+side*(venue.w*0.31);
      const wy=baseY+Math.min(2.25,venue.h*0.38);
      const frame=new THREE.Mesh(new THREE.BoxGeometry(windowWidth+0.24,1.72,0.16),facadeMetal);
      frame.position.set(wx,wy,front+0.22); facadeRoot.add(frame);
      const pane=new THREE.Mesh(new THREE.BoxGeometry(windowWidth,1.48,0.08),facadeGlass);
      pane.position.set(wx,wy,front+0.31); facadeRoot.add(pane);
      const sill=new THREE.Mesh(new THREE.BoxGeometry(windowWidth+0.42,0.14,0.34),facadeTrim);
      sill.position.set(wx,wy-0.91,front+0.28); facadeRoot.add(sill);
    }

    if (venue.id === 'torre_javier_prado') {
      // Torre financiera de 22 niveles: muro cortina de vidrio, montantes y losas
      // de concreto visibles. El lobby permanece a escala peatonal en la planta baja.
      const towerGlass = new THREE.MeshStandardMaterial({
        color: 0x8bb9cf, roughness: 0.2, metalness: 0.28,
        transparent: true, opacity: 0.78, emissive: 0x16344a, emissiveIntensity: 0.12,
      });
      const towerConcrete = new THREE.MeshStandardMaterial({ color: 0xb9bec2, roughness: 0.88 });
      const towerMetal = new THREE.MeshStandardMaterial({ color: 0x263746, metalness: 0.72, roughness: 0.34 });
      const levels = 20;
      for (let level = 0; level < levels; level++) {
        const y = baseY + 4.2 + level * 3.25;
        // Paños de vidrio entre losas; frente y laterales.
        const frontPane = new THREE.Mesh(new THREE.BoxGeometry(venue.w - 1.25, 2.55, 0.12), towerGlass);
        frontPane.position.set(venue.x, y, front + 0.26); facadeRoot.add(frontPane);
        for (const side of [-1, 1]) {
          const sidePane = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.55, venue.d - 1.25), towerGlass);
          sidePane.position.set(venue.x + side * (venue.w / 2 + 0.025), y, venue.z);
          facadeRoot.add(sidePane);
        }
        // Canto de losa de concreto en cada nivel.
        const slab = new THREE.Mesh(new THREE.BoxGeometry(venue.w + 0.22, 0.22, venue.d + 0.22), towerConcrete);
        slab.position.set(venue.x, y - 1.48, venue.z); slab.castShadow = true; facadeRoot.add(slab);
      }
      // Montantes verticales del muro cortina.
      for (let i = -4; i <= 4; i++) {
        const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.12, venue.h - 2.2, 0.16), towerMetal);
        mullion.position.set(venue.x + i * 3.65, baseY + (venue.h - 2.2) / 2 + 1.1, front + 0.34);
        facadeRoot.add(mullion);
      }
      // Zócalo de concreto a ambos lados; el acceso peatonal central queda libre.
      for (const side of [-1, 1]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry((venue.w - 4.5) / 2, 3.0, 0.34), towerConcrete);
        pier.position.set(venue.x + side * (4.5 / 2 + (venue.w - 4.5) / 4), baseY + 1.5, front + 0.28);
        facadeRoot.add(pier);
      }
      const lobbyLintel = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.38, 0.42), towerConcrete);
      lobbyLintel.position.set(venue.x, baseY + 2.84, front + 0.3); facadeRoot.add(lobbyLintel);
    }
    // Marquesina sobre el vano: el acceso sigue completamente despejado a nivel de suelo.
    const canopy=new THREE.Mesh(new THREE.BoxGeometry(Math.min(venue.w*0.42,6.2),0.18,1.35),facadeMetal);
    canopy.position.set(venue.x,baseY+2.82,front+0.72); canopy.castShadow=true; facadeRoot.add(canopy);
    const canopyLight=new THREE.Mesh(new THREE.BoxGeometry(Math.min(venue.w*0.36,5.4),0.07,0.12),new THREE.MeshStandardMaterial({color:0xffedbd,emissive:0xffd98a,emissiveIntensity:0.65}));
    canopyLight.position.set(venue.x,baseY+2.69,front+1.22); facadeRoot.add(canopyLight);
    // Umbral bajo y explanada corta, sin escalones altos ni colisiones que bloqueen el vano.
    const threshold=new THREE.Mesh(new THREE.BoxGeometry(Math.min(venue.w*0.42,6.2),0.12,1.15),facadeTrim);
    threshold.position.set(venue.x,baseY+0.06,front+0.7); threshold.receiveShadow=true; facadeRoot.add(threshold);

    // Mobiliario funcional mínimo por categoría; el pasillo central queda libre.
    const counterW = Math.min(venue.w*0.32,6.5);
    const counterZ = venue.z-venue.d*0.22;
    const counter = new THREE.Mesh(new THREE.BoxGeometry(counterW,0.95,1.1),venueFurnitureMat);
    counter.position.set(venue.x+venue.w*0.22,baseY+0.52,counterZ); counter.castShadow=true; facadeRoot.add(counter);
    addCollider(counter.position.x,baseY+0.52,counter.position.z,counterW,1.0,1.1,venue.id+'_counter');
    if (venue.style === 'mall' || venue.style === 'gallery' || venue.style === 'textile') {
      for (const side of [-1,1]) {
        const rack = new THREE.Mesh(new THREE.BoxGeometry(1.0,1.9,Math.max(3,venue.d*0.42)),venueFurnitureMat);
        rack.position.set(venue.x+side*venue.w*0.32,baseY+1.0,venue.z-0.3); rack.castShadow=true; facadeRoot.add(rack);
        addCollider(rack.position.x,baseY+1.0,rack.position.z,1.05,1.95,Math.max(3,venue.d*0.42),venue.id+'_rack_'+side);
      }
    } else if (venue.style === 'workshop' || venue.style === 'warehouse' || venue.style === 'hangar') {
      for (const side of [-1,1]) {
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.0,2.2,venue.d*0.42),venueFurnitureMat);
        shelf.position.set(venue.x+side*venue.w*0.34,baseY+1.1,venue.z); facadeRoot.add(shelf);
        addCollider(shelf.position.x,baseY+1.1,shelf.position.z,1.05,2.25,venue.d*0.42,venue.id+'_shelf_'+side);
      }
    }
    const venueLight = legacy.interiorZones.find((zone) => zone.id === venue.id)?.light;
    if (venueLight) bundleRoot.add(venueLight);
    const bundleColliders = WORLD_COLLIDERS.slice(colliderStartIndex);
    // Mantener las colisiones de fachada activas incluso cuando se descarga el mobiliario/interior.
    WORLD_COLLIDERS.push(...facadeColliders);
    interiorBundles.register({
      id: venue.id,
      name: venue.name,
      root: bundleRoot,
      bounds: { minX: venue.x - venue.w / 2, maxX: venue.x + venue.w / 2, minZ: venue.z - venue.d / 2, maxZ: venue.z + venue.d / 2 },
      colliders: bundleColliders,
    });
    scene.add(facadeRoot);
    scene.add(bundleRoot);
  }

  // Arranca con los interiores cercanos al JATO; los demás se mantienen fuera de la escena.
  interiorBundles.initialize(65, -621, 95);
  // Manifiesto inmutable: fuente de verdad para reconstruir cada sector.
  const citySectorManifest = Array.from(citySectorDefinitions.values())
    .sort((a, b) => a.key.localeCompare(b.key))
    .map((sector) => ({
      ...sector,
      buildings: sector.buildings.slice().sort((a, b) => a.id.localeCompare(b.id)),
    }));
  scene.userData.citySectorDefinitions = citySectorManifest;
  // Streaming de interiores: conserva fachadas, y monta/desmonta el interior según proximidad.
  scene.userData.interiorBundles = interiorBundles;
  scene.userData.updateInteriorBundles = (x: number, z: number, activeId?: string | null) => interiorBundles.update(x, z, activeId);
  scene.userData.getInteriorBundleStats = () => interiorBundles.getStats();

  // Sustituir la generación monolítica por el cargador por sectores. Las recetas
  // conservan la identidad; los colliders se separan por sector antes de descargar.
  const oldCityGeometries = new Set<THREE.BufferGeometry>();
  cityLodObjects.forEach((lod) => {
    lod.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.geometry) oldCityGeometries.add(mesh.geometry);
    });
    lod.removeFromParent();
  });
  oldCityGeometries.forEach((geometry) => geometry.dispose());
  cityLodObjects.length = 0;

  const cityStreamer = new CitySectorStreamer({
    scene,
    definitions: citySectorManifest,
    colliders: WORLD_COLLIDERS,
    lods: cityLodObjects,
    textures: {
      modernBuilding: textures.modernBuilding,
      colonialBuilding: textures.colonialBuilding,
      gamarraBuilding: textures.gamarraBuilding,
      smpBuilding: textures.smpBuilding,
      cerroBrick: textures.cerroBrick,
      portContainer: textures.portContainer,
      concrete: textures.concrete,
    },
    roofMaterial: roofMat,
  });
  // El JATO es el punto de inicio: se precargan sus sectores y el anillo cercano.
  cityStreamer.update(65, -621);
  scene.userData.citySectorStreamer = cityStreamer;
  scene.userData.getCityStreamingStats = () => cityStreamer.getStats();
  let pinnedMissionSector: string | null = null;
  scene.userData.updateCitySectors = (x: number, z: number, targetX?: number, targetZ?: number) => {
    const nextPinned = Number.isFinite(targetX) && Number.isFinite(targetZ)
      ? citySectorKey(targetX as number, targetZ as number)
      : null;
    if (pinnedMissionSector && pinnedMissionSector !== nextPinned) cityStreamer.unpinSector(pinnedMissionSector);
    if (nextPinned && nextPinned !== pinnedMissionSector) cityStreamer.pinSector(nextPinned);
    pinnedMissionSector = nextPinned;
    cityStreamer.update(x, z);
  };

  // Plazoleta peatonal de Gamarra: conecta las entradas de la galería y del taller
  // con la vereda de la manzana; no se coloca calzada ni tráfico dentro de la parcela.
  {
    const plazaX = 260, plazaZ = 94;
    const plazaY = groundHeightAt(plazaX, plazaZ);
    const pavingMat = new THREE.MeshStandardMaterial({ color: 0xb8b2a6, map: textures.concrete, roughness: 0.92 });
    const plaza = new THREE.Mesh(new THREE.BoxGeometry(72, 0.16, 28), pavingMat);
    plaza.position.set(plazaX, plazaY + 0.04, plazaZ);
    plaza.receiveShadow = true;
    plaza.name = 'plazoleta-peatonal-galerias-gamarra';
    scene.add(plaza);
    {
      // Figura coronada (modelo del usuario) con esqueleto: respira y gira la cabeza lentamente.
      const fx = 248, fz = 90, fy = plazaY + 0.12;
      void createRiggedQueen().then(({ group, update }) => {
        group.name = 'figura-coronada-plazoleta';
        group.position.set(fx, fy, fz);
        group.rotation.y = Math.PI * 0.5;
        scene.add(group);
        IDLE_ANIMATORS.push((t, px, pz) => { if (Math.abs(px - fx) < 90 && Math.abs(pz - fz) < 90) update(t); });
      });
      addCollider(fx, fy + 0.9, fz, 0.8, 1.8, 0.7, 'figura_plazoleta');
    }
    // Senderos directos desde ambas puertas hacia la plazoleta.
    for (const x of [238, 282]) {
      const path = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.12, 17), pavingMat);
      path.position.set(x, groundHeightAt(x, 85) + 0.08, 85.5);
      path.receiveShadow = true;
      scene.add(path);
    }
    const planterMat = new THREE.MeshStandardMaterial({ color: 0x626d53, roughness: 0.96 });
    const planterSoil = new THREE.MeshStandardMaterial({ color: 0x514b3c, roughness: 1 });
    for (const x of [229, 291]) {
      const planter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.72, 3.2), planterMat);
      planter.position.set(x, plazaY + 0.36, 101.5);
      planter.castShadow = true; planter.receiveShadow = true; scene.add(planter);
      const soil = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.12, 2.7), planterSoil);
      soil.position.set(x, plazaY + 0.77, 101.5); scene.add(soil);
      for (let i = 0; i < 3; i++) {
        const shrub = new THREE.Mesh(
          new THREE.SphereGeometry(0.58 + i * 0.08, 8, 6),
          new THREE.MeshStandardMaterial({ color: i % 2 ? 0x4e8b54 : 0x6c9d5c, roughness: 0.95 })
        );
        shrub.position.set(x + (i - 1) * 0.62, plazaY + 1.35, 101.5 + (i % 2 ? 0.25 : -0.25));
        shrub.castShadow = true; scene.add(shrub);
      }
    }
  }

  for (const wall of COVER_WALLS) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(wall.w, wall.h, wall.d), new THREE.MeshStandardMaterial({ color: 0xa9a49a, map: textures.concrete, roughness: 0.9 }));
    mesh.position.set(wall.x, wall.y + wall.h / 2, wall.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  // Mobiliario residencial básico con colisión: cama, mesa y armario en cada casa.
  const furnitureWood = new THREE.MeshStandardMaterial({ color: 0x79543a, map: textures.cerroBrick, roughness: 0.84 });
  const furnitureFabric = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.92 });
  const homeRoofMat = new THREE.MeshStandardMaterial({ color: 0x9b4934, map: textures.cerroBrick, normalMap: textures.brickNormal, normalScale: new THREE.Vector2(0.48,0.48), roughness: 0.9 });
  const homeGlassMat = new THREE.MeshStandardMaterial({ color: 0x8bd4e8, transparent: true, opacity: 0.48, roughness: 0.18, metalness: 0.12 });
  const homeTrimMat = new THREE.MeshStandardMaterial({ color: 0xe8dcc5, roughness: 0.86 });
  for (const home of [{x:-107,z:222},{x:215,z:222}]) {
    // Techo a dos aguas, aleros, cumbrera y pequeño porche en la entrada sur.
    const leftRoof = new THREE.Mesh(new THREE.BoxGeometry(9.4,0.24,17.4),homeRoofMat);
    leftRoof.position.set(home.x-2.15,4.82,home.z); leftRoof.rotation.z=0.34; leftRoof.castShadow=true; leftRoof.receiveShadow=true; scene.add(leftRoof);
    const rightRoof = new THREE.Mesh(new THREE.BoxGeometry(9.4,0.24,17.4),homeRoofMat);
    rightRoof.position.set(home.x+2.15,4.82,home.z); rightRoof.rotation.z=-0.34; rightRoof.castShadow=true; rightRoof.receiveShadow=true; scene.add(rightRoof);
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.42,0.36,17.8),homeTrimMat);
    ridge.position.set(home.x,5.55,home.z); ridge.castShadow=true; scene.add(ridge);
    for(const side of [-1,1]){
      const gutter = new THREE.Mesh(new THREE.BoxGeometry(0.16,0.18,17.6),homeTrimMat);
      gutter.position.set(home.x+side*4.35,3.95,home.z); scene.add(gutter);
    }
    const porch = new THREE.Mesh(new THREE.BoxGeometry(5.2,0.18,3.4),homeTrimMat);
    porch.position.set(home.x,0.16,home.z-9.4); porch.receiveShadow=true; scene.add(porch);
    const porchStep = new THREE.Mesh(new THREE.BoxGeometry(4.2,0.16,0.8),homeTrimMat);
    porchStep.position.set(home.x,0.08,home.z-11.35); scene.add(porchStep);
    for(const side of [-1,1]){
      const window = new THREE.Mesh(new THREE.BoxGeometry(0.12,1.55,2.25),homeGlassMat);
      window.position.set(home.x+side*7.78,2.0,home.z+2.4); scene.add(window);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(0.28,0.14,2.55),homeTrimMat);
      sill.position.set(home.x+side*7.72,1.18,home.z+2.4); scene.add(sill);
    }
  }
  // Mercado Don Lucho: edificio completo en el mundo nuevo (el shell legado se descarta al reconstruir la ciudad).
  {
    const x=24, z=-96, w=20, d=20, h=3.8, front=z+d/2;
    const wallMat=new THREE.MeshStandardMaterial({color:0xc9b99f,map:textures.cerroBrick,roughness:0.9});
    const trimMat=new THREE.MeshStandardMaterial({color:0xf2e5cf,roughness:0.78});
    const redMat=new THREE.MeshStandardMaterial({color:0x9f2727,roughness:0.58});
    const glassMat=new THREE.MeshStandardMaterial({color:0x8bc9df,transparent:true,opacity:0.48,roughness:0.18});
    const metalMat=new THREE.MeshStandardMaterial({color:0x263746,metalness:0.55,roughness:0.4});
    const addWall=(ww:number,hh:number,dd:number,xx:number,yy:number,zz:number,tag:string)=>{
      const mesh=new THREE.Mesh(new THREE.BoxGeometry(ww,hh,dd),wallMat);
      mesh.position.set(xx,yy,zz); mesh.castShadow=true; mesh.receiveShadow=true; scene.add(mesh);
      addCollider(xx,yy,zz,ww,hh,dd,tag);
    };
    const floor=new THREE.Mesh(new THREE.BoxGeometry(w-0.35,0.18,d-0.35),new THREE.MeshStandardMaterial({color:0xb8b2a6,roughness:0.92}));
    floor.position.set(x,0.04,z); floor.receiveShadow=true; scene.add(floor);
    // Laterales y fondo cerrados; frente dividido para dejar un acceso real de 2.8 m.
    addWall(0.32,h,d,x-w/2+0.16,h/2,z,'market_new_west');
    addWall(0.32,h,d,x+w/2-0.16,h/2,z,'market_new_east');
    addWall(w,h,0.32,x,h/2,z-d/2+0.16,'market_new_rear');
    addWall((w-2.8)/2,h,0.32,x-(w+2.8)/4,h/2,front-0.16,'market_new_front_left');
    addWall((w-2.8)/2,h,0.32,x+(w+2.8)/4,h/2,front-0.16,'market_new_front_right');
    addWall(2.8,h-2.45,0.32,x,(h+2.45)/2,front-0.16,'market_new_front_header');
    const roof=new THREE.Mesh(new THREE.BoxGeometry(w+0.6,0.32,d+0.6),wallMat);
    roof.position.set(x,h+0.16,z); roof.castShadow=true; roof.receiveShadow=true; scene.add(roof);
    const fascia=new THREE.Mesh(new THREE.BoxGeometry(w+0.2,0.58,0.42),redMat);
    fascia.position.set(x,h-0.46,front+0.18); fascia.castShadow=true; scene.add(fascia);
    for(const side of [-1,1]){
      const wx=x+side*6.1;
      const frame=new THREE.Mesh(new THREE.BoxGeometry(4.6,1.5,0.18),metalMat);
      frame.position.set(wx,2.25,front+0.02); scene.add(frame);
      const pane=new THREE.Mesh(new THREE.BoxGeometry(4.35,1.28,0.09),glassMat);
      pane.position.set(wx,2.25,front+0.12); scene.add(pane);
      const sill=new THREE.Mesh(new THREE.BoxGeometry(4.9,0.16,0.34),trimMat);
      sill.position.set(wx,1.43,front+0.08); scene.add(sill);
    }
    for(const side of [-1,1]){
      const pier=new THREE.Mesh(new THREE.BoxGeometry(0.38,h-0.8,0.42),trimMat);
      pier.position.set(x+side*(w/2-0.42),h/2-0.1,front+0.12); scene.add(pier);
    }
    const doorFrame=new THREE.Mesh(new THREE.BoxGeometry(3.05,2.5,0.18),metalMat);
    doorFrame.position.set(x,1.25,front+0.02); scene.add(doorFrame);
    const doorGlass=new THREE.Mesh(new THREE.BoxGeometry(2.72,2.22,0.07),glassMat);
    doorGlass.position.set(x,1.25,front+0.13); scene.add(doorGlass);
    const awning=new THREE.Mesh(new THREE.BoxGeometry(11,0.2,1.5),redMat);
    awning.position.set(x,2.88,front+0.75); awning.castShadow=true; scene.add(awning);
    const sign=new THREE.Mesh(new THREE.BoxGeometry(8.2,0.9,0.24),redMat);
    sign.position.set(x,3.35,front+0.28); sign.castShadow=true; scene.add(sign);
    const signText=document.createElement('canvas');
    signText.width=512; signText.height=96;
    const ctx=signText.getContext('2d');
    if(ctx){ctx.fillStyle='#9f2727';ctx.fillRect(0,0,512,96);ctx.fillStyle='#fff';ctx.font='bold 54px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('MERCADO DON LUCHO',256,48);}
    const signTexture=new THREE.CanvasTexture(signText);
    const signLabel=new THREE.Mesh(new THREE.PlaneGeometry(7.8,0.72),new THREE.MeshBasicMaterial({map:signTexture,transparent:true,side:THREE.DoubleSide}));
    signLabel.position.set(x,3.35,front+0.42); scene.add(signLabel);
    const sideSign=new THREE.Mesh(new THREE.BoxGeometry(0.18,0.75,4.8),redMat);
    sideSign.position.set(x+w/2+0.12,2.95,z); scene.add(sideSign);
  }

  // Mercado San Martín se construye como local registrado en MISSION_INTERIOR_VENUES:
  // conserva fachada, puerta interactiva, interior con streaming y colisiones coherentes.

  // Mercado Don Lucho: estanterías, productos y refrigerador visibles en el nuevo mundo.
  const marketShelfMat = new THREE.MeshStandardMaterial({ color: 0x8b5a35, roughness: 0.78 });
  const marketProductMats = [0xdc6b38, 0xeabf42, 0x4f9b67, 0x477ca8].map(
    (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.62 })
  );
  for (const sx of [16.8, 31.2]) {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.25, 2.5, 5.8), marketShelfMat);
    shelf.position.set(sx, 1.25, -95.2);
    shelf.castShadow = true;
    scene.add(shelf);
    addCollider(sx, 1.25, -95.2, 1.3, 2.5, 5.9, 'market_shelf');
    for (const level of [0.62, 1.28, 1.94]) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.09, 5.9), marketShelfMat);
      plank.position.set(sx, level, -95.2);
      scene.add(plank);
      for (let item = 0; item < 5; item++) {
        const product = new THREE.Mesh(
          new THREE.BoxGeometry(0.28, 0.38, 0.34),
          marketProductMats[(item + Math.round(level * 3)) % marketProductMats.length]
        );
        product.position.set(sx + (item % 2 ? 0.18 : -0.18), level + 0.23, -97.2 + item * 0.9);
        scene.add(product);
      }
    }
  }
  const marketFridge = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 2.65, 1.35),
    new THREE.MeshStandardMaterial({ color: 0xdbe4e8, metalness: 0.22, roughness: 0.3 })
  );
  marketFridge.position.set(19.1, 1.325, -103.3);
  scene.add(marketFridge);
  addCollider(19.1, 1.32, -103.3, 1.55, 2.65, 1.4, 'market_fridge');
  const fridgeGlass = new THREE.Mesh(
    new THREE.BoxGeometry(1.28, 2.25, 0.035),
    new THREE.MeshStandardMaterial({ color: 0x9dd7e8, transparent: true, opacity: 0.38, roughness: 0.12 })
  );
  fridgeGlass.position.set(19.1, 1.4, -102.61);
  scene.add(fridgeGlass);

  // Mostrador real del mercado, caja, vitrinas y señalética interior.
  const marketCounterMat = new THREE.MeshStandardMaterial({ color: 0x80502f, roughness: 0.76, map: textures.cerroBrick });
  const marketStoneMat = new THREE.MeshStandardMaterial({ color: 0xe8dcc5, roughness: 0.72 });
  const marketCounter = new THREE.Mesh(new THREE.BoxGeometry(9.2, 1.05, 1.1), marketCounterMat);
  marketCounter.position.set(24, 0.525, -100);
  marketCounter.castShadow = true; marketCounter.receiveShadow = true; scene.add(marketCounter);
  addCollider(24, 0.55, -100, 9.2, 1.1, 1.1, 'market_counter');
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(9.35, 0.12, 1.2), marketStoneMat);
  counterTop.position.set(24, 1.1, -100); counterTop.castShadow = true; scene.add(counterTop);
  const cashRegister = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.38, 0.52), new THREE.MeshStandardMaterial({ color: 0x202a35, metalness: 0.45, roughness: 0.38 }));
  cashRegister.position.set(20.7, 1.34, -99.85); cashRegister.castShadow = true; scene.add(cashRegister);
  const registerScreen = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.23, 0.035), new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0c4a6e, emissiveIntensity: 0.35, roughness: 0.2 }));
  registerScreen.position.set(20.7, 1.57, -99.58); scene.add(registerScreen);
  const marketMenuBoardMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.82 });
  for (let i=0;i<3;i++) {
    const board = new THREE.Mesh(new THREE.BoxGeometry(3.1, 1.15, 0.12), marketMenuBoardMat);
    board.position.set(19.5+i*4.5, 3.05, -105.65); board.castShadow = true; scene.add(board);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.12, 0.035), new THREE.MeshStandardMaterial({ color: [0xf59e0b,0x22c55e,0x38bdf8][i], emissive: [0x78350f,0x14532d,0x0c4a6e][i], emissiveIntensity: 0.25 }));
    stripe.position.set(19.5+i*4.5, 3.28, -105.56); scene.add(stripe);
  }
  for (const x of [17.2,30.8]) {
    const produceCrate = new THREE.Mesh(new THREE.BoxGeometry(1.35,0.72,1.15), marketCounterMat);
    produceCrate.position.set(x,0.36,-88.4); produceCrate.castShadow=true; scene.add(produceCrate);
    for(let item=0;item<5;item++){
      const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 16),new THREE.MeshStandardMaterial({color:[0xdc6b38,0xeabf42,0x4f9b67][item%3],roughness:0.7}));
      fruit.position.set(x-0.42+(item%3)*0.4,0.86,-88.65+Math.floor(item/3)*0.4); fruit.castShadow=true; scene.add(fruit);
    }
  }

  // Banco: el mobiliario interior se monta como bundle; cajero y rótulo siguen exteriores.
  const bankCounterMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.42, metalness: 0.32 });
  const bankMarbleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.28 });
  const bankInteriorRoot = new THREE.Group();
  bankInteriorRoot.name = 'interior-bundle:banco_centro';
  bankInteriorRoot.userData.interiorId = 'banco_centro';
  const bankInteriorColliders: WorldColliderDef[] = [];
  const addBankInteriorCollider = (x:number,y:number,z:number,w:number,h:number,d:number,tag:string) => {
    const collider = { x, y: y - h / 2, z, w, h, d, tag };
    bankInteriorColliders.push(collider);
    WORLD_COLLIDERS.push(collider);
  };
  const bankCounter = new THREE.Mesh(new THREE.BoxGeometry(1.15,1.08,12),bankCounterMat);
  bankCounter.position.set(285,0.54,-163); bankCounter.castShadow=true; bankInteriorRoot.add(bankCounter);
  addBankInteriorCollider(285,0.54,-163,1.2,1.1,12,'bank_teller_counter');
  const bankCounterTop = new THREE.Mesh(new THREE.BoxGeometry(1.35,0.12,12.2),bankMarbleMat);
  bankCounterTop.position.set(284.85,1.12,-163); bankCounterTop.castShadow=true; bankInteriorRoot.add(bankCounterTop);
  const tellerGlassMat = new THREE.MeshStandardMaterial({color:0x9dd7e8,transparent:true,opacity:0.32,roughness:0.12,metalness:0.12});
  for(const z of [-167,-163,-159]){
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.07,1.05,2.7),tellerGlassMat);
    glass.position.set(284.35,1.75,z); bankInteriorRoot.add(glass);
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.09,0.08,0.62),bankCounterMat);
    slot.position.set(284.3,1.28,z); bankInteriorRoot.add(slot);
  }
  for(const z of [-171,-155]){
    for(const x of [279.2,282.2]){
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055,0.07,0.9, 20),bankCounterMat);
      post.position.set(x,0.45,z); bankInteriorRoot.add(post);
    }
    const queueBelt = new THREE.Mesh(new THREE.BoxGeometry(3.0,0.07,0.07),new THREE.MeshStandardMaterial({color:0x1e293b,roughness:0.72}));
    queueBelt.position.set(280.7,0.82,z); bankInteriorRoot.add(queueBelt);
  }
  const vault = new THREE.Mesh(new THREE.BoxGeometry(2.2,2.6,2.8),new THREE.MeshStandardMaterial({color:0x475569,metalness:0.82,roughness:0.3}));
  vault.position.set(291.5,1.3,-163); vault.castShadow=true; vault.receiveShadow=true; bankInteriorRoot.add(vault);
  addBankInteriorCollider(291.5,1.3,-163,2.3,2.7,2.9,'bank_vault');
  const vaultDoor = new THREE.Mesh(new THREE.CylinderGeometry(0.82,0.82,0.12, 20),new THREE.MeshStandardMaterial({color:0x94a3b8,metalness:0.9,roughness:0.22}));
  vaultDoor.rotation.z=Math.PI/2; vaultDoor.position.set(290.34,1.48,-163); bankInteriorRoot.add(vaultDoor);
  scene.add(bankInteriorRoot);
  interiorBundles.register({
    id: 'banco_centro',
    name: 'Banco Metropolitano · Centro',
    root: bankInteriorRoot,
    bounds: { minX:274, maxX:294, minZ:-176, maxZ:-150 },
    colliders: bankInteriorColliders,
  });
  // Cajero y señalética exterior no dependen de que el interior esté cargado.
  const atm = new THREE.Mesh(new THREE.BoxGeometry(0.85,1.9,0.58),bankCounterMat);
  atm.position.set(270.9,0.95,-171.5); atm.castShadow=true; scene.add(atm);
  const atmScreen = new THREE.Mesh(new THREE.BoxGeometry(0.48,0.34,0.045),new THREE.MeshStandardMaterial({color:0x67e8f9,emissive:0x155e75,emissiveIntensity:0.38,roughness:0.2}));
  atmScreen.position.set(270.43,1.32,-171.5); scene.add(atmScreen);
  const atmKeypad = new THREE.Mesh(new THREE.BoxGeometry(0.34,0.22,0.05),new THREE.MeshStandardMaterial({color:0x111827,metalness:0.3,roughness:0.45}));
  atmKeypad.position.set(270.42,0.92,-171.5); scene.add(atmKeypad);
  const bankExteriorSign = new THREE.Mesh(new THREE.BoxGeometry(0.2,0.75,5.4),new THREE.MeshStandardMaterial({color:0x15803d,roughness:0.38,metalness:0.25}));
  bankExteriorSign.position.set(273.55,3.48,-163); bankExteriorSign.castShadow=true; scene.add(bankExteriorSign);

  // Tiendas de barrio en Gamarra: escaparates, puertas, marquesinas y rótulos propios.
  const shopFrameMat = new THREE.MeshStandardMaterial({color:0x374151,metalness:0.55,roughness:0.42});
  const shopGlassMat = new THREE.MeshStandardMaterial({color:0x7dd3fc,transparent:true,opacity:0.36,metalness:0.28,roughness:0.16});
  const shopSignMats = [0x0f766e,0x9a3412,0x1d4ed8].map(color=>new THREE.MeshStandardMaterial({color,roughness:0.5,metalness:0.16}));
  // Las fachadas miran hacia el acceso peatonal (−Z); antes estaban desplazadas al interior del local.
  const shopFronts = [{x:325,z:28.62,label:0},{x:325,z:158.62,label:1},{x:195,z:27.62,label:2}];
  for(const shop of shopFronts){
    const sign = new THREE.Mesh(new THREE.BoxGeometry(12.5,0.92,0.24),shopSignMats[shop.label]);
    sign.position.set(shop.x,3.35,shop.z); sign.castShadow=true; scene.add(sign);
    const awning = new THREE.Mesh(new THREE.BoxGeometry(13.2,0.18,1.15),shopFrameMat);
    awning.position.set(shop.x,2.72,shop.z+0.48); awning.castShadow=true; scene.add(awning);
    for(const side of [-1,1]){
      const window = new THREE.Mesh(new THREE.BoxGeometry(4.15,1.8,0.055),shopGlassMat);
      window.position.set(shop.x+side*3.55,1.25,shop.z-0.04); scene.add(window);
      const frameX = shop.x+side*3.55;
      for(const dx of [-2.18,2.18]){
        const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.14,2.15,0.16),shopFrameMat);
        jamb.position.set(frameX+dx,1.25,shop.z-0.12); scene.add(jamb);
      }
      for(const y of [0.2,2.3]){
        const rail = new THREE.Mesh(new THREE.BoxGeometry(4.5,0.14,0.16),shopFrameMat);
        rail.position.set(frameX,y,shop.z-0.12); scene.add(rail);
      }
    }
    for (const dx of [-0.86,0.86]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.16,2.55,0.2),shopFrameMat);
      jamb.position.set(shop.x+dx,1.27,shop.z-0.02); scene.add(jamb);
    }
    const doorHeader = new THREE.Mesh(new THREE.BoxGeometry(1.88,0.16,0.2),shopFrameMat);
    doorHeader.position.set(shop.x,2.53,shop.z-0.02); scene.add(doorHeader);
  }

  // Tres locales de Gamarra con salas reales, puertas abatibles e interacción de vestidor.
  const gamarraInteriorWall = new THREE.MeshStandardMaterial({color:0xd8d0c2,map:textures.concrete,roughness:0.86});
  const gamarraInteriorFloor = new THREE.MeshStandardMaterial({color:0xb9b2a6,map:textures.concrete,roughness:0.84});
  const gamarraShelfMat = new THREE.MeshStandardMaterial({color:0x67442f,roughness:0.78});
  for (const shop of GAMARRA_SHOP_INTERIORS) {
    // Cada tienda conserva su fachada/puerta en escena; el volumen interior y sus
    // colisiones viven en un bundle independiente que se descarga al alejarse.
    const shopRoot = new THREE.Group();
    shopRoot.name = 'interior-bundle:' + shop.id;
    shopRoot.userData.interiorId = shop.id;
    const shopColliders: WorldColliderDef[] = [];
    const addShopCollider = (x:number,y:number,z:number,w:number,h:number,d:number,tag:string) => {
      const collider = { x, y: y - h / 2, z, w, h, d, tag };
      shopColliders.push(collider);
      WORLD_COLLIDERS.push(collider);
    };
    const w=shop.width, d=shop.depth, h=5.8, t=0.34, doorW=2.2;
    const cx=shop.x, cz=shop.frontZ+d/2;
    const frontZ=shop.frontZ+t/2;
    const sideW=(w-doorW)/2;
    const pieces:Array<[number,number,number,number,number,number,string]>=[
      [t,h,d,cx-w/2+t/2,h/2,cz,shop.id+'_west'],
      [t,h,d,cx+w/2-t/2,h/2,cz,shop.id+'_east'],
      [w,h,t,cx,h/2,shop.frontZ+d-t/2,shop.id+'_rear'],
      [sideW,h,t,cx-(doorW+sideW)/2,h/2,frontZ,shop.id+'_front_left'],
      [sideW,h,t,cx+(doorW+sideW)/2,h/2,frontZ,shop.id+'_front_right'],
      [doorW,h-2.55,t,cx,(h+2.55)/2,frontZ,shop.id+'_front_header'],
    ];
    for(const [pw,ph,pd,px,py,pz,tag] of pieces){
      const wall=new THREE.Mesh(new THREE.BoxGeometry(pw,ph,pd),gamarraInteriorWall);
      wall.position.set(px,py,pz); wall.castShadow=true; wall.receiveShadow=true; shopRoot.add(wall);
      addShopCollider(px,py,pz,pw,ph,pd,tag);
    }
    const floor=new THREE.Mesh(new THREE.BoxGeometry(w-0.45,0.16,d-0.3),gamarraInteriorFloor);
    floor.position.set(cx,0.04,cz); floor.receiveShadow=true; shopRoot.add(floor);
    const ceiling=new THREE.Mesh(new THREE.BoxGeometry(w+0.25,0.18,d+0.25),gamarraInteriorWall);
    ceiling.position.set(cx,h-0.09,cz); shopRoot.add(ceiling);
    for(const side of [-1,1]){
      const rack=new THREE.Mesh(new THREE.BoxGeometry(1.05,2.1,3.5),gamarraShelfMat);
      rack.position.set(cx+side*3.65,1.05,cz+0.1); rack.castShadow=true; shopRoot.add(rack);
      addShopCollider(rack.position.x,1.05,rack.position.z,1.1,2.15,3.55,shop.id+'_rack_'+side);
      for(const level of [0.7,1.35,1.95]){
        const shelf=new THREE.Mesh(new THREE.BoxGeometry(1.12,0.08,3.55),gamarraShelfMat);
        shelf.position.set(rack.position.x,level,rack.position.z); shopRoot.add(shelf);
      }
    }
    const counter=new THREE.Mesh(new THREE.BoxGeometry(4.4,1.0,0.9),gamarraShelfMat);
    counter.position.set(cx,0.5,shop.frontZ+d-1.1); counter.castShadow=true; shopRoot.add(counter);
    addShopCollider(counter.position.x,0.5,counter.position.z,4.45,1.05,0.95,shop.id+'_counter');
    const shopDecorationScene = new THREE.Scene();
    decorateGamarraShop({ scene: shopDecorationScene, add: addShopCollider, ox: cx, oy: 0, oz: cz, rot: 2, w, d, h, tag: shop.id, color: shop.color, theme: shop.shop });
    while (shopDecorationScene.children.length) shopRoot.add(shopDecorationScene.children[0]);
    scene.add(shopRoot);
    interiorBundles.register({
      id: shop.id,
      name: shop.name,
      root: shopRoot,
      bounds: { minX: cx - w / 2 - 1, maxX: cx + w / 2 + 1, minZ: shop.frontZ - 1, maxZ: shop.frontZ + d + 1 },
      colliders: shopColliders,
    });
  }
  // Mobiliario y decoración detallada de interiores (props fusionados por material).
  {
    const base = { oy: 0, w: 20, d: 20, h: 3.8 };
    const registerDecorBundle = (
      id: string, name: string,
      bounds: { minX:number; maxX:number; minZ:number; maxZ:number },
      build: (target: THREE.Scene, add: typeof addCollider) => void,
    ) => {
      const root = new THREE.Group();
      root.name = 'interior-bundle:' + id;
      root.userData.interiorId = id;
      const decorationScene = new THREE.Scene();
      const colliders: WorldColliderDef[] = [];
      const addBundleCollider = (x:number,y:number,z:number,w:number,h:number,d:number,tag:string) => {
        const collider = { x, y: y - h / 2, z, w, h, d, tag };
        colliders.push(collider);
        WORLD_COLLIDERS.push(collider);
      };
      build(decorationScene, addBundleCollider);
      while (decorationScene.children.length) root.add(decorationScene.children[0]);
      scene.add(root);
      interiorBundles.register({ id, name, root, bounds, colliders });
    };
    registerDecorBundle('bodega_lucho', 'Bodega Don Lucho', { minX:14, maxX:34, minZ:-106, maxZ:-86 },
      (target, add) => decorateBodega({ ...base, scene:target, add, ox:24, oz:-96, tag:'bodega_lucho' }));
    // El JATO permanece residente: es el refugio y punto de guardado inicial.
    decorateJato({ ...base, scene, add:addCollider, ox:65, oz:-621, tag:'jato' });
    decorateBanco({ ...base, scene, add:addCollider, ox:284, oz:-163, w:20, d:26, h:4.2, tag:'banco' });
    registerDecorBundle('casa_miraflores', 'Casa Familiar · Miraflores', { minX:-115, maxX:-99, minZ:214, maxZ:230 },
      (target, add) => decorateCasa({ ...base, scene:target, add, ox:-107, oz:222, w:16, d:16, tag:'casa_miraflores', variant:'miraflores' }));
    registerDecorBundle('casa_centro', 'Casa Urbana · Lima Centro', { minX:207, maxX:223, minZ:214, maxZ:230 },
      (target, add) => decorateCasa({ ...base, scene:target, add, ox:215, oz:222, w:16, d:16, tag:'casa_centro', variant:'centro' }));
    for (const venue of MISSION_INTERIOR_VENUES) {
      if (venue.id === 'gran_mall' || venue.id === 'taller_lima_interior' || venue.style === 'station') continue;
      decorateVenue({ scene, add: addCollider, ox: venue.x, oy: groundHeightAt(venue.x, venue.z), oz: venue.z, w: venue.w, d: venue.d, h: venue.h, tag: venue.id, color: venue.color, style: venue.style, name: venue.name });
    }
    // Registra la residencia inicial de los bundles añadidos después de initialize().
    interiorBundles.update(65, -621);
  }
  // El JATO conserva su parcela original dentro de la manzana de SMP.
  const jatoYard = new THREE.Mesh(
    new THREE.BoxGeometry(23,0.12,25),
    new THREE.MeshStandardMaterial({color:0x8d927f,roughness:0.95})
  );
  jatoYard.position.set(65,0.04,-619);
  scene.add(jatoYard);
  // Frente del JATO despejado: se quitan las vallas que estrechaban la salida.
  // El letrero queda sobre el paño izquierdo y no tapa la puerta ni el paso inicial.
  const jatoSign = new THREE.Mesh(new THREE.BoxGeometry(4.6,0.8,0.16),new THREE.MeshStandardMaterial({color:0x2563eb,metalness:0.22,roughness:0.5}));
  jatoSign.position.set(59.45,3.35,-610.65);
  scene.add(jatoSign);

  // Parques nuevos: Kennedy y Mayta Cápac con senderos, césped y arbolado.
  const parkGrass = new THREE.MeshStandardMaterial({color:0x477a4c,map:textures.grass,roughness:0.98});
  const pathMat = new THREE.MeshStandardMaterial({color:0xc7bda9,map:textures.concrete,roughness:0.94});
  const addPark = (cx:number,cz:number,w:number,d:number) => {
    // Césped con lomas suaves (mismo relieve que usa groundHeightAt para caminar sobre él).
    const lawnGeo = new THREE.PlaneGeometry(w,d,Math.round(w/2),Math.round(d/2));
    lawnGeo.rotateX(-Math.PI/2);
    const lp = lawnGeo.attributes.position as THREE.BufferAttribute, luv = lawnGeo.attributes.uv as THREE.BufferAttribute;
    for(let i=0;i<lp.count;i++){
      const wx=cx+lp.getX(i), wz=cz+lp.getZ(i);
      lp.setY(i,0.13+parkReliefAt(wx,wz));
      luv.setXY(i,wx/8,wz/8);
    }
    lawnGeo.computeVertexNormals();
    const lawn = new THREE.Mesh(lawnGeo,parkGrass);
    lawn.position.set(cx,0,cz); lawn.receiveShadow=true; lawn.userData.noRelief=true; scene.add(lawn);
    const lawnBase = new THREE.Mesh(new THREE.BoxGeometry(w,0.22,d),parkGrass);
    lawnBase.position.set(cx,0.0,cz); lawnBase.userData.noRelief=true; scene.add(lawnBase);
    const paths = [
      [cx,cz,w,2.8],[cx,cz,w*0.56,2.4],
    ];
    paths.forEach(([x,z,pw,pd],i)=>{
      const path = new THREE.Mesh(new THREE.BoxGeometry(i===0?pw:pd,0.12,i===0?pd:pw),pathMat);
      path.position.set(x,0.2,z); scene.add(path);
    });
    for(let i=0;i<14;i++){
      const x=cx+(random()-0.5)*(w-12), z=cz+(random()-0.5)*(d-12);
      const tr=createTreeMesh({scale:0.95+random()*0.35,palm:i%5===0,tint:i%3===0?0x5aa04a:i%3===1?0x468f42:0x6aa84f});
      const ty=parkReliefAt(x,z);
      tr.position.set(x,ty,z); tr.userData.noRelief=true; scene.add(tr);
      addCollider(x,ty+1.5,z,0.55,3,0.55,'park_tree');
    }
    for(const side of [-1,1]){
      const curb=new THREE.Mesh(new THREE.BoxGeometry(w,0.32,0.55),curbMat);
      curb.position.set(cx,0.18,cz+side*d/2); scene.add(curb);
    }
  };
  addPark(65,0,92,82);
  addPark(65,-530,96,76);

  // Equipamiento público, paraderos, semáforos y farolas de escala urbana.
  const poleMat = new THREE.MeshStandardMaterial({color:0x374151,metalness:0.72,roughness:0.42});
  const lampMat = new THREE.MeshStandardMaterial({color:0xfff0c2,emissive:0xffd98a,emissiveIntensity:0.8});
  for(const x of [-265,-130,0,130,260,390]){
    for(const z of [-725,-595,-465,-325,-195,-65,65,195,325]){
      // Sobre la vereda (borde de la calzada + 2.4 m), no sobre el asfalto: las avenidas anchas (x=0, ±130/260, z=-195/-595/-855) corren el poste.
      const px=x+verticalWidth(x)/2+2.4, pz=z+horizontalWidth(z)/2+2.4;
      const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.12,0.17,7.8, 20),poleMat);
      pole.position.set(px,3.9,pz); scene.add(pole);
      const arm=new THREE.Mesh(new THREE.BoxGeometry(2.8,0.13,0.13),poleMat);
      arm.position.set(px+1.2,7.5,pz); scene.add(arm);
      const lamp=new THREE.Mesh(new THREE.BoxGeometry(0.8,0.22,0.55),lampMat);
      lamp.position.set(px+2.3,7.35,pz); scene.add(lamp);
      addCollider(px,3.9,pz,0.4,7.8,0.4,'farola_poste');
    }
  }

  // Terminal aéreo y zona portuaria reconstruidos en el nuevo trazado.
  const updateAirport = buildAirport(scene, addCollider, { ground: groundMat, road: roadMat, sidewalk: sidewalkMat });
  buildScrapyard(scene, addCollider, groundHeightAt);
  buildMissionLandmarks(scene, addCollider, groundHeightAt);
  buildMall(scene, addCollider);
  // buildMall limpia el catálogo al construirlo; añadimos después los vestidores de Gamarra.
  GAMARRA_SHOP_INTERIORS.forEach((shop) => MALL_SHOP_POINTS.push({ x: shop.x, z: shop.frontZ + shop.depth - 3.8, shop: shop.shop, name: shop.name }));
  // Los puntos se agregan después de buildMall porque el constructor limpia el catálogo.

  // Patio logístico del Callao: contenedores dentro de la manzana portuaria,
  // fuera de las avenidas x=-265/-130 y de la transversal z=-465.
  // Se ordenan en dos filas y no se colocan sobre la calzada ni sobre el almacén.
  for(let i=0;i<8;i++){
    const container=new THREE.Mesh(new THREE.BoxGeometry(18,5.5,7.5),new THREE.MeshStandardMaterial({color:[0x2563eb,0xdc6b35,0x64748b,0x15803d][i%4],roughness:0.82}));
    container.position.set(-235+(i%4)*20,2.75,-490-Math.floor(i/4)*10);
    container.name='contenedor-patio-portuario';
    scene.add(container);
    addCollider(container.position.x,2.75,container.position.z,18,5.5,7.5,'port_container');
  }

  // Bajada Armendáriz: una sola rampa continua, recta y transitable.
  // La superficie sigue exactamente la misma línea que groundHeightAt().
  // Asfalto liso dedicado (sin las marcas viales del mosaico de calles): grano fino y tono parejo.
  const asphaltCanvas = document.createElement('canvas');
  asphaltCanvas.width = 256;
  asphaltCanvas.height = 256;
  {
    const c = asphaltCanvas.getContext('2d')!;
    c.fillStyle = '#383a3e';
    c.fillRect(0, 0, 256, 256);
    let sd = 4242;
    for (let i = 0; i < 9000; i++) {
      sd = (sd * 1664525 + 1013904223) >>> 0; const x = sd % 256;
      sd = (sd * 1664525 + 1013904223) >>> 0; const y = sd % 256;
      c.fillStyle = (sd & 1) ? 'rgba(210,210,215,0.07)' : 'rgba(10,10,14,0.10)';
      c.fillRect(x, y, 1, 1);
    }
  }
  const rampTexture = new THREE.CanvasTexture(asphaltCanvas);
  rampTexture.colorSpace = THREE.SRGBColorSpace;
  rampTexture.wrapS = THREE.RepeatWrapping;
  rampTexture.wrapT = THREE.RepeatWrapping;
  rampTexture.anisotropy = 8;
  const coastRampMat = new THREE.MeshStandardMaterial({
    map: rampTexture,
    roughness: 0.88,
    side: THREE.DoubleSide,
  });
  roadMaterials.push(coastRampMat);

  // Calzada curva de 26 m: cada fila sale de una muestra del eje desplazada ±13 m por la normal.
  const HW = ARM.halfRoad;
  const SM = armendarizSamples;
  const ribbon = (offA: number, offB: number, lift: number, uvScale: number, vRepeat: number) => {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    let run = 0;
    SM.forEach((q, i) => {
      if (i > 0) run += Math.hypot(q.x - SM[i - 1].x, q.z - SM[i - 1].z);
      pos.push(q.x + q.nx * offA, q.y + lift, q.z + q.nz * offA, q.x + q.nx * offB, q.y + lift, q.z + q.nz * offB);
      uv.push(0, (run / vRepeat) * uvScale, (HW * 2 / vRepeat) * uvScale, (run / vRepeat) * uvScale);
      if (i < SM.length - 1) { const a0 = i * 2; idx.push(a0, a0 + 2, a0 + 1, a0 + 1, a0 + 2, a0 + 3); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  const coastRamp = new THREE.Mesh(ribbon(-HW, HW, 0, 1, 6), coastRampMat);
  coastRamp.name = 'bajada-armendariz-curva';
  coastRamp.receiveShadow = true;
  scene.add(coastRamp);
  // separador central amarillo
  scene.add(new THREE.Mesh(ribbon(-0.45, 0.45, 0.04, 1, 9.5), new THREE.MeshStandardMaterial({ color: 0xe6b422, roughness: 0.8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
  // líneas blancas discontinuas entre carriles (textura con alfa, 1 tile = 9 m de recorrido)
  const dashCanvas = document.createElement('canvas');
  dashCanvas.width = 8; dashCanvas.height = 64;
  { const c = dashCanvas.getContext('2d')!; c.fillStyle = '#f2f2ee'; c.fillRect(0, 0, 8, 28); }
  const dashTex = new THREE.CanvasTexture(dashCanvas);
  dashTex.wrapS = dashTex.wrapT = THREE.RepeatWrapping;
  dashTex.colorSpace = THREE.SRGBColorSpace;
  const dashMat = new THREE.MeshStandardMaterial({ map: dashTex, transparent: true, alphaTest: 0.5, roughness: 0.8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  for (const c of [-6.5, 6.5]) scene.add(new THREE.Mesh(ribbon(c - 0.12, c + 0.12, 0.04, 1, 9), dashMat));
  // bordillos blancos laterales
  for (const side of [-1, 1]) {
    const lo = side < 0 ? -HW : HW - 0.7, hi = side < 0 ? -HW + 0.7 : HW;
    scene.add(new THREE.Mesh(ribbon(lo, hi, 0.04, 1, 9.5), new THREE.MeshStandardMaterial({ color: 0xe5e5e0, roughness: 0.85, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
  }

  // Muros de contención de concreto + baranda. Solo donde hay terreno al otro lado (ciudad o acantilado).
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xaaa79f, roughness: 0.92, side: THREE.DoubleSide });
  const railMetal = new THREE.MeshStandardMaterial({ color: 0xc7cbd0, metalness: 0.5, roughness: 0.4, side: THREE.DoubleSide });
  const WALL_TOP = 0.35;
  const postMatrices: THREE.Matrix4[] = [];
  const postDummy = new THREE.Object3D();
  for (const side of [-1, 1] as const) {
    const wp: number[] = [], wi: number[] = [], wu: number[] = [];
    const rp: number[] = [], ri: number[] = [];
    let run = 0, prevVisible = false;
    SM.forEach((q, i) => {
      if (i > 0) run += Math.hypot(q.x - SM[i - 1].x, q.z - SM[i - 1].z);
      const xe = q.x + q.nx * side * (HW + 0.2), ze = q.z + q.nz * side * (HW + 0.2);
      const visible = q.y < -0.4 && xe > -327.5 && (xe > -296 ? true : ze > 70);
      if (!visible) { prevVisible = false; return; }
      const n0 = wp.length / 3;
      wp.push(xe, q.y, ze, xe, WALL_TOP, ze);
      wu.push(run / 8, 0, run / 8, (WALL_TOP - q.y) / 8);
      rp.push(xe, WALL_TOP + 0.95, ze, xe, WALL_TOP + 1.12, ze);
      if (prevVisible) { wi.push(n0 - 2, n0, n0 - 1, n0 - 1, n0, n0 + 1); ri.push(n0 - 2, n0, n0 - 1, n0 - 1, n0, n0 + 1); }
      prevVisible = true;
      if (i % 6 === 0) {
        postDummy.position.set(xe, WALL_TOP + 0.5, ze);
        postDummy.updateMatrix();
        postMatrices.push(postDummy.matrix.clone());
        addCollider(xe + q.nx * side * 0.5, (WALL_TOP - 24) * 0.5, ze + q.nz * side * 0.5, 1.4, WALL_TOP + 24, 3.2, 'armendariz_wall');
      }
    });
    if (wp.length) {
      const wg = new THREE.BufferGeometry();
      wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3));
      wg.setAttribute('uv', new THREE.Float32BufferAttribute(wu, 2));
      wg.setIndex(wi);
      wg.computeVertexNormals();
      const wm = new THREE.Mesh(wg, wallMat);
      wm.name = 'armendariz-muro';
      wm.receiveShadow = true;
      scene.add(wm);
      const rg = new THREE.BufferGeometry();
      rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3));
      rg.setIndex(ri);
      const rm = new THREE.Mesh(rg, railMetal);
      rm.name = 'armendariz-baranda';
      scene.add(rm);
    }
  }
  if (postMatrices.length) {
    const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.07, 1.1, 8), railMetal, postMatrices.length);
    postMatrices.forEach((m, i) => posts.setMatrixAt(i, m));
    posts.name = 'armendariz-postes';
    scene.add(posts);
  }

  // Metro: se reutilizan trenes y sistemas de embarque, con nuevos viaductos y estaciones.
  const metroConcrete = new THREE.MeshStandardMaterial({color:0x8a8d8b,map:textures.concrete,roughness:0.86});
  const railMat = new THREE.MeshStandardMaterial({color:0x9ca3af,metalness:0.82,roughness:0.28});
  const elevated = new THREE.Mesh(new THREE.BoxGeometry(7.8,0.75,760),metroConcrete);
  elevated.position.set(260,15.5,-100); scene.add(elevated);
  // Pilas y cabezales visibles que sostienen el viaducto en todo el recorrido.
  for(let base=-455;base<=255;base+=52){
    const z=trafficZ.some((road)=>Math.abs(base-road)<14) ? base+22 : base;
    if(z>-412&&z<-348) continue;
    for(const side of [-1,1]){
      const pier=new THREE.Mesh(new THREE.BoxGeometry(1.6,14.8,2.2),metroConcrete);
      pier.position.set(260+side*11.2,7.35,z); pier.castShadow=true; pier.receiveShadow=true; scene.add(pier);
      addCollider(260+side*11.2,7.4,z,1.6,14.8,2.2,'metro_l1_support');
    }
    const cap=new THREE.Mesh(new THREE.BoxGeometry(24,0.85,2.4),metroConcrete);
    cap.position.set(260,14.95,z); cap.castShadow=true; scene.add(cap);
  }
  for(const offset of [-1.35,1.35]){
    const rail=new THREE.Mesh(new THREE.BoxGeometry(0.18,0.18,750),railMat);
    rail.position.set(260+offset,16,-100); scene.add(rail);
  }
  const tunnel = new THREE.Mesh(new THREE.CylinderGeometry(5.2,5.2,760,24,1,true),new THREE.MeshStandardMaterial({color:0x17212b,side:THREE.BackSide,roughness:0.98}));
  tunnel.rotation.x=Math.PI/2; tunnel.position.set(130,-7.2,-100); scene.add(tunnel);
  const undergroundBed=new THREE.Mesh(new THREE.BoxGeometry(7.2,0.8,760),metroConcrete);
  undergroundBed.position.set(130,-12.1,-100); scene.add(undergroundBed);
  for(const x of [260,130]){
    for(const z of [-430,-320,230]){
      const isElevated=x===260;
      // Entrada desplazada a la vereda exterior; deja libre el eje de la avenida.
      const sz=z===-320?-337:z;
      const entranceX=x+42;
      const groundEntrance=new THREE.Mesh(new THREE.BoxGeometry(10,0.35,8),metroConcrete);
      groundEntrance.position.set(entranceX,0.18,sz); scene.add(groundEntrance);
      const entranceRoof=new THREE.Mesh(new THREE.BoxGeometry(13,0.45,9),new THREE.MeshStandardMaterial({color:0x0f766e,metalness:0.32,roughness:0.42}));
      entranceRoof.position.set(entranceX,4.2,sz); entranceRoof.castShadow=true; scene.add(entranceRoof);
      // Vestíbulo de acceso: cerramiento acristalado, puerta frontal y control de ingreso.
      // La puerta mira hacia la escalera y queda libre; no se tapa el recorrido peatonal.
      const stationGlass=new THREE.MeshStandardMaterial({color:0x8bcbdc,transparent:true,opacity:0.42,roughness:0.2,metalness:0.18});
      const stationFrame=new THREE.MeshStandardMaterial({color:0x263746,metalness:0.62,roughness:0.38});
      const wallPanel=(w:number,h:number,d:number,px:number,py:number,pz:number,tag:string)=>{
        const panel=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),stationGlass);
        panel.position.set(px,py,pz); panel.castShadow=true; panel.receiveShadow=true; scene.add(panel);
        const frame=new THREE.Mesh(new THREE.BoxGeometry(w+0.12,0.12,d+0.12),stationFrame);
        frame.position.set(px,py+h/2,pz); scene.add(frame);
        addCollider(px,py,pz,w,h,d,tag);
      };
      // Laterales y fondo acristalados; frente occidental dividido para dejar una puerta de 3.4 m.
      wallPanel(0.18,3.25,8.0,entranceX+5.0,1.72,sz,'metro_station_hall_east');
      wallPanel(10.0,3.25,0.18,entranceX,1.72,sz+4.0,'metro_station_hall_north');
      wallPanel(10.0,3.25,0.18,entranceX,1.72,sz-4.0,'metro_station_hall_south');
      for(const side of [-1,1]){
        const segment=new THREE.Mesh(new THREE.BoxGeometry(0.18,3.25,2.3),stationGlass);
        segment.position.set(entranceX-5.0,1.72,sz+side*2.85); scene.add(segment);
        addCollider(entranceX-5.0,1.72,sz+side*2.85,0.18,3.25,2.3,'metro_station_hall_door_side');
      }
      for(const dx of [-5.6,5.6]) for(const dz of [-3.7,3.7]){
        const support=new THREE.Mesh(new THREE.BoxGeometry(0.32,4.0,0.32),metroConcrete);
        support.position.set(entranceX+dx,2.0,sz+dz);
        support.castShadow=true; support.receiveShadow=true; scene.add(support);
      }
      // Dos pasos de control separados: dejan un corredor central ancho hacia la escalera.
      for(const side of [-1,1]){
        const gate=new THREE.Mesh(new THREE.BoxGeometry(0.65,1.05,0.28),stationFrame);
        gate.position.set(entranceX+1.5,0.55,sz+side*1.75); scene.add(gate);
        addCollider(gate.position.x,0.55,gate.position.z,0.68,1.1,0.3,'metro_station_ticket_gate');
        const arm=new THREE.Mesh(new THREE.BoxGeometry(1.0,0.08,0.08),new THREE.MeshStandardMaterial({color:0xfacc15,metalness:0.72,roughness:0.34}));
        arm.position.set(entranceX+1.5,1.08,sz+side*1.75); scene.add(arm);
      }
      const stationSign=new THREE.Mesh(new THREE.BoxGeometry(8.8,0.9,0.22),new THREE.MeshStandardMaterial({color:0x0f766e,emissive:0x064e3b,emissiveIntensity:0.18,roughness:0.42}));
      stationSign.position.set(entranceX,4.55,sz-4.35); scene.add(stationSign);
      const routeBoard=new THREE.Mesh(new THREE.BoxGeometry(3.8,1.35,0.12),stationFrame);
      routeBoard.position.set(entranceX+3.1,2.65,sz+1.5); scene.add(routeBoard);
      const routeGlass=new THREE.Mesh(new THREE.BoxGeometry(3.55,1.12,0.08),stationGlass);
      routeGlass.position.set(routeBoard.position.x,routeBoard.position.y,routeBoard.position.z+0.08); scene.add(routeGlass);
      // Andén alineado con el tren y con ancho suficiente para recibir la escalera.
      const platform=new THREE.Mesh(new THREE.BoxGeometry(34,0.5,34),metroConcrete);
      platform.position.set(x,isElevated?15.55:-12.45,z); platform.receiveShadow=true; scene.add(platform);
      if(!isElevated&&z===-320){const ext=new THREE.Mesh(new THREE.BoxGeometry(34,0.5,6),metroConcrete);ext.position.set(x,-12.45,-340);scene.add(ext);}
      if(isElevated&&z===-320){const ext=new THREE.Mesh(new THREE.BoxGeometry(34,0.5,6),metroConcrete);ext.position.set(x,15.55,-340);scene.add(ext);}
      if(isElevated){
        // Andén elevado legible: marquesina, pilares fuera del gálibo y mobiliario lateral.
        const canopy=new THREE.Mesh(new THREE.BoxGeometry(27,0.42,12),new THREE.MeshStandardMaterial({color:0x0f766e,metalness:0.22,roughness:0.5}));
        canopy.position.set(x,20.35,z); canopy.castShadow=true; scene.add(canopy);
        for(const sx of [-12.2,12.2]) for(const sz of [-5.0,5.0]){
          const column=new THREE.Mesh(new THREE.BoxGeometry(0.48,4.55,0.48),metroConcrete);
          column.position.set(x+sx,17.8,z+sz); column.castShadow=true; scene.add(column);
          addCollider(x+sx,17.8,z+sz,0.5,4.6,0.5,'metro_l1_station_column');
        }
        for(const side of [-1,1]){
          const bench=new THREE.Mesh(new THREE.BoxGeometry(5.2,0.52,0.9),new THREE.MeshStandardMaterial({color:0x334155,metalness:0.45,roughness:0.5}));
          bench.position.set(x+side*9.1,15.98,z); scene.add(bench);
          addCollider(bench.position.x,15.98,bench.position.z,5.2,0.55,0.9,'metro_l1_station_bench');
          for(const o of [-1.4,1.4]) addSeat(scene,bench.position.x,15.72,bench.position.z+o,side>0?-Math.PI/2:Math.PI/2,'Banca · Metro elevado');
          const edge=new THREE.Mesh(new THREE.BoxGeometry(0.7,0.035,29),new THREE.MeshBasicMaterial({color:0xfacc15}));
          edge.position.set(x+side*4.5,15.82,z); scene.add(edge);
        }
        const routeSign=new THREE.Mesh(new THREE.BoxGeometry(8,1.1,0.18),new THREE.MeshStandardMaterial({color:0x1d4ed8,emissive:0x0c2d69,emissiveIntensity:0.18,roughness:0.48}));
        routeSign.position.set(x,18.5,z-5.9); scene.add(routeSign);
      } else {
        // En L2, franjas de seguridad y señalética iluminada sobre el andén subterráneo.
        for(const side of [-1,1]){
          const edge=new THREE.Mesh(new THREE.BoxGeometry(0.72,0.035,29),new THREE.MeshBasicMaterial({color:0xfacc15}));
          edge.position.set(x+side*7.0,-12.17,z); scene.add(edge);
          const light=new THREE.Mesh(new THREE.BoxGeometry(0.16,0.16,26),new THREE.MeshBasicMaterial({color:0xffedbd}));
          light.position.set(x+side*15.8,-8.2,z); scene.add(light);
        }
        const routeSign=new THREE.Mesh(new THREE.BoxGeometry(7.5,1.0,0.16),new THREE.MeshStandardMaterial({color:0x0f766e,emissive:0x064e3b,emissiveIntensity:0.2}));
        routeSign.position.set(x+12.2,-8.2,z-12.8); scene.add(routeSign);
      }
      decorateMetroStation(scene,addCollider,{x,z,sz,entranceX,elevated:isElevated,line:isElevated?1:2,name:(isElevated?{'-430':'Cercado Central','-320':'Plaza Mayor','230':'Miraflores Sur'}:{'-430':'Puerto Callao','-320':'Plaza Mayor','230':'Barranco Sur'})[String(z) as '-430']});
      // Escalera modelada con peldaños individuales; no más bloque macizo que
      // atraviese la avenida. La rampa de peldaños conecta el borde del andén
      // con la entrada de superficie a lo largo de 19 m.
      const stairRun=19;
      const stairSteps=isElevated?14:70;
      const stairWidth=4.8;
      const stairStartX=x+17;
      const stairBaseY=isElevated?0:-12.15;
      const stairRise=isElevated?15.4:12.15;
      for(let step=0;step<stairSteps;step++){
        const progress=isElevated?step/(stairSteps-1):(step+1)/stairSteps;
        const topY=isElevated?stairRise*(1-progress):stairBaseY+stairRise*progress;
        const height=isElevated?topY:topY-stairBaseY;
        if(height<0.05) continue;
        const tread=new THREE.Mesh(
          new THREE.BoxGeometry(stairRun/stairSteps+0.06,height,stairWidth),
          metroConcrete
        );
        tread.position.set(
          stairStartX+(step+0.5)*(stairRun/stairSteps),
          stairBaseY+height*0.5,
          sz
        );
        tread.receiveShadow=true; tread.castShadow=true; scene.add(tread);
      }
      // Pasamanos laterales siguiendo la pendiente.
      const railLength=Math.hypot(stairRun,stairRise);
      const railAngle=Math.atan2(isElevated?-stairRise:stairRise,stairRun);
      for(const side of [-1,1]){
        const handrail=new THREE.Mesh(new THREE.BoxGeometry(railLength,0.16,0.16),railMat);
        handrail.position.set(x+26.5,isElevated?7.9:-5.2,sz+side*2.7);
        handrail.rotation.z=railAngle;
        scene.add(handrail);
      }
    }
  }
  const sierraMetroTrain = buildSierraMetro(scene, addCollider, legacy.metroUndergroundTrain, groundHeightAt);
  sealUndergroundEdges(
    (x, z, y) => metroFloorAt(x, z, y) ?? sierraMetroFloorAt(x, z, y, groundHeightAt),
    WORLD_COLLIDERS, addCollider,
    [[100, 215, -470, 270], [380, 430, -270, -200], [740, 935, -630, -440], [1490, 1560, -300, -150], [1120, 1260, 0, 150]]
  );
  legacy.metroTrain.name='metro-l1-tren-nuevo';
  legacy.metroUndergroundTrain.name='metro-l2-tren-nuevo';

  // Empalmes urbanos que enlazan la última avenida de Lima con las dos subidas serranas.
  HILL_LINKS.forEach((link) => {
    addRoadSegment(
      new THREE.Vector3(390,0,link.cityZ),
      new THREE.Vector3(414,0,link.cityZ),
      16, 0.14, true
    );
  });

  // Las carreteras de los pueblos se dibujan como cintas continuas ajustadas a la topografía y terminan en sus pórticos.

  // Taller Lima: bahía de servicio visible dentro del nuevo mundo.
  const workshopX = 130;
  const workshopZ = -300;
  const workshopY = groundHeightAt(workshopX, workshopZ);
  const workshopConcrete = new THREE.MeshStandardMaterial({ color: 0x475569, map: textures.concrete, normalMap: textures.concreteNormal, roughness: 0.82 });
  const workshopFloor = new THREE.Mesh(new THREE.BoxGeometry(25, 0.22, 21), workshopConcrete);
  workshopFloor.position.set(workshopX, workshopY + 0.11, workshopZ);
  workshopFloor.receiveShadow = true;
  scene.add(workshopFloor);
  const workshopDark = new THREE.MeshStandardMaterial({ color: 0x172033, metalness: 0.58, roughness: 0.42 });
  const workshopRoof = new THREE.Mesh(new THREE.BoxGeometry(23, 0.7, 18), workshopDark);
  workshopRoof.position.set(workshopX, workshopY + 6.1, workshopZ);
  workshopRoof.castShadow = true;
  scene.add(workshopRoof);
  const workshopPillarMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.32, roughness: 0.62 });
  for (const dx of [-10.2, 10.2]) {
    for (const dz of [-7.8, 7.8]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.65, 5.8, 0.65), workshopPillarMat);
      pillar.position.set(workshopX + dx, workshopY + 2.9, workshopZ + dz);
      pillar.castShadow = true;
      scene.add(pillar);
    }
  }
  const liftMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, metalness: 0.52, roughness: 0.38, emissive: 0x075985, emissiveIntensity: 0.18 });
  for (const dx of [-4.2, 4.2]) {
    const lift = new THREE.Mesh(new THREE.BoxGeometry(0.55, 3.6, 0.55), liftMat);
    lift.position.set(workshopX + dx, workshopY + 1.8, workshopZ);
    lift.castShadow = true;
    scene.add(lift);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.18, 0.42), workshopPillarMat);
    arm.position.set(workshopX + dx * 0.55, workshopY + 0.65, workshopZ);
    scene.add(arm);
  }
  const workshopSign = new THREE.Mesh(new THREE.BoxGeometry(13, 1.7, 0.32), new THREE.MeshStandardMaterial({ color: 0x075985, emissive: 0x0284c7, emissiveIntensity: 0.75, metalness: 0.25, roughness: 0.42 }));
  workshopSign.position.set(workshopX, workshopY + 6.2, workshopZ + 9.25);
  scene.add(workshopSign);
  const workshopPad = new THREE.Mesh(new THREE.RingGeometry(7.5, 8.3, 48), new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.92 }));
  workshopPad.rotation.x = -Math.PI / 2;
  workshopPad.position.set(workshopX, workshopY + 0.24, workshopZ);
  scene.add(workshopPad);
  const workshopDrive = new THREE.Mesh(new THREE.BoxGeometry(18, 0.12, 13), workshopConcrete);
  workshopDrive.position.set(workshopX, workshopY + 0.04, workshopZ + 16);
  workshopDrive.receiveShadow = true;
  scene.add(workshopDrive);

  // Faro del Malecón de Miraflores, conservando la baliza animada del juego.
  const lighthouseBaseMat = new THREE.MeshStandardMaterial({color:0x1e3a8a,map:textures.concrete,roughness:0.55});
  const lighthouseBody = new THREE.Mesh(new THREE.CylinderGeometry(3.5,4.4,24, 20),lighthouseBaseMat);
  lighthouseBody.position.set(-285,12,-25);
  lighthouseBody.castShadow=true;
  scene.add(lighthouseBody);
  const lighthouseStripe = new THREE.Mesh(new THREE.CylinderGeometry(3.7,3.9,6.5, 20),new THREE.MeshStandardMaterial({color:0xf8fafc,roughness:0.48}));
  lighthouseStripe.position.set(-285,12,-25);
  scene.add(lighthouseStripe);
  addCollider(-285,12,-25,8.8,24,8.8,'new_lighthouse');

  // Transferidos y funcionales: props rompibles, pickups, puertas, botín, gatos y trenes.
  const lighthouseTop = legacy.lighthouseTop;
  const cats = legacy.cats;
  settleOnParkRelief(scene);

  return {
    oceanMesh,
    cityLodObjects,
    oceanMat: legacy.oceanMat,
    oceanUniforms: legacy.oceanUniforms,
    skyMat,
    sunMesh: legacy.sunMesh,
    roadMaterials,
    lighthouseTop,
    cats,
    props: legacy.props,
    pickups: legacy.pickups,
    interiorZones: legacy.interiorZones,
    interiorDoors: legacy.interiorDoors,
    interiorLootSpots: legacy.interiorLootSpots,
    metroTrain: legacy.metroTrain,
    metroUndergroundTrain: legacy.metroUndergroundTrain,
    ferryBoat,
    updateAirport,
    sierraMetroTrain,
  };
}
