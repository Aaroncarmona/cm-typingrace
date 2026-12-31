import { POINTS_BY_RANK } from '@typing/shared';
import { initials } from '../initials.js';
import { formatClock } from '../hooks/useTypingGame.js';
import { useCountUp } from '../hooks/useCountUp.js';

export function SoloResults({ stats, mode, onAgain, onHome }) {
  const secs = Math.round(stats.elapsedMs / 1000);
  return (
    <div className="card results">
      <h2>¡Terminaste!</h2>
      <div className="stats">
        <div><strong data-testid="res-wpm">{stats.wpm}</strong><span>PPM</span></div>
        <div><strong data-testid="res-acc">{stats.accuracy}%</strong><span>Precisión</span></div>
        <div><strong data-testid="res-err">{stats.errors}</strong><span>Errores</span></div>
        <div><strong>{mode === 'time' ? `${secs} s` : formatClock(secs)}</strong><span>Tiempo</span></div>
      </div>
      <div className="actions">
        <button className="btn primary" onClick={onAgain}>Otra vez</button>
        <button className="btn" onClick={onHome}>Inicio</button>
      </div>
    </div>
  );
}

// Podio de la partida (los 3 primeros): el 2.º a la izquierda, el 1.º en el centro y el 3.º a la derecha.
// Los bloques suben uno tras otro, de abajo hacia arriba, y al final aparece el trofeo.
const PODIUM_DELAY = { 3: 0.1, 2: 0.45, 1: 0.8 };

export function Podium({ results, meId }) {
  const top = results.slice(0, 3);
  const columns = [top[1], top[0], top[2]].filter(Boolean);
  return (
    <div className="podium" role="list" aria-label="Podio de la partida">
      {columns.map((r) => (
        <div key={r.id} role="listitem" className={`podium-col place-${r.rank}`} style={{ '--d': `${PODIUM_DELAY[r.rank]}s` }}>
          {r.rank === 1 && <span className="trophy" aria-hidden="true">🏆</span>}
          <div className="podium-label">
            <span className="avatar" style={{ background: r.color }}>{initials(r.name)}</span>
            <strong>{r.name}{r.id === meId ? ' (tú)' : ''}</strong>
            <span className="podium-points">+{r.points} pts</span>
          </div>
          <div className="podium-block">
            <span>{r.rank}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

const POINTS_DELAY_MS = 1700; // los puntos empiezan a sumarse cuando el podio ya está armado

function LeaderRow({ row, index, meId }) {
  const r = row.round; // resultado de esta partida (puede faltar si entró durante los resultados)
  const earned = r?.points ?? 0;
  const total = useCountUp(row.score, { from: row.score - earned, delay: POINTS_DELAY_MS + index * 120 });
  return (
    <tr className={row.id === meId ? 'me' : ''} style={{ '--i': index }}>
      <td>{index + 1}</td>
      <td>
        <span className="avatar small" style={{ background: row.color }}>{initials(row.name)}</span>
        {row.name}{row.id === meId ? ' (tú)' : ''}
      </td>
      <td>{r ? `${r.rank}.º` : '-'}</td>
      <td>{r ? r.wpm : '-'}</td>
      <td>{r ? `${r.accuracy}%` : '-'}</td>
      <td>{earned > 0 ? <span className="plus-chip" style={{ '--pd': `${POINTS_DELAY_MS + index * 120}ms` }}>+{earned}</span> : '-'}</td>
      <td className="score" data-testid={`score-${row.id}`}>{total}</td>
    </tr>
  );
}

// Marcador de la sala: ordenado por puntos acumulados. Los puntos de esta partida se suman con animación.
export function Leaderboard({ results, standings, meId, round }) {
  const byId = new Map(results.map((r) => [r.id, r]));
  const rows = standings.map((s) => ({ ...s, round: byId.get(s.id) }));
  return (
    <table className="ranking leaderboard">
      <caption>Marcador de la sala · Partida {round}</caption>
      <thead>
        <tr><th>#</th><th>Jugador</th><th>Partida</th><th>PPM</th><th>Precisión</th><th>Puntos</th><th>Total</th></tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <LeaderRow key={row.id} row={row} index={i} meId={meId} />
        ))}
      </tbody>
    </table>
  );
}

// Pantalla final de una partida en una sala: podio, marcador acumulado y botón de revancha.
export function ResultsScreen({ room, me, onBack }) {
  const results = room.results ?? [];
  return (
    <div className="card panel results-screen">
      <h2>Resultados</h2>
      <Podium results={results} meId={me} />
      <Leaderboard results={results} standings={room.standings ?? []} meId={me} round={room.round} />
      <p className="points-legend">
        Puntos por puesto: {POINTS_BY_RANK.map((p, i) => `${i + 1}.º ${p}`).join(' · ')} · el resto 1.
      </p>
      <button className="btn primary wide" onClick={onBack}>
        Volver a la sala (revancha)
      </button>
    </div>
  );
}
