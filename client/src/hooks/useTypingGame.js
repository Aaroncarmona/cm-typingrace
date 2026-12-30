import { useCallback, useEffect, useRef, useState } from 'react';
import { accuracy, applyKey, backspace, createState, needsDot, skip, wpm } from '@typing/shared';
import { audio, recordGameWpm } from '../audio/index.js';

const pad = (n) => String(n).padStart(2, '0');
export const formatClock = (sec) => `${pad(Math.floor(sec / 60))}:${pad(sec % 60)}`;

/**
 * Motor de una partida de escritura.
 * - Solitario: el reloj arranca con la primera tecla.
 * - Multijugador (`external`): el reloj arranca cuando `running` pasa a true.
 * - `stopped` detiene la partida desde fuera (p. ej. el servidor ya cerró).
 */
export function useTypingGame({ text, mode, durationSec = 60, errorMode = 'backspace', external = false, running = false, stopped = false, frozen = false, forgive = false, easy = false, dots = false }) {
  const [state, setState] = useState(() => createState(text, { errorMode }));
  const [startedAt, setStartedAt] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const stateRef = useRef(state);
  stateRef.current = state;
  // Efectos temporales de poderes que cambian cómo se evalúa cada tecla.
  const optsRef = useRef({});
  optsRef.current = { forgive, easy, dots };

  const limitMs = mode === 'time' ? durationSec * 1000 : Infinity;
  const elapsedRaw = startedAt === null ? 0 : now - startedAt;
  const timeUp = elapsedRaw >= limitMs;
  const done = state.finished || timeUp || stopped;
  const elapsedMs = Math.min(elapsedRaw, limitMs);

  useEffect(() => {
    if (external && running && startedAt === null) {
      const t = Date.now();
      setStartedAt(t);
      setNow(t);
    }
  }, [external, running, startedAt]);

  useEffect(() => {
    if (startedAt === null || done) return undefined;
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [startedAt, done]);

  const canType = !done && !frozen && (!external || (running && startedAt !== null));

  const onKey = useCallback(
    (key) => {
      if (!canType) return;
      audio.unlock(); // estamos dentro de un gesto del usuario: el navegador permite sonar
      if (!external && startedAt === null) {
        const t = Date.now();
        setStartedAt(t);
        setNow(t);
      }
      const cur = stateRef.current;
      const next = applyKey(cur, key, optsRef.current);
      if (next === cur) return;
      stateRef.current = next;
      setState(next);
      audio.keystroke(next.errors === cur.errors); // acierto: tic y ritmo; fallo: tipeo malo
    },
    [canType, external, startedAt],
  );

  const onBackspace = useCallback(() => {
    if (!canType) return;
    const next = backspace(stateRef.current);
    stateRef.current = next;
    setState(next);
  }, [canType]);

  // Poder "Salto": avanza sin escribir.
  const jump = useCallback((n) => {
    if (done) return;
    const next = skip(stateRef.current, n);
    stateRef.current = next;
    setState(next);
  }, [done]);

  // En Tiempo, el PPM se mide sobre la duración completa salvo que se acabe el texto antes.
  const basisMs = mode === 'time' && !state.finished && timeUp ? durationSec * 1000 : elapsedMs;
  const stats = {
    wpm: wpm(state.pos, basisMs),
    accuracy: accuracy(state.keystrokes, state.errors),
    errors: state.errors,
    chars: state.pos,
    elapsedMs: basisMs,
  };

  const elapsedSec = Math.floor(elapsedMs / 1000);
  let timerLabel;
  if (mode === 'time') {
    timerLabel = startedAt === null ? formatClock(durationSec) : `${Math.max(0, Math.ceil((limitMs - elapsedMs) / 1000))} sec`;
  } else {
    timerLabel = startedAt === null ? '00:00' : `${elapsedSec} sec`;
  }

  const dotPending = needsDot(state, { dots });

  // Música mientras se juega; al terminar suena el final y se actualiza tu promedio de PPM.
  const started = startedAt !== null;
  useEffect(() => {
    if (!started || done) return undefined;
    audio.startMusic();
    return () => audio.stopMusic();
  }, [started, done]);

  const finishedOnce = useRef(false);
  useEffect(() => {
    if (!done || finishedOnce.current) return;
    finishedOnce.current = true;
    if (state.finished || timeUp) audio.play('finish');
    recordGameWpm(stats.wpm, state.pos);
  }, [done]); // eslint-disable-line react-hooks/exhaustive-deps

  return { state, dotPending, onKey, onBackspace, jump, done, started, stats, timerLabel };
}
