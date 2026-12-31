import { LEVEL_WPM } from './constants.js';
import { textMeta } from './texts.js';

const SPECIAL = /[^\p{L}\p{N}\s]/gu;

// Cuántos signos hay por cada 100 caracteres: de ahí sale "pocos", "algunos" o "muchos".
export function signsLevel(text) {
  const per100 = ((text.match(SPECIAL) ?? []).length / Math.max(1, text.length)) * 100;
  return { per100: Math.round(per100 * 10) / 10, label: per100 < 3 ? 'pocos' : per100 < 5 ? 'algunos' : 'muchos' };
}

/**
 * Ficha de un texto para mostrar antes de empezar: quién lo escribió, de qué trata, cuánto cuesta y
 * por dónde empiezas. `base` es el texto original del banco (puede haber empezado a mitad).
 */
export function describeText({ text, base, lang, level, rotated = false, parts = 1, mode = 'race', duration = 60, goldCount = 0, themeFallback = false }) {
  const meta = textMeta(base);
  const words = text.split(' ');
  const signs = signsLevel(text);
  const minutes = Math.round((text.length / 5 / (LEVEL_WPM[level] ?? 40)) * 2) / 2; // a la velocidad típica del nivel
  return {
    title: meta.title,
    author: meta.author,
    work: meta.work,
    theme: meta.theme,
    lang,
    level,
    mode,
    duration,
    words: words.length,
    chars: text.length,
    minutes,
    signs: signs.label,
    signsPer100: signs.per100,
    hasNumbers: /\d/.test(text),
    accents: (text.match(/[áéíóúüñÁÉÍÓÚÜÑ]/g) ?? []).length,
    rotated,
    startPreview: words.slice(0, 6).join(' '),
    parts,
    goldCount,
    themeFallback, // se pidió una categoría que no tiene textos aquí y salió uno al azar
  };
}
