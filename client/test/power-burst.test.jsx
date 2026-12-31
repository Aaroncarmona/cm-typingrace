// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { POWERS, POWER_IDS } from '@typing/shared';
import PowerBurst, { burstFor } from '../src/components/PowerBurst.jsx';
import SoundControl from '../src/components/SoundControl.jsx';
import { MultiGame } from '../src/pages/Room.jsx';
import { audio, getSoundSettings, setSoundSettings } from '../src/audio/index.js';
import { GameAudio } from '../src/audio/engine.js';

const event = (extra = {}) => ({
  seq: 1, by: 'me', byName: 'Yo', power: 'shield', targetId: 'me', targetName: 'Yo', blocked: false, durationMs: 15000, jumpChars: 0, ...extra,
});

describe('burstFor: qué icono se muestra y a quién', () => {
  it('tu ventaja: icono del poder, nombre y duración', () => {
    expect(burstFor(event(), 'me', POWERS.shield)).toEqual({ tone: 'good', icon: '🛡️', title: 'Escudo', sub: '¡Activado! · 15 s' });
  });

  it('Salto indica cuántos caracteres avanzas', () => {
    const b = burstFor(event({ power: 'jump', jumpChars: 12, durationMs: 0 }), 'me', POWERS.jump);
    expect(b).toMatchObject({ tone: 'good', icon: '⏩', title: 'Salto', sub: '+12 caracteres' });
  });

  it('un hechizo que recibes dice quién te lo lanzó', () => {
    const b = burstFor(event({ by: 'b', byName: 'Beto', power: 'fog', durationMs: 5000 }), 'me', POWERS.fog);
    expect(b).toEqual({ tone: 'bad', icon: '🌫️', title: 'Niebla', sub: 'Beto te lo lanzó · 5 s' });
  });

  it('un hechizo que lanzas dice a quién', () => {
    const b = burstFor(event({ power: 'freeze', targetId: 'b', targetName: 'Beto', durationMs: 2500 }), 'me', POWERS.freeze);
    expect(b).toEqual({ tone: 'cast', icon: '🧊', title: 'Congelar', sub: 'Lanzado a Beto' });
  });

  it('un bloqueo se muestra distinto según seas quien bloquea o a quien bloquearon', () => {
    const mine = burstFor(event({ by: 'b', byName: 'Beto', power: 'fog', blocked: true }), 'me', POWERS.fog);
    expect(mine).toMatchObject({ tone: 'block', icon: '🛡️', title: '¡Bloqueado!', sub: 'Detuviste Niebla de Beto' });
    const cast = burstFor(event({ power: 'fog', targetId: 'b', targetName: 'Beto', blocked: true }), 'me', POWERS.fog);
    expect(cast).toMatchObject({ tone: 'block', title: 'Bloqueado', sub: 'Beto se protegió de Niebla' });
  });

  it('lo que les pasa a otros no te muestra nada', () => {
    expect(burstFor(event({ by: 'b', targetId: 'c', power: 'fog' }), 'me', POWERS.fog)).toBeNull();
    expect(burstFor(event({ by: 'b', targetId: 'b', power: 'shield' }), 'me', POWERS.shield)).toBeNull();
    expect(burstFor(event({ by: 'b', targetId: 'c', power: 'fog', blocked: true }), 'me', POWERS.fog)).toBeNull();
  });

  it('cada poder tiene un icono distinto', () => {
    const icons = POWER_IDS.map((id) => POWERS[id].icon);
    expect(new Set(icons).size).toBe(POWER_IDS.length);
  });
});

describe('PowerBurst', () => {
  it('muestra el icono grande, el nombre y el detalle', () => {
    render(<PowerBurst burst={{ key: 1, tone: 'bad', icon: '🧊', title: 'Congelar', sub: 'Beto te lo lanzó' }} />);
    const el = screen.getByTestId('power-burst');
    expect(el).toHaveClass('bad');
    expect(el).toHaveTextContent('Congelar');
    expect(el).toHaveTextContent('Beto te lo lanzó');
    expect(el.querySelector('.burst-icon')).toHaveTextContent('🧊');
    expect(el.querySelector('.burst-icon')).toHaveAttribute('aria-hidden', 'true');
    expect(el).toHaveAttribute('role', 'status');
  });

  it('sin burst no dibuja nada', () => {
    const { container } = render(<PowerBurst burst={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('Animación de poderes en la partida', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    setSoundSettings({ music: true, sfx: true, volume: 0.6, powerAnim: true });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const room = () => ({
    code: 'ABCD', phase: 'playing', text: 'hola mundo bonito', gold: [],
    players: [
      { id: 'me', name: 'Yo', color: '#e5484d', pos: 0, power: null },
      { id: 'b', name: 'Beto', color: '#3e63dd', pos: 0, power: null },
      { id: 'c', name: 'Carla', color: '#12a594', pos: 0, power: null },
    ],
    settings: { mode: 'race', duration: 60, errorMode: 'retype', powersEnabled: true, powers: [...POWER_IDS] },
  });
  const props = { me: 'me', live: {}, feed: [], onUsePower() {} };
  const show = (ev) => {
    const view = render(<MultiGame {...props} room={room()} powerEvent={null} />);
    view.rerender(<MultiGame {...props} room={room()} powerEvent={ev} />);
    return view;
  };

  it('al activar una ventaja sale el icono grande y suena la firma de ese poder', () => {
    const play = vi.spyOn(audio, 'play');
    show(event({ power: 'mercy', durationMs: 10000 }));
    expect(screen.getByTestId('power-burst')).toHaveClass('good');
    expect(screen.getByTestId('power-burst')).toHaveTextContent('Perdón');
    expect(play).toHaveBeenCalledWith('power:mercy');
  });

  it('al recibir un hechizo sale el icono, suena su firma y un golpe grave más suave', () => {
    const play = vi.spyOn(audio, 'play');
    show(event({ by: 'b', byName: 'Beto', power: 'freeze', durationMs: 2500 }));
    expect(screen.getByTestId('power-burst')).toHaveClass('bad');
    expect(screen.getByTestId('power-burst')).toHaveTextContent('Beto te lo lanzó');
    expect(play).toHaveBeenCalledWith('power:freeze');
    expect(play).toHaveBeenCalledWith('hit', 0.6);
  });

  it('el hechizo que lanzas suena más suave y muestra a quién', () => {
    const play = vi.spyOn(audio, 'play');
    show(event({ power: 'scramble', targetId: 'b', targetName: 'Beto', durationMs: 7000 }));
    expect(screen.getByTestId('power-burst')).toHaveClass('cast');
    expect(screen.getByTestId('power-burst')).toHaveTextContent('Lanzado a Beto');
    expect(play).toHaveBeenCalledWith('power:scramble', 0.5);
    expect(play).not.toHaveBeenCalledWith('hit', expect.anything());
  });

  it('un bloqueo muestra el escudo y suena el aviso de bloqueo', () => {
    const play = vi.spyOn(audio, 'play');
    show(event({ by: 'b', byName: 'Beto', power: 'dots', blocked: true }));
    expect(screen.getByTestId('power-burst')).toHaveClass('block');
    expect(play).toHaveBeenCalledWith('block');
    expect(play).not.toHaveBeenCalledWith('power:dots');
  });

  it('lo que les pasa a otros jugadores no muestra icono ni suena', () => {
    const play = vi.spyOn(audio, 'play');
    show(event({ by: 'b', byName: 'Beto', power: 'fog', targetId: 'c', targetName: 'Carla' }));
    expect(screen.queryByTestId('power-burst')).not.toBeInTheDocument();
    expect(play).not.toHaveBeenCalled();
  });

  it('con la animación desactivada no sale el icono, pero el sonido sí suena', () => {
    setSoundSettings({ powerAnim: false });
    const play = vi.spyOn(audio, 'play');
    show(event({ power: 'shield' }));
    expect(screen.queryByTestId('power-burst')).not.toBeInTheDocument();
    expect(play).toHaveBeenCalledWith('power:shield');
  });

  it('el icono desaparece solo tras unos segundos', () => {
    show(event({ power: 'shield' }));
    expect(screen.getByTestId('power-burst')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1800));
    expect(screen.getByTestId('power-burst')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(300));
    expect(screen.queryByTestId('power-burst')).not.toBeInTheDocument();
  });

  it('un poder nuevo reemplaza al anterior y reinicia el tiempo', () => {
    const view = show(event({ seq: 1, power: 'shield' }));
    act(() => vi.advanceTimersByTime(1500));
    view.rerender(<MultiGame {...props} room={room()} powerEvent={event({ seq: 2, by: 'b', byName: 'Beto', power: 'fog', durationMs: 5000 })} />);
    expect(screen.getAllByTestId('power-burst')).toHaveLength(1);
    expect(screen.getByTestId('power-burst')).toHaveTextContent('Niebla');
    act(() => vi.advanceTimersByTime(1500)); // habría desaparecido si no se hubiera reiniciado
    expect(screen.getByTestId('power-burst')).toBeInTheDocument();
  });
});

describe('Interruptor de la animación en el panel de sonido', () => {
  beforeEach(() => {
    localStorage.clear();
    setSoundSettings({ music: true, sfx: true, volume: 0.6, powerAnim: true });
  });

  it('se puede activar y desactivar, y se guarda', async () => {
    const user = userEvent.setup();
    render(<SoundControl />);
    await user.click(screen.getByRole('button', { name: 'Sonido' }));
    const toggle = screen.getByRole('checkbox', { name: /Animación de poderes/ });
    expect(toggle).toBeChecked();
    await user.click(toggle);
    expect(getSoundSettings().powerAnim).toBe(false);
    expect(JSON.parse(localStorage.getItem('typing:sound')).powerAnim).toBe(false);
    await user.click(toggle);
    expect(getSoundSettings().powerAnim).toBe(true);
  });

  it('apagar la animación no apaga el sonido ni la música', async () => {
    const user = userEvent.setup();
    render(<SoundControl />);
    await user.click(screen.getByRole('button', { name: 'Sonido' }));
    await user.click(screen.getByRole('checkbox', { name: /Animación de poderes/ }));
    expect(getSoundSettings()).toMatchObject({ music: true, sfx: true, powerAnim: false });
  });
});

// AudioContext simulado que registra qué se programa en cada efecto.
function recordingContext() {
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} });
  const node = (extra = {}) => ({ connect: (x) => x, ...extra });
  const log = { sig: [], peaks: [] };
  const ctx = {
    currentTime: 0,
    sampleRate: 8000,
    state: 'running',
    destination: node(),
    resume() {},
    createGain: () => {
      const g = node({ gain: param() });
      g.gain.linearRampToValueAtTime = (v) => log.peaks.push(v);
      return g;
    },
    createDelay: () => node({ delayTime: param() }),
    createBiquadFilter: () => node({ frequency: param(), Q: param(), type: '' }),
    createBuffer: (c, len) => ({ getChannelData: () => new Float32Array(len) }),
    createBufferSource: () => node({ start: () => log.sig.push('ruido'), stop() {}, buffer: null }),
    createOscillator: () => {
      const o = node({ type: '', frequency: param(), detune: param(), stop() {} });
      o.start = () => log.sig.push(`${o.type}:${Math.round(o.frequency.value)}`);
      return o;
    },
  };
  return { ctx, log };
}

describe('Sonido propio de cada poder', () => {
  const play = (name, scale) => {
    const { ctx, log } = recordingContext();
    const engine = new GameAudio({ ctxFactory: () => ctx });
    engine.play(name, scale);
    return log;
  };

  it('los 8 poderes suenan distinto entre sí', () => {
    const signatures = POWER_IDS.map((id) => play(`power:${id}`).sig.join('|'));
    expect(signatures.every((s) => s.length > 0)).toBe(true);
    expect(new Set(signatures).size).toBe(POWER_IDS.length);
  });

  it('ningún poder suena igual que los sonidos generales del juego', () => {
    const general = ['gain', 'use', 'block', 'hit', 'finish', 'go', 'count', 'gold'].map((n) => play(n).sig.join('|'));
    for (const id of POWER_IDS) expect(general).not.toContain(play(`power:${id}`).sig.join('|'));
  });

  it('el hechizo "Niebla" y "Congelar" usan ruido; los hechizos suenan más graves que las ventajas', () => {
    expect(play('power:fog').sig).toContain('ruido');
    expect(play('power:freeze').sig).toContain('ruido');
    expect(play('power:shield').sig).not.toContain('ruido');
    const lowest = (id) => Math.min(...play(`power:${id}`).sig.filter((s) => s !== 'ruido').map((s) => Number(s.split(':')[1])));
    expect(lowest('dots')).toBeLessThan(lowest('mercy'));
    expect(lowest('fog')).toBeLessThan(lowest('easy'));
  });

  it('el volumen relativo baja el sonido (el hechizo que lanzas suena más suave)', () => {
    const loud = Math.max(...play('power:shield', 1).peaks);
    const soft = Math.max(...play('power:shield', 0.5).peaks);
    expect(soft).toBeCloseTo(loud * 0.5, 5);
  });

  it('el volumen relativo no se queda pegado para el siguiente sonido', () => {
    const { ctx, log } = recordingContext();
    const engine = new GameAudio({ ctxFactory: () => ctx });
    engine.play('power:shield', 0.2);
    log.peaks.length = 0;
    engine.play('power:shield');
    expect(Math.max(...log.peaks)).toBeGreaterThan(0.1);
    expect(engine.scale).toBe(1);
  });

  it('no suena con los efectos desactivados', () => {
    const { ctx, log } = recordingContext();
    const engine = new GameAudio({ ctxFactory: () => ctx });
    engine.setSettings({ sfx: false });
    POWER_IDS.forEach((id) => engine.play(`power:${id}`));
    expect(log.sig).toEqual([]);
  });

  it('un poder desconocido no hace ruido ni falla', () => {
    expect(play('power:inexistente').sig).toEqual([]);
  });
});
