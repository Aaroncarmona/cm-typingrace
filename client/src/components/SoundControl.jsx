import { useEffect, useRef, useState } from 'react';
import { audio, setSoundSettings, useSoundSettings } from '../audio/index.js';

// Botón de sonido con panel: música, efectos y volumen. Es una preferencia personal, no de la sala.
export default function SoundControl() {
  const sound = useSoundSettings();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (!ref.current?.contains(e.target)) setOpen(false);
    };
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  const muted = !sound.music && !sound.sfx;

  return (
    <div className="sound-control" ref={ref}>
      <button
        type="button"
        className="sound-btn"
        aria-label="Sonido"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span aria-hidden="true">{muted ? '🔇' : '🔊'}</span> Sonido
      </button>
      {open && (
        <div className="sound-panel" role="dialog" aria-label="Configuración de sonido">
          <label className="switch">
            <input
              type="checkbox"
              checked={sound.music}
              onChange={(e) => setSoundSettings({ music: e.target.checked })}
            />
            <span>
              <strong>Música</strong>
              <small>Sigue tu ritmo: acelera si superas tu promedio, suena dulce con una ventaja y oscura con un hechizo.</small>
            </span>
          </label>
          <label className="switch">
            <input
              type="checkbox"
              checked={sound.sfx}
              onChange={(e) => {
                setSoundSettings({ sfx: e.target.checked });
                if (e.target.checked) audio.play('gain');
              }}
            />
            <span>
              <strong>Efectos</strong>
              <small>Tic al teclear, sonido de tipeo malo al fallar y avisos de poderes.</small>
            </span>
          </label>
          <label className="switch">
            <input
              type="checkbox"
              checked={sound.powerAnim}
              onChange={(e) => setSoundSettings({ powerAnim: e.target.checked })}
            />
            <span>
              <strong>Animación de poderes</strong>
              <small>Un icono grande aparece al activar una ventaja o recibir un hechizo.</small>
            </span>
          </label>
          <label className="volume">
            <span>Volumen</span>
            <input
              type="range"
              min="0"
              max="100"
              value={Math.round(sound.volume * 100)}
              onChange={(e) => setSoundSettings({ volume: Number(e.target.value) / 100 })}
              onPointerUp={() => audio.play('key')}
            />
          </label>
        </div>
      )}
    </div>
  );
}
