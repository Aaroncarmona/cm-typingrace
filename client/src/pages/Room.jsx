import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { MAX_PLAYERS, COUNTDOWN_SECONDS, POWERS, cursorOf } from '@typing/shared';
import TypingBoard from '../components/TypingBoard.jsx';
import { PowerSettings, SettingsFields, ThemeSettings } from '../components/SettingsBlocks.jsx';
import { initials } from '../initials.js';
import { ResultsScreen } from '../components/Results.jsx';
import PowerHud from '../components/PowerHud.jsx';
import IntroScreen from '../components/IntroScreen.jsx';
import PowerBurst, { burstFor } from '../components/PowerBurst.jsx';
import SoundControl from '../components/SoundControl.jsx';
import { setChatOpen } from '../chat/store.js';
import { audio, getSoundSettings } from '../audio/index.js';
import { moodFor } from '../audio/music.js';
import { useTypingGame } from '../hooks/useTypingGame.js';
import { loadName, saveName, saveSettings } from '../storage.js';
import { request, socket } from '../net.js';

const PROGRESS_INTERVAL_MS = 100;
let powerSeq = 0;
let feedSeq = 0;

export function Lobby({ room, me, isHost }) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const link = `${window.location.origin}/sala/${room.code}`;
  const isPublic = room.public;
  const meReady = !!room.players.find((p) => p.id === me)?.ready;
  const waiting = room.players.length < 2;

  // Cuenta atrás del arranque automático (el servidor manda cuánto falta; el reloj corre aquí).
  const [deadline, setDeadline] = useState(null);
  const [tick, setTick] = useState(() => Date.now());
  useEffect(() => {
    setDeadline(room.autoStartInMs == null ? null : Date.now() + room.autoStartInMs);
  }, [room.autoStartInMs]);
  useEffect(() => {
    if (deadline === null) return undefined;
    const id = setInterval(() => setTick(Date.now()), 250);
    return () => clearInterval(id);
  }, [deadline]);
  const secondsLeft = deadline === null ? null : Math.max(0, Math.ceil((deadline - tick) / 1000));

  const run = (event, payload) =>
    request(event, payload).then(() => setError('')).catch((e) => setError(e.message));

  // Cada cambio de ajustes se recuerda para la próxima sala que crees.
  const changeSettings = (patch) =>
    request('room:settings', patch)
      .then(() => {
        setError('');
        saveSettings('room', { ...room.settings, ...patch });
      })
      .catch((e) => setError(e.message));

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setError('No se pudo copiar. Copia el enlace manualmente.');
    }
  };

  return (
    <div className="lobby">
      <section className="card lobby-head">
        <div className="room-code">
          <span className="label">
            Código de sala
            {isPublic && <span className="public-badge">🌐 Pública</span>}
          </span>
          <div className="code-tiles" data-testid="room-code" aria-label={`Código ${room.code}`}>
            {[...room.code].map((ch, i) => <span key={i}>{ch}</span>)}
          </div>
        </div>
        <button className="btn small" onClick={copy}>{copied ? '¡Copiado!' : 'Copiar enlace'}</button>
      </section>

      <div className="lobby-cols">
        <section className="card section">
          <h3>Jugadores <span className="count">{room.players.length}/{MAX_PLAYERS}</span></h3>
          <ul className="players">
            {room.players.map((p) => (
              <li key={p.id}>
                <span className="avatar" style={{ background: p.color }}>{initials(p.name)}</span>
                <span className="player-name">
                  {p.name}
                  {p.id === me && <em> (tú)</em>}
                </span>
                {p.id === room.hostId && <span className="badge">Anfitrión</span>}
                {isPublic && (
                  <span className={`ready-pill${p.ready ? ' on' : ''}`}>{p.ready ? '✓ Listo' : 'Esperando'}</span>
                )}
              </li>
            ))}
          </ul>
        </section>

        <section className="card section">
          <h3>Ajustes {!isHost && <small>Los elige el anfitrión</small>}</h3>
          <SettingsFields settings={room.settings} disabled={!isHost} onChange={changeSettings} />
        </section>
      </div>

      {room.round > 0 && (
        <section className="card section">
          <h3>Marcador de la sala <span className="count">Partida {room.round}</span></h3>
          <ol className="scoreboard">
            {room.standings.map((s, i) => (
              <li key={s.id}>
                <span className="pos">{i + 1}</span>
                <span className="avatar small" style={{ background: s.color }}>{initials(s.name)}</span>
                <span className="player-name">{s.name}{s.id === me ? ' (tú)' : ''}</span>
                <span className="wins">{s.wins} {s.wins === 1 ? 'victoria' : 'victorias'}</span>
                <strong>{s.score} pts</strong>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="card section">
        <h3>Categorías</h3>
        <ThemeSettings settings={room.settings} disabled={!isHost} onChange={changeSettings} />
      </section>

      <section className="card section">
        <h3>Poderes</h3>
        <PowerSettings settings={room.settings} disabled={!isHost} onChange={changeSettings} />
      </section>

      <div className="lobby-start">
        {isPublic ? (
          <>
            <p className="auto-start" data-testid="auto-start">
              {waiting
                ? 'Esperando más jugadores… comparte el enlace para invitar a alguien.'
                : secondsLeft === null
                  ? 'Todos listos.'
                  : `La partida empieza en ${secondsLeft} s, o antes si todos están listos.`}
            </p>
            <button
              className={`btn start ready-btn${meReady ? ' on' : ' primary'}`}
              aria-pressed={meReady}
              onClick={() => run('room:ready', { ready: !meReady })}
            >
              {meReady ? '✓ Estás listo (clic para cancelar)' : 'Estoy listo'}
            </button>
            {isHost && (
              <button className="btn" disabled={waiting} onClick={() => run('game:start')}>
                Iniciar ahora
              </button>
            )}
          </>
        ) : isHost ? (
          <button className="btn primary start" onClick={() => run('game:start')}>Iniciar partida</button>
        ) : (
          <p className="hint">Esperando a que el anfitrión inicie la partida…</p>
        )}
        {error && <p className="error" role="alert">{error}</p>}
      </div>
    </div>
  );
}

export function Countdown({ active }) {
  const [n, setN] = useState(COUNTDOWN_SECONDS);
  useEffect(() => {
    if (!active) return undefined;
    setN(COUNTDOWN_SECONDS);
    const id = setInterval(() => setN((v) => Math.max(1, v - 1)), 1000);
    return () => clearInterval(id);
  }, [active]);

  // Un tic por cada número de la cuenta regresiva.
  useEffect(() => {
    if (active) audio.play('count');
  }, [n, active]);

  return <div className="countdown">{n}</div>;
}

export function MultiGame({ room, me, live, powerEvent, feed, onUsePower }) {
  const { settings, text, phase } = room;
  const [effects, setEffects] = useState({});
  const [goldLost, setGoldLost] = useState(() => new Set());
  const [burst, setBurst] = useState(null);
  const burstTimer = useRef(null);
  const [now, setNow] = useState(() => Date.now());
  const anyActive = Object.values(effects).some((until) => until > now);

  useEffect(() => {
    if (!anyActive) return undefined;
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, [anyActive]);

  const game = useTypingGame({
    text,
    mode: settings.mode,
    durationSec: settings.duration,
    errorMode: settings.errorMode,
    external: true,
    running: phase === 'playing',
    stopped: phase === 'results',
    frozen: (effects.freeze ?? 0) > now,
    forgive: (effects.mercy ?? 0) > now,
    easy: (effects.easy ?? 0) > now,
    dots: (effects.dots ?? 0) > now,
  });

  // Una palabra dorada con un fallo se apaga para este jugador.
  useEffect(() => {
    const st = game.state;
    // Posiciones con un fallo ahora mismo: letras malas pendientes (edclub) y la tecla rechazada.
    const wrong = [...(st.pend ?? '')].flatMap((c, k) => (c === 'w' ? [st.pos + k] : []));
    if (st.error) wrong.push(cursorOf(st));
    if (wrong.length === 0) return;
    const lost = room.gold.flatMap(([s, e], idx) => (wrong.some((at) => at >= s && at < e) ? [idx] : []));
    if (lost.length) setGoldLost((prev) => (lost.every((i) => prev.has(i)) ? prev : new Set([...prev, ...lost])));
  }, [game.state.error, game.state.pend, game.state.pos, room.gold]); // eslint-disable-line react-hooks/exhaustive-deps

  // Aplica los poderes que llegan del servidor (propios y hechizos recibidos).
  const handled = useRef(0);
  useEffect(() => {
    if (!powerEvent || powerEvent.seq === handled.current) return;
    handled.current = powerEvent.seq;
    const def = POWERS[powerEvent.power];
    const hex = def.kind === 'hex';

    // Icono grande (si lo tienes activado en el panel de sonido) para lo que te afecta a ti.
    const info = burstFor(powerEvent, me, def);
    if (info && getSoundSettings().powerAnim) {
      setBurst({ ...info, key: powerEvent.seq });
      clearTimeout(burstTimer.current);
      burstTimer.current = setTimeout(() => setBurst(null), 1900);
    }

    // Cada poder suena distinto: tu ventaja, el hechizo que recibes (con un golpe grave) o el que lanzas (más suave).
    if (powerEvent.blocked) {
      if (info) audio.play('block');
      return;
    }
    if (powerEvent.targetId === me) {
      audio.play(`power:${powerEvent.power}`);
      if (hex) audio.play('hit', 0.6);
    } else if (powerEvent.by === me && hex) {
      audio.play(`power:${powerEvent.power}`, 0.5); // lanzaste un hechizo
      return;
    } else {
      return;
    }
    if (powerEvent.power === 'jump') {
      game.jump(powerEvent.jumpChars);
      return;
    }
    const t = Date.now();
    setEffects((e) => ({ ...e, [powerEvent.power]: t + powerEvent.durationMs }));
    setNow(t);
  }, [powerEvent]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => clearTimeout(burstTimer.current), []);

  // Al terminar la cuenta regresiva suena el aviso de salida.
  const wasCounting = useRef(phase === 'countdown');
  useEffect(() => {
    if (wasCounting.current && phase === 'playing') audio.play('go');
    wasCounting.current = phase === 'countdown';
  }, [phase]);

  // Dentro de una frase dorada (sin haber fallado en ella) la música se ilumina muy levemente.
  const goldIdx = room.gold.findIndex(([s, e]) => game.state.pos >= s && game.state.pos < e);
  const inGold = phase === 'playing' && !game.done && goldIdx >= 0 && !goldLost.has(goldIdx);
  useEffect(() => {
    audio.setGold(inGold);
    return () => audio.setGold(false);
  }, [inGold]);

  // El ambiente de la música: dulce con una ventaja activa, oscuro bajo un hechizo.
  const mood = moodFor(effects, now);
  useEffect(() => {
    audio.setMood(mood);
    return () => audio.setMood('normal');
  }, [mood]);

  // Envía el progreso con frecuencia limitada y garantiza el último valor.
  const latest = useRef(game.state);
  latest.current = game.state;
  const lastSent = useRef({ at: 0, key: '' });
  const timer = useRef(null);
  useEffect(() => {
    if (phase !== 'playing') return undefined;
    const send = () => {
      const s = latest.current;
      const key = `${s.pos}/${s.errors}/${s.keystrokes}`;
      if (key === lastSent.current.key) return;
      lastSent.current = { at: Date.now(), key };
      socket.emit('game:progress', { pos: s.pos, errors: s.errors, keystrokes: s.keystrokes });
    };
    const wait = PROGRESS_INTERVAL_MS - (Date.now() - lastSent.current.at);
    if (wait <= 0) send();
    else {
      clearTimeout(timer.current);
      timer.current = setTimeout(send, wait);
    }
    return () => clearTimeout(timer.current);
  }, [game.state, phase]);

  const remotes = room.players
    .filter((p) => p.id !== me)
    .map((p) => ({ id: p.id, name: p.name, color: p.color, pos: live[p.id] ?? p.pos }));

  const myPower = room.players.find((p) => p.id === me)?.power ?? null;
  const powersOn = settings.powersEnabled && settings.powers.length > 0;
  const canUse = phase === 'playing' && !game.done && !!myPower;

  // Suena un aviso cuando una frase dorada te da un poder.
  const hadPower = useRef(false);
  useEffect(() => {
    if (myPower && !hadPower.current) audio.play('gain');
    hadPower.current = !!myPower;
  }, [myPower]);
  const usePower = () => {
    if (canUse) onUsePower();
  };

  let overlay = null;
  if (phase === 'countdown') overlay = <Countdown active />;
  else if (game.done && phase === 'playing') {
    overlay = (
      <div className="waiting">
        <strong>{game.state.finished ? '¡Terminaste!' : '¡Tiempo!'}</strong>
        <span>{game.stats.wpm} PPM · {game.stats.accuracy}% — esperando a los demás…</span>
      </div>
    );
  }

  return (
    <>
      <div className="board-wrap">
      <TypingBoard
        text={text}
        state={game.state}
        remotes={remotes}
        timerLabel={game.timerLabel}
        onKey={game.onKey}
        onBackspace={game.onBackspace}
        onEnter={usePower}
        disabled={phase !== 'playing' || game.done}
        overlay={overlay}
        fog={(effects.fog ?? 0) > now}
        scramble={(effects.scramble ?? 0) > now}
        frozen={(effects.freeze ?? 0) > now}
        easy={(effects.easy ?? 0) > now}
        dotPending={game.dotPending}
        gold={room.gold}
        goldLost={goldLost}
      />
      <PowerBurst key={burst?.key} burst={burst} />
      </div>
      {powersOn && (
        <PowerHud
          power={myPower}
          effects={effects}
          now={now}
          feed={feed}
          onUse={usePower}
        />
      )}
    </>
  );
}

export default function Room() {
  const { code: rawCode } = useParams();
  const code = rawCode.toUpperCase();
  const navigate = useNavigate();
  const [room, setRoom] = useState(null);
  const [me, setMe] = useState(null);
  const [live, setLive] = useState({});
  const [powerEvent, setPowerEvent] = useState(null);
  const [feed, setFeed] = useState([]);
  const meRef = useRef(null);
  meRef.current = me;

  const pushFeed = (text) => {
    feedSeq += 1;
    const seq = feedSeq;
    setFeed((f) => [...f.slice(-2), { seq, text }]);
    setTimeout(() => setFeed((f) => f.filter((x) => x.seq !== seq)), 4500);
  };
  const [error, setError] = useState('');
  const [name, setName] = useState(loadName);
  const [needName, setNeedName] = useState(false);
  const [joinKey, setJoinKey] = useState(0);

  // Unirse (o recuperar la sala si ya estamos dentro, p. ej. tras crearla).
  useEffect(() => {
    let cancelled = false;
    const onState = (s) => {
      setRoom(s);
      if (s.phase !== 'playing') {
        setLive({});
        setPowerEvent(null);
        setFeed([]);
      }
    };
    const onProgress = ({ id, pos }) => setLive((l) => ({ ...l, [id]: pos }));
    const onPower = (ev) => {
      const seq = ++powerSeq;
      setPowerEvent({ ...ev, seq });
      const who = (id, name) => (id === meRef.current ? 'Tú' : name);
      const def = POWERS[ev.power];
      let text;
      if (def.kind === 'hex') {
        text = ev.blocked
          ? `🛡️ ${who(ev.targetId, ev.targetName)} bloqueó ${def.icon} ${def.name} de ${who(ev.by, ev.byName)}`
          : `${who(ev.by, ev.byName)} lanzó ${def.icon} ${def.name} a ${ev.targetId === meRef.current ? 'ti' : ev.targetName}`;
      } else {
        text = `${who(ev.by, ev.byName)} usó ${def.icon} ${def.name}`;
      }
      pushFeed(text);
    };
    socket.on('room:state', onState);
    socket.on('game:progress', onProgress);
    socket.on('game:power', onPower);

    (async () => {
      try {
        const synced = await request('room:sync').catch(() => null);
        if (cancelled) return;
        if (synced?.state.code === code) {
          setMe(synced.you);
          setRoom(synced.state);
          return;
        }
        const saved = loadName().trim();
        if (!saved) {
          setNeedName(true);
          return;
        }
        if (synced) await request('room:leave');
        const joined = await request('room:join', { code, name: saved });
        if (cancelled) return;
        setMe(joined.you);
        setRoom(joined.state);
      } catch (e) {
        if (!cancelled) setError(e.message);
      }
    })();

    return () => {
      cancelled = true;
      socket.off('room:state', onState);
      socket.off('game:progress', onProgress);
      socket.off('game:power', onPower);
      if (socket.connected) socket.emit('room:leave', {});
    };
  }, [code, joinKey]);

  // El chat general se cierra al empezar la partida para no estorbar; sigue disponible desde el botón.
  const phase = room?.phase;
  useEffect(() => {
    if (phase === 'intro' || phase === 'countdown') setChatOpen(false);
  }, [phase]);

  // Un sonido propio avisa que la ficha está en pantalla y que enseguida empieza la cuenta regresiva.
  useEffect(() => {
    if (phase === 'intro') audio.play('intro');
  }, [phase]);

  const roundKey = useMemo(() => (room ? `${room.code}:${room.text ?? ''}` : ''), [room?.code, room?.text]); // eslint-disable-line react-hooks/exhaustive-deps

  if (needName) {
    return (
      <main className="home">
        <h1>Sala {code}</h1>
        <form
          className="card panel"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            saveName(name.trim());
            setNeedName(false);
            setJoinKey((k) => k + 1);
          }}
        >
          <label className="field big">
            <span>¿Cómo te llamas?</span>
            <input autoFocus value={name} maxLength={16} onChange={(e) => setName(e.target.value)} />
          </label>
          <button className="btn primary wide" type="submit">Entrar a la sala</button>
        </form>
      </main>
    );
  }

  if (error) {
    return (
      <main className="home">
        <h1>No se pudo entrar</h1>
        <div className="card panel">
          <p className="error" role="alert">{error}</p>
          <Link className="btn primary wide" to="/">Volver al inicio</Link>
        </div>
      </main>
    );
  }

  if (!room) return <main className="home"><p className="subtitle">Conectando con la sala…</p></main>;

  const isHost = room.hostId === me;

  return (
    <main className="play">
      <header className="top">
        <div className="top-bar">
          <button className="link" onClick={() => navigate('/')}>← Salir de la sala</button>
          <SoundControl />
        </div>
        <h1>Sala {room.code}</h1>
      </header>

      {room.phase === 'lobby' && <Lobby room={room} me={me} isHost={isHost} />}

      {room.phase === 'intro' && <IntroScreen room={room} />}

      {(room.phase === 'countdown' || room.phase === 'playing') && room.text && (
        <MultiGame
          key={roundKey}
          room={room}
          me={me}
          live={live}
          powerEvent={powerEvent}
          feed={feed}
          onUsePower={() => request('power:use').catch((e) => pushFeed(e.message))}
        />
      )}

      {room.phase === 'results' && (
        <ResultsScreen room={room} me={me} onBack={() => request('room:lobby').catch((e) => setError(e.message))} />
      )}

    </main>
  );
}

