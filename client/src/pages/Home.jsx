import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { loadName, loadSettings, saveName } from '../storage.js';
import { request } from '../net.js';
import SoundControl from '../components/SoundControl.jsx';

export default function Home() {
  const navigate = useNavigate();
  const [name, setName] = useState(loadName);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [online, setOnline] = useState(null); // { players, lobbies } o null si no hay conexión

  // Cuánta gente hay en línea, para saber si vale la pena esperar.
  useEffect(() => {
    let alive = true;
    const load = () =>
      request('online:info')
        .then((info) => alive && setOnline(info))
        .catch(() => alive && setOnline(null));
    load();
    const id = setInterval(load, 6000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  const cleanName = name.trim();

  const withName = async (action) => {
    if (!cleanName) return setError('Escribe tu nombre para jugar en una sala.');
    saveName(cleanName);
    setError('');
    setBusy(true);
    try {
      await action();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const create = () =>
    withName(async () => {
      const { state } = await request('room:create', { name: cleanName, settings: loadSettings('room') });
      navigate(`/sala/${state.code}`);
    });

  const playOnline = () =>
    withName(async () => {
      const { state } = await request('online:play', { name: cleanName, settings: loadSettings('room') });
      navigate(`/sala/${state.code}`);
    });

  const join = (e) => {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    if (c.length !== 4) return setError('El código tiene 4 letras.');
    navigate(`/sala/${c}`);
  };

  return (
    <main className="home">
      <div className="top-bar end">
        <SoundControl />
      </div>
      <h1>Typing Race</h1>
      <p className="subtitle">Practica tu mecanografía en solitario o compite con tus amigos.</p>

      <div className="card panel">
        <label className="field big">
          <span>Tu nombre</span>
          <input
            value={name}
            maxLength={16}
            placeholder="Ej. Luis"
            onChange={(e) => setName(e.target.value)}
          />
        </label>

        <button className="btn primary online-btn" onClick={playOnline} disabled={busy}>
          <span>🌐 Jugar online</span>
          <small>Te une a una sala pública con otros jugadores</small>
        </button>
        <p className="online-info" aria-live="polite">
          {online === null
            ? ' '
            : online.players === 0
              ? 'Nadie en línea ahora. Entra y comparte el enlace de la sala para jugar con un amigo.'
              : `${online.players} ${online.players === 1 ? 'jugador' : 'jugadores'} en línea · ${online.lobbies} ${online.lobbies === 1 ? 'sala esperando' : 'salas esperando'}`}
        </p>

        <div className="actions">
          <button className="btn" onClick={() => navigate('/solo')}>Practicar solo</button>
          <button className="btn primary" onClick={create} disabled={busy}>Crear sala</button>
        </div>

        <form className="join" onSubmit={join}>
          <input
            aria-label="Código de sala"
            value={code}
            maxLength={4}
            placeholder="CÓDIGO"
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
          />
          <button className="btn" type="submit" disabled={busy}>Unirse</button>
        </form>

        {error && <p className="error" role="alert">{error}</p>}
      </div>
    </main>
  );
}
