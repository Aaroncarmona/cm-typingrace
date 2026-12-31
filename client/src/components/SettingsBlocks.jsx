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
  THEME_IDS,
  THEME_ICONS,
  THEME_LABELS,
  themeCounts,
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

// Al cambiar de idioma o de nivel, las categorías elegidas que se queden sin textos se quitan de la lista
// (si no queda ninguna, vuelve a "Todas"). Devuelve el cambio ya corregido.
export function pruneThemes(settings, patch) {
  const next = { ...settings, ...patch };
  const themes = next.themes ?? [];
  if (('lang' in patch || 'level' in patch) && themes.length > 0) {
    const counts = themeCounts(next.lang, next.level);
    const kept = themes.filter((t) => counts[t] > 0);
    if (kept.length !== themes.length) return { ...patch, themes: kept };
  }
  return patch;
}

export function SettingsFields({ settings, onChange, disabled = false, showPowers = false }) {
  const change = (patch) => onChange(pruneThemes(settings, patch));
  return (
    <>
    <div className="fields">
      <Field label="Modo" value={settings.mode} disabled={disabled} onChange={(mode) => change({ mode })}
        options={MODES.map((m) => ({ value: m, label: MODE_LABELS[m] }))} />
      <Field label="Idioma" value={settings.lang} disabled={disabled} onChange={(lang) => change({ lang })}
        options={LANGS.map((l) => ({ value: l, label: LANG_LABELS[l] }))} />
      <Field label="Nivel" value={settings.level} disabled={disabled} onChange={(level) => change({ level })}
        options={LEVELS.map((l) => ({ value: l, label: LEVEL_LABELS[l] }))} />
      {settings.mode === 'time' && (
        <Field label="Duración" value={settings.duration} disabled={disabled} onChange={(duration) => change({ duration })}
          options={DURATIONS.map((d) => ({ value: d, label: `${d} s` }))} />
      )}
      <Field wide hint={ERROR_MODE_HINTS[settings.errorMode]} label="Al equivocarte" value={settings.errorMode} disabled={disabled} onChange={(errorMode) => change({ errorMode })}
        options={ERROR_MODES.map((m) => ({ value: m, label: ERROR_MODE_LABELS[m] }))} />
    </div>
    {showPowers && <PowerSettings settings={settings} onChange={onChange} disabled={disabled} />}
    </>
  );
}

// Bloque de categorías, aparte de los demás ajustes (como el de poderes): "Todas (al azar)" o una o varias.
// Cada tarjeta muestra cuántos textos tiene esa categoría en el idioma y nivel elegidos; sin textos, no se puede marcar.
export function ThemeSettings({ settings, onChange, disabled = false }) {
  const counts = themeCounts(settings.lang, settings.level);
  const chosen = new Set(settings.themes ?? []);
  const all = chosen.size === 0;

  const toggle = (id) => {
    const next = new Set(chosen);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onChange({ themes: THEME_IDS.filter((t) => next.has(t)) });
  };
  const names = THEME_IDS.filter((t) => chosen.has(t)).map((t) => THEME_LABELS[t]).join(', ');

  return (
    <div className="theme-settings">
      <p className="block-hint">
        {all
          ? 'Cada partida elige un texto al azar de cualquier categoría. Marca una o varias para limitarlo.'
          : `Solo saldrán textos de: ${names}.`}
      </p>
      <ul className="power-list theme-list">
        <li>
          <label className={`theme-card${all ? ' on' : ''}${disabled ? ' locked' : ''}`}>
            <input type="checkbox" checked={all} disabled={disabled} onChange={() => !all && onChange({ themes: [] })} />
            <span className="power-emoji" aria-hidden="true">🎲</span>
            <span className="power-body">
              <span className="power-title"><strong>Todas (al azar)</strong></span>
              <small>Mezcla todas las categorías</small>
            </span>
          </label>
        </li>
        {THEME_IDS.map((id) => {
          const count = counts[id];
          const on = chosen.has(id);
          const unavailable = count === 0;
          return (
            <li key={id}>
              <label className={`theme-card${on ? ' on' : ''}${disabled ? ' locked' : ''}${unavailable ? ' unavailable' : ''}`}>
                <input type="checkbox" checked={on} disabled={disabled || unavailable} onChange={() => toggle(id)} />
                <span className="power-emoji" aria-hidden="true">{THEME_ICONS[id]}</span>
                <span className="power-body">
                  <span className="power-title"><strong>{THEME_LABELS[id]}</strong></span>
                  <small>{unavailable ? 'Sin textos aquí' : `${count} ${count === 1 ? 'texto' : 'textos'}`}</small>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
