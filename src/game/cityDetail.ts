import * as THREE from 'three';
import { LIMA_BUILDINGS, groundHeightAt } from './world';
import { DIAGONAL_AVENUES } from './roads';

/**
 * Segunda pasada artística del mapa: carpintería de ventanas, cristales,
 * marcos metálicos y rótulos comerciales. Usa InstancedMesh para mantener
 * bajo el coste de render y no altera colisiones ni coordenadas jugables.
 */
// Las ventanas ya vienen en la textura de fachada; las cajas 3D (19 000 instancias) duplicaban el detalle y costaban ~225k triángulos.
const WINDOW_BOXES = false;

export function buildCityDetail(scene: THREE.Scene): void {
  const frameGeometry = new THREE.BoxGeometry(1.82, 1.42, 0.13);
  const glassGeometry = new THREE.BoxGeometry(1.48, 1.08, 0.075);
  const frameMaterial = new THREE.MeshStandardMaterial({
    color: 0x64748b, metalness: 0.72, roughness: 0.34,
  });
  const glassMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x8abbd0, metalness: 0.32, roughness: 0.16,
    clearcoat: 0.9, clearcoatRoughness: 0.12,
    emissive: 0x142b3b, emissiveIntensity: 0.16,
  });

  const frameMatrices: THREE.Matrix4[] = [];
  const glassMatrices: THREE.Matrix4[] = [];
  const glassTints: THREE.Color[] = [];
  const dummy = new THREE.Object3D();

  for (const building of LIMA_BUILDINGS) {
    if (!WINDOW_BOXES) break;
    if (building.style === 'port' || building.style === 'airport') continue;
    const baseY = building.baseY ?? 0;
    const inset = building.style === 'modern' ? 0.9 : 0;
    const halfW = (building.w - inset * 2) * 0.5;
    const halfD = (building.d - inset * 2) * 0.5;
    const floorStep = building.style === 'cerro' ? 3.0 : 3.35;
    const windowW = building.style === 'cerro' ? 1.15 : building.style === 'smp' ? 1.45 : 1.62;
    const columnsX = Math.max(2, Math.floor((building.w - 5) / (windowW + 2.2)));
    const columnsZ = Math.max(2, Math.floor((building.d - 5) / (windowW + 2.2)));
    const floors = Math.max(1, Math.floor((building.h - 3.2) / floorStep));

    for (let floor = 0; floor < floors; floor++) {
      const y = baseY + 2.0 + floor * floorStep;
      for (let col = 0; col < columnsX; col++) {
        const x = building.x - halfW + 2.7 + col * ((halfW * 2 - 5.4) / Math.max(1, columnsX - 1));
        for (const side of [-1, 1]) {
          const z = building.z + side * (halfD + 0.075);
          const rotation = side > 0 ? 0 : Math.PI;
          dummy.position.set(x, y, z);
          dummy.rotation.set(0, rotation, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          frameMatrices.push(dummy.matrix.clone());
          dummy.position.z += side * 0.045;
          dummy.updateMatrix();
          glassMatrices.push(dummy.matrix.clone());
          glassTints.push(new THREE.Color((floor + col) % 5 === 0 ? 0xffdca0 : 0x8bc9e8));
        }
      }
      for (let col = 0; col < columnsZ; col++) {
        const z = building.z - halfD + 2.7 + col * ((halfD * 2 - 5.4) / Math.max(1, columnsZ - 1));
        for (const side of [-1, 1]) {
          const x = building.x + side * (halfW + 0.075);
          dummy.position.set(x, y, z);
          dummy.rotation.set(0, side > 0 ? Math.PI / 2 : -Math.PI / 2, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          frameMatrices.push(dummy.matrix.clone());
          dummy.position.x += side * 0.045;
          dummy.updateMatrix();
          glassMatrices.push(dummy.matrix.clone());
          glassTints.push(new THREE.Color((floor + col) % 6 === 0 ? 0xffdca0 : 0x8bc9e8));
        }
      }
    }
  }

  if (frameMatrices.length) {
    const frames = new THREE.InstancedMesh(frameGeometry, frameMaterial, frameMatrices.length);
    const panes = new THREE.InstancedMesh(glassGeometry, glassMaterial, glassMatrices.length);
    frames.name = 'city-detail-window-frames';
    panes.name = 'city-detail-window-glass';
    frameMatrices.forEach((matrix, index) => frames.setMatrixAt(index, matrix));
    glassMatrices.forEach((matrix, index) => {
      panes.setMatrixAt(index, matrix);
      panes.setColorAt(index, glassTints[index]);
    });
    frames.castShadow = true;
    frames.receiveShadow = true;
    panes.castShadow = false;
    panes.receiveShadow = true;
    frames.instanceMatrix.needsUpdate = true;
    panes.instanceMatrix.needsUpdate = true;
    frames.computeBoundingSphere();
    panes.computeBoundingSphere();
    scene.add(frames, panes);
  }

  // Rótulos de comercio de barrio para dar identidad visual a San Martín de Porres.
  const shops = LIMA_BUILDINGS.filter((b) => b.style === 'smp');
  const labels = ['BODEGA', 'BOTICA', 'FERRETERÍA', 'MERCADO', 'RESTAURANTE', 'BAZAR'];
  const signMaterials: THREE.MeshBasicMaterial[] = [];
  shops.forEach((building, index) => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const palette = ['#075985', '#166534', '#92400e', '#9f1239', '#1e40af', '#713f12'];
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = palette[index % palette.length];
    ctx.fillRect(8, 8, 496, 112);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 6;
    ctx.strokeRect(12, 12, 488, 104);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 48px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labels[index % labels.length], 256, 65, 460);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    const material = new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide });
    signMaterials.push(material);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(8, building.w * 0.72), 1.35), material);
    sign.position.set(building.x, (building.baseY ?? 0) + 3.2, building.z + building.d / 2 + 0.16);
    sign.name = 'smp-local-shop-sign';
    scene.add(sign);
  });
}


/**
 * Alumbrado vial y cableado urbano de escala barrial. Son mallas instanciadas
 * sin colisionadores: enriquecen la silueta de la ciudad sin alterar rutas,
 * navegación, interiores ni física de los vehículos.
 */
export function buildStreetInfrastructure(scene: THREE.Scene): void {
  const poleGeometry = new THREE.CylinderGeometry(0.105, 0.19, 7.2, 20);
  const armGeometry = new THREE.BoxGeometry(1.55, 0.13, 0.16);
  const lampGeometry = new THREE.BoxGeometry(0.72, 0.2, 0.34);
  const metal = new THREE.MeshStandardMaterial({ color: 0x38434b, metalness: 0.78, roughness: 0.42 });
  const lamp = new THREE.MeshStandardMaterial({
    color: 0xffe6b0, emissive: 0xffbd66, emissiveIntensity: 1.35,
    roughness: 0.32, metalness: 0.08,
  });
  const poleMatrices: THREE.Matrix4[] = [];
  const armMatrices: THREE.Matrix4[] = [];
  const lampMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  const addPole = (x: number, z: number, yaw: number) => {
    const y = groundHeightAt(x, z);
    dummy.position.set(x, y + 3.6, z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poleMatrices.push(dummy.matrix.clone());
    dummy.position.set(x + Math.cos(yaw) * 0.68, y + 6.95, z - Math.sin(yaw) * 0.68);
    dummy.rotation.set(0, yaw, 0);
    dummy.updateMatrix();
    armMatrices.push(dummy.matrix.clone());
    dummy.position.set(x + Math.cos(yaw) * 1.38, y + 6.78, z - Math.sin(yaw) * 1.38);
    dummy.updateMatrix();
    lampMatrices.push(dummy.matrix.clone());
  };

  // Muestras de avenidas diagonales, con luminarias alternadas a ambos lados.
  for (const avenue of DIAGONAL_AVENUES) {
    for (let segment = 0; segment + 1 < avenue.length; segment++) {
      const [ax, az] = avenue[segment];
      const [bx, bz] = avenue[segment + 1];
      const length = Math.hypot(bx - ax, bz - az);
      const count = Math.max(1, Math.floor(length / 74));
      const yaw = Math.atan2(bz - az, bx - ax);
      const nx = -(bz - az) / (length || 1);
      const nz = (bx - ax) / (length || 1);
      for (let i = 0; i <= count; i++) {
        const t = (i + 0.5) / (count + 1);
        const x = THREE.MathUtils.lerp(ax, bx, t);
        const z = THREE.MathUtils.lerp(az, bz, t);
        addPole(x + nx * 11, z + nz * 11, yaw);
        addPole(x - nx * 11, z - nz * 11, yaw + Math.PI);
      }
    }
  }

  // Alumbrado de calles de Lima Norte, sin invadir la manzana del JATO.
  for (const z of [-565, -735, -820]) {
    for (const x of [-155, -5, 145, 285, 390]) {
      addPole(x, z, Math.PI / 2);
    }
  }

  const makeInstances = (name: string, geometry: THREE.BufferGeometry, material: THREE.Material, matrices: THREE.Matrix4[]) => {
    if (!matrices.length) return;
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
    mesh.name = name;
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    scene.add(mesh);
  };
  makeInstances('city-streetlight-poles', poleGeometry, metal, poleMatrices);
  makeInstances('city-streetlight-arms', armGeometry, metal, armMatrices);
  makeInstances('city-streetlight-lamps', lampGeometry, lamp, lampMatrices);

  // Postes de concreto y cables aéreos en el tejido residencial de SMP.
  const utilityPoleGeometry = new THREE.CylinderGeometry(0.16, 0.22, 9.4, 20);
  const utilityPoleMaterial = new THREE.MeshStandardMaterial({ color: 0x8b8174, roughness: 0.94 });
  const utilityPoles: THREE.Vector3[] = [];
  const poleX = [-125, 5, 135, 265, 395];
  const poleZ = [-575, -735, -825];
  for (const z of poleZ) {
    for (const x of poleX) {
      const y = groundHeightAt(x, z);
      dummy.position.set(x, y + 4.7, z);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      // Store world-space top positions; the poles are instanced in one batch below.
      utilityPoles.push(new THREE.Vector3(x, y + 9.25, z));
    }
  }
  const utilityMesh = new THREE.InstancedMesh(utilityPoleGeometry, utilityPoleMaterial, utilityPoles.length);
  utilityPoles.forEach((p, index) => {
    dummy.position.set(p.x, p.y - 4.55, p.z);
    dummy.updateMatrix();
    utilityMesh.setMatrixAt(index, dummy.matrix);
  });
  utilityMesh.name = 'smp-concrete-utility-poles';
  utilityMesh.instanceMatrix.needsUpdate = true;
  utilityMesh.castShadow = true;
  scene.add(utilityMesh);

  for (const z of poleZ) {
    const points = poleX.map((x) => new THREE.Vector3(x, groundHeightAt(x, z) + 9.15, z));
    const curve = new THREE.CatmullRomCurve3(points);
    const cable = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 64, 0.035, 5, false),
      new THREE.MeshStandardMaterial({ color: 0x242b30, roughness: 0.9 })
    );
    cable.name = 'smp-overhead-utility-cable';
    scene.add(cable);
  }
}


/** Equipamiento de azoteas: tanques de agua y unidades de ventilación. */
export function buildRooftopDetail(scene: THREE.Scene): void {
  const tanks: THREE.Matrix4[] = [];
  const tankBases: THREE.Matrix4[] = [];
  const acUnits: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();
  const tankGeometry = new THREE.CylinderGeometry(1.05, 1.05, 2.35, 20);
  const baseGeometry = new THREE.CylinderGeometry(1.12, 1.12, 0.16, 20);
  const acGeometry = new THREE.BoxGeometry(2.4, 1.25, 1.8);
  const tankMaterial = new THREE.MeshStandardMaterial({ color: 0xd8e0e4, roughness: 0.38, metalness: 0.24 });
  const baseMaterial = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.76, metalness: 0.52 });
  const acMaterial = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.64, metalness: 0.48 });

  LIMA_BUILDINGS.forEach((building, index) => {
    const roofY = (building.baseY ?? 0) + building.h;
    if (building.style === 'smp' || building.style === 'cerro' || building.style === 'colonial') {
      const x = building.x + (index % 2 === 0 ? -building.w * 0.22 : building.w * 0.22);
      const z = building.z + (index % 3 === 0 ? -building.d * 0.2 : building.d * 0.2);
      dummy.position.set(x, roofY + 1.25, z);
      dummy.rotation.set(0, (index % 4) * Math.PI / 2, 0);
      dummy.updateMatrix();
      tanks.push(dummy.matrix.clone());
      dummy.position.y = roofY + 0.08;
      dummy.updateMatrix();
      tankBases.push(dummy.matrix.clone());
    } else if (building.style === 'modern' || building.style === 'gamarra') {
      for (let unit = 0; unit < 2; unit++) {
        dummy.position.set(
          building.x + (unit === 0 ? -building.w * 0.2 : building.w * 0.2),
          roofY + 0.65,
          building.z - building.d * 0.18
        );
        dummy.rotation.set(0, (index % 2) * 0.12, 0);
        dummy.updateMatrix();
        acUnits.push(dummy.matrix.clone());
      }
    }
  });

  const addInstances = (name: string, geometry: THREE.BufferGeometry, material: THREE.Material, matrices: THREE.Matrix4[]) => {
    if (!matrices.length) return;
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
    mesh.name = name;
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    scene.add(mesh);
  };
  addInstances('city-rooftop-water-tanks', tankGeometry, tankMaterial, tanks);
  addInstances('city-rooftop-tank-bases', baseGeometry, baseMaterial, tankBases);
  addInstances('city-rooftop-hvac-units', acGeometry, acMaterial, acUnits);
}
