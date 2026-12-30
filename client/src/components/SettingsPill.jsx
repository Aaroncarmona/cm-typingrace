import { useState } from 'react';
import {
  DURATIONS,
  ERROR_MODES,
  KIND_LABELS,
  POWERS,
  POWER_IDS,
  ERROR_MODE_LABELS,
  LANGS,
  LANG_LABELS,
  LEVELS,
  LEVEL_LABELS,
  MODES,
  MODE_LABELS,
} from '@typing/shared';

function Field({ label, value, options, onChange, disabled, wide = false }) {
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
      <Field wide label="Al equivocarte" value={settings.errorMode} disabled={disabled} onChange={(errorMode) => onChange({ errorMode })}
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

// Píldora de ajustes de la tarjeta (icono de controles), con panel desplegable.
export default function SettingsPill({ settings, onChange }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="pill-wrap">
      <button type="button" className="pill" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Ajustes">
        <span aria-hidden="true">⚙︎</span>
        <span className="pill-text">{MODE_LABELS[settings.mode]} · {LANG_LABELS[settings.lang]}</span>
      </button>
      {open && (
        <div className="popover">
          <SettingsFields settings={settings} onChange={onChange} />
        </div>
      )}
    </div>
  );
}
