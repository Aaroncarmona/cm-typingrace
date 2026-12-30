// Reglas de escritura estilo Ratatype. Funciones puras: no mutan el estado.
// Un fallo queda marcado en rojo y no avanza; cómo se corrige depende de errorMode.
//
// Opciones de applyKey (efectos temporales de los poderes):
//  - easy:    se acepta minúscula y sin tildes, y los signos se saltan solos.
//  - dots:    hay que teclear un "." extra al terminar cada palabra (antes del espacio).
//  - forgive: las teclas equivocadas se ignoran por completo.

// Signo o símbolo: cualquier cosa que no sea letra, número ni espacio.
export const isSpecialChar = (c) => /[^\p{L}\p{N}\s]/u.test(c);
// Letra sin mayúscula ni tilde.
export const foldChar = (c) => c.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// errorMode:
//  - 'backspace': tras un fallo hay que pulsar retroceso para seguir.
//  - 'retype': el fallo no avanza, pero basta con escribir la letra correcta.
export function createState(text, { errorMode = 'backspace' } = {}) {
  return { text, errorMode, pos: 0, error: false, dotTyped: false, keystrokes: 0, errors: 0, finished: false };
}

// ¿Toca teclear el punto extra de "Punto final"? Solo al final de una palabra que no termina ya en ".".
export function needsDot(state, opts = {}) {
  return (
    !!opts.dots &&
    !state.finished &&
    state.pos > 0 &&
    state.pos < state.text.length &&
    state.text[state.pos] === ' ' &&
    state.text[state.pos - 1] !== '.' &&
    !state.dotTyped
  );
}

// Salta los signos que tocan a continuación (cuentan como pulsaciones correctas).
function autoSkip(state) {
  let pos = state.pos;
  while (pos < state.text.length && isSpecialChar(state.text[pos])) pos += 1;
  if (pos === state.pos) return state;
  return {
    ...state,
    pos,
    dotTyped: false,
    keystrokes: state.keystrokes + (pos - state.pos),
    finished: pos === state.text.length,
  };
}

export function applyKey(state, key, opts = {}) {
  if (state.finished) return state;
  if (state.error && state.errorMode !== 'retype') return state;
  if (typeof key !== 'string') return state;
  const k = key.normalize('NFC');
  if (k.length !== 1) return state;

  const s = opts.easy ? autoSkip(state) : state;
  if (s.finished) return s;
  const wrong = () =>
    opts.forgive ? state : { ...s, error: true, keystrokes: s.keystrokes + 1, errors: s.errors + 1 };

  if (needsDot(s, opts)) {
    if (k !== '.') return wrong();
    return { ...s, error: false, dotTyped: true, keystrokes: s.keystrokes + 1 };
  }

  const expected = s.text[s.pos];
  const match = opts.easy ? foldChar(k) === foldChar(expected) : k === expected;
  if (!match) return wrong();

  const pos = s.pos + 1;
  const next = { ...s, pos, error: false, dotTyped: false, keystrokes: s.keystrokes + 1, finished: pos === s.text.length };
  return opts.easy && !next.finished ? autoSkip(next) : next;
}

// Avanza n caracteres sin escribirlos (poder "Salto"). Cuentan como pulsaciones correctas.
export function skip(state, n) {
  if (state.finished || n <= 0) return state;
  const pos = Math.min(state.text.length, state.pos + n);
  const moved = pos - state.pos;
  return { ...state, pos, error: false, dotTyped: false, keystrokes: state.keystrokes + moved, finished: pos === state.text.length };
}

export function backspace(state) {
  if (!state.error) return state;
  return { ...state, error: false };
}

export function isFinished(state) {
  return state.finished;
}

// PPM = (caracteres correctos / 5) / minutos
export function wpm(correctChars, elapsedMs) {
  if (!(elapsedMs > 0) || correctChars <= 0) return 0;
  return Math.round(correctChars / 5 / (elapsedMs / 60000));
}

// Precisión = pulsaciones correctas / pulsaciones totales, en porcentaje.
export function accuracy(keystrokes, errors) {
  if (keystrokes <= 0) return 100;
  const correct = Math.max(0, keystrokes - errors);
  return Math.round((correct / keystrokes) * 100);
}
