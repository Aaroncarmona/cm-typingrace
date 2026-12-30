import { formatClock } from '../hooks/useTypingGame.js';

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

export function Ranking({ results, meId }) {
  return (
    <table className="ranking">
      <thead>
        <tr><th>#</th><th>Jugador</th><th>PPM</th><th>Precisión</th><th>Progreso</th></tr>
      </thead>
      <tbody>
        {results.map((r) => (
          <tr key={r.id} className={r.id === meId ? 'me' : ''}>
            <td>{r.rank}</td>
            <td><span className="dot" style={{ background: r.color }} />{r.name}{r.id === meId ? ' (tú)' : ''}</td>
            <td>{r.wpm}</td>
            <td>{r.accuracy}%</td>
            <td>{r.finished ? 'Completó' : `${Math.round((r.pos / r.total) * 100)}%`}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
