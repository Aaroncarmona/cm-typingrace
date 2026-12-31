import es from './texts/es.js';
import en from './texts/en.js';
import { THEME_IDS } from './constants.js';

// Cada texto del banco es { title, author, work, theme, text }. TEXTS expone solo los textos (cadenas)
// y textMeta() devuelve los datos de uno de ellos para mostrar su ficha.
const RAW = { es, en };
export const TEXTS = Object.fromEntries(
  Object.entries(RAW).map(([lang, levels]) => [
    lang,
    Object.fromEntries(Object.entries(levels).map(([level, list]) => [level, list.map((e) => e.text)])),
  ]),
);
const META = new Map();
for (const levels of Object.values(RAW)) {
  for (const list of Object.values(levels)) for (const e of list) META.set(e.text, { title: e.title, author: e.author, work: e.work, theme: e.theme });
}
const FALLBACK_META = { title: 'Texto', author: 'Texto original', work: null, theme: 'original' };
export const textMeta = (base) => META.get(base) ?? FALLBACK_META;

// Cuántos textos hay de cada categoría en un idioma y nivel (sirve para saber qué categorías se pueden elegir).
export function themeCounts(lang, level) {
  const pool = TEXTS[lang]?.[level] ?? [];
  return Object.fromEntries(THEME_IDS.map((theme) => [theme, pool.filter((t) => textMeta(t).theme === theme).length]));
}
export const LANGS = ['es', 'en'];
export const LEVELS = ['principiante', 'intermedio', 'avanzado'];

// Desde este largo, un texto puede empezar a mitad y dar la vuelta (los textos cortos se leen enteros).
export const ROTATE_MIN_LENGTH = 300;

const hasWord = (token) => /[\p{L}\p{N}]/u.test(token);

// Parte el texto en una palabra al azar y lo escribe hasta el final, y luego sigue por el principio.
// El largo es el mismo, así que la partida dura igual, pero no empieza siempre por la misma frase.
export function rotateTextDetailed(text, rng = Math.random) {
  if (text.length < ROTATE_MIN_LENGTH) return { text, rotated: false };
  const words = text.split(' ');
  const starts = words.flatMap((w, i) => (hasWord(w) ? [i] : [])); // no empieza en una raya o un signo suelto
  if (starts.length === 0) return { text, rotated: false };
  const k = starts[Math.floor(rng() * starts.length)];
  return k === 0 ? { text, rotated: false } : { text: [...words.slice(k), ...words.slice(0, k)].join(' '), rotated: true };
}

export const rotateText = (text, rng = Math.random) => rotateTextDetailed(text, rng).text;

/**
 * Elige un texto del banco. Devuelve también cuál fue el texto original (`base`) para poder evitar
 * que se repita el mismo seguido, si empieza a mitad (`rotated`) y cuántos textos se juntaron (`parts`).
 *  - exclude: texto original que no debe salir (el de la partida anterior), si hay otros disponibles.
 *  - rotate: el primer texto empieza en una palabra al azar y da la vuelta.
 *  - minLength: concatena textos distintos hasta alcanzar ese largo (modo Tiempo).
 *  - themes: lista de categorías permitidas (vacía = todas). Si no hay textos de ninguna de ellas en ese idioma
 *    y nivel, se elige entre todas y se devuelve `themeFallback: true`.
 */
export function pickTextDetailed({ lang, level, minLength = 0, rng = Math.random, rotate = true, exclude = null, themes = [] } = {}) {
  const pool = TEXTS[lang]?.[level];
  if (!pool) throw new Error(`Idioma o nivel no válido: ${lang}/${level}`);

  const choose = (candidates) => candidates[Math.floor(rng() * candidates.length)];
  const every = pool.map((_, i) => i);
  const chosen = new Set(themes ?? []);
  const wanted = chosen.size > 0 ? every.filter((i) => chosen.has(textMeta(pool[i]).theme)) : every;
  const themeFallback = wanted.length === 0;
  const all = themeFallback ? every : wanted; // los textos entre los que se puede elegir

  const allowed = all.filter((i) => pool[i] !== exclude);
  const first = choose(allowed.length ? allowed : all);

  const start = rotate ? rotateTextDetailed(pool[first], rng) : { text: pool[first], rotated: false };
  let text = start.text;
  let used = [first];
  let last = first;
  let pieces = 1; // cuántos textos se juntaron (puede haber repetidos si la categoría tiene pocos)
  while (text.length < minLength) {
    let candidates = all.filter((i) => !used.includes(i));
    if (candidates.length === 0) {
      used = [last]; // ya salieron todos: se vuelve a empezar, sin repetir el último
      candidates = all.filter((i) => i !== last);
      if (candidates.length === 0) candidates = [last];
    }
    last = choose(candidates);
    used.push(last);
    pieces += 1;
    text += ' ' + pool[last];
  }
  return { text, base: pool[first], rotated: start.rotated, parts: pieces, themeFallback };
}

// Devuelve un texto al azar (ver pickTextDetailed).
export function pickText(options = {}) {
  return pickTextDetailed(options).text;
}
