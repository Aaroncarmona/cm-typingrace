import { useEffect, useRef } from 'react';
import {
  DURATIONS,
  ERROR_MODES,
  ERROR_MODE_HINTS,
  ERROR_MODE_LABELS,
  LANGS,
  LANG_LABELS,
  LEVELS,
  LEVEL_LABELS,
  LEVEL_STARS,
  THEME_ICONS,
  THEME_LABELS,
} from '@typing/shared';
import { ThemeSettings } from './SettingsBlocks.jsx';

const stars = (level) => '★'.repeat(LEVEL_STARS[level]) + '☆'.repeat(3 - LEVEL_STARS[level]);

// Modo y reloj en una sola lista: Carrera, o Tiempo con 30, 60 o 120 s.
const MODE_CHOICES = [
  { key: 'race', label: '🏁 Carrera', patch: { mode: 'race' } },
  ...DURATIONS.map((d) => ({ key: `time-${d}`, label: `⏱ ${d} s`, patch: { mode: 'time', duration: d } })),
];

// Lista de opciones de una etiqueta: se elige una y el menú se cierra.
function Choices({ label, options, value, onPick }) {
  return (
    <div role="menu" aria-label={label} className="choices">
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          role="menuitemradio"
          aria-checked={o.key === value}
          className={`choice${o.key === value ? ' on' : ''}`}
          onClick={() => onPick(o)}
        >
          {o.label}
          {o.hint && <small>{o.hint}</small>}
        </button>
      ))}
    </div>
  );
}

function Chip({ id, open, onOpen, className = '', label, wide = false, children }) {
  const isOpen = open === id;
  return (
    <span className={`chip-wrap${isOpen ? ' open' : ''}`}>
      <button
        type="button"
        className={`tag chip ${className}`}
        aria-haspopup="true"
        aria-expanded={isOpen}
        onClick={() => onOpen(isOpen ? null : id)}
      >
        {label}
        <span className="caret" aria-hidden="true">▾</span>
      </button>
      {isOpen && <div className={`chip-menu${wide ? ' wide' : ''}`}>{children}</div>}
    </span>
  );
}

/**
 * Las etiquetas de la ficha del texto, convertidas en ajustes (modo solo): al pulsar una se abre su lista
 * de opciones. Categoría, nivel, idioma, modo/tiempo y "al equivocarte".
 * `open` es la etiqueta abierta (o null) y `onOpen` la cambia; así solo hay un menú abierto a la vez.
 */
export default function EditableChips({ info, settings, open, onOpen, onChange }) {
  const rootRef = useRef(null);

  // Se cierra con Escape o al pulsar fuera.
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (!rootRef.current?.contains(e.target)) onOpen(null);
    };
    const esc = (e) => e.key === 'Escape' && onOpen(null);
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open, onOpen]);

  const pick = (patch) => {
    onChange(patch);
    onOpen(null);
  };
  const random = (settings.themes ?? []).length === 0;
  const modeKey = settings.mode === 'time' ? `time-${settings.duration}` : 'race';

  return (
    <span ref={rootRef} className="chips">
      <Chip
        id="themes"
        open={open}
        onOpen={onOpen}
        className="theme"
        wide
        label={
          <>
            <span aria-hidden="true">{THEME_ICONS[info.theme]}</span> {THEME_LABELS[info.theme]}
            {random && <span className="dice" role="img" aria-label="categorías al azar" title="Categorías al azar"> 🎲</span>}
          </>
        }
      >
        <ThemeSettings settings={settings} onChange={onChange} />
      </Chip>

      <Chip
        id="level"
        open={open}
        onOpen={onOpen}
        className="level"
        label={
          <>
            {LEVEL_LABELS[settings.level]} <span className="stars" aria-hidden="true">{stars(settings.level)}</span>
          </>
        }
      >
        <Choices
          label="Nivel"
          value={settings.level}
          options={LEVELS.map((l) => ({ key: l, label: `${LEVEL_LABELS[l]} ${stars(l)}`, patch: { level: l } }))}
          onPick={(o) => pick(o.patch)}
        />
      </Chip>

      <Chip
        id="lang"
        open={open}
        onOpen={onOpen}
        label={
          <>
            <span aria-hidden="true">🌐</span> {LANG_LABELS[settings.lang]}
          </>
        }
      >
        <Choices
          label="Idioma"
          value={settings.lang}
          options={LANGS.map((l) => ({ key: l, label: LANG_LABELS[l], patch: { lang: l } }))}
          onPick={(o) => pick(o.patch)}
        />
      </Chip>

      <Chip id="mode" open={open} onOpen={onOpen} className="mode" label={MODE_CHOICES.find((m) => m.key === modeKey)?.label ?? '🏁 Carrera'}>
        <Choices label="Modo y tiempo" value={modeKey} options={MODE_CHOICES} onPick={(o) => pick(o.patch)} />
      </Chip>

      <Chip
        id="errorMode"
        open={open}
        onOpen={onOpen}
        label={
          <>
            <span aria-hidden="true">✍️</span> {ERROR_MODE_LABELS[settings.errorMode]}
          </>
        }
      >
        <Choices
          label="Al equivocarte"
          value={settings.errorMode}
          options={ERROR_MODES.map((m) => ({ key: m, label: ERROR_MODE_LABELS[m], hint: ERROR_MODE_HINTS[m], patch: { errorMode: m } }))}
          onPick={(o) => pick(o.patch)}
        />
      </Chip>
    </span>
  );
}
