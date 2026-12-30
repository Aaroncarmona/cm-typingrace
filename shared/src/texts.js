import es from './texts/es.js';
import en from './texts/en.js';

export const TEXTS = { es, en };
export const LANGS = ['es', 'en'];
export const LEVELS = ['principiante', 'intermedio', 'avanzado'];

// Devuelve un texto al azar. Si minLength > 0, concatena textos distintos
// hasta alcanzar esa longitud (útil para el modo Tiempo).
export function pickText({ lang, level, minLength = 0, rng = Math.random } = {}) {
  const pool = TEXTS[lang]?.[level];
  if (!pool) throw new Error(`Idioma o nivel no válido: ${lang}/${level}`);

  const pickIndex = (exclude) => {
    if (pool.length === 1) return 0;
    let i;
    do {
      i = Math.floor(rng() * pool.length);
    } while (i === exclude);
    return i;
  };

  let last = pickIndex(-1);
  let text = pool[last];
  while (text.length < minLength) {
    last = pickIndex(last);
    text += ' ' + pool[last];
  }
  return text;
}
