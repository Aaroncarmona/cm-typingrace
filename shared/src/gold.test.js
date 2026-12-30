import { describe, it, expect } from 'vitest';
import { makeGoldWords } from './gold.js';
import { GOLD_WORDS } from './powers.js';
import { pickText, TEXTS, LANGS, LEVELS } from './texts.js';

const text = pickText({ lang: 'es', level: 'intermedio' });
const wordsIn = (t, [s, e]) => t.slice(s, e).split(' ').length;

describe('makeGoldWords', () => {
  it('cada rango es una frase de 5 palabras completas, ordenadas y sin solaparse', () => {
    const gold = makeGoldWords(text);
    expect(gold.length).toBeGreaterThan(0);
    let last = -1;
    for (const [s, e] of gold) {
      expect(s).toBeGreaterThan(last);
      expect(wordsIn(text, [s, e])).toBe(GOLD_WORDS);
      expect(s === 0 || text[s - 1] === ' ').toBe(true);
      expect(e === text.length || text[e] === ' ').toBe(true);
      expect(text.slice(s, e)).not.toMatch(/^\s|\s$/);
      last = e;
    }
  });

  it('solo algunas frases son doradas, con descanso entre ellas', () => {
    const long = pickText({ lang: 'es', level: 'avanzado', minLength: 3000 });
    const gold = makeGoldWords(long);
    const words = long.split(' ').length;
    expect(gold.length).toBeGreaterThan(3);
    // Como mucho 5 palabras doradas de cada 15.
    expect(gold.length * GOLD_WORDS).toBeLessThanOrEqual(words / 3 + GOLD_WORDS);
    for (let i = 1; i < gold.length; i += 1) {
      const gap = long.slice(gold[i - 1][1], gold[i][0]).trim().split(/\s+/).length;
      expect(gap).toBeGreaterThanOrEqual(10);
    }
  });

  it('es determinista con el mismo rng', () => {
    expect(makeGoldWords(text, () => 0)).toEqual(makeGoldWords(text, () => 0));
  });

  it('evita frases hechas solo de números o símbolos', () => {
    const t = 'uno dos tres cuatro cinco seis siete ocho 1 2 3 4 5 6 7 8 9 diez once doce trece catorce quince';
    const gold = makeGoldWords(t, () => 0);
    expect(gold.length).toBeGreaterThan(0);
    for (const [s, e] of gold) expect(t.slice(s, e)).toMatch(/\p{L}{3,}/u);
  });

  it('textos muy cortos no tienen frases doradas', () => {
    expect(makeGoldWords('hola mundo')).toEqual([]);
  });

  it('todos los textos del banco tienen al menos tres frases doradas con cualquier azar', () => {
    for (const lang of LANGS) for (const level of LEVELS) for (const t of TEXTS[lang][level]) {
      for (const r of [0, 0.5, 0.99]) expect(makeGoldWords(t, () => r).length).toBeGreaterThanOrEqual(3);
    }
  });
});
