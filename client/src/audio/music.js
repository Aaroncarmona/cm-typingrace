import { POWERS } from '@typing/shared';

// Lógica musical pura (sin Web Audio), para poder probarla.

export const BASE_BPM = 100;
export const DEFAULT_BASELINE = 35; // PPM que se asume mientras no haya historial
export const SPEED_WINDOW_MS = 3000; // ventana corta: la música reacciona en pocos segundos
export const IDLE_MS = 2500; // sin teclear tanto tiempo, la música se calma
export const IDLE_FACTOR = 0.8;

export const midiToFreq = (midi) => 440 * 2 ** ((midi - 69) / 12);

// Tres ambientes:
//  - normal: melodía suave en pentatónica mayor.
//  - sweet:  una octava arriba, timbre de campana con eco y destellos (ventaja activa).
//  - dark:   octavas graves, sierra filtrada y escala frigia (hechizo recibido).
// melody: grado de la escala por paso de corchea (16 pasos = 2 compases); null = silencio.
// bass: semitonos sobre bassRoot en cada pulso (cada 4 pasos).
const MOODS = {
  normal: {
    wave: 'triangle', root: 60, scale: [0, 2, 4, 7, 9], bassRoot: 36, bass: [0, -3, -7, -5],
    melody: [0, null, 2, 4, 3, null, 2, 0, 1, null, 3, 4, 5, 4, 2, null],
    gain: 0.1, attack: 0.012, release: 0.38, cutoff: 2600, echo: false, sparkle: false, detune: 0,
  },
  sweet: {
    wave: 'sine', root: 72, scale: [0, 2, 4, 7, 9], bassRoot: 36, bass: [0, -3, -7, -5],
    melody: [4, null, 5, 7, 6, null, 5, 4, 3, null, 5, 7, 8, 7, 5, null],
    gain: 0.09, attack: 0.008, release: 0.8, cutoff: 6000, echo: true, sparkle: true, detune: 0,
  },
  dark: {
    wave: 'sawtooth', root: 45, scale: [0, 1, 3, 5, 7, 8, 10], bassRoot: 33, bass: [0, 0, -2, -4],
    melody: [0, null, 1, null, 3, 2, null, 0, 5, null, 4, 3, 1, null, 0, null],
    gain: 0.07, attack: 0.02, release: 0.55, cutoff: 650, echo: false, sparkle: false, detune: 14,
  },
};

export const MOOD_NAMES = Object.keys(MOODS);
export const moodConfig = (mood) => MOODS[mood] ?? MOODS.normal;

function degreeToMidi(cfg, degree) {
  const n = cfg.scale.length;
  const octave = Math.floor(degree / n);
  return cfg.root + cfg.scale[((degree % n) + n) % n] + 12 * octave;
}

// Notas que suenan en un paso: melodía, bajo (cada pulso) y destello (solo "sweet").
export function noteFor(mood, step) {
  const cfg = moodConfig(mood);
  const s = ((step % 16) + 16) % 16;
  const degree = cfg.melody[s];
  return {
    freq: degree === null ? null : midiToFreq(degreeToMidi(cfg, degree)),
    bassFreq: s % 4 === 0 ? midiToFreq(cfg.bassRoot + cfg.bass[s / 4]) : null,
    sparkleFreq: cfg.sparkle && s % 4 === 2 ? midiToFreq(degreeToMidi(cfg, 9 + (s % 3))) : null,
  };
}

// Destello muy leve al estar dentro de una frase dorada: una nota aguda y suave cada medio compás.
export function shimmerFor(mood, step) {
  const cfg = moodConfig(mood);
  const s = ((step % 16) + 16) % 16;
  if (s % 8 !== 6) return null;
  return midiToFreq(degreeToMidi(cfg, cfg.scale.length + 2 + (s === 6 ? 0 : 2)) + 12);
}

// Ambiente según los efectos activos: un hechizo manda sobre una ventaja.
export function moodFor(effects, now) {
  let sweet = false;
  for (const [id, until] of Object.entries(effects ?? {})) {
    if (!(until > now) || !POWERS[id]) continue;
    if (POWERS[id].kind === 'hex') return 'dark';
    sweet = true;
  }
  return sweet ? 'sweet' : 'normal';
}

// PPM de los últimos segundos a partir de las marcas de tiempo de cada acierto. Mide sobre el tramo
// realmente tecleado (mínimo 1,5 s) para no subestimar al empezar.
export function recentWpm(timestamps, nowMs, windowMs = SPEED_WINDOW_MS) {
  const inWindow = timestamps.filter((t) => nowMs - t <= windowMs);
  if (inWindow.length === 0) return 0;
  const span = Math.min(windowMs, Math.max(1500, nowMs - Math.min(...inWindow)));
  return inWindow.length / 5 / (span / 60000);
}

// Velocidad de la melodía respecto a tu promedio, sin zona muerta: va normal (×1) en tu promedio,
// se acelera hasta ×1,5 si lo superas y se alenta hasta ×0,8 si vas más lento.
export function tempoFactor(recent, baseline) {
  if (!(baseline > 0)) return 1;
  if (!(recent > 0)) return IDLE_FACTOR;
  const ratio = recent / baseline;
  if (ratio >= 1) return 1 + Math.min(0.5, (ratio - 1) * 0.6);
  return 1 - Math.min(1 - IDLE_FACTOR, (1 - ratio) * 0.4);
}
