import * as THREE from 'three';
import { buildShopFront, type ShopTheme } from './mallShops';

type AddCollider = (x: number, y: number, z: number, w: number, h: number, d: number, tag: string) => void;

/** Gran Mall Nueva Lima: centro comercial caminable de una planta, con cuatro accesos. */
export const MALL = { x: -197.5, z: -790, w: 96, d: 84, h: 11 };

/** Locales funcionales del mall: al pararse en el marcador y pulsar E se abre el vestidor de esa tienda. */
export type MallShopKind = 'barrio' | 'urbano' | 'elegante' | 'barberia' | 'tatuajes' | 'gimnasio';
export interface MallShopPoint { x: number; z: number; shop: MallShopKind; name: string }
export const MALL_SHOP_POINTS: MallShopPoint[] = [];
// índice de local (en orden de construcción) → tienda funcional
const FUNCTIONAL: Record<number, { shop: MallShopKind; name: string; sub: string; bg: string }> = {
  1: { shop: 'barrio', name: 'TIENDA DOÑA MARI', sub: 'ROPA BÁSICA', bg: '#92400e' },
  3: { shop: 'urbano', name: 'URBAN LIMA SPORT', sub: 'STREETWEAR', bg: '#1d4ed8' },
  6: { shop: 'elegante', name: 'ELEGANTE MIRAFLORES', sub: 'SASTRERÍA Y LUJO', bg: '#111827' },
  9: { shop: 'barberia', name: 'BARBERÍA EL FARO', sub: 'CORTES Y BARBA', bg: '#0f766e' },
  10: { shop: 'tatuajes', name: 'TATTOO INTI', sub: 'ESTUDIO DE TATUAJES', bg: '#581c87' },
  13: { shop: 'gimnasio', name: 'GIMNASIO IRON LIMA', sub: 'PESAS Y CARDIO', bg: '#b91c1c' },
};

const SHOPS = [
  ['MODA LIMA', '#be185d'], ['TECNO PERÚ', '#1d4ed8'], ['CALZADOS INTI', '#b45309'], ['CAFÉ MACHU', '#78350f'],
  ['CINE NUEVA LIMA', '#7f1d1d'], ['JUGUETERÍA PACHAMAMA', '#15803d'], ['FARMACIA SALUD', '#0f766e'], ['LIBRERÍA AMAUTA', '#6d28d9'],
  ['JOYERÍA ORO INCA', '#a16207'], ['DEPORTES ANDINO', '#0369a1'], ['HELADERÍA SOL', '#db2777'], ['POLLERÍA BRASA REAL', '#c2410c'],
];

function label(text: string, bg: string, w = 512, h = 112): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(0, 0, w, 10);
  g.fillStyle = '#fff';
  g.font = 'bold 44px sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 4, w - 30);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function themeFor(name: string): ShopTheme {
  const n = name.toUpperCase();
  const t: Array<[string, ShopTheme]> = [['ELEGANTE', 'elegante'], ['URBAN', 'deportiva'], ['DOÑA', 'ropa'], ['MODA', 'ropa'], ['TECNO', 'tecno'], ['CALZADO', 'calzado'], ['CAFÉ', 'cafe'], ['CINE', 'cine'], ['JUGUET', 'juguetes'], ['FARMACIA', 'farmacia'], ['LIBRER', 'libros'], ['JOYER', 'joyeria'], ['DEPORTES', 'deportes'], ['HELADER', 'helado'], ['POLLER', 'polleria'], ['BARBER', 'barberia'], ['TATTOO', 'tatuajes'], ['GIMNASIO', 'gimnasio']];
  return t.find(([k]) => n.includes(k))?.[1] ?? 'ropa';
}

export function buildMall(scene: THREE.Scene, addCollider: AddCollider): void {
  MALL_SHOP_POINTS.length = 0;
  const { x: cx, z: cz, w: W, d: D, h: H } = MALL;
  const group = new THREE.Group();
  group.name = 'gran-mall-nueva-lima';
  group.position.set(cx, 0, cz);
  scene.add(group);

  const concrete = new THREE.MeshStandardMaterial({ color: 0xe5e0d6, roughness: 0.85 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x3b3f46, roughness: 0.7 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x9ccbe0, roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.45 });
  const warm = new THREE.MeshBasicMaterial({ color: 0xfff4d6 });

  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, shadow = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = shadow; m.receiveShadow = true;
    group.add(m);
    return m;
  };
  /** Caja local con colisión (coordenadas locales al centro del mall). */
  const solid = (x: number, z: number, w: number, d: number, h: number, mat: THREE.Material, tag = 'mall_wall') => {
    add(new THREE.BoxGeometry(w, h, d), mat, x, h / 2, z);
    addCollider(cx + x, h / 2, cz + z, w, h, d, tag);
  };

  // Piso pulido con damero suave
  const fc = document.createElement('canvas');
  fc.width = fc.height = 128;
  const fg = fc.getContext('2d')!;
  fg.fillStyle = '#d8d3c8'; fg.fillRect(0, 0, 128, 128);
  fg.fillStyle = '#c9c3b6'; fg.fillRect(0, 0, 64, 64); fg.fillRect(64, 64, 64, 64);
  const floorTex = new THREE.CanvasTexture(fc);
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(W / 5, D / 5);
  floorTex.colorSpace = THREE.SRGBColorSpace;
  const floor = add(new THREE.BoxGeometry(W, 0.16, D), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.45 }), 0, 0.09, 0, false);
  floor.receiveShadow = true;

  // Techo + paneles luminosos (claraboyas)
  add(new THREE.BoxGeometry(W + 2.4, 0.6, D + 2.4), concrete, 0, H + 0.3, 0);
  const strips: Array<[number, number, number, number]> = [];
  for (let i = -3; i <= 3; i++) strips.push([i * 12, 0, 3.2, D - 18]);
  for (const [sx, sz, sw, sd] of strips) add(new THREE.BoxGeometry(sw, 0.1, sd), warm, sx, H - 0.08, sz, false);
  add(new THREE.BoxGeometry(W - 1, 0.3, D - 1), new THREE.MeshStandardMaterial({ color: 0xbfb9ad, roughness: 0.9 }), 0, H - 0.3, 0, false);
  for (const [sx, sz, sw, sd] of strips) add(new THREE.BoxGeometry(sw, 0.1, sd), warm, sx, H - 0.5, sz, false);

  // Muros exteriores con cuatro accesos de 12 m
  const GAP = 6;
  const wallT = 1;
  const wallBand = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.7 });
  const northSouth = (z: number) => {
    const len = W / 2 - GAP;
    for (const s of [-1, 1]) {
      const x = s * (GAP + len / 2);
      solid(x, z, len, wallT, H, concrete);
      add(new THREE.BoxGeometry(len, 1.2, wallT + 0.2), wallBand, x, H - 1.6, z, false);
      // ventanales
      for (let k = 0; k < Math.floor(len / 8); k++) {
        const wx = s * (GAP + 4 + k * 8);
        const pane = add(new THREE.BoxGeometry(5.6, 3.6, 0.2), glassMat, wx, 4.4, z + (z > 0 ? 0.62 : -0.62), false);
        pane.castShadow = false;
      }
    }
  };
  const eastWest = (x: number) => {
    const len = D / 2 - GAP;
    for (const s of [-1, 1]) {
      const z = s * (GAP + len / 2);
      solid(x, z, wallT, len, H, concrete);
      add(new THREE.BoxGeometry(wallT + 0.2, 1.2, len), wallBand, x, H - 1.6, z, false);
      for (let k = 0; k < Math.floor(len / 8); k++) {
        const wz = s * (GAP + 4 + k * 8);
        add(new THREE.BoxGeometry(0.2, 3.6, 5.6), glassMat, x + (x > 0 ? 0.62 : -0.62), 4.4, wz, false);
      }
    }
  };
  northSouth(-D / 2);
  northSouth(D / 2);
  eastWest(-W / 2);
  eastWest(W / 2);
  // Dinteles y marquesinas sobre los accesos
  const entrances: Array<[number, number, number, number]> = [
    [0, -D / 2, 0, -1], [0, D / 2, 0, 1], [-W / 2, 0, -1, 0], [W / 2, 0, 1, 0],
  ];
  const mainSign = label('GRAN MALL NUEVA LIMA', '#0f766e', 1024, 160);
  entrances.forEach(([ex, ez, nx, nz], i) => {
    const along = nx === 0;
    add(new THREE.BoxGeometry(along ? GAP * 2 + 2 : 7, 1.6, along ? 7 : GAP * 2 + 2), dark, ex + nx * 3, 8.2, ez + nz * 3);
    // marquesina frontal
    add(new THREE.BoxGeometry(along ? GAP * 2 + 4 : 8, 0.4, along ? 8 : GAP * 2 + 4), concrete, ex + nx * 3.5, 6.4, ez + nz * 3.5);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(GAP * 2 + 2, 1.9), new THREE.MeshBasicMaterial({ map: mainSign, side: THREE.DoubleSide }));
    sign.position.set(ex + nx * 6.55, 9.6, ez + nz * 6.55);
    sign.rotation.y = along ? 0 : Math.PI / 2;
    group.add(sign);
    for (const s of [-1, 1]) {
      const px = along ? ex + s * (GAP + 0.2) + nx * 6.5 : ex + nx * 6.5;
      const pz = along ? ez + nz * 6.5 : ez + s * (GAP + 0.2) + nz * 6.5;
      add(new THREE.CylinderGeometry(0.4, 0.4, 6.4, 20), concrete, px, 3.2, pz);
    }
    void i;
  });

  // Corredores comerciales: dos franjas de tiendas por lado, con pasillo hacia cada acceso
  const FRONT_X = W / 2 - 11;
  const FRONT_Z = D / 2 - 11;
  const AISLE = 8;
  let shopIndex = 0;
  const storefront = (x: number, z: number, w: number, d: number, faceX: number, faceZ: number) => {
    solid(x, z, w, d, 6.2, new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.8 }), 'mall_shop');
    const idx = shopIndex++;
    const fn = FUNCTIONAL[idx];
    const [name, bg] = fn ? [fn.name, fn.bg] : SHOPS[idx % SHOPS.length];
    const len = Math.max(w, d);
    const alongX = w >= d;
    if (fn) {
      // marcador de acceso 2.4 m frente a la vitrina (en coordenadas del mundo)
      const px = alongX ? x : x + faceX * (w / 2 + 2.4);
      const pz = alongX ? z + faceZ * (d / 2 + 2.4) : z;
      MALL_SHOP_POINTS.push({ x: cx + px, z: cz + pz, shop: fn.shop, name: fn.name });
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.35, 32), new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(px, 0.06, pz); group.add(ring);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(1.0, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(fn.bg), side: THREE.DoubleSide, transparent: true, opacity: 0.55 }));
      disc.rotation.x = -Math.PI / 2; disc.position.set(px, 0.055, pz); group.add(disc);
      const tag = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.9), new THREE.MeshBasicMaterial({ map: label(fn.sub + ' · [E]', fn.bg, 512, 100), side: THREE.DoubleSide }));
      tag.position.set(px, 3.2, pz);
      tag.rotation.y = alongX ? (faceZ > 0 ? 0 : Math.PI) : (faceX > 0 ? Math.PI / 2 : -Math.PI / 2);
      group.add(tag);
    }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(len - 2, 14), 1.5), new THREE.MeshBasicMaterial({ map: label(name, bg), side: THREE.DoubleSide }));
    sign.position.set(x + faceX * (d / 2 + 0.22) * (alongX ? 0 : 1), 5.1, z + faceZ * (d / 2 + 0.22) * (alongX ? 1 : 0));
    if (!alongX) sign.position.x = x + faceX * (w / 2 + 0.22);
    sign.rotation.y = alongX ? (faceZ > 0 ? 0 : Math.PI) : (faceX > 0 ? Math.PI / 2 : -Math.PI / 2);
    group.add(sign);
    // fachada detallada: pilastras, toldo, vitrinas con utilería, puerta de vidrio
    const front = new THREE.Group();
    const ry = alongX ? (faceZ > 0 ? 0 : Math.PI) : (faceX > 0 ? Math.PI / 2 : -Math.PI / 2);
    front.position.set(alongX ? x : x + faceX * (w / 2), 0, alongX ? z + faceZ * (d / 2) : z);
    front.rotation.y = ry;
    group.add(front);
    const prot = buildShopFront(front, { len, theme: themeFor(name), accent: bg, variant: idx });
    const cs = Math.cos(ry), sn = Math.sin(ry);
    for (const p of prot) {
      const wx = front.position.x + p.x * cs + p.z * sn;
      const wz = front.position.z - p.x * sn + p.z * cs;
      addCollider(cx + wx, 1.6, cz + wz, alongX ? p.w : p.d, 3.2, alongX ? p.d : p.w, 'mall_shop');
    }
  };
  // frentes norte y sur (tiendas a lo largo de X)
  for (const s of [-1, 1]) {
    const zf = s * FRONT_Z;
    const a = -FRONT_X, b = -AISLE;
    const mid1 = (a + b) / 2, len = b - a;
    storefront(mid1 - len / 4, zf, len / 2 - 0.2, 1, 0, -s);
    storefront(mid1 + len / 4, zf, len / 2 - 0.2, 1, 0, -s);
    storefront(-mid1 - len / 4, zf, len / 2 - 0.2, 1, 0, -s);
    storefront(-mid1 + len / 4, zf, len / 2 - 0.2, 1, 0, -s);
    // fondos de las tiendas (relleno detrás hasta el muro exterior)
    solid(mid1, s * (D / 2 - 5.5), len, 11, 6.2, concrete, 'mall_shop_back');
    solid(-mid1, s * (D / 2 - 5.5), len, 11, 6.2, concrete, 'mall_shop_back');
    // paredes laterales del pasillo de acceso
    for (const t of [-1, 1]) solid(t * AISLE, s * (D / 2 - 5.5), 0.8, 11, 6.2, concrete, 'mall_aisle');
  }
  // frentes este y oeste (tiendas a lo largo de Z)
  for (const s of [-1, 1]) {
    const xf = s * FRONT_X;
    const a = -FRONT_Z, b = -AISLE;
    const mid1 = (a + b) / 2, len = b - a;
    storefront(xf, mid1 - len / 4, 1, len / 2 - 0.2, -s, 0);
    storefront(xf, mid1 + len / 4, 1, len / 2 - 0.2, -s, 0);
    storefront(xf, -mid1 - len / 4, 1, len / 2 - 0.2, -s, 0);
    storefront(xf, -mid1 + len / 4, 1, len / 2 - 0.2, -s, 0);
    solid(s * (W / 2 - 5.5), mid1, 11, len, 6.2, concrete, 'mall_shop_back');
    solid(s * (W / 2 - 5.5), -mid1, 11, len, 6.2, concrete, 'mall_shop_back');
    for (const t of [-1, 1]) solid(s * (W / 2 - 5.5), t * AISLE, 11, 0.8, 6.2, concrete, 'mall_aisle');
  }
  // Techo bajo de tiendas (cierra el volumen visualmente)
  add(new THREE.BoxGeometry(W - 2, 0.4, D - 2), concrete, 0, 6.3, 0, false).visible = false;

  // Atrio central: fuente, quioscos, jardineras, bancas y patio de comidas
  const water = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0c4a6e, emissiveIntensity: 0.6, roughness: 0.1, metalness: 0.2 });
  add(new THREE.CylinderGeometry(6.2, 6.6, 0.9, 32), concrete, 0, 0.5, 0);
  add(new THREE.CylinderGeometry(5.5, 5.5, 0.92, 32), water, 0, 0.52, 0, false);
  add(new THREE.CylinderGeometry(0.6, 0.9, 3.2, 20), concrete, 0, 2, 0);
  add(new THREE.CylinderGeometry(2.1, 0.6, 0.5, 24), water, 0, 3.7, 0, false);
  addCollider(cx, 0.6, cz, 13, 1.2, 13, 'mall_fountain');
  const kioskMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.6 });
  [[-22, -14], [22, 14], [-22, 14], [22, -14]].forEach(([kx, kz], i) => {
    solid(kx, kz, 4.4, 3, 2.6, kioskMat, 'mall_kiosk');
    const roofK = add(new THREE.BoxGeometry(5.2, 0.3, 3.8), dark, kx, 3.2, kz);
    void roofK;
    for (const px of [-2.2, 2.2]) add(new THREE.CylinderGeometry(0.1, 0.1, 3.2, 12), dark, kx + px, 1.6, kz + 1.6);
    const ks = new THREE.Mesh(new THREE.PlaneGeometry(4, 0.6), new THREE.MeshBasicMaterial({ map: label(['SNACKS', 'CELULARES', 'CAFÉ', 'REGALOS'][i], '#7c2d12', 256, 56), side: THREE.DoubleSide }));
    ks.position.set(kx, 2.9, kz + 1.56);
    group.add(ks);
  });
  const plantMat = new THREE.MeshStandardMaterial({ color: 0x2f6f3a, roughness: 0.9 });
  for (const [px, pz] of [[-30, -22], [30, 22], [-30, 22], [30, -22], [0, -24], [0, 24], [-12, 0], [12, 0]]) {
    add(new THREE.CylinderGeometry(1.1, 1.0, 0.9, 20), concrete, px, 0.5, pz);
    add(new THREE.SphereGeometry(1.15, 20, 16), plantMat, px, 1.7, pz);
    addCollider(cx + px, 0.8, cz + pz, 2.2, 1.6, 2.2, 'mall_planter');
  }
  const wood = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.7 });
  for (const [bx, bz, rot] of [[-10, -8, 0], [10, 8, 0], [-10, 8, 0], [10, -8, 0], [0, -16, 0], [0, 16, 0]] as Array<[number, number, number]>) {
    const bench = add(new THREE.BoxGeometry(3.2, 0.25, 0.9), wood, bx, 0.55, bz);
    bench.rotation.y = rot;
    add(new THREE.BoxGeometry(3.2, 0.9, 0.12), wood, bx, 0.95, bz - 0.4);
    add(new THREE.BoxGeometry(0.2, 0.5, 0.7), dark, bx - 1.4, 0.3, bz);
    add(new THREE.BoxGeometry(0.2, 0.5, 0.7), dark, bx + 1.4, 0.3, bz);
  }
  // Patio de comidas (mesas redondas con sillas) en el sector oeste
  for (let i = 0; i < 6; i++) {
    const tx = -30 + (i % 3) * 7, tz = -3 + Math.floor(i / 3) * 7;
    add(new THREE.CylinderGeometry(1.1, 1.1, 0.12, 20), concrete, tx, 1.05, tz);
    add(new THREE.CylinderGeometry(0.14, 0.14, 1, 12), dark, tx, 0.55, tz);
    for (let k = 0; k < 4; k++) {
      const ang = (k / 4) * Math.PI * 2 + 0.4;
      add(new THREE.BoxGeometry(0.5, 0.5, 0.5), kioskMat, tx + Math.cos(ang) * 1.6, 0.3, tz + Math.sin(ang) * 1.6);
    }
    addCollider(cx + tx, 0.6, cz + tz, 1.8, 1.2, 1.8, 'mall_table');
  }
  // Pilares redondos en el atrio
  for (const [px, pz] of [[-36, -30], [36, -30], [-36, 30], [36, 30], [-18, -30], [18, -30], [-18, 30], [18, 30]]) {
    add(new THREE.CylinderGeometry(0.7, 0.7, H, 24), concrete, px, H / 2, pz);
    addCollider(cx + px, H / 2, cz + pz, 1.4, H, 1.4, 'mall_pillar');
  }

  // Luz interior cálida (barata: sin sombras)
  for (const [lx, lz] of [[-22, 0], [22, 0]]) {
    const l = new THREE.PointLight(0xffe2b0, 18, 60, 1.6);
    l.position.set(lx, 8, lz);
    group.add(l);
  }
  // Rótulo en la azotea
  const roofSign = new THREE.Mesh(new THREE.PlaneGeometry(40, 5), new THREE.MeshBasicMaterial({ map: label('GRAN MALL NUEVA LIMA', '#be185d', 1024, 128), side: THREE.DoubleSide }));
  roofSign.position.set(0, H + 3.6, D / 2 + 0.3);
  group.add(roofSign);
  const roofSign2 = roofSign.clone();
  roofSign2.position.set(0, H + 3.6, -D / 2 - 0.3);
  group.add(roofSign2);
}
