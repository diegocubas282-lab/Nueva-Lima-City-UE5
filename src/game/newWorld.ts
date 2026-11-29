import * as THREE from 'three';
import { buildLimaWorld, LIMA_BUILDINGS, INTERIOR_WALLS, WORLD_COLLIDERS, groundHeightAt, type WorldHandles } from './world';
import { buildHills, HILL_LINKS, HILL_VILLAGE_LINKS, hillHeightAt } from './terrain';
import { buildSierra } from './sierra';
import { buildRiverSource } from './river';
import type { ProceduralTextures } from './textures';

/**
 * NUEVO MAPA: Lima metropolitana reconstruida.
 *
 * El constructor antiguo se usa únicamente como fuente temporal de objetos
 * interactivos ya conectados al motor (puertas, botín, pickups, trenes y props).
 * Su geometría de ciudad se descarta; la escena visible se construye aquí.
 */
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
    ...legacy.interiorDoors.map((door) => door.pivot),
    ...legacy.interiorLootSpots.map((spot) => spot.markerMesh),
    ...legacy.interiorZones.map((zone) => zone.light),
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

  const addCollider = (x: number, y: number, z: number, w: number, h: number, d: number, tag: string) => {
    WORLD_COLLIDERS.push({ x, y, z, w, h, d, tag });
  };

  // Lima Norte y la sierra conservan su continuidad topográfica y los accesos exteriores.
  buildHills(scene, textures.grass, groundHeightAt);
  buildSierra(scene, addCollider);
  buildRiverSource(scene, textures.ocean, groundHeightAt);

  const skyMat = legacy.skyMat;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1800, 40, 24), skyMat);
  sky.name = 'nuevo-cielo-lima';
  scene.add(sky);

  const groundMat = new THREE.MeshStandardMaterial({
    color: 0x77786f,
    map: textures.grass,
    normalMap: textures.cerroSoilNormal,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughness: 0.98,
  });
  const urbanGround = new THREE.Mesh(new THREE.PlaneGeometry(760, 1260, 64, 96), groundMat);
  urbanGround.rotation.x = -Math.PI / 2;
  urbanGround.position.set(90, -0.34, -245);
  const groundVertices = urbanGround.geometry.attributes.position;
  for (let i = 0; i < groundVertices.count; i++) {
    const worldZ = groundVertices.getZ(i) - 245;
    const bank = THREE.MathUtils.smoothstep(Math.abs(worldZ + 380), 25, 42);
    groundVertices.setY(i, -5.2 * (1 - bank));
  }
  groundVertices.needsUpdate = true;
  urbanGround.geometry.computeVertexNormals();
  urbanGround.receiveShadow = true;
  urbanGround.name = 'nuevo-suelo-metropolitano';
  scene.add(urbanGround);

  // Malecón y océano Pacífico: nueva plataforma costera, paseo y bajada a playas.
  const coastRock = new THREE.MeshStandardMaterial({
    color: 0x9d8b78, map: textures.cerroSoil, normalMap: textures.cerroSoilNormal,
    normalScale: new THREE.Vector2(1.15, 1.15), roughness: 0.96,
  });
  const cliff = new THREE.Mesh(new THREE.BoxGeometry(34, 24, 1320), coastRock);
  cliff.position.set(-310, -11.8, -220);
  cliff.receiveShadow = true;
  scene.add(cliff);
  const beach = new THREE.Mesh(
    new THREE.PlaneGeometry(88, 1320),
    new THREE.MeshStandardMaterial({ color: 0xc4ad83, map: textures.cerroSoil, roughness: 0.94 })
  );
  beach.rotation.x = -Math.PI / 2;
  beach.position.set(-354, -23.8, -220);
  beach.receiveShadow = true;
  scene.add(beach);
  const oceanMesh = new THREE.Mesh(new THREE.PlaneGeometry(1000, 1600, 48, 64), legacy.oceanMat);
  oceanMesh.rotation.x = -Math.PI / 2;
  oceanMesh.position.set(-860, -24.2, -220);
  oceanMesh.name = 'nuevo-oceano-pacifico';
  scene.add(oceanMesh);

  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.road, normalMap: textures.roadNormal, normalScale: new THREE.Vector2(0.52, 0.52),
    roughnessMap: textures.roadRoughness, roughness: 0.74, metalness: 0.06,
  });
  const sidewalkMat = new THREE.MeshStandardMaterial({
    color: 0x9a9a91, map: textures.concrete, normalMap: textures.concreteNormal,
    roughness: 0.91,
  });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0xb8b7ad, roughness: 0.9 });
  const laneWhite = new THREE.MeshBasicMaterial({ color: 0xe9e6d8 });
  const roadMaterials = [roadMat, sidewalkMat];

  const addRoadSegment = (
    a: THREE.Vector3, b: THREE.Vector3, width = 18, elevated = 0.12,
    shoulder = true
  ) => {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const length = Math.hypot(dx, dz);
    if (length < 1) return;
    const mx = (a.x + b.x) * 0.5;
    const mz = (a.z + b.z) * 0.5;
    const angle = Math.atan2(dx, dz);
    const baseHeight = mx >= 490 ? hillHeightAt(mx, mz) : groundHeightAt(mx, mz);
    const y = baseHeight + elevated;
    if (shoulder) {
      const pavement = new THREE.Mesh(new THREE.BoxGeometry(width + 7, 0.2, length + 1.5), sidewalkMat);
      pavement.position.set(mx, y - 0.035, mz);
      pavement.rotation.y = angle;
      pavement.receiveShadow = true;
      scene.add(pavement);
    }
    const asphalt = new THREE.Mesh(new THREE.BoxGeometry(width, 0.16, length), roadMat);
    asphalt.position.set(mx, y + 0.06, mz);
    asphalt.rotation.y = angle;
    asphalt.receiveShadow = true;
    asphalt.name = 'nuevo-trazado-vial';
    scene.add(asphalt);

    // Marcas discontinuas centradas, con escala realista y orientación de tramo.
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.035, Math.min(8, length * 0.42)), laneWhite);
    dash.position.set(mx, y + 0.16, mz);
    dash.rotation.y = angle;
    scene.add(dash);
  };

  // Nueva jerarquía vial: arterias diagonales, avenidas de borde y conexiones radiales.
  const avenues: Array<{ name: string; points: Array<[number, number]>; width: number }> = [
    { name: 'Panamericana Norte', width: 25, points: [[-280,-875],[-160,-835],[-30,-795],[110,-755],[250,-715],[410,-665]] },
    { name: 'Av. Universitaria', width: 21, points: [[-250,-875],[-205,-690],[-155,-500],[-105,-300],[-55,-100],[-5,105],[35,340]] },
    { name: 'Av. Túpac Amaru', width: 22, points: [[360,-880],[330,-700],[300,-510],[270,-320],[240,-130],[210,70],[180,350]] },
    { name: 'Av. Habich / José Granda', width: 20, points: [[-180,-625],[-60,-610],[65,-595],[190,-580],[320,-560],[430,-535]] },
    { name: 'Vía Expresa', width: 24, points: [[-230,320],[-170,225],[-95,125],[-15,20],[70,-85],[155,-190],[245,-300],[360,-405]] },
    { name: 'Circuito de Playas', width: 22, points: [[-335,-890],[-335,-600],[-335,-300],[-335,0],[-335,430]] },
    { name: 'Eje Centro - Gamarra', width: 18, points: [[-120,-350],[0,-300],[125,-250],[250,-195],[390,-135]] },
    { name: 'Corredor Callao - Centro', width: 18, points: [[-280,-780],[-170,-620],[-65,-465],[55,-305],[175,-145],[300,20]] },
    { name: 'Bypass Lima Norte', width: 19, points: [[-285,-480],[-180,-390],[-65,-315],[70,-245],[210,-175],[380,-105]] },
    { name: 'Anillo Metropolitano', width: 16, points: [[-265,300],[-5,350],[255,300],[405,120],[420,-180],[360,-490],[160,-850],[-100,-875],[-265,-700],[-265,300]] },
  ];

  avenues.forEach((avenue) => {
    const points = avenue.points.map(([x,z]) => new THREE.Vector3(x, 0, z));
    const curve = new THREE.CatmullRomCurve3(points);
    const divisions = Math.max(10, Math.ceil(curve.getLength() / 28));
    let previous = curve.getPointAt(0);
    for (let i = 1; i <= divisions; i++) {
      const current = curve.getPointAt(i / divisions);
      addRoadSegment(previous, current, avenue.width, 0.16, true);
      previous = current;
    }
  });

  // Calles locales curvadas que forman manzanas irregulares en vez de una cuadrícula rígida.
  const localStreets: Array<[number, number, number, number]> = [
    [-265,-735,390,-690],[-260,-520,390,-470],[-260,-360,390,-315],
    [-250,-205,390,-160],[-250,-35,390,5],[-250,145,390,190],
    [-220,-855,-180,320],[-90,-850,-45,320],[45,-850,85,320],
    [175,-850,210,320],[300,-850,325,320],
  ];
  localStreets.forEach(([ax,az,bx,bz], index) => {
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(ax, 0, az),
      new THREE.Vector3((ax+bx)*0.5 + (index%2 ? 18 : -18), 0, (az+bz)*0.5),
      new THREE.Vector3(bx, 0, bz)
    );
    const steps = Math.ceil(curve.getLength() / 32);
    let last = curve.getPointAt(0);
    for (let i = 1; i <= steps; i++) {
      const next = curve.getPointAt(i / steps);
      addRoadSegment(last, next, 13, 0.12, true);
      last = next;
    }
  });

  // Red local compatible con el tráfico y el GPS: calles secundarias entre arterias.
  const trafficX = [-265, -130, 0, 130, 260, 390];
  const trafficZ = [-855, -725, -595, -465, -325, -195, -65, 65, 195, 325];
  trafficX.forEach((x) => {
    for (let i = 0; i < trafficZ.length - 1; i++) {
      const aZ = trafficZ[i], bZ = trafficZ[i + 1];
      if (aZ === -465 && ![-130, 0, 130, 260].includes(x)) continue;
      addRoadSegment(new THREE.Vector3(x,0,aZ), new THREE.Vector3(x,0,bZ), x === 0 ? 26 : 13, 0.12, true);
    }
  });
  trafficZ.forEach((z) => {
    for (let i = 0; i < trafficX.length - 1; i++) {
      addRoadSegment(
        new THREE.Vector3(trafficX[i],0,z),
        new THREE.Vector3(trafficX[i+1],0,z),
        13, 0.12, true
      );
    }
  });

  // Corredor exclusivo del Metropolitano: carril central protegido y estaciones laterales.
  const brtBarrierMat = new THREE.MeshStandardMaterial({color:0x64748b,metalness:0.42,roughness:0.62});
  const brtAccentMat = new THREE.MeshStandardMaterial({color:0x0f766e,metalness:0.32,roughness:0.44});
  const brtPlatformMat = new THREE.MeshStandardMaterial({color:0x9ca3af,map:textures.concrete,roughness:0.84});
  const brtPostMat = new THREE.MeshStandardMaterial({color:0x475569,metalness:0.7,roughness:0.45});
  for(const side of [-1,1]){
    for(let z=-455;z<=255;z+=42){
      if([-250,-65,65,255].some(stop=>Math.abs(stop-z)<20)) continue;
      const barrier=new THREE.Mesh(new THREE.BoxGeometry(0.42,0.8,34),brtBarrierMat);
      barrier.position.set(side*5.6,0.48,z);
      scene.add(barrier);
      addCollider(side*5.6,0.45,z,0.5,0.9,34,'brt_barrier');
    }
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
    const deck = new THREE.Mesh(new THREE.BoxGeometry(25, 1.25, 82), bridgeMat);
    deck.position.set(x, -0.15, -380);
    deck.receiveShadow = true;
    deck.castShadow = true;
    scene.add(deck);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.15, 78), curbMat);
      rail.position.set(x + side * 12.3, 0.78, -380);
      scene.add(rail);
      addCollider(x + side * 12.3, 0.6, -380, 0.7, 1.2, 78, 'new_bridge_rail');
    }
  }

  // Río Rímac con ribera peatonal y muros de contención rediseñados.
  const riverBed = new THREE.Mesh(new THREE.BoxGeometry(790, 5.5, 66), sidewalkMat);
  riverBed.position.set(58, -5.2, -380);
  scene.add(riverBed);
  const riverWater = new THREE.Mesh(new THREE.PlaneGeometry(790, 58, 48, 8), legacy.oceanMat);
  riverWater.rotation.x = -Math.PI / 2;
  riverWater.position.set(58, -2.35, -380);
  scene.add(riverWater);
  const riverWallMat = new THREE.MeshStandardMaterial({ color: 0x747b80, map: textures.concrete, roughness: 0.88 });
  const riverBankRanges: Array<[number,number]> = [
    [-337,-145],[-115,-15],[15,115],[145,245],[275,453],
  ];
  for (const z of [-419, -341]) {
    riverBankRanges.forEach(([from,to]) => {
      const width = to - from;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(width, 5.2, 2.4), riverWallMat);
      wall.position.set((from+to)/2, -2.94, z);
      wall.receiveShadow = true;
      scene.add(wall);
    });
  }

  // Urbanizaciones y distritos: arquitectura nueva usando las huellas funcionales conocidas.
  const facadeMaterials = new Map<number, THREE.MeshStandardMaterial>();
  const windowMat = new THREE.MeshStandardMaterial({
    color: 0x8bb7c8, emissive: 0x243d4a, emissiveIntensity: 0.16,
    metalness: 0.38, roughness: 0.3,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xd5d0c5, roughness: 0.82 });
  const windowMatrices: THREE.Matrix4[] = [];
  const balconySlabMatrices: THREE.Matrix4[] = [];
  const balconyRailMatrices: THREE.Matrix4[] = [];
  const balconyMat = new THREE.MeshStandardMaterial({ color: 0xb8b4aa, map: textures.concrete, roughness: 0.88 });
  const balconyRailMat = new THREE.MeshStandardMaterial({ color: 0x565d60, metalness: 0.62, roughness: 0.48 });
  const windowGeo = new THREE.BoxGeometry(2.8, 2.1, 0.16);
  const balconySlabGeo = new THREE.BoxGeometry(4.8, 0.18, 1.15);
  const balconyRailGeo = new THREE.BoxGeometry(4.8, 0.82, 0.09);
  const dummy = new THREE.Object3D();

  for (const b of LIMA_BUILDINGS) {
    const baseY = b.baseY ?? 0;
    let material = facadeMaterials.get(b.color);
    if (!material) {
      material = new THREE.MeshStandardMaterial({
        color: b.color, map: textures.concrete, normalMap: textures.concreteNormal,
        roughness: b.style === 'modern' ? 0.62 : 0.88,
        metalness: b.style === 'modern' ? 0.18 : 0.035,
      });
      facadeMaterials.set(b.color, material);
    }
    const body = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), material);
    body.position.set(b.x, baseY + b.h / 2, b.z);
    body.castShadow = true;
    body.receiveShadow = true;
    body.name = 'nuevo-edificio-' + b.style;
    scene.add(body);
    addCollider(b.x, baseY + b.h / 2, b.z, b.w, b.h, b.d, 'new_building');
    const roof = new THREE.Mesh(new THREE.BoxGeometry(b.w + 1.2, 0.6, b.d + 1.2), trimMat);
    roof.position.set(b.x, baseY + b.h + 0.2, b.z);
    roof.castShadow = true;
    scene.add(roof);

    if (b.style !== 'cerro' && b.style !== 'port' && b.style !== 'airport') {
      const floors = Math.max(1, Math.floor(b.h / 3.1));
      const columns = Math.max(2, Math.floor(b.w / 7));
      for (let floor = 0; floor < floors; floor++) {
        for (let col = 0; col < columns; col++) {
          for (const side of [-1, 1]) {
            dummy.position.set(
              b.x - b.w/2 + 4 + col * ((b.w-8)/Math.max(1,columns-1)),
              baseY + 1.8 + floor * 3.1,
              b.z + side * (b.d/2 + 0.09)
            );
            dummy.rotation.set(0, 0, 0);
            dummy.updateMatrix();
            windowMatrices.push(dummy.matrix.clone());
          }
        }
      }
      // Balcones de concreto y barandas metálicas: detalle común en edificios residenciales limeños.
      if (b.h >= 12 && b.style !== 'gamarra') {
        const balconyFloors = Math.min(5, Math.floor(b.h / 6.2));
        for (let floor = 1; floor <= balconyFloors; floor += 2) {
          const y = baseY + floor * 3.1 + 0.25;
          dummy.position.set(b.x, y, b.z + b.d/2 + 0.68);
          dummy.rotation.set(0, 0, 0);
          dummy.updateMatrix();
          balconySlabMatrices.push(dummy.matrix.clone());
          dummy.position.set(b.x, y + 0.48, b.z + b.d/2 + 1.22);
          dummy.updateMatrix();
          balconyRailMatrices.push(dummy.matrix.clone());
        }
      }
    } else {
      const shutter = new THREE.Mesh(new THREE.BoxGeometry(Math.min(12,b.w*0.55), 3.2, 0.18), trimMat);
      shutter.position.set(b.x, baseY + 2.1, b.z + b.d/2 + 0.12);
      scene.add(shutter);
    }

    // Tanques, cuartos técnicos y paneles solares en azoteas.
    if (b.h > 24) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.6,1.6,2.8,10), trimMat);
      tank.position.set(b.x + b.w*0.23, baseY + b.h + 1.7, b.z - b.d*0.18);
      tank.castShadow = true;
      scene.add(tank);
    }
  }

  const windowInstances = new THREE.InstancedMesh(windowGeo, windowMat, windowMatrices.length);
  windowMatrices.forEach((matrix, index) => windowInstances.setMatrixAt(index, matrix));
  windowInstances.instanceMatrix.needsUpdate = true;
  windowInstances.name = 'ventanas-fachadas-instanciadas';
  scene.add(windowInstances);
  const balconySlabs = new THREE.InstancedMesh(balconySlabGeo, balconyMat, balconySlabMatrices.length);
  balconySlabMatrices.forEach((matrix, index) => balconySlabs.setMatrixAt(index, matrix));
  balconySlabs.instanceMatrix.needsUpdate = true;
  balconySlabs.name = 'balcones-concreto-lima';
  balconySlabs.castShadow = true;
  balconySlabs.receiveShadow = true;
  scene.add(balconySlabs);
  const balconyRails = new THREE.InstancedMesh(balconyRailGeo, balconyRailMat, balconyRailMatrices.length);
  balconyRailMatrices.forEach((matrix, index) => balconyRails.setMatrixAt(index, matrix));
  balconyRails.instanceMatrix.needsUpdate = true;
  balconyRails.name = 'barandas-balcones-lima';
  balconyRails.castShadow = true;
  scene.add(balconyRails);

  // Relleno de manzanas: casas de dos a cuatro pisos, con variación determinista.
  let seed = 20261129;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const occupied = LIMA_BUILDINGS.map((b) => ({ x:b.x, z:b.z, w:b.w+18, d:b.d+18 }));
  const fillerZones = [
    { minX:-245, maxX:-120, minZ:-250, maxZ:300, count:22, style:'miraflores' },
    { minX:-45, maxX:165, minZ:-330, maxZ:300, count:28, style:'centro' },
    { minX:-245, maxX:-110, minZ:-850, maxZ:-490, count:16, style:'callao' },
    { minX:-45, maxX:390, minZ:-850, maxZ:-480, count:38, style:'smp' },
  ];
  for (const zone of fillerZones) {
    let placed = 0;
    for (let attempt = 0; attempt < zone.count * 8 && placed < zone.count; attempt++) {
      const x = zone.minX + random() * (zone.maxX-zone.minX);
      const z = zone.minZ + random() * (zone.maxZ-zone.minZ);
      const w = 18 + random() * 16;
      const d = 18 + random() * 18;
      if (occupied.some((p) => Math.abs(p.x-x) < (p.w+w)/2 && Math.abs(p.z-z) < (p.d+d)/2)) continue;
      if (Math.abs(z + 380) < 50) continue;
      occupied.push({x,z,w:w+8,d:d+8});
      const floors = zone.style === 'miraflores' ? 4 + Math.floor(random()*4) : 2 + Math.floor(random()*3);
      const h = floors * 3.1;
      const color = zone.style === 'smp' ? 0xc7b79b : zone.style === 'callao' ? 0x9ca7ad : 0xc5c0b5;
      const mat = new THREE.MeshStandardMaterial({ color, map:textures.concrete, roughness:0.86 });
      const block = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
      block.position.set(x,h/2,z);
      block.castShadow = true;
      block.receiveShadow = true;
      scene.add(block);
      addCollider(x,h/2,z,w,h,d,'new_residential_building');
      const roofTank = new THREE.Mesh(new THREE.CylinderGeometry(0.9,1.1,1.8,8),trimMat);
      roofTank.position.set(x+w*0.22,h+0.9,z-d*0.18);
      scene.add(roofTank);
      placed++;
    }
  }

  // Interiores reconstruidos con los mismos vanos y puertas interactivas del juego.
  const interiorWallMat = new THREE.MeshStandardMaterial({
    color: 0xd7cbb8, map: textures.concrete, normalMap: textures.concreteNormal,
    roughness: 0.88,
  });
  INTERIOR_WALLS.forEach((wall) => {
    const segment = new THREE.Mesh(
      new THREE.BoxGeometry(wall.w, wall.h, wall.d),
      interiorWallMat
    );
    segment.position.set(wall.x, wall.y + wall.h/2, wall.z);
    segment.castShadow = true;
    segment.receiveShadow = true;
    segment.name = 'nuevo-muro-interior';
    scene.add(segment);
  });
  // El JATO conserva su parcela original dentro de la manzana de SMP.
  const jatoYard = new THREE.Mesh(
    new THREE.BoxGeometry(23,0.12,25),
    new THREE.MeshStandardMaterial({color:0x8d927f,roughness:0.95})
  );
  jatoYard.position.set(65,0.04,-619);
  scene.add(jatoYard);
  const yardWallMat = new THREE.MeshStandardMaterial({color:0xb9b4a8,roughness:0.9});
  for(const side of [-1,1]){
    const fence=new THREE.Mesh(new THREE.BoxGeometry(0.35,1.45,11),yardWallMat);
    fence.position.set(65+side*11.2,0.72,-600.5);
    scene.add(fence);
  }
  const jatoSign = new THREE.Mesh(new THREE.BoxGeometry(5.2,0.8,0.16),new THREE.MeshStandardMaterial({color:0x2563eb,metalness:0.22,roughness:0.5}));
  jatoSign.position.set(65,3.35,-610.65);
  scene.add(jatoSign);

  // Parques nuevos: Kennedy y Mayta Cápac con senderos, césped y arbolado.
  const parkGrass = new THREE.MeshStandardMaterial({color:0x477a4c,map:textures.grass,roughness:0.98});
  const pathMat = new THREE.MeshStandardMaterial({color:0xc7bda9,map:textures.concrete,roughness:0.94});
  const addPark = (cx:number,cz:number,w:number,d:number) => {
    const lawn = new THREE.Mesh(new THREE.BoxGeometry(w,0.22,d),parkGrass);
    lawn.position.set(cx,0.05,cz); lawn.receiveShadow=true; scene.add(lawn);
    const paths = [
      [cx,cz,w,2.8],[cx,cz,w*0.56,2.4],
    ];
    paths.forEach(([x,z,pw,pd],i)=>{
      const path = new THREE.Mesh(new THREE.BoxGeometry(i===0?pw:pd,0.12,i===0?pd:pw),pathMat);
      path.position.set(x,0.2,z); scene.add(path);
    });
    for(let i=0;i<14;i++){
      const x=cx+(random()-0.5)*(w-12), z=cz+(random()-0.5)*(d-12);
      const trunk=new THREE.Mesh(new THREE.CylinderGeometry(0.24,0.38,3.2,7),new THREE.MeshStandardMaterial({color:0x694b32}));
      trunk.position.set(x,1.6,z); scene.add(trunk);
      const crown=new THREE.Mesh(new THREE.SphereGeometry(2.4,8,7),new THREE.MeshStandardMaterial({color:i%2?0x477c4e:0x5b8750,roughness:1}));
      crown.position.set(x,4.0,z); crown.castShadow=true; scene.add(crown);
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
      const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.12,0.17,7.8,8),poleMat);
      pole.position.set(x+12,3.9,z+12); scene.add(pole);
      const arm=new THREE.Mesh(new THREE.BoxGeometry(2.8,0.13,0.13),poleMat);
      arm.position.set(x+13.2,7.5,z+12); scene.add(arm);
      const lamp=new THREE.Mesh(new THREE.BoxGeometry(0.8,0.22,0.55),lampMat);
      lamp.position.set(x+14.3,7.35,z+12); scene.add(lamp);
    }
  }

  // Terminal aéreo y zona portuaria reconstruidos en el nuevo trazado.
  const terminalMat = new THREE.MeshStandardMaterial({color:0x9ca3af,map:textures.concrete,roughness:0.72,metalness:0.08});
  const glassMat = new THREE.MeshStandardMaterial({color:0x4b9bb4,metalness:0.62,roughness:0.22,transparent:true,opacity:0.78});
  const terminal = new THREE.Mesh(new THREE.BoxGeometry(92,13,34),terminalMat);
  terminal.position.set(-195,6.5,-790); terminal.castShadow=true; scene.add(terminal);
  const terminalGlass = new THREE.Mesh(new THREE.BoxGeometry(88,8,0.45),glassMat);
  terminalGlass.position.set(-195,6.8,-772.7); scene.add(terminalGlass);
  const runway = new THREE.Mesh(new THREE.BoxGeometry(190,0.2,38),roadMat);
  runway.position.set(-80,0.05,-865); scene.add(runway);
  for(let i=0;i<36;i++){
    const mark=new THREE.Mesh(new THREE.BoxGeometry(0.35,0.04,4.5),laneWhite);
    mark.position.set(-172+i*5.3,0.18,-865); scene.add(mark);
  }
  for(let i=0;i<8;i++){
    const container=new THREE.Mesh(new THREE.BoxGeometry(18,5.5,7.5),new THREE.MeshStandardMaterial({color:[0x2563eb,0xdc6b35,0x64748b,0x15803d][i%4],roughness:0.82}));
    container.position.set(-195+(i%4)*21,2.75,-535+Math.floor(i/4)*12);
    scene.add(container);
    addCollider(container.position.x,2.75,container.position.z,18,5.5,7.5,'port_container');
  }

  // Metro: se reutilizan trenes y sistemas de embarque, con nuevos viaductos y estaciones.
  const metroConcrete = new THREE.MeshStandardMaterial({color:0x8a8d8b,map:textures.concrete,roughness:0.86});
  const railMat = new THREE.MeshStandardMaterial({color:0x9ca3af,metalness:0.82,roughness:0.28});
  const elevated = new THREE.Mesh(new THREE.BoxGeometry(7.8,0.75,760),metroConcrete);
  elevated.position.set(260,15.5,-100); scene.add(elevated);
  for(const offset of [-1.35,1.35]){
    const rail=new THREE.Mesh(new THREE.BoxGeometry(0.18,0.18,750),railMat);
    rail.position.set(260+offset,16,-100); scene.add(rail);
  }
  const tunnel = new THREE.Mesh(new THREE.CylinderGeometry(5.2,5.2,760,24,1,true),new THREE.MeshStandardMaterial({color:0x17212b,side:THREE.BackSide,roughness:0.98}));
  tunnel.rotation.x=Math.PI/2; tunnel.position.set(130,-7.2,-100); scene.add(tunnel);
  const undergroundBed=new THREE.Mesh(new THREE.BoxGeometry(7.2,0.8,760),metroConcrete);
  undergroundBed.position.set(130,-12.1,-100); scene.add(undergroundBed);
  for(const x of [260,130]){
    for(const z of [-460,-320,230]){
      const station=new THREE.Mesh(new THREE.BoxGeometry(24,0.35,12),metroConcrete);
      station.position.set(x,0.18,z); scene.add(station);
      const canopy=new THREE.Mesh(new THREE.BoxGeometry(18,0.4,8),new THREE.MeshStandardMaterial({color:0x0f766e,metalness:0.32,roughness:0.42}));
      canopy.position.set(x,4.2,z); scene.add(canopy);
    }
  }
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

  // Conexiones a los pueblos: carretera serrana llega a los pórticos, nunca a la iglesia.
  const mountainRoadMat = new THREE.MeshStandardMaterial({color:0x575b5d,map:textures.road,roughness:0.86});
  roadMaterials.push(mountainRoadMat);
  HILL_VILLAGE_LINKS.forEach((link) => {
    for(let i=0;i<link.points.length-1;i++){
      const [ax,az]=link.points[i], [bx,bz]=link.points[i+1];
      addRoadSegment(new THREE.Vector3(ax,0,az),new THREE.Vector3(bx,0,bz),12,0.14,true);
    }
  });

  // Faro del Malecón de Miraflores, conservando la baliza animada del juego.
  const lighthouseBaseMat = new THREE.MeshStandardMaterial({color:0x1e3a8a,map:textures.concrete,roughness:0.55});
  const lighthouseBody = new THREE.Mesh(new THREE.CylinderGeometry(3.5,4.4,24,18),lighthouseBaseMat);
  lighthouseBody.position.set(-285,12,-25);
  lighthouseBody.castShadow=true;
  scene.add(lighthouseBody);
  const lighthouseStripe = new THREE.Mesh(new THREE.CylinderGeometry(3.7,3.9,6.5,18),new THREE.MeshStandardMaterial({color:0xf8fafc,roughness:0.48}));
  lighthouseStripe.position.set(-285,12,-25);
  scene.add(lighthouseStripe);
  addCollider(-285,12,-25,8.8,24,8.8,'new_lighthouse');

  // Transferidos y funcionales: props rompibles, pickups, puertas, botín, gatos y trenes.
  const lighthouseTop = legacy.lighthouseTop;
  const cats = legacy.cats;
  return {
    oceanMesh,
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
  };
}
