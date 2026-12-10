import * as THREE from 'three';

type AddCollider = (x: number, y: number, z: number, w: number, h: number, d: number, tag: string) => void;
type HeightAt = (x: number, z: number) => number;

export const ISLAND_CRATES: Array<[number, number]> = [
  [-722, -206], [-728, -258], [-766, -176], [-812, -204], [-806, -252], [-770, -268],
];
export const ISLAND_PEOPLE: Array<['citizen' | 'merchant', number, number]> = [
  ['merchant', -684, -206], ['merchant', -684, -228], ['merchant', -670, -206], ['citizen', -690, -232],
  ['citizen', -702, -246], ['citizen', -740, -176], ['citizen', -782, -180], ['citizen', -818, -232],
  ['citizen', -750, -272], ['citizen', -668, -214], ['citizen', -826, -214], ['merchant', -794, -262],
];

/** Pueblo de Isla Costa Verde: senderos, casas, comercios, naturaleza y mobiliario. */
export function buildIsland(scene: THREE.Scene, addCollider: AddCollider, heightAt: HeightAt) {
  let seed = 91;
  const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  const mat = (color: number, roughness = 0.9) => new THREE.MeshStandardMaterial({ color, roughness });
  const wood = mat(0x7a5736);
  const path = mat(0xcdb98d, 1);
  const glass = new THREE.MeshStandardMaterial({ color: 0x24455c, roughness: 0.15, metalness: 0.6 });
  const walls = [0xf2e6cf, 0x8ec5d6, 0xe9a27c, 0xf4d58d, 0xb7d3a8, 0xe7b6c4].map((c) => mat(c));
  const roofs = [0xa4442f, 0x2f5d73, 0x7a4a2b].map((c) => mat(c, 0.75));

  const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, ry = 0) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) =>
    mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z);

  // Senderos que siguen el relieve: anillo y entrada desde el muelle
  const ribbon = (points: Array<[number, number]>, width: number) => {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)));
    const samples = curve.getSpacedPoints(Math.ceil(curve.getLength() / 2));
    const verts: number[] = [];
    const index: number[] = [];
    samples.forEach((p, i) => {
      const next = samples[Math.min(samples.length - 1, i + 1)];
      const prev = samples[Math.max(0, i - 1)];
      const len = Math.hypot(next.x - prev.x, next.z - prev.z) || 1;
      const nx = (-(next.z - prev.z) / len) * width * 0.5;
      const nz = ((next.x - prev.x) / len) * width * 0.5;
      for (const side of [1, -1]) {
        const x = p.x + nx * side;
        const z = p.z + nz * side;
        verts.push(x, heightAt(x, z) + 0.14, z);
      }
      if (i) index.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1);
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    mesh(geometry, path, 0, 0, 0).material = new THREE.MeshStandardMaterial({ color: 0xcdb98d, roughness: 1, side: THREE.DoubleSide });
  };
  const ring: Array<[number, number]> = Array.from({ length: 25 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    return [-760 + Math.cos(a) * 58, -220 + Math.sin(a) * 42];
  });
  ribbon(ring, 5);
  ribbon([[-662, -220], [-682, -220], [-702, -220]], 6);

  /** Casa con zócalo, techo a dos aguas, puerta, ventanas y porche mirando al sendero. */
  const house = (x: number, z: number, face: number, n: number) => {
    const w = 8 + random() * 2.5;
    const d = 7 + random() * 1.5;
    const h = 3.6 + (n % 3 === 0 ? 2.8 : 0);
    const y = heightAt(x, z);
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = face;
    const part = (geometry: THREE.BufferGeometry, material: THREE.Material, px: number, py: number, pz: number) => {
      const m = new THREE.Mesh(geometry, material);
      m.position.set(px, py, pz);
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
    };
    part(new THREE.BoxGeometry(w + 0.3, 2.4, d + 0.3), mat(0x8b8376), 0, -0.8, 0);
    part(new THREE.BoxGeometry(w, h, d), walls[n % walls.length], 0, h / 2 + 0.3, 0);
    const gable = new THREE.CylinderGeometry(1, 1, w + 0.9, 3, 1).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2);
    gable.scale(1, 1.7, d * 0.66);
    part(gable, roofs[n % roofs.length], 0, h + 1.15, 0);
    part(new THREE.BoxGeometry(1.3, 2.3, 0.14), wood, 0, 1.45, d / 2 + 0.06);
    for (const side of [-1, 1]) {
      for (let floor = 0; floor < (h > 4 ? 2 : 1); floor++) {
        part(new THREE.BoxGeometry(1.6, 1.4, 0.1), mat(0xfaf5ea), side * w * 0.3, 2.2 + floor * 2.8, d / 2 + 0.04);
        part(new THREE.BoxGeometry(1.3, 1.1, 0.12), glass, side * w * 0.3, 2.2 + floor * 2.8, d / 2 + 0.08);
      }
    }
    part(new THREE.BoxGeometry(w * 0.7, 0.18, 2), roofs[(n + 1) % roofs.length], 0, 3.05, d / 2 + 1);
    for (const side of [-1, 1]) part(new THREE.BoxGeometry(0.16, 2.9, 0.16), wood, side * w * 0.32, 1.55, d / 2 + 1.85);
    scene.add(group);
    const turned = Math.abs(Math.sin(face)) > 0.7;
    addCollider(x, y + h / 2, z, turned ? d : w, h + 1, turned ? w : d, 'island_house');
  };
  const lots: Array<[number, number, number]> = [
    [-728, -168, 0], [-752, -196, 0], [-786, -198, 0], [-797, -222, Math.PI / 2], [-814, -268, Math.PI],
    [-748, -246, Math.PI], [-712, -268, 0], [-746, -160, Math.PI], [-798, -168, Math.PI],
    [-832, -196, Math.PI / 2], [-834, -246, Math.PI / 2], [-786, -278, 0], [-734, -282, 0], [-694, -254, -Math.PI / 2],
  ];
  lots.forEach(([x, z, face], n) => house(x, z, face, n));

  const label = (text: string, color: string) => {
    const canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = 80;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 384, 80);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 40px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 192, 42, 364);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide });
  };

  /** Puesto con mostrador, toldo y letrero. */
  const stall = (x: number, z: number, text: string, color: number, css: string) => {
    const y = heightAt(x, z);
    box(4.6, 1.1, 1.4, wood, x, y + 0.55, z);
    for (const dx of [-2.2, 2.2]) for (const dz of [-1.2, 1]) box(0.14, 3, 0.14, wood, x + dx, y + 1.5, z + dz);
    const awning = box(5.2, 0.14, 3.2, mat(color, 0.8), x, y + 3.05, z);
    awning.rotation.x = 0.16;
    mesh(new THREE.PlaneGeometry(4.4, 0.9), label(text, css), x, y + 3.65, z + 1.3);
    for (let i = 0; i < 7; i++) {
      mesh(new THREE.IcosahedronGeometry(0.22, 1), mat([0xf97316, 0x84cc16, 0xef4444][i % 3], 0.6), x - 1.8 + i * 0.6, y + 1.3, z);
    }
    addCollider(x, y + 0.6, z, 4.8, 1.3, 1.6, 'island_stall');
  };
  stall(-684, -209, 'CEVICHERÍA EL MUELLE', 0x0ea5e9, '#075985');
  stall(-684, -231, 'ANTICUCHOS', 0xef4444, '#991b1b');
  stall(-670, -209, 'JUGOS Y RASPADILLA', 0xfacc15, '#854d0e');
  stall(-794, -264, 'ARTESANÍAS', 0xa855f7, '#581c87');
  stall(-708, -246, 'MINIMARKET PLAYA', 0x0f766e, '#134e4a');
  stall(-710, -222, 'PESCADERÍA', 0x0284c7, '#0c4a6e');

  // Productos reconocibles a simple vista para que cada puesto tenga identidad.
  // Estos elementos son decorativos y no añaden colisiones ni puertas al poblado.
  const displayGoods = (x: number, z: number, colors: number[], shape: 'round' | 'box') => {
    const y = heightAt(x, z);
    colors.forEach((color, i) => {
      const geometry = shape === 'round'
        ? new THREE.SphereGeometry(0.24, 10, 8)
        : new THREE.BoxGeometry(0.34, 0.34, 0.34);
      const item = mesh(geometry, mat(color, 0.72), x - 1.25 + (i % 4) * 0.82, y + 1.28, z + 0.05);
      item.castShadow = false;
    });
  };
  displayGoods(-708, -246, [0xfacc15, 0x22c55e, 0xef4444, 0xf97316, 0x84cc16, 0xeab308], 'box');
  displayGoods(-710, -222, [0x60a5fa, 0x38bdf8, 0x93c5fd, 0x1d4ed8, 0x67e8f9, 0x0ea5e9], 'round');

  // Palmeras, arbustos y rocas
  const trunk = mat(0x8a6a45);
  const leaf = new THREE.MeshStandardMaterial({ color: 0x3f7d46, roughness: 0.85, side: THREE.DoubleSide });
  const frond = new THREE.ConeGeometry(0.7, 3.8, 4).rotateZ(-Math.PI / 2).translate(1.7, 0, 0);
  frond.scale(1, 0.16, 1);
  for (let i = 0; i < 46; i++) {
    const a = random() * Math.PI * 2;
    const r = 0.72 + random() * 0.55;
    const x = -760 + Math.cos(a) * 78 * r;
    const z = -220 + Math.sin(a) * 55 * r;
    if (lots.some(([lx, lz]) => Math.hypot(x - lx, z - lz) < 9) || (x > -705 && Math.abs(z + 220) < 8)) continue;
    const y = heightAt(x, z);
    const h = 4 + random() * 2.5;
    mesh(new THREE.CylinderGeometry(0.16, 0.3, h, 20), trunk, x, y + h / 2, z);
    for (let k = 0; k < 6; k++) {
      const m = mesh(frond, leaf, x, y + h, z, (k / 6) * Math.PI * 2 + i);
      m.rotation.z = -0.28;
    }
  }
  const scatter = (geometry: THREE.BufferGeometry, material: THREE.Material, count: number, lift: number) => {
    const instances = new THREE.InstancedMesh(geometry, material, count);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const a = random() * Math.PI * 2;
      const r = Math.sqrt(random()) * 0.97;
      const x = -760 + Math.cos(a) * 94 * r;
      const z = -220 + Math.sin(a) * 62 * r;
      const s = lots.some(([lx, lz]) => Math.hypot(x - lx, z - lz) < 8) ? 0 : 0.5 + random() * 0.9;
      dummy.position.set(x, heightAt(x, z) + lift * s, z);
      dummy.scale.setScalar(s);
      dummy.rotation.set(0, a, 0);
      dummy.updateMatrix();
      instances.setMatrixAt(i, dummy.matrix);
    }
    instances.computeBoundingSphere();
    instances.castShadow = true;
    scene.add(instances);
  };
  scatter(new THREE.IcosahedronGeometry(0.8, 1), mat(0x4f7f45), 220, 0.4);
  scatter(new THREE.DodecahedronGeometry(0.7), mat(0x7d756a), 90, 0.2);
  scatter(new THREE.IcosahedronGeometry(0.2, 0), mat(0xf472b6, 0.7), 260, 0.35);

  // Faroles y bancas junto al sendero
  const lamp = new THREE.MeshStandardMaterial({ color: 0xfff1c2, emissive: 0xffc46b, emissiveIntensity: 1.4 });
  ring.filter((_, i) => i % 2 === 0).forEach(([x, z], i) => {
    const px = -760 + (x + 760) * 1.08;
    const pz = -220 + (z + 220) * 1.1;
    const y = heightAt(px, pz);
    box(0.16, 3.4, 0.16, wood, px, y + 1.7, pz);
    box(0.45, 0.45, 0.45, lamp, px, y + 3.5, pz);
    if (i % 3 === 0) {
      box(2.2, 0.16, 0.6, wood, px + 2, y + 0.55, pz);
      box(2.2, 0.55, 0.12, wood, px + 2, y + 0.95, pz - 0.3);
    }
  });
}
