import { describe, it, expect } from 'vitest';
import { createState, applyKey, backspace, skip, needsDot, cursorOf, foldChar, isSpecialChar, wpm, accuracy, isFinished } from './engine.js';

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

  describe('modo edclub (reglas de EdClub)', () => {
    const mk = (t) => createState(t, { errorMode: 'edclub' });
    // En estos textos, "<" significa retroceso.
    const press = (state, str, opts) => [...str].reduce((s, k) => (k === '<' ? backspace(s) : applyKey(s, k, opts)), state);
    const marks = (s) => [...s.text].map((_, i) => (i < s.pos ? (s.dirty.has(i) ? 'y' : 'g') : i < cursorOf(s) ? (s.pend[i - s.pos] === 'w' ? 'r' : s.dirty.has(i) ? 'y' : 'g') : '.')).join('');

    it('escribir bien desde el inicio: todo verde y termina', () => {
      const s = press(mk('hola'), 'hola');
      expect(s.finished).toBe(true);
      expect(s.errors).toBe(0);
      expect(marks(s)).toBe('gggg');
    });

    it('regla 1: un fallo no frena: la letra queda en rojo y el cursor sigue', () => {
      const s = press(mk('hola'), 'hx');
      expect(s.pos).toBe(1); // el prefijo correcto no avanza
      expect(cursorOf(s)).toBe(2); // pero el cursor sí
      expect(marks(s)).toBe('gr..');
      expect(s.error).toBe(false);
    });

    it('puedes seguir escribiendo después de un fallo', () => {
      const s = press(mk('hola mundo'), 'hxla');
      expect(marks(s)).toBe('grgg......');
      expect(s.errors).toBe(1);
      expect(s.finished).toBe(false);
    });

    it('regla 3: tras 2 fallos seguidos el cursor se detiene, y lo rechazado también cuenta', () => {
      const s = press(mk('hola mundo'), 'hxz');
      expect(s.error).toBe(true);
      expect(cursorOf(s)).toBe(2); // se quedó en la "l"
      expect(s.errors).toBe(2);
      expect(press(s, 'q').errors).toBe(3); // sigue contando mientras esté detenido
      expect(cursorOf(press(s, 'q'))).toBe(2);
    });

    it('regla 3: una letra correcta reinicia la cuenta: los fallos sueltos no bloquean', () => {
      // Fallo, acierto, fallo, acierto, fallo... en todo el texto: nunca 2 seguidos.
      const s = press(mk('abcdefghij'), 'axcxexgxix');
      expect(s.error).toBe(false);
      expect(s.streak).toBe(1);
      expect(s.errors).toBe(5);
      expect(marks(s)).toBe('grgrgrgrgr');
    });

    it('con varios fallos pendientes cada uno sigue marcado en rojo', () => {
      const s = press(mk('abcdefghij'), 'axcxe');
      expect(marks(s)).toBe('grgrg.....');
      expect(s.pend).toBe('wcwc');
    });

    it('regla 2: un fallo rechazado también marca su posición, y al corregirla queda en amarillo', () => {
      let s = press(mk('hola'), 'hxz'); // "x" aceptada en la pos 1; "z" rechazada en la pos 2
      expect([...s.dirty]).toEqual([1, 2]);
      s = press(s, 'l'); // ahora sí, la "l" correcta en la pos 2
      expect(marks(s)).toBe('gry.'); // la pos 2 tuvo un fallo antes: amarillo, aunque no se borró
      s = press(s, '<<'); // borra la "l" y la "x"
      s = press(s, 'ola');
      expect(s.finished).toBe(true);
      expect(marks(s)).toBe('gyyg');
    });

    it('regla 4: borrar y escribir bien corrige; lo corregido queda en amarillo, lo demás en verde', () => {
      let s = press(mk('hola'), 'hxla');
      expect(marks(s)).toBe('grgg');
      s = press(s, '<<<'); // borra "a", "l" y la "x"
      expect(cursorOf(s)).toBe(1);
      s = press(s, 'ola');
      expect(s.finished).toBe(true);
      expect(s.errors).toBe(1);
      expect(marks(s)).toBe('gygg');
    });

    it('se pueden corregir varios fallos sueltos del mismo texto', () => {
      let s = press(mk('abcdef'), 'axcxef');
      expect(marks(s)).toBe('grgrgg');
      s = press(s, '<<<<<'); // vuelve hasta el primer fallo
      expect(cursorOf(s)).toBe(1);
      s = press(s, 'bcdef');
      expect(s.finished).toBe(true);
      expect(s.errors).toBe(2);
      expect(marks(s)).toBe('gygygg');
    });

    it('retroceso nunca borra lo correcto anterior al primer fallo', () => {
      const s = press(mk('hola'), 'hx<<<<<');
      expect(s.pos).toBe(1);
      expect(cursorOf(s)).toBe(1);
      expect(s.text.slice(0, s.pos)).toBe('h');
    });

    it('si escribes hasta el final con fallos pendientes, no termina hasta corregirlos', () => {
      const s = press(mk('hola'), 'hxla');
      expect(cursorOf(s)).toBe(4);
      expect(s.finished).toBe(false);
      expect(applyKey(s, 'a')).toBe(s); // ya no hay más texto: hay que borrar
      expect(press(s, '<<<ola').finished).toBe(true);
    });

    it('retroceso sin nada pendiente no hace nada', () => {
      const s = press(mk('hola'), 'ho');
      expect(backspace(s)).toBe(s);
    });

    it('retroceso reinicia el bloqueo', () => {
      let s = press(mk('hola'), 'hxz');
      expect(s.error).toBe(true);
      s = backspace(s);
      expect(s.error).toBe(false);
      expect(s.streak).toBe(0);
      expect(cursorOf(s)).toBe(1); // borró la letra mala
    });

    it('los errores cuentan una sola vez aunque los corrijas', () => {
      const s = press(mk('hola'), 'hx<ola');
      expect(s.errors).toBe(1);
      expect(s.keystrokes).toBe(5); // h x o l a
    });

    it('Perdón ignora los fallos también en edclub', () => {
      const s = press(mk('hola'), 'hx', { forgive: true });
      expect(s.pend).toBe('');
      expect(s.errors).toBe(0);
    });

    it('Modo fácil salta signos aunque haya fallos pendientes', () => {
      const s = press(mk('ab, cd'), 'ax c', { easy: true }); // fallo en "b"; la coma se salta sola
      expect(s.pos).toBe(1);
      expect(s.pend).toBe('wccc'); // "b" mala, "," saltada, " " y "c" correctas
    });

    it('Punto final: en un límite de palabra solo se acepta el punto', () => {
      const dots = { dots: true };
      let s = press(mk('hola mundo'), 'hola', dots);
      expect(needsDot(s, dots)).toBe(true);
      s = press(s, ' ', dots); // no se acepta como fallo adelantado
      expect(s.error).toBe(true);
      expect(s.pend).toBe('');
      s = press(s, '. mundo', dots);
      expect(s.finished).toBe(true);
    });

    it('Salto deja atrás los fallos pendientes', () => {
      const s = skip(press(mk('hola mundo feliz'), 'hxl'), 5);
      expect(s.pend).toBe('');
      expect(s.pos).toBe(8); // desde el cursor (3) + 5
      expect(s.keystrokes).toBeGreaterThanOrEqual(s.pos);
    });

    it('los otros modos no cambian: backspace sigue bloqueando y no hay cursor adelantado', () => {
      const s = applyKey(createState('hola'), 'x');
      expect(s.error).toBe(true);
      expect(s.pend).toBe('');
      expect(cursorOf(s)).toBe(0);
      expect(applyKey(s, 'h')).toBe(s);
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
