import { useEffect, useRef } from 'react';
import {
  DURATIONS,
  ERROR_MODES,
  KIND_LABELS,
  POWERS,
  POWER_IDS,
  ERROR_MODE_HINTS,
  ERROR_MODE_LABELS,
  LANGS,
  LANG_LABELS,
  LEVELS,
  LEVEL_LABELS,
  MODES,
  MODE_LABELS,
} from '@typing/shared';

function Field({ label, value, options, onChange, disabled, wide = false, hint = null }) {
  return (
    <label className={`field${wide ? ' wide' : ''}`}>
      <span>{label}</span>
      <select value={value} disabled={disabled} onChange={(e) => onChange(options.find((o) => String(o.value) === e.target.value).value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {hint && <small className="field-hint">{hint}</small>}
    </label>
  );
}

export function PowerSettings({ settings, onChange, disabled }) {
  const toggle = (id) => {
    const set = new Set(settings.powers);
    if (set.has(id)) set.delete(id);
    else set.add(id);
    onChange({ powers: POWER_IDS.filter((p) => set.has(p)) });
  };
  return (
    <div className="power-settings">
      <label className="switch">
        <input
          type="checkbox"
          checked={settings.powersEnabled}
          disabled={disabled}
          onChange={(e) => onChange({ powersEnabled: e.target.checked })}
        />
        <span>
          <strong>Activar poderes</strong>
          <small>
            Las frases doradas del texto dan un poder si las escribes sin fallos. Se usa con Enter.
          </small>
        </span>
      </label>
      {settings.powersEnabled && (
        <ul className="power-list">
          {POWER_IDS.map((id) => {
            const p = POWERS[id];
            const on = settings.powers.includes(id);
            return (
              <li key={id}>
                <label className={`power-card ${p.kind}${on ? ' on' : ''}${disabled ? ' locked' : ''}`}>
                  <input type="checkbox" checked={on} disabled={disabled} onChange={() => toggle(id)} />
                  <span className="power-emoji" aria-hidden="true">{p.icon}</span>
                  <span className="power-body">
                    <span className="power-title">
                      <strong>{p.name}</strong>
                      <em className={`kind ${p.kind}`}>{KIND_LABELS[p.kind]}</em>
                    </span>
                    <small>{p.desc}</small>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function SettingsFields({ settings, onChange, disabled = false, showPowers = false }) {
  return (
    <>
    <div className="fields">
      <Field label="Modo" value={settings.mode} disabled={disabled} onChange={(mode) => onChange({ mode })}
        options={MODES.map((m) => ({ value: m, label: MODE_LABELS[m] }))} />
      <Field label="Idioma" value={settings.lang} disabled={disabled} onChange={(lang) => onChange({ lang })}
        options={LANGS.map((l) => ({ value: l, label: LANG_LABELS[l] }))} />
      <Field label="Nivel" value={settings.level} disabled={disabled} onChange={(level) => onChange({ level })}
        options={LEVELS.map((l) => ({ value: l, label: LEVEL_LABELS[l] }))} />
      <Field wide hint={ERROR_MODE_HINTS[settings.errorMode]} label="Al equivocarte" value={settings.errorMode} disabled={disabled} onChange={(errorMode) => onChange({ errorMode })}
        options={ERROR_MODES.map((m) => ({ value: m, label: ERROR_MODE_LABELS[m] }))} />
      {settings.mode === 'time' && (
        <Field label="Duración" value={settings.duration} disabled={disabled} onChange={(duration) => onChange({ duration })}
          options={DURATIONS.map((d) => ({ value: d, label: `${d} s` }))} />
      )}
    </div>
    {showPowers && <PowerSettings settings={settings} onChange={onChange} disabled={disabled} />}
    </>
  );
}

// Píldora de la tarjeta: muestra el modo y el idioma, y abre el diálogo de ajustes.
export default function SettingsPill({ settings, onOpen }) {
  return (
    <div className="pill-wrap">
      <button type="button" className="pill" onClick={onOpen} aria-haspopup="dialog" aria-label="Ajustes">
        <span aria-hidden="true">⚙︎</span>
        <span className="pill-text">{MODE_LABELS[settings.mode]} · {LANG_LABELS[settings.lang]}</span>
      </button>
    </div>
  );
}

// Diálogo centrado con todos los ajustes. Se cierra con Escape, con clic fuera, con × o con "Listo".
export function SettingsDialog({ settings, onChange, onClose }) {
  const dialogRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  // El foco entra al diálogo una sola vez; los cambios de ajustes no se lo quitan al selector.
  useEffect(() => {
    dialogRef.current?.focus();
    const onKey = (e) => e.key === 'Escape' && closeRef.current();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="settings-title" tabIndex={-1} ref={dialogRef}>
        <header>
          <h2 id="settings-title">Ajustes de práctica</h2>
          <button type="button" className="modal-close" aria-label="Cerrar ajustes" onClick={onClose}>
            ×
          </button>
        </header>
        <SettingsFields settings={settings} onChange={onChange} />
        <p className="modal-note">Al cambiar un ajuste empieza un texto nuevo. Se guardan para la próxima vez.</p>
        <button type="button" className="btn primary wide" onClick={onClose}>
          Listo
        </button>
      </div>
    </div>
  );
}
