// Arte de tatuajes: estilo flash tradicional (contorno grueso, sombreado con tramas y puntos, acentos de color).
// Cada diseño se dibuja en coordenadas normalizadas: la caja del diseño va de -1 a 1 (los "altos" de -1.5 a 1.5).

type G = CanvasRenderingContext2D;
const INK = '#0d1230';
const BLUE = { base: '#2f6fdd', dark: '#122a73', light: '#9fd0ff' };
const RED = { base: '#c81e2d', dark: '#5f0a14', light: '#ff9aa2' };

let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const path = (f: (p: Path2D) => void) => { const p = new Path2D(); f(p); return p; };

interface Opt { fill?: string; hatch?: [number, number, number?]; hline?: string; dots?: number; lw?: number; line?: string | false; clear?: boolean }

/** Forma con relleno que "borra" lo dibujado debajo, tramado opcional y contorno: permite capas superpuestas limpias. */
function sh(g: G, p: Path2D, o: Opt = {}) {
  g.save();
  if (o.clear !== false) { g.globalCompositeOperation = 'destination-out'; g.fill(p); g.globalCompositeOperation = 'source-over'; }
  if (o.fill) { g.fillStyle = o.fill; g.fill(p); }
  if (o.hatch || o.dots) {
    g.clip(p);
    if (o.hatch) {
      const [a, gap, lw] = o.hatch;
      g.strokeStyle = o.hline ?? INK; g.lineWidth = lw ?? 0.014; g.lineCap = 'butt';
      g.rotate(a); g.beginPath();
      for (let y = -2.2; y <= 2.2; y += gap) { g.moveTo(-2.2, y); g.lineTo(2.2, y); }
      g.stroke();
    }
    if (o.dots) { g.fillStyle = o.hline ?? INK; for (let i = 0; i < o.dots; i++) { g.beginPath(); g.arc((rnd() * 2 - 1) * 1.3, (rnd() * 2 - 1) * 1.3, 0.011, 0, 7); g.fill(); } }
  }
  g.restore();
  if (o.line !== false) { g.strokeStyle = o.line ?? INK; g.lineWidth = o.lw ?? 0.03; g.stroke(p); }
}
const line = (g: G, pts: number[][], lw = 0.03, col = INK) => {
  g.save(); g.strokeStyle = col; g.lineWidth = lw; g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); g.restore();
};
const curve = (g: G, x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, lw = 0.03, col = INK) => {
  g.save(); g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1); g.stroke(); g.restore();
};
const dot = (g: G, x: number, y: number, r: number, col = INK) => { g.save(); g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.restore(); };
const star4 = (g: G, x: number, y: number, r: number) => {
  g.save(); g.translate(x, y); g.fillStyle = INK; g.beginPath();
  for (let i = 0; i < 8; i++) { const rad = i % 2 ? r * 0.28 : r; const a = (i * Math.PI) / 4 - Math.PI / 2; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rad, Math.sin(a) * rad); }
  g.closePath(); g.fill(); g.restore();
};
const star5 = (g: G, x: number, y: number, r: number, filled = true) => {
  g.save(); g.translate(x, y); g.beginPath();
  for (let i = 0; i < 10; i++) { const rad = i % 2 ? r * 0.42 : r; const a = (i * Math.PI) / 5 - Math.PI / 2; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rad, Math.sin(a) * rad); }
  g.closePath(); if (filled) { g.fillStyle = INK; g.fill(); } else { g.strokeStyle = INK; g.lineWidth = r * 0.16; g.stroke(); }
  g.restore();
};

function leaf(g: G, x: number, y: number, len: number, ang: number, w = 0.2, col?: string) {
  g.save(); g.translate(x, y); g.rotate(ang);
  const p = path((q) => { q.moveTo(0, 0); q.bezierCurveTo(len * 0.25, -w, len * 0.75, -w, len, 0); q.bezierCurveTo(len * 0.75, w, len * 0.25, w, 0, 0); });
  sh(g, p, { fill: col, hatch: [0.45, 0.07, 0.016], lw: 0.032 });
  line(g, [[0, 0], [len * 0.92, 0]], 0.02);
  for (let i = 1; i < 5; i++) { const t = (i / 5) * len; line(g, [[t, 0], [t + len * 0.12, -w * 0.62]], 0.014); line(g, [[t, 0], [t + len * 0.12, w * 0.62]], 0.014); }
  g.restore();
}

interface RoseCol { base: string; dark: string; light: string }
function rose(g: G, x: number, y: number, r: number, col?: RoseCol) {
  g.save(); g.translate(x, y); g.scale(r, r);
  const petal = (cx: number, cy: number, pr: number, rot: number, ha: number) => {
    const p = path((q) => q.ellipse(cx, cy, pr, pr * 0.8, rot, 0, Math.PI * 2));
    sh(g, p, { fill: col?.base, hatch: [ha, 0.1, 0.024], hline: col?.dark, lw: 0.06, line: col ? col.dark : INK });
  };
  for (let i = 0; i < 5; i++) { const a = i * 1.2566 + 0.3; petal(Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.55, a, a + 1.3); }
  for (let i = 0; i < 4; i++) { const a = i * 1.5708 + 0.8; petal(Math.cos(a) * 0.27, Math.sin(a) * 0.27, 0.38, a, a + 0.7); }
  g.save(); g.strokeStyle = col ? col.dark : INK; g.lineWidth = 0.06; g.lineCap = 'round'; g.beginPath();
  for (let t = 0; t < 9.5; t += 0.15) { const rr = 0.04 + t * 0.021; const px = Math.cos(t) * rr, py = Math.sin(t) * rr; t ? g.lineTo(px, py) : g.moveTo(px, py); }
  g.stroke(); g.restore();
  if (col) { g.save(); g.strokeStyle = col.light; g.lineWidth = 0.035; g.lineCap = 'round';
    for (let i = 0; i < 5; i++) { const a = i * 1.2566 + 0.3; g.beginPath(); g.arc(Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.42, a - 0.9, a - 0.35); g.stroke(); }
    g.restore(); }
  g.restore();
}

function ribbon(g: G, w: number, h: number, text?: string) {
  const p = path((q) => {
    q.moveTo(-w, -h * 0.25); q.bezierCurveTo(-w * 0.5, -h * 0.55, w * 0.5, h * 0.05, w, -h * 0.35);
    q.lineTo(w, h * 0.3); q.bezierCurveTo(w * 0.5, h * 0.65, -w * 0.5, 0.1 * h, -w, h * 0.45); q.closePath();
  });
  sh(g, p, { hatch: [0.1, 0.09, 0.012], lw: 0.035 });
  const tailL = path((q) => { q.moveTo(-w, -h * 0.25); q.lineTo(-w * 1.22, -h * 0.05); q.lineTo(-w, h * 0.45); });
  const tailR = path((q) => { q.moveTo(w, -h * 0.35); q.lineTo(w * 1.2, -h * 0.1); q.lineTo(w, h * 0.3); });
  sh(g, tailL, { fill: undefined, lw: 0.03, line: INK, clear: false }); sh(g, tailR, { lw: 0.03, clear: false });
  if (text) { g.save(); g.fillStyle = INK; g.font = `italic bold ${h * 0.5}px serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, h * 0.08); g.restore(); }
}

/** Pluma de ave: caña curva con barbas en ambos lados. */
function feather(g: G, len: number, wd: number) {
  const p = path((q) => { q.moveTo(0, len / 2); q.bezierCurveTo(-wd, len * 0.15, -wd * 0.9, -len * 0.3, 0, -len / 2); q.bezierCurveTo(wd * 1.3, -len * 0.25, wd * 1.1, len * 0.2, 0, len / 2); });
  sh(g, p, { hatch: [1.2, 0.05, 0.012], lw: 0.03 });
  curve(g, 0, len / 2 + 0.2, 0.06, 0, 0.02, -len * 0.45, 0.035);
  for (let i = 0; i < 9; i++) { const y = len * 0.36 - i * len * 0.085; line(g, [[0.02, y], [-wd * (0.9 - i * 0.02), y - len * 0.08]], 0.014); line(g, [[0.02, y], [wd * (1 - i * 0.02), y - len * 0.1]], 0.014); }
}

function dagger(g: G, len: number) {
  const bl = len * 0.56;
  const blade = path((q) => { q.moveTo(0, -len / 2); q.lineTo(0.17, -len / 2 + bl * 0.9); q.lineTo(0.14, -len / 2 + bl); q.lineTo(-0.14, -len / 2 + bl); q.lineTo(-0.17, -len / 2 + bl * 0.9); q.closePath(); });
  sh(g, blade, { lw: 0.035 });
  const half = path((q) => { q.moveTo(0, -len / 2); q.lineTo(0.17, -len / 2 + bl * 0.9); q.lineTo(0.14, -len / 2 + bl); q.lineTo(0, -len / 2 + bl); q.closePath(); });
  sh(g, half, { hatch: [0.6, 0.05, 0.014], clear: false, line: false });
  line(g, [[0, -len / 2 + 0.05], [0, -len / 2 + bl]], 0.02);
  const gy = -len / 2 + bl;
  const guard = path((q) => { q.moveTo(-0.46, gy + 0.02); q.quadraticCurveTo(-0.3, gy - 0.1, 0, gy - 0.02); q.quadraticCurveTo(0.3, gy - 0.1, 0.46, gy + 0.02); q.quadraticCurveTo(0.3, gy + 0.14, 0, gy + 0.09); q.quadraticCurveTo(-0.3, gy + 0.14, -0.46, gy + 0.02); });
  sh(g, guard, { lw: 0.035 }); dot(g, -0.46, gy + 0.02, 0.05); dot(g, 0.46, gy + 0.02, 0.05);
  const grip = path((q) => { q.moveTo(-0.07, gy + 0.1); q.lineTo(0.07, gy + 0.1); q.lineTo(0.06, gy + len * 0.34); q.lineTo(-0.06, gy + len * 0.34); q.closePath(); });
  sh(g, grip, { lw: 0.03 });
  for (let i = 0; i < 6; i++) line(g, [[-0.07, gy + 0.14 + i * (len * 0.04)], [0.07, gy + 0.2 + i * (len * 0.04)]], 0.018);
  const py = gy + len * 0.34 + 0.07;
  sh(g, path((q) => q.arc(0, py, 0.1, 0, 7)), { lw: 0.035 }); dot(g, 0, py, 0.03);
}

function skull(g: G, big = 1) {
  g.save(); g.scale(big, big);
  const cran = path((q) => { q.moveTo(-0.55, 0.0); q.bezierCurveTo(-0.62, -0.75, 0.62, -0.75, 0.55, 0.0); q.bezierCurveTo(0.54, 0.22, 0.42, 0.3, 0.38, 0.42); q.lineTo(0.3, 0.58); q.lineTo(-0.3, 0.58); q.lineTo(-0.38, 0.42); q.bezierCurveTo(-0.42, 0.3, -0.54, 0.22, -0.55, 0); });
  sh(g, cran, { lw: 0.045 });
  sh(g, path((q) => { q.moveTo(-0.55, 0); q.bezierCurveTo(-0.62, -0.5, -0.4, -0.7, -0.25, -0.7); q.bezierCurveTo(-0.4, -0.3, -0.42, 0.1, -0.5, 0.22); q.closePath(); }), { clear: false, line: false, hatch: [0.9, 0.05, 0.016] });
  sh(g, path((q) => { q.moveTo(0.55, 0); q.bezierCurveTo(0.62, -0.5, 0.4, -0.7, 0.25, -0.7); q.bezierCurveTo(0.4, -0.3, 0.42, 0.1, 0.5, 0.22); q.closePath(); }), { clear: false, line: false, hatch: [0.9, 0.05, 0.016] });
  for (const sd of [-1, 1]) {
    const eye = path((q) => { q.moveTo(sd * 0.1, -0.02); q.bezierCurveTo(sd * 0.14, -0.2, sd * 0.42, -0.2, sd * 0.46, 0.02); q.bezierCurveTo(sd * 0.44, 0.2, sd * 0.2, 0.26, sd * 0.1, -0.02); });
    sh(g, eye, { fill: INK, lw: 0.04 });
    dot(g, sd * 0.27, 0.0, 0.04, '#e8e8f0');
  }
  sh(g, path((q) => { q.moveTo(0, 0.12); q.lineTo(-0.07, 0.3); q.quadraticCurveTo(0, 0.26, 0.07, 0.3); q.closePath(); }), { fill: INK, lw: 0.025 });
  line(g, [[-0.3, 0.34], [-0.2, 0.44]], 0.02); line(g, [[0.3, 0.34], [0.2, 0.44]], 0.02);
  line(g, [[0.12, -0.52], [0.18, -0.4], [0.12, -0.3]], 0.02);
  // dientes
  const jaw = path((q) => { q.moveTo(-0.3, 0.5); q.lineTo(-0.32, 0.8); q.quadraticCurveTo(0, 0.9, 0.32, 0.8); q.lineTo(0.3, 0.5); q.closePath(); });
  sh(g, jaw, { lw: 0.04 });
  for (let i = -3; i <= 3; i++) line(g, [[i * 0.085, 0.52], [i * 0.085 + 0.005, 0.82]], 0.022);
  line(g, [[-0.3, 0.66], [0.3, 0.66]], 0.025);
  g.restore();
}

/** Hoja afilada de ala/cola: de (ax,ay) a la punta (tx,ty), curvada. */
function blade(g: G, ax: number, ay: number, tx: number, ty: number, w: number, bend = 0.15, ha = 0.8) {
  const mx = (ax + tx) / 2, my = (ay + ty) / 2, dx = tx - ax, dy = ty - ay;
  const nx = -dy, ny = dx;
  const p = path((q) => { q.moveTo(ax, ay); q.quadraticCurveTo(mx + nx * (bend + w), my + ny * (bend + w), tx, ty); q.quadraticCurveTo(mx + nx * (bend - w), my + ny * (bend - w), ax, ay); });
  sh(g, p, { lw: 0.028, hatch: [ha, 0.05, 0.011] });
}

function swallow(g: G, flip = 1) {
  g.save(); g.scale(flip, 1);
  // cola bífida
  blade(g, 0.25, 0.05, 0.95, 0.5, 0.07, -0.05, 0.4); blade(g, 0.25, 0.08, 0.7, 0.8, 0.07, 0.05, 0.4);
  // ala levantada: abanico de plumas largas
  for (let i = 0; i < 7; i++) {
    const a = -2.05 + i * 0.2, len = 1.05 - i * 0.07;
    blade(g, -0.02, -0.05, -0.02 + Math.cos(a) * len, -0.05 + Math.sin(a) * len, 0.09, 0.1, a + 0.9);
  }
  const body = path((q) => { q.moveTo(-0.5, 0.0); q.bezierCurveTo(-0.4, -0.22, 0.05, -0.28, 0.35, -0.02); q.bezierCurveTo(0.25, 0.22, -0.2, 0.3, -0.5, 0.0); });
  sh(g, body, { lw: 0.04, hatch: [0.3, 0.05, 0.014] });
  sh(g, path((q) => { q.moveTo(-0.5, 0.03); q.bezierCurveTo(-0.35, 0.14, -0.05, 0.15, 0.25, 0.1); q.bezierCurveTo(0.0, 0.26, -0.3, 0.24, -0.5, 0.03); }), { fill: '#e8e8f0', lw: 0.02, clear: false });
  sh(g, path((q) => q.arc(-0.48, -0.03, 0.15, 0, 7)), { lw: 0.04 });
  dot(g, -0.52, -0.06, 0.028);
  sh(g, path((q) => { q.moveTo(-0.62, -0.04); q.lineTo(-0.84, 0.01); q.lineTo(-0.62, 0.05); q.closePath(); }), { fill: INK, lw: 0.02 });
  g.restore();
}

function heart(g: G, r = 1, col?: RoseCol) {
  g.save(); g.scale(r, r);
  const p = path((q) => { q.moveTo(0, 0.7); q.bezierCurveTo(-1.0, 0.05, -0.75, -0.7, -0.3, -0.55); q.bezierCurveTo(-0.12, -0.5, 0, -0.35, 0, -0.25); q.bezierCurveTo(0, -0.35, 0.12, -0.5, 0.3, -0.55); q.bezierCurveTo(0.75, -0.7, 1.0, 0.05, 0, 0.7); });
  sh(g, p, { fill: col?.base, hatch: [0.7, 0.07, 0.018], hline: col?.dark, lw: 0.06, line: col ? col.dark : INK });
  g.save(); g.strokeStyle = col ? col.light : INK; g.lineWidth = 0.05; g.lineCap = 'round'; g.beginPath(); g.arc(-0.35, -0.1, 0.32, 3.6, 4.6); g.stroke(); g.restore();
  g.restore();
}

function flame(g: G, x: number, y: number, s: number) {
  g.save(); g.translate(x, y); g.scale(s, s);
  sh(g, path((q) => { q.moveTo(0, 0); q.bezierCurveTo(-0.5, -0.2, -0.3, -0.7, -0.1, -0.9); q.bezierCurveTo(-0.1, -0.6, 0.2, -0.55, 0.1, -1.1); q.bezierCurveTo(0.6, -0.7, 0.6, -0.2, 0, 0); }), { lw: 0.07, hatch: [0.5, 0.12, 0.03] });
  g.restore();
}

function crown(g: G, w = 1) {
  g.save(); g.scale(w, w);
  const body = path((q) => { q.moveTo(-0.7, 0.35); q.lineTo(-0.8, -0.5); q.lineTo(-0.38, -0.05); q.lineTo(0, -0.65); q.lineTo(0.38, -0.05); q.lineTo(0.8, -0.5); q.lineTo(0.7, 0.35); q.closePath(); });
  sh(g, body, { lw: 0.045, hatch: [0.6, 0.08, 0.014] });
  const band = path((q) => { q.rect(-0.72, 0.3, 1.44, 0.28); });
  sh(g, band, { lw: 0.04 });
  for (const [x, y] of [[-0.8, -0.55], [0, -0.72], [0.8, -0.55]]) { dot(g, x, y, 0.09); star4(g, x, y - 0.17, 0.1); }
  for (const x of [-0.45, 0, 0.45]) { const j = path((q) => { q.moveTo(x, 0.34); q.lineTo(x + 0.09, 0.44); q.lineTo(x, 0.54); q.lineTo(x - 0.09, 0.44); q.closePath(); }); sh(g, j, { fill: INK, lw: 0.015 }); }
  g.restore();
}

function thornVine(g: G, h: number, phase = 0) {
  // enredadera de espinas: tallo principal ondulado con espinas curvas y hojas puntiagudas
  const N = 90, cyc = h * 1.1;
  const xAt = (t: number, k: number) => Math.sin(t * Math.PI * cyc + phase + k * 2.4) * 0.27;
  for (const k of [0, 1]) {
    g.save(); g.strokeStyle = INK; g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = k ? 0.075 : 0.11; g.beginPath();
    for (let i = 0; i <= N; i++) { const t = i / N; const y = (t - 0.5) * h; const x = xAt(t, k); i ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke(); g.restore();
  }
  let n = 0;
  for (let i = 3; i < N - 2; i += 6) {
    const t = i / N, y = (t - 0.5) * h, k = n++ % 2;
    const x = xAt(t, k), dx = xAt(t + 0.004, k) - xAt(t - 0.004, k);
    const dir = dx > 0 ? -1 : 1;
    const th = path((q) => { q.moveTo(x, y - 0.045); q.quadraticCurveTo(x + dir * 0.2, y - 0.06, x + dir * 0.4, y - 0.26); q.quadraticCurveTo(x + dir * 0.17, y + 0.07, x, y + 0.05); });
    sh(g, th, { fill: INK, lw: 0.012, clear: false });
  }
}

function tattooRoseVine(g: G, flip: number) {
  g.save(); g.scale(flip, 1);
  g.save(); g.strokeStyle = INK; g.lineWidth = 0.09; g.lineCap = 'round'; g.beginPath(); g.moveTo(-0.05, -0.1); g.bezierCurveTo(0.5, 0.2, -0.4, 0.5, 0.1, 0.9); g.stroke(); g.restore();
  leaf(g, 0.12, 0.45, 0.45, 0.5, 0.17); leaf(g, -0.1, 0.62, 0.4, 2.3, 0.15);
  g.restore();
}

/** Diseños altos (se dibujan en una caja de 1 × 3, ideal para antebrazo). */
const TALL = new Set(['espinas', 'corona_espinas', 'pluma', 'daga', 'pluma_daga']);

export function drawTattooArt(g: G, art: string, w: number, h: number) {
  seed = 7;
  g.save();
  g.translate(w / 2, h / 2);
  const tall = TALL.has(art);
  const u = tall ? Math.min(w * 0.9, (h * 0.92) / 3) : Math.min(w, h) * 0.42;
  g.scale(u, u);
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.globalAlpha = 0.96;
  switch (art) {
    case 'rosa': {
      g.save(); g.strokeStyle = INK; g.lineWidth = 0.08; g.beginPath(); g.moveTo(0, 0.3); g.bezierCurveTo(0.2, 0.55, -0.2, 0.75, 0.05, 1.0); g.stroke(); g.restore();
      leaf(g, 0.05, 0.62, 0.55, -0.5, 0.2); leaf(g, -0.02, 0.8, 0.5, 2.7, 0.18);
      for (const [x, y, a] of [[0.1, 0.45, 0.6], [-0.1, 0.7, 2.5]]) line(g, [[x, y], [x + Math.cos(a) * 0.1, y + Math.sin(a) * 0.1]], 0.04);
      rose(g, 0, -0.25, 0.68);
      break;
    }
    case 'rosas': {
      g.save(); g.strokeStyle = INK; g.lineWidth = 0.07; g.beginPath(); g.moveTo(-0.38, 0.2); g.bezierCurveTo(-0.2, 0.6, 0.1, 0.55, 0.05, 1.0); g.moveTo(0.38, 0.3); g.bezierCurveTo(0.2, 0.6, -0.05, 0.7, 0.05, 1.0); g.stroke(); g.restore();
      leaf(g, -0.1, 0.62, 0.5, 3.3, 0.17); leaf(g, 0.12, 0.68, 0.5, -0.2, 0.17); leaf(g, 0.05, 0.9, 0.4, 0.4, 0.13);
      rose(g, -0.4, -0.2, 0.52); rose(g, 0.4, 0.05, 0.46);
      for (let i = 0; i < 3; i++) star4(g, [0.0, -0.75, 0.8][i], [-0.8, 0.4, -0.5][i], 0.09);
      break;
    }
    case 'rosas_azules': {
      g.save(); g.strokeStyle = INK; g.lineWidth = 0.08; g.beginPath(); g.moveTo(-0.3, 0.2); g.bezierCurveTo(0.3, 0.45, -0.4, 0.7, 0.15, 1.0); g.moveTo(0.35, 0.25); g.bezierCurveTo(0.1, 0.55, 0.2, 0.7, 0.15, 1.0); g.stroke(); g.restore();
      leaf(g, 0.02, 0.62, 0.45, 2.6, 0.15); leaf(g, 0.3, 0.7, 0.42, -0.3, 0.15);
      for (const [x, y] of [[0.05, 0.5], [0.22, 0.62], [-0.15, 0.7]]) line(g, [[x, y], [x + 0.1, y - 0.1]], 0.045);
      rose(g, -0.38, -0.25, 0.55, BLUE); rose(g, 0.4, -0.05, 0.5, BLUE);
      break;
    }
    case 'calavera': skull(g, 1.05); break;
    case 'golondrinas': {
      g.save(); g.translate(-0.45, 0.15); g.scale(0.58, 0.58); swallow(g, 1); g.restore();
      g.save(); g.translate(0.45, 0.15); g.scale(0.58, 0.58); swallow(g, -1); g.restore();
      star5(g, 0, -0.8, 0.12); star4(g, -0.15, 0.8, 0.09); star4(g, 0.15, 0.9, 0.07);
      break;
    }
    case 'alas': {
      g.scale(0.62, 0.62);
      for (const sd of [-1, 1]) {
        g.save(); g.scale(sd, 1);
        for (let r = 3; r >= 0; r--) for (let i = 0; i < 4; i++) {
          const l = 0.55 + i * 0.12 - r * 0.07;
          sh(g, path((q) => { q.moveTo(0.12, -0.45 + r * 0.28); q.quadraticCurveTo(0.55 + i * 0.12, -0.95 + r * 0.25 + i * 0.12, 0.45 + i * 0.1 + l, -0.55 + r * 0.3 + i * 0.22); q.quadraticCurveTo(0.45, -0.35 + r * 0.3 + i * 0.1, 0.12, -0.4 + r * 0.28 + 0.12); }), { lw: 0.022, hatch: [0.9, 0.06, 0.01] });
        }
        g.restore();
      }
      sh(g, path((q) => q.ellipse(0, 0.0, 0.14, 0.55, 0, 0, 7)), { lw: 0.04, hatch: [0.3, 0.06, 0.014] });
      break;
    }
    case 'ancla': {
      sh(g, path((q) => q.arc(0, -0.78, 0.16, 0, 7)), { lw: 0.05 });
      sh(g, path((q) => { q.rect(-0.07, -0.62, 0.14, 1.4); }), { lw: 0.04, hatch: [0.4, 0.06, 0.013] });
      sh(g, path((q) => { q.rect(-0.4, -0.45, 0.8, 0.12); }), { lw: 0.04 });
      g.save(); g.strokeStyle = INK; g.lineWidth = 0.1; g.beginPath(); g.arc(0, 0.2, 0.62, 0.2, Math.PI - 0.2); g.stroke(); g.restore();
      for (const sd of [-1, 1]) sh(g, path((q) => { q.moveTo(sd * 0.6, 0.38); q.lineTo(sd * 0.95, 0.2); q.lineTo(sd * 0.7, 0.6); q.closePath(); }), { fill: INK, lw: 0.03 });
      g.save(); g.strokeStyle = INK; g.lineWidth = 0.05; g.beginPath(); g.moveTo(0.14, -0.78); g.bezierCurveTo(0.5, -0.9, 0.6, -0.4, 0.15, -0.5); g.bezierCurveTo(-0.5, -0.6, -0.7, -0.1, -0.3, -0.25); g.stroke(); g.restore();
      break;
    }
    case 'lima': {
      g.font = `900 0.62px "Georgia", serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.strokeStyle = INK; g.lineWidth = 0.05; g.strokeText('LIMA', 0, -0.05); g.fillStyle = INK; g.fillText('LIMA', 0, -0.05);
      line(g, [[-0.85, 0.38], [0.85, 0.38]], 0.04); line(g, [[-0.6, 0.5], [0.6, 0.5]], 0.025); star5(g, 0, 0.7, 0.12);
      star5(g, -0.9, -0.05, 0.08); star5(g, 0.9, -0.05, 0.08);
      break;
    }
    case 'estrella': {
      for (let k = 0; k < 16; k++) {
        const a = (k * Math.PI) / 8 - Math.PI / 2; const long = k % 4 === 0, mid = k % 2 === 0;
        const rr = long ? 1 : mid ? 0.7 : 0.42;
        const p = path((q) => { q.moveTo(0, 0); q.lineTo(Math.cos(a - 0.17) * rr * 0.28, Math.sin(a - 0.17) * rr * 0.28); q.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); q.lineTo(Math.cos(a + 0.17) * rr * 0.28, Math.sin(a + 0.17) * rr * 0.28); q.closePath(); });
        sh(g, p, { lw: 0.025, clear: true });
        if (mid) sh(g, path((q) => { q.moveTo(0, 0); q.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); q.lineTo(Math.cos(a + 0.17) * rr * 0.28, Math.sin(a + 0.17) * rr * 0.28); q.closePath(); }), { fill: INK, line: false, clear: false });
      }
      g.save(); g.strokeStyle = INK; g.lineWidth = 0.03; g.beginPath(); g.arc(0, 0, 0.3, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, 0.9, 0, 7); g.stroke(); g.restore();
      break;
    }
    case 'cruz': {
      const cr = path((q) => { q.moveTo(-0.17, -1); q.lineTo(0.17, -1); q.lineTo(0.17, -0.35); q.lineTo(0.6, -0.35); q.lineTo(0.6, 0.0); q.lineTo(0.17, 0.0); q.lineTo(0.17, 1.0); q.lineTo(-0.17, 1.0); q.lineTo(-0.17, 0.0); q.lineTo(-0.6, 0.0); q.lineTo(-0.6, -0.35); q.lineTo(-0.17, -0.35); q.closePath(); });
      sh(g, cr, { lw: 0.055 });
      const sh2 = path((q) => { q.moveTo(0, -0.95); q.lineTo(0.13, -0.95); q.lineTo(0.13, -0.3); q.lineTo(0.55, -0.3); q.lineTo(0.55, -0.05); q.lineTo(0.13, -0.05); q.lineTo(0.13, 0.95); q.lineTo(0, 0.95); q.closePath(); });
      sh(g, sh2, { clear: false, line: false, hatch: [0.8, 0.055, 0.016] });
      line(g, [[-0.09, -0.9], [-0.09, 0.9]], 0.02); line(g, [[-0.55, -0.3], [-0.1, -0.3]], 0.02);
      for (const [x, y] of [[0, -0.93], [0, 0.93], [-0.57, -0.17], [0.57, -0.17]]) dot(g, x, y, 0.035);
      break;
    }
    case 'brujula': {
      g.save(); g.strokeStyle = INK; g.lineWidth = 0.05; g.beginPath(); g.arc(0, 0, 0.9, 0, 7); g.stroke(); g.lineWidth = 0.025; g.beginPath(); g.arc(0, 0, 0.8, 0, 7); g.stroke(); g.restore();
      for (let k = 0; k < 72; k++) { const a = (k * Math.PI) / 36; const l = k % 9 === 0 ? 0.12 : 0.05; line(g, [[Math.cos(a) * 0.9, Math.sin(a) * 0.9], [Math.cos(a) * (0.9 - l), Math.sin(a) * (0.9 - l)]], 0.015); }
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4 - Math.PI / 2; const rr = k % 2 ? 0.5 : 0.8;
        sh(g, path((q) => { q.moveTo(0, 0); q.lineTo(Math.cos(a - 0.3) * rr * 0.3, Math.sin(a - 0.3) * rr * 0.3); q.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); q.closePath(); }), { lw: 0.025, fill: INK, clear: true });
        sh(g, path((q) => { q.moveTo(0, 0); q.lineTo(Math.cos(a + 0.3) * rr * 0.3, Math.sin(a + 0.3) * rr * 0.3); q.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); q.closePath(); }), { lw: 0.025, clear: false });
      }
      g.save(); g.fillStyle = INK; g.font = 'bold 0.16px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', 0, -1.07); g.restore();
      break;
    }
    case 'rayo': {
      const b = path((q) => { q.moveTo(0.25, -1); q.lineTo(-0.5, 0.08); q.lineTo(-0.08, 0.08); q.lineTo(-0.3, 1); q.lineTo(0.55, -0.22); q.lineTo(0.1, -0.22); q.closePath(); });
      sh(g, b, { lw: 0.06, hatch: [0.9, 0.06, 0.018] });
      line(g, [[0.1, -0.8], [-0.2, -0.3]], 0.02);
      for (const [x, y] of [[-0.75, -0.5], [0.8, 0.5], [-0.65, 0.7]]) star4(g, x, y, 0.12);
      break;
    }
    case 'ola': {
      const wave = path((q) => { q.moveTo(-1, 0.6); q.bezierCurveTo(-0.9, -0.2, -0.4, -0.95, 0.3, -0.85); q.bezierCurveTo(0.8, -0.8, 0.95, -0.35, 0.7, -0.15); q.bezierCurveTo(0.45, -0.3, 0.35, -0.55, 0.1, -0.5); q.bezierCurveTo(-0.15, -0.45, -0.05, -0.1, 0.3, 0.1); q.bezierCurveTo(0.6, 0.3, 0.9, 0.35, 1, 0.6); q.closePath(); });
      sh(g, wave, { lw: 0.05, hatch: [0.2, 0.07, 0.015] });
      for (let i = 0; i < 4; i++) { const x = 0.55 + i * 0.12; dot(g, x, -0.2 - i * 0.04, 0.045); }
      for (let r = 0; r < 3; r++) { g.save(); g.strokeStyle = INK; g.lineWidth = 0.03; g.beginPath(); for (let x = -1; x <= 1; x += 0.05) { const y = 0.7 + r * 0.14 + Math.sin(x * 9 + r) * 0.05; x === -1 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke(); g.restore(); }
      break;
    }
    case 'sol': {
      for (let k = 0; k < 16; k++) {
        const a = (k * Math.PI) / 8; const wavy = k % 2;
        if (wavy) { g.save(); g.strokeStyle = INK; g.lineWidth = 0.035; g.beginPath(); for (let t = 0; t <= 1; t += 0.05) { const rr = 0.62 + t * 0.38; const off = Math.sin(t * 14) * 0.04; g.lineTo(Math.cos(a) * rr - Math.sin(a) * off, Math.sin(a) * rr + Math.cos(a) * off); } g.stroke(); g.restore(); }
        else sh(g, path((q) => { q.moveTo(Math.cos(a - 0.12) * 0.62, Math.sin(a - 0.12) * 0.62); q.lineTo(Math.cos(a) * 1.0, Math.sin(a) * 1.0); q.lineTo(Math.cos(a + 0.12) * 0.62, Math.sin(a + 0.12) * 0.62); q.closePath(); }), { lw: 0.03, fill: INK });
      }
      sh(g, path((q) => q.arc(0, 0, 0.56, 0, 7)), { lw: 0.05, hatch: [0.4, 0.08, 0.012] });
      sh(g, path((q) => q.arc(0, 0, 0.4, 0, 7)), { lw: 0.03 });
      for (const sd of [-1, 1]) { sh(g, path((q) => { q.moveTo(sd * 0.12, -0.08); q.quadraticCurveTo(sd * 0.22, -0.2, sd * 0.3, -0.08); q.quadraticCurveTo(sd * 0.22, -0.0, sd * 0.12, -0.08); }), { fill: INK, lw: 0.02 }); }
      line(g, [[0, -0.05], [-0.04, 0.1], [0.04, 0.12]], 0.025); curve(g, -0.18, 0.2, 0, 0.32, 0.18, 0.2, 0.03);
      break;
    }
    case 'geometrico': {
      g.save(); g.strokeStyle = INK; g.lineWidth = 0.035;
      const hex = (r: number, rot = 0) => { g.beginPath(); for (let i = 0; i <= 6; i++) { const a = (i * Math.PI) / 3 + rot; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } g.stroke(); };
      hex(0.95, Math.PI / 6); hex(0.5, Math.PI / 6);
      for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3 + Math.PI / 6; line(g, [[0, 0], [Math.cos(a) * 0.95, Math.sin(a) * 0.95]], 0.03); }
      g.restore();
      for (let i = 0; i < 6; i += 2) { const a = (i * Math.PI) / 3 + Math.PI / 6; const a2 = a + Math.PI / 3, a3 = a + (2 * Math.PI) / 3; sh(g, path((q) => { q.moveTo(0, 0); q.lineTo(Math.cos(a) * 0.95, Math.sin(a) * 0.95); q.lineTo(Math.cos(a2) * 0.95, Math.sin(a2) * 0.95); q.closePath(); }), { clear: false, line: false, hatch: [a, 0.06, 0.016] }); void a3; }
      for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3 + Math.PI / 6; dot(g, Math.cos(a) * 0.95, Math.sin(a) * 0.95, 0.045); }
      dot(g, 0, 0, 0.08); g.save(); g.strokeStyle = INK; g.lineWidth = 0.03; g.beginPath(); g.arc(0, 0, 0.2, 0, 7); g.stroke(); g.restore();
      break;
    }
    case 'corona': crown(g, 1.05); break;
    case 'corona_espinas': {
      g.save(); g.translate(0, 0.25); thornVine(g, 2.45, 0.5); g.restore();
      g.save(); g.translate(0, -1.12); g.scale(0.5, 0.5); crown(g, 1); g.restore();
      break;
    }
    case 'espinas': thornVine(g, 2.8, 0); break;
    case 'serpiente': {
      // cabeza de víbora con colmillos, escamas y lengua bífida
      const head = path((q) => { q.moveTo(-0.9, -0.1); q.bezierCurveTo(-0.8, -0.8, 0.5, -0.95, 0.85, -0.3); q.bezierCurveTo(0.95, 0.0, 0.8, 0.15, 0.6, 0.15); q.lineTo(-0.5, 0.15); q.bezierCurveTo(-0.75, 0.15, -0.9, 0.05, -0.9, -0.1); });
      sh(g, head, { lw: 0.05 });
      for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++) { const x = -0.75 + c * 0.2 + (r % 2) * 0.1, y = -0.7 + r * 0.17 - Math.abs(x) * 0.05; g.save(); g.strokeStyle = INK; g.lineWidth = 0.022; g.beginPath(); g.arc(x, y, 0.09, 0.2, Math.PI - 0.2); g.stroke(); g.restore(); }
      sh(g, path((q) => { q.moveTo(0.25, -0.38); q.quadraticCurveTo(0.45, -0.5, 0.6, -0.3); q.quadraticCurveTo(0.45, -0.22, 0.25, -0.38); }), { fill: INK, lw: 0.025 });
      dot(g, 0.45, -0.37, 0.025, '#e8e8f0');
      const jaw = path((q) => { q.moveTo(-0.55, 0.22); q.lineTo(0.55, 0.22); q.bezierCurveTo(0.6, 0.55, -0.2, 0.7, -0.6, 0.42); q.closePath(); });
      sh(g, jaw, { lw: 0.045, hatch: [0.3, 0.06, 0.013] });
      for (const x of [0.38, -0.3]) sh(g, path((q) => { q.moveTo(x - 0.06, 0.17); q.lineTo(x + 0.06, 0.17); q.lineTo(x, 0.6); q.closePath(); }), { lw: 0.025, fill: '#f4f4f8' });
      g.save(); g.strokeStyle = RED.base; g.lineWidth = 0.05; g.beginPath(); g.moveTo(0, 0.4); g.quadraticCurveTo(0.1, 0.75, 0, 0.95); g.moveTo(0, 0.95); g.lineTo(-0.1, 1.05); g.moveTo(0, 0.95); g.lineTo(0.1, 1.05); g.stroke(); g.restore();
      break;
    }
    case 'condor': {
      for (const sd of [-1, 1]) {
        g.save(); g.scale(sd, 1);
        for (let i = 6; i >= 0; i--) {
          sh(g, path((q) => { q.moveTo(0.12, -0.1 + i * 0.015); q.bezierCurveTo(0.4, -0.55 + i * 0.04, 0.8 + i * 0.02, -0.5 + i * 0.07, 1.0 - i * 0.03, -0.25 + i * 0.12); q.bezierCurveTo(0.6, -0.2 + i * 0.1, 0.3, -0.05 + i * 0.07, 0.12, 0.05 + i * 0.02); }), { lw: 0.025, hatch: [0.9, 0.06, 0.011] });
        }
        g.restore();
      }
      sh(g, path((q) => { q.moveTo(0, -0.45); q.bezierCurveTo(0.2, -0.45, 0.2, -0.1, 0.12, 0.6); q.lineTo(-0.12, 0.6); q.bezierCurveTo(-0.2, -0.1, -0.2, -0.45, 0, -0.45); }), { lw: 0.04, hatch: [0.2, 0.05, 0.013] });
      sh(g, path((q) => q.arc(0, -0.55, 0.12, 0, 7)), { lw: 0.035 });
      sh(g, path((q) => { q.moveTo(0.02, -0.58); q.lineTo(0.2, -0.5); q.quadraticCurveTo(0.12, -0.44, 0.04, -0.5); q.closePath(); }), { fill: INK, lw: 0.02 });
      for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.065; line(g, [[x, 0.6], [x * 1.4, 0.95]], 0.035); }
      break;
    }
    case 'leon': case 'puma': case 'tigre': {
      const mane = art === 'leon';
      if (mane) for (let i = 0; i < 18; i++) { const a = (i * Math.PI * 2) / 18; sh(g, path((q) => { q.moveTo(Math.cos(a - 0.16) * 0.6, Math.sin(a - 0.16) * 0.6); q.quadraticCurveTo(Math.cos(a - 0.05) * 1.0, Math.sin(a - 0.05) * 1.0, Math.cos(a + 0.05) * 1.05, Math.sin(a + 0.05) * 1.05); q.quadraticCurveTo(Math.cos(a + 0.2) * 0.85, Math.sin(a + 0.2) * 0.85, Math.cos(a + 0.16) * 0.6, Math.sin(a + 0.16) * 0.6); }), { lw: 0.025, hatch: [a, 0.06, 0.01] }); }
      for (const sd of [-1, 1]) sh(g, path((q) => { q.moveTo(sd * 0.3, -0.5); q.lineTo(sd * 0.55, -0.82); q.lineTo(sd * 0.7, -0.4); q.closePath(); }), { lw: 0.04, hatch: [0.7, 0.07, 0.014] });
      sh(g, path((q) => q.ellipse(0, 0, 0.6, 0.68, 0, 0, 7)), { lw: 0.05 });
      for (const sd of [-1, 1]) {
        sh(g, path((q) => { q.moveTo(sd * 0.12, -0.12); q.quadraticCurveTo(sd * 0.3, -0.3, sd * 0.48, -0.12); q.quadraticCurveTo(sd * 0.3, -0.02, sd * 0.12, -0.12); }), { fill: INK, lw: 0.025 });
        dot(g, sd * 0.3, -0.13, 0.025, '#f4d35e');
        line(g, [[sd * 0.1, -0.3], [sd * 0.45, -0.38]], 0.04);
      }
      sh(g, path((q) => { q.moveTo(-0.14, 0.02); q.lineTo(0.14, 0.02); q.lineTo(0, 0.18); q.closePath(); }), { fill: INK, lw: 0.02 });
      line(g, [[0, 0.18], [0, 0.3]], 0.03); curve(g, 0, 0.3, -0.12, 0.42, -0.3, 0.32, 0.03); curve(g, 0, 0.3, 0.12, 0.42, 0.3, 0.32, 0.03);
      for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) line(g, [[sd * 0.3, 0.2 + i * 0.06], [sd * 0.75, 0.15 + i * 0.1]], 0.02);
      for (const sd of [-1, 1]) sh(g, path((q) => { q.moveTo(sd * 0.1, 0.4); q.lineTo(sd * 0.14, 0.58); q.lineTo(sd * 0.18, 0.4); }), { fill: '#f4f4f8', lw: 0.02, clear: false });
      if (art === 'tigre') for (let i = 0; i < 4; i++) for (const sd of [-1, 1]) line(g, [[sd * (0.55), -0.3 + i * 0.2], [sd * (0.35), -0.22 + i * 0.2]], 0.055);
      if (art === 'tigre') for (let i = 0; i < 3; i++) line(g, [[-0.15 + i * 0.15, -0.62], [-0.15 + i * 0.15, -0.4]], 0.045);
      if (art === 'puma') for (let i = 0; i < 5; i++) line(g, [[-0.45 + i * 0.22, 0.55], [-0.4 + i * 0.2, 0.7]], 0.02);
      break;
    }
    case 'dragon': case 'fenix': {
      for (const sd of [-1, 1]) {
        g.save(); g.scale(sd, 1);
        const wing = path((q) => { q.moveTo(0.1, -0.3); q.bezierCurveTo(0.6, -1.0, 1.1, -0.7, 1.0, -0.1); q.bezierCurveTo(0.9, 0.3, 0.7, 0.6, 0.3, 0.55); q.bezierCurveTo(0.45, 0.35, 0.35, 0.15, 0.1, 0.1); });
        sh(g, wing, { lw: 0.045, hatch: [0.9, 0.07, 0.014] });
        for (let i = 0; i < 4; i++) line(g, [[0.15, -0.2 + i * 0.1], [0.95 - i * 0.12, -0.35 + i * 0.25]], 0.025);
        g.restore();
      }
      sh(g, path((q) => { q.moveTo(0, -0.7); q.bezierCurveTo(0.2, -0.6, 0.18, -0.2, 0.1, 0.5); q.quadraticCurveTo(0, 1.0, -0.2, 0.9); q.quadraticCurveTo(-0.1, 0.5, -0.1, -0.2); q.quadraticCurveTo(-0.15, -0.55, 0, -0.7); }), { lw: 0.045, hatch: [0.3, 0.05, 0.013] });
      sh(g, path((q) => { q.moveTo(0, -0.75); q.lineTo(0.2, -0.88); q.lineTo(0.12, -0.65); q.closePath(); }), { fill: INK, lw: 0.02 });
      if (art === 'fenix') { flame(g, 0, 1.05, 0.35); flame(g, -0.2, 1.05, 0.25); flame(g, 0.2, 1.05, 0.25); }
      else { for (let i = 0; i < 5; i++) { const y = -0.5 + i * 0.18; sh(g, path((q) => { q.moveTo(-0.02, y); q.lineTo(0.08, y + 0.07); q.lineTo(-0.02, y + 0.14); q.closePath(); }), { fill: INK, lw: 0.015 }); } }
      break;
    }
    case 'reloj': {
      sh(g, path((q) => q.arc(0, 0, 0.95, 0, 7)), { lw: 0.06 });
      g.save(); g.strokeStyle = INK; g.lineWidth = 0.03; g.beginPath(); g.arc(0, 0, 0.82, 0, 7); g.stroke(); g.restore();
      const num = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
      g.save(); g.fillStyle = INK; g.font = 'bold 0.17px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6 - Math.PI / 2; g.save(); g.translate(Math.cos(a) * 0.65, Math.sin(a) * 0.65); g.rotate(a + Math.PI / 2); g.fillText(num[i], 0, 0); g.restore(); }
      g.restore();
      for (let k = 0; k < 60; k++) { const a = (k * Math.PI) / 30; const l = k % 5 === 0 ? 0.1 : 0.05; line(g, [[Math.cos(a) * 0.82, Math.sin(a) * 0.82], [Math.cos(a) * (0.82 - l), Math.sin(a) * (0.82 - l)]], 0.012); }
      sh(g, path((q) => { q.moveTo(0, 0); q.lineTo(0.06, -0.12); q.lineTo(0.0, -0.45); q.lineTo(-0.06, -0.12); q.closePath(); }), { fill: INK, lw: 0.02 });
      sh(g, path((q) => { q.moveTo(0, 0); q.lineTo(0.1, 0.03); q.lineTo(0.38, 0.12); q.lineTo(0.08, 0.1); q.closePath(); }), { fill: INK, lw: 0.02 });
      dot(g, 0, 0, 0.06);
      break;
    }
    case 'daga': dagger(g, 2.7); break;
    case 'pluma': { g.save(); g.rotate(0.12); feather(g, 2.6, 0.5); g.restore(); break; }
    case 'pluma_daga': {
      g.save(); g.translate(-0.1, 0); g.rotate(0.12); feather(g, 2.6, 0.45); g.restore();
      g.save(); g.translate(0.2, 0.2); g.rotate(-0.06); g.scale(0.8, 0.8); dagger(g, 2.5); g.restore();
      break;
    }
    case 'dagas': {
      for (const sd of [-1, 1]) { g.save(); g.rotate(sd * 0.7); g.scale(0.78, 0.78); dagger(g, 2.4); g.restore(); }
      star5(g, 0, -0.85, 0.1); star5(g, -0.9, 0.15, 0.07); star5(g, 0.9, 0.15, 0.07);
      break;
    }
    case 'mandala': {
      for (let ring = 0; ring < 3; ring++) {
        const n = 8 + ring * 4, rr = 0.3 + ring * 0.24, pl = 0.26 + ring * 0.04;
        for (let i = 0; i < n; i++) {
          const a = (i * Math.PI * 2) / n + ring * 0.2; g.save(); g.rotate(a); g.translate(0, -rr);
          sh(g, path((q) => { q.moveTo(0, pl * 0.4); q.bezierCurveTo(-pl * 0.7, -pl * 0.1, -pl * 0.35, -pl * 0.9, 0, -pl); q.bezierCurveTo(pl * 0.35, -pl * 0.9, pl * 0.7, -pl * 0.1, 0, pl * 0.4); }), { lw: 0.022, hatch: [0.5, 0.045, 0.01] });
          dot(g, 0, -pl * 0.3, 0.02); g.restore();
        }
        g.save(); g.strokeStyle = INK; g.lineWidth = 0.02; g.beginPath(); g.arc(0, 0, rr - 0.05, 0, 7); g.stroke(); g.restore();
      }
      sh(g, path((q) => q.arc(0, 0, 0.16, 0, 7)), { lw: 0.04, fill: INK });
      break;
    }
    case 'montanas': {
      sh(g, path((q) => q.arc(0.5, -0.65, 0.2, 0, 7)), { lw: 0.035, hatch: [0.4, 0.06, 0.012] });
      for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; line(g, [[0.5 + Math.cos(a) * 0.27, -0.65 + Math.sin(a) * 0.27], [0.5 + Math.cos(a) * 0.38, -0.65 + Math.sin(a) * 0.38]], 0.03); }
      const back = path((q) => { q.moveTo(-1, 0.55); q.lineTo(-0.55, -0.3); q.lineTo(-0.3, 0.0); q.lineTo(0.1, -0.5); q.lineTo(0.55, 0.1); q.lineTo(1, 0.55); q.closePath(); });
      sh(g, back, { lw: 0.045, hatch: [0.9, 0.06, 0.013] });
      const front = path((q) => { q.moveTo(-1, 0.55); q.lineTo(-0.35, -0.1); q.lineTo(-0.15, 0.1); q.lineTo(0.35, -0.55); q.lineTo(0.75, 0.0); q.lineTo(1, 0.55); q.closePath(); });
      sh(g, front, { lw: 0.05 });
      sh(g, path((q) => { q.moveTo(0.35, -0.55); q.lineTo(0.75, 0.0); q.lineTo(0.5, 0.55); q.lineTo(0.2, 0.0); q.closePath(); }), { clear: false, line: false, hatch: [0.8, 0.05, 0.014] });
      line(g, [[0.15, -0.3], [0.22, -0.2], [0.3, -0.28], [0.38, -0.18], [0.46, -0.3], [0.55, -0.12]], 0.03);
      for (let i = 0; i < 3; i++) line(g, [[-1 + i * 0.1, 0.7 + i * 0.1], [1 - i * 0.1, 0.7 + i * 0.1]], 0.03);
      break;
    }
    case 'mariposa': {
      for (const sd of [-1, 1]) {
        g.save(); g.scale(sd, 1);
        const up = path((q) => { q.moveTo(0.05, -0.1); q.bezierCurveTo(0.4, -1.1, 1.1, -0.95, 1.0, -0.35); q.bezierCurveTo(0.95, 0.0, 0.5, 0.1, 0.05, 0.0); });
        const lo = path((q) => { q.moveTo(0.05, 0.05); q.bezierCurveTo(0.7, 0.1, 0.9, 0.55, 0.6, 0.85); q.bezierCurveTo(0.35, 1.0, 0.15, 0.6, 0.05, 0.3); });
        sh(g, up, { lw: 0.05, hatch: [0.8, 0.09, 0.016] }); sh(g, lo, { lw: 0.05, hatch: [0.5, 0.09, 0.016] });
        sh(g, path((q) => q.ellipse(0.62, -0.5, 0.2, 0.26, 0.5, 0, 7)), { lw: 0.03, fill: INK });
        sh(g, path((q) => q.ellipse(0.42, 0.6, 0.12, 0.16, 0.3, 0, 7)), { lw: 0.025, fill: INK });
        for (let i = 0; i < 6; i++) dot(g, 0.75 + i * 0.035, -0.78 + i * 0.1, 0.022, INK);
        g.restore();
      }
      sh(g, path((q) => q.ellipse(0, 0.2, 0.07, 0.55, 0, 0, 7)), { lw: 0.04, fill: INK });
      curve(g, 0, -0.35, -0.2, -0.8, -0.35, -0.85, 0.03); curve(g, 0, -0.35, 0.2, -0.8, 0.35, -0.85, 0.03); dot(g, -0.35, -0.85, 0.04); dot(g, 0.35, -0.85, 0.04);
      break;
    }
    case 'caligrafia': {
      g.fillStyle = INK; g.font = 'italic 900 0.62px "Georgia", serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('Familia', 0, -0.1);
      g.save(); g.strokeStyle = INK; g.lineWidth = 0.035; g.beginPath(); g.moveTo(-0.9, 0.35); g.bezierCurveTo(-0.5, 0.2, -0.3, 0.55, 0, 0.38); g.bezierCurveTo(0.3, 0.2, 0.5, 0.55, 0.9, 0.35); g.stroke(); g.restore();
      star5(g, 0, 0.62, 0.1); dot(g, -0.9, 0.35, 0.05); dot(g, 0.9, 0.35, 0.05);
      break;
    }
    case 'laberinto': {
      g.save(); g.strokeStyle = INK; g.lineWidth = 0.07; g.lineCap = 'square'; g.lineJoin = 'miter'; g.beginPath();
      for (let r = 0; r < 4; r++) { const d = 0.9 - r * 0.22; g.moveTo(-d, d - 0.18); g.lineTo(-d, -d); g.lineTo(d, -d); g.lineTo(d, d); g.lineTo(-d + 0.2, d); }
      g.stroke(); g.restore();
      sh(g, path((q) => q.rect(-0.1, -0.1, 0.2, 0.2)), { lw: 0.04, fill: INK });
      break;
    }
    case 'tribal': {
      const spike = (x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, w: number) => {
        const L: number[][] = [], R: number[][] = [];
        for (let i = 0; i <= 24; i++) {
          const t = i / 24, mt = 1 - t;
          const x = mt ** 3 * x0 + 3 * mt * mt * t * x1 + 3 * mt * t * t * x2 + t ** 3 * x3, y = mt ** 3 * y0 + 3 * mt * mt * t * y1 + 3 * mt * t * t * y2 + t ** 3 * y3;
          const dx = 3 * mt * mt * (x1 - x0) + 6 * mt * t * (x2 - x1) + 3 * t * t * (x3 - x2), dy = 3 * mt * mt * (y1 - y0) + 6 * mt * t * (y2 - y1) + 3 * t * t * (y3 - y2);
          const len = Math.hypot(dx, dy) || 1, ww = w * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.1)), 0.8) * (1 - t * 0.55);
          L.push([x - (dy / len) * ww, y + (dx / len) * ww]); R.push([x + (dy / len) * ww, y - (dx / len) * ww]);
        }
        const p = path((q) => { L.forEach(([a, b], i) => (i ? q.lineTo(a, b) : q.moveTo(a, b))); R.reverse().forEach(([a, b]) => q.lineTo(a, b)); q.closePath(); });
        sh(g, p, { fill: INK, lw: 0.012, clear: true });
      };
      for (const sd of [-1, 1]) {
        spike(0.05 * sd, -0.9, 0.9 * sd, -0.85, 0.95 * sd, -0.2, 0.55 * sd, -0.05, 0.14);
        spike(0.06 * sd, 0.0, 0.8 * sd, 0.05, 0.85 * sd, 0.6, 0.35 * sd, 0.7, 0.13);
        spike(0.04 * sd, 0.9, 0.5 * sd, 0.8, 0.5 * sd, 0.4, 0.2 * sd, 0.3, 0.1);
      }
      sh(g, path((q) => { q.moveTo(0, -0.55); q.lineTo(0.14, -0.05); q.lineTo(0, 0.5); q.lineTo(-0.14, -0.05); q.closePath(); }), { fill: INK, lw: 0.02 });
      dot(g, 0, -0.05, 0.04, '#e8e8f0');
      break;
    }
    case 'corazon': {
      g.save(); g.translate(0, -0.05); heart(g, 0.78, RED); g.restore();
      for (const sd of [-1, 1]) { leaf(g, sd * 0.3, 0.55, 0.45, sd > 0 ? 0.3 : Math.PI - 0.3, 0.12); }
      g.save(); g.translate(0, 0.62); ribbon(g, 0.85, 0.42, 'Mamá'); g.restore();
      break;
    }
    case 'corazon_sagrado': {
      heart(g, 0.65, RED); for (let i = -1; i <= 1; i++) flame(g, i * 0.2, -0.45, 0.28);
      break;
    }
    case 'dados': {
      const die = (x: number, y: number, rot: number, pips: number[][][]) => {
        g.save(); g.translate(x, y); g.rotate(rot);
        const top = path((q) => { q.moveTo(0, -0.55); q.lineTo(0.5, -0.28); q.lineTo(0, -0.0); q.lineTo(-0.5, -0.28); q.closePath(); });
        const left = path((q) => { q.moveTo(-0.5, -0.28); q.lineTo(0, 0); q.lineTo(0, 0.58); q.lineTo(-0.5, 0.3); q.closePath(); });
        const right = path((q) => { q.moveTo(0.5, -0.28); q.lineTo(0, 0); q.lineTo(0, 0.58); q.lineTo(0.5, 0.3); q.closePath(); });
        sh(g, top, { lw: 0.04 }); sh(g, left, { lw: 0.04, hatch: [0.8, 0.07, 0.014] }); sh(g, right, { lw: 0.04, hatch: [-0.8, 0.045, 0.014] });
        for (const [px, py] of pips[0]) dot(g, px, py, 0.05);
        for (const [px, py] of pips[1]) dot(g, px, py, 0.045, '#e8e8f0');
        g.restore();
      };
      die(-0.35, -0.3, -0.15, [[[0, -0.28], [-0.2, -0.28], [0.2, -0.28]], []]);
      die(0.4, 0.35, 0.1, [[[0, -0.28], [-0.22, -0.34], [0.22, -0.22], [-0.22, -0.22], [0.22, -0.34]], []]);
      star4(g, 0.7, -0.7, 0.1); star4(g, -0.7, 0.7, 0.08);
      break;
    }
    case 'manos': {
      for (const sd of [-1, 1]) {
        g.save(); g.scale(sd, 1);
        const hand = path((q) => { q.moveTo(0.0, -1.0); q.bezierCurveTo(0.12, -0.95, 0.14, -0.7, 0.13, -0.45); q.bezierCurveTo(0.3, -0.5, 0.34, -0.25, 0.32, -0.0); q.bezierCurveTo(0.42, -0.05, 0.46, 0.2, 0.4, 0.4); q.lineTo(0.0, 0.4); q.closePath(); });
        sh(g, hand, { lw: 0.045 });
        for (const [x0, y0, x1, y1] of [[0.12, -0.9, 0.12, -0.45], [0.13, -0.45, 0.14, -0.05], [0.28, -0.4, 0.3, 0.05]]) line(g, [[x0, y0], [x1, y1]], 0.022);
        for (let i = 0; i < 3; i++) curve(g, 0.04 + i * 0.1, -0.2 + i * 0.05, 0.1 + i * 0.1, -0.15 + i * 0.05, 0.16 + i * 0.1, -0.2 + i * 0.05, 0.016);
        sh(g, path((q) => { q.moveTo(0.0, 0.1); q.bezierCurveTo(-0.2, 0.0, -0.22, 0.28, 0.0, 0.4); q.closePath(); }), { lw: 0.03, clear: false });
        const cuff = path((q) => { q.moveTo(0.0, 0.4); q.lineTo(0.46, 0.4); q.lineTo(0.5, 0.62); q.lineTo(0.0, 0.62); q.closePath(); });
        sh(g, cuff, { lw: 0.04, hatch: [0.9, 0.06, 0.014] });
        const sleeve = path((q) => { q.moveTo(0.0, 0.62); q.lineTo(0.5, 0.62); q.lineTo(0.62, 1.0); q.lineTo(0.0, 1.0); q.closePath(); });
        sh(g, sleeve, { lw: 0.04, fill: INK }); dot(g, 0.3, 0.51, 0.03);
        g.restore();
      }
      for (let i = -3; i <= 3; i++) { const a = -Math.PI / 2 + i * 0.26; line(g, [[Math.cos(a) * 0.95, Math.sin(a) * 0.95 - 0.2], [Math.cos(a) * 1.15, Math.sin(a) * 1.15 - 0.2]], 0.03); }
      break;
    }
    case 'diamante': {
      const gem = path((q) => { q.moveTo(-0.9, -0.2); q.lineTo(-0.5, -0.7); q.lineTo(0.5, -0.7); q.lineTo(0.9, -0.2); q.lineTo(0, 0.85); q.closePath(); });
      sh(g, gem, { lw: 0.055 });
      line(g, [[-0.9, -0.2], [0.9, -0.2]], 0.035);
      line(g, [[-0.5, -0.7], [-0.3, -0.2], [0, 0.85], [0.3, -0.2], [0.5, -0.7]], 0.03); line(g, [[-0.3, -0.2], [0, -0.7], [0.3, -0.2]], 0.03);
      sh(g, path((q) => { q.moveTo(-0.9, -0.2); q.lineTo(-0.3, -0.2); q.lineTo(0, 0.85); q.closePath(); }), { clear: false, line: false, hatch: [0.9, 0.05, 0.013] });
      sh(g, path((q) => { q.moveTo(0.9, -0.2); q.lineTo(0.3, -0.2); q.lineTo(0, 0.85); q.closePath(); }), { clear: false, line: false, hatch: [-0.9, 0.08, 0.013] });
      star4(g, -0.75, -0.75, 0.12); star4(g, 0.85, -0.55, 0.08); star4(g, 0.75, 0.55, 0.1);
      break;
    }
    case 'rosa_enredadera': {
      g.save(); g.translate(0, 0.45); thornVine(g, 1.5, 1); g.restore(); rose(g, 0, -0.55, 0.5, BLUE);
      break;
    }
    default: break;
  }
  g.restore();
  void tattooRoseVine; void RED;
}

export const NEW_TALL_ARTS = Array.from(TALL);
