// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

vi.mock('../src/net.js', () => {
  const handlers = {};
  const socket = {
    connected: true,
    on: (e, f) => (handlers[e] ??= []).push(f),
    off: (e, f) => {
      handlers[e] = (handlers[e] ?? []).filter((h) => h !== f);
    },
    emit: vi.fn(),
  };
  return {
    socket,
    ensureConnected: vi.fn().mockResolvedValue(undefined),
    request: vi.fn(),
    __emit: (e, ...args) => (handlers[e] ?? []).slice().forEach((f) => f(...args)),
    __clear: () => Object.keys(handlers).forEach((k) => delete handlers[k]),
  };
});

import * as net from '../src/net.js';
import TextInfo, { authorLine } from '../src/components/TextInfo.jsx';
import IntroScreen from '../src/components/IntroScreen.jsx';
import Solo from '../src/pages/Solo.jsx';
import Room from '../src/pages/Room.jsx';
import { audio } from '../src/audio/index.js';
import { GameAudio } from '../src/audio/engine.js';
import { DEFAULT_SETTINGS, POWER_IDS, TEXTS, describeText, textMeta } from '@typing/shared';

const lit = TEXTS.es.avanzado.find((t) => textMeta(t).theme === 'literatura');
const infoOf = (extra = {}) => ({ ...describeText({ text: lit, base: lit, lang: 'es', level: 'avanzado', goldCount: 7 }), ...extra });

describe('TextInfo: la ficha simple', () => {
  it('muestra las etiquetas (tema, nivel con estrellas e idioma), el título y el autor con su obra', () => {
    render(<TextInfo info={infoOf()} />);
    const card = screen.getByLabelText('Ficha del texto');
    expect(card).toHaveTextContent('Literatura');
    expect(card).toHaveTextContent('Avanzado');
    expect(screen.getByRole('img', { name: '3 de 3 estrellas' })).toBeInTheDocument();
    expect(card).toHaveTextContent('Español');
    expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent(textMeta(lit).title);
    expect(card).toHaveTextContent(`por ${textMeta(lit).author}`);
    expect(card).toHaveTextContent(textMeta(lit).work);
  });

  it('es corta: no muestra la lista de datos (palabras, minutos, signos, números, tildes, frases doradas)', () => {
    render(<TextInfo info={infoOf({ goldCount: 7, hasNumbers: true })} />);
    const card = screen.getByLabelText('Ficha del texto');
    for (const gone of [/palabras/, /ritmo típico/, /Signos/, /Con números/, /Con tildes/, /frases doradas/, /a mitad del texto/]) {
      expect(card).not.toHaveTextContent(gone);
    }
  });

  it('muestra la frase con la que empiezas y el foco del tema', () => {
    render(<TextInfo info={infoOf({ rotated: true, startPreview: 'los molinos de viento que hay', theme: 'trabalenguas' })} />);
    expect(screen.getByLabelText('Empiezas con: "los molinos de viento que hay..."')).toBeInTheDocument();
    expect(screen.getByText(/no te aceleres/)).toBeInTheDocument();
  });

  it('la frase de inicio aparece igual si el texto empieza desde el principio', () => {
    render(<TextInfo info={infoOf({ rotated: false, startPreview: 'En un lugar de la Mancha' })} />);
    expect(screen.getByLabelText(/Empiezas con: "En un lugar de la Mancha\.\.\."/)).toBeInTheDocument();
  });

  it('el nivel principiante muestra una estrella y el intermedio dos', () => {
    const { rerender } = render(<TextInfo info={infoOf({ level: 'principiante' })} />);
    expect(screen.getByRole('img', { name: '1 de 3 estrellas' })).toBeInTheDocument();
    rerender(<TextInfo info={infoOf({ level: 'intermedio' })} />);
    expect(screen.getByRole('img', { name: '2 de 3 estrellas' })).toBeInTheDocument();
  });

  it('en modo Tiempo añade una etiqueta con los segundos del reloj', () => {
    const { rerender } = render(<TextInfo info={infoOf({ mode: 'time', duration: 30 })} />);
    expect(screen.getByLabelText('Ficha del texto')).toHaveTextContent('30 s');
    rerender(<TextInfo info={infoOf({ mode: 'race' })} />);
    expect(screen.getByLabelText('Ficha del texto')).not.toHaveTextContent(' s');
  });

  it('muestra el idioma en inglés', () => {
    render(<TextInfo info={infoOf({ lang: 'en' })} />);
    expect(screen.getByLabelText('Ficha del texto')).toHaveTextContent('English');
  });

  it('un texto sin datos no dibuja nada', () => {
    const { container } = render(<TextInfo info={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('authorLine: los textos originales no llevan línea de autor y los de otros autores sí', () => {
    expect(authorLine({ author: 'Texto original', work: 'Historia y cultura del drift' })).toBe('');
    expect(authorLine({ author: 'Horacio Quiroga', work: 'A la deriva (cuento)' })).toBe('por Horacio Quiroga · A la deriva (cuento)');
    expect(authorLine({ author: 'Lewis Carroll', work: null })).toBe('por Lewis Carroll');
  });

  it('un texto original no repite "Texto original" como autor', () => {
    render(<TextInfo info={infoOf({ theme: 'drift', author: 'Texto original', work: 'Historia y cultura del drift' })} />);
    expect(screen.getByLabelText('Ficha del texto').querySelector('.text-info-author')).toBeNull();
  });

  it('los 9 temas del banco se pueden mostrar', () => {
    for (const theme of ['original', 'literatura', 'drift', 'terror', 'guinness', 'noticias', 'dbz', 'trabalenguas', 'dificil']) {
      const { unmount } = render(<TextInfo info={infoOf({ theme })} />);
      expect(screen.getByLabelText('Ficha del texto').querySelector('.tag.theme').textContent.length).toBeGreaterThan(3);
      unmount();
    }
  });
});

describe('TextInfo con animación de entrada', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const typed = () => screen.getByLabelText('Ficha del texto').querySelector('.text-info-start em').textContent;

  it('la frase se va escribiendo letra a letra y termina completa', () => {
    render(<TextInfo info={infoOf({ startPreview: 'los molinos de viento' })} variant="intro" animate />);
    expect(typed()).toBe('');
    act(() => vi.advanceTimersByTime(1100 + 32 * 6));
    expect(typed().length).toBeGreaterThan(2);
    expect(typed().length).toBeLessThan('"los molinos de viento..."'.length);
    act(() => vi.advanceTimersByTime(2000));
    expect(typed()).toBe('"los molinos de viento..."');
  });

  it('las etiquetas entran una tras otra (con retraso creciente)', () => {
    render(<TextInfo info={infoOf({ mode: 'time', duration: 30 })} variant="intro" animate />);
    const wraps = [...document.querySelectorAll('.tag-wrap')];
    expect(wraps.map((w) => w.style.getPropertyValue('--i'))).toEqual(['0', '1', '2', '3']);
    expect(screen.getByLabelText('Ficha del texto')).toHaveClass('animate');
  });

  it('sin animación (solitario) la frase aparece completa de inmediato', () => {
    render(<TextInfo info={infoOf({ startPreview: 'los molinos de viento' })} />);
    expect(typed()).toBe('"los molinos de viento..."');
    expect(screen.getByLabelText('Ficha del texto')).not.toHaveClass('animate');
  });

  it('con "reducir movimiento" también aparece completa de inmediato', () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: true });
    render(<TextInfo info={infoOf({ startPreview: 'los molinos de viento' })} variant="intro" animate />);
    expect(typed()).toBe('"los molinos de viento..."');
    delete window.matchMedia;
  });

  it('la frase completa está siempre disponible para lectores de pantalla', () => {
    render(<TextInfo info={infoOf({ startPreview: 'los molinos de viento' })} variant="intro" animate />);
    expect(screen.getByLabelText('Empiezas con: "los molinos de viento..."')).toBeInTheDocument();
  });
});

describe('IntroScreen: antes de la cuenta regresiva', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('usa la misma tarjeta que la partida: texto difuminado al fondo y la ficha encima, como la cuenta', () => {
    render(<IntroScreen room={{ introMs: 5000, info: infoOf() }} />);
    const card = screen.getByTestId('intro-screen');
    expect(card).toHaveClass('card');
    expect(card.querySelector('.intro-skeleton')).toBeInTheDocument();
    expect(card.querySelector('.overlay')).toContainElement(screen.getByLabelText('Ficha del texto'));
  });

  it('dice solo "¡Prepárate!", muestra la ficha y los segundos, sin frases largas', () => {
    render(<IntroScreen room={{ introMs: 5000, info: infoOf() }} />);
    expect(screen.getByText('¡Prepárate!')).toBeInTheDocument();
    expect(screen.queryByText(/La partida está por empezar/)).not.toBeInTheDocument();
    expect(screen.queryByText(/cuenta regresiva empieza/)).not.toBeInTheDocument();
    expect(screen.getByLabelText('Ficha del texto')).toBeInTheDocument();
    expect(screen.getByText('5 s')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(2100));
    expect(screen.getByText('3 s')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(3000));
    expect(screen.getByText('0 s')).toBeInTheDocument();
  });

  it('la barra de progreso dura lo que dura la ficha', () => {
    render(<IntroScreen room={{ introMs: 4000, info: infoOf() }} />);
    const bar = screen.getByRole('progressbar', { name: 'Tiempo para empezar' });
    expect(bar.querySelector('span').style.animationDuration).toBe('4000ms');
    expect(bar).toHaveAttribute('aria-valuemax', '4000');
  });

  it('si el servidor no indica la duración, usa 5 s', () => {
    render(<IntroScreen room={{ info: infoOf() }} />);
    expect(screen.getByText('5 s')).toBeInTheDocument();
  });

  it('la ficha de la sala se anima al entrar', () => {
    render(<IntroScreen room={{ introMs: 5000, info: infoOf() }} />);
    expect(screen.getByLabelText('Ficha del texto')).toHaveClass('intro', 'animate');
  });
});

describe('Práctica en solitario: la ficha va bajo la tarjeta', () => {
  beforeEach(() => localStorage.clear());

  it('muestra la ficha del texto debajo de la tarjeta de escritura', () => {
    render(<MemoryRouter><Solo /></MemoryRouter>);
    const card = screen.getByLabelText('Escribe aquí').closest('.card');
    const info = screen.getByLabelText('Ficha del texto');
    expect(info).toBeInTheDocument();
    expect(card.compareDocumentPosition(info) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy(); // va después de la tarjeta
    expect(info.querySelector('.text-info-title').textContent.length).toBeGreaterThan(3);
  });

  it('refleja los ajustes: nivel, idioma y modo Tiempo', async () => {
    const user = userEvent.setup();
    localStorage.setItem('typing:settings:solo', JSON.stringify({ ...DEFAULT_SETTINGS, mode: 'time', duration: 30, lang: 'en', level: 'avanzado' }));
    render(<MemoryRouter><Solo /></MemoryRouter>);
    const info = screen.getByLabelText('Ficha del texto');
    expect(info).toHaveTextContent('Avanzado');
    expect(info).toHaveTextContent('English');
    expect(info).toHaveTextContent('30 s');
    expect(user).toBeTruthy();
  });

  it('la ficha se actualiza al cambiar el nivel desde su etiqueta', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><Solo /></MemoryRouter>);
    expect(screen.getByLabelText('Ficha del texto')).toHaveTextContent('Principiante');
    await user.click(within(screen.getByLabelText('Ficha del texto')).getByRole('button', { name: /^Principiante/ }));
    await user.click(screen.getByRole('menuitemradio', { name: /Intermedio/ }));
    expect(screen.getByLabelText('Ficha del texto')).toHaveTextContent('Intermedio');
  });

  it('al terminar y volver a empezar sale la ficha de un texto nuevo', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><Solo /></MemoryRouter>);
    const first = screen.getByLabelText('Ficha del texto').querySelector('.text-info-title').textContent;
    const seen = new Set([first]);
    for (let i = 0; i < 25; i += 1) {
      await user.click(screen.getByRole('button', { name: /sec|00:00/ }));
      seen.add(screen.getByLabelText('Ficha del texto').querySelector('.text-info-title').textContent);
    }
    expect(seen.size).toBeGreaterThan(1); // no sale siempre el mismo texto
  });
});

describe('Sala: la ficha y el sonido de aviso antes de la cuenta regresiva', () => {
  const player = { id: 'me', name: 'Yo', color: '#e5484d', pos: 0, errors: 0, finished: false, ready: false, power: null };
  const state = (phase, extra = {}) => ({
    code: 'ABCD', hostId: 'me', public: false, autoStartInMs: null, phase, settings: { ...DEFAULT_SETTINGS, powers: [...POWER_IDS] },
    players: [player], results: null, round: 0, standings: [], introMs: 5000, info: null, text: null, gold: [], ...extra,
  });
  const base = TEXTS.es.intermedio[0];
  const info = describeText({ text: base, base, lang: 'es', level: 'intermedio', goldCount: 4 });

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('typing:name', 'Yo');
    net.__clear();
    net.request.mockReset();
    net.request.mockImplementation(async (event) => (event === 'room:sync' ? { ok: true, you: 'me', state: state('lobby') } : { ok: true }));
  });

  const open = async () => {
    render(
      <MemoryRouter initialEntries={['/sala/ABCD']}>
        <Routes><Route path="/sala/:code" element={<Room />} /></Routes>
      </MemoryRouter>,
    );
    await screen.findByText('Iniciar partida');
  };

  it('de lobby a ficha a cuenta regresiva: primero la ficha (sin el texto) y luego el tablero', async () => {
    const play = vi.spyOn(audio, 'play');
    await open();
    expect(screen.queryByTestId('intro-screen')).not.toBeInTheDocument();

    act(() => net.__emit('room:state', state('intro', { info })));
    expect(await screen.findByTestId('intro-screen')).toBeInTheDocument();
    expect(screen.getByLabelText('Ficha del texto')).toHaveTextContent(textMeta(base).title);
    expect(screen.queryByLabelText('Escribe aquí')).not.toBeInTheDocument(); // aún no se ve el texto
    expect(play).toHaveBeenCalledWith('intro');
    expect(play.mock.calls.filter(([n]) => n === 'intro')).toHaveLength(1);

    act(() => net.__emit('room:state', state('countdown', { info, text: base })));
    await waitFor(() => expect(screen.queryByTestId('intro-screen')).not.toBeInTheDocument());
    expect(screen.getByLabelText('Escribe aquí')).toBeInTheDocument();
    expect(play.mock.calls.filter(([n]) => n === 'count')).toHaveLength(1); // ahora sí suena la cuenta
    play.mockRestore();
  });

  it('el aviso sonoro no se repite si llegan más actualizaciones durante la ficha', async () => {
    const play = vi.spyOn(audio, 'play');
    await open();
    act(() => net.__emit('room:state', state('intro', { info })));
    await screen.findByTestId('intro-screen');
    act(() => net.__emit('room:state', state('intro', { info, players: [player, { ...player, id: 'b', name: 'Beto' }] })));
    expect(play.mock.calls.filter(([n]) => n === 'intro')).toHaveLength(1);
    play.mockRestore();
  });

  it('al entrar a la ficha se cierra el chat para no estorbar', async () => {
    await open();
    act(() => net.__emit('room:state', state('intro', { info })));
    await screen.findByTestId('intro-screen');
    expect(screen.queryByRole('region', { name: 'Chat general' })).not.toBeInTheDocument();
  });
});

describe('Sonido de aviso de inicio', () => {
  function recording() {
    const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} });
    const node = (extra = {}) => ({ connect: (x) => x, ...extra });
    const sig = [];
    const ctx = {
      currentTime: 0, sampleRate: 8000, state: 'running', destination: node(), resume() {},
      createGain: () => node({ gain: param() }),
      createDelay: () => node({ delayTime: param() }),
      createBiquadFilter: () => node({ frequency: param(), Q: param(), type: '' }),
      createBuffer: (c, len) => ({ getChannelData: () => new Float32Array(len) }),
      createBufferSource: () => node({ start: () => sig.push('ruido'), stop() {}, buffer: null }),
      createOscillator: () => {
        const o = node({ type: '', frequency: param(), detune: param(), stop() {} });
        o.start = () => sig.push(`${o.type}:${Math.round(o.frequency.value)}`);
        return o;
      },
    };
    return { ctx, sig };
  }
  const signature = (name) => {
    const { ctx, sig } = recording();
    new GameAudio({ ctxFactory: () => ctx }).play(name);
    return sig.join('|');
  };

  it('suena algo y es distinto de la cuenta regresiva, la salida y todos los demás sonidos', () => {
    const intro = signature('intro');
    expect(intro.length).toBeGreaterThan(0);
    const others = ['count', 'go', 'gain', 'use', 'block', 'hit', 'finish', 'gold', 'chat', 'key', 'error', ...POWER_IDS.map((id) => `power:${id}`)];
    for (const o of others) expect(signature(o), o).not.toBe(intro);
  });

  it('es más largo y grave que un tic de la cuenta regresiva', () => {
    const notes = (s) => s.split('|').map((x) => Number(x.split(':')[1])).filter(Boolean);
    expect(notes(signature('intro')).length).toBeGreaterThan(notes(signature('count')).length);
    expect(Math.min(...notes(signature('intro')))).toBeLessThan(Math.min(...notes(signature('count'))));
  });

  it('no suena con los efectos desactivados', () => {
    const { ctx, sig } = recording();
    const engine = new GameAudio({ ctxFactory: () => ctx });
    engine.setSettings({ sfx: false });
    engine.play('intro');
    expect(sig).toEqual([]);
  });
});
