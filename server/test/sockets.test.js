import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { io as connect } from 'socket.io-client';
import { createGameServer } from '../src/app.js';

let server, port, clients;

const open = async () => {
  const c = connect(`http://localhost:${port}`, { transports: ['websocket'], forceNew: true });
  await new Promise((resolve) => c.on('connect', resolve));
  clients.push(c);
  return c;
};
const call = (c, event, payload) => new Promise((resolve) => c.emit(event, payload, resolve));
const waitFor = (c, event, pred = () => true) =>
  new Promise((resolve) => {
    const h = (data) => {
      if (pred(data)) {
        c.off(event, h);
        resolve(data);
      }
    };
    c.on(event, h);
  });

beforeEach(async () => {
  clients = [];
  server = createGameServer({ timing: { introMs: 0 } }); // sin ficha para que las pruebas sean rápidas
  port = await server.listen(0);
});
afterEach(async () => {
  clients.forEach((c) => c.close());
  await server.close();
});

describe('servidor', () => {
  it('responde /health y acepta conexiones por socket', async () => {
    const res = await fetch(`http://localhost:${port}/health`);
    expect(await res.json()).toEqual({ ok: true });
    const c = await open();
    expect(c.connected).toBe(true);
  });

  it('crear y unirse a una sala, y ver a los demás en tiempo real', async () => {
    const host = await open();
    const guest = await open();
    const created = await call(host, 'room:create', { name: 'Ana' });
    expect(created.ok).toBe(true);
    const code = created.state.code;

    const updated = waitFor(host, 'room:state', (s) => s.players.length === 2);
    const joined = await call(guest, 'room:join', { code: code.toLowerCase(), name: 'Beto' });
    expect(joined.ok).toBe(true);
    expect((await updated).players.map((p) => p.name)).toEqual(['Ana', 'Beto']);
  });

  it('crea la sala con los ajustes recibidos', async () => {
    const c = await open();
    const res = await call(c, 'room:create', { name: 'Ana', settings: { mode: 'time', duration: 120, errorMode: 'retype' } });
    expect(res.state.settings).toMatchObject({ mode: 'time', duration: 120, errorMode: 'retype' });
  });

  it('online: dos jugadores se emparejan solos y la partida arranca al confirmar los dos', async () => {
    const a = await open();
    const b = await open();
    expect(await call(a, 'online:info', {})).toMatchObject({ ok: true, players: 0, lobbies: 0 });

    const first = await call(a, 'online:play', { name: 'Ana' });
    expect(first.ok).toBe(true);
    expect(first.state.public).toBe(true);
    const second = await call(b, 'online:play', { name: 'Beto' });
    expect(second.state.code).toBe(first.state.code);
    expect(await call(b, 'online:info', {})).toMatchObject({ players: 2, lobbies: 1 });

    const countdownA = waitFor(a, 'room:state', (s) => s.phase === 'countdown');
    const countdownB = waitFor(b, 'room:state', (s) => s.phase === 'countdown');
    expect(await call(a, 'room:ready', { ready: true })).toMatchObject({ ok: true });
    expect(await call(b, 'room:ready', { ready: true })).toMatchObject({ ok: true });
    const [sa, sb] = await Promise.all([countdownA, countdownB]);
    expect(sa.text).toBe(sb.text);
  }, 10000);

  it('online: no se puede confirmar "listo" en una sala privada', async () => {
    const c = await open();
    await call(c, 'room:create', { name: 'Ana' });
    expect(await call(c, 'room:ready', { ready: true })).toMatchObject({ ok: false, error: 'NOT_PUBLIC' });
  });

  it('devuelve errores amigables', async () => {
    const c = await open();
    expect(await call(c, 'room:join', { code: 'ZZZZ', name: 'X' })).toMatchObject({
      ok: false,
      error: 'NOT_FOUND',
    });
    expect(await call(c, 'room:join', { code: '12', name: 'X' })).toMatchObject({ ok: false, error: 'BAD_CODE' });
    expect(await call(c, 'room:create', { name: '   ' })).toMatchObject({ ok: false, error: 'BAD_NAME' });
    expect(await call(c, 'room:create', undefined)).toMatchObject({ ok: false });
    expect(await call(c, 'game:start', {})).toMatchObject({ ok: false, error: 'NOT_IN_ROOM' });
  });

  it('solo el anfitrión inicia; todos reciben el mismo texto', async () => {
    const host = await open();
    const guest = await open();
    const { state } = await call(host, 'room:create', { name: 'Ana' });
    await call(guest, 'room:join', { code: state.code, name: 'Beto' });

    expect(await call(guest, 'game:start', {})).toMatchObject({ ok: false, error: 'NOT_HOST' });
    expect(await call(host, 'room:settings', { mode: 'time', duration: 30 })).toMatchObject({ ok: true });

    const hostCountdown = waitFor(host, 'room:state', (s) => s.phase === 'countdown');
    const guestCountdown = waitFor(guest, 'room:state', (s) => s.phase === 'countdown');
    await call(host, 'game:start', {});
    const [a, b] = await Promise.all([hostCountdown, guestCountdown]);
    expect(a.text).toBeTruthy();
    expect(a.text).toBe(b.text);
    expect(a.settings.mode).toBe('time');

    const playing = await waitFor(guest, 'room:state', (s) => s.phase === 'playing');
    expect(playing.text).toBe(a.text);
  }, 10000);

  it('reenvía el progreso a los demás jugadores', async () => {
    const host = await open();
    const guest = await open();
    const { state, you } = await call(host, 'room:create', { name: 'Ana' });
    await call(guest, 'room:join', { code: state.code, name: 'Beto' });
    await call(host, 'game:start', {});
    await waitFor(guest, 'room:state', (s) => s.phase === 'playing');

    const progress = waitFor(guest, 'game:progress');
    host.emit('game:progress', { pos: 3, errors: 0, keystrokes: 3 });
    expect(await progress).toEqual({ id: you, pos: 3, errors: 0, });
  }, 10000);

  it('quita al jugador al desconectarse y traspasa el anfitrión', async () => {
    const host = await open();
    const guest = await open();
    const { state } = await call(host, 'room:create', { name: 'Ana' });
    const { you } = await call(guest, 'room:join', { code: state.code, name: 'Beto' });

    const after = waitFor(guest, 'room:state', (s) => s.players.length === 1);
    host.close();
    const s = await after;
    expect(s.hostId).toBe(you);
  });

  it('limita la frecuencia de eventos', async () => {
    const c = await open();
    const replies = await Promise.all(Array.from({ length: 20 }, () => call(c, 'room:sync', {})));
    expect(replies.some((r) => r.error === 'RATE_LIMIT')).toBe(true);
  });

  it('ficha del texto: la sala pasa por intro, cuenta regresiva y juego, y el texto solo llega con la cuenta', async () => {
    await server.close();
    server = createGameServer({ timing: { introMs: 250, countdownMs: 250 } });
    port = await server.listen(0);
    const host = await open();
    const guest = await open();
    const { state } = await call(host, 'room:create', { name: 'Ana' });
    await call(guest, 'room:join', { code: state.code, name: 'Beto' });
    await call(host, 'room:settings', { level: 'intermedio' });

    const intro = waitFor(guest, 'room:state', (s) => s.phase === 'intro');
    const countdown = waitFor(guest, 'room:state', (s) => s.phase === 'countdown');
    const playing = waitFor(guest, 'room:state', (s) => s.phase === 'playing');
    await call(host, 'game:start', {});

    const a = await intro;
    expect(a.text).toBeNull(); // todavía no se revela
    expect(a.gold).toEqual([]);
    expect(a.introMs).toBe(250);
    expect(a.info).toMatchObject({ lang: 'es', level: 'intermedio', mode: 'race' });
    expect(a.info.title).toBeTruthy();
    expect(a.info.words).toBeGreaterThan(100);

    const b = await countdown;
    expect(b.text).toBeTruthy();
    expect(b.info).toEqual(a.info); // la misma ficha en todas las fases

    const c = await playing;
    expect(c.text).toBe(b.text);
  }, 10000);

  it('ficha del texto: nadie puede entrar mientras se muestra', async () => {
    await server.close();
    server = createGameServer({ timing: { introMs: 400, countdownMs: 100 } });
    port = await server.listen(0);
    const host = await open();
    const late = await open();
    const { state } = await call(host, 'room:create', { name: 'Ana' });
    const intro = waitFor(host, 'room:state', (s) => s.phase === 'intro');
    await call(host, 'game:start', {});
    await intro;
    expect(await call(late, 'room:join', { code: state.code, name: 'Tarde' })).toMatchObject({ ok: false, error: 'IN_PROGRESS' });
  });
});
