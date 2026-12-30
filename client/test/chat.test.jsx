// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, act, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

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
import ChatDock, { ChatPanel } from '../src/components/Chat.jsx';
import { clientId, getChat, resetChat, sendChat, setChatOpen, startChat, unreadCount } from '../src/chat/store.js';
import App from '../src/App.jsx';

const msg = (id, from, name, text, extra = {}) => ({ id, from, name, color: '#3e63dd', text, at: new Date(2026, 0, 5, 14, 30 + id).getTime(), ...extra });
const clock = (m) => new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

describe('ChatPanel', () => {
  const messages = [
    msg(1, 'b', 'Beto', 'Hola'),
    msg(2, 'b', 'Beto', '¿Listos?'),
    msg(3, 'me', 'Ana', 'Sí, vamos'),
    msg(4, 'c', 'Carla', 'Yo también'),
  ];

  it('tus mensajes van a la derecha y los de los demás a la izquierda', () => {
    render(<ChatPanel messages={messages} me="me" onSend={() => {}} />);
    const rows = within(screen.getByRole('log')).getAllByRole('listitem');
    expect(rows.map((r) => (r.classList.contains('mine') ? 'mine' : 'theirs'))).toEqual(['theirs', 'theirs', 'mine', 'theirs']);
  });

  it('el nombre aparece arriba solo cuando escribe otra persona, una vez por grupo', () => {
    render(<ChatPanel messages={messages} me="me" onSend={() => {}} />);
    expect(screen.getAllByText('Beto')).toHaveLength(1); // dos mensajes seguidos de Beto, un solo nombre
    expect(screen.getAllByText('Carla')).toHaveLength(1);
    const rows = within(screen.getByRole('log')).getAllByRole('listitem');
    expect(rows[0].querySelector('.bubble-name')).toHaveTextContent('Beto');
    expect(rows[1].querySelector('.bubble-name')).toBeNull();
    expect(rows[3].querySelector('.bubble-name')).toHaveTextContent('Carla');
  });

  it('tus mensajes nunca llevan nombre, ni "Tú"', () => {
    render(<ChatPanel messages={messages} me="me" onSend={() => {}} />);
    const mine = within(screen.getByRole('log')).getAllByRole('listitem')[2];
    expect(mine.querySelector('.bubble-name')).toBeNull();
    expect(mine).not.toHaveTextContent('Ana');
    expect(mine).not.toHaveTextContent('Tú');
  });

  it('el nombre vuelve a salir si otra persona habla en medio y luego regresa la primera', () => {
    const talk = [msg(1, 'b', 'Beto', 'a'), msg(2, 'me', 'Ana', 'b'), msg(3, 'b', 'Beto', 'c'), msg(4, 'b', 'Beto', 'd')];
    render(<ChatPanel messages={talk} me="me" onSend={() => {}} />);
    expect(screen.getAllByText('Beto')).toHaveLength(2);
  });

  it('cada mensaje muestra la hora dentro de la burbuja', () => {
    render(<ChatPanel messages={messages} me="me" onSend={() => {}} />);
    const rows = within(screen.getByRole('log')).getAllByRole('listitem');
    messages.forEach((m, i) => {
      const time = rows[i].querySelector('.bubble time');
      expect(time).toHaveTextContent(clock(m));
      expect(time).toHaveAttribute('dateTime', new Date(m.at).toISOString());
    });
  });

  it('el nombre lleva el color de quien escribe', () => {
    render(<ChatPanel messages={[msg(1, 'b', 'Beto', 'hola', { color: 'rgb(229, 72, 77)' })]} me="me" onSend={() => {}} />);
    expect(screen.getByText('Beto')).toHaveStyle({ color: 'rgb(229, 72, 77)' });
  });

  it('el HTML se muestra como texto, no se interpreta', () => {
    render(<ChatPanel messages={[msg(1, 'b', 'Beto', '<img src=x onerror=alert(1)>')]} me="me" onSend={() => {}} />);
    expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeInTheDocument();
    expect(document.querySelector('img')).toBeNull();
  });

  it('avisa cuando todavía no hay mensajes', () => {
    render(<ChatPanel messages={[]} me="me" onSend={() => {}} />);
    expect(screen.getByText(/Nadie ha escrito/)).toBeInTheDocument();
  });

  it('envía con Enter, limpia el campo y no envía vacíos', async () => {
    const user = userEvent.setup();
    const onSend = vi.fn().mockResolvedValue();
    render(<ChatPanel messages={[]} me="me" onSend={onSend} />);
    const input = screen.getByLabelText('Escribe un mensaje');
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled();

    await user.type(input, '   {Enter}');
    expect(onSend).not.toHaveBeenCalled();
    await user.type(input, '  Hola equipo {Enter}');
    expect(onSend).toHaveBeenCalledWith('Hola equipo');
    expect(input).toHaveValue('');
    expect(input).toHaveAttribute('maxlength', '200');
  });

  it('si el envío falla, muestra el error y conserva el texto', async () => {
    const user = userEvent.setup();
    const onSend = vi.fn().mockRejectedValue(new Error('Vas demasiado rápido.'));
    render(<ChatPanel messages={[]} me="me" onSend={onSend} />);
    await user.type(screen.getByLabelText('Escribe un mensaje'), 'hola{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('Vas demasiado rápido.');
    expect(screen.getByLabelText('Escribe un mensaje')).toHaveValue('hola');
  });
});

describe('chat general (global)', () => {
  const joinReply = (extra = {}) => ({ ok: true, you: 'yo', chat: [], online: 1, ...extra });

  beforeEach(() => {
    localStorage.clear();
    net.__clear();
    resetChat();
    net.request.mockReset();
    net.request.mockImplementation(async (event) => (event === 'chat:join' ? joinReply() : { ok: true }));
  });

  const start = async () => {
    startChat();
    await waitFor(() => expect(getChat().me).toBe('yo'));
  };

  it('al arrancar se une con un identificador propio que se conserva', async () => {
    await start();
    const [, payload] = net.request.mock.calls.find(([e]) => e === 'chat:join');
    expect(payload.clientId).toMatch(/^[\w-]{8,64}$/);
    expect(clientId()).toBe(payload.clientId);
    expect(localStorage.getItem('typing:clientId')).toBe(payload.clientId);
  });

  it('carga el historial y cuántas personas hay conectadas', async () => {
    net.request.mockImplementation(async () => joinReply({ chat: [msg(1, 'b', 'Beto', 'hola')], online: 3 }));
    await start();
    expect(getChat().messages.map((m) => m.text)).toEqual(['hola']);
    expect(getChat().online).toBe(3);
  });

  it('el botón siempre está disponible y muestra la gente en línea', async () => {
    net.request.mockImplementation(async () => joinReply({ online: 4 }));
    render(<ChatDock />);
    await start();
    expect(await screen.findByText('4 en línea')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Chat/ })).toBeInTheDocument();
  });

  it('cuenta solo los mensajes nuevos de otros mientras está cerrado y se borra al abrir', async () => {
    render(<ChatDock />);
    await start();
    act(() => {
      net.__emit('chat:message', msg(1, 'b', 'Beto', 'uno'));
      net.__emit('chat:message', msg(2, 'yo', 'Ana', 'mío'));
      net.__emit('chat:message', msg(3, 'c', 'Carla', 'dos'));
    });
    expect(await screen.findByLabelText('2 mensajes nuevos')).toBeInTheDocument();
    expect(unreadCount(getChat())).toBe(2);

    act(() => setChatOpen(true));
    expect(unreadCount(getChat())).toBe(0);
    act(() => net.__emit('chat:message', msg(4, 'b', 'Beto', 'tres'))); // abierto: se lee al instante
    expect(unreadCount(getChat())).toBe(0);
    act(() => setChatOpen(false));
    expect(screen.queryByLabelText(/mensajes nuevos/)).not.toBeInTheDocument();
  });

  it('muestra 9+ cuando hay muchos sin leer', async () => {
    render(<ChatDock />);
    await start();
    act(() => {
      for (let i = 1; i <= 12; i += 1) net.__emit('chat:message', msg(i, 'b', 'Beto', `m${i}`));
    });
    expect(await screen.findByText('9+')).toBeInTheDocument();
  });

  it('no duplica un mensaje que llega dos veces', async () => {
    await start();
    act(() => {
      net.__emit('chat:message', msg(1, 'b', 'Beto', 'hola'));
      net.__emit('chat:message', msg(1, 'b', 'Beto', 'hola'));
    });
    expect(getChat().messages).toHaveLength(1);
  });

  it('actualiza el contador de conectados en vivo', async () => {
    await start();
    act(() => net.__emit('chat:online', 5));
    expect(getChat().online).toBe(5);
  });

  it('al reconectar vuelve a unirse y recupera el historial', async () => {
    await start();
    net.request.mockImplementation(async () => joinReply({ chat: [msg(9, 'b', 'Beto', 'mientras no estabas')], online: 2 }));
    act(() => net.__emit('connect'));
    await waitFor(() => expect(getChat().messages.map((m) => m.text)).toEqual(['mientras no estabas']));
  });

  it('el panel abierto muestra el chat con nombre, hora y mis burbujas a la derecha', async () => {
    localStorage.setItem('typing:name', 'Ana');
    net.request.mockImplementation(async () =>
      joinReply({ chat: [msg(1, 'b', 'Beto', 'Hola Ana'), msg(2, 'yo', 'Ana', 'Hola Beto')], online: 2 }),
    );
    render(<ChatDock />);
    await start();
    act(() => setChatOpen(true));
    const dialog = screen.getByRole('region', { name: 'Chat general' });
    expect(within(dialog).getByText('👥 2 en línea')).toBeInTheDocument();
    const rows = within(dialog).getAllByRole('listitem');
    expect(rows[0]).toHaveClass('theirs');
    expect(rows[0]).toHaveTextContent('Beto');
    expect(rows[0]).toHaveTextContent(clock(msg(1)));
    expect(rows[1]).toHaveClass('mine');
    expect(rows[1].querySelector('.bubble-name')).toBeNull();
  });

  it('sin nombre guardado pide el nombre antes de dejar escribir', async () => {
    const user = userEvent.setup();
    render(<ChatDock />);
    await start();
    act(() => setChatOpen(true));
    expect(screen.queryByLabelText('Escribe un mensaje')).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Tu nombre'), 'Luis');
    await user.click(screen.getByRole('button', { name: 'Entrar al chat' }));
    expect(localStorage.getItem('typing:name')).toBe('Luis');
    expect(screen.getByLabelText('Escribe un mensaje')).toBeInTheDocument();
  });

  it('enviar manda el texto con el nombre guardado', async () => {
    localStorage.setItem('typing:name', ' Ana ');
    await sendChat('hola');
    expect(net.request).toHaveBeenCalledWith('chat:send', { text: 'hola', name: 'Ana' });
  });

  it('enviar sin nombre falla con un aviso claro', async () => {
    await expect(sendChat('hola')).rejects.toThrow(/nombre/);
    expect(net.request).not.toHaveBeenCalledWith('chat:send', expect.anything());
  });

  it('el botón de chat aparece en todas las pantallas (inicio, práctica y sala)', async () => {
    const { unmount } = render(<MemoryRouter initialEntries={['/']}><App /></MemoryRouter>);
    expect(await screen.findByRole('button', { name: /Chat/ })).toBeInTheDocument();
    unmount();
    render(<MemoryRouter initialEntries={['/solo']}><App /></MemoryRouter>);
    expect(await screen.findByRole('button', { name: /Chat/ })).toBeInTheDocument();
  });
});
