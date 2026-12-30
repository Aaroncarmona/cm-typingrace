import { POWER_IDS } from './powers.js';

export const MODES = ['race', 'time'];
export const ERROR_MODES = ['backspace', 'retype'];
export const DURATIONS = [30, 60, 120];
export const MAX_PLAYERS = 8;
export const NAME_MAX = 16;
export const COUNTDOWN_SECONDS = 3;
export const RACE_GRACE_SECONDS = 30;
// Caracteres por segundo por texto de modo Tiempo (~ 144 PPM), con margen.
export const TIME_MODE_CPS = 12;

export const DEFAULT_SETTINGS = {
  mode: 'race',
  lang: 'es',
  level: 'principiante',
  duration: 60,
  errorMode: 'backspace',
  powersEnabled: true,
  powers: [...POWER_IDS],
};

export const MODE_LABELS = { race: 'Carrera', time: 'Tiempo' };
export const ERROR_MODE_LABELS = {
  backspace: 'Borrar para corregir',
  retype: 'Escribir la letra correcta',
};
export const LANG_LABELS = { es: 'Español', en: 'English' };
export const LEVEL_LABELS = {
  principiante: 'Principiante',
  intermedio: 'Intermedio',
  avanzado: 'Avanzado',
};
