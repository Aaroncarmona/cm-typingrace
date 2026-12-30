import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TIME_MODE_CPS, pickText } from '@typing/shared';
import { loadSettings, saveSettings } from '../storage.js';
import SoundControl from '../components/SoundControl.jsx';
import TypingBoard from '../components/TypingBoard.jsx';
import SettingsPill from '../components/SettingsPill.jsx';
import { SoloResults } from '../components/Results.jsx';
import { useTypingGame } from '../hooks/useTypingGame.js';

function SoloGame({ text, settings, onRestart, onSettings, onHome }) {
  const game = useTypingGame({ text, mode: settings.mode, durationSec: settings.duration, errorMode: settings.errorMode });

  if (game.done) {
    return <SoloResults stats={game.stats} mode={settings.mode} onAgain={onRestart} onHome={onHome} />;
  }
  return (
    <TypingBoard
      text={text}
      state={game.state}
      timerLabel={game.timerLabel}
      onKey={game.onKey}
      onBackspace={game.onBackspace}
      onRestart={onRestart}
      footerExtra={<SettingsPill settings={settings} onChange={onSettings} />}
    />
  );
}

export default function Solo() {
  const navigate = useNavigate();
  const [settings, setSettings] = useState(() => loadSettings('solo'));
  const [round, setRound] = useState(0);

  const text = useMemo(
    () =>
      pickText({
        lang: settings.lang,
        level: settings.level,
        minLength: settings.mode === 'time' ? settings.duration * TIME_MODE_CPS : 0,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settings, round],
  );

  return (
    <main className="play">
      <header className="top">
        <div className="top-bar">
          <button className="link" onClick={() => navigate('/')}>← Inicio</button>
          <SoundControl />
        </div>
        <h1>Práctica en solitario</h1>
      </header>
      <SoloGame
        key={`${round}-${settings.errorMode}-${text}`}
        text={text}
        settings={settings}
        onRestart={() => setRound((r) => r + 1)}
        onSettings={(patch) => {
          const next = { ...settings, ...patch };
          setSettings(next);
          saveSettings('solo', next);
        }}
        onHome={() => navigate('/')}
      />
    </main>
  );
}
