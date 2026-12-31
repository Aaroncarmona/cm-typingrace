import { POWER_IDS } from './powers.js';

// Colores de jugador (sala y chat). Cada nombre tiene uno estable en el chat.
export const PLAYER_COLORS = ['#e5484d', '#3e63dd', '#f5a524', '#8e4ec6', '#12a594', '#e93d82', '#0090ff', '#978365'];

export const MODES = ['race', 'time'];
// 'retype' es el modo Ratatype (el valor por defecto): se conserva el id para no romper ajustes guardados.
export const ERROR_MODES = ['retype', 'backspace', 'edclub'];
export const DURATIONS = [30, 60, 120];
// Puntos por puesto en cada partida de una sala (el 7.º en adelante suma 1).
export const POINTS_BY_RANK = [10, 7, 5, 4, 3, 2, 1];
export const MAX_PLAYERS = 8;
export const NAME_MAX = 16;
export const COUNTDOWN_SECONDS = 3;
// En las salas, antes de la cuenta regresiva se muestra la ficha del texto durante unos segundos.
export const INTRO_SECONDS = 5;
// Salas públicas (online): si hay 2 o más jugadores y alguien no confirma, la partida arranca sola.
export const AUTO_START_SECONDS = 30;
export const RACE_GRACE_SECONDS = 30;
// Caracteres por segundo por texto de modo Tiempo (~ 144 PPM), con margen.
export const TIME_MODE_CPS = 12;

// Categorías de texto, en el orden en que se muestran en los ajustes.
export const THEME_IDS = ['terror', 'drift', 'guinness', 'noticias', 'dbz', 'trabalenguas', 'anuncios', 'memes', 'dificil', 'literatura', 'original'];

export const DEFAULT_SETTINGS = {
  mode: 'race',
  lang: 'es',
  level: 'principiante',
  themes: [], // categorías elegidas; vacío = todas, al azar
  duration: 60,
  errorMode: 'retype',
  powersEnabled: true,
  powers: [...POWER_IDS],
};

export const MODE_LABELS = { race: 'Carrera', time: 'Tiempo' };
export const ERROR_MODE_LABELS = {
  backspace: 'Borrar para corregir',
  retype: 'Ratatype',
  edclub: 'EdClub',
};
export const ERROR_MODE_HINTS = {
  backspace: 'Tras un fallo hay que borrar para seguir.',
  retype: 'Como Ratatype: el fallo se marca y no avanza, pero no hace falta borrar: basta con escribir la letra correcta.',
  edclub:
    'Como EdClub: un fallo no te frena, queda en rojo y sigues. Si lo borras y lo escribes bien, queda en amarillo; si aciertas a la primera, en verde. El cursor solo se detiene tras 2 fallos seguidos, y una letra correcta reinicia esa cuenta.',
};
export const LANG_LABELS = { es: 'Español', en: 'English' };
export const LEVEL_LABELS = {
  principiante: 'Principiante',
  intermedio: 'Intermedio',
  avanzado: 'Avanzado',
};

// ---- Fichas de los textos ----
// Velocidad típica (PPM) y dificultad de cada nivel, para estimar cuánto dura un texto.
export const LEVEL_WPM = { principiante: 25, intermedio: 40, avanzado: 55 };
export const LEVEL_STARS = { principiante: 1, intermedio: 2, avanzado: 3 };

export const THEME_LABELS = {
  original: 'Texto original',
  literatura: 'Literatura',
  drift: 'Historias de drift',
  terror: 'Historias de terror',
  guinness: 'Récords Guinness',
  noticias: 'Noticias que marcaron época',
  dbz: 'Dragon Ball Z',
  trabalenguas: 'Trabalenguas',
  anuncios: 'Anuncios y TV de antes',
  memes: 'Memes de siempre',
  dificil: 'Puntuación difícil',
};
export const THEME_ICONS = {
  original: '📝',
  literatura: '📖',
  drift: '🏎️',
  terror: '👻',
  guinness: '🏆',
  noticias: '📰',
  dbz: '🐉',
  trabalenguas: '👅',
  anuncios: '📺',
  memes: '😂',
  dificil: '✒️',
};
export const THEME_TIPS = {
  original: 'Un texto para entrar en calor.',
  literatura: 'Literatura de dominio público: fíjate en el ritmo de las frases.',
  drift: 'Autos y derrapes: ¡mantén el control!',
  terror: 'Un relato de terror: no te distraigas con el miedo.',
  guinness: 'Muchos números y datos: cuida las cifras.',
  noticias: 'Un hecho histórico, con fechas y nombres propios.',
  dbz: 'Nombres raros y mayúsculas: atento a Saiyajin, Kamehameha y compañía.',
  trabalenguas: 'Los sonidos se repiten: no te aceleres.',
  anuncios: 'Comerciales y sketches de la tele: ritmo rápido y signos de admiración.',
  memes: 'Historias de internet: ríete, pero sin soltar el teclado.',
  dificil: 'Muchas comas, puntos y paréntesis: ve con calma.',
};
