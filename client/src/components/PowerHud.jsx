import { POWERS } from '@typing/shared';

// Barra bajo la tarjeta: poder guardado, efectos activos y avisos.
export default function PowerHud({ power, effects, now, feed, onUse }) {
  const held = power ? POWERS[power] : null;
  const active = Object.entries(effects)
    .filter(([, until]) => until > now)
    .map(([id, until]) => ({ ...POWERS[id], left: Math.ceil((until - now) / 1000) }));

  return (
    <div className="hud" data-testid="power-hud">
      <div className="hud-row">
        {held ? (
          <button type="button" className={`power-ready ${held.kind}`} onClick={onUse} title={held.desc}>
            <span className="power-icon">{held.icon}</span>
            <span>
              <strong>{held.name}</strong>
              <small>Pulsa Enter para usarlo</small>
            </span>
          </button>
        ) : (
          <p className="gold-hint">
            Escribe una <span className="gold-sample">frase dorada</span> (5 palabras) sin fallos para ganar un poder
          </p>
        )}
        <div className="effects">
          {active.map((e) => (
            <span key={e.id} className={`effect ${e.kind}`}>{e.icon} {e.name} {e.left}s</span>
          ))}
        </div>
      </div>
      <ul className="feed" aria-live="polite">
        {feed.map((f) => <li key={f.seq}>{f.text}</li>)}
      </ul>
    </div>
  );
}
