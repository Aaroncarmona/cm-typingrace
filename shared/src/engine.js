// Reglas de escritura estilo Ratatype. Funciones puras: no mutan el estado.
//
// Modos de corrección (errorMode):
//  - 'backspace': tras un fallo hay que pulsar retroceso para seguir.
//  - 'retype':    el fallo no avanza, pero basta con escribir la letra correcta.
//  - 'edclub':    reglas de EdClub / TypingClub (ver abajo).
//
// Reglas de EdClub (según su documentación):
//  1. Una tecla equivocada no frena: la letra queda en rojo y el cursor sigue solo.
//  2. Cada error cuenta y marca esa posición, aunque se corrija después ("precisión real").
//  3. "Bloqueo por errores": el cursor se detiene tras EDCLUB_BLOCK_ON fallos SEGUIDOS. Una letra
//     correcta reinicia esa cuenta, así que pueden quedar varios fallos sueltos en el texto.
//  4. Retroceso corrige borrando hacia atrás, sin pasar del primer fallo pendiente.
//  5. Lo corregido se muestra en amarillo; lo acertado a la primera, en verde.
//
// Opciones de applyKey (efectos temporales de los poderes):
//  - easy:    se acepta minúscula y sin tildes, y los signos se saltan solos.
//  - dots:    hay que teclear un "." extra al terminar cada palabra (antes del espacio).
//  - forgive: las teclas equivocadas se ignoran por completo.
//
// `pos` siempre es el largo del prefijo correcto (lo que se informa al servidor). En 'edclub' el
// cursor puede ir por delante: `pend` describe lo escrito desde `pos` ('w' = mala, 'c' = correcta;
// siempre empieza por 'w'). Ver cursorOf().

export const EDCLUB_BLOCK_ON = 2; // fallos seguidos que detienen el cursor (EdClub permite 1, 2 o 3)

// Signo o símbolo: cualquier cosa que no sea letra, número ni espacio.
export const isSpecialChar = (c) => /[^\p{L}\p{N}\s]/u.test(c);
// Letra sin mayúscula ni tilde.
export const foldChar = (c) => c.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function createState(text, { errorMode = 'backspace' } = {}) {
  return {
    text,
    errorMode,
    pos: 0,
    error: false, // la última tecla fue rechazada (el cursor se detuvo)
    dotTyped: false,
    keystrokes: 0,
    errors: 0,
    finished: false,
    pend: '', // edclub: lo escrito desde `pos`, 'w' mala / 'c' correcta
    streak: 0, // edclub: fallos seguidos
    dirty: new Set(), // posiciones donde hubo un fallo (se muestran en amarillo al corregirlas)
  };
}

// Dónde está el cursor: igual que `pos`, salvo en edclub con fallos pendientes.
export const cursorOf = (state) => state.pos + (state.pend ? state.pend.length : 0);

// ¿Toca teclear el punto extra de "Punto final"? Solo al final de una palabra que no termina ya en ".".
export function needsDot(state, opts = {}) {
  const c = cursorOf(state);
  return (
    !!opts.dots &&
    !state.finished &&
    c > 0 &&
    c < state.text.length &&
    state.text[c] === ' ' &&
    state.text[c - 1] !== '.' &&
    !state.dotTyped
  );
}

// Salta los signos que tocan a continuación (cuentan como pulsaciones correctas).
function autoSkip(state) {
  const start = cursorOf(state);
  let c = start;
  while (c < state.text.length && isSpecialChar(state.text[c])) c += 1;
  const moved = c - start;
  if (moved === 0) return state;
  const next = { ...state, dotTyped: false, keystrokes: state.keystrokes + moved };
  if (state.pend) {
    next.pend = state.pend + 'c'.repeat(moved);
  } else {
    next.pos = state.pos + moved;
    next.finished = next.pos === state.text.length;
  }
  return next;
}

export function applyKey(state, key, opts = {}) {
  if (state.finished) return state;
  const edclub = state.errorMode === 'edclub';
  if (state.error && state.errorMode !== 'retype' && !edclub) return state;
  if (typeof key !== 'string') return state;
  const k = key.normalize('NFC');
  if (k.length !== 1) return state;

  const s = opts.easy ? autoSkip(state) : state;
  if (s.finished) return s;

  // Tecla rechazada: cuenta como fallo pero el cursor no se mueve.
  const refuse = () =>
    opts.forgive ? state : { ...s, error: true, keystrokes: s.keystrokes + 1, errors: s.errors + 1 };

  if (needsDot(s, opts)) {
    if (k !== '.') return refuse();
    return { ...s, error: false, dotTyped: true, keystrokes: s.keystrokes + 1 };
  }

  const cursor = cursorOf(s);
  const expected = s.text[cursor];
  if (expected === undefined) return state; // el cursor ya está al final: hay que borrar el fallo
  const match = opts.easy ? foldChar(k) === foldChar(expected) : k === expected;

  if (!match) {
    if (opts.forgive) return state;
    if (!edclub) return refuse();
    // Cada fallo se registra en su posición, se acepte o no la tecla.
    const streak = s.streak + 1;
    const wrong = {
      ...s,
      streak,
      dotTyped: false,
      dirty: new Set(s.dirty).add(cursor),
      keystrokes: s.keystrokes + 1,
      errors: s.errors + 1,
    };
    // Bloqueo por errores: tras varios fallos seguidos el cursor se detiene.
    if (streak >= EDCLUB_BLOCK_ON) return { ...wrong, error: true };
    return { ...wrong, error: false, pend: s.pend + 'w' };
  }

  // Letra correcta: reinicia la cuenta de fallos seguidos.
  if (edclub && s.pend) {
    const next = { ...s, error: false, dotTyped: false, streak: 0, pend: s.pend + 'c', keystrokes: s.keystrokes + 1 };
    return opts.easy ? autoSkip(next) : next;
  }
  const pos = s.pos + 1;
  const next = {
    ...s,
    pos,
    error: false,
    dotTyped: false,
    streak: 0,
    keystrokes: s.keystrokes + 1,
    finished: pos === s.text.length,
  };
  return opts.easy && !next.finished ? autoSkip(next) : next;
}

// Avanza n caracteres sin escribirlos (poder "Salto"). Cuentan como pulsaciones correctas.
// Si había fallos pendientes en edclub, el salto los deja atrás.
export function skip(state, n) {
  if (state.finished || n <= 0) return state;
  const pos = Math.min(state.text.length, cursorOf(state) + n);
  const moved = pos - state.pos;
  return {
    ...state,
    pos,
    error: false,
    pend: '',
    streak: 0,
    dotTyped: false,
    keystrokes: state.keystrokes + moved,
    finished: pos === state.text.length,
  };
}

// En edclub, retroceso borra la última letra escrita, pero nunca más atrás del primer fallo.
// En los otros modos solo quita la marca de fallo.
export function backspace(state) {
  if (state.errorMode === 'edclub') {
    if (state.pend) return { ...state, pend: state.pend.slice(0, -1), error: false, dotTyped: false, streak: 0 };
    if (state.error) return { ...state, error: false, streak: 0 };
    return state;
  }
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
