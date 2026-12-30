import { describe, it, expect } from 'vitest';
import { pickText, LANGS, LEVELS, TEXTS } from './texts.js';

describe('pickText', () => {
  for (const lang of LANGS) {
    for (const level of LEVELS) {
      it(`devuelve texto para ${lang}/${level}`, () => {
        expect(TEXTS[lang][level].length).toBeGreaterThanOrEqual(3);
        expect(pickText({ lang, level }).length).toBeGreaterThan(20);
      });

      it(`respeta la longitud mínima para ${lang}/${level}`, () => {
        expect(pickText({ lang, level, minLength: 1500 }).length).toBeGreaterThanOrEqual(1500);
      });
    }
  }

  it('lanza error con idioma o nivel inválidos', () => {
    expect(() => pickText({ lang: 'fr', level: 'avanzado' })).toThrow();
    expect(() => pickText({ lang: 'es', level: 'experto' })).toThrow();
  });

  it('no repite el mismo texto seguido al concatenar', () => {
    const t = pickText({ lang: 'es', level: 'principiante', minLength: 3000 });
    const parts = TEXTS.es.principiante.filter((p) => t.includes(p));
    expect(parts.length).toBeGreaterThan(1);
  });

  it('usa el rng inyectado', () => {
    expect(pickText({ lang: 'es', level: 'avanzado', rng: () => 0 })).toBe(TEXTS.es.avanzado[0]);
  });

  it('cada texto dura unos 5 minutos a la velocidad típica de su nivel', () => {
    const typicalWpm = { principiante: 25, intermedio: 40, avanzado: 55 };
    for (const lang of LANGS) for (const level of LEVELS) for (const t of TEXTS[lang][level]) {
      const minutes = t.length / 5 / typicalWpm[level];
      expect(minutes).toBeGreaterThan(4);
      expect(minutes).toBeLessThan(6);
    }
  });

  it('todos los textos son escribibles (sin saltos de línea ni espacios dobles)', () => {
    for (const lang of LANGS) for (const level of LEVELS) for (const t of TEXTS[lang][level]) {
      expect(t).not.toMatch(/[\n\t]|  /);
      expect(t).toBe(t.normalize('NFC'));
    }
  });
});
