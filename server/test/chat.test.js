import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { io as connect } from 'socket.io-client';
import { createGameServer } from '../src/app.js';
import { GlobalChat, colorFor } from '../src/chat.js';
import { PLAYER_COLORS } from '@typing/shared';

describe('GlobalChat', () => {
  let chat;
  let clock;
  beforeEach(() => {
    clock = 5000;
    chat = new GlobalChat({ now: () => clock, secret: Buffer.from('prueba') });
  });

  it('publica mensajes con nombre, color, hora y número', () => {
    const id = chat.idFor('cliente-12345678');
    const msg = chat.post(id, 'Ana', 'Hola a todos');
    expect(msg).toEqual({ id: 1, from: id, name: 'Ana', color: colorFor('Ana'), text: 'Hola a todos', at: 5000 });
    clock += 60_000;
    expect(chat.post(id, 'Ana', 'otro').at).toBe(65_000);
    expect(chat.messages.map((m) => m.id)).toEqual([1, 2]);
  });

  it('el identificador del cliente no se expone: el código es opaco y estable', () => {
    const a = chat.idFor('cliente-12345678');
    expect(a).toMatch(/^[0-9a-f]{12}$/);
    expect(a).not.toContain('cliente');
    expect(chat.idFor('cliente-12345678')).toBe(a);
    expect(chat.idFor('otro-cliente-123')).not.toBe(a);
    const other = new GlobalChat({ secret: Buffer.from('distinto') });
    expect(other.idFor('cliente-12345678')).not.toBe(a);
  });

  it('rechaza identificadores no válidos', () => {
    for (const bad of [undefined, null, 5, '', 'corto', 'x'.repeat(65), 'con espacios y %%']) {
      expect(() => chat.idFor(bad)).toThrow(/no válido/);
    }
  });

  it('limpia nombre y texto, y rechaza vacíos', () => {
    const id = chat.idFor('cliente-12345678');
    expect(chat.post(id, '  Ana   María ', '  hola \n\n  mundo\u0000 ')).toMatchObject({ name: 'Ana María', text: 'hola mundo' });
    expect(chat.post(id, 'x'.repeat(40), 'y'.repeat(500))).toMatchObject({ name: 'x'.repeat(16), text: 'y'.repeat(200) });
    expect(() => chat.post(id, 'Ana', '   ')).toThrow(/Escribe un mensaje/);
    expect(() => chat.post(id, '   ', 'hola')).toThrow(/nombre/);
    expect(() => chat.post(id, 'Ana', 42)).toThrow();
    expect(chat.messages).toHaveLength(2);
  });

  it('el HTML se guarda como texto (el cliente lo escapa)', () => {
    const id = chat.idFor('cliente-12345678');
    expect(chat.post(id, 'Ana', '<img src=x onerror=alert(1)>').text).toBe('<img src=x onerror=alert(1)>');
  });

  it('guarda solo los últimos 100 mensajes', () => {
    const id = chat.idFor('cliente-12345678');
    for (let i = 1; i <= 120; i += 1) chat.post(id, 'Ana', `m${i}`);
    expect(chat.messages).toHaveLength(100);
    expect(chat.messages[0].text).toBe('m21');
    expect(chat.messages.at(-1).id).toBe(120);
  });

  it('cada nombre tiene un color estable, sin importar mayúsculas', () => {
    expect(colorFor('Ana')).toBe(colorFor('ana'));
    expect(PLAYER_COLORS).toContain(colorFor('Luis'));
    expect(new Set(['Ana', 'Luis', 'Eva', 'Beto', 'Carla', 'Dani'].map(colorFor)).size).toBeGreaterThan(2);
  });
});

describe('chat general por socket', () => {
  let server;
  let port;
  let clients;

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
    server = createGameServer();
    port = await server.listen(0);
  });
  afterEach(async () => {
    clients.forEach((c) => c.close());
    await server.close();
  });

  it('llega a todos los conectados aunque no estén en ninguna sala, con nombre y hora', async () => {
    const a = await open();
    const b = await open(); // nadie crea ni se une a una sala
    const ja = await call(a, 'chat:join', { clientId: 'cliente-aaaaaaaa' });
    const jb = await call(b, 'chat:join', { clientId: 'cliente-bbbbbbbb' });
    expect(ja).toMatchObject({ ok: true, chat: [] });
    expect(ja.you).not.toBe(jb.you);

    const heardByB = waitFor(b, 'chat:message');
    const heardByA = waitFor(a, 'chat:message');
    expect(await call(a, 'chat:send', { name: 'Ana', text: '  Hola  a todos ' })).toMatchObject({ ok: true });
    const [mb, ma] = await Promise.all([heardByB, heardByA]);
    expect(mb).toMatchObject({ id: 1, name: 'Ana', text: 'Hola a todos', from: ja.you });
    expect(mb.at).toBeGreaterThan(Date.now() - 5000);
    expect(ma).toEqual(mb);
  });

  it('quien se conecta después recibe el historial, y reconectar conserva "lo mío"', async () => {
    const a = await open();
    const { you } = await call(a, 'chat:join', { clientId: 'cliente-aaaaaaaa' });
    await call(a, 'chat:send', { name: 'Ana', text: 'uno' });
    await call(a, 'chat:send', { name: 'Ana', text: 'dos' });

    const again = await open(); // misma persona tras recargar la página
    const joined = await call(again, 'chat:join', { clientId: 'cliente-aaaaaaaa' });
    expect(joined.you).toBe(you);
    expect(joined.chat.map((m) => m.text)).toEqual(['uno', 'dos']);
    expect(joined.chat.every((m) => m.from === joined.you)).toBe(true);
  });

  it('cuenta cuántas personas están conectadas y avisa al entrar y al salir', async () => {
    const a = await open();
    const first = await call(a, 'chat:join', { clientId: 'cliente-aaaaaaaa' });
    expect(first.online).toBe(1);

    const sawTwo = waitFor(a, 'chat:online', (n) => n === 2);
    const b = await open();
    expect((await call(b, 'chat:join', { clientId: 'cliente-bbbbbbbb' })).online).toBe(2);
    await sawTwo;

    const sawOne = waitFor(a, 'chat:online', (n) => n === 1);
    b.close();
    await sawOne;
  });

  it('no deja enviar sin unirse, ni mensajes o nombres vacíos', async () => {
    const c = await open();
    expect(await call(c, 'chat:send', { name: 'Ana', text: 'hola' })).toMatchObject({ ok: false, error: 'NOT_JOINED' });
    expect(await call(c, 'chat:join', { clientId: 'x' })).toMatchObject({ ok: false, error: 'BAD_INPUT' });
    await call(c, 'chat:join', { clientId: 'cliente-aaaaaaaa' });
    expect(await call(c, 'chat:send', { name: 'Ana', text: '   ' })).toMatchObject({ ok: false, error: 'EMPTY' });
    expect(await call(c, 'chat:send', { name: '', text: 'hola' })).toMatchObject({ ok: false, error: 'BAD_NAME' });
    expect(await call(c, 'chat:send', {})).toMatchObject({ ok: false });
  });

  it('limita la frecuencia (5 mensajes cada 5 s)', async () => {
    const c = await open();
    await call(c, 'chat:join', { clientId: 'cliente-aaaaaaaa' });
    const replies = [];
    for (let i = 0; i < 8; i += 1) replies.push(await call(c, 'chat:send', { name: 'Ana', text: `m${i}` }));
    expect(replies.filter((r) => r.ok)).toHaveLength(5);
    expect(replies.at(-1)).toMatchObject({ ok: false, error: 'RATE_LIMIT' });
  });

  it('el chat no depende de las salas: seguir al salir de una sala', async () => {
    const a = await open();
    const b = await open();
    await call(a, 'chat:join', { clientId: 'cliente-aaaaaaaa' });
    await call(b, 'chat:join', { clientId: 'cliente-bbbbbbbb' });
    await call(a, 'room:create', { name: 'Ana' }); // Ana está en una sala y Beto no
    const heard = waitFor(a, 'chat:message');
    await call(b, 'chat:send', { name: 'Beto', text: 'hola desde fuera' });
    expect((await heard).text).toBe('hola desde fuera');
  });
});
