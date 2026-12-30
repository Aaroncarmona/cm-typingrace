import { describe, it, expect } from 'vitest';
import { createState, applyKey, backspace, skip, needsDot, foldChar, isSpecialChar, wpm, accuracy, isFinished } from './engine.js';

const type = (state, str) => [...str].reduce(applyKey, state);

describe('engine', () => {
  it('avanza con cada acierto', () => {
    const s = type(createState('hola'), 'ho');
    expect(s.pos).toBe(2);
    expect(s.error).toBe(false);
    expect(s.keystrokes).toBe(2);
  });

  it('un fallo marca error y cuenta la pulsación', () => {
    const s = type(createState('hola'), 'hx');
    expect(s.pos).toBe(1);
    expect(s.error).toBe(true);
    expect(s.errors).toBe(1);
    expect(s.keystrokes).toBe(2);
  });

  it('bloquea el avance mientras haya un fallo', () => {
    const s = type(createState('hola'), 'hxola');
    expect(s.pos).toBe(1);
    expect(s.errors).toBe(1);
    expect(s.keystrokes).toBe(2);
  });

  it('retroceso corrige el fallo y permite continuar', () => {
    let s = type(createState('hola'), 'hx');
    s = backspace(s);
    expect(s.error).toBe(false);
    s = type(s, 'ola');
    expect(s.pos).toBe(4);
    expect(isFinished(s)).toBe(true);
  });

  describe('modo retype (escribir la letra correcta)', () => {
    const mk = (t) => createState(t, { errorMode: 'retype' });

    it('un fallo no avanza pero se corrige escribiendo la letra correcta', () => {
      let s = type(mk('hola'), 'hx');
      expect(s.error).toBe(true);
      expect(s.pos).toBe(1);
      s = type(s, 'ola');
      expect(s.pos).toBe(4);
      expect(s.finished).toBe(true);
      expect(s.errors).toBe(1);
    });

    it('varios fallos seguidos cuentan como errores y no avanzan', () => {
      const s = type(mk('hola'), 'hxyz');
      expect(s.pos).toBe(1);
      expect(s.errors).toBe(3);
      expect(s.keystrokes).toBe(4);
    });

    it('el modo por defecto sigue bloqueando hasta retroceso', () => {
      const s = type(createState('hola'), 'hxo');
      expect(s.pos).toBe(1);
      expect(s.error).toBe(true);
    });
  });

  describe('Modo fácil (easy)', () => {
    const typeEasy = (state, str) => [...str].reduce((s, k) => applyKey(s, k, { easy: true }), state);

    it('acepta minúsculas y sin tildes', () => {
      const s = typeEasy(createState('Según Él'), 'segun el');
      expect(s.finished).toBe(true);
      expect(s.errors).toBe(0);
    });

    it('se salta los signos solos y no los exige', () => {
      const s = typeEasy(createState('Hola, mundo. (Sí)'), 'hola mundo si');
      expect(s.finished).toBe(true);
      expect(s.errors).toBe(0);
    });

    it('los signos saltados cuentan como pulsaciones correctas (el servidor exige pulsaciones >= posición)', () => {
      const s = typeEasy(createState('a, b'), 'a b');
      expect(s.pos).toBe(4);
      expect(s.keystrokes).toBeGreaterThanOrEqual(s.pos);
    });

    it('sigue exigiendo letras y números correctos y los espacios', () => {
      expect(typeEasy(createState('casa 80'), 'cx').error).toBe(true);
      expect(typeEasy(createState('casa 80'), 'casa').pos).toBe(4);
      expect(typeEasy(createState('casa 80'), 'casa8').error).toBe(true);
    });

    it('el cursor no se queda parado sobre un signo', () => {
      const s = typeEasy(createState('ab, cd'), 'ab');
      expect(s.text[s.pos]).toBe(' ');
    });

    it('si el texto acaba en signos, termina al escribir la última letra', () => {
      expect(typeEasy(createState('fin.'), 'fin').finished).toBe(true);
    });

    it('fuera del efecto sigue siendo estricto', () => {
      expect(applyKey(createState('Sí'), 's').error).toBe(true);
    });

    it('foldChar e isSpecialChar', () => {
      expect(foldChar('Ñ')).toBe('n');
      expect(foldChar('É')).toBe('e');
      expect(['.', ',', ';', '%', '"', '(', '¿'].every(isSpecialChar)).toBe(true);
      expect(['a', 'Z', 'ñ', '5', ' '].some(isSpecialChar)).toBe(false);
    });
  });

  describe('Punto final (dots)', () => {
    const typeDots = (state, str) => [...str].reduce((s, k) => applyKey(s, k, { dots: true }), state);

    it('pide un punto extra al terminar cada palabra', () => {
      let s = typeDots(createState('hola mundo'), 'hola');
      expect(needsDot(s, { dots: true })).toBe(true);
      s = typeDots(s, '. mundo');
      expect(s.pos).toBe(10);
      expect(s.errors).toBe(0);
      expect(s.finished).toBe(true);
    });

    it('teclear el espacio sin el punto es un fallo y bloquea', () => {
      const s = typeDots(createState('hola mundo'), 'hola ');
      expect(s.error).toBe(true);
      expect(s.pos).toBe(4);
      expect(s.errors).toBe(1);
    });

    it('el punto extra no avanza la posición, pero cuenta como pulsación', () => {
      const s = typeDots(createState('hola mundo'), 'hola.');
      expect(s.pos).toBe(4);
      expect(s.keystrokes).toBe(5);
      expect(needsDot(s, { dots: true })).toBe(false);
    });

    it('no pide punto si la palabra ya acaba en punto, ni al final del texto', () => {
      const s = typeDots(createState('fin. otro'), 'fin.');
      expect(needsDot(s, { dots: true })).toBe(false);
      expect(typeDots(createState('fin. otro'), 'fin. otro').finished).toBe(true);
    });

    it('si la palabra acaba en coma, pide además el punto', () => {
      const s = typeDots(createState('si, no'), 'si,');
      expect(needsDot(s, { dots: true })).toBe(true);
    });

    it('sin el efecto no pide nada', () => {
      expect(needsDot(applyKey(createState('hola mundo'), 'h'), {})).toBe(false);
      expect(typeDots(createState('a b'), 'a').pos).toBe(1);
      expect(applyKey(type(createState('hola mundo'), 'hola'), ' ').pos).toBe(5);
    });
  });

  it('forgive ignora las teclas equivocadas sin contarlas', () => {
    const s0 = type(createState('hola'), 'h');
    const s = applyKey(s0, 'x', { forgive: true });
    expect(s).toBe(s0);
    expect(applyKey(s, 'o', { forgive: true }).pos).toBe(2);
  });

  it('skip avanza sin errores y limpia el fallo', () => {
    let s = type(createState('hola mundo'), 'hx');
    s = skip(s, 4);
    expect(s.pos).toBe(5);
    expect(s.error).toBe(false);
    expect(s.keystrokes).toBe(2 + 4);
    expect(s.errors).toBe(1);
  });

  it('skip no pasa del final y termina el texto', () => {
    const s = skip(createState('hola'), 99);
    expect(s.pos).toBe(4);
    expect(s.finished).toBe(true);
    expect(skip(s, 3)).toBe(s);
  });

  it('retroceso sin fallo no borra aciertos', () => {
    const s = backspace(type(createState('hola'), 'ho'));
    expect(s.pos).toBe(2);
  });

  it('no acepta teclas tras terminar', () => {
    const s = type(createState('ab'), 'ab');
    expect(applyKey(s, 'c')).toBe(s);
  });

  it('maneja tildes, signos y mayúsculas', () => {
    const text = 'Según el 80% (sí), ¿no?';
    const s = type(createState(text), text);
    expect(s.finished).toBe(true);
    expect(s.errors).toBe(0);
  });

  it('distingue mayúsculas de minúsculas', () => {
    expect(type(createState('Ab'), 'a').error).toBe(true);
  });

  it('acepta tildes en forma descompuesta (NFC)', () => {
    const s = applyKey(createState('ú'), 'u\u0301');
    expect(s.pos).toBe(1);
  });

  it('ignora teclas que no son un solo carácter', () => {
    const s = createState('hola');
    expect(applyKey(s, 'Shift')).toBe(s);
    expect(applyKey(s, '')).toBe(s);
    expect(applyKey(s, undefined)).toBe(s);
  });

  it('calcula PPM', () => {
    expect(wpm(300, 60000)).toBe(60);
    expect(wpm(150, 30000)).toBe(60);
    expect(wpm(0, 1000)).toBe(0);
    expect(wpm(100, 0)).toBe(0);
  });

  it('calcula precisión', () => {
    expect(accuracy(0, 0)).toBe(100);
    expect(accuracy(100, 5)).toBe(95);
    expect(accuracy(10, 10)).toBe(0);
  });
});
