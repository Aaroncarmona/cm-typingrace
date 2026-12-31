import { useSyncExternalStore } from 'react';
import { GameAudio } from './engine.js';

// Instancia única de audio y ajustes de sonido (propios de cada jugador, se guardan en este navegador).
const SETTINGS_KEY = 'typing:sound';
const AVG_KEY = 'typing:avgWpm';
const DEFAULTS = { music: true, sfx: true, volume: 0.6, powerAnim: true };

export function cleanSound(raw) {
  const r = raw !== null && typeof raw === 'object' ? raw : {};
  const volume = typeof r.volume === 'number' && Number.isFinite(r.volume) ? Math.min(1, Math.max(0, r.volume)) : DEFAULTS.volume;
  return {
    music: typeof r.music === 'boolean' ? r.music : DEFAULTS.music,
    sfx: typeof r.sfx === 'boolean' ? r.sfx : DEFAULTS.sfx,
    volume,
    // Animación del icono grande al activar un poder (preferencia visual; va junto al sonido para tener un solo panel).
    powerAnim: typeof r.powerAnim === 'boolean' ? r.powerAnim : DEFAULTS.powerAnim,
  };
}

const read = (key) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* almacenamiento no disponible */
  }
};

function loadSound() {
  try {
    return cleanSound(JSON.parse(read(SETTINGS_KEY)));
  } catch {
    return cleanSound(null);
  }
}

export const audio = new GameAudio();
let state = loadSound();
const listeners = new Set();
audio.setSettings(state);
audio.setBaseline(Number(read(AVG_KEY)) || 0);

export const getSoundSettings = () => state;

export function setSoundSettings(patch) {
  state = cleanSound({ ...state, ...patch });
  write(SETTINGS_KEY, JSON.stringify(state));
  audio.setSettings(state);
  listeners.forEach((fn) => fn());
}

const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export const useSoundSettings = () => useSyncExternalStore(subscribe, getSoundSettings);

// El "promedio" de escritura es una media móvil de tus partidas: la melodía acelera cuando lo superas.
export function recordGameWpm(wpm, chars) {
  if (!(wpm > 0) || chars < 40) return;
  const prev = Number(read(AVG_KEY)) || 0;
  const avg = prev ? Math.round(prev * 0.7 + wpm * 0.3) : wpm;
  write(AVG_KEY, String(avg));
  audio.setBaseline(avg);
}

// Los navegadores solo permiten audio tras un gesto del usuario.
if (typeof window !== 'undefined') {
  const unlock = () => audio.unlock();
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
}
