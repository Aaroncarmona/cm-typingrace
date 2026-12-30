import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { initials } from '../initials.js';
import { foldChar, isSpecialChar } from '@typing/shared';
import { scrambleDisplay } from '../scramble.js';

/**
 * Tarjeta de escritura estilo Ratatype.
 * `remotes`: [{ id, name, color, pos }] — cursores de los rivales dentro del texto.
 */
export default function TypingBoard({
  text,
  state,
  remotes = [],
  timerLabel,
  onKey,
  onBackspace,
  onRestart,
  disabled = false,
  overlay = null,
  footerExtra = null,
  fog = false,
  scramble = false,
  frozen = false,
  onEnter = null,
  gold = [],
  goldLost = null,
  easy = false,
  dotPending = false,
}) {
  const inputRef = useRef(null);
  const textRef = useRef(null);
  const composing = useRef(false);
  const [offset, setOffset] = useState(0);
  const [focused, setFocused] = useState(false);
  const showFocusNotice = !disabled && !focused;

  // Mantiene visible la línea actual en la segunda fila de una ventana de 4 líneas.
  useLayoutEffect(() => {
    const el = textRef.current;
    const anchor = el?.querySelector('[data-anchor]');
    if (!anchor) return;
    const lineHeight = parseFloat(getComputedStyle(el).lineHeight) || 0;
    setOffset(Math.max(0, anchor.offsetTop - lineHeight));
  }, [state.pos, text]);

  useLayoutEffect(() => {
    if (!disabled) inputRef.current?.focus();
  }, [disabled]);

  const feed = (value) => {
    for (const ch of value) onKey(ch);
  };

  const handleInput = (e) => {
    if (composing.current || e.nativeEvent?.isComposing) return;
    feed(e.target.value);
    e.target.value = '';
  };

  const handleCompositionEnd = (e) => {
    composing.current = false;
    feed(e.target.value);
    e.target.value = '';
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Backspace') {
      e.preventDefault();
      onBackspace();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (!e.repeat) onEnter?.();
    } else if (e.key === 'Tab') {
      e.preventDefault();
    }
  };

  const remotesAt = (i) => remotes.filter((r) => Math.min(r.pos, text.length) === i);

  const renderRemotes = (i) =>
    remotesAt(i).map((r, k) => (
      <span key={r.id} className="remote" data-testid={`remote-${r.id}`} style={{ '--rc': r.color }}>
        <span
          className="remote-drop"
          title={r.name}
          aria-label={r.name}
          style={{ '--k': k }}
        >
          <span className="remote-initials">{initials(r.name)}</span>
        </span>
      </span>
    ));

  // Para cada carácter, a qué palabra dorada pertenece (-1 si a ninguna).
  const goldAt = useMemo(() => {
    const map = new Int16Array(text.length).fill(-1);
    gold.forEach(([s, e], idx) => map.fill(idx, s, e));
    return map;
  }, [gold, text]);

  let shown = scramble ? scrambleDisplay(text, state.pos) : null;
  if (easy) {
    // Modo fácil: lo que falta por escribir se muestra en minúsculas y sin tildes.
    shown = (shown ?? text.split('')).map((c, i) => (i >= state.pos && !isSpecialChar(c) ? foldChar(c) : c));
  }
  const chars = [];
  for (let i = 0; i < text.length; i += 1) {
    const isCurrent = i === state.pos;
    let cls = i < state.pos ? 'ch ok' : 'ch';
    if (isCurrent && state.error) cls += ' bad';
    if (isCurrent && !disabled) cls += ' cursor';
    if (fog && i > state.pos) cls += ' fogged';
    if (easy && i >= state.pos && isSpecialChar(text[i])) cls += ' skippable';
    const g = goldAt[i];
    if (g >= 0) cls += goldLost?.has(g) ? ' gold lost' : ' gold';
    chars.push(
      <span key={i} className={cls} data-index={i} {...(isCurrent ? { 'data-anchor': '' } : {})}>
        {isCurrent && dotPending && <span className="dot-hint" aria-label="Escribe un punto">.</span>}
        {shown ? shown[i] : text[i]}
        {renderRemotes(i)}
      </span>,
    );
  }
  const atEnd = state.pos >= text.length;
  chars.push(
    <span key="end" className="ch end" data-index={text.length} {...(atEnd ? { 'data-anchor': '' } : {})}>
      {renderRemotes(text.length)}
    </span>,
  );

  return (
    <div
      className={`card${frozen ? ' frozen' : ''}`}
      onClick={(e) => {
        // Los controles de ajustes necesitan conservar su propio foco (si no, el desplegable se cierra).
        if (e.target.closest('select, option, .pill-wrap')) return;
        inputRef.current?.focus();
      }}
    >
      <div className={`text-window${showFocusNotice ? ' blurred' : ''}`}>
        <div className="text" ref={textRef} style={{ transform: `translateY(-${offset}px)` }} data-testid="text">
          {chars}
        </div>
      </div>

      <input
        ref={inputRef}
        className="hidden-input"
        aria-label="Escribe aquí"
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        disabled={disabled}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={handleKeyDown}
        onInput={handleInput}
        onCompositionStart={() => {
          composing.current = true;
        }}
        onCompositionEnd={handleCompositionEnd}
      />

      <div className="card-footer">
        {onRestart && (
          <button type="button" className="timer" onClick={onRestart} title="Reiniciar">
            <span className="restart-icon" aria-hidden="true">↻</span>
            <span data-testid="timer">{timerLabel}</span>
          </button>
        )}
        {!onRestart && <span className="timer static" data-testid="timer">{timerLabel}</span>}
        {footerExtra}
      </div>

      {frozen && <div className="frozen-badge">🧊 ¡Congelado!</div>}

      {showFocusNotice && (
        <button type="button" className="focus-notice" onClick={() => inputRef.current?.focus()}>
          Haz clic aquí para continuar
        </button>
      )}

      {overlay && <div className="overlay">{overlay}</div>}
    </div>
  );
}
