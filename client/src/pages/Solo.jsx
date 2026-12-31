import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TIME_MODE_CPS, describeText, pickTextDetailed } from '@typing/shared';
import { loadSettings, saveSettings } from '../storage.js';
import SoundControl from '../components/SoundControl.jsx';
import TypingBoard from '../components/TypingBoard.jsx';
import EditableChips from '../components/EditableChips.jsx';
import { pruneThemes } from '../components/SettingsBlocks.jsx';
import TextInfo from '../components/TextInfo.jsx';
import { SoloResults } from '../components/Results.jsx';
import { useTypingGame } from '../hooks/useTypingGame.js';

function SoloGame({ text, info, settings, paused, openMenu, onOpenMenu, onChange, onRestart, onHome }) {
  const game = useTypingGame({ text, mode: settings.mode, durationSec: settings.duration, errorMode: settings.errorMode });

  if (game.done) {
    return <SoloResults stats={game.stats} mode={settings.mode} onAgain={onRestart} onHome={onHome} />;
  }
  return (
    <>
      {/* Arriba solo la cuenta y reiniciar; los ajustes están en las etiquetas de la ficha, abajo. */}
      <TypingBoard
        text={text}
        state={game.state}
        timerLabel={game.timerLabel}
        onKey={game.onKey}
        onBackspace={game.onBackspace}
        onRestart={onRestart}
        autoFocus={!paused}
      />
      <TextInfo
        info={info}
        chips={<EditableChips info={info} settings={settings} open={openMenu} onOpen={onOpenMenu} onChange={onChange} />}
      />
    </>
  );
}

export default function Solo() {
  const navigate = useNavigate();
  const [settings, setSettings] = useState(() => loadSettings('solo'));
  const [round, setRound] = useState(0);
  const [openMenu, setOpenMenu] = useState(null); // etiqueta de la ficha con el menú abierto
  const updateSettings = (patch) => {
    const next = { ...settings, ...pruneThemes(settings, patch) };
    setSettings(next);
    saveSettings('solo', next);
  };

  // Cada texto empieza en un punto al azar y no se repite el de la partida anterior.
  const lastBase = useRef(null);
  const { text, info } = useMemo(
    () => {
      const picked = pickTextDetailed({
        lang: settings.lang,
        level: settings.level,
        themes: settings.themes,
        minLength: settings.mode === 'time' ? settings.duration * TIME_MODE_CPS : 0,
        exclude: lastBase.current,
      });
      lastBase.current = picked.base;
      const details = describeText({
        text: picked.text,
        base: picked.base,
        lang: settings.lang,
        level: settings.level,
        rotated: picked.rotated,
        parts: picked.parts,
        mode: settings.mode,
        duration: settings.duration,
        themeFallback: picked.themeFallback,
      });
      return { text: picked.text, info: details };
    },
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
        info={info}
        settings={settings}
        onRestart={() => setRound((r) => r + 1)}
        paused={openMenu !== null}
        openMenu={openMenu}
        onOpenMenu={setOpenMenu}
        onChange={updateSettings}
        onHome={() => navigate('/')}
      />
    </main>
  );
}
