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

  it('el banco incluye al menos 10 fragmentos literarios nuevos de obras de dominio público', () => {
    const all = (lang) => Object.values(TEXTS[lang]).flat().join(' ');
    const es = all('es');
    const en = all('en');
    const found = [
      es.includes('En un lugar de la Mancha'),
      es.includes('Es, pues, de saber que este sobredicho hidalgo'),
      es.includes('treinta o cuarenta molinos de viento'),
      es.includes('dio de espuelas a su caballo Rocinante'),
      es.includes('La libertad, Sancho, es uno de los más preciosos dones'),
      es.includes('La heroica ciudad dormía la siesta'),
      es.includes('Vetusta, la muy noble y leal ciudad'),
      es.includes('El hombre pisó algo blanduzco'),
      en.includes('Alice was beginning to get very tired'),
      en.includes('It is a truth universally acknowledged'),
      en.includes('It was the best of times, it was the worst of times'),
      en.includes('Call me Ishmael'),
      en.includes('It was on a dreary night of November'),
      en.includes('To Sherlock Holmes she is always the woman'),
      en.includes('Squire Trelawney, Dr. Livesey'),
    ];
    expect(found.every(Boolean)).toBe(true);
    expect(found.length).toBeGreaterThanOrEqual(10);
  });

  it('todo el banco se puede teclear: sin rayas, comillas curvas ni símbolos raros', () => {
    const allowed = /^[-A-Za-z0-9 .,;:!?'"()%$&*+=/\\<>@#_\[\]{}|~^`áéíóúüñÁÉÍÓÚÜÑ¿¡]+$/;
    for (const lang of LANGS) for (const level of LEVELS) for (const t of TEXTS[lang][level]) {
      const bad = [...t].filter((c) => !allowed.test(c));
      expect(bad, `${lang}/${level}: ${t.slice(0, 30)}`).toEqual([]);
    }
  });

  it('todos los textos son escribibles (sin saltos de línea ni espacios dobles)', () => {
    for (const lang of LANGS) for (const level of LEVELS) for (const t of TEXTS[lang][level]) {
      expect(t).not.toMatch(/[\n\t]|  /);
      expect(t).toBe(t.normalize('NFC'));
    }
  });
});
