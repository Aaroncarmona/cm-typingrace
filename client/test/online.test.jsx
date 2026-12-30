// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

vi.mock('../src/net.js', () => ({
  request: vi.fn(),
  socket: { on() {}, off() {}, emit() {}, connected: true },
}));

import { request } from '../src/net.js';
import Home from '../src/pages/Home.jsx';
import { Lobby } from '../src/pages/Room.jsx';
import { DEFAULT_SETTINGS } from '@typing/shared';

const renderHome = () =>
  render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/sala/:code" element={<p>SALA {location.pathname}</p>} />
        <Route path="/solo" element={<p>SOLO</p>} />
      </Routes>
    </MemoryRouter>,
  );

describe('Inicio: jugar online', () => {
  beforeEach(() => {
    localStorage.clear();
    request.mockReset();
  });

  it('muestra cuánta gente hay en línea', async () => {
    request.mockResolvedValue({ ok: true, players: 3, lobbies: 1 });
    renderHome();
    expect(await screen.findByText('3 jugadores en línea · 1 sala esperando')).toBeInTheDocument();
  });

  it('si no hay nadie, invita a compartir el enlace', async () => {
    request.mockResolvedValue({ ok: true, players: 0, lobbies: 0 });
    renderHome();
    expect(await screen.findByText(/Nadie en línea ahora/)).toBeInTheDocument();
  });

  it('"Jugar online" pide el nombre primero', async () => {
    request.mockResolvedValue({ players: 0, lobbies: 0 });
    renderHome();
    await userEvent.click(screen.getByRole('button', { name: /Jugar online/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/nombre/);
    expect(request).not.toHaveBeenCalledWith('online:play', expect.anything());
  });

  it('"Jugar online" envía el nombre y los últimos ajustes de sala, y entra a la sala', async () => {
    localStorage.setItem('typing:settings:room', JSON.stringify({ mode: 'time', duration: 30 }));
    request.mockImplementation(async (event) =>
      event === 'online:play' ? { ok: true, state: { code: 'ABCD' } } : { players: 0, lobbies: 0 },
    );
    renderHome();
    await userEvent.type(screen.getByPlaceholderText('Ej. Luis'), 'Ana');
    await userEvent.click(screen.getByRole('button', { name: /Jugar online/ }));
    await waitFor(() => expect(screen.getByText(/SALA/)).toBeInTheDocument());
    const call = request.mock.calls.find(([e]) => e === 'online:play');
    expect(call[1].name).toBe('Ana');
    expect(call[1].settings).toMatchObject({ mode: 'time', duration: 30 });
    expect(localStorage.getItem('typing:name')).toBe('Ana');
  });

  it('muestra el error del servidor si no se puede entrar', async () => {
    request.mockImplementation(async (event) => {
      if (event === 'online:play') throw new Error('Ya estás en una sala.');
      return { players: 0, lobbies: 0 };
    });
    renderHome();
    await userEvent.type(screen.getByPlaceholderText('Ej. Luis'), 'Ana');
    await userEvent.click(screen.getByRole('button', { name: /Jugar online/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Ya estás en una sala.');
  });
});

const player = (id, name, extra = {}) => ({ id, name, color: '#e5484d', pos: 0, errors: 0, finished: false, power: null, ready: false, ...extra });
const room = (extra = {}) => ({
  code: 'ABCD',
  hostId: 'a',
  public: true,
  autoStartInMs: null,
  phase: 'lobby',
  settings: { ...DEFAULT_SETTINGS },
  players: [player('a', 'Ana'), player('b', 'Beto')],
  ...extra,
});

describe('Sala pública: listo y arranque automático', () => {
  beforeEach(() => {
    request.mockReset();
    request.mockResolvedValue({ ok: true });
  });
  afterEach(() => vi.useRealTimers());

  it('con un solo jugador pide invitar a alguien', () => {
    render(<Lobby room={room({ players: [player('a', 'Ana')] })} me="a" isHost />);
    expect(screen.getByTestId('auto-start')).toHaveTextContent(/Esperando más jugadores/);
    expect(screen.getByRole('button', { name: 'Iniciar ahora' })).toBeDisabled();
    expect(screen.getByText('Pública', { exact: false })).toBeInTheDocument();
  });

  it('el botón "Estoy listo" confirma y se puede cancelar', async () => {
    const { rerender } = render(<Lobby room={room()} me="b" isHost={false} />);
    await userEvent.click(screen.getByRole('button', { name: 'Estoy listo' }));
    expect(request).toHaveBeenCalledWith('room:ready', { ready: true });

    rerender(<Lobby room={room({ players: [player('a', 'Ana'), player('b', 'Beto', { ready: true })] })} me="b" isHost={false} />);
    const btn = screen.getByRole('button', { name: /Estás listo/ });
    expect(btn).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(btn);
    expect(request).toHaveBeenLastCalledWith('room:ready', { ready: false });
  });

  it('cada jugador muestra si está listo', () => {
    render(<Lobby room={room({ players: [player('a', 'Ana', { ready: true }), player('b', 'Beto')] })} me="b" isHost={false} />);
    expect(screen.getByText('✓ Listo')).toBeInTheDocument();
    expect(screen.getByText('Esperando')).toBeInTheDocument();
  });

  it('los invitados no ven "Iniciar ahora"; el anfitrión sí', () => {
    const { rerender } = render(<Lobby room={room()} me="b" isHost={false} />);
    expect(screen.queryByRole('button', { name: 'Iniciar ahora' })).not.toBeInTheDocument();
    rerender(<Lobby room={room()} me="a" isHost />);
    expect(screen.getByRole('button', { name: 'Iniciar ahora' })).toBeEnabled();
  });

  it('cuenta atrás del arranque automático', () => {
    vi.useFakeTimers();
    render(<Lobby room={room({ autoStartInMs: 30_000 })} me="b" isHost={false} />);
    expect(screen.getByTestId('auto-start')).toHaveTextContent('La partida empieza en 30 s');
    act(() => vi.advanceTimersByTime(10_000));
    expect(screen.getByTestId('auto-start')).toHaveTextContent('La partida empieza en 20 s');
  });

  it('la sala privada mantiene el flujo de siempre, sin "listo"', () => {
    render(<Lobby room={room({ public: false })} me="a" isHost />);
    expect(screen.queryByRole('button', { name: 'Estoy listo' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Iniciar partida' })).toBeInTheDocument();
    expect(screen.queryByText('Esperando')).not.toBeInTheDocument();
  });
});
