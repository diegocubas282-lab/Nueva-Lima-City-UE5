import * as THREE from 'three';
import { hillHeightAt, roadDistanceAt, HILL_LOOP, HILL_VILLAGE_GATES, HILL_VILLAGE_LINKS, MOUNTAIN } from './terrain';

type AddCollider = (x: number, y: number, z: number, w: number, h: number, d: number, tag: string) => void;

export const SIERRA_VILLAGES = HILL_VILLAGE_GATES;

/** Pueblos, capilla, huaca, mirador, chacras, llamas, rocas, postes y letreros. */
export function buildSierra(scene: THREE.Scene, addCollider: AddCollider) {
  let seed = 7;
  const rand = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  const mat = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.88 });
  const walls = [0xf1e3c6, 0xd9775f, 0x7fb3c8, 0xe9c46a, 0xc9ada7].map(mat);
  const roof = mat(0x9b3d2a);
  const wood = mat(0x5b3a24);
  const glass = mat(0x1f2a44);
  const white = mat(0xf4f1ea);
  const stone = mat(0x8d8579);
  const adobe = mat(0xb08968);
  // Adoquines físicos reutilizados: el suelo de las plazas gana relieve y variación
  // geométrica, no depende de una imagen plana aplicada sobre el terreno.
  const plazaTileMaterials = [
    mat(0xa99d8a), mat(0x938775), mat(0xb7aa96), mat(0x817969),
  ];

  // En la Sierra hay cientos de piezas estáticas. Evitamos que cada detalle
  // proyecte sombras dinámicas: los edificios principales conservan sombras
  // selectivas y el coste de render no crece por cada banco/adorno.
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, ry = 0) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  };
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) =>
    add(new THREE.BoxGeometry(w, h, d), m, x, y, z);
  const free = (x: number, z: number, margin: number) =>
    roadDistanceAt(x, z) > margin && !(x < MOUNTAIN.x + 10 && Math.abs(z - MOUNTAIN.z) < 32);
  // Mantener despejados los cascos urbanos: la decoración natural no debe invadir
  // plazas, calles, fachadas ni tejados de los pueblos.
  const insideVillageSettlement = (x: number, z: number, radius = 102) =>
    SIERRA_VILLAGES.some((v) => Math.hypot(v.x - x, v.z - z) < radius);
  // Cimientos calculados con la cota del terreno en el centro de cada huella.
  // El zócalo entra ligeramente en el suelo para que las fachadas no queden suspendidas.
  const lowest = (x: number, z: number, w: number, d: number) =>
    Math.min(...[-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => hillHeightAt(x + (i * w) / 2, z + (j * d) / 2))));
  const footprintRelief = (x: number, z: number, w: number, d: number) => {
    const samples = [-1, 0, 1].flatMap((i) =>
      [-1, 0, 1].map((j) => hillHeightAt(x + (i * w) / 2, z + (j * d) / 2))
    );
    return Math.max(...samples) - Math.min(...samples);
  };
  // Las construcciones solo se colocan en parcelas con pendiente moderada.
  // La base se apoya en la cota inferior y queda parcialmente enterrada, nunca suspendida.
  const foundationY = (x: number, z: number, w: number, d: number) =>
    lowest(x, z, w, d) + 0.06;

  const house = (x: number, z: number) => {
    const w = 7 + rand() * 4;
    const d = 6 + rand() * 3;
    const h = 3.6 + rand() * 1.6;
    if (footprintRelief(x, z, w + 0.5, d + 0.5) > 0.72) return false;
    const baseY = foundationY(x, z, w, d);
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, 0.55, d + 0.35), stone);
    plinth.position.set(x, baseY + 0.275, z);
    plinth.castShadow = false;
    plinth.receiveShadow = true;
    scene.add(plinth);
    box(w, h, d, walls[Math.floor(rand() * walls.length)], x, baseY + 0.55 + h / 2, z);
    const gable = new THREE.CylinderGeometry(1, 1, w + 0.8, 3, 1);
    gable.rotateZ(Math.PI / 2);
    gable.rotateX(-Math.PI / 2);
    gable.scale(1, 1.8, d * 0.62);
    add(gable, roof, x, baseY + h + 1.0, z);
    box(1.3, 2.4, 0.15, wood, x, baseY + 1.75, z + d / 2 + 0.08);
    [-1, 1].forEach((side) => box(1.3, 1.1, 0.15, glass, x + side * w * 0.3, baseY + 2.55, z + d / 2 + 0.08));
    addCollider(x, baseY + (h + 0.55) / 2, z, w, h + 0.55, d, 'sierra_house');
    return true;
  };

  for (const [villageIndex, village] of SIERRA_VILLAGES.entries()) {
    const isVillaSantaRosa = villageIndex === 1;
    // Villa Santa Rosa usa una plaza más despejada y manzanas separadas:
    // el trazado anterior concentraba demasiados elementos en el mismo espacio.
    // Plaza mayor inspirada en Cusco: piedra, jardines, fuente y portales bajos.
    const plazaY = hillHeightAt(village.x, village.z);
    // Pavimento mallado y ajustado vértice a vértice a la ladera: evita
    // plataformas planas que atraviesan el cerro o quedan flotando en los bordes.
    const plazaGeometry = new THREE.PlaneGeometry(54, 48, 18, 16);
    plazaGeometry.rotateX(-Math.PI / 2);
    const plazaPositions = plazaGeometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < plazaPositions.count; i++) {
      const wx = village.x + plazaPositions.getX(i);
      const wz = village.z + plazaPositions.getZ(i);
      plazaPositions.setY(i, hillHeightAt(wx, wz) + 0.10);
    }
    plazaGeometry.computeVertexNormals();
    const plaza = new THREE.Mesh(
      plazaGeometry,
      new THREE.MeshStandardMaterial({ color: 0x8c8172, roughness: 0.94, side: THREE.DoubleSide })
    );
    plaza.position.set(village.x, 0, village.z);
    plaza.receiveShadow = true;
    plaza.castShadow = false;
    scene.add(plaza);
    // Adoquines como paños subdivididos que siguen la altura del terreno en cada vértice.
    // Se eliminan bordillos y juntas rígidas: atravesaban la pendiente y quedaban flotando.
    for (let ix = (isVillaSantaRosa ? 1 : -4); ix <= (isVillaSantaRosa ? 0 : 4); ix++) {
      for (let iz = -3; iz <= 3; iz++) {
        const ox = ix * 5.75;
        const oz = iz * 6.05;
        const wx = village.x + ox;
        const wz = village.z + oz;
        const nearChapel = Math.abs(ox) < 7.5 && Math.abs(oz) < 9.0;
        const nearStalls = oz < -15 && oz > -24 && Math.abs(ox) < 12;
        const nearGarden = Math.abs(Math.abs(ox) - 18) < 5.5 && Math.abs(Math.abs(oz) - 14) < 5.5;
        if (nearChapel || nearStalls || nearGarden) continue;
        const tileGeometry = new THREE.PlaneGeometry(4.85, 4.35, 4, 4);
        tileGeometry.rotateX(-Math.PI / 2);
        const positions = tileGeometry.attributes.position as THREE.BufferAttribute;
        for (let vertex = 0; vertex < positions.count; vertex++) {
          positions.setY(vertex, hillHeightAt(wx + positions.getX(vertex), wz + positions.getZ(vertex)) - hillHeightAt(wx, wz) + 0.035);
        }
        tileGeometry.computeVertexNormals();
        const tile = new THREE.Mesh(tileGeometry, plazaTileMaterials[(ix * 3 + iz * 5 + villageIndex + 32) % plazaTileMaterials.length]);
        tile.position.set(wx, hillHeightAt(wx, wz), wz);
        tile.rotation.y = ((ix + iz + villageIndex) % 2) * Math.PI * 0.5;
        tile.receiveShadow = true;
        tile.castShadow = false;
        scene.add(tile);
      }
    }
    // Jardines cuadrados y árboles de copa ancha alrededor de la fuente.
    const gardenMat = new THREE.MeshStandardMaterial({ color: 0x426b43, roughness: 0.95 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x68452d, roughness: 0.95 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x477b4c, roughness: 0.9 });
    const gardenSpots = isVillaSantaRosa ? [] : [[-18, -14], [18, -14], [-18, 14], [18, 14]] as Array<[number, number]>;
    for (const [gx, gz] of gardenSpots) {
      const gardenX = village.x + gx;
      const gardenZ = village.z + gz;
      const gardenGround = hillHeightAt(gardenX, gardenZ);
      if (footprintRelief(gardenX, gardenZ, 9, 8) > 0.85) continue;
      const gardenGeometry = new THREE.PlaneGeometry(9, 8, 4, 4);
      gardenGeometry.rotateX(-Math.PI / 2);
      const gardenPositions = gardenGeometry.attributes.position as THREE.BufferAttribute;
      for (let vertex = 0; vertex < gardenPositions.count; vertex++) {
        gardenPositions.setY(vertex, hillHeightAt(gardenX + gardenPositions.getX(vertex), gardenZ + gardenPositions.getZ(vertex)) - gardenGround + 0.04);
      }
      gardenGeometry.computeVertexNormals();
      const garden = new THREE.Mesh(gardenGeometry, gardenMat);
      garden.position.set(gardenX, gardenGround, gardenZ);
      garden.receiveShadow = true;
      scene.add(garden);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 4.2, 20), trunkMat);
      trunk.position.set(gardenX, gardenGround + 2.25, gardenZ);
      trunk.castShadow = false;
      scene.add(trunk);
      const crown = new THREE.Mesh(new THREE.SphereGeometry(2.5, 24, 16), leafMat);
      crown.position.set(gardenX, gardenGround + 4.7, gardenZ);
      crown.castShadow = false;
      scene.add(crown);
    }
    // Fuente central de piedra, visible como hito de la plaza.
    const fountainMat = new THREE.MeshStandardMaterial({ color: 0xaaa69e, roughness: 0.58 });
    const basin = new THREE.Mesh(
      new THREE.CylinderGeometry(isVillaSantaRosa ? 2.4 : 3.2, isVillaSantaRosa ? 2.7 : 3.5, 0.7, 20),
      fountainMat
    );
    const fountainGround = hillHeightAt(village.x, village.z + 1);
    basin.position.set(village.x, fountainGround + 0.38, village.z + 1);
    basin.castShadow = false;
    scene.add(basin);
    const fountainCore = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 1.8, 20), fountainMat);
    fountainCore.position.set(village.x, fountainGround + 1.72, village.z + 1);
    scene.add(fountainCore);

    // Mercado serrano con tres puestos distintos por pueblo. Son mostradores abiertos,
    // no edificios ni puertas: la plaza sigue siendo completamente transitable.
    const stallWood = new THREE.MeshStandardMaterial({ color: 0x70452b, roughness: 0.88 });
    const stallCanopies = [
      new THREE.MeshStandardMaterial({ color: 0xb4533b, roughness: 0.9, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: 0x256d5a, roughness: 0.9, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: 0xd49a35, roughness: 0.9, side: THREE.DoubleSide }),
    ];
    const stallRowZ = village.z + (isVillaSantaRosa ? 19 : -19);
    const stallSpecs = [
      { x: village.x - 7.2, z: stallRowZ, name: 'ABARROTES', goods: [0xe0b34f, 0x9b4d35, 0x6d9a45] },
      { x: village.x, z: stallRowZ, name: 'COMIDA TÍPICA', goods: [0xc66a35, 0xe4b65b, 0x7c4530] },
      { x: village.x + 7.2, z: stallRowZ, name: 'ARTESANÍAS', goods: [0xc75c86, 0x4e83a8, 0xd8b66a] },
    ];
    for (const [stallIndex, spec] of stallSpecs.entries()) {
      const stallGround = hillHeightAt(spec.x, spec.z);
      const counter = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.0, 1.55), stallWood);
      counter.position.set(spec.x, stallGround + 0.5, spec.z);
      counter.castShadow = false;
      scene.add(counter);
      for (const dx of [-1.55, 1.55]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.35, 0.14), wood);
        post.position.set(spec.x + dx, stallGround + 1.18, spec.z - 0.4);
        post.castShadow = false;
        scene.add(post);
      }
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.18, 2.45), stallCanopies[stallIndex]);
      canopy.position.set(spec.x, stallGround + 2.42, spec.z);
      canopy.castShadow = false;
      scene.add(canopy);
      const signCanvas = document.createElement('canvas');
      signCanvas.width = 384;
      signCanvas.height = 96;
      const signContext = signCanvas.getContext('2d');
      if (signContext) {
        signContext.fillStyle = '#234337';
        signContext.fillRect(0, 0, 384, 96);
        signContext.strokeStyle = '#f1dfb7';
        signContext.lineWidth = 6;
        signContext.strokeRect(5, 5, 374, 86);
        signContext.fillStyle = '#fff8e8';
        signContext.font = 'bold 34px Arial';
        signContext.textAlign = 'center';
        signContext.textBaseline = 'middle';
        signContext.fillText(spec.name, 192, 49, 350);
      }
      const signTexture = new THREE.CanvasTexture(signCanvas);
      signTexture.colorSpace = THREE.SRGBColorSpace;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.85), new THREE.MeshBasicMaterial({ map: signTexture, side: THREE.DoubleSide }));
      sign.position.set(spec.x, stallGround + 2.0, spec.z + 1.28);
      scene.add(sign);
      // Mercancía visible: sacos, canastas y piezas de cerámica de bajo coste gráfico.
      for (let item = 0; item < 6; item++) {
        const goods = new THREE.Mesh(
          item % 2 === 0 ? new THREE.SphereGeometry(0.22, 8, 6) : new THREE.BoxGeometry(0.32, 0.3, 0.32),
          new THREE.MeshStandardMaterial({ color: spec.goods[item % spec.goods.length], roughness: 0.92 })
        );
        goods.position.set(spec.x - 1.35 + (item % 3) * 1.25, stallGround + 1.2 + (item % 2) * 0.08, spec.z + (item < 3 ? -0.25 : 0.28));
        goods.castShadow = false;
        scene.add(goods);
      }
    }
    const benchMat = new THREE.MeshStandardMaterial({ color: 0x79543a, roughness: 0.86 });
    const benchSpots = isVillaSantaRosa
      ? [[-24, 0, Math.PI / 2], [24, 0, -Math.PI / 2]] as Array<[number, number, number]>
      : [[-22, -2, Math.PI / 2], [22, 2, -Math.PI / 2], [0, 21, 0]] as Array<[number, number, number]>;
    for (const [bx, bz, angle] of benchSpots) {
      const benchX = village.x + bx;
      const benchZ = village.z + bz;
      const benchGround = hillHeightAt(benchX, benchZ);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 0.65), benchMat);
      seat.position.set(benchX, benchGround + 0.62, benchZ);
      seat.rotation.y = angle;
      seat.castShadow = false;
      scene.add(seat);
      for (const dx of [-1.15, 1.15]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.58, 0.16), stone);
        leg.position.set(benchX + Math.cos(angle) * dx, benchGround + 0.29, benchZ - Math.sin(angle) * dx);
        leg.castShadow = false;
        scene.add(leg);
      }
    }

    // Tejido urbano ordenado: cuatro manzanas definidas alrededor de la plaza.
    // Se eliminó la cuadrícula aleatoria que dejaba viviendas dispersas y sin calles legibles.
    const blockHomes: Array<[number, number, 'x' | 'z']> = isVillaSantaRosa
      ? [[-66, -58, 'x'], [66, -58, 'x'], [-66, 58, 'x'], [66, 58, 'x']]
      : [
          [-48, -43, 'x'], [0, -61, 'x'], [48, -43, 'x'],
          [-62, 0, 'z'], [62, 0, 'z'],
          [-48, 43, 'x'], [0, 61, 'x'], [48, 43, 'x'],
        ];
    const placedHomes: Array<[number, number]> = [];
    for (const [bx, bz, axis] of blockHomes) {
      // Dos parcelas por manzana, con separación para callejones y accesos peatonales.
      const parcelOffset = isVillaSantaRosa ? 9.5 : 6.2;
      const parcels: Array<[number, number]> = axis === 'x'
        ? [[-parcelOffset, 0], [parcelOffset, 0]]
        : [[0, -parcelOffset], [0, parcelOffset]];
      for (const [ox, oz] of parcels) {
        const x = village.x + bx + ox;
        const z = village.z + bz + oz;
        const insidePlaza = Math.abs(x - village.x) < 34 && Math.abs(z - village.z) < 30;
        const tooClose = placedHomes.some(([px, pz]) =>
          Math.hypot(px - x, pz - z) < (isVillaSantaRosa ? 18 : 11.5)
        );
        const overlapsVillaVenue = isVillaSantaRosa && [
          { x: 1368, z: -278, w: 26, d: 22 }, // depósito
          { x: 1428, z: -214, w: 16, d: 14 }, // casa con interior
          { x: 1380, z: -125, w: 36, d: 28 }, // estación
        ].some((venue) =>
          Math.abs(x - venue.x) < (venue.w / 2 + 6.5) &&
          Math.abs(z - venue.z) < (venue.d / 2 + 10.5)
        );
        if (insidePlaza || tooClose || overlapsVillaVenue || !free(x, z, 19)) continue;
        if (house(x, z)) placedHomes.push([x, z]);
      }
    }
    // Pequeños locales de esquina que dan actividad a las calles sin invadir la plaza.
    for (const [ox, oz] of (isVillaSantaRosa ? [] : [[-35, -58], [35, -58], [-35, 58], [35, 58]]) as Array<[number, number]>) {
      const x = village.x + ox;
      const z = village.z + oz;
      if (!free(x, z, 20) || placedHomes.some(([px, pz]) => Math.hypot(px - x, pz - z) < 13)) continue;
      house(x, z);
    }
    // Capilla con torre y cruz en la plaza
    // La capilla ocupa un lateral de la plaza; el centro queda libre para la fuente y el tránsito.
    const x = village.x + (isVillaSantaRosa ? -40 : -20);
    const z = village.z;
    if (!free(x, z, 22)) continue;
    const y = foundationY(x, z, 10, 14);
    const churchPlinth = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.16, 14.8), stone);
    churchPlinth.position.set(x, y + 0.04, z);
    churchPlinth.castShadow = false;
    churchPlinth.receiveShadow = true;
    scene.add(churchPlinth);
    // Nave transitable: se construyen muros alrededor del vano en vez de una
    // caja maciza. La entrada frontal queda realmente abierta y alineada con
    // la puerta; el interior tiene suelo y un altar sencillo.
    const wallY = y + 4.5;
    const wallT = 0.42;
    box(wallT, 9, 12, white, x - 3.79, wallY, z);
    box(wallT, 9, 12, white, x + 3.79, wallY, z);
    box(8, 9, wallT, white, x, wallY, z - 5.79);
    box(2.9, 9, wallT, white, x - 2.55, wallY, z + 5.79);
    box(2.9, 9, wallT, white, x + 2.55, wallY, z + 5.79);
    box(2.2, 5.6, wallT, white, x, y + 6.2, z + 5.79);
    const naveFloor = new THREE.Mesh(new THREE.BoxGeometry(7.3, 0.12, 11.2), stone);
    naveFloor.position.set(x, y + 0.12, z);
    naveFloor.receiveShadow = true;
    scene.add(naveFloor);
    const naveRoof = new THREE.Mesh(new THREE.BoxGeometry(8.35, 0.38, 12.9), roof);
    naveRoof.position.set(x, y + 9.12, z);
    naveRoof.receiveShadow = true;
    scene.add(naveRoof);
    box(2.4, 1.1, 0.9, wood, x, y + 0.72, z - 4.1);
    addCollider(x, y + 0.72, z - 4.1, 2.4, 1.1, 0.9, 'sierra_chapel_altar');
    // Bancas cortas a ambos lados del pasillo central.
    for (const rowZ of [-2.8, -0.4, 2.0]) {
      for (const sideX of [-1.85, 1.85]) {
        box(2.25, 0.16, 0.62, wood, x + sideX, y + 0.65, z + rowZ);
        addCollider(x + sideX, y + 0.65, z + rowZ, 2.25, 0.16, 0.62, 'sierra_chapel_pew');
        for (const legX of [-0.9, 0.9]) box(0.12, 0.75, 0.12, wood, x + sideX + legX, y + 0.4, z + rowZ);
      }
    }
    // Fachada de iglesia serrana con campanarios gemelos y remates de teja.
    for (const towerX of [x - 5, x + 5]) {
      box(3.6, 15, 3.6, white, towerX, y + 6.5, z + 4);
      box(2.7, 2.4, 0.18, wood, towerX, y + 11.0, z + 5.86);
      add(new THREE.ConeGeometry(3, 3.4, 4), roof, towerX, y + 15.7, z + 4, Math.PI / 4);
      box(0.25, 2.2, 0.25, wood, towerX, y + 18.2, z + 4);
      box(1.3, 0.25, 0.25, wood, towerX, y + 18.5, z + 4);
    }
    // Arco visible sin hoja de puerta: no bloquea la entrada ni tapa el interior.
    const portal = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.22, 8, 16, Math.PI), white);
    portal.position.set(x, y + 3.35, z + 6.08);
    scene.add(portal);
    // Colisiones por tramo de muro: el centro del vano queda libre.
    addCollider(x - 3.79, wallY, z, wallT, 9, 12, 'sierra_chapel_wall');
    addCollider(x + 3.79, wallY, z, wallT, 9, 12, 'sierra_chapel_wall');
    addCollider(x, wallY, z - 5.79, 8, 9, wallT, 'sierra_chapel_wall');
    addCollider(x - 2.55, wallY, z + 5.79, 2.9, 9, wallT, 'sierra_chapel_front');
    addCollider(x + 2.55, wallY, z + 5.79, 2.9, 9, wallT, 'sierra_chapel_front');
    addCollider(x, y + 6.2, z + 5.79, 2.2, 5.6, wallT, 'sierra_chapel_lintel');
    // Portales laterales de la plaza, con arcos sencillos de piedra y teja.
    for (const side of (isVillaSantaRosa ? [] : [-1, 1])) {
      const arcadeX = x + side * 21;
      const arcadeMat = walls[0];
      const arcadeYs: number[] = [];
      for (let bay = -1; bay <= 1; bay++) {
        const bayZ = z + 20 + bay * 7;
        const arcadeBase = hillHeightAt(arcadeX, bayZ);
        arcadeYs.push(arcadeBase);
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.65, 4.2, 0.65), arcadeMat);
        col.position.set(arcadeX, arcadeBase + 2.1, bayZ);
        col.castShadow = false;
        scene.add(col);
      }
      // Dinteles cortos a distinta cota siguiendo la pendiente de la plaza.
      for (let bay = 0; bay < 2; bay++) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 7.8), roof);
        beam.position.set(arcadeX, (arcadeYs[bay] + arcadeYs[bay + 1]) / 2 + 4.25, z + 20 + (bay - 0.5) * 7);
        scene.add(beam);
      }
    }

    // Pórtico de bienvenida en el borde del pueblo, con paso libre para vehículos.
    const villageLink = HILL_VILLAGE_LINKS[villageIndex];
    const approach = villageLink.points[Math.max(0, villageLink.points.length - 2)];
    const gateYaw = Math.atan2(village.gateX - approach[0], village.gateZ - approach[1]);
    const sideX = Math.cos(gateYaw);
    const sideZ = -Math.sin(gateYaw);
    const gateGround = hillHeightAt(village.gateX, village.gateZ);
    const gateStone = new THREE.MeshStandardMaterial({ color: 0xb8aa91, roughness: 0.86 });
    const gateRoof = new THREE.MeshStandardMaterial({ color: 0x8f3f2e, roughness: 0.9 });
    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 7.4, 1.5), gateStone);
      pillar.position.set(village.gateX + sideX * side * 9, gateGround + 3.7, village.gateZ + sideZ * side * 9);
      pillar.castShadow = false;
      pillar.receiveShadow = true;
      scene.add(pillar);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(20, 1.5, 1.6), gateStone);
    lintel.position.set(village.gateX, gateGround + 7.15, village.gateZ);
    lintel.rotation.y = gateYaw;
    lintel.castShadow = false;
    scene.add(lintel);
    // Cubierta propia del pórtico, independiente del toldo del mercado.
    const gateCanopy = new THREE.Mesh(new THREE.BoxGeometry(22, 0.45, 4.2), gateRoof);
    gateCanopy.position.set(village.gateX, gateGround + 8.05, village.gateZ);
    gateCanopy.rotation.y = gateYaw;
    gateCanopy.castShadow = false;
    scene.add(gateCanopy);
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 512;
    signCanvas.height = 128;
    const signContext = signCanvas.getContext('2d');
    if (signContext) {
      signContext.fillStyle = '#173b32';
      signContext.fillRect(0, 0, 512, 128);
      signContext.strokeStyle = '#e8d8b5';
      signContext.lineWidth = 8;
      signContext.strokeRect(8, 8, 496, 112);
      signContext.fillStyle = '#fff8e8';
      signContext.font = 'bold 34px Arial';
      signContext.textAlign = 'center';
      signContext.textBaseline = 'middle';
      signContext.fillText(village.name.toUpperCase(), 256, 64, 470);
    }
    const signTexture = new THREE.CanvasTexture(signCanvas);
    signTexture.colorSpace = THREE.SRGBColorSpace;
    const gateSign = new THREE.Mesh(
      new THREE.PlaneGeometry(13, 2.6),
      new THREE.MeshBasicMaterial({ map: signTexture, side: THREE.DoubleSide })
    );
    gateSign.position.set(village.gateX, gateGround + 5.4, village.gateZ);
    gateSign.rotation.y = gateYaw;
    scene.add(gateSign);
  }

  // Huaca escalonada
  const hx = 1300;
  const hz = -520;
  const hy = lowest(hx, hz, 48, 40);
  for (let i = 0; i < 5; i++) {
    box(48 - i * 8, i ? 3.4 : 12, 40 - i * 7, adobe, hx, hy + (i ? 1.7 + i * 3.4 : -2.6), hz);
  }
  box(6, 0.6, 30, stone, hx, hy + 2, hz + 20);
  addCollider(hx, hy, hz, 48, 18, 40, 'huaca');

  // Mirador con cruz en el punto más alto lejos de la carretera
  let top = { x: 1000, z: 0, y: -Infinity };
  for (let x = 700; x < 1750; x += 15) {
    for (let z = -700; z < 300; z += 15) {
      const y = hillHeightAt(x, z);
      if (y > top.y && free(x, z, 30)) top = { x, z, y };
    }
  }
  box(14, 4, 14, stone, top.x, top.y - 1, top.z);
  box(1.2, 18, 1.2, white, top.x, top.y + 10, top.z);
  box(9, 1.2, 1.2, white, top.x, top.y + 15, top.z);

  // Chacras con surcos
  const crops = [0x7a9e3b, 0xcaa83d, 0x8a5a3b, 0x4f7d3a].map(mat);
  for (let n = 0; n < 40; n++) {
    const x = 720 + rand() * 1050;
    const z = -720 + rand() * 1050;
    if (!free(x, z, 30) || insideVillageSettlement(x, z, 108)) continue;
    const m = crops[n % crops.length];
    for (let row = 0; row < 7; row++) {
      for (let seg = 0; seg < 4; seg++) {
        const px = x + seg * 5;
        const pz = z + row * 2.6;
        box(5, 0.9, 1.4, m, px, hillHeightAt(px, pz) + 0.15, pz);
      }
    }
  }

  // Elementos repetidos con instancias (una sola llamada de dibujo por tipo)
  const scatter = (geo: THREE.BufferGeometry, color: number, count: number, margin: number, lift: number, minS: number, maxS: number) => {
    const mesh = new THREE.InstancedMesh(geo, mat(color), count);
    const dummy = new THREE.Object3D();
    let placed = 0;
    for (let i = 0; i < count * 3 && placed < count; i++) {
      const x = 530 + rand() * 1350;
      const z = -875 + rand() * 1290;
      if (!free(x, z, margin) || insideVillageSettlement(x, z, 108)) continue;
      const s = minS + rand() * (maxS - minS);
      dummy.position.set(x, hillHeightAt(x, z) + lift * s, z);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      mesh.setMatrixAt(placed++, dummy.matrix);
    }
    mesh.count = placed;
    mesh.computeBoundingSphere();
    scene.add(mesh);
  };
  scatter(new THREE.DodecahedronGeometry(1.4), 0x8b8378, 450, 15, 0.4, 0.5, 2.2);
  scatter(new THREE.IcosahedronGeometry(0.9), 0x567d3c, 1400, 13, 0.5, 0.6, 1.5);
  // Se eliminan los octaedros dorados dispersos: parecían objetos flotantes sin función.

  // Llamas
  const llamaFur = [white, adobe, wood];
  for (let n = 0; n < 45; n++) {
    const x = 700 + rand() * 1100;
    const z = -700 + rand() * 1000;
    if (!free(x, z, 17) || insideVillageSettlement(x, z, 112)) continue;
    const y = hillHeightAt(x, z);
    const m = llamaFur[n % 3];
    box(0.7, 0.8, 1.6, m, x, y + 1.25, z);
    box(0.35, 1.2, 0.35, m, x, y + 2, z + 0.75);
    box(0.4, 0.35, 0.65, m, x, y + 2.65, z + 0.9);
    [-0.25, 0.25].forEach((dx) => [-0.6, 0.6].forEach((dz) => box(0.18, 0.9, 0.18, m, x + dx, y + 0.45, z + dz)));
  }

  // Postes de luz y letreros junto a la carretera
  const beside = (i: number, off: number) => {
    const [ax, az] = HILL_LOOP[i];
    const [bx, bz] = HILL_LOOP[(i + 1) % HILL_LOOP.length];
    const len = Math.hypot(bx - ax, bz - az);
    return { x: ax - ((bz - az) / len) * off, z: az + ((bx - ax) / len) * off, angle: Math.atan2(bx - ax, bz - az) };
  };
  for (let i = 0; i < HILL_LOOP.length; i += 3) {
    const p = beside(i, 13);
    if (!free(p.x, p.z, 11)) continue;
    const y = hillHeightAt(p.x, p.z);
    add(new THREE.CylinderGeometry(0.16, 0.2, 8, 20), wood, p.x, y + 4, p.z);
    box(1.8, 0.14, 0.14, wood, p.x, y + 7.6, p.z);
  }

  const signs = ['SIERRA DE LIMA', 'MIRADOR LA CRUZ', 'HUACA ANTIGUA', 'CUY Y PACHAMANCA', 'CUIDADO: LLAMAS'];
  signs.forEach((text, n) => {
    const p = beside(Math.floor(((n + 0.3) * HILL_LOOP.length) / signs.length), -13);
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#14532d';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 66, 480);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const y = hillHeightAt(p.x, p.z);
    // Orientado hacia quien viene por la carretera
    add(new THREE.PlaneGeometry(8, 2), new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide }), p.x, y + 4, p.z, p.angle + Math.PI);
    box(0.2, 3.2, 0.2, wood, p.x, y + 1.6, p.z);
  });
}
