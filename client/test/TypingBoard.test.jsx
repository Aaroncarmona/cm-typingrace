// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TypingBoard from '../src/components/TypingBoard.jsx';
import { useTypingGame } from '../src/hooks/useTypingGame.js';

function Harness({ text, remotes = [], mode = 'race', errorMode }) {
  const g = useTypingGame({ text, mode, durationSec: 30, errorMode });
  return (
    <TypingBoard text={text} state={g.state} remotes={remotes} timerLabel={g.timerLabel}
      onKey={g.onKey} onBackspace={g.onBackspace} onRestart={() => {}} />
  );
}

const chars = () => [...document.querySelectorAll('.ch[data-index]')];

describe('TypingBoard', () => {
  it('pinta aciertos en verde y el fallo en rojo', async () => {
    const user = userEvent.setup();
    render(<Harness text="hola" />);
    await user.click(screen.getByLabelText('Escribe aquí'));
    await user.keyboard('ho');
    expect(chars().slice(0, 2).every((c) => c.classList.contains('ok'))).toBe(true);
    expect(chars()[2]).toHaveClass('cursor');

    await user.keyboard('x');
    expect(chars()[2]).toHaveClass('bad');
  });

  it('un fallo bloquea el avance hasta pulsar retroceso', async () => {
    const user = userEvent.setup();
    render(<Harness text="hola" />);
    await user.click(screen.getByLabelText('Escribe aquí'));
    await user.keyboard('hxla');
    expect(chars()[1]).toHaveClass('bad');
    expect(chars()[2]).not.toHaveClass('ok');

    await user.keyboard('{Backspace}ola');
    expect(chars().slice(0, 4).every((c) => c.classList.contains('ok'))).toBe(true);
  });

  it('en modo "retype" basta con escribir la letra correcta', async () => {
    const user = userEvent.setup();
    render(<Harness text="hola" errorMode="retype" />);
    await user.click(screen.getByLabelText('Escribe aquí'));
    await user.keyboard('hx');
    expect(chars()[1]).toHaveClass('bad');
    await user.keyboard('ola');
    expect(chars().slice(0, 4).every((c) => c.classList.contains('ok'))).toBe(true);
    expect(chars().some((c) => c.classList.contains('bad'))).toBe(false);
  });

  it('escribe tildes y signos', async () => {
    const user = userEvent.setup();
    render(<Harness text="Según 80%" />);
    await user.click(screen.getByLabelText('Escribe aquí'));
    await user.keyboard('Según 80%');
    expect(chars().slice(0, 9).every((c) => c.classList.contains('ok'))).toBe(true);
  });

  it('dibuja el cursor del rival con su nombre en el índice correcto', () => {
    const remotes = [
      { id: 'r1', name: 'Luis', color: '#e5484d', pos: 3 },
      { id: 'r2', name: 'Eva', color: '#3e63dd', pos: 3 },
      { id: 'r3', name: 'Fin', color: '#12a594', pos: 99 },
    ];
    render(<Harness text="hola mundo" remotes={remotes} />);
    const at3 = document.querySelector('[data-index="3"]');
    expect(at3).toContainElement(screen.getByTestId('remote-r1'));
    expect(at3).toContainElement(screen.getByTestId('remote-r2'));
    expect(screen.getByTestId('remote-r1')).toHaveTextContent('LU');
    expect(screen.getByTitle('Luis')).toBeInTheDocument();
    // Etiquetas apiladas: no comparten la misma altura.
    const stack = [...at3.querySelectorAll('.remote-drop')].map((t) => t.style.getPropertyValue('--k'));
    expect(stack).toEqual(['0', '1']);
    // Un rival que ya terminó se dibuja al final del texto.
    expect(document.querySelector('[data-index="10"]')).toContainElement(screen.getByTestId('remote-r3'));
  });

  it('avisa que hay que hacer clic cuando la tarjeta pierde el foco', async () => {
    const user = userEvent.setup();
    render(<Harness text="hola" />);
    const input = screen.getByLabelText('Escribe aquí');
    input.blur();
    const notice = await screen.findByRole('button', { name: 'Haz clic aquí para continuar' });
    expect(document.querySelector('.text-window')).toHaveClass('blurred');

    await user.click(notice);
    expect(input).toHaveFocus();
    expect(screen.queryByText('Haz clic aquí para continuar')).not.toBeInTheDocument();
    await user.keyboard('h');
    expect(chars()[0]).toHaveClass('ok');
  });

  it('no muestra el aviso si la tarjeta está deshabilitada', () => {
    render(<TypingBoard text="hola" state={{ pos: 0, error: false }} timerLabel="0" onKey={() => {}} onBackspace={() => {}} disabled />);
    expect(screen.queryByText('Haz clic aquí para continuar')).not.toBeInTheDocument();
  });

  it('hacer clic en los ajustes no le quita el foco al selector', async () => {
    const user = userEvent.setup();
    render(
      <TypingBoard
        text="hola"
        state={{ pos: 0, error: false }}
        timerLabel="0"
        onKey={() => {}}
        onBackspace={() => {}}
        footerExtra={
          <div className="pill-wrap">
            <select aria-label="Modo"><option>Carrera</option></select>
          </div>
        }
      />,
    );
    const select = screen.getByLabelText('Modo');
    await user.click(select);
    expect(select).toHaveFocus();
  });

  it('muestra el temporizador', () => {
    render(<Harness text="hola" mode="time" />);
    expect(screen.getByTestId('timer')).toHaveTextContent('00:30');
  });
});

describe('useTypingGame (modo Tiempo)', () => {
  it('termina al agotarse el reloj y calcula los resultados', async () => {
    const { renderHook, act } = await import('@testing-library/react');
    const { vi } = await import('vitest');
    vi.useFakeTimers();
    const { result } = renderHook(() => useTypingGame({ text: 'a'.repeat(500), mode: 'time', durationSec: 30 }));

    act(() => {
      for (let i = 0; i < 100; i += 1) result.current.onKey('a');
      result.current.onKey('b'); // un fallo
    });
    expect(result.current.done).toBe(false);
    expect(result.current.started).toBe(true);

    act(() => vi.advanceTimersByTime(30_000));
    expect(result.current.done).toBe(true);
    expect(result.current.stats.wpm).toBe(40); // 100 / 5 / 0,5 min
    expect(result.current.stats.accuracy).toBe(99); // 100 de 101
    expect(result.current.stats.errors).toBe(1);

    act(() => result.current.onKey('a')); // ya no acepta teclas
    expect(result.current.state.pos).toBe(100);
    vi.useRealTimers();
  });

  it('en Carrera termina al completar el texto', async () => {
    const { renderHook, act } = await import('@testing-library/react');
    const { result } = renderHook(() => useTypingGame({ text: 'hola', mode: 'race' }));
    act(() => [...'hola'].forEach((k) => result.current.onKey(k)));
    expect(result.current.done).toBe(true);
    expect(result.current.stats.chars).toBe(4);
  });

  it('en multijugador no acepta teclas hasta que empieza', async () => {
    const { renderHook, act } = await import('@testing-library/react');
    const { result, rerender } = renderHook(
      ({ running }) => useTypingGame({ text: 'hola', mode: 'race', external: true, running }),
      { initialProps: { running: false } },
    );
    act(() => result.current.onKey('h'));
    expect(result.current.state.pos).toBe(0);
    rerender({ running: true });
    act(() => result.current.onKey('h'));
    expect(result.current.state.pos).toBe(1);
  });
});

