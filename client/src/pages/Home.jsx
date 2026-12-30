import { useState } from 'react';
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
