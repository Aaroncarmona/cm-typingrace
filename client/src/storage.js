import { DEFAULT_SETTINGS, DURATIONS, ERROR_MODES, LANGS, LEVELS, MODES, POWER_IDS, THEME_IDS } from '@typing/shared';

const KEY = 'typing:name';

export function loadName() {
  try {
    return localStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveName(name) {
  try {
    localStorage.setItem(KEY, name);
  } catch {
    /* almacenamiento no disponible */
  }
}

// Devuelve ajustes válidos: lo que no sea reconocible vuelve al valor por defecto.
export function cleanSettings(raw) {
  const d = DEFAULT_SETTINGS;
  const r = raw !== null && typeof raw === 'object' ? raw : {};
  const pick = (list, value, fallback) => (list.includes(value) ? value : fallback);
  return {
    mode: pick(MODES, r.mode, d.mode),
    lang: pick(LANGS, r.lang, d.lang),
    level: pick(LEVELS, r.level, d.level),
    // Antes se guardaba una sola categoría (`theme`); ahora es una lista (`themes`).
    themes: THEME_IDS.filter((id) => (Array.isArray(r.themes) ? r.themes : r.theme ? [r.theme] : []).includes(id)),
    duration: pick(DURATIONS, r.duration, d.duration),
    errorMode: pick(ERROR_MODES, r.errorMode, d.errorMode),
    powersEnabled: typeof r.powersEnabled === 'boolean' ? r.powersEnabled : d.powersEnabled,
    powers: Array.isArray(r.powers) ? POWER_IDS.filter((id) => r.powers.includes(id)) : [...d.powers],
  };
}

// scope: 'solo' (práctica en solitario) o 'room' (última configuración usada al crear una sala).
const settingsKey = (scope) => `typing:settings:${scope}`;

export function loadSettings(scope) {
  try {
    return cleanSettings(JSON.parse(localStorage.getItem(settingsKey(scope))));
  } catch {
    return cleanSettings(null);
  }
}

export function saveSettings(scope, settings) {
  try {
    localStorage.setItem(settingsKey(scope), JSON.stringify(cleanSettings(settings)));
  } catch {
    /* almacenamiento no disponible */
  }
}
