import type { RadioStationId, WeaponId } from './types';
import { voiceKey } from './voice';
import type { SoundBus } from './soundscape';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterFilter: BiquadFilterNode | null = null;
  private masterGain: GainNode | null = null;
  private currentCutoff = 22000;
  private radioStation: RadioStationId = 'off';
  private radioIntervalId: number | null = null;
  private radioStep = 0;
  private tireSquealSource: AudioBufferSourceNode | null = null;
  private tireSquealGain: GainNode | null = null;
  private tireSquealFilter: BiquadFilterNode | null = null;
  private voiceAudio: HTMLAudioElement | null = null;
  private voiceManifest: Record<string, string> = {};
  private voiceManifestPromise: Promise<void> | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.ctx && !this.masterFilter) {
      this.masterFilter = this.ctx.createBiquadFilter();
      this.masterFilter.type = 'lowpass';
      this.masterFilter.frequency.setValueAtTime(this.currentCutoff, this.ctx.currentTime);
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(1.0, this.ctx.currentTime);
      this.masterFilter.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx && !this.noiseBuffer) {
      const sampleRate = this.ctx.sampleRate;
      const length = sampleRate * 1.0;
      const buffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }
    return this.ctx;
  }

  public unlock() {
    this.ensureContext();
    void this.loadVoiceManifest();
  }

  private loadVoiceManifest(): Promise<void> {
    if (this.voiceManifestPromise) return this.voiceManifestPromise;
    this.voiceManifestPromise = fetch('/audio/voices/manifest.json')
      .then((response) => response.ok ? response.json() as Promise<Record<string, string>> : {})
      .then((manifest) => { this.voiceManifest = manifest; })
      .catch(() => { this.voiceManifest = {}; });
    return this.voiceManifestPromise;
  }

  public async playVoiceLine(speaker: string, text: string) {
    if (this.muted || typeof window === 'undefined' || !speaker || !text) return;
    await this.loadVoiceManifest();
    if (this.muted) return;
    const asset = this.voiceManifest[voiceKey(speaker, text)];
    if (!asset) { this.speakLine(speaker, text); return; }
    this.stopVoice();
    const audio = new Audio(asset);
    audio.preload = 'auto';
    audio.volume = 0.92;
    this.voiceAudio = audio;
    audio.addEventListener('ended', () => { if (this.voiceAudio === audio) this.voiceAudio = null; }, { once: true });
    audio.addEventListener('error', () => { if (this.voiceAudio === audio) this.voiceAudio = null; }, { once: true });
    try { await audio.play(); } catch { if (this.voiceAudio === audio) this.voiceAudio = null; }
  }

  /** Bus de audio compartido (contexto, salida filtrada y ruido) para el paisaje sonoro. */
  public getBus(): SoundBus | null {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || !this.masterFilter) return null;
    return { ctx, out: this.masterFilter, noise: this.noiseBuffer };
  }

  // ---------- Voces (síntesis del sistema cuando no hay audio grabado) ----------
  private ttsVoices: SpeechSynthesisVoice[] = [];
  private lastBark = 0;

  private tts(): SpeechSynthesis | null {
    return typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
  }

  private spanishVoices(): SpeechSynthesisVoice[] {
    const tts = this.tts();
    if (!tts) return [];
    if (!this.ttsVoices.length) this.ttsVoices = tts.getVoices().filter((v) => /^es/i.test(v.lang));
    return this.ttsVoices;
  }

  private pickVoice(male: boolean, seed: number): SpeechSynthesisVoice | null {
    const all = this.spanishVoices();
    if (!all.length) return null;
    const maleRe = /(pablo|raul|raúl|jorge|diego|carlos|juan|alvaro|álvaro|enrique|miguel|andres|andrés|male|hombre)/i;
    const femRe = /(sabina|helena|laura|paulina|monica|mónica|elena|lucia|lucía|maria|maría|female|mujer|paloma|dalia|elvira|marisol)/i;
    const pref = (v: SpeechSynthesisVoice) => (/es-(PE|MX|US|419|CO|AR|CL)/i.test(v.lang) ? 0 : 1);
    const gendered = all.filter((v) => (male ? maleRe : femRe).test(v.name));
    const pool = (gendered.length ? gendered : all).slice().sort((a, b) => pref(a) - pref(b));
    const best = pool.filter((v) => pref(v) === pref(pool[0]));
    return best[Math.abs(seed) % best.length];
  }

  private hash(text: string): number {
    let h = 7;
    for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
    return Math.abs(h);
  }

  private speakRaw(text: string, male: boolean, seed: number, pitch: number, rate: number, volume: number) {
    const tts = this.tts();
    if (!tts || this.muted) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'es-PE';
    const voice = this.pickVoice(male, seed);
    if (voice) { u.voice = voice; u.lang = voice.lang; }
    u.pitch = Math.min(2, Math.max(0.1, pitch));
    u.rate = Math.min(1.6, Math.max(0.6, rate));
    u.volume = Math.min(1, Math.max(0, volume));
    tts.speak(u);
  }

  /** Línea de diálogo/cinemática: voz distinta según el personaje. */
  private speakLine(speaker: string, text: string) {
    const tts = this.tts();
    if (!tts) return;
    tts.cancel();
    const h = this.hash(speaker);
    const fem = /(rosa|mar[ií]a|carmen|luc[ií]a|sof[ií]a|ana|do[ñn]a|se[ñn]ora|madre|mam[áa]|abuela|enfermera|doctora|vendedora|locutora|cajera|recepcionista)/i.test(speaker);
    const lucho = /lucho/i.test(speaker);
    const pitch = lucho ? 0.62 : fem ? 1.15 + (h % 20) / 100 : 0.8 + (h % 35) / 100;
    const rate = lucho ? 0.86 : 0.98 + (h % 14) / 100;
    this.speakRaw(text, !fem, h, pitch, rate, 0.95);
  }

  /** Frase corta de un NPC (barks): volumen por distancia, sin pisar diálogos ni otros barks. */
  public bark(text: string, dist: number, seed: number, male = true) {
    const tts = this.tts();
    if (!tts || this.muted || this.voiceAudio) return;
    const now = performance.now();
    if (now - this.lastBark < 1500 || tts.speaking) return;
    const vol = Math.pow(Math.max(0, 1 - dist / 34), 1.2);
    if (vol < 0.08) return;
    this.lastBark = now;
    const h = Math.abs(seed | 0);
    this.speakRaw(text, male, h, (male ? 0.78 : 1.12) + (h % 30) / 100, 1.02 + (h % 18) / 100, vol * 0.9);
  }

  public stopVoice() {
    this.tts()?.cancel();
    if (!this.voiceAudio) return;
    this.voiceAudio.pause();
    this.voiceAudio.currentTime = 0;
    this.voiceAudio = null;
  }

  public setMuted(mute: boolean) {
    if (mute) { this.setTireSqueal(0); this.stopVoice(); }
    this.muted = mute;
    if (mute) {
      this.stopRadioLoop();
    } else if (this.radioStation !== 'off') {
      this.startRadioLoop();
    }
  }

  public setRadioStation(station: RadioStationId) {
    this.radioStation = station;
    this.stopRadioLoop();
    if (station !== 'off' && !this.muted) {
      this.startRadioLoop();
    }
  }

  private stopRadioLoop() {
    if (this.radioIntervalId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.radioIntervalId);
      this.radioIntervalId = null;
    }
  }

  private startRadioLoop() {
    if (typeof window === 'undefined' || this.radioIntervalId !== null || this.radioStation === 'off') return;
    this.radioStep = 0;
    const stepMs =
      this.radioStation === 'costa_verde_fm'
        ? 440
        : this.radioStation === 'onda_centro'
        ? 380
        : 340;
    this.radioIntervalId = window.setInterval(() => {
      if (this.muted || this.radioStation === 'off') return;
      this.playRadioBeat();
    }, stepMs);
  }

  private playRadioBeat() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const step = this.radioStep % 8;
    this.radioStep++;

    if (this.radioStation === 'costa_verde_fm') {
      // Chill coastal indie-synth chords + soft sub pulse
      const chords = [220, 261.63, 196, 174.61];
      const root = chords[Math.floor(step / 2) % chords.length];
      if (step % 2 === 0) {
        this.playTone(root, root, 'sine', 0.42, 0.028);
        this.playTone(root * 1.5, root * 1.5, 'triangle', 0.36, 0.014);
      } else {
        this.playNoise(0.05, 4200, 'highpass', 0.01);
      }
    } else if (this.radioStation === 'onda_centro') {
      // Cumbia-criolla syncopated bass & electric guitar plucks
      const bassNotes = [146.83, 174.61, 220, 164.81, 146.83, 196, 220, 130.81];
      const freq = bassNotes[step];
      this.playTone(freq, freq * 0.99, 'triangle', 0.24, 0.032);
      if (step % 2 === 1) {
        this.playTone(freq * 2, freq * 2, 'sine', 0.14, 0.016);
        this.playNoise(0.04, 3400, 'bandpass', 0.012);
      }
    } else if (this.radioStation === 'norte_urbano') {
      // Urbano / dembow bass + percussive rimshot
      if (step === 0 || step === 3 || step === 4 || step === 7) {
        this.playTone(92, 46, 'sine', 0.18, 0.042);
      }
      if (step === 2 || step === 6) {
        this.playNoise(0.06, 1800, 'bandpass', 0.018, 800);
      }
      if (step % 4 === 0) {
        const lead = step === 0 ? 329.63 : 293.66;
        this.playTone(lead, lead, 'sawtooth', 0.22, 0.012);
      }
    }
  }

  /**
   * Controls global low-pass audio filtering for Bullet Time (Weapon Wheel)
   * and interior acoustic occlusion behind closed doors.
   */
  public setAudioLowPass(cutoffHz: number) {
    if (Math.abs(cutoffHz - this.currentCutoff) < 40) return;
    this.currentCutoff = cutoffHz;
    if (this.ctx && this.masterFilter) {
      const now = this.ctx.currentTime;
      this.masterFilter.frequency.cancelScheduledValues(now);
      this.masterFilter.frequency.setTargetAtTime(cutoffHz, now, 0.05);
    }
  }

  private getOutputNode(ctx: AudioContext): AudioNode {
    return this.masterFilter ?? ctx.destination;
  }

  private playNoise(
    duration: number,
    filterFreq: number,
    filterType: BiquadFilterType,
    gainVal: number,
    endFreq?: number
  ) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, now);
    if (endFreq !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.getOutputNode(ctx));

    src.start(now);
    src.stop(now + duration);
  }

  private playTone(
    freq: number,
    endFreq: number,
    type: OscillatorType,
    duration: number,
    gainVal: number,
    delay = 0,
    bypassFilter = false
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(bypassFilter ? ctx.destination : this.getOutputNode(ctx));
    osc.start(now);
    osc.stop(now + duration);
  }

  public playWeaponFire(weaponId: WeaponId) {
    switch (weaponId) {
      case 'fists':
        this.playNoise(0.07, 900, 'bandpass', 0.1, 260);   // puñetazo al aire
        break;
      case 'bat':
      case 'crowbar':
        this.playNoise(0.12, 650, 'bandpass', 0.14, 220);
        this.playTone(210, 90, 'sine', 0.1, 0.09);
        break;
      case 'pistol':
        this.playNoise(0.11, 2200, 'lowpass', 0.22, 420);
        this.playTone(240, 65, 'triangle', 0.09, 0.2);
        break;
      case 'uzi':
        this.playNoise(0.065, 3200, 'bandpass', 0.15, 700);
        this.playTone(320, 110, 'sawtooth', 0.055, 0.11);
        break;
      case 'shotgun':
        this.playNoise(0.24, 1500, 'lowpass', 0.34, 180);
        this.playTone(130, 38, 'sawtooth', 0.18, 0.28);
        this.playTone(880, 420, 'square', 0.04, 0.05, 0.19);
        break;
      case 'rifle':
        this.playNoise(0.09, 2800, 'lowpass', 0.22, 500);
        this.playTone(290, 75, 'sawtooth', 0.08, 0.18);
        break;
      case 'sniper':
        this.playNoise(0.28, 3600, 'lowpass', 0.36, 260);
        this.playTone(360, 48, 'sawtooth', 0.24, 0.3);
        this.playTone(1120, 520, 'triangle', 0.06, 0.08, 0.25);
        break;
      case 'rpg':
        this.playNoise(0.36, 950, 'bandpass', 0.26, 260);
        this.playTone(160, 58, 'sawtooth', 0.34, 0.18);
        break;
      case 'grenade':
      case 'molotov':
        this.playNoise(0.14, 1100, 'bandpass', 0.12, 420);
        this.playTone(310, 160, 'sine', 0.12, 0.08);
        break;
    }
  }

  public playExplosion() {
    this.playNoise(0.65, 620, 'lowpass', 0.45, 70);
    this.playTone(105, 28, 'sine', 0.55, 0.38);
  }

  public playHitMarker(headshot = false) {
    if (headshot) {
      this.playTone(1760, 1280, 'triangle', 0.06, 0.11, 0, true);
      this.playTone(2200, 1480, 'sine', 0.05, 0.09, 0.03, true);
    } else {
      this.playTone(1320, 880, 'sine', 0.045, 0.08, 0, true);
    }
  }

  public playLockOn() {
    this.playTone(760, 980, 'sine', 0.04, 0.055, 0, true);
  }

  public playWheelTick() {
    this.playTone(540, 620, 'sine', 0.03, 0.04, 0, true);
  }

  public playDoorCreak() {
    this.playNoise(0.16, 480, 'bandpass', 0.12, 220);
    this.playTone(145, 195, 'triangle', 0.14, 0.07);
  }

  public playCashRegister() {
    this.playTone(880, 880, 'triangle', 0.06, 0.1, 0, true);
    this.playTone(1318.5, 1318.5, 'triangle', 0.14, 0.11, 0.05, true);
  }

  public playMeleeImpact() {
    this.playNoise(0.09, 900, 'lowpass', 0.24, 150);
    this.playTone(150, 52, 'triangle', 0.1, 0.22);
  }

  public playReload() {
    this.playTone(540, 720, 'square', 0.045, 0.06);
    this.playTone(760, 980, 'square', 0.05, 0.06, 0.16);
  }

  public playJump() {
    this.playTone(170, 340, 'sine', 0.12, 0.09);
  }

  public playDash() {
    this.playNoise(0.14, 1200, 'bandpass', 0.12, 320);
  }

  /** Original short rock intro: power-chord guitar, bass and a simple drum pulse. */
  private introRockPlayed = false;

  public playIntroRock() {
    if (this.introRockPlayed || this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.introRockPlayed = true;

    const bpm = 112;
    const beat = 60 / bpm;
    const roots = [110, 98, 130.81, 87.31];
    for (let bar = 0; bar < roots.length; bar++) {
      const root = roots[bar];
      for (let step = 0; step < 4; step++) {
        const delay = (bar * 4 + step) * beat;
        // Distorted power chords and a low bass line.
        if (step === 0 || step === 2) {
          [root, root * 1.5, root * 2].forEach((freq) => {
            this.playTone(freq, freq * 0.985, 'sawtooth', beat * 0.72, 0.035, delay);
          });
        }
        this.playTone(root / 2, root / 2, 'triangle', 0.18, 0.055, delay);
        // Kick on beats 1 and 3; snare on beats 2 and 4.
        if (step === 0 || step === 2) {
          this.playTone(105, 48, 'sine', 0.16, 0.16, delay);
        } else {
          this.playTone(190, 95, 'triangle', 0.11, 0.075, delay);
        }
        // A short high-frequency tick keeps the rock groove moving.
        this.playTone(7200, 4200, 'square', 0.025, 0.008, delay);
      }
    }
  }

  public playPickup() {
    this.playTone(523, 659, 'triangle', 0.09, 0.12);
    this.playTone(659, 987, 'triangle', 0.13, 0.12, 0.08);
  }

  public playEnterVehicle() {
    this.playTone(180, 260, 'sawtooth', 0.09, 0.09);
    this.playTone(280, 420, 'triangle', 0.11, 0.08, 0.07);
  }

  public playHorn() {
    this.playTone(349, 349, 'sawtooth', 0.22, 0.11);
    this.playTone(440, 440, 'sawtooth', 0.22, 0.1, 0.01);
  }

  public playMissionComplete() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n, 'triangle', 0.18, 0.13, idx * 0.09);
    });
  }

  /** Quejido de dolor de un NPC (tono según su voz). */
  public playNpcPain(pitch = 1) {
    this.playTone(300 * pitch, 190 * pitch, 'sawtooth', 0.1, 0.22);
    this.playTone(450 * pitch, 260 * pitch, 'triangle', 0.05, 0.16, 0.03);
  }

  public playPlayerHurt() {
    this.playTone(180, 85, 'sawtooth', 0.14, 0.14);
  }

  public playCollision(intensity = 0.6) {
    const strength = Math.max(0.15, Math.min(1, intensity));
    this.playNoise(0.16, 780, 'lowpass', 0.28 * strength, 140);
    this.playTone(115, 38, 'triangle', 0.15, 0.24 * strength);
  }

  /** Low, restrained tire scrub; avoid the piercing synthetic squeal. */
  public setTireSqueal(intensity: number) {
    const level = Math.max(0, Math.min(1, intensity));
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (level < 0.12) {
      if (this.tireSquealGain) {
        this.tireSquealGain.gain.setTargetAtTime(0, ctx.currentTime, 0.09);
        const source = this.tireSquealSource;
        this.tireSquealSource = null;
        this.tireSquealGain = null;
        this.tireSquealFilter = null;
        if (source) {
          try { source.stop(ctx.currentTime + 0.28); } catch { /* already stopped */ }
        }
      }
      return;
    }
    if (!this.tireSquealSource && this.noiseBuffer && this.masterFilter) {
      const source = ctx.createBufferSource();
      source.buffer = this.noiseBuffer;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(520, ctx.currentTime);
      filter.Q.setValueAtTime(0.42, ctx.currentTime);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, ctx.currentTime);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.getOutputNode(ctx));
      source.start();
      this.tireSquealSource = source;
      this.tireSquealFilter = filter;
      this.tireSquealGain = gain;
    }
    if (this.tireSquealGain && this.tireSquealFilter) {
      this.tireSquealGain.gain.setTargetAtTime(0.045 * level, ctx.currentTime, 0.11);
      this.tireSquealFilter.frequency.setTargetAtTime(420 + level * 520, ctx.currentTime, 0.14);
    }
  }

  public playSplash() {
    this.playNoise(0.28, 1800, 'bandpass', 0.2, 420);
    this.playTone(260, 110, 'sine', 0.16, 0.08);
  }
}

export const soundEngine = new SoundEngine();
