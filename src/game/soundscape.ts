/**
 * Paisaje sonoro del mundo (Web Audio, sin archivos): ambiente de ciudad/mar/viento/garúa,
 * aves y grillos, motores (propio y del tráfico cercano con paneo y efecto Doppler),
 * sirenas, helicóptero, pasos según superficie y ruidos puntuales.
 */

export interface SoundBus { ctx: AudioContext; out: AudioNode; noise: AudioBuffer }

export interface SoundVehicle {
  x: number; z: number; vx: number; vz: number; speed: number; maxSpeed: number; type: string; siren: boolean; id: number;
}

export interface SoundscapeInfo {
  hour: number;
  weather: string;
  indoors: boolean;
  coast: number;          // 0..1 cercanía al mar
  density: number;        // 0..1 urbanidad
  listener: { x: number; z: number; rightX: number; rightZ: number };
  player: { vehicle: SoundVehicle | null; throttle: number; boosting: boolean };
  vehicles: SoundVehicle[];
  helicopter: { x: number; z: number } | null;
}

interface Loop { src: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode }
interface Emitter { oscA: OscillatorNode; oscB: OscillatorNode; lp: BiquadFilterNode; gain: GainNode; pan: StereoPannerNode; target: number }

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export class Soundscape {
  private bus: SoundBus | null = null;
  private master: GainNode | null = null;
  private loops: Record<string, Loop> = {};
  private engine: (Emitter & { trem: GainNode; lfo: OscillatorNode; lfoGain: GainNode }) | null = null;
  private pool: Emitter[] = [];
  private sirens: Array<{ osc: OscillatorNode; osc2: OscillatorNode; lp: BiquadFilterNode; gain: GainNode; pan: StereoPannerNode }> = [];
  private heli: { loop: Loop; am: GainNode; lfo: OscillatorNode } | null = null;
  private time = 0;
  private nextBird = 3;
  private nextDog = 12;
  private nextHorn = 8;
  private lastVehicleId = -1;

  /** Crea (una vez por contexto) los lazos continuos. */
  private build(bus: SoundBus) {
    const { ctx } = bus;
    this.bus = bus;
    this.master = ctx.createGain();
    this.master.gain.value = 1;
    this.master.connect(bus.out);
    const mkLoop = (type: BiquadFilterType, freq: number, q: number): Loop => {
      const src = ctx.createBufferSource();
      src.buffer = bus.noise; src.loop = true;
      src.playbackRate.value = 0.8 + Math.random() * 0.4;
      const filter = ctx.createBiquadFilter(); filter.type = type; filter.frequency.value = freq; filter.Q.value = q;
      const gain = ctx.createGain(); gain.gain.value = 0;
      src.connect(filter); filter.connect(gain); gain.connect(this.master!);
      src.start();
      return { src, filter, gain };
    };
    this.loops = {
      rumble: mkLoop('lowpass', 210, 0.7),
      traffic: mkLoop('bandpass', 850, 0.45),
      wind: mkLoop('bandpass', 420, 0.8),
      sea: mkLoop('lowpass', 750, 0.6),
      rain: mkLoop('highpass', 3600, 0.5),
      room: mkLoop('lowpass', 160, 0.9),
      tires: mkLoop('bandpass', 1100, 0.6),
    };
    // Motor propio: dos osciladores + modulación (mototaxi/moto)
    const mkEmitter = (pan = true) => {
      const oscA = ctx.createOscillator(); oscA.type = 'sawtooth';
      const oscB = ctx.createOscillator(); oscB.type = 'square';
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 800;
      const gain = ctx.createGain(); gain.gain.value = 0;
      const p = ctx.createStereoPanner();
      const mixB = ctx.createGain(); mixB.gain.value = 0.5;
      oscA.connect(lp); oscB.connect(mixB); mixB.connect(lp);
      lp.connect(gain); gain.connect(p); p.connect(this.master!);
      oscA.start(); oscB.start();
      void pan;
      return { oscA, oscB, lp, gain, pan: p, target: 0 };
    };
    const own = mkEmitter();
    const trem = ctx.createGain(); trem.gain.value = 1;
    own.gain.disconnect(); own.gain.connect(trem); trem.connect(own.pan);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 11;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 0;
    lfo.connect(lfoGain); lfoGain.connect(trem.gain); lfo.start();
    this.engine = Object.assign(own, { trem, lfo, lfoGain });
    for (let i = 0; i < 4; i++) this.pool.push(mkEmitter());
    for (let i = 0; i < 2; i++) {
      const osc = ctx.createOscillator(); osc.type = 'square';
      const osc2 = ctx.createOscillator(); osc2.type = 'sawtooth';
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1900;
      const gain = ctx.createGain(); gain.gain.value = 0;
      const pan = ctx.createStereoPanner();
      const m2 = ctx.createGain(); m2.gain.value = 0.4;
      osc.connect(lp); osc2.connect(m2); m2.connect(lp); lp.connect(gain); gain.connect(pan); pan.connect(this.master!);
      osc.start(); osc2.start();
      this.sirens.push({ osc, osc2, lp, gain, pan });
    }
    const hl = mkLoop('bandpass', 170, 1.2);
    const am = ctx.createGain(); am.gain.value = 0;
    hl.gain.disconnect(); hl.gain.connect(am); am.connect(this.master!);
    const hlfo = ctx.createOscillator(); hlfo.frequency.value = 13;
    const hg = ctx.createGain(); hg.gain.value = 0.5;
    hlfo.connect(hg); hg.connect(hl.gain.gain); hlfo.start();
    hl.gain.gain.value = 0.5;
    this.heli = { loop: hl, am, lfo: hlfo };
  }

  private ensure(bus: SoundBus | null): boolean {
    if (!bus) {
      if (this.master && this.bus) this.master.gain.setTargetAtTime(0, this.bus.ctx.currentTime, 0.05);
      return false;
    }
    if (!this.bus || this.bus.ctx !== bus.ctx) this.build(bus);
    this.master!.gain.setTargetAtTime(1, bus.ctx.currentTime, 0.1);
    return true;
  }

  private set(param: AudioParam, v: number, tc = 0.15) {
    param.setTargetAtTime(v, this.bus!.ctx.currentTime, tc);
  }

  update(dt: number, info: SoundscapeInfo, bus: SoundBus | null) {
    if (!this.ensure(bus)) return;
    this.time += dt;
    const ctxTime = this.bus!.ctx.currentTime;
    const out = info.indoors ? 0.3 : 1;
    const hr = info.hour;
    const night = hr >= 19.5 || hr < 5.5;
    const wet = info.weather === 'garua_nocturna';
    const L = this.loops;
    this.set(L.rumble.gain.gain, (0.02 + info.density * 0.045) * (info.indoors ? 0.55 : 1) * (night ? 0.7 : 1));
    this.set(L.traffic.gain.gain, info.density * 0.022 * out * (night ? 0.55 : 1));
    this.set(L.wind.gain.gain, (0.007 + 0.008 * (0.5 + 0.5 * Math.sin(this.time * 0.45)) + (wet ? 0.006 : 0) + info.coast * 0.01) * out);
    this.set(L.sea.gain.gain, info.coast * 0.1 * (0.45 + 0.55 * (0.5 + 0.5 * Math.sin(this.time * 0.85))) * out, 0.3);
    this.set(L.rain.gain.gain, wet ? 0.014 * (info.indoors ? 0.4 : 1) : 0);
    this.set(L.room.gain.gain, info.indoors ? 0.035 : 0);

    // Motor del jugador
    const pv = info.player.vehicle;
    const e = this.engine!;
    if (pv && pv.type !== 'metropolitano_none') {
      const ratio = clamp(Math.abs(pv.speed) / Math.max(1, pv.maxSpeed), 0, 1);
      const moto = pv.type === 'moto' || pv.type === 'delivery';
      const taxi = pv.type === 'mototaxi';
      const heavy = pv.type === 'metropolitano' || pv.type === 'combi';
      const gears = moto ? 5 : heavy ? 4 : 5;
      const g = Math.min(gears - 1, Math.floor(ratio * gears));
      const within = ratio * gears - g;
      const rpm = (0.18 + 0.82 * clamp(within, 0, 1)) * (0.55 + 0.45 * info.player.throttle) + (ratio < 0.02 ? 0.05 : 0);
      const base = moto ? 66 : taxi ? 52 : heavy ? 34 : 44;
      const f = base * (1 + rpm * (moto ? 3.1 : 2.4)) * (info.player.boosting ? 1.12 : 1);
      this.set(e.oscA.frequency, f, 0.05);
      this.set(e.oscB.frequency, f * 0.5, 0.05);
      this.set(e.lp.frequency, 420 + rpm * 1700 + info.player.throttle * 500, 0.08);
      this.set(e.gain.gain, (0.03 + 0.045 * info.player.throttle + 0.02 * ratio) * (moto ? 0.85 : 1), 0.08);
      this.set(e.lfoGain.gain, taxi ? 0.4 : 0, 0.2);
      this.set(e.lfo.frequency, taxi ? 6 + rpm * 10 : 11, 0.1);
      this.set(e.pan.pan, 0, 0.1);
      // Rodadura y viento a velocidad
      this.set(L.tires.gain.gain, ratio * ratio * 0.06, 0.12);
      this.set(L.tires.filter.frequency, 700 + ratio * 1500, 0.15);
      this.lastVehicleId = pv.id;
    } else {
      this.set(e.gain.gain, 0, 0.1);
      this.set(L.tires.gain.gain, 0, 0.1);
    }

    // Motores del tráfico cercano (los 4 más próximos, con Doppler y paneo)
    const lx = info.listener.x, lz = info.listener.z;
    const cands = info.vehicles
      .filter((v) => v.id !== pv?.id && Math.abs(v.speed) > 1.2)
      .map((v) => ({ v, d: Math.hypot(v.x - lx, v.z - lz) }))
      .filter((c) => c.d < 60)
      .sort((a, b) => a.d - b.d)
      .slice(0, this.pool.length);
    this.pool.forEach((em, i) => {
      const c = cands[i];
      if (!c) { this.set(em.gain.gain, 0, 0.1); return; }
      const v = c.v;
      const ratio = clamp(Math.abs(v.speed) / Math.max(1, v.maxSpeed), 0, 1);
      const moto = v.type === 'moto' || v.type === 'delivery';
      const heavy = v.type === 'metropolitano' || v.type === 'combi';
      const dx = (v.x - lx) / Math.max(0.5, c.d), dz = (v.z - lz) / Math.max(0.5, c.d);
      const radial = v.vx * dx + v.vz * dz;               // >0: se aleja
      const doppler = 343 / (343 + radial);
      const base = (moto ? 68 : heavy ? 36 : 46) * (1 + ratio * (moto ? 2.8 : 2.2)) * doppler;
      this.set(em.oscA.frequency, base, 0.06);
      this.set(em.oscB.frequency, base * 0.5, 0.06);
      this.set(em.lp.frequency, 380 + ratio * 1200, 0.1);
      const att = Math.pow(clamp(1 - c.d / 60, 0, 1), 1.6);
      this.set(em.gain.gain, att * (0.03 + ratio * 0.035) * out, 0.1);
      this.set(em.pan.pan, clamp(dx * info.listener.rightX + dz * info.listener.rightZ, -1, 1) * 0.9, 0.1);
    });

    // Sirenas activas (ambulancia: lamento largo; patrullero: yelp rápido)
    const sirenVs = info.vehicles.filter((v) => v.siren)
      .map((v) => ({ v, d: Math.hypot(v.x - lx, v.z - lz) })).filter((c) => c.d < 170).sort((a, b) => a.d - b.d);
    this.sirens.forEach((s, i) => {
      const c = sirenVs[i];
      if (!c) { this.set(s.gain.gain, 0, 0.12); return; }
      const police = c.v.type === 'police';
      const t = this.time;
      const sweep = police ? 0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 2.6) : 0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 0.42);
      const dx = (c.v.x - lx) / Math.max(0.5, c.d), dz = (c.v.z - lz) / Math.max(0.5, c.d);
      const doppler = 343 / (343 + (c.v.vx * dx + c.v.vz * dz));
      const f = (police ? 760 + 520 * sweep : 620 + 560 * sweep) * doppler;
      this.set(s.osc.frequency, f, 0.02); this.set(s.osc2.frequency, f * 2, 0.02);
      const att = Math.pow(clamp(1 - c.d / 170, 0, 1), 1.4);
      this.set(s.gain.gain, att * 0.05 * (info.indoors ? 0.35 : 1), 0.1);
      this.set(s.pan.pan, clamp(dx * info.listener.rightX + dz * info.listener.rightZ, -1, 1) * 0.85, 0.1);
    });

    // Helicóptero
    if (this.heli) {
      if (info.helicopter) {
        const d = Math.hypot(info.helicopter.x - lx, info.helicopter.z - lz);
        this.set(this.heli.am.gain, Math.pow(clamp(1 - d / 260, 0, 1), 1.3) * 0.22 * (info.indoors ? 0.4 : 1), 0.2);
      } else this.set(this.heli.am.gain, 0, 0.3);
    }

    // Eventos esporádicos
    this.nextBird -= dt; this.nextDog -= dt; this.nextHorn -= dt;
    if (!info.indoors && this.nextBird <= 0) {
      this.nextBird = 2.5 + Math.random() * 6;
      if (info.coast > 0.35 && !night) this.gull(ctxTime);
      else if (night) this.cricket(ctxTime);
      else if (hr > 5.5 && hr < 18.5 && info.density < 0.85) this.chirp(ctxTime);
    }
    if (!info.indoors && night && this.nextDog <= 0) { this.nextDog = 11 + Math.random() * 20; this.dog(ctxTime); }
    if (!info.indoors && info.density > 0.5 && this.nextHorn <= 0) { this.nextHorn = 7 + Math.random() * 16; this.farHorn(ctxTime); }
  }

  private tone(f0: number, f1: number, type: OscillatorType, t: number, dur: number, g: number, pan = 0, lp?: number) {
    const ctx = this.bus!.ctx;
    const osc = ctx.createOscillator(); osc.type = type;
    osc.frequency.setValueAtTime(f0, t); osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const gain = ctx.createGain(); gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(g, t + dur * 0.15); gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const p = ctx.createStereoPanner(); p.pan.value = pan;
    let node: AudioNode = osc;
    if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; osc.connect(f); node = f; }
    node.connect(gain); gain.connect(p); p.connect(this.master!);
    osc.start(t); osc.stop(t + dur + 0.05);
  }

  private chirp(t: number) {
    const pan = Math.random() * 1.6 - 0.8;
    const base = 2600 + Math.random() * 1800;
    const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) this.tone(base * (1 + Math.random() * 0.25), base * (0.8 + Math.random() * 0.5), 'sine', t + i * 0.11, 0.08, 0.018, pan);
  }
  private gull(t: number) {
    const pan = Math.random() * 1.6 - 0.8;
    this.tone(1250, 780, 'sawtooth', t, 0.45, 0.014, pan, 2400);
    this.tone(1180, 700, 'sawtooth', t + 0.5, 0.4, 0.012, pan, 2400);
  }
  private cricket(t: number) {
    const pan = Math.random() * 1.6 - 0.8;
    for (let i = 0; i < 8; i++) this.tone(4300, 4300, 'sine', t + i * 0.07, 0.04, 0.008, pan);
  }
  private dog(t: number) {
    const pan = Math.random() * 1.6 - 0.8;
    for (let i = 0; i < 2 + Math.floor(Math.random() * 2); i++) {
      this.tone(330, 190, 'sawtooth', t + i * 0.32, 0.18, 0.022, pan, 1100);
    }
  }
  private farHorn(t: number) {
    const pan = Math.random() * 1.6 - 0.8;
    this.tone(392, 392, 'sawtooth', t, 0.28, 0.012, pan, 900);
    this.tone(494, 494, 'sawtooth', t, 0.28, 0.01, pan, 900);
  }

  private burst(freq: number, type: BiquadFilterType, dur: number, g: number, q = 0.9, pan = 0, delay = 0) {
    if (!this.bus) return;
    const { ctx, noise } = this.bus;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource(); src.buffer = noise;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const gain = ctx.createGain(); gain.gain.setValueAtTime(g, t); gain.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    const p = ctx.createStereoPanner(); p.pan.value = pan;
    src.connect(f); f.connect(gain); gain.connect(p); p.connect(this.master!);
    src.start(t, Math.random() * 0.5, dur + 0.02);
  }

  /** Paso: depende de la superficie y la velocidad. */
  footstep(bus: SoundBus | null, surface: string, speed: number, indoors: boolean, left: boolean) {
    if (!this.ensure(bus)) return;
    const v = clamp(speed / 6.2, 0.35, 1.5);
    const pan = (left ? -0.12 : 0.12);
    const s = surface.toLowerCase();
    if (s.includes('arena') || s.includes('playa') || s.includes('ripio')) {
      this.burst(2400, 'highpass', 0.1, 0.05 * v, 0.6, pan);
      this.burst(500, 'lowpass', 0.08, 0.04 * v, 0.7, pan);
    } else if (s.includes('tierra') || s.includes('pasto') || s.includes('césped') || s.includes('parque')) {
      this.burst(700, 'lowpass', 0.09, 0.06 * v, 0.7, pan);
    } else if (indoors) {
      this.burst(380, 'bandpass', 0.07, 0.07 * v, 1.2, pan);
      this.tone(120, 70, 'sine', this.bus!.ctx.currentTime, 0.07, 0.04 * v, pan);
    } else {
      this.burst(1700, 'bandpass', 0.045, 0.06 * v, 1.1, pan);
      this.tone(150, 75, 'sine', this.bus!.ctx.currentTime, 0.06, 0.035 * v, pan);
    }
  }

  /** Cuerpo cayendo / golpe contra el suelo. */
  bodyThud(bus: SoundBus | null, intensity: number, pan = 0) {
    if (!this.ensure(bus)) return;
    const g = clamp(intensity, 0.1, 1);
    this.tone(95, 38, 'sine', this.bus!.ctx.currentTime, 0.2, 0.2 * g, pan);
    this.burst(260, 'lowpass', 0.12, 0.14 * g, 0.7, pan);
  }

  /** Impacto de bala contra pared/suelo con rebote metálico. */
  bulletImpact(bus: SoundBus | null, dist: number, pan = 0) {
    if (!this.ensure(bus)) return;
    const g = Math.pow(clamp(1 - dist / 70, 0, 1), 1.3);
    if (g < 0.02) return;
    this.burst(2600, 'bandpass', 0.05, 0.12 * g, 1.4, pan);
    this.tone(1900, 900, 'sine', this.bus!.ctx.currentTime + 0.01, 0.14, 0.03 * g, pan);
  }

  glassBreak(bus: SoundBus | null, dist: number, pan = 0) {
    if (!this.ensure(bus)) return;
    const g = Math.pow(clamp(1 - dist / 80, 0, 1), 1.2);
    for (let i = 0; i < 6; i++) this.burst(3200 + Math.random() * 3000, 'highpass', 0.12, 0.09 * g, 0.8, pan, i * 0.03);
  }

  /** Lanzamiento: silbido del objeto cortando el aire. */
  throwWhoosh(bus: SoundBus | null, dist: number, pan = 0) {
    if (!this.ensure(bus)) return;
    const g = Math.pow(clamp(1 - dist / 90, 0, 1), 1.1);
    this.burst(900, 'bandpass', 0.35, 0.1 * g, 1.2, pan);
    this.tone(500, 1400, 'sine', this.bus!.ctx.currentTime, 0.3, 0.02 * g, pan);
  }

  /** Banda de pinchos que cae y se despliega: metal que repiquetea. */
  stripClatter(bus: SoundBus | null, dist: number, pan = 0) {
    if (!this.ensure(bus)) return;
    const g = Math.pow(clamp(1 - dist / 110, 0, 1), 1.1);
    for (let i = 0; i < 9; i++) this.burst(2800 + Math.random() * 3200, 'bandpass', 0.06, 0.1 * g, 2.2, pan, i * 0.045);
    this.tone(210, 90, 'triangle', this.bus!.ctx.currentTime, 0.2, 0.08 * g, pan);
  }

  /** Neumático reventado por los pinchos. */
  tireBurst(bus: SoundBus | null) {
    if (!this.ensure(bus)) return;
    this.burst(1400, 'highpass', 0.25, 0.28, 0.7);
    this.tone(160, 50, 'sawtooth', this.bus!.ctx.currentTime, 0.3, 0.08);
  }

  doorClose(bus: SoundBus | null) {
    if (!this.ensure(bus)) return;
    this.burst(240, 'lowpass', 0.14, 0.16, 0.8);
    this.tone(110, 60, 'sine', this.bus!.ctx.currentTime, 0.12, 0.1);
  }

  /** Claxon de un vehículo del tráfico (distancia y paneo). */
  honk(bus: SoundBus | null, dist: number, pan: number, high = false) {
    if (!this.ensure(bus)) return;
    const g = Math.pow(clamp(1 - dist / 90, 0, 1), 1.3) * 0.09;
    if (g < 0.004) return;
    const t = this.bus!.ctx.currentTime;
    const f = high ? 520 : 400;
    this.tone(f, f, 'sawtooth', t, 0.3, g, pan, 1600);
    this.tone(f * 1.26, f * 1.26, 'sawtooth', t, 0.3, g * 0.9, pan, 1600);
  }
}
