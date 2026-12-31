import { DEFAULT_SETTINGS, DURATIONS, ERROR_MODES, LANGS, LEVELS, MODES, NAME_MAX, POWER_IDS, THEME_IDS } from '@typing/shared';

export class RoomError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

// Limpia el nombre: sin caracteres de control, espacios colapsados, máx. NAME_MAX.
export function sanitizeName(raw) {
  if (typeof raw !== 'string') throw new RoomError('BAD_NAME', 'Escribe un nombre válido.');
  const name = raw
    .replace(/[\p{Cc}\p{Cf}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, NAME_MAX)
    .trim();
  if (!name) throw new RoomError('BAD_NAME', 'Escribe un nombre válido.');
  return name;
}

export const CHAT_MAX = 200;

// Mensaje de chat: sin caracteres de control, espacios colapsados y con tope de longitud.
export function sanitizeChat(raw) {
  if (typeof raw !== 'string') throw new RoomError('BAD_INPUT', 'Mensaje no válido.');
  const text = raw
    .replace(/[\p{Cc}\p{Cf}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, CHAT_MAX)
    .trim();
  if (!text) throw new RoomError('EMPTY', 'Escribe un mensaje.');
  return text;
}

export function normalizeCode(raw) {
  if (typeof raw !== 'string') throw new RoomError('BAD_CODE', 'Código de sala no válido.');
  const code = raw.trim().toUpperCase();
  if (!/^[A-Z]{4}$/.test(code)) throw new RoomError('BAD_CODE', 'El código debe tener 4 letras.');
  return code;
}

export function mergeSettings(current, patch) {
  if (patch === null || typeof patch !== 'object') {
    throw new RoomError('BAD_INPUT', 'Ajustes no válidos.');
  }
  const next = { ...current };
  if ('mode' in patch) {
    if (!MODES.includes(patch.mode)) throw new RoomError('BAD_INPUT', 'Modo no válido.');
    next.mode = patch.mode;
  }
  if ('lang' in patch) {
    if (!LANGS.includes(patch.lang)) throw new RoomError('BAD_INPUT', 'Idioma no válido.');
    next.lang = patch.lang;
  }
  if ('level' in patch) {
    if (!LEVELS.includes(patch.level)) throw new RoomError('BAD_INPUT', 'Nivel no válido.');
    next.level = patch.level;
  }
  if ('themes' in patch) {
    const list = patch.themes;
    if (!Array.isArray(list) || list.length > THEME_IDS.length || !list.every((t) => THEME_IDS.includes(t))) {
      throw new RoomError('BAD_INPUT', 'Lista de categorías no válida.');
    }
    next.themes = THEME_IDS.filter((id) => list.includes(id)); // sin duplicados y en orden estable
  }
  if ('duration' in patch) {
    if (!DURATIONS.includes(patch.duration)) throw new RoomError('BAD_INPUT', 'Duración no válida.');
    next.duration = patch.duration;
  }
  if ('errorMode' in patch) {
    if (!ERROR_MODES.includes(patch.errorMode)) throw new RoomError('BAD_INPUT', 'Modo de corrección no válido.');
    next.errorMode = patch.errorMode;
  }
  if ('powersEnabled' in patch) {
    if (typeof patch.powersEnabled !== 'boolean') throw new RoomError('BAD_INPUT', 'Valor de poderes no válido.');
    next.powersEnabled = patch.powersEnabled;
  }
  if ('powers' in patch) {
    const list = patch.powers;
    if (!Array.isArray(list) || list.length > POWER_IDS.length || !list.every((p) => POWER_IDS.includes(p))) {
      throw new RoomError('BAD_INPUT', 'Lista de poderes no válida.');
    }
    next.powers = POWER_IDS.filter((id) => list.includes(id)); // sin duplicados y en orden estable
  }
  return next;
}

export const initialSettings = () => ({ ...DEFAULT_SETTINGS, powers: [...DEFAULT_SETTINGS.powers], themes: [...DEFAULT_SETTINGS.themes] });

// Limitador simple por ventana fija: permite `limit` llamadas por `windowMs` y clave.
export function createRateLimiter({ limit, windowMs, now = Date.now }) {
  const buckets = new Map();
  return function allow(key) {
    const t = now();
    const b = buckets.get(key);
    if (!b || t - b.start >= windowMs) {
      buckets.set(key, { start: t, count: 1 });
      return true;
    }
    b.count += 1;
    return b.count <= limit;
  };
}
