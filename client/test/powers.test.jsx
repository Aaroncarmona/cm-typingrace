// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render, screen, renderHook, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import TypingBoard from '../src/components/TypingBoard.jsx';
import PowerHud from '../src/components/PowerHud.jsx';
import { PowerSettings, SettingsFields } from '../src/components/SettingsBlocks.jsx';
import { useTypingGame } from '../src/hooks/useTypingGame.js';
import { DEFAULT_SETTINGS } from '@typing/shared';

const chars = () => [...document.querySelectorAll('.ch[data-index]')];

describe('TypingBoard con poderes', () => {
  const base = { text: 'hola mundo', state: { pos: 2, error: false }, timerLabel: '0', onKey() {}, onBackspace() {} };

  it('Enter activa el poder y no escribe nada', async () => {
    const user = userEvent.setup();
    const onEnter = vi.fn();
    const onKey = vi.fn();
    render(<TypingBoard {...base} onKey={onKey} onEnter={onEnter} />);
    await user.click(screen.getByLabelText('Escribe aquí'));
    await user.keyboard('{Enter}');
    expect(onEnter).toHaveBeenCalledTimes(1);
    expect(onKey).not.toHaveBeenCalled();
  });

  it('Niebla oculta el texto que viene, no lo ya escrito', () => {
    render(<TypingBoard {...base} fog />);
    expect(chars()[1]).not.toHaveClass('fogged');
    expect(chars()[2]).not.toHaveClass('fogged');
    expect(chars()[3]).toHaveClass('fogged');
  });

  it('Revoltijo mezcla lo que viene sin alterar lo escrito', () => {
    const text = 'hola mundo bonito para todos';
    render(<TypingBoard {...base} text={text} state={{ pos: 0, error: false }} scramble />);
    const shown = chars().slice(0, text.length).map((c) => c.firstChild.textContent).join('');
    expect(shown).not.toBe(text);
    expect(shown.slice(0, 4)).toBe('hola');
    expect([...shown].sort().join('')).toBe([...text].sort().join(''));
  });

  it('resalta las palabras doradas y apaga las perdidas', () => {
    const text = 'hola mundo bonito';
    render(<TypingBoard {...base} text={text} state={{ pos: 0, error: false }} gold={[[5, 10]]} goldLost={new Set()} />);
    expect(chars()[4]).not.toHaveClass('gold');
    expect(chars()[5]).toHaveClass('gold');
    expect(chars()[9]).toHaveClass('gold');
    expect(chars()[10]).not.toHaveClass('gold');
  });

  it('una palabra dorada con fallo se muestra como perdida', () => {
    render(<TypingBoard {...base} text="hola mundo bonito" state={{ pos: 0, error: false }} gold={[[5, 10]]} goldLost={new Set([0])} />);
    expect(chars()[6]).toHaveClass('lost');
  });

  it('Modo fácil muestra en minúsculas y sin tildes lo que falta y atenúa los signos', () => {
    render(<TypingBoard {...base} text="Hola, Él" state={{ pos: 1, error: false }} easy />);
    const shown = chars().slice(0, 8).map((c) => c.firstChild.textContent).join('');
    expect(shown).toBe('Hola, el'); // 'H' ya escrita no cambia; lo demás en minúsculas sin tilde
    expect(chars()[4]).toHaveClass('skippable');
    expect(chars()[1]).not.toHaveClass('skippable');
  });

  it('Punto final muestra la pista del punto en el cursor', () => {
    render(<TypingBoard {...base} text="hola mundo" state={{ pos: 4, error: false }} dotPending />);
    expect(screen.getByLabelText('Escribe un punto')).toBeInTheDocument();
    expect(chars()[4]).toContainElement(screen.getByLabelText('Escribe un punto'));
  });

  it('Congelar muestra el aviso', () => {
    render(<TypingBoard {...base} frozen />);
    expect(screen.getByText(/Congelado/)).toBeInTheDocument();
  });
});

describe('useTypingGame con poderes', () => {
  const setup = (props) => renderHook((p) => useTypingGame({ text: 'hola mundo', mode: 'race', external: true, running: true, ...p }), { initialProps: props });

  it('congelado: no acepta teclas', () => {
    const { result } = setup({ frozen: true });
    act(() => result.current.onKey('h'));
    expect(result.current.state.pos).toBe(0);
  });

  it('Perdón: ignora teclas equivocadas sin contar errores ni bloquear', () => {
    const { result } = setup({ forgive: true });
    act(() => {
      result.current.onKey('x');
      result.current.onKey('h');
    });
    expect(result.current.state).toMatchObject({ pos: 1, errors: 0, error: false });
  });

  it('Modo fácil: escribir en minúsculas y saltar los signos', () => {
    const { result } = renderHook(() => useTypingGame({ text: 'Sí, ya.', mode: 'race', external: true, running: true, easy: true }));
    act(() => [...'si ya'].forEach((k) => result.current.onKey(k)));
    expect(result.current.done).toBe(true);
    expect(result.current.state.errors).toBe(0);
  });

  it('Punto final: exige el punto antes del espacio', () => {
    const { result } = renderHook(() => useTypingGame({ text: 'hola mundo', mode: 'race', external: true, running: true, dots: true }));
    act(() => [...'hola'].forEach((k) => result.current.onKey(k)));
    expect(result.current.dotPending).toBe(true);
    act(() => result.current.onKey('.'));
    expect(result.current.dotPending).toBe(false);
    act(() => [...' mundo'].forEach((k) => result.current.onKey(k)));
    expect(result.current.done).toBe(true);
    expect(result.current.state.errors).toBe(0);
  });

  it('Salto: avanza sin errores', () => {
    const { result } = setup({});
    act(() => result.current.jump(5));
    expect(result.current.state).toMatchObject({ pos: 5, errors: 0 });
  });
});

describe('PowerHud', () => {
  const none = { power: null, effects: {}, now: 0, feed: [], onUse() {} };

  it('sin poder, invita a escribir una palabra dorada', () => {
    render(<PowerHud {...none} />);
    expect(screen.getByText(/frase dorada/)).toBeInTheDocument();
  });

  it('muestra el poder listo y permite usarlo con clic', async () => {
    const onUse = vi.fn();
    render(<PowerHud {...none} power="freeze" onUse={onUse} />);
    await userEvent.click(screen.getByRole('button', { name: /Congelar/ }));
    expect(onUse).toHaveBeenCalled();
    expect(screen.getByText(/Pulsa Enter/)).toBeInTheDocument();
  });

  it('lista efectos activos y avisos', () => {
    render(<PowerHud {...none} effects={{ shield: 10_000, fog: 500 }} now={5000} feed={[{ seq: 1, text: 'Luis usó Salto' }]} />);
    expect(screen.getByText(/Escudo 5s/)).toBeInTheDocument();
    expect(screen.queryByText(/Niebla/)).not.toBeInTheDocument();
    expect(screen.getByText('Luis usó Salto')).toBeInTheDocument();
  });
});

describe('Ajustes de poderes', () => {
  function Host({ disabled = false }) {
    const [s, setS] = useState({ ...DEFAULT_SETTINGS });
    return <PowerSettings disabled={disabled} settings={s} onChange={(p) => setS((x) => ({ ...x, ...p }))} />;
  }

  it('permite activar o desactivar poderes y elegir cuáles', async () => {
    const user = userEvent.setup();
    render(<Host />);
    const fog = screen.getByRole('checkbox', { name: /Niebla/ });
    expect(fog).toBeChecked();
    await user.click(fog);
    expect(fog).not.toBeChecked();

    await user.click(screen.getByRole('checkbox', { name: /Activar poderes/ }));
    expect(screen.queryByRole('checkbox', { name: /Niebla/ })).not.toBeInTheDocument();
  });

  it('está bloqueado para quien no es anfitrión', () => {
    render(<Host disabled />);
    expect(screen.getByRole('checkbox', { name: /Activar poderes/ })).toBeDisabled();
  });
});
