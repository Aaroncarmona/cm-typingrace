// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, within, act, renderHook } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useCountUp } from '../src/hooks/useCountUp.js';
import { Leaderboard, Podium, ResultsScreen } from '../src/components/Results.jsx';

vi.mock('../src/net.js', () => ({ request: vi.fn(), socket: { on() {}, off() {}, emit() {}, connected: true } }));
import { Lobby } from '../src/pages/Room.jsx';
import { DEFAULT_SETTINGS } from '@typing/shared';

const row = (id, name, rank, points, extra = {}) => ({
  id, name, color: '#3e63dd', rank, points, score: points, wpm: 40 + rank, accuracy: 95, pos: 100, total: 100, finished: true, timeMs: 1000, ...extra,
});
const results = [row('a', 'Ana', 1, 10), row('b', 'Beto', 2, 7), row('c', 'Carla', 3, 5), row('d', 'Dani', 4, 4)];
const standings = (rows) => rows.map((r) => ({ id: r.id, name: r.name, color: r.color, score: r.score, wins: r.rank === 1 ? 1 : 0, rounds: 1 }));

describe('useCountUp', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('sube de forma gradual de un valor al otro, tras la espera', () => {
    const { result } = renderHook(() => useCountUp(17, { from: 7, duration: 1000, delay: 500 }));
    expect(result.current).toBe(7);
    act(() => vi.advanceTimersByTime(400));
    expect(result.current).toBe(7); // todavía espera
    act(() => vi.advanceTimersByTime(400));
    expect(result.current).toBeGreaterThan(7);
    expect(result.current).toBeLessThan(17);
    act(() => vi.advanceTimersByTime(1500));
    expect(result.current).toBe(17);
  });

  it('nunca retrocede mientras sube', () => {
    const { result } = renderHook(() => useCountUp(50, { from: 0, duration: 900 }));
    let last = 0;
    for (let i = 0; i < 40; i += 1) {
      act(() => vi.advanceTimersByTime(30));
      expect(result.current).toBeGreaterThanOrEqual(last);
      last = result.current;
    }
    expect(result.current).toBe(50);
  });

  it('sin cambio de valor no anima', () => {
    const { result } = renderHook(() => useCountUp(9, { from: 9 }));
    expect(result.current).toBe(9);
  });

  it('si el sistema pide menos movimiento, muestra el valor final al instante', () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: true });
    const { result } = renderHook(() => useCountUp(30, { from: 10, delay: 2000 }));
    expect(result.current).toBe(30);
    delete window.matchMedia;
  });

  it('al desmontar se limpian los temporizadores', () => {
    const { unmount } = renderHook(() => useCountUp(20, { from: 0, delay: 100 }));
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('Podio', () => {
  it('coloca el 2.º a la izquierda, el 1.º al centro y el 3.º a la derecha', () => {
    render(<Podium results={results} meId="b" />);
    const cols = within(screen.getByRole('list', { name: 'Podio de la partida' })).getAllByRole('listitem');
    expect(cols.map((c) => c.className.match(/place-(\d)/)[1])).toEqual(['2', '1', '3']);
    expect(cols[0]).toHaveTextContent('Beto (tú)');
    expect(cols[1]).toHaveTextContent('Ana');
    expect(cols[2]).toHaveTextContent('Carla');
  });

  it('muestra el número del puesto en cada bloque, los puntos ganados y el trofeo solo en el 1.º', () => {
    render(<Podium results={results} meId="x" />);
    const cols = screen.getAllByRole('listitem');
    expect(cols.map((c) => c.querySelector('.podium-block').textContent)).toEqual(['2', '1', '3']);
    expect(cols.map((c) => c.querySelector('.podium-points').textContent)).toEqual(['+7 pts', '+10 pts', '+5 pts']);
    expect(document.querySelectorAll('.trophy')).toHaveLength(1);
    expect(cols[1].querySelector('.trophy')).toBeInTheDocument();
  });

  it('el 4.º no sube al podio', () => {
    render(<Podium results={results} meId="x" />);
    expect(screen.queryByText('Dani')).not.toBeInTheDocument();
  });

  it('funciona con 2 jugadores y con 1', () => {
    const { unmount } = render(<Podium results={results.slice(0, 2)} meId="x" />);
    expect(screen.getAllByRole('listitem').map((c) => c.className.match(/place-(\d)/)[1])).toEqual(['2', '1']);
    unmount();
    render(<Podium results={results.slice(0, 1)} meId="x" />);
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  });

  it('los bloques suben en orden: primero el 3.º, luego el 2.º y al final el 1.º', () => {
    render(<Podium results={results} meId="x" />);
    const delay = (rank) => parseFloat(document.querySelector(`.place-${rank}`).style.getPropertyValue('--d'));
    expect(delay(3)).toBeLessThan(delay(2));
    expect(delay(2)).toBeLessThan(delay(1));
  });
});

describe('Marcador de la sala', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  // Tras la 2.ª partida: Ana ya tenía 7, ahora gana 10 y llega a 17; Beto tenía 10, gana 7 y llega a 17.
  const second = [
    row('a', 'Ana', 1, 10, { score: 17 }),
    row('b', 'Beto', 2, 7, { score: 17 }),
    row('c', 'Carla', 3, 5, { score: 12 }),
  ];

  it('ordena por puntos acumulados y muestra lo ganado en esta partida', () => {
    render(<Leaderboard results={second} standings={standings(second)} meId="c" round={2} />);
    const rows = screen.getAllByRole('row').slice(1);
    expect(rows[0]).toHaveTextContent('Ana');
    expect(rows[1]).toHaveTextContent('Beto');
    expect(rows[2]).toHaveTextContent('Carla (tú)');
    expect(rows.map((r) => within(r).getAllByRole('cell')[0].textContent)).toEqual(['1', '2', '3']);
    expect(screen.getByText(/Partida 2/)).toBeInTheDocument();
    expect(rows[0]).toHaveTextContent('+10');
    expect(rows[2]).toHaveTextContent('+5');
    expect(rows[2]).toHaveClass('me');
  });

  it('los puntos se suman con animación: empieza en el total anterior y termina en el nuevo', () => {
    render(<Leaderboard results={second} standings={standings(second)} meId="x" round={2} />);
    expect(screen.getByTestId('score-a')).toHaveTextContent('7'); // 17 - 10
    expect(screen.getByTestId('score-b')).toHaveTextContent('10'); // 17 - 7
    expect(screen.getByTestId('score-c')).toHaveTextContent('7'); // 12 - 5

    act(() => vi.advanceTimersByTime(2300)); // en pleno conteo
    const mid = Number(screen.getByTestId('score-a').textContent);
    expect(mid).toBeGreaterThan(7);
    expect(mid).toBeLessThan(17);

    act(() => vi.advanceTimersByTime(4000));
    expect(screen.getByTestId('score-a')).toHaveTextContent('17');
    expect(screen.getByTestId('score-b')).toHaveTextContent('17');
    expect(screen.getByTestId('score-c')).toHaveTextContent('12');
  });

  it('quien entró durante los resultados aparece con 0 y sin datos de la partida', () => {
    const st = [...standings(second), { id: 'z', name: 'Zoe', color: '#12a594', score: 0, wins: 0, rounds: 0 }];
    render(<Leaderboard results={second} standings={st} meId="x" round={2} />);
    const zoe = screen.getAllByRole('row').find((r) => r.textContent.includes('Zoe'));
    expect(within(zoe).getAllByRole('cell').map((c) => c.textContent).slice(2)).toEqual(['-', '-', '-', '-', '0']);
  });
});

describe('Pantalla de resultados de la sala', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const room = { results, standings: standings(results), round: 1 };

  it('muestra el podio, el marcador, la leyenda de puntos y el botón de revancha', () => {
    const onBack = vi.fn();
    render(<ResultsScreen room={room} me="a" onBack={onBack} />);
    expect(screen.getByRole('heading', { name: 'Resultados' })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Podio de la partida' })).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByText(/1\.º 10 · 2\.º 7 · 3\.º 5/)).toBeInTheDocument();
    act(() => screen.getByRole('button', { name: /revancha/ }).click());
    expect(onBack).toHaveBeenCalled();
  });

  it('en la primera partida los totales parten de 0 y terminan en los puntos ganados', () => {
    render(<ResultsScreen room={room} me="a" onBack={() => {}} />);
    expect(screen.getByTestId('score-a')).toHaveTextContent('0');
    act(() => vi.advanceTimersByTime(6000));
    expect(screen.getByTestId('score-a')).toHaveTextContent('10');
    expect(screen.getByTestId('score-d')).toHaveTextContent('4');
  });
});

describe('Marcador en el lobby', () => {
  const lobbyRoom = (extra = {}) => ({
    code: 'ABCD', hostId: 'a', public: false, autoStartInMs: null, phase: 'lobby', settings: { ...DEFAULT_SETTINGS },
    players: [{ id: 'a', name: 'Ana', color: '#e5484d', ready: false }, { id: 'b', name: 'Beto', color: '#3e63dd', ready: false }],
    round: 0, standings: [], ...extra,
  });

  it('no aparece antes de la primera partida', () => {
    render(<Lobby room={lobbyRoom()} me="a" isHost />);
    expect(screen.queryByText(/Marcador de la sala/)).not.toBeInTheDocument();
  });

  it('después de jugar muestra posiciones, victorias y puntos', () => {
    const st = [
      { id: 'b', name: 'Beto', color: '#3e63dd', score: 17, wins: 1, rounds: 2 },
      { id: 'a', name: 'Ana', color: '#e5484d', score: 9, wins: 1, rounds: 2 },
    ];
    render(<Lobby room={lobbyRoom({ round: 2, standings: st })} me="a" isHost />);
    const items = within(screen.getByText(/Marcador de la sala/).closest('section')).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('Beto');
    expect(items[0]).toHaveTextContent('17 pts');
    expect(items[1]).toHaveTextContent('Ana (tú)');
    expect(items[1]).toHaveTextContent('1 victoria');
    expect(screen.getByText('Partida 2')).toBeInTheDocument();
  });
});
