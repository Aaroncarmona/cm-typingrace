// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { render, screen, renderHook, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TypingBoard from '../src/components/TypingBoard.jsx';
import { MultiGame } from '../src/pages/Room.jsx';
import { SettingsFields } from '../src/components/SettingsBlocks.jsx';
import { useTypingGame } from '../src/hooks/useTypingGame.js';
import { cleanSettings } from '../src/storage.js';
import { DEFAULT_SETTINGS, ERROR_MODE_LABELS } from '@typing/shared';

const chars = () => [...document.querySelectorAll('.ch[data-index]')];
const cls = (i) => chars()[i].className;

function Harness({ text = 'hola mundo', errorMode = 'edclub' }) {
  const g = useTypingGame({ text, mode: 'race', errorMode });
  return <TypingBoard text={text} state={g.state} timerLabel={g.timerLabel} onKey={g.onKey} onBackspace={g.onBackspace} onRestart={() => {}} />;
}

describe('EdClub en la tarjeta', () => {
  it('acierto a la primera: verde', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByLabelText('Escribe aquí'));
    await user.keyboard('hol');
    expect([0, 1, 2].every((i) => chars()[i].classList.contains('ok') && !chars()[i].classList.contains('fixed'))).toBe(true);
  });

  it('un fallo no frena: queda en rojo y el cursor sigue adelante', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByLabelText('Escribe aquí'));
    await user.keyboard('hxl');
    expect(chars()[1]).toHaveClass('bad');
    expect(chars()[2]).toHaveClass('ok'); // lo escrito después del fallo se ve como acierto
    expect(chars()[3]).toHaveClass('cursor');
  });

  it('al borrar y escribir bien, la letra queda en amarillo; las demás siguen verdes', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByLabelText('Escribe aquí'));
    await user.keyboard('hxl{Backspace}{Backspace}ol');
    expect(cls(0)).toContain('ok');
    expect(cls(0)).not.toContain('fixed');
    expect(cls(1)).toContain('fixed'); // la "o" corregida
    expect(cls(2)).toContain('ok');
    expect(cls(2)).not.toContain('fixed'); // la "l" se escribió bien: verde
    expect(chars().some((c) => c.classList.contains('bad'))).toBe(false);
  });

  it('dos fallos seguidos detienen el cursor y se marcan', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByLabelText('Escribe aquí'));
    await user.keyboard('hxz'); // "x" queda en rojo; la "z" (segundo fallo seguido) detiene el cursor
    expect(chars()[1]).toHaveClass('bad');
    expect(chars()[2]).toHaveClass('cursor');
    expect(chars()[2]).toHaveClass('bad');
  });

  it('una letra correcta reinicia la cuenta: varios fallos sueltos siguen en rojo', async () => {
    const user = userEvent.setup();
    render(<Harness text="abcdefghij" />);
    await user.click(screen.getByLabelText('Escribe aquí'));
    await user.keyboard('axcxe');
    expect([1, 3].every((i) => chars()[i].classList.contains('bad'))).toBe(true);
    expect([0, 2, 4].every((i) => chars()[i].classList.contains('ok'))).toBe(true);
    expect(chars()[5]).toHaveClass('cursor');
  });

  it('un fallo rechazado también cuenta: al escribir bien esa letra queda en amarillo, no en verde', async () => {
    const user = userEvent.setup();
    render(<Harness text="abcdef" />);
    await user.click(screen.getByLabelText('Escribe aquí'));
    await user.keyboard('axzc'); // "x" aceptada en la pos 1; "z" rechazada en la pos 2; luego la "c" correcta
    expect(cls(2)).toContain('fixed');
    expect(cls(0)).not.toContain('fixed');
  });

  it('en los otros modos no hay amarillo ni cursor adelantado', async () => {
    const user = userEvent.setup();
    render(<Harness errorMode="backspace" />);
    await user.click(screen.getByLabelText('Escribe aquí'));
    await user.keyboard('hx{Backspace}o');
    expect(chars().some((c) => c.classList.contains('fixed'))).toBe(false);
  });
});

describe('EdClub en la partida', () => {
  it('terminar exige corregir el fallo, y las estadísticas cuentan solo lo correcto', () => {
    const { result } = renderHook(() => useTypingGame({ text: 'hola', mode: 'race', errorMode: 'edclub' }));
    act(() => [...'hxla'].forEach((k) => result.current.onKey(k)));
    expect(result.current.done).toBe(false);
    expect(result.current.state.pos).toBe(1);
    act(() => {
      ['Backspace', 'Backspace', 'Backspace'].forEach(() => result.current.onBackspace());
      [...'ola'].forEach((k) => result.current.onKey(k));
    });
    expect(result.current.done).toBe(true);
    expect(result.current.stats.errors).toBe(1);
    expect(result.current.stats.chars).toBe(4);
  });

  const room = (gold) => ({
    code: 'ABCD',
    phase: 'playing',
    text: 'uno dos tres cuatro',
    gold,
    players: [{ id: 'me', name: 'Yo', color: '#e5484d', pos: 0, power: null }],
    settings: { mode: 'race', duration: 60, errorMode: 'edclub', powersEnabled: true, powers: ['jump'] },
  });

  it('un fallo dentro de una frase dorada la pierde, aunque sigas escribiendo', async () => {
    const user = userEvent.setup();
    render(<MultiGame room={room([[4, 11]])} me="me" live={{}} powerEvent={null} feed={[]} onUsePower={() => {}} />);
    await user.click(screen.getByLabelText('Escribe aquí'));
    await user.keyboard('uno dxs'); // fallo en "o" de "dos"
    expect(chars()[4]).toHaveClass('gold');
    expect(chars()[4]).toHaveClass('lost');
  });
});

describe('EdClub en los ajustes', () => {
  it('aparece como opción con su nombre y explicación', () => {
    const settings = { ...DEFAULT_SETTINGS, errorMode: 'edclub' };
    render(<SettingsFields settings={settings} onChange={() => {}} />);
    expect(screen.getByRole('option', { name: 'EdClub' })).toBeInTheDocument();
    expect(screen.getByText(/queda en amarillo/)).toBeInTheDocument();
    expect(ERROR_MODE_LABELS.edclub).toBe('EdClub');
  });

  it('Ratatype es la opción por defecto y aparece primera', () => {
    expect(DEFAULT_SETTINGS.errorMode).toBe('retype');
    expect(ERROR_MODE_LABELS.retype).toBe('Ratatype');
    expect(cleanSettings(null).errorMode).toBe('retype');
    expect(cleanSettings({ errorMode: 'otro' }).errorMode).toBe('retype');
    render(<SettingsFields settings={DEFAULT_SETTINGS} onChange={() => {}} />);
    const options = screen.getByRole('combobox', { name: /Al equivocarte/ }).querySelectorAll('option');
    expect([...options].map((o) => o.textContent)).toEqual(['Ratatype', 'Borrar para corregir', 'EdClub']);
    expect(screen.getByRole('combobox', { name: /Al equivocarte/ })).toHaveValue('retype');
    expect(screen.getByText(/Como Ratatype/)).toBeInTheDocument();
  });

  it('se puede elegir y se guarda', async () => {
    const user = userEvent.setup();
    let picked;
    render(<SettingsFields settings={DEFAULT_SETTINGS} onChange={(p) => { picked = p; }} />);
    await user.selectOptions(screen.getByRole('combobox', { name: /Al equivocarte/ }), 'EdClub');
    expect(picked).toEqual({ errorMode: 'edclub' });
    expect(cleanSettings({ errorMode: 'edclub' }).errorMode).toBe('edclub');
    expect(cleanSettings({ errorMode: 'otro' }).errorMode).toBe('retype');
  });
});
