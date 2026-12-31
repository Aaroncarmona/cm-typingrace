import { describe, it, expect } from 'vitest';
import { pickText, pickTextDetailed, rotateText, ROTATE_MIN_LENGTH, LANGS, LEVELS, TEXTS, themeCounts } from './texts.js';
import { makeGoldWords } from './gold.js';
import { describeText, signsLevel } from './textInfo.js';
import { textMeta } from './texts.js';
import { THEME_LABELS, THEME_ICONS, THEME_TIPS, LEVEL_STARS, LEVEL_WPM, THEME_IDS, DEFAULT_SETTINGS } from './constants.js';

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

  it('el texto puede empezar a mitad y da la vuelta: es una rotación del original, con el mismo largo', () => {
    for (const lang of LANGS) for (const level of LEVELS) for (const base of TEXTS[lang][level]) {
      for (const r of [0, 0.3, 0.6, 0.99]) {
        const t = rotateText(base, () => r);
        expect(t).toHaveLength(base.length);
        expect(`${base} ${base}`.includes(t)).toBe(true); // una rotación siempre cabe en el texto repetido
        expect([...t.split(' ')].sort()).toEqual([...base.split(' ')].sort());
        expect(t).not.toMatch(/ {2}/);
      }
    }
  });

  it('con rng = 0 conserva el inicio original, y otros valores empiezan en otro punto', () => {
    const base = TEXTS.es.avanzado[0];
    expect(rotateText(base, () => 0)).toBe(base);
    const rotated = rotateText(base, () => 0.5);
    expect(rotated).not.toBe(base);
    expect(rotated.endsWith(base.split(' ').slice(0, 5).join(' ').slice(-10)) || rotated.length === base.length).toBe(true);
  });

  it('empieza siempre en el comienzo de una palabra real, no en una raya o un signo suelto', () => {
    const base = 'uno dos tres cuatro cinco seis siete ocho nueve diez - once doce trece catorce quince ' + 'x'.repeat(300);
    for (let i = 0; i < 100; i += 1) {
      const t = rotateText(base, () => i / 100);
      expect(t.split(' ')[0]).toMatch(/[\p{L}\p{N}]/u);
    }
  });

  it('los textos cortos no se rotan', () => {
    expect('hola mundo'.length).toBeLessThan(ROTATE_MIN_LENGTH);
    expect(rotateText('hola mundo feliz', () => 0.9)).toBe('hola mundo feliz');
  });

  it('en muchas partidas el texto empieza en puntos muy distintos', () => {
    const starts = new Set();
    for (let i = 0; i < 200; i += 1) {
      starts.add(pickText({ lang: 'es', level: 'intermedio', rng: () => (i * 0.6180339) % 1 }).split(' ').slice(0, 3).join(' '));
    }
    expect(starts.size).toBeGreaterThan(30);
  });

  it('rotate: false deja el texto tal cual', () => {
    const pool = TEXTS.es.avanzado;
    expect(pickText({ lang: 'es', level: 'avanzado', rng: () => 0.5, rotate: false })).toBe(pool[Math.floor(0.5 * pool.length)]);
  });

  it('no repite el texto de la partida anterior', () => {
    for (const lang of LANGS) for (const level of LEVELS) {
      let previous = null;
      for (let i = 0; i < 60; i += 1) {
        const { base } = pickTextDetailed({ lang, level, exclude: previous, rng: () => (i * 0.37) % 1 });
        expect(base).not.toBe(previous);
        previous = base;
      }
    }
  });

  it('excluir un texto no atasca el selector aunque el rng sea constante', () => {
    const { base } = pickTextDetailed({ lang: 'es', level: 'avanzado', rng: () => 0, exclude: TEXTS.es.avanzado[0] });
    expect(base).toBe(TEXTS.es.avanzado[1]);
  });

  it('si solo hay una opción, la usa aunque sea la excluida', () => {
    const single = TEXTS.es.principiante;
    const original = [...single];
    single.length = 1;
    try {
      expect(pickTextDetailed({ lang: 'es', level: 'principiante', exclude: single[0] }).base).toBe(single[0]);
    } finally {
      single.push(...original.slice(1));
    }
  });

  it('el modo Tiempo: el primer texto da la vuelta y los siguientes no se repiten hasta agotar el banco', () => {
    const { text, base } = pickTextDetailed({ lang: 'es', level: 'principiante', minLength: 2500, rng: () => 0.4 });
    expect(text.length).toBeGreaterThanOrEqual(2500);
    const others = TEXTS.es.principiante.filter((p) => p !== base && text.includes(p));
    expect(others.length).toBeGreaterThanOrEqual(2);
    for (const p of TEXTS.es.principiante) expect(text.split(p).length - 1).toBeLessThanOrEqual(1);
  });

  it('las frases doradas funcionan igual con el texto rotado', () => {
    for (const lang of LANGS) for (const level of LEVELS) for (let i = 0; i < 12; i += 1) {
      const t = pickText({ lang, level, rng: () => (i * 0.083 + 0.01) % 1 });
      const gold = makeGoldWords(t, () => (i * 0.17) % 1);
      expect(gold.length).toBeGreaterThanOrEqual(3);
      for (const [a, b] of gold) expect(t.slice(a, b).split(' ')).toHaveLength(5);
    }
  });

  describe('banco temático y fichas', () => {
    const allEntries = (lang) =>
      LEVELS.flatMap((level) => TEXTS[lang][level].map((text) => ({ text, level, meta: textMeta(text) })));

    it('cada texto tiene título, autor y un tema conocido', () => {
      for (const lang of LANGS) for (const { text, meta } of allEntries(lang)) {
        expect(meta.title, text.slice(0, 30)).toBeTruthy();
        expect(meta.author).toBeTruthy();
        expect(Object.keys(THEME_LABELS)).toContain(meta.theme);
      }
    });

    it('cada tema tiene nombre, icono y consejo', () => {
      for (const theme of Object.keys(THEME_LABELS)) {
        expect(THEME_ICONS[theme]).toBeTruthy();
        expect(THEME_TIPS[theme]).toBeTruthy();
      }
    });

    it('hay al menos 5 textos de cada tema nuevo en español', () => {
      const count = (theme) => allEntries('es').filter((e) => e.meta.theme === theme).length;
      for (const theme of ['drift', 'terror', 'guinness', 'noticias', 'dbz', 'trabalenguas', 'anuncios', 'memes', 'dificil']) {
        expect(count(theme), theme).toBeGreaterThanOrEqual(5);
      }
    });

    it('los textos de obras literarias indican la obra y el autor', () => {
      for (const lang of LANGS) for (const e of allEntries(lang).filter((x) => x.meta.theme === 'literatura')) {
        expect(e.meta.work, e.meta.title).toBeTruthy();
        expect(e.meta.author).not.toBe('Texto original');
      }
    });

    it('los trabalenguas repiten sonidos y los textos difíciles tienen muchos signos', () => {
      const dif = allEntries('es').filter((e) => e.meta.theme === 'dificil');
      for (const e of dif) expect(signsLevel(e.text).label, e.meta.title).toBe('muchos');
      const tw = allEntries('es').filter((e) => e.meta.theme === 'trabalenguas');
      expect(tw.some((e) => e.text.includes('Tres tristes tigres'))).toBe(true);
    });

    it('describeText resume el texto: palabras, duración estimada, signos y por dónde empiezas', () => {
      const base = TEXTS.es.intermedio.find((t) => textMeta(t).theme === 'drift');
      const info = describeText({ text: base, base, lang: 'es', level: 'intermedio', goldCount: 6 });
      expect(info).toMatchObject({ theme: 'drift', level: 'intermedio', lang: 'es', mode: 'race', goldCount: 6, rotated: false, parts: 1 });
      expect(info.words).toBe(base.split(' ').length);
      expect(info.chars).toBe(base.length);
      expect(info.minutes).toBeCloseTo(base.length / 5 / LEVEL_WPM.intermedio, 0);
      expect(info.startPreview).toBe(base.split(' ').slice(0, 6).join(' '));
      expect(['pocos', 'algunos', 'muchos']).toContain(info.signs);
      expect(info.accents).toBeGreaterThan(0);
      expect(LEVEL_STARS.intermedio).toBe(2);
    });

    it('si el texto empieza a mitad, la ficha lo indica y muestra la primera frase real', () => {
      const base = TEXTS.es.avanzado[0];
      const picked = pickTextDetailed({ lang: 'es', level: 'avanzado', rng: () => 0.5, rotate: true });
      const info = describeText({ text: picked.text, base: picked.base, lang: 'es', level: 'avanzado', rotated: picked.rotated });
      expect(picked.rotated).toBe(true);
      expect(info.rotated).toBe(true);
      expect(picked.text.startsWith(info.startPreview)).toBe(true);
      expect(base).toBeTruthy();
    });

    it('pickTextDetailed informa si rotó el texto y cuántos textos juntó', () => {
      expect(pickTextDetailed({ lang: 'es', level: 'intermedio', rng: () => 0 })).toMatchObject({ rotated: false, parts: 1 });
      expect(pickTextDetailed({ lang: 'es', level: 'intermedio', rng: () => 0.7 }).rotated).toBe(true);
      expect(pickTextDetailed({ lang: 'es', level: 'principiante', minLength: 3000, rng: () => 0.2 }).parts).toBeGreaterThan(2);
    });

    it('textMeta devuelve datos por defecto para un texto desconocido', () => {
      expect(textMeta('un texto que no está en el banco')).toMatchObject({ theme: 'original', author: 'Texto original' });
    });

    it('los signos se clasifican por densidad', () => {
      expect(signsLevel('hola mundo feliz y tranquilo hoy').label).toBe('pocos');
      expect(signsLevel('a, b; c: (d). e, f; g: (h).').label).toBe('muchos');
    });

    it('el modo Tiempo guarda la duración elegida en la ficha', () => {
      const base = TEXTS.es.principiante[0];
      expect(describeText({ text: base, base, lang: 'es', level: 'principiante', mode: 'time', duration: 30 })).toMatchObject({ mode: 'time', duration: 30 });
    });
  });

  describe('categorías de texto', () => {
    it('la lista de categorías cubre todos los temas con nombre, icono y consejo, sin repetir', () => {
      expect(new Set(THEME_IDS).size).toBe(THEME_IDS.length);
      expect([...THEME_IDS].sort()).toEqual(Object.keys(THEME_LABELS).sort());
      expect(DEFAULT_SETTINGS.themes).toEqual([]); // vacío = todas, al azar
    });

    it('themeCounts cuenta los textos de cada categoría y coincide con el banco', () => {
      for (const lang of LANGS) for (const level of LEVELS) {
        const counts = themeCounts(lang, level);
        expect(Object.keys(counts).sort()).toEqual([...THEME_IDS].sort());
        const total = Object.values(counts).reduce((a, b) => a + b, 0);
        expect(total).toBe(TEXTS[lang][level].length);
      }
    });

    it('en español hay textos de todas las categorías en algún nivel; en inglés solo originales y literatura', () => {
      const has = (lang, theme) => LEVELS.some((lv) => themeCounts(lang, lv)[theme] > 0);
      for (const theme of THEME_IDS) expect(has('es', theme), theme).toBe(true);
      expect(THEME_IDS.filter((t) => has('en', t)).sort()).toEqual(['literatura', 'original']);
    });

    it('al pedir una categoría, solo salen textos de esa categoría (con cualquier azar y rotación)', () => {
      for (const theme of THEME_IDS) for (const level of LEVELS) {
        if (themeCounts('es', level)[theme] === 0) continue;
        for (let i = 0; i < 25; i += 1) {
          const picked = pickTextDetailed({ lang: 'es', level, themes: [theme], rng: () => (i * 0.137 + 0.01) % 1 });
          expect(textMeta(picked.base).theme, `${theme}/${level}`).toBe(theme);
          expect(picked.themeFallback).toBe(false);
          expect(`${picked.base} ${picked.base}`.includes(picked.text)).toBe(true); // es el texto, rotado
        }
      }
    });

    it('con varias categorías, salen textos de cualquiera de ellas y de ninguna otra', () => {
      const chosen = ['terror', 'drift', 'dbz'];
      const seen = new Set();
      for (let i = 0; i < 120; i += 1) {
        const { base } = pickTextDetailed({ lang: 'es', level: 'intermedio', themes: chosen, rng: () => (i * 0.0713 + 0.003) % 1 });
        seen.add(textMeta(base).theme);
      }
      expect([...seen].sort()).toEqual([...chosen].sort());
    });

    it('con una lista vacía (o sin lista) se mezclan todas las categorías', () => {
      const seen = new Set();
      for (let i = 0; i < 80; i += 1) {
        seen.add(textMeta(pickTextDetailed({ lang: 'es', level: 'intermedio', themes: [], rng: () => (i * 0.0713 + 0.003) % 1 }).base).theme);
      }
      expect(seen.size).toBeGreaterThan(4);
      expect(pickTextDetailed({ lang: 'es', level: 'intermedio' }).themeFallback).toBe(false);
      expect(pickTextDetailed({ lang: 'es', level: 'intermedio', themes: null }).themeFallback).toBe(false);
    });

    it('si ninguna de las categorías tiene textos en ese idioma y nivel, elige entre todas y avisa', () => {
      const picked = pickTextDetailed({ lang: 'en', level: 'intermedio', themes: ['terror', 'drift'] });
      expect(picked.themeFallback).toBe(true);
      expect(TEXTS.en.intermedio).toContain(picked.base);
    });

    it('si solo alguna de las categorías tiene textos, usa esas y no avisa', () => {
      const picked = pickTextDetailed({ lang: 'en', level: 'intermedio', themes: ['terror', 'literatura'] });
      expect(picked.themeFallback).toBe(false);
      expect(textMeta(picked.base).theme).toBe('literatura');
    });

    it('no repite el texto anterior dentro de las categorías elegidas, si hay otro disponible', () => {
      const pool = TEXTS.es.intermedio.filter((t) => textMeta(t).theme === 'terror');
      expect(pool.length).toBeGreaterThan(1);
      let previous = null;
      for (let i = 0; i < 40; i += 1) {
        const { base } = pickTextDetailed({ lang: 'es', level: 'intermedio', themes: ['terror'], exclude: previous, rng: () => (i * 0.31) % 1 });
        expect(base).not.toBe(previous);
        expect(pool).toContain(base);
        previous = base;
      }
    });

    it('si la categoría solo tiene un texto, se usa aunque sea el excluido', () => {
      const only = TEXTS.es.principiante.filter((t) => textMeta(t).theme === 'terror');
      expect(only).toHaveLength(1);
      expect(pickTextDetailed({ lang: 'es', level: 'principiante', themes: ['terror'], exclude: only[0] }).base).toBe(only[0]);
    });

    it('en modo Tiempo todo el texto sale de las categorías elegidas, aunque haya que repetir', () => {
      const picked = pickTextDetailed({ lang: 'es', level: 'principiante', themes: ['terror'], minLength: 2000, rng: () => 0.3 });
      expect(picked.text.length).toBeGreaterThanOrEqual(2000);
      expect(picked.parts).toBeGreaterThan(2);
      const base = TEXTS.es.principiante.find((t) => textMeta(t).theme === 'terror');
      expect(picked.text.split(base).length - 1).toBeGreaterThanOrEqual(1);
      for (const other of TEXTS.es.principiante.filter((t) => textMeta(t).theme !== 'terror')) expect(picked.text.includes(other)).toBe(false);
    });

    it('la ficha recuerda si hubo que elegir al azar por falta de textos', () => {
      const base = TEXTS.en.principiante[0];
      expect(describeText({ text: base, base, lang: 'en', level: 'principiante', themeFallback: true }).themeFallback).toBe(true);
      expect(describeText({ text: base, base, lang: 'en', level: 'principiante' }).themeFallback).toBe(false);
    });
  });
});
