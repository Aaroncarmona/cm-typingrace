import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { TEXTS } from '@typing/shared';
import { Room, RoomManager } from '../src/rooms.js';
import { sanitizeName, normalizeCode, mergeSettings, createRateLimiter } from '../src/validation.js';

const seqRng = (...vals) => {
  let i = 0;
  return () => vals[i++ % vals.length];
};

describe('validation', () => {
  it('sanitizeName limpia y limita', () => {
    expect(sanitizeName('  Ana   María \n')).toBe('Ana María');
    expect(sanitizeName('x'.repeat(40))).toHaveLength(16);
    expect(() => sanitizeName('   ')).toThrow();
    expect(() => sanitizeName(42)).toThrow();
    expect(() => sanitizeName('\u0000\u0007')).toThrow();
  });

  it('normalizeCode acepta 4 letras', () => {
    expect(normalizeCode(' abcd ')).toBe('ABCD');
    expect(() => normalizeCode('ab1d')).toThrow();
    expect(() => normalizeCode('ABCDE')).toThrow();
    expect(() => normalizeCode(null)).toThrow();
  });

  it('mergeSettings valida valores', () => {
    const base = { mode: 'race', lang: 'es', level: 'principiante', duration: 60 };
    expect(mergeSettings(base, { mode: 'time', duration: 30 })).toMatchObject({ mode: 'time', duration: 30 });
    expect(mergeSettings(base, { errorMode: 'retype' }).errorMode).toBe('retype');
    expect(() => mergeSettings(base, { errorMode: 'x' })).toThrow();
    expect(mergeSettings(base, { errorMode: 'edclub' }).errorMode).toBe('edclub');
    expect(mergeSettings(base, { themes: ['terror'] }).themes).toEqual(['terror']);
    expect(mergeSettings(base, { themes: ['dbz', 'terror', 'dbz'] }).themes).toEqual(['terror', 'dbz']); // sin repetidos y en orden fijo
    expect(mergeSettings(base, { themes: [] }).themes).toEqual([]);
    expect(() => mergeSettings(base, { themes: ['cocina'] })).toThrow(/categorías/);
    expect(() => mergeSettings(base, { themes: 'terror' })).toThrow();
    expect(() => mergeSettings(base, { themes: [5] })).toThrow();
    expect(mergeSettings(base, { powersEnabled: false }).powersEnabled).toBe(false);
    expect(mergeSettings(base, { powers: ['freeze', 'jump', 'jump'] }).powers).toEqual(['jump', 'freeze']);
    expect(() => mergeSettings(base, { powersEnabled: 'si' })).toThrow();
    expect(() => mergeSettings(base, { powers: ['laser'] })).toThrow();
    expect(() => mergeSettings(base, { powers: 'jump' })).toThrow();
    expect(() => mergeSettings(base, { duration: 45 })).toThrow();
    expect(() => mergeSettings(base, { mode: 'x' })).toThrow();
    expect(() => mergeSettings(base, null)).toThrow();
  });

  it('rate limiter corta al pasar el límite', () => {
    let t = 0;
    const allow = createRateLimiter({ limit: 2, windowMs: 1000, now: () => t });
    expect([allow('a'), allow('a'), allow('a')]).toEqual([true, true, false]);
    t = 1000;
    expect(allow('a')).toBe(true);
  });
});

describe('RoomManager', () => {
  let m;
  beforeEach(() => {
    m = new RoomManager();
  });

  it('crea sala con código de 4 letras y anfitrión', () => {
    const room = m.create('s1', 'Ana');
    expect(room.code).toMatch(/^[A-Z]{4}$/);
    expect(room.hostId).toBe('s1');
  });

  it('crea la sala con los últimos ajustes del anfitrión', () => {
    const room = m.create('s1', 'Ana', { mode: 'time', duration: 30, lang: 'en', powersEnabled: false, powers: ['fog'] });
    expect(room.settings).toMatchObject({ mode: 'time', duration: 30, lang: 'en', powersEnabled: false, powers: ['fog'] });
  });

  it('ignora ajustes inválidos al crear la sala', () => {
    const room = m.create('s1', 'Ana', { mode: 'x', duration: 45 });
    expect(room.settings).toMatchObject({ mode: 'race', duration: 60 });
    expect(m.create('s2', 'Beto', 'nada').settings.mode).toBe('race');
  });

  it('no repite códigos', () => {
    const m2 = new RoomManager({ rng: seqRng(0, 0, 0, 0, 0.5, 0.5, 0.5, 0.5) });
    const a = m2.create('s1', 'A');
    const b = m2.create('s2', 'B');
    expect(a.code).not.toBe(b.code);
  });

  it('une jugadores, asigna colores distintos y evita nombres repetidos', () => {
    const room = m.create('s1', 'Ana');
    m.join(room.code.toLowerCase(), 's2', 'Ana');
    const players = [...room.players.values()];
    expect(players.map((p) => p.name)).toEqual(['Ana', 'Ana 2']);
    expect(new Set(players.map((p) => p.color)).size).toBe(2);
  });

  it('rechaza sala inexistente, llena y partida en curso', () => {
    expect(() => m.join('ZZZZ', 's9', 'X')).toThrow(/no existe/);
    const room = m.create('s1', 'P1');
    for (let i = 2; i <= 8; i += 1) m.join(room.code, `s${i}`, `P${i}`);
    expect(() => m.join(room.code, 's9', 'P9')).toThrow(/llena/);

    vi.useFakeTimers();
    room.start('s1');
    m.leave('s8');
    expect(() => m.join(room.code, 's10', 'Tarde')).toThrow(/en curso/);
    vi.useRealTimers();
    room.dispose();
  });

  it('traspasa el anfitrión y borra la sala vacía', () => {
    const room = m.create('s1', 'A');
    m.join(room.code, 's2', 'B');
    m.leave('s1');
    expect(room.hostId).toBe('s2');
    m.leave('s2');
    expect(m.rooms.size).toBe(0);
    expect(m.roomOf('s2')).toBeNull();
  });

  it('no permite estar en dos salas', () => {
    const a = m.create('s1', 'A');
    expect(() => m.create('s1', 'A')).toThrow();
    const b = m.create('s2', 'B');
    expect(() => m.join(b.code, 's1', 'A')).toThrow();
    expect(a.code).not.toBe(b.code);
  });
});

describe('Room: partida', () => {
  let room, events, clock;
  const typeAll = (id, pos = room.text.length, extra = {}) =>
    room.progress(id, { pos, errors: 0, keystrokes: pos, ...extra });

  beforeEach(() => {
    vi.useFakeTimers();
    clock = 0;
    events = [];
    room = new Room('ABCD', { now: () => clock, onEvent: (t, p) => events.push([t, p]) });
    room.addPlayer('a', 'Ana');
    room.addPlayer('b', 'Beto');
    room.addPlayer('c', 'Carla');
  });
  afterEach(() => {
    room.dispose();
    vi.useRealTimers();
  });

  const begin = () => {
    room.start('a');
    vi.advanceTimersByTime(3000);
  };
  const advance = (ms) => {
    clock += ms;
    vi.advanceTimersByTime(ms);
  };

  it('solo el anfitrión cambia ajustes e inicia', () => {
    expect(() => room.setSettings('b', { mode: 'time' })).toThrow(/anfitrión/);
    expect(() => room.start('b')).toThrow(/anfitrión/);
    room.setSettings('a', { mode: 'time', duration: 30 });
    expect(room.settings).toMatchObject({ mode: 'time', duration: 30 });
  });

  it('cuenta regresiva de 3 s y luego playing con el mismo texto', () => {
    room.start('a');
    expect(room.phase).toBe('countdown');
    expect(room.toPublic().text).toBe(room.text);
    vi.advanceTimersByTime(2999);
    expect(room.phase).toBe('countdown');
    vi.advanceTimersByTime(1);
    expect(room.phase).toBe('playing');
  });

  it('no acepta ajustes durante la partida', () => {
    begin();
    expect(() => room.setSettings('a', { mode: 'time' })).toThrow();
  });

  it('modo Tiempo genera texto suficientemente largo', () => {
    room.setSettings('a', { mode: 'time', duration: 120 });
    room.start('a');
    expect(room.text.length).toBeGreaterThanOrEqual(120 * 12);
  });

  it('ignora progreso inválido o imposible', () => {
    begin();
    room.progress('a', { pos: 'x', errors: 0, keystrokes: 0 });
    room.progress('a', { pos: -1, errors: 0, keystrokes: 0 });
    room.progress('a', { pos: 5, errors: 9, keystrokes: 5 });
    room.progress('a', { pos: room.text.length + 1, errors: 0, keystrokes: 999 });
    room.progress('a', { pos: 100, errors: 0, keystrokes: 100 }); // 100 caracteres en 0 s
    room.progress('a', null);
    expect(room.players.get('a').pos).toBe(0);
  });

  it('el progreso no retrocede y se reenvía', () => {
    begin();
    advance(60000);
    room.progress('a', { pos: 10, errors: 1, keystrokes: 12 });
    room.progress('a', { pos: 5, errors: 1, keystrokes: 12 });
    expect(room.players.get('a').pos).toBe(10);
    expect(events.filter(([t]) => t === 'progress')).toHaveLength(1);
  });

  it('Carrera: ranking por orden de llegada y fin cuando todos terminan', () => {
    begin();
    advance(60000);
    typeAll('b');
    advance(5000);
    typeAll('a');
    advance(2000);
    expect(room.phase).toBe('playing');
    room.progress('c', { pos: 20, errors: 0, keystrokes: 20 });
    typeAll('c');
    expect(room.phase).toBe('results');
    expect(room.results.map((r) => [r.name, r.rank, r.finished])).toEqual([
      ['Beto', 1, true],
      ['Ana', 2, true],
      ['Carla', 3, true],
    ]);
    expect(room.results[0].wpm).toBeGreaterThan(0);
  });

  it('Carrera: cierra 30 s después del primer finalista', () => {
    begin();
    advance(60000);
    typeAll('a');
    room.progress('b', { pos: 30, errors: 2, keystrokes: 40 });
    advance(29999);
    expect(room.phase).toBe('playing');
    advance(1);
    expect(room.phase).toBe('results');
    expect(room.results.map((r) => r.name)).toEqual(['Ana', 'Beto', 'Carla']);
    expect(room.results[1]).toMatchObject({ finished: false, pos: 30, accuracy: 95 });
  });

  it('Tiempo: el servidor corta al agotarse el reloj y ordena por caracteres', () => {
    room.setSettings('a', { mode: 'time', duration: 30 });
    begin();
    advance(10000);
    room.progress('a', { pos: 100, errors: 0, keystrokes: 100 });
    room.progress('b', { pos: 150, errors: 10, keystrokes: 160 });
    room.progress('c', { pos: 150, errors: 0, keystrokes: 150 });
    advance(19999);
    expect(room.phase).toBe('playing');
    advance(1);
    expect(room.phase).toBe('results');
    expect(room.results.map((r) => r.name)).toEqual(['Carla', 'Beto', 'Ana']); // desempate: precisión
    expect(room.results[2].wpm).toBe(40); // 100 / 5 / 0,5 min
  });

  it('si los jugadores restantes ya terminaron, la partida cierra al salir el último rezagado', () => {
    begin();
    advance(60000);
    typeAll('a');
    typeAll('b');
    expect(room.phase).toBe('playing');
    room.removePlayer('c');
    expect(room.phase).toBe('results');
    expect(room.results).toHaveLength(2);
  });

  it('revancha: vuelve al lobby con jugadores reiniciados y permite otra partida', () => {
    begin();
    advance(60000);
    typeAll('a');
    typeAll('b');
    typeAll('c');
    expect(room.phase).toBe('results');
    expect(() => room.backToLobby('zzz')).toThrow();
    room.backToLobby('b');
    expect(room.phase).toBe('lobby');
    expect(room.toPublic().text).toBeNull();
    expect(room.players.get('a')).toMatchObject({ pos: 0, finishedMs: null });
    room.start('a');
    expect(room.phase).toBe('countdown');
  });

  it('no se puede volver al lobby en mitad de la partida', () => {
    begin();
    expect(() => room.backToLobby('a')).toThrow();
  });

  it('permite unirse mientras se ven los resultados', () => {
    begin();
    advance(60000);
    typeAll('a');
    typeAll('b');
    typeAll('c');
    expect(room.phase).toBe('results');
    expect(() => room.addPlayer('d', 'Dani')).not.toThrow();
  });
});

describe('Room: poderes', () => {
  let room, events, clock;
  const prog = (id, pos, errors = 0) => room.progress(id, { pos, errors, keystrokes: pos + errors });
  const powerEvents = () => events.filter(([t]) => t === 'power').map(([, p]) => p);
  const gold = (i) => room.gold[i];

  beforeEach(() => {
    vi.useFakeTimers();
    clock = 0;
    events = [];
    room = new Room('POWR', { now: () => clock, onEvent: (t, p) => events.push([t, p]) });
    room.addPlayer('a', 'Ana');
    room.addPlayer('b', 'Beto');
    room.addPlayer('c', 'Carla');
  });
  afterEach(() => {
    room.dispose();
    vi.useRealTimers();
  });

  const begin = (powers = ['jump'], extra = {}) => {
    room.setSettings('a', { powers, level: 'avanzado', ...extra });
    room.start('a');
    vi.advanceTimersByTime(3000);
    clock += 60000;
    vi.advanceTimersByTime(60000);
  };

  it('marca frases doradas al iniciar y las comparte en el estado público', () => {
    room.start('a');
    expect(room.gold.length).toBeGreaterThan(0);
    expect(room.toPublic().gold).toEqual(room.gold);
    const [s, e] = gold(0);
    expect(room.text.slice(s, e)).toMatch(/\p{L}{3,}/u);
    expect(room.text.slice(s, e).split(' ')).toHaveLength(5);
  });

  it('sin poderes activados no hay frases doradas', () => {
    room.setSettings('a', { powersEnabled: false });
    room.start('a');
    expect(room.gold).toEqual([]);
  });

  it('en el lobby no hay frases doradas visibles', () => {
    expect(room.toPublic().gold).toEqual([]);
  });

  it('una frase dorada escrita sin fallos da un poder', () => {
    begin(['jump']);
    const [s, e] = gold(0);
    prog('a', s + 1);
    expect(room.players.get('a').power).toBeNull();
    prog('a', e);
    expect(room.players.get('a').power).toBe('jump');
    expect(room.toPublic().players.find((p) => p.id === 'a').power).toBe('jump');
  });

  it('cada jugador gana la suya: que Ana la gane no se la quita a Beto', () => {
    begin(['jump']);
    const [, e] = gold(0);
    prog('a', e);
    prog('b', e);
    expect(room.players.get('a').power).toBe('jump');
    expect(room.players.get('b').power).toBe('jump');
  });

  it('un fallo dentro de la frase dorada la pierde', () => {
    begin(['jump']);
    const [s, e] = gold(0);
    prog('a', s + 1);
    prog('a', s + 2, 1);
    prog('a', e, 1);
    expect(room.players.get('a').power).toBeNull();
  });

  it('un fallo antes de la frase dorada no la afecta', () => {
    begin(['jump']);
    const [s, e] = gold(0);
    prog('a', s - 1, 2);
    prog('a', s + 1, 2);
    prog('a', e, 2);
    expect(room.players.get('a').power).toBe('jump');
  });

  it('si ya guardas un poder, la frase dorada no te da otro', () => {
    begin(['jump']);
    room.players.get('a').power = 'jump';
    prog('a', gold(0)[1]);
    room.usePower('a');
    expect(room.players.get('a').power).toBeNull(); // se gastó y la dorada ya pasó
  });

  it('las siguientes frases doradas también dan poder', () => {
    begin(['jump']);
    prog('a', gold(0)[1]);
    room.usePower('a');
    prog('a', gold(1)[1]);
    expect(room.players.get('a').power).toBe('jump');
  });

  it('una frase dorada saltada con Salto no da poder', () => {
    begin(['jump']);
    prog('a', gold(0)[1]);
    room.usePower('a');
    const [s, e] = gold(1);
    prog('a', s - 5);
    room.players.get('a').power = 'jump';
    room.usePower('a'); // salta 12 caracteres y cubre la dorada
    prog('a', Math.max(e, s - 5 + 12));
    expect(room.players.get('a').power).toBeNull();
  });

  it('solo otorga poderes de la lista permitida', () => {
    begin(['freeze']);
    prog('a', gold(0)[1]);
    expect(room.players.get('a').power).toBe('freeze');
  });

  it('usar un poder sin tenerlo da error', () => {
    begin(['jump']);
    expect(() => room.usePower('a')).toThrow(/ningún poder/);
  });

  it('Salto: emite el evento y permite avanzar más rápido que el tope normal', () => {
    begin(['jump']);
    room.players.get('a').power = 'jump';
    room.usePower('a');
    expect(powerEvents().at(-1)).toMatchObject({ by: 'a', targetId: 'a', power: 'jump', jumpChars: 12, blocked: false });
    expect(room.players.get('a').allowance).toBe(12);
    prog('a', 12);
    expect(room.players.get('a').pos).toBe(12);
  });

  it('Escudo bloquea los hechizos mientras dura', () => {
    begin(['shield']);
    room.players.get('a').power = 'shield';
    room.usePower('a');
    expect(room.players.get('a').shieldUntil).toBeGreaterThan(clock);

    room.removePlayer('c');
    room.players.get('b').power = 'freeze';
    room.players.get('a').pos = 50; // Ana va por delante de Beto
    room.usePower('b');
    expect(powerEvents().at(-1)).toMatchObject({ by: 'b', targetId: 'a', blocked: true });

    clock += 16000; // el escudo expira
    room.players.get('b').power = 'freeze';
    room.usePower('b');
    expect(powerEvents().at(-1)).toMatchObject({ targetId: 'a', blocked: false, power: 'freeze', durationMs: 2500 });
  });

  it('el hechizo apunta al rival más cercano por delante', () => {
    begin(['fog']);
    room.players.get('a').pos = 40;
    room.players.get('b').pos = 60;
    room.players.get('c').pos = 200;
    room.players.get('a').power = 'fog';
    room.usePower('a');
    expect(powerEvents().at(-1)).toMatchObject({ targetId: 'b', targetName: 'Beto', power: 'fog' });
  });

  it('si vas primero, apunta al más cercano por detrás', () => {
    begin(['fog']);
    room.players.get('a').pos = 300;
    room.players.get('b').pos = 10;
    room.players.get('c').pos = 80;
    room.players.get('a').power = 'fog';
    room.usePower('a');
    expect(powerEvents().at(-1).targetId).toBe('c');
  });

  it('sin rivales a quienes lanzar, el hechizo no se gasta', () => {
    begin(['fog']);
    room.removePlayer('b');
    room.removePlayer('c');
    room.players.get('a').power = 'fog';
    expect(() => room.usePower('a')).toThrow(/rivales/);
    expect(room.players.get('a').power).toBe('fog');
  });

  it('los poderes se reinician al volver al lobby', () => {
    begin(['jump']);
    room.players.get('a').power = 'jump';
    room.players.get('a').shieldUntil = 99999;
    prog('a', gold(0)[1]);
    room.finish();
    room.backToLobby('a');
    expect(room.players.get('a')).toMatchObject({ power: null, shieldUntil: 0, allowance: 0, goldIdx: 0, goldBase: null });
    expect(room.gold).toEqual([]);
  });

  it('no se puede usar un poder fuera de la partida', () => {
    room.players.get('a').power = 'jump';
    expect(() => room.usePower('a')).toThrow();
  });
});

describe('Online: salas públicas', () => {
  let m;
  beforeEach(() => {
    vi.useFakeTimers();
    m = new RoomManager();
  });
  afterEach(() => {
    m.dispose();
    vi.useRealTimers();
  });

  it('el emparejamiento rápido crea una sala pública si no hay ninguna', () => {
    const room = m.quickMatch('a', 'Ana', { mode: 'time', duration: 30 });
    expect(room.public).toBe(true);
    expect(room.settings).toMatchObject({ mode: 'time', duration: 30 });
    expect(room.hostId).toBe('a');
  });

  it('los siguientes jugadores entran a la misma sala pública', () => {
    const a = m.quickMatch('a', 'Ana');
    const b = m.quickMatch('b', 'Beto', { mode: 'time' }); // sus ajustes no cambian la sala existente
    expect(b.code).toBe(a.code);
    expect(a.settings.mode).toBe('race');
    expect(a.players.size).toBe(2);
  });

  it('prefiere la sala en espera con más gente', () => {
    const r1 = m.quickMatch('a', 'A');
    r1.setSettings('a', {});
    for (let i = 0; i < 8; i += 1) if (i > 0) m.join(r1.code, `x${i}`, `X${i}`);
    expect(r1.players.size).toBe(8);
    const r2 = m.quickMatch('b', 'B'); // r1 está llena: se crea otra
    expect(r2.code).not.toBe(r1.code);
    const r3 = m.quickMatch('c', 'C');
    expect(r3.code).toBe(r2.code);
  });

  it('no mete a nadie en salas privadas ni en partidas en curso', () => {
    const priv = m.create('p', 'Priv');
    const pub = m.quickMatch('a', 'Ana');
    expect(pub.code).not.toBe(priv.code);
    m.join(pub.code, 'b', 'Beto');
    pub.start('a');
    expect(pub.phase).toBe('countdown');
    const other = m.quickMatch('c', 'Carla');
    expect(other.code).not.toBe(pub.code);
    expect(other.public).toBe(true);
  });

  it('no puedes buscar partida si ya estás en una sala', () => {
    m.quickMatch('a', 'Ana');
    expect(() => m.quickMatch('a', 'Ana')).toThrow(/Ya estás/);
    expect(() => m.quickMatch('z', '   ')).toThrow();
  });

  it('cuenta los jugadores en línea y las salas esperando', () => {
    expect(m.onlineInfo()).toEqual({ players: 0, lobbies: 0 });
    const a = m.quickMatch('a', 'Ana');
    m.quickMatch('b', 'Beto');
    m.create('p', 'Privado'); // no cuenta
    expect(m.onlineInfo()).toEqual({ players: 2, lobbies: 1 });
    a.start('a');
    expect(m.onlineInfo()).toEqual({ players: 2, lobbies: 0 });
    m.leave('a');
    m.leave('b');
    expect(m.onlineInfo()).toEqual({ players: 0, lobbies: 0 });
  });

  it('la partida empieza cuando todos están listos (mínimo 2 jugadores)', () => {
    const room = m.quickMatch('a', 'Ana');
    room.setReady('a', true);
    expect(room.phase).toBe('lobby'); // solo con 1 jugador no arranca
    m.join(room.code, 'b', 'Beto');
    expect(room.phase).toBe('lobby'); // Beto aún no confirmó
    room.setReady('b', true);
    expect(room.phase).toBe('countdown');
    vi.advanceTimersByTime(3000);
    expect(room.phase).toBe('playing');
  });

  it('si alguien no confirma, arranca sola a los 30 s con 2 o más jugadores', () => {
    const room = m.quickMatch('a', 'Ana');
    expect(room.toPublic().autoStartInMs).toBeNull(); // 1 jugador: sin temporizador
    m.join(room.code, 'b', 'Beto');
    expect(room.toPublic().autoStartInMs).toBe(30_000);
    vi.advanceTimersByTime(29_999);
    expect(room.phase).toBe('lobby');
    vi.advanceTimersByTime(1);
    expect(room.phase).toBe('countdown');
    expect(room.toPublic().autoStartInMs).toBeNull();
  });

  it('el temporizador se cancela si te quedas solo', () => {
    const room = m.quickMatch('a', 'Ana');
    m.join(room.code, 'b', 'Beto');
    m.leave('b');
    expect(room.toPublic().autoStartInMs).toBeNull();
    vi.advanceTimersByTime(60_000);
    expect(room.phase).toBe('lobby');
  });

  it('si el único que no estaba listo se va, la sala arranca', () => {
    const room = m.quickMatch('a', 'Ana');
    m.join(room.code, 'b', 'Beto');
    m.join(room.code, 'c', 'Carla');
    room.setReady('a', true);
    room.setReady('b', true);
    expect(room.phase).toBe('lobby');
    m.leave('c');
    expect(room.phase).toBe('countdown');
  });

  it('cambiar los ajustes hace que todos vuelvan a confirmar', () => {
    const room = m.quickMatch('a', 'Ana');
    m.join(room.code, 'b', 'Beto');
    m.join(room.code, 'c', 'Carla');
    room.setReady('a', true);
    room.setReady('b', true);
    room.setSettings('a', { mode: 'time' });
    expect([...room.players.values()].some((p) => p.ready)).toBe(false);
    expect(room.phase).toBe('lobby');
  });

  it('se puede quitar el "listo"', () => {
    const room = m.quickMatch('a', 'Ana');
    m.join(room.code, 'b', 'Beto');
    m.join(room.code, 'c', 'Carla');
    room.setReady('a', true);
    room.setReady('a', false);
    expect(room.players.get('a').ready).toBe(false);
  });

  it('"listo" solo funciona en salas públicas y en el lobby', () => {
    const priv = m.create('p', 'Priv');
    expect(() => priv.setReady('p', true)).toThrow(/públicas/);
    expect(() => priv.setReady('zzz', true)).toThrow();
    const room = m.quickMatch('a', 'Ana');
    m.join(room.code, 'b', 'Beto');
    room.start('a');
    expect(() => room.setReady('a', true)).toThrow();
  });

  it('el anfitrión necesita 2 jugadores para iniciar una sala pública, pero no una privada', () => {
    const pub = m.quickMatch('a', 'Ana');
    expect(() => pub.start('a')).toThrow(/al menos 2/);
    m.join(pub.code, 'b', 'Beto');
    expect(() => pub.start('a')).not.toThrow();
    const priv = m.create('p', 'Priv');
    expect(() => priv.start('p')).not.toThrow();
  });

  it('las salas privadas no tienen temporizador ni arranque automático', () => {
    const priv = m.create('p', 'Priv');
    m.join(priv.code, 'q', 'Otro');
    expect(priv.toPublic()).toMatchObject({ public: false, autoStartInMs: null });
    vi.advanceTimersByTime(120_000);
    expect(priv.phase).toBe('lobby');
  });

  it('tras la partida vuelve al lobby y todos deben confirmar la revancha', () => {
    const room = m.quickMatch('a', 'Ana');
    m.join(room.code, 'b', 'Beto');
    room.setReady('a', true);
    room.setReady('b', true);
    vi.advanceTimersByTime(3000);
    room.finish();
    room.backToLobby('a');
    expect(room.phase).toBe('lobby');
    expect([...room.players.values()].every((p) => p.ready === false)).toBe(true);
    expect(room.toPublic().autoStartInMs).toBe(30_000);
  });

  it('el estado público muestra quién está listo', () => {
    const room = m.quickMatch('a', 'Ana');
    m.join(room.code, 'b', 'Beto');
    room.setReady('b', true);
    expect(room.toPublic().players.map((p) => [p.name, p.ready])).toEqual([['Ana', false], ['Beto', true]]);
    expect(room.toPublic().public).toBe(true);
  });
});

describe('Marcador de la sala', () => {
  let room, clock;
  const typeAll = (id) => room.progress(id, { pos: room.text.length, errors: 0, keystrokes: room.text.length });
  const playRound = (finishOrder) => {
    room.start('a');
    vi.advanceTimersByTime(3000);
    clock += 60_000;
    vi.advanceTimersByTime(60_000);
    finishOrder.forEach((id, i) => {
      clock += 2000 * (i + 1);
      typeAll(id);
    });
    if (room.phase === 'playing') room.finish();
  };

  beforeEach(() => {
    vi.useFakeTimers();
    clock = 0;
    room = new Room('SCOR', { now: () => clock });
    ['a', 'b', 'c', 'd'].forEach((id, i) => room.addPlayer(id, ['Ana', 'Beto', 'Carla', 'Dani'][i]));
  });
  afterEach(() => {
    room.dispose();
    vi.useRealTimers();
  });

  it('reparte puntos por puesto: 10, 7, 5, 4', () => {
    playRound(['c', 'a', 'd', 'b']);
    expect(room.results.map((r) => [r.name, r.rank, r.points, r.score])).toEqual([
      ['Carla', 1, 10, 10],
      ['Ana', 2, 7, 7],
      ['Dani', 3, 5, 5],
      ['Beto', 4, 4, 4],
    ]);
  });

  it('los puntos se acumulan partida tras partida', () => {
    playRound(['c', 'a', 'd', 'b']);
    room.backToLobby('a');
    playRound(['a', 'c', 'b', 'd']);
    const byName = Object.fromEntries(room.results.map((r) => [r.name, r]));
    expect(byName.Ana).toMatchObject({ rank: 1, points: 10, score: 17 }); // 7 + 10
    expect(byName.Carla).toMatchObject({ rank: 2, points: 7, score: 17 }); // 10 + 7
    expect(byName.Beto).toMatchObject({ rank: 3, points: 5, score: 9 }); // 4 + 5
    expect(room.round).toBe(2);
  });

  it('el marcador ordena por puntos, luego por victorias y luego por nombre', () => {
    playRound(['c', 'a', 'd', 'b']);
    room.backToLobby('a');
    playRound(['a', 'c', 'b', 'd']);
    const st = room.toPublic().standings;
    expect(st.map((s) => [s.name, s.score, s.wins, s.rounds])).toEqual([
      ['Ana', 17, 1, 2], // empatada con Carla: gana por orden de nombre (ambas con 1 victoria)
      ['Carla', 17, 1, 2],
      ['Beto', 9, 0, 2], // empatado con Dani (9) y sin victorias: gana por orden de nombre
      ['Dani', 9, 0, 2],
    ]);
  });

  it('puntos a quien no terminó en modo Tiempo, según su puesto', () => {
    room.setSettings('a', { mode: 'time', duration: 30 });
    room.start('a');
    vi.advanceTimersByTime(3000);
    clock += 10_000;
    room.progress('a', { pos: 100, errors: 0, keystrokes: 100 });
    room.progress('b', { pos: 150, errors: 0, keystrokes: 150 });
    clock += 20_000;
    vi.advanceTimersByTime(30_000); // se agota el reloj de 30 s
    expect(room.phase).toBe('results');
    expect(room.results.map((r) => [r.name, r.points])).toEqual([['Beto', 10], ['Ana', 7], ['Carla', 5], ['Dani', 4]]);
  });

  it('del 7.º puesto en adelante se suma 1', () => {
    ['e', 'f', 'g', 'h'].forEach((id, i) => room.addPlayer(id, ['Eva', 'Fer', 'Gus', 'Hugo'][i]));
    playRound(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
    expect(room.results.map((r) => r.points)).toEqual([10, 7, 5, 4, 3, 2, 1, 1]);
  });

  it('quien se va se lleva su marcador; quien entra después empieza en 0', () => {
    playRound(['a', 'b', 'c', 'd']);
    room.removePlayer('a');
    expect(room.toPublic().standings.map((s) => s.name)).toEqual(['Beto', 'Carla', 'Dani']);
    room.backToLobby('b');
    room.addPlayer('z', 'Zoe');
    const zoe = room.toPublic().standings.find((s) => s.name === 'Zoe');
    expect(zoe).toMatchObject({ score: 0, wins: 0, rounds: 0 });
  });

  it('el estado público trae la ronda, el marcador y los puntos de cada fila', () => {
    expect(room.toPublic()).toMatchObject({ round: 0 });
    expect(room.toPublic().standings.every((s) => s.score === 0)).toBe(true);
    playRound(['a', 'b', 'c', 'd']);
    const pub = room.toPublic();
    expect(pub.round).toBe(1);
    expect(pub.results[0]).toMatchObject({ name: 'Ana', points: 10, score: 10 });
    expect(pub.standings[0]).toMatchObject({ name: 'Ana', score: 10, wins: 1, rounds: 1 });
  });

  it('el marcador sobrevive al volver al lobby y a las revanchas', () => {
    playRound(['a', 'b', 'c', 'd']);
    room.backToLobby('a');
    expect(room.toPublic().standings[0]).toMatchObject({ name: 'Ana', score: 10 });
    expect(room.round).toBe(1);
  });

  it('una sala nueva empieza sin puntos', () => {
    const other = new Room('NEW1', { now: () => clock });
    other.addPlayer('x', 'Xavi');
    expect(other.toPublic()).toMatchObject({ round: 0 });
    expect(other.toPublic().standings[0].score).toBe(0);
    other.dispose();
  });
});

describe('Variedad de textos en la sala', () => {
  let room;
  beforeEach(() => {
    vi.useFakeTimers();
    room = new Room('VARI');
    room.addPlayer('a', 'Ana');
    room.addPlayer('b', 'Beto');
    room.setSettings('a', { level: 'avanzado' });
  });
  afterEach(() => {
    room.dispose();
    vi.useRealTimers();
  });

  const rotationOf = (text) => {
    const base = TEXTS.es.avanzado.find((t) => `${t} ${t}`.includes(text) && t.length === text.length);
    return base ?? null;
  };

  it('el texto de la partida es una rotación de un texto del banco (empieza en un punto al azar)', () => {
    for (let i = 0; i < 6; i += 1) {
      room.start('a');
      expect(rotationOf(room.text)).not.toBeNull();
      vi.advanceTimersByTime(3000);
      room.finish();
      room.backToLobby('a');
    }
  });

  it('todos los jugadores reciben el mismo texto rotado', () => {
    room.start('a');
    const pub = room.toPublic();
    expect(pub.text).toBe(room.text);
    expect(rotationOf(pub.text)).not.toBeNull();
  });

  it('no repite el texto de la partida anterior', () => {
    let previous = null;
    for (let i = 0; i < 12; i += 1) {
      room.start('a');
      const base = rotationOf(room.text);
      expect(base).not.toBe(previous);
      previous = base;
      vi.advanceTimersByTime(3000);
      room.finish();
      room.backToLobby('a');
    }
  });

  it('las frases doradas se calculan sobre el texto que realmente se escribe', () => {
    room.start('a');
    expect(room.gold.length).toBeGreaterThan(0);
    for (const [s, e] of room.gold) expect(room.text.slice(s, e).split(' ')).toHaveLength(5);
  });

  it('en modo Tiempo también se rota el primer texto y se alcanza el largo pedido', () => {
    room.setSettings('a', { mode: 'time', duration: 120 });
    room.start('a');
    expect(room.text.length).toBeGreaterThanOrEqual(120 * 12);
    expect(room.lastBase).toBeTruthy();
  });
});

describe('Ficha del texto antes de la cuenta regresiva', () => {
  let room, events;
  beforeEach(() => {
    vi.useFakeTimers();
    events = [];
    room = new Room('INTR', { timing: { introMs: 5000, countdownMs: 3000 }, onEvent: (t, p) => events.push([t, p]) });
    room.addPlayer('a', 'Ana');
    room.addPlayer('b', 'Beto');
    room.setSettings('a', { level: 'avanzado' });
  });
  afterEach(() => {
    room.dispose();
    vi.useRealTimers();
  });

  it('start() abre la ficha: fase intro, con datos del texto y sin revelar el texto', () => {
    room.start('a');
    const pub = room.toPublic();
    expect(pub.phase).toBe('intro');
    expect(pub.introMs).toBe(5000);
    expect(pub.text).toBeNull();
    expect(pub.gold).toEqual([]);
    expect(pub.info).toMatchObject({ lang: 'es', level: 'avanzado', mode: 'race', theme: expect.any(String) });
    expect(pub.info.title).toBeTruthy();
    expect(pub.info.author).toBeTruthy();
    expect(pub.info.words).toBeGreaterThan(150);
    expect(pub.info.minutes).toBeGreaterThan(3);
  });

  it('después de 5 s pasa a la cuenta regresiva (ya con el texto) y luego a jugar', () => {
    room.start('a');
    vi.advanceTimersByTime(4999);
    expect(room.phase).toBe('intro');
    vi.advanceTimersByTime(1);
    expect(room.phase).toBe('countdown');
    expect(room.toPublic().text).toBe(room.text);
    vi.advanceTimersByTime(2999);
    expect(room.phase).toBe('countdown');
    vi.advanceTimersByTime(1);
    expect(room.phase).toBe('playing');
  });

  it('la ficha acompaña a la partida hasta los resultados y desaparece en el lobby', () => {
    room.start('a');
    const info = room.toPublic().info;
    vi.advanceTimersByTime(8000);
    expect(room.toPublic().info).toEqual(info);
    room.finish();
    expect(room.toPublic().info).toEqual(info);
    room.backToLobby('a');
    expect(room.toPublic().info).toBeNull();
  });

  it('la ficha cuenta las frases doradas y la rotación del texto', () => {
    room.start('a');
    const { info } = room.toPublic();
    expect(info.goldCount).toBe(room.gold.length);
    expect(typeof info.rotated).toBe('boolean');
    expect(room.text.startsWith(info.startPreview)).toBe(true);
  });

  it('con los poderes desactivados no hay frases doradas en la ficha', () => {
    room.setSettings('a', { powersEnabled: false });
    room.start('a');
    expect(room.toPublic().info.goldCount).toBe(0);
  });

  it('en modo Tiempo la ficha indica la duración elegida', () => {
    room.setSettings('a', { mode: 'time', duration: 30 });
    room.start('a');
    expect(room.toPublic().info).toMatchObject({ mode: 'time', duration: 30 });
  });

  it('nadie entra ni cambia ajustes ni inicia otra vez durante la ficha', () => {
    room.start('a');
    expect(() => room.addPlayer('z', 'Tarde')).toThrow(/en curso/);
    expect(() => room.setSettings('a', { mode: 'time' })).toThrow();
    expect(() => room.start('a')).toThrow();
    expect(() => room.backToLobby('a')).toThrow();
  });

  it('si todos se van durante la ficha, no queda ningún temporizador pendiente', () => {
    room.start('a');
    room.removePlayer('a');
    room.removePlayer('b');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('sin ficha (introMs = 0) pasa directo a la cuenta regresiva, como antes', () => {
    const quick = new Room('QUIC', { timing: { introMs: 0 } });
    quick.addPlayer('a', 'Ana');
    quick.start('a');
    expect(quick.phase).toBe('countdown');
    expect(quick.toPublic().text).toBeTruthy();
    expect(quick.toPublic().info).toBeTruthy();
    quick.dispose();
  });

  it('una sala pública también muestra la ficha cuando todos están listos', () => {
    const m = new RoomManager({ timing: { introMs: 5000 } });
    const pub = m.quickMatch('a', 'Ana');
    m.join(pub.code, 'b', 'Beto');
    pub.setReady('a', true);
    pub.setReady('b', true);
    expect(pub.phase).toBe('intro');
    m.dispose();
  });

  it('el estado de la sala trae el tiempo de ficha para que el cliente pueda mostrar la barra', () => {
    const m = new RoomManager({ timing: { introMs: 4000 } });
    expect(m.create('a', 'Ana').toPublic().introMs).toBe(4000);
    m.dispose();
  });
});

describe('Categorías de texto en la sala', () => {
  let room;
  beforeEach(() => {
    vi.useFakeTimers();
    room = new Room('CATE');
    room.addPlayer('a', 'Ana');
    room.addPlayer('b', 'Beto');
  });
  afterEach(() => {
    room.dispose();
    vi.useRealTimers();
  });

  it('por omisión no hay categorías elegidas: salen todas, al azar', () => {
    expect(room.settings.themes).toEqual([]);
    expect(room.toPublic().settings.themes).toEqual([]);
  });

  it('los ajustes de una sala no comparten la lista con los de por omisión', () => {
    room.setSettings('a', { themes: ['terror'] });
    const other = new Room('OTRA');
    expect(other.settings.themes).toEqual([]);
    other.dispose();
  });

  it('solo el anfitrión cambia las categorías', () => {
    expect(() => room.setSettings('b', { themes: ['terror'] })).toThrow(/anfitrión/);
    room.setSettings('a', { themes: ['terror', 'drift'] });
    expect(room.settings.themes).toEqual(['terror', 'drift']);
  });

  it('los textos de la partida salen de la categoría elegida, partida tras partida', () => {
    for (const [themes, level] of [[['terror'], 'intermedio'], [['drift'], 'avanzado'], [['trabalenguas'], 'principiante']]) {
      room.setSettings('a', { themes, level });
      for (let i = 0; i < 4; i += 1) {
        room.start('a');
        expect(room.toPublic().info.theme, `${themes}/${level}`).toBe(themes[0]);
        expect(room.toPublic().info.themeFallback).toBe(false);
        vi.advanceTimersByTime(3000);
        room.finish();
        room.backToLobby('a');
      }
    }
  });

  it('con varias categorías elegidas, las partidas salen de cualquiera de ellas y de ninguna otra', () => {
    room.setSettings('a', { themes: ['terror', 'dbz'], level: 'intermedio' });
    const seen = new Set();
    for (let i = 0; i < 24; i += 1) {
      room.start('a');
      seen.add(room.toPublic().info.theme);
      vi.advanceTimersByTime(3000);
      room.finish();
      room.backToLobby('a');
    }
    expect([...seen].sort()).toEqual(['dbz', 'terror']);
  });

  it('con categorías sin textos en ese idioma, elige al azar y la ficha lo indica', () => {
    room.setSettings('a', { lang: 'en', themes: ['terror'] });
    room.start('a');
    expect(room.toPublic().info.themeFallback).toBe(true);
    expect(room.text).toBeTruthy();
  });

  it('en modo Tiempo el texto largo sale de la categoría', () => {
    room.setSettings('a', { themes: ['guinness'], mode: 'time', duration: 120 });
    room.start('a');
    expect(room.text.length).toBeGreaterThanOrEqual(120 * 12);
    expect(room.toPublic().info.theme).toBe('guinness');
  });

  it('cambiar las categorías en una sala pública hace que todos confirmen de nuevo', () => {
    const m = new RoomManager();
    const pub = m.quickMatch('a', 'Ana');
    m.join(pub.code, 'b', 'Beto');
    m.join(pub.code, 'c', 'Carla');
    pub.setReady('a', true);
    pub.setReady('b', true);
    pub.setSettings('a', { themes: ['dbz'] });
    expect([...pub.players.values()].some((p) => p.ready)).toBe(false);
    m.dispose();
  });

  it('se crea la sala con las categorías guardadas del anfitrión', () => {
    const m = new RoomManager();
    expect(m.create('a', 'Ana', { themes: ['drift', 'terror'] }).settings.themes).toEqual(['terror', 'drift']);
    expect(m.create('b', 'Beto', { themes: ['cocina'] }).settings.themes).toEqual([]); // inválidas: quedan las de por omisión
    m.dispose();
  });
});
