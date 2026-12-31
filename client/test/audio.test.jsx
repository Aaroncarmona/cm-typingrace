// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, renderHook, act, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BASE_BPM, IDLE_FACTOR, midiToFreq, moodFor, noteFor, recentWpm, shimmerFor, tempoFactor, moodConfig } from '../src/audio/music.js';
import { GameAudio } from '../src/audio/engine.js';
import { audio, cleanSound, getSoundSettings, recordGameWpm, setSoundSettings } from '../src/audio/index.js';
import SoundControl from '../src/components/SoundControl.jsx';
import { useTypingGame } from '../src/hooks/useTypingGame.js';
import { Countdown, MultiGame } from '../src/pages/Room.jsx';

describe('música (lógica pura)', () => {
  it('la melodía va normal en tu promedio, más rápida si lo superas y más lenta si vas despacio', () => {
    expect(tempoFactor(35, 35)).toBe(1);
    expect(tempoFactor(70, 35)).toBeGreaterThan(1.3);
    expect(tempoFactor(35 * 1.1, 35)).toBeGreaterThan(1.04); // sin zona muerta: hasta un 10 % se nota
    expect(tempoFactor(35 * 0.9, 35)).toBeLessThan(0.97);
    expect(tempoFactor(10, 35)).toBeLessThan(0.9);
    expect(tempoFactor(500, 35)).toBeCloseTo(1.5, 5); // tope: +50 %
    expect(tempoFactor(1, 35)).toBeCloseTo(IDLE_FACTOR, 1); // piso: -20 %
  });

  it('el tempo sube de forma continua con la velocidad', () => {
    const speeds = [18, 24, 30, 35, 40, 48, 56, 64];
    const factors = speeds.map((w) => tempoFactor(w, 35));
    for (let i = 1; i < factors.length; i += 1) expect(factors[i]).toBeGreaterThan(factors[i - 1]);
  });

  it('sin velocidad medida se calma, y sin promedio válido queda normal', () => {
    expect(tempoFactor(0, 35)).toBe(IDLE_FACTOR);
    expect(tempoFactor(40, 0)).toBe(1);
    expect(tempoFactor(NaN, 35)).toBe(IDLE_FACTOR);
  });

  it('calcula los PPM recientes sobre el tramo realmente tecleado', () => {
    const now = 100_000;
    const keys = Array.from({ length: 25 }, (_, i) => now - i * 100); // 25 aciertos en 2,4 s
    expect(recentWpm(keys, now)).toBeCloseTo(125, 0); // 25 letras / 5 = 5 palabras en 2,4 s
    expect(recentWpm([now - 9000], now)).toBe(0); // fuera de la ventana
    expect(recentWpm([], now)).toBe(0);
    // Un solo golpe reciente no se dispara: se mide sobre un mínimo de 1,5 s.
    expect(recentWpm([now], now)).toBeCloseTo(8, 0);
  });

  it('el ambiente depende de los efectos: hechizo > ventaja > normal', () => {
    const now = 1000;
    expect(moodFor({}, now)).toBe('normal');
    expect(moodFor({ shield: 5000 }, now)).toBe('sweet');
    expect(moodFor({ easy: 5000, mercy: 100 }, now)).toBe('sweet');
    expect(moodFor({ fog: 5000 }, now)).toBe('dark');
    expect(moodFor({ shield: 5000, freeze: 5000 }, now)).toBe('dark');
    expect(moodFor({ shield: 500, fog: 900 }, now)).toBe('normal'); // ya expirados
    expect(moodFor({ dots: 5000 }, now)).toBe('dark');
  });

  it('cada ambiente tiene su carácter: dulce más agudo, oscuro más grave y áspero', () => {
    const avg = (mood) => {
      const f = Array.from({ length: 16 }, (_, s) => noteFor(mood, s).freq).filter(Boolean);
      return f.reduce((a, b) => a + b, 0) / f.length;
    };
    expect(avg('sweet')).toBeGreaterThan(avg('normal'));
    expect(avg('dark')).toBeLessThan(avg('normal'));
    expect(moodConfig('dark').wave).toBe('sawtooth');
    expect(moodConfig('dark').cutoff).toBeLessThan(moodConfig('normal').cutoff);
    expect(moodConfig('sweet').echo).toBe(true);
    expect(moodConfig('normal').echo).toBe(false);
  });

  it('el destello de las frases doradas es leve: una nota aguda cada medio compás', () => {
    const steps = Array.from({ length: 16 }, (_, s) => shimmerFor('normal', s));
    expect(steps.filter(Boolean)).toHaveLength(2);
    expect(steps[6]).toBeGreaterThan(0);
    expect(steps[14]).toBeGreaterThan(0);
    expect(shimmerFor('normal', 6)).toBe(shimmerFor('normal', 22));
    const melodyMax = Math.max(...Array.from({ length: 16 }, (_, s) => noteFor('normal', s).freq ?? 0));
    expect(steps[6]).toBeGreaterThan(melodyMax);
  });

  it('noteFor es determinista, cíclico y tiene bajo en cada pulso', () => {
    expect(noteFor('normal', 3)).toEqual(noteFor('normal', 19));
    expect(noteFor('normal', 0).bassFreq).toBeCloseTo(midiToFreq(36));
    expect(noteFor('normal', 1).bassFreq).toBeNull();
    expect(noteFor('normal', 1).freq).toBeNull(); // silencio en el patrón
    expect(noteFor('sweet', 2).sparkleFreq).toBeGreaterThan(0);
    expect(noteFor('normal', 2).sparkleFreq).toBeNull();
    expect(midiToFreq(69)).toBe(440);
  });
});

// AudioContext simulado: cuenta nodos creados y deja avanzar el reloj a mano.
function mockContext() {
  const param = () => ({
    value: 0,
    calls: [],
    setTargetAtTime(v, t, tc) {
      this.value = v;
      this.calls.push([v, tc]);
    },
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
  });
  const node = (extra = {}) => ({ connect: (x) => x, disconnect() {}, ...extra });
  const ctx = {
    currentTime: 0,
    sampleRate: 8000,
    state: 'running',
    destination: node(),
    oscillators: [],
    resume: vi.fn(),
    createGain: () => node({ gain: param() }),
    createDelay: () => node({ delayTime: param() }),
    createBiquadFilter: () => node({ frequency: param(), Q: param(), type: '' }),
    createBuffer: (c, len) => ({ getChannelData: () => new Float32Array(len) }),
    createBufferSource: () => node({ start() {}, stop() {}, buffer: null }),
    createOscillator() {
      const o = node({ type: '', frequency: param(), detune: param(), start: vi.fn(), stop: vi.fn() });
      ctx.oscillators.push(o);
      return o;
    },
  };
  return ctx;
}

describe('GameAudio', () => {
  let ctx;
  let now;
  let engine;
  beforeEach(() => {
    vi.useFakeTimers();
    ctx = mockContext();
    now = 100_000;
    engine = new GameAudio({ ctxFactory: () => ctx, now: () => now });
  });
  afterEach(() => {
    engine.stopMusic();
    vi.useRealTimers();
  });

  const runFor = (ms) => {
    for (let t = 0; t < ms; t += 25) {
      ctx.currentTime += 0.025;
      vi.advanceTimersByTime(25);
    }
  };

  it('no hace nada ni falla si el navegador no tiene AudioContext', () => {
    const silent = new GameAudio({ ctxFactory: () => null });
    expect(silent.unlock()).toBe(false);
    expect(() => {
      silent.keystroke(true);
      silent.keystroke(false);
      silent.play('hit');
      silent.startMusic();
      silent.stopMusic();
    }).not.toThrow();
  });

  it('la música suena mientras está activada y se desvanece al parar', () => {
    engine.unlock();
    engine.startMusic();
    expect(engine.musicBus.gain.value).toBe(1);
    runFor(1500);
    expect(ctx.oscillators.length).toBeGreaterThan(5);

    engine.stopMusic();
    const fade = engine.musicBus.gain.calls.at(-1);
    expect(fade[0]).toBe(0); // se desvanece hacia el silencio, sin cortar de golpe
    expect(fade[1]).toBeGreaterThan(0.1);
    const atStop = ctx.oscillators.length;
    runFor(800);
    expect(ctx.oscillators.length).toBeGreaterThan(atStop); // sigue sonando mientras baja
    runFor(2000);
    const settled = ctx.oscillators.length;
    runFor(1000);
    expect(ctx.oscillators.length).toBe(settled); // y después se detiene
  });

  it('la música pedida antes del primer gesto arranca al desbloquear el audio', () => {
    let ready = false;
    const late = new GameAudio({ ctxFactory: () => (ready ? ctx : null), now: () => now });
    late.startMusic();
    runFor(300);
    expect(ctx.oscillators.length).toBe(0);
    ready = true;
    late.unlock();
    runFor(1000);
    expect(ctx.oscillators.length).toBeGreaterThan(0);
    late.stopMusic();
  });

  it('los cambios de ambiente son graduales: un timbre se desvanece mientras entra el otro', () => {
    engine.unlock();
    engine.startMusic();
    runFor(100);
    engine.setMood('dark');
    runFor(350); // un paso
    expect(engine.mix.dark).toBeGreaterThan(0);
    expect(engine.mix.dark).toBeLessThan(0.5);
    expect(engine.mix.normal).toBeGreaterThan(0.5);
    runFor(8000);
    expect(engine.mix.dark).toBe(1);
    expect(engine.mix.normal).toBe(0);
  });

  it('con la música desactivada no suena nada, y al activarla empieza', () => {
    engine.unlock();
    engine.setSettings({ music: false });
    engine.startMusic();
    runFor(500);
    expect(ctx.oscillators.length).toBe(0);
    engine.setSettings({ music: true });
    runFor(800);
    expect(ctx.oscillators.length).toBeGreaterThan(0);
  });

  // Teclea `perSec` aciertos por segundo durante `seconds`, avanzando el reloj del audio y el de las teclas.
  const typeAt = (perSec, seconds) => {
    const gap = 1000 / perSec;
    for (let t = 0; t < seconds * 1000; t += 25) {
      if (t % gap < 25) engine.keystroke(true);
      now += 25;
      ctx.currentTime += 0.025;
      vi.advanceTimersByTime(25);
    }
  };

  it('la melodía acelera cuando escribes por encima de tu promedio y se calma al parar', () => {
    engine.setBaseline(30);
    engine.unlock();
    expect(engine.targetFactor()).toBe(IDLE_FACTOR); // aún no has tecleado

    for (let i = 0; i < 40; i += 1) engine.keystroke(true);
    expect(engine.targetFactor()).toBeGreaterThan(1.3);

    engine.startMusic();
    runFor(3000);
    expect(engine.bpm).toBeGreaterThan(BASE_BPM * 1.2);

    now += 20_000; // dejas de escribir: la música se calma
    runFor(6000);
    expect(engine.bpm).toBeLessThan(BASE_BPM * 0.9);
  });

  it('se nota la diferencia entre ir lento, en tu promedio y rápido', () => {
    engine.setBaseline(40); // 40 PPM = 3,3 letras por segundo
    engine.unlock();
    engine.startMusic();
    const bpmAt = (perSec) => {
      typeAt(perSec, 8);
      return engine.bpm;
    };
    const slow = bpmAt(1.6); // ~19 PPM
    const normal = bpmAt(3.3); // ~40 PPM
    const fast = bpmAt(6.6); // ~80 PPM
    expect(slow).toBeLessThan(BASE_BPM * 0.93);
    expect(normal).toBeGreaterThan(BASE_BPM * 0.96);
    expect(normal).toBeLessThan(BASE_BPM * 1.06);
    expect(fast).toBeGreaterThan(BASE_BPM * 1.3);
    expect(fast - normal).toBeGreaterThan(25);
    expect(normal - slow).toBeGreaterThan(8);
  });

  it('reacciona en pocos segundos al cambiar de ritmo', () => {
    engine.setBaseline(40);
    engine.unlock();
    engine.startMusic();
    typeAt(3.3, 6);
    const before = engine.bpm;
    typeAt(8, 3); // aceleras
    expect(engine.bpm).toBeGreaterThan(before + 20);
  });

  it('si vas rápido se suma un platillo suave; a tu ritmo normal no', () => {
    const hats = (perSec) => {
      const c = mockContext();
      let hatCount = 0;
      const origin = c.createBufferSource;
      c.createBufferSource = () => {
        hatCount += 1;
        return origin();
      };
      const clock = { t: 100_000 };
      const e = new GameAudio({ ctxFactory: () => c, now: () => clock.t });
      e.setBaseline(40);
      e.unlock();
      e.startMusic();
      const gap = 1000 / perSec;
      for (let t = 0; t < 8000; t += 25) {
        if (t % gap < 25) e.keys.push(clock.t);
        clock.t += 25;
        c.currentTime += 0.025;
        vi.advanceTimersByTime(25);
      }
      e.stopMusic();
      return hatCount;
    };
    expect(hats(3.3)).toBe(0);
    expect(hats(8)).toBeGreaterThan(3);
  });

  it('más rápido suena más fuerte y brillante; más lento, más suave', () => {
    const levels = (perSec) => {
      const c = mockContext();
      const gains = [];
      const cutoffs = [];
      const og = c.createGain;
      c.createGain = () => {
        const g = og();
        g.gain.linearRampToValueAtTime = (v) => gains.push(v);
        return g;
      };
      const of = c.createBiquadFilter;
      c.createBiquadFilter = () => {
        const f = of();
        Object.defineProperty(f.frequency, 'value', { set: (v) => cutoffs.push(v), get: () => 0 });
        return f;
      };
      const clock = { t: 100_000 };
      const e = new GameAudio({ ctxFactory: () => c, now: () => clock.t });
      e.setBaseline(40);
      e.unlock();
      e.startMusic();
      const gap = 1000 / perSec;
      for (let t = 0; t < 8000; t += 25) {
        if (t % gap < 25) e.keys.push(clock.t);
        clock.t += 25;
        c.currentTime += 0.025;
        vi.advanceTimersByTime(25);
      }
      e.stopMusic();
      const tail = (a) => a.slice(-40);
      const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
      return { gain: avg(tail(gains)), cutoff: avg(tail(cutoffs)) };
    };
    const slow = levels(1.5);
    const fast = levels(8);
    expect(fast.gain).toBeGreaterThan(slow.gain);
    expect(fast.cutoff).toBeGreaterThan(slow.cutoff);
  });

  it('el ambiente cambia el timbre de las notas', () => {
    engine.unlock();
    engine.setMood('dark');
    engine.startMusic();
    runFor(600);
    expect(ctx.oscillators.some((o) => o.type === 'sawtooth')).toBe(true);
    engine.setMood('sweet');
    runFor(8000); // deja que el ambiente anterior se desvanezca
    ctx.oscillators.length = 0;
    runFor(800);
    expect(ctx.oscillators.length).toBeGreaterThan(0);
    expect(ctx.oscillators.every((o) => o.type === 'sine')).toBe(true);
  });

  it('dentro de una frase dorada hay un brillo leve que entra y sale con suavidad', () => {
    const count = (gold) => {
      const c = mockContext();
      const e = new GameAudio({ ctxFactory: () => c, now: () => now });
      e.unlock();
      e.startMusic();
      e.setGold(gold);
      for (let t = 0; t < 6000; t += 25) {
        c.currentTime += 0.025;
        vi.advanceTimersByTime(25);
      }
      e.stopMusic();
      return { e, c };
    };
    const plain = count(false);
    const gold = count(true);
    expect(gold.c.oscillators.length).toBeGreaterThan(plain.c.oscillators.length);
    expect(gold.e.goldMix).toBe(1);

    // Sube y baja poco a poco, sin saltos.
    gold.e.setGold(false);
    gold.e.startMusic();
    gold.e.updateMix();
    expect(gold.e.goldMix).toBeLessThan(1);
    expect(gold.e.goldMix).toBeGreaterThan(0.5);
    gold.e.stopMusic();
  });

  it('un destello muy suave anuncia la frase dorada, una sola vez al entrar', () => {
    engine.setGold(true);
    const first = ctx.oscillators.length;
    expect(first).toBe(2);
    engine.setGold(true);
    expect(ctx.oscillators.length).toBe(first);
    engine.setGold(false);
    engine.setGold(true);
    expect(ctx.oscillators.length).toBe(first + 2);
  });

  it('el destello de entrada no suena con los efectos desactivados', () => {
    engine.setSettings({ sfx: false });
    engine.setGold(true);
    expect(ctx.oscillators.length).toBe(0);
  });

  it('los efectos suenan si están activados: acierto, fallo y poderes', () => {
    engine.keystroke(true);
    const afterKey = ctx.oscillators.length;
    expect(afterKey).toBe(1);
    engine.keystroke(false); // tipeo malo: golpe + tono grave
    expect(ctx.oscillators.length).toBe(afterKey + 1);
    expect(ctx.oscillators.at(-1).type).toBe('sawtooth');
    const before = ctx.oscillators.length;
    ['gain', 'use', 'block', 'hit', 'finish'].forEach((n) => engine.play(n));
    expect(ctx.oscillators.length).toBeGreaterThan(before + 5);
  });

  it('la cuenta regresiva y la salida tienen su propio sonido', () => {
    engine.play('count');
    expect(ctx.oscillators).toHaveLength(1);
    engine.play('go');
    expect(ctx.oscillators.length).toBe(4); // tres notas ascendentes
    const freqs = ctx.oscillators.slice(1).map((o) => o.frequency.value);
    expect(freqs[0]).toBeLessThan(freqs[1]);
    expect(freqs[1]).toBeLessThan(freqs[2]);
  });

  it('con los efectos desactivados no suenan, pero el acierto sigue contando para el ritmo', () => {
    engine.setSettings({ sfx: false });
    engine.keystroke(true);
    engine.keystroke(false);
    engine.play('hit');
    expect(ctx.oscillators.length).toBe(0);
    expect(engine.keys).toHaveLength(1);
  });

  it('el volumen y los interruptores se aplican a los buses', () => {
    engine.unlock();
    engine.setSettings({ volume: 0.3, music: false, sfx: true });
    expect(engine.master.gain.value).toBe(0.3);
    expect(engine.musicBus.gain.value).toBe(0);
    expect(engine.sfxBus.gain.value).toBe(1);
  });

  it('reanuda el contexto si el navegador lo dejó suspendido', () => {
    ctx.state = 'suspended';
    engine.unlock();
    expect(ctx.resume).toHaveBeenCalled();
  });
});

describe('ajustes de sonido', () => {
  beforeEach(() => {
    localStorage.clear();
    setSoundSettings({ music: true, sfx: true, volume: 0.6 });
  });

  it('valida y limita los valores', () => {
    expect(cleanSound(null)).toEqual({ music: true, sfx: true, volume: 0.6, powerAnim: true });
    expect(cleanSound({ music: 'x', sfx: false, volume: 7 })).toEqual({ music: true, sfx: false, volume: 1, powerAnim: true });
    expect(cleanSound({ powerAnim: false }).powerAnim).toBe(false);
    expect(cleanSound({ powerAnim: 'no' }).powerAnim).toBe(true);
    expect(cleanSound({ volume: -2 }).volume).toBe(0);
    expect(cleanSound({ volume: NaN }).volume).toBe(0.6);
  });

  it('se guardan en localStorage y se aplican al motor', () => {
    setSoundSettings({ music: false, volume: 0.2 });
    expect(JSON.parse(localStorage.getItem('typing:sound'))).toEqual({ music: false, sfx: true, volume: 0.2, powerAnim: true });
    expect(audio.settings).toMatchObject({ music: false, volume: 0.2 });
  });

  it('el promedio de PPM es una media móvil y se guarda', () => {
    recordGameWpm(40, 300);
    expect(localStorage.getItem('typing:avgWpm')).toBe('40');
    recordGameWpm(60, 300);
    expect(localStorage.getItem('typing:avgWpm')).toBe('46'); // 40*0,7 + 60*0,3
    expect(audio.baseline).toBe(46);
  });

  it('no registra partidas muy cortas', () => {
    recordGameWpm(200, 10);
    expect(localStorage.getItem('typing:avgWpm')).toBeNull();
  });
});

describe('SoundControl', () => {
  beforeEach(() => {
    localStorage.clear();
    setSoundSettings({ music: true, sfx: true, volume: 0.6 });
  });

  it('abre el panel y cambia música, efectos y volumen', async () => {
    const user = userEvent.setup();
    render(<SoundControl />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sonido' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: /Música/ }));
    expect(getSoundSettings().music).toBe(false);
    await user.click(screen.getByRole('checkbox', { name: /Efectos/ }));
    expect(getSoundSettings().sfx).toBe(false);

    fireEvent.change(screen.getByRole('slider'), { target: { value: '20' } });
    expect(getSoundSettings().volume).toBe(0.2);
  });

  it('el icono muestra silencio cuando todo está apagado y se cierra con Escape', async () => {
    const user = userEvent.setup();
    render(<SoundControl />);
    setSoundSettings({ music: false, sfx: false });
    expect(await screen.findByText('🔇')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sonido' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('sonido en la partida', () => {
  it('cada acierto y cada fallo avisan al motor de audio', () => {
    const spy = vi.spyOn(audio, 'keystroke');
    const { result } = renderHook(() => useTypingGame({ text: 'hola', mode: 'race' }));
    act(() => {
      result.current.onKey('h');
      result.current.onKey('x');
    });
    expect(spy.mock.calls).toEqual([[true], [false]]);
    spy.mockRestore();
  });

  it('la música arranca al empezar y se para al terminar; suena el final', () => {
    const start = vi.spyOn(audio, 'startMusic');
    const stop = vi.spyOn(audio, 'stopMusic');
    const play = vi.spyOn(audio, 'play');
    const { result } = renderHook(() => useTypingGame({ text: 'ab', mode: 'race' }));
    expect(start).not.toHaveBeenCalled();
    act(() => result.current.onKey('a'));
    expect(start).toHaveBeenCalled();
    act(() => result.current.onKey('b'));
    expect(stop).toHaveBeenCalled();
    expect(play).toHaveBeenCalledWith('finish');
    [start, stop, play].forEach((s) => s.mockRestore());
  });

  it('una tecla ignorada no suena', () => {
    const spy = vi.spyOn(audio, 'keystroke');
    const { result } = renderHook(() => useTypingGame({ text: 'hola', mode: 'race', forgive: true }));
    act(() => result.current.onKey('x'));
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe('sonido de la cuenta regresiva', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('suena un tic en cada número (3, 2, 1) y no se repite al quedarse en 1', () => {
    const play = vi.spyOn(audio, 'play');
    render(<Countdown active />);
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(play.mock.calls.filter(([n]) => n === 'count')).toHaveLength(1);
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByText('2')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(play.mock.calls.filter(([n]) => n === 'count')).toHaveLength(3);
    act(() => vi.advanceTimersByTime(3000));
    expect(play.mock.calls.filter(([n]) => n === 'count')).toHaveLength(3);
    play.mockRestore();
  });

  const baseRoom = (phase) => ({
    code: 'ABCD',
    phase,
    text: 'hola mundo',
    gold: [],
    players: [{ id: 'me', name: 'Yo', color: '#e5484d', pos: 0, power: null }],
    settings: { mode: 'race', duration: 60, errorMode: 'backspace', powersEnabled: false, powers: [] },
  });
  const props = { me: 'me', live: {}, powerEvent: null, feed: [], onUsePower() {} };

  it('suena el aviso de salida cuando la partida pasa de la cuenta regresiva a jugar', () => {
    const play = vi.spyOn(audio, 'play');
    const { rerender } = render(<MultiGame {...props} room={baseRoom('countdown')} />);
    expect(play).not.toHaveBeenCalledWith('go');
    rerender(<MultiGame {...props} room={baseRoom('playing')} />);
    expect(play).toHaveBeenCalledWith('go');
    expect(play.mock.calls.filter(([n]) => n === 'go')).toHaveLength(1);
    play.mockRestore();
  });

  it('no suena la salida si te unes con la partida ya en marcha', () => {
    const play = vi.spyOn(audio, 'play');
    render(<MultiGame {...props} room={baseRoom('playing')} />);
    expect(play).not.toHaveBeenCalledWith('go');
    play.mockRestore();
  });
});
