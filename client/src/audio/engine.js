import {
  BASE_BPM,
  DEFAULT_BASELINE,
  IDLE_FACTOR,
  IDLE_MS,
  MOOD_NAMES,
  SPEED_WINDOW_MS,
  moodConfig,
  noteFor,
  recentWpm,
  shimmerFor,
  tempoFactor,
} from './music.js';

const defaultFactory = () => {
  const Ctx = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (!Ctx) return null;
  try {
    return new Ctx();
  } catch {
    return null;
  }
};

const LOOKAHEAD_S = 0.15;
const TICK_MS = 25;
const TEMPO_EASE = 0.3; // qué tan rápido sigue el tempo a tu velocidad (por paso)
const MIX_EASE = 0.22; // cuánto se acerca el ambiente a su destino en cada paso (cambio suave, ~2 s)
const GOLD_EASE = 0.28;
const FADE_S = 0.35; // constante de tiempo de los fundidos de volumen
const TAIL_MS = 1600; // la música sigue sonando mientras se desvanece al parar

// Cambia un parámetro de audio con suavidad (o directo si el navegador no lo soporta).
function ease(param, value, ctx, timeConstant = FADE_S) {
  if (typeof param.setTargetAtTime === 'function') param.setTargetAtTime(value, ctx.currentTime, timeConstant);
  else param.value = value;
}

/**
 * Música y efectos con Web Audio, sin archivos de audio.
 * No hace nada si el navegador no tiene AudioContext o si el sonido está desactivado.
 */
export class GameAudio {
  constructor({ ctxFactory = defaultFactory, now = () => Date.now() } = {}) {
    this.ctxFactory = ctxFactory;
    this.now = now;
    this.ctx = null;
    this.settings = { music: true, sfx: true, volume: 0.6 };
    this.mood = 'normal';
    this.mix = Object.fromEntries(MOOD_NAMES.map((m) => [m, m === 'normal' ? 1 : 0]));
    this.goldTarget = 0;
    this.goldMix = 0;
    this.tail = false;
    this.tailTimer = null;
    this.scale = 1; // volumen relativo del efecto que se está programando
    this.baseline = DEFAULT_BASELINE;
    this.keys = [];
    this.wantMusic = false;
    this.timer = null;
    this.step = 0;
    this.nextTime = 0;
    this.factor = 1;
  }

  // Los navegadores solo dejan sonar tras un gesto del usuario: se llama desde clics y teclas.
  unlock() {
    if (!this.ctx) {
      const ctx = this.ctxFactory();
      if (!ctx) return false;
      this.ctx = ctx;
      this.buildGraph();
      this.syncMusic(); // la música pudo pedirse antes del primer gesto
    }
    if (this.ctx.state === 'suspended') this.ctx.resume?.();
    return true;
  }

  buildGraph() {
    const { ctx } = this;
    this.master = ctx.createGain();
    this.musicBus = ctx.createGain();
    this.sfxBus = ctx.createGain();
    this.musicBus.connect(this.master);
    this.sfxBus.connect(this.master);
    this.master.connect(ctx.destination);

    // Eco para el ambiente dulce.
    this.echoIn = ctx.createGain();
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.27;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.35;
    const wet = ctx.createGain();
    wet.gain.value = 0.3;
    this.echoIn.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(wet);
    wet.connect(this.musicBus);

    this.noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.4), ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    this.applyVolume();
  }

  applyVolume() {
    if (!this.ctx) return;
    const { ctx } = this;
    const musicOn = this.settings.music && this.wantMusic;
    ease(this.master.gain, this.settings.volume, ctx, 0.05);
    ease(this.musicBus.gain, musicOn ? 1 : 0, ctx, musicOn ? 0.3 : 0.5); // entra y sale con fundido
    ease(this.sfxBus.gain, this.settings.sfx ? 1 : 0, ctx, 0.05);
  }

  setSettings(patch) {
    this.settings = { ...this.settings, ...patch };
    this.applyVolume();
    this.syncMusic();
  }

  setBaseline(wpm) {
    this.baseline = wpm > 0 ? wpm : DEFAULT_BASELINE;
  }

  setMood(mood) {
    this.mood = mood;
  }

  // Dentro de una frase dorada la música se ilumina muy levemente.
  setGold(on) {
    const target = on ? 1 : 0;
    if (target === this.goldTarget) return;
    this.goldTarget = target;
    if (on) this.play('gold');
  }

  // ---------- música ----------
  startMusic() {
    this.wantMusic = true;
    clearTimeout(this.tailTimer);
    this.tail = false;
    this.applyVolume();
    this.syncMusic();
  }

  // Al parar, la música se desvanece en vez de cortarse de golpe.
  stopMusic() {
    this.wantMusic = false;
    this.applyVolume();
    if (this.ctx && this.timer) {
      this.tail = true;
      clearTimeout(this.tailTimer);
      this.tailTimer = setTimeout(() => {
        this.tail = false;
        this.syncMusic();
      }, TAIL_MS);
    }
    this.syncMusic();
  }

  syncMusic() {
    const should = (this.wantMusic || this.tail) && this.settings.music && !!this.ctx;
    if (should && !this.timer) {
      this.nextTime = this.ctx.currentTime + 0.05;
      this.timer = setInterval(() => this.schedule(), TICK_MS);
    } else if (!should && this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  // Tempo objetivo según tu velocidad reciente frente a tu promedio. Si dejas de teclear, se calma.
  targetFactor() {
    const t = this.now();
    this.keys = this.keys.filter((k) => t - k <= SPEED_WINDOW_MS * 2);
    const last = this.keys.at(-1);
    if (last === undefined || t - last > IDLE_MS) return IDLE_FACTOR;
    return tempoFactor(recentWpm(this.keys, t), this.baseline);
  }

  get bpm() {
    return BASE_BPM * this.factor;
  }

  schedule() {
    const { ctx } = this;
    while (this.nextTime < ctx.currentTime + LOOKAHEAD_S) {
      this.updateMix();
      this.playStep(this.step, this.nextTime);
      this.factor += (this.targetFactor() - this.factor) * TEMPO_EASE; // sigue tu ritmo con suavidad
      this.nextTime += 60 / this.bpm / 2; // corcheas
      this.step += 1;
    }
  }

  // Acerca poco a poco cada ambiente a su destino: al cambiar, uno se desvanece mientras entra el otro.
  updateMix() {
    for (const m of MOOD_NAMES) {
      const target = m === this.mood ? 1 : 0;
      const diff = target - this.mix[m];
      this.mix[m] = Math.abs(diff) < 0.01 ? target : this.mix[m] + diff * MIX_EASE;
    }
    const gd = this.goldTarget - this.goldMix;
    this.goldMix = Math.abs(gd) < 0.01 ? this.goldTarget : this.goldMix + gd * GOLD_EASE;
  }

  playStep(step, t) {
    // Intensidad según tu velocidad: más rápido = más volumen y brillo (y percusión); más lento = más suave.
    const energy = this.factor - 1; // de -0,2 (calmado) a +0,5 (muy rápido)
    const volume = 1 + energy * 0.6;
    const bright = (1 + 0.4 * this.goldMix) * (1 + energy); // además, las frases doradas abren un poco el timbre
    for (const mood of MOOD_NAMES) {
      const w = this.mix[mood];
      if (w < 0.04) continue;
      const cfg = moodConfig(mood);
      const n = noteFor(mood, step);
      const gain = cfg.gain * w * volume;
      if (n.freq) this.tone(cfg.wave, n.freq, t, cfg, gain, 0, bright);
      if (cfg.detune && n.freq) this.tone(cfg.wave, n.freq, t, cfg, gain * 0.6, cfg.detune, bright);
      if (n.bassFreq) {
        this.tone(cfg.wave === 'sawtooth' ? 'sawtooth' : 'sine', n.bassFreq, t, { ...cfg, release: cfg.release * 1.6 }, gain * 1.3, 0, bright);
      }
      if (n.sparkleFreq) this.tone('sine', n.sparkleFreq, t, { ...cfg, release: 0.5, attack: 0.004 }, gain * 0.55, 0, bright);
    }
    // Si vas rápido se suma un platillo suave a contratiempo; cuanto más rápido, más se nota.
    if (this.factor > 1.12 && step % 2 === 1) this.hat(t, 0.02 + (this.factor - 1.12) * 0.1);
    if (this.goldMix > 0.04) {
      const f = shimmerFor(this.mood, step);
      if (f) this.tone('sine', f, t, { attack: 0.06, release: 1.2, cutoff: 7000, echo: true }, 0.04 * this.goldMix);
    }
  }

  hat(t, gain) {
    const { ctx } = this;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 7000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.musicBus);
    src.start(t);
    src.stop(t + 0.06);
  }

  tone(wave, freq, t, cfg, gain, detune = 0, cutoffMul = 1) {
    const { ctx } = this;
    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.value = freq;
    if (detune) osc.detune.value = detune;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cfg.cutoff * cutoffMul;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + cfg.attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + cfg.release);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.musicBus);
    if (cfg.echo) g.connect(this.echoIn);
    osc.start(t);
    osc.stop(t + cfg.release + 0.05);
  }

  // ---------- efectos ----------
  // Cada pulsación: los aciertos alimentan el cálculo de velocidad y suena un tic suave;
  // un fallo suena como un tipeo malo.
  keystroke(ok) {
    if (ok) this.keys.push(this.now());
    this.play(ok ? 'key' : 'error');
  }

  // `scale` baja el volumen del efecto (por ejemplo, el hechizo que lanzas tú suena más suave que el que recibes).
  play(name, scale = 1) {
    if (!this.settings.sfx || !this.unlock()) return;
    this.scale = scale;
    try {
      this.playEffect(name, this.ctx.currentTime);
    } finally {
      this.scale = 1;
    }
  }

  playEffect(name, t) {
    if (name.startsWith('power:')) return this.powerSound(name.slice('power:'.length), t);
    switch (name) {
      case 'key': return this.blip(t, 620 + Math.random() * 140, 0.03, 'triangle', 0.05);
      case 'error': return this.thud(t);
      case 'gain': return this.arpeggio(t, [72, 76, 79, 84], 0.07, 'sine', 0.12);
      case 'use': return this.sweep(t, 300, 1400, 0.3, 0.1);
      case 'chat': return this.blip(t, 880, 0.12, 'sine', 0.06);
      case 'intro': return this.introSound(t); // la ficha del texto: aviso de que viene la cuenta regresiva
      case 'count': return this.blip(t, 523.25, 0.2, 'sine', 0.15); // cuenta regresiva: 3, 2, 1
      case 'go': return this.arpeggio(t, [72, 79, 84], 0.05, 'triangle', 0.17); // ¡ya!
      case 'gold': return this.arpeggio(t, [79, 84], 0.09, 'sine', 0.04);
      case 'block': return this.arpeggio(t, [88, 95], 0.06, 'triangle', 0.1);
      case 'hit': return this.boom(t);
      case 'finish': return this.arpeggio(t, [60, 64, 67, 72, 76], 0.1, 'triangle', 0.13);
      default: return undefined;
    }
  }

  env(t, dur, peak, attack = 0.004) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak * this.scale, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.sfxBus);
    return g;
  }

  blip(t, freq, dur, wave, peak) {
    const osc = this.ctx.createOscillator();
    osc.type = wave;
    osc.frequency.value = freq;
    osc.connect(this.env(t, dur, peak));
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  arpeggio(t, midis, gap, wave, peak) {
    midis.forEach((m, i) => this.blip(t + i * gap, 440 * 2 ** ((m - 69) / 12), 0.35, wave, peak));
  }

  // Tipeo malo: golpe sordo de ruido filtrado más un tono grave que baja.
  // Ráfaga de ruido filtrado; `sweepTo` mueve el filtro durante la ráfaga.
  noiseBurst(t, { dur, type, freq, peak, attack = 0.004, sweepTo = null }) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    if (sweepTo !== null) {
      filter.frequency.setValueAtTime?.(freq, t);
      filter.frequency.exponentialRampToValueAtTime?.(sweepTo, t + dur);
    }
    src.connect(filter);
    filter.connect(this.env(t, dur, peak, attack));
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  // Aviso de "ya va a empezar": un gong grave que se abre y una subida de tono que invita a prepararse.
  // Es más largo y más solemne que los tics de la cuenta regresiva, para distinguirlo sin mirar.
  introSound(t) {
    this.blip(t, 196, 1.1, 'sine', 0.16);
    this.blip(t, 392, 0.9, 'triangle', 0.09);
    this.sweep(t + 0.05, 220, 880, 0.55, 0.07);
    this.blip(t + 0.6, 659, 0.5, 'sine', 0.1);
  }

  // Cada poder tiene su firma sonora para reconocerlo sin mirar la pantalla:
  //  ventajas: suenan brillantes y hacia arriba. hechizos: suenan más oscuros, huecos o inquietantes.
  powerSound(id, t) {
    switch (id) {
      case 'jump': // zumbido que sube de golpe, con un "ping" al final
        this.sweep(t, 250, 1900, 0.16, 0.13);
        return this.blip(t + 0.17, 1568, 0.12, 'square', 0.05);
      case 'shield': // golpe metálico con campana
        this.blip(t, 165, 0.25, 'sine', 0.16);
        this.blip(t, 1320, 0.6, 'triangle', 0.12);
        return this.blip(t, 1976, 0.6, 'sine', 0.08);
      case 'mercy': // destellos que suben, como polvo de estrellas
        return this.arpeggio(t, [84, 88, 91, 96, 100], 0.05, 'sine', 0.09);
      case 'easy': // "nivel superado" de videojuego
        return this.arpeggio(t, [76, 83, 88, 95], 0.07, 'square', 0.06);
      case 'fog': // soplo de aire que se apaga, con un zumbido grave
        this.noiseBurst(t, { dur: 0.9, type: 'lowpass', freq: 2400, sweepTo: 250, peak: 0.22, attack: 0.25 });
        return this.blip(t, 110, 0.9, 'sine', 0.08);
      case 'scramble': // notas que saltan sin orden
        return [660, 880, 523, 1047, 740, 988, 587].forEach((f, i) => this.blip(t + i * 0.045, f, 0.12, 'square', 0.05));
      case 'freeze': // crujido de hielo y cristales que caen
        this.noiseBurst(t, { dur: 0.09, type: 'highpass', freq: 3500, peak: 0.2, attack: 0.002 });
        return [2093, 1760, 1397].forEach((f, i) => this.blip(t + 0.03 + i * 0.06, f, 0.5, 'sine', 0.07));
      case 'dots': // tres golpes graves y un poco desafinados, como puntos en código morse
        return [0, 0.13, 0.26].forEach((d) => {
          this.blip(t + d, 196, 0.18, 'sine', 0.16);
          this.blip(t + d, 208, 0.18, 'sine', 0.08);
        });
      default:
        return undefined;
    }
  }

  thud(t) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 500;
    src.connect(filter);
    filter.connect(this.env(t, 0.13, 0.22, 0.002));
    src.start(t);
    src.stop(t + 0.15);

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 150;
    osc.frequency.setValueAtTime?.(150, t);
    osc.frequency.exponentialRampToValueAtTime?.(70, t + 0.14);
    osc.connect(this.env(t, 0.15, 0.1, 0.002));
    osc.start(t);
    osc.stop(t + 0.17);
  }

  // Hechizo recibido: golpe grave con un intervalo disonante.
  boom(t) {
    [[70, 'sine', 0.3], [74, 'sawtooth', 0.12], [99, 'sawtooth', 0.08]].forEach(([midi, wave, peak]) => {
      const osc = this.ctx.createOscillator();
      osc.type = wave;
      osc.frequency.value = 440 * 2 ** ((midi - 12 * 3 - 69) / 12);
      osc.connect(this.env(t, 0.7, peak, 0.01));
      osc.start(t);
      osc.stop(t + 0.75);
    });
  }

  sweep(t, from, to, dur, peak) {
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = from;
    osc.frequency.setValueAtTime?.(from, t);
    osc.frequency.exponentialRampToValueAtTime?.(to, t + dur);
    osc.connect(this.env(t, dur + 0.1, peak, 0.02));
    osc.start(t);
    osc.stop(t + dur + 0.12);
  }
}
