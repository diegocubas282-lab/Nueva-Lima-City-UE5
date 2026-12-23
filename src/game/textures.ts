import * as THREE from 'three';


/**
 * Adds deterministic, tile-safe micro wear to procedural albedo maps.
 * Keeps the authored color layout intact while breaking up the clean,
 * computer-generated look with subtle mineral flecks and surface variation.
 */
function applySurfaceFinish(texture: THREE.CanvasTexture, intensity: number, seed: number) {
  const canvas = texture.image as HTMLCanvasElement;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let state = seed >>> 0;
  const random = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
  const count = Math.max(90, Math.floor((canvas.width * canvas.height) / 150));
  ctx.save();
  for (let i = 0; i < count; i++) {
    const x = random() * canvas.width;
    const y = random() * canvas.height;
    const size = 0.45 + random() * (canvas.width > 512 ? 1.7 : 1.1);
    const light = random() > 0.53;
    const alpha = intensity * (0.12 + random() * 0.34);
    ctx.fillStyle = light
      ? `rgba(235, 226, 210, ${alpha})`
      : `rgba(12, 17, 24, ${alpha})`;
    ctx.fillRect(x, y, size, size * (0.7 + random() * 1.5));
  }

  // Very fine, irregular abrasion marks; short enough to remain unobtrusive.
  ctx.lineCap = 'round';
  for (let i = 0; i < Math.max(18, Math.floor(count / 90)); i++) {
    const x = random() * canvas.width;
    const y = random() * canvas.height;
    ctx.strokeStyle = `rgba(10, 14, 20, ${intensity * (0.08 + random() * 0.16)})`;
    ctx.lineWidth = 0.35 + random() * 0.65;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (random() - 0.5) * 9, y + (random() - 0.5) * 5);
    ctx.stroke();
  }
  ctx.restore();
  texture.needsUpdate = true;
}

export interface ProceduralTextures {
  road: THREE.CanvasTexture;
  roadRoughness: THREE.CanvasTexture;
  roadNormal: THREE.DataTexture;
  concrete: THREE.CanvasTexture;
  concreteNormal: THREE.DataTexture;
  concreteRoughness: THREE.CanvasTexture;
  cerroSoil: THREE.CanvasTexture;
  cerroSoilNormal: THREE.DataTexture;
  modernBuilding: THREE.CanvasTexture;
  colonialBuilding: THREE.CanvasTexture;
  cerroBrick: THREE.CanvasTexture;
  brickNormal: THREE.DataTexture;
  smpBuilding: THREE.CanvasTexture;
  gamarraBuilding: THREE.CanvasTexture;
  portContainer: THREE.CanvasTexture;
  grass: THREE.CanvasTexture;
  ocean: THREE.CanvasTexture;
  sky: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  sunDisc: THREE.CanvasTexture;
}

/**
 * Converts a scalar height buffer (0..255) into a linear Tangent-Space Normal Map
 * for crisp PBR micro-relief on asphalt, concrete, brick, and cerro soil.
 */
function buildNormalMapFromHeight(
  heights: Float32Array,
  size: number,
  strength: number,
  aniso: number
): THREE.DataTexture {
  // Suaviza el relieve: el ruido por píxel producía destellos blancos al alejarse
  const soft = new Float32Array(heights.length);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sum = 0;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        sum += heights[((y + oy + size) % size) * size + ((x + ox + size) % size)];
      }
      soft[y * size + x] = sum / 9;
    }
  }
  heights = soft;
  strength *= 0.7;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const dX = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dY = (heights[yp * size + x] - heights[ym * size + x]) * strength;
      const nx = -dX;
      const ny = -dY;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = aniso;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  const aniso = Math.max(1, Math.min(16, maxAnisotropy));

  // 1. Lima 2026 Asphalt Road + Roughness + Normal Map (512 px = ~12m lane tile)
  const roadCanvas = document.createElement('canvas');
  roadCanvas.width = 1024;
  roadCanvas.height = 1024;
  const rCtx = roadCanvas.getContext('2d')!;
  rCtx.scale(2, 2);
  rCtx.fillStyle = '#353638';
  rCtx.fillRect(0, 0, 512, 512);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 1024;
  roughCanvas.height = 1024;
  const rgCtx = roughCanvas.getContext('2d')!;
  rgCtx.scale(2, 2);
  rgCtx.fillStyle = '#e4e4e4';
  rgCtx.fillRect(0, 0, 512, 512);

  const roadHeights = new Float32Array(256 * 256);
  for (let i = 0; i < 256 * 256; i++) {
    roadHeights[i] = (Math.random() - 0.5) * 0.4;
  }

  // Asphalt aggregate should read as a fine surface, not white pixel noise at gameplay distance.
  for (let i = 0; i < 7200; i++) {
    const v = 26 + Math.floor(Math.random() * 24);
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    rCtx.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
    rCtx.fillRect(x, y, 1.35, 1.35);
  }

  // Asphalt patches & subtle aggregate cracks
  for (const [px, py, pw, ph] of [[64, 90, 86, 68], [340, 290, 96, 82]]) {
    const g = rCtx.createRadialGradient(px + pw / 2, py + ph / 2, 4, px + pw / 2, py + ph / 2, Math.max(pw, ph) * 0.8);
    g.addColorStop(0, 'rgba(18, 20, 26, 0.26)');
    g.addColorStop(1, 'rgba(18, 20, 26, 0)');
    rCtx.fillStyle = g;
    rCtx.fillRect(px - 40, py - 40, pw + 80, ph + 80);
  }

  const trackGrad1 = rgCtx.createLinearGradient(85, 0, 175, 0);
  trackGrad1.addColorStop(0, '#e4e4e4');
  trackGrad1.addColorStop(0.5, '#d6d6d6');
  trackGrad1.addColorStop(1, '#e4e4e4');
  rgCtx.fillStyle = trackGrad1;
  rgCtx.fillRect(85, 0, 90, 512);

  const trackGrad2 = rgCtx.createLinearGradient(335, 0, 425, 0);
  trackGrad2.addColorStop(0, '#e4e4e4');
  trackGrad2.addColorStop(0.5, '#d6d6d6');
  trackGrad2.addColorStop(1, '#e4e4e4');
  rgCtx.fillStyle = trackGrad2;
  rgCtx.fillRect(335, 0, 90, 512);

  // Double dashed yellow Lima center lines (weathered)
  rCtx.fillStyle = '#d4a116';
  for (let y = 14; y < 512; y += 64) {
    rCtx.fillRect(245, y, 5, 34);
    rCtx.fillRect(262, y, 5, 34);
  }
  rCtx.fillStyle = 'rgba(241, 245, 249, 0.45)';
  rCtx.fillRect(16, 0, 6, 512);
  rCtx.fillRect(490, 0, 6, 512);

  // Fine road wear: hairline cracks, repaired seams and faint tyre scuffs.
  rCtx.save();
  rCtx.lineCap = 'round';
  for (let i = 0; i < 34; i++) {
    const sx = 18 + Math.random() * 476;
    const sy = Math.random() * 512;
    rCtx.beginPath();
    rCtx.moveTo(sx, sy);
    let cx = sx;
    let cy = sy;
    const segments = 2 + Math.floor(Math.random() * 4);
    for (let j = 0; j < segments; j++) {
      cx += (Math.random() - 0.5) * 26;
      cy += 5 + Math.random() * 20;
      rCtx.lineTo(cx, cy);
    }
    rCtx.strokeStyle = 'rgba(8, 11, 16, 0.34)';
    rCtx.lineWidth = 0.7 + Math.random() * 1.2;
    rCtx.stroke();
  }
  for (let i = 0; i < 16; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const radius = 8 + Math.random() * 22;
    const stain = rCtx.createRadialGradient(x, y, 1, x, y, radius);
    stain.addColorStop(0, 'rgba(9, 13, 20, 0.16)');
    stain.addColorStop(1, 'rgba(9, 13, 20, 0)');
    rCtx.fillStyle = stain;
    rCtx.beginPath();
    rCtx.ellipse(x, y, radius * 1.7, radius * 0.55, Math.random() * Math.PI, 0, Math.PI * 2);
    rCtx.fill();
  }
  rCtx.restore();

  const road = new THREE.CanvasTexture(roadCanvas);
  road.colorSpace = THREE.SRGBColorSpace;
  road.wrapS = THREE.RepeatWrapping;
  road.wrapT = THREE.RepeatWrapping;
  road.anisotropy = aniso;

  const roadRoughness = new THREE.CanvasTexture(roughCanvas);
  roadRoughness.wrapS = THREE.RepeatWrapping;
  roadRoughness.wrapT = THREE.RepeatWrapping;
  roadRoughness.anisotropy = aniso;

  const roadNormal = buildNormalMapFromHeight(roadHeights, 256, 1.35, aniso);

  // 1b. Architectural Concrete + Normal + Roughness (AO joints in edges/seams)
  const concCanvas = document.createElement('canvas');
  concCanvas.width = 1024;
  concCanvas.height = 1024;
  const ccCtx = concCanvas.getContext('2d')!;
  ccCtx.scale(4, 4);
  ccCtx.fillStyle = '#737c88';
  ccCtx.fillRect(0, 0, 256, 256);

  const concRoughCanvas = document.createElement('canvas');
  concRoughCanvas.width = 1024;
  concRoughCanvas.height = 1024;
  const crCtx = concRoughCanvas.getContext('2d')!;
  crCtx.scale(4, 4);
  crCtx.fillStyle = '#d4d4d4';
  crCtx.fillRect(0, 0, 256, 256);

  const concHeights = new Float32Array(256 * 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const seam = x % 128 < 3 || y % 128 < 3;
      concHeights[y * 256 + x] = seam ? -0.6 : (Math.random() - 0.5) * 0.25;
      if (!seam && Math.random() > 0.65) {
        const shade = 104 + Math.floor(Math.random() * 26);
        ccCtx.fillStyle = `rgb(${shade},${shade + 4},${shade + 9})`;
        ccCtx.fillRect(x, y, 2, 2);
      }
    }
  }
  // Subtle AO panel joints
  ccCtx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  ccCtx.fillRect(0, 0, 256, 4);
  ccCtx.fillRect(0, 126, 256, 4);
  ccCtx.fillRect(0, 0, 4, 256);
  ccCtx.fillRect(126, 0, 4, 256);

  const concrete = new THREE.CanvasTexture(concCanvas);
  concrete.colorSpace = THREE.SRGBColorSpace;
  concrete.wrapS = THREE.RepeatWrapping;
  concrete.wrapT = THREE.RepeatWrapping;
  concrete.anisotropy = aniso;

  const concreteRoughness = new THREE.CanvasTexture(concRoughCanvas);
  concreteRoughness.wrapS = THREE.RepeatWrapping;
  concreteRoughness.wrapT = THREE.RepeatWrapping;
  concreteRoughness.anisotropy = aniso;

  const concreteNormal = buildNormalMapFromHeight(concHeights, 256, 1.4, aniso);

  // 1c. Cerro Dry Soil & Coastal Cliff Rock (World-Aligned Anti-Stretching)
  // Tierra/roca de acantilado: ruido de valor tileable en 3 octavas + estratos, sin ruido por píxel.
  const SOIL = 256;
  const soilCanvas = document.createElement('canvas');
  soilCanvas.width = SOIL;
  soilCanvas.height = SOIL;
  const soCtx = soilCanvas.getContext('2d')!;
  let soilSeed = 9127;
  const rnd = () => { soilSeed = (soilSeed * 1664525 + 1013904223) >>> 0; return soilSeed / 0x100000000; };
  const grids = [8, 16, 32].map((n) => ({ n, v: Float32Array.from({ length: n * n }, () => rnd()) }));
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const vnoise = (g: { n: number; v: Float32Array }, x: number, y: number) => {
    const fx = (x / SOIL) * g.n, fy = (y / SOIL) * g.n;
    const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = smooth(fx - x0), ty = smooth(fy - y0);
    const at = (i: number, j: number) => g.v[((j % g.n) * g.n) + (i % g.n)];
    const a = at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx;
    const b2 = at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx;
    return a * (1 - ty) + b2 * ty;
  };
  const img = soCtx.createImageData(SOIL, SOIL);
  const soilHeights = new Float32Array(SOIL * SOIL);
  for (let y = 0; y < SOIL; y++) {
    for (let x = 0; x < SOIL; x++) {
      const h = vnoise(grids[0], x, y) * 0.5 + vnoise(grids[1], x, y) * 0.3 + vnoise(grids[2], x, y) * 0.2;
      const strata = Math.sin((y / SOIL) * Math.PI * 2 * 6 + h * 4) * 0.5 + 0.5;
      const k = 0.72 + h * 0.34 + strata * 0.1;
      const i = (y * SOIL + x) * 4;
      img.data[i] = Math.min(255, 118 * k);
      img.data[i + 1] = Math.min(255, 96 * k);
      img.data[i + 2] = Math.min(255, 74 * k);
      img.data[i + 3] = 255;
      soilHeights[y * SOIL + x] = (h - 0.5) * 0.9;
    }
  }
  soCtx.putImageData(img, 0, 0);
  const cerroSoil = new THREE.CanvasTexture(soilCanvas);
  cerroSoil.colorSpace = THREE.SRGBColorSpace;
  cerroSoil.wrapS = THREE.RepeatWrapping;
  cerroSoil.wrapT = THREE.RepeatWrapping;
  cerroSoil.anisotropy = aniso;
  cerroSoil.generateMipmaps = true;
  cerroSoil.minFilter = THREE.LinearMipmapLinearFilter;
  const cerroSoilNormal = buildNormalMapFromHeight(soilHeights, 256, 1.9, aniso);

  // 2. Modern Corporate Glass Tower (San Isidro / Miraflores 2026)
  const modCanvas = document.createElement('canvas');
  modCanvas.width = 256;
  modCanvas.height = 512;
  const mCtx = modCanvas.getContext('2d')!;
  mCtx.fillStyle = '#182230';
  mCtx.fillRect(0, 0, 256, 512);

  const cols = 8;
  const rows = 18;
  const padX = 5;
  const padY = 6;
  const winW = (256 - padX * (cols + 1)) / cols;
  const winH = (512 - padY * (rows + 1)) / rows;
  for (let r = 0; r < rows; r++) {
    mCtx.fillStyle = '#263244';
    mCtx.fillRect(0, r * (winH + padY), 256, 3);
    for (let c = 0; c < cols; c++) {
      const x = padX + c * (winW + padX);
      const y = padY + r * (winH + padY);
      const lit = Math.random();
      const g = mCtx.createLinearGradient(x, y, x, y + winH);
      if (lit > 0.9) { g.addColorStop(0, '#f6e7b4'); g.addColorStop(1, '#e2c680'); }
      else if (lit > 0.4) { g.addColorStop(0, '#46607c'); g.addColorStop(1, '#2c3f55'); }
      else { g.addColorStop(0, '#34485f'); g.addColorStop(1, '#202d3e'); }
      mCtx.fillStyle = g;
      mCtx.fillRect(x, y, winW, winH);
      mCtx.fillStyle = 'rgba(255,255,255,0.10)';
      mCtx.fillRect(x, y, winW, 1.5);
    }
  }
  const modernBuilding = new THREE.CanvasTexture(modCanvas);
  modernBuilding.colorSpace = THREE.SRGBColorSpace;
  modernBuilding.wrapS = THREE.RepeatWrapping;
  modernBuilding.wrapT = THREE.RepeatWrapping;
  modernBuilding.anisotropy = aniso;

  // 3. Historic Center Colonial / Republican Casona Facade (now wrap-repeatable!)
  const colCanvas = document.createElement('canvas');
  colCanvas.width = 256;
  colCanvas.height = 256;
  const cCtx = colCanvas.getContext('2d')!;
  cCtx.fillStyle = '#c48935';
  cCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3600; i++) {
    cCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.07)';
    cCtx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  cCtx.fillStyle = '#e7dcc8';
  cCtx.fillRect(0, 0, 256, 14);
  cCtx.fillRect(0, 122, 256, 10);
  // Subtle AO strip along cornices
  cCtx.fillStyle = 'rgba(20, 12, 6, 0.22)';
  cCtx.fillRect(0, 14, 256, 4);
  cCtx.fillRect(0, 132, 256, 4);
  for (let c = 0; c < 4; c++) {
    const wx = 22 + c * 58;
    cCtx.fillStyle = '#451a03';
    cCtx.fillRect(wx - 3, 28, 34, 78);
    cCtx.fillStyle = '#f5e7c4';
    cCtx.fillRect(wx, 31, 28, 72);
    cCtx.fillStyle = '#451a03';
    cCtx.fillRect(wx + 13, 31, 2, 72);
    cCtx.fillRect(wx, 65, 28, 3);

    cCtx.fillRect(wx - 3, 148, 34, 86);
    cCtx.fillStyle = '#efe0b9';
    cCtx.fillRect(wx, 151, 28, 80);
  }
  const colonialBuilding = new THREE.CanvasTexture(colCanvas);
  colonialBuilding.colorSpace = THREE.SRGBColorSpace;
  colonialBuilding.wrapS = THREE.RepeatWrapping;
  colonialBuilding.wrapT = THREE.RepeatWrapping;
  colonialBuilding.anisotropy = aniso;

  // 4. Lima Parks Grass (Kennedy, El Olivar, Mayta Cápac)
  const grassCanvas = document.createElement('canvas');
  grassCanvas.width = 1024;
  grassCanvas.height = 1024;
  const gCtx = grassCanvas.getContext('2d')!;
  let gs = 9917;
  const gr = () => { gs = (gs * 1664525 + 1013904223) >>> 0; return gs / 4294967296; };
  gCtx.fillStyle = '#2d6a3a';
  gCtx.fillRect(0, 0, 1024, 1024);
  // manchas grandes: pasto seco, zonas sombreadas y tierra suelta (envuelven en los bordes)
  const blotch = (x: number, y: number, r: number, color: string) => {
    for (const ox of [-1024, 0, 1024]) for (const oy of [-1024, 0, 1024]) {
      const g = gCtx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
      gCtx.fillStyle = g; gCtx.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  };
  for (let i = 0; i < 70; i++) {
    const t = gr();
    blotch(gr() * 1024, gr() * 1024, 50 + gr() * 120,
      t < 0.35 ? 'rgba(150,150,70,0.30)' : t < 0.65 ? 'rgba(20,70,35,0.34)' : t < 0.9 ? 'rgba(70,150,70,0.22)' : 'rgba(120,96,64,0.30)');
  }
  // briznas de pasto individuales
  for (let i = 0; i < 42000; i++) {
    const x = gr() * 1024, y = gr() * 1024, len = 4 + gr() * 9, lean = (gr() - 0.5) * 5;
    const t = gr();
    gCtx.strokeStyle = t < 0.3 ? 'rgba(160,185,80,0.55)' : t < 0.65 ? 'rgba(55,140,70,0.55)' : 'rgba(18,60,32,0.6)';
    gCtx.lineWidth = 1 + gr() * 0.8;
    gCtx.beginPath(); gCtx.moveTo(x, y); gCtx.lineTo(x + lean, y - len); gCtx.stroke();
  }
  // hojitas de trébol / flores diminutas
  for (let i = 0; i < 260; i++) {
    gCtx.fillStyle = gr() < 0.5 ? 'rgba(245,240,200,0.85)' : 'rgba(250,215,90,0.8)';
    gCtx.fillRect(gr() * 1024, gr() * 1024, 2, 2);
  }
  const grass = new THREE.CanvasTexture(grassCanvas);
  grass.colorSpace = THREE.SRGBColorSpace;
  grass.wrapS = THREE.RepeatWrapping;
  grass.wrapT = THREE.RepeatWrapping;
  grass.repeat.set(8, 8);
  grass.anisotropy = aniso;

  // 5. Pacific Ocean (Humboldt current cold slate-blue + white surf foam)
  const waterCanvas = document.createElement('canvas');
  waterCanvas.width = 512;
  waterCanvas.height = 512;
  const wCtx = waterCanvas.getContext('2d')!;
  const grad = wCtx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0, '#0f3952');
  grad.addColorStop(0.55, '#155070');
  grad.addColorStop(0.88, '#286d8c');
  grad.addColorStop(1, '#cbd5e1');
  wCtx.fillStyle = grad;
  wCtx.fillRect(0, 0, 512, 512);
  wCtx.strokeStyle = 'rgba(255,255,255,0.22)';
  wCtx.lineWidth = 2.5;
  for (let x = 20; x < 500; x += 42) {
    wCtx.beginPath();
    for (let y = 0; y <= 512; y += 16) {
      const offset = Math.sin(y * 0.05 + x) * 7;
      if (y === 0) wCtx.moveTo(x + offset, y);
      else wCtx.lineTo(x + offset, y);
    }
    wCtx.stroke();
  }
  const ocean = new THREE.CanvasTexture(waterCanvas);
  ocean.colorSpace = THREE.SRGBColorSpace;
  ocean.wrapS = THREE.RepeatWrapping;
  ocean.wrapT = THREE.RepeatWrapping;
  ocean.repeat.set(4, 16);
  ocean.anisotropy = aniso;

  // 6. Realistic Lima Coastal Sky Dome (muted overcast coastal haze / Pacific sunset)
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 2048;
  skyCanvas.height = 1024;
  const sCtx = skyCanvas.getContext('2d')!;
  const SW = skyCanvas.width, SH = skyCanvas.height;
  // Cielo costero: azul velado arriba, bruma casi blanca en el horizonte (v=0.5) y mismo tono bajo el horizonte.
  const skyGrad = sCtx.createLinearGradient(0, 0, 0, SH);
  skyGrad.addColorStop(0.0, '#86aedb');
  skyGrad.addColorStop(0.22, '#a4c4e4');
  skyGrad.addColorStop(0.40, '#cfdeea');
  skyGrad.addColorStop(0.495, '#eef1f1');
  skyGrad.addColorStop(0.5, '#eceeee');
  skyGrad.addColorStop(1.0, '#e4e7e8');
  sCtx.fillStyle = skyGrad;
  sCtx.fillRect(0, 0, SW, SH);
  // Nubes: bancos de cúmulos suaves hechos de muchas manchas difusas (luz arriba, vientre gris).
  let cs = 4242;
  const cr = () => { cs = (cs * 1664525 + 1013904223) >>> 0; return cs / 4294967296; };
  const puff = (x: number, y: number, r: number, a: number, tone: number) => {
    const g = sCtx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${tone},${tone},${tone + 2},${a})`);
    g.addColorStop(0.6, `rgba(${tone},${tone},${tone + 2},${a * 0.45})`);
    g.addColorStop(1, `rgba(${tone},${tone},${tone + 2},0)`);
    sCtx.fillStyle = g;
    sCtx.fillRect(x - r, y - r, r * 2, r * 2);
  };
  for (let bank = 0; bank < 26; bank++) {
    const bx = cr() * SW, by = SH * (0.12 + cr() * 0.34);
    const size = 60 + cr() * 150;
    const flat = 0.35 + cr() * 0.25; // achatadas
    for (let i = 0; i < 26; i++) {
      const dx = (cr() - 0.5) * size * 3.2, dy = (cr() - 0.5) * size * flat;
      const rr = size * (0.35 + cr() * 0.55);
      // vientre gris primero, luego copete blanco encima
      puff(bx + dx, by + dy + rr * 0.18, rr, 0.20, 196);
    }
    for (let i = 0; i < 30; i++) {
      const dx = (cr() - 0.5) * size * 3.0, dy = (cr() - 0.5) * size * flat;
      const rr = size * (0.3 + cr() * 0.5);
      puff(bx + dx, by + dy - rr * 0.18, rr, 0.34, 255);
    }
  }
  // Velo de bruma sobre el horizonte para fundir con la niebla de la ciudad.
  const haze = sCtx.createLinearGradient(0, SH * 0.36, 0, SH * 0.52);
  haze.addColorStop(0, 'rgba(236,240,241,0)');
  haze.addColorStop(1, 'rgba(236,240,241,0.85)');
  sCtx.fillStyle = haze;
  sCtx.fillRect(0, SH * 0.36, SW, SH * 0.16);

  const sky = new THREE.CanvasTexture(skyCanvas);
  sky.colorSpace = THREE.SRGBColorSpace;

  // 7. Realistic Pacific Summer Sun Disc
  const sunCanvas = document.createElement('canvas');
  sunCanvas.width = 256;
  sunCanvas.height = 256;
  const suCtx = sunCanvas.getContext('2d')!;
  const sunGrad = suCtx.createRadialGradient(128, 128, 12, 128, 128, 124);
  sunGrad.addColorStop(0, 'rgba(255, 250, 224, 1)');
  sunGrad.addColorStop(0.32, 'rgba(254, 215, 136, 0.85)');
  sunGrad.addColorStop(0.68, 'rgba(251, 146, 60, 0.2)');
  sunGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
  suCtx.fillStyle = sunGrad;
  suCtx.fillRect(0, 0, 256, 256);
  const sunDisc = new THREE.CanvasTexture(sunCanvas);
  sunDisc.colorSpace = THREE.SRGBColorSpace;

  // 8. Soft Radial Contact Shadow
  const shadCanvas = document.createElement('canvas');
  shadCanvas.width = 128;
  shadCanvas.height = 128;
  const shCtx = shadCanvas.getContext('2d')!;
  const shGrad = shCtx.createRadialGradient(64, 64, 8, 64, 64, 62);
  shGrad.addColorStop(0, 'rgba(0,0,0,0.65)');
  shGrad.addColorStop(0.55, 'rgba(0,0,0,0.25)');
  shGrad.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shadCanvas);

  // 9. Cerro Exposed Brick + Normal Map
  const brickCanvas = document.createElement('canvas');
  brickCanvas.width = 256;
  brickCanvas.height = 256;
  const bCtx = brickCanvas.getContext('2d')!;
  bCtx.fillStyle = '#8d3a1c';
  bCtx.fillRect(0, 0, 256, 256);
  const brickHeights = new Float32Array(256 * 256);
  for (let row = 0; row < 32; row++) {
    const y = row * 8;
    const offset = (row % 2) * 12;
    for (let col = -1; col < 12; col++) {
      const x = col * 24 + offset;
      const shade = Math.random();
      bCtx.fillStyle = shade > 0.6 ? '#a34e24' : shade > 0.3 ? '#8d3a1c' : '#732f16';
      bCtx.fillRect(x + 1, y + 1, 22, 6);
      for (let py = y + 1; py < y + 7 && py < 256; py++) {
        for (let px = Math.max(0, x + 1); px < Math.min(256, x + 23); px++) {
          brickHeights[py * 256 + px] = 0.55 + (Math.random() - 0.5) * 0.15;
        }
      }
    }
  }
  bCtx.fillStyle = '#64748b';
  bCtx.fillRect(0, 118, 256, 12);
  for (let c = 0; c < 3; c++) {
    const wx = 26 + c * 78;
    bCtx.fillStyle = '#1e293b';
    bCtx.fillRect(wx, 34, 46, 56);
    bCtx.fillStyle = Math.random() > 0.45 ? '#fde68a' : '#0f172a';
    bCtx.fillRect(wx + 4, 38, 38, 48);

    bCtx.fillStyle = '#1e293b';
    bCtx.fillRect(wx, 154, 46, 56);
    bCtx.fillStyle = Math.random() > 0.5 ? '#fef3c7' : '#0f172a';
    bCtx.fillRect(wx + 4, 158, 38, 48);
  }
  const cerroBrick = new THREE.CanvasTexture(brickCanvas);
  cerroBrick.colorSpace = THREE.SRGBColorSpace;
  cerroBrick.wrapS = THREE.RepeatWrapping;
  cerroBrick.wrapT = THREE.RepeatWrapping;
  cerroBrick.anisotropy = aniso;

  const brickNormal = buildNormalMapFromHeight(brickHeights, 256, 1.8, aniso);

  // 10. San Martín de Porres / Lima Norte Mixed Commercial/Residential Facade
  const smpCanvas = document.createElement('canvas');
  smpCanvas.width = 256;
  smpCanvas.height = 256;
  const smCtx = smpCanvas.getContext('2d')!;
  smCtx.fillStyle = '#cbc8c4';
  smCtx.fillRect(0, 0, 256, 256);
  smCtx.fillStyle = '#1d6fa3';
  smCtx.fillRect(0, 0, 256, 120);
  smCtx.fillStyle = '#e7e5e4';
  smCtx.fillRect(0, 120, 256, 10);
  smCtx.fillStyle = '#1e293b';
  smCtx.fillRect(0, 180, 256, 76);
  smCtx.fillStyle = '#b91c1c';
  smCtx.fillRect(10, 174, 110, 14);
  smCtx.fillStyle = '#ca8a04';
  smCtx.fillRect(136, 174, 110, 14);
  for (let s = 0; s < 4; s++) {
    const sx = 18 + s * 60;
    smCtx.fillStyle = s % 2 === 0 ? '#475569' : '#334155';
    smCtx.fillRect(sx, 192, 44, 62);
    smCtx.fillStyle = '#94a3b8';
    for (let line = 200; line < 250; line += 8) {
      smCtx.fillRect(sx + 2, line, 40, 2);
    }
  }
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) {
      const wx = 20 + col * 58;
      const wy = 24 + row * 68;
      smCtx.fillStyle = '#0f172a';
      smCtx.fillRect(wx, wy, 36, 42);
      smCtx.fillStyle = Math.random() > 0.45 ? '#fef3c7' : '#334155';
      smCtx.fillRect(wx + 4, wy + 4, 28, 34);
    }
  }
  const smpBuilding = new THREE.CanvasTexture(smpCanvas);
  smpBuilding.colorSpace = THREE.SRGBColorSpace;
  smpBuilding.wrapS = THREE.RepeatWrapping;
  smpBuilding.wrapT = THREE.RepeatWrapping;
  smpBuilding.anisotropy = aniso;

  // 11. Gamarra / La Victoria Commercial Gallery Facade
  const gamCanvas = document.createElement('canvas');
  gamCanvas.width = 256;
  gamCanvas.height = 256;
  const gaCtx = gamCanvas.getContext('2d')!;
  gaCtx.fillStyle = '#cbd5e1';
  gaCtx.fillRect(0, 0, 256, 256);
  gaCtx.fillStyle = '#1e3a8a';
  gaCtx.fillRect(0, 0, 256, 24);
  const bannerColors = ['#b91c1c', '#d97706', '#0369a1', '#15803d'];
  for (let row = 0; row < 4; row++) {
    const by = 30 + row * 54;
    gaCtx.fillStyle = bannerColors[row % bannerColors.length];
    gaCtx.fillRect(10, by, 236, 16);
    gaCtx.fillStyle = '#0f172a';
    gaCtx.fillRect(10, by + 16, 236, 30);
    for (let c = 0; c < 4; c++) {
      gaCtx.fillStyle = '#94a3b8';
      gaCtx.fillRect(18 + c * 58, by + 20, 44, 22);
    }
  }
  const gamarraBuilding = new THREE.CanvasTexture(gamCanvas);
  gamarraBuilding.colorSpace = THREE.SRGBColorSpace;
  gamarraBuilding.wrapS = THREE.RepeatWrapping;
  gamarraBuilding.wrapT = THREE.RepeatWrapping;
  gamarraBuilding.anisotropy = aniso;

  // 12. Callao Port Corrugated Logistics / Container Texture
  const portCanvas = document.createElement('canvas');
  portCanvas.width = 256;
  portCanvas.height = 256;
  const pCtx = portCanvas.getContext('2d')!;
  pCtx.fillStyle = '#1e3a5f';
  pCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 12) {
    pCtx.fillStyle = x % 24 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.16)';
    pCtx.fillRect(x, 0, 6, 256);
  }
  pCtx.fillStyle = '#d97706';
  pCtx.fillRect(0, 118, 256, 16);
  const portContainer = new THREE.CanvasTexture(portCanvas);
  portContainer.colorSpace = THREE.SRGBColorSpace;
  portContainer.wrapS = THREE.RepeatWrapping;
  portContainer.wrapT = THREE.RepeatWrapping;
  portContainer.anisotropy = aniso;

  // Final cinematic material pass: restrained micro-detail prevents flat,
  // overly-clean surfaces without adding extra draw calls or external assets.
  applySurfaceFinish(road, 0.34, 101);
  applySurfaceFinish(concrete, 0.28, 203);
  applySurfaceFinish(cerroSoil, 0.36, 307);
  applySurfaceFinish(modernBuilding, 0.18, 409);
  applySurfaceFinish(colonialBuilding, 0.24, 503);
  applySurfaceFinish(cerroBrick, 0.32, 607);
  applySurfaceFinish(smpBuilding, 0.25, 701);
  applySurfaceFinish(gamarraBuilding, 0.22, 809);
  applySurfaceFinish(portContainer, 0.26, 907);
  applySurfaceFinish(grass, 0.16, 1009);

  return {
    road,
    roadRoughness,
    roadNormal,
    concrete,
    concreteNormal,
    concreteRoughness,
    cerroSoil,
    cerroSoilNormal,
    modernBuilding,
    colonialBuilding,
    cerroBrick,
    brickNormal,
    smpBuilding,
    gamarraBuilding,
    portContainer,
    grass,
    ocean,
    sky,
    contactShadow,
    sunDisc,
  };
}
