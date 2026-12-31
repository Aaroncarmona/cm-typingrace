// Icono grande que aparece un momento al activarse un poder. Se vuelve a animar cuando cambia `burst.key`.
// tone: good (ventaja tuya) | bad (hechizo que recibes) | cast (hechizo que lanzas) | block (bloqueo)
export default function PowerBurst({ burst }) {
  if (!burst) return null;
  return (
    <div className={`power-burst ${burst.tone}`} role="status" aria-live="polite" data-testid="power-burst">
      <span className="burst-icon" aria-hidden="true">{burst.icon}</span>
      <strong className="burst-title">{burst.title}</strong>
      {burst.sub && <span className="burst-sub">{burst.sub}</span>}
    </div>
  );
}

const seconds = (ms) => `${Number((ms / 1000).toFixed(1)).toString().replace('.', ',')} s`;

// Qué mostrar según quién lanza el poder y quién lo recibe. Devuelve null si el evento no te afecta.
export function burstFor(event, me, def) {
  const hex = def.kind === 'hex';
  const mineIsCaster = event.by === me;
  const mineIsTarget = event.targetId === me;
  const dur = event.durationMs ? ` · ${seconds(event.durationMs)}` : '';

  if (event.blocked) {
    if (mineIsTarget) return { tone: 'block', icon: '🛡️', title: '¡Bloqueado!', sub: `Detuviste ${def.name} de ${event.byName}` };
    if (mineIsCaster) return { tone: 'block', icon: '🛡️', title: 'Bloqueado', sub: `${event.targetName} se protegió de ${def.name}` };
    return null;
  }
  if (!hex) {
    if (!mineIsCaster) return null;
    const sub = event.power === 'jump' ? `+${event.jumpChars} caracteres` : `¡Activado!${dur}`;
    return { tone: 'good', icon: def.icon, title: def.name, sub };
  }
  if (mineIsTarget) return { tone: 'bad', icon: def.icon, title: def.name, sub: `${event.byName} te lo lanzó${dur}` };
  if (mineIsCaster) return { tone: 'cast', icon: def.icon, title: def.name, sub: `Lanzado a ${event.targetName}` };
  return null;
}
