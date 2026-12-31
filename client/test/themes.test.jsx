// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../src/net.js', () => ({ request: vi.fn(), socket: { on() {}, off() {}, emit() {}, connected: true } }));

import { request } from '../src/net.js';
import { SettingsFields, ThemeSettings } from '../src/components/SettingsBlocks.jsx';
import Solo from '../src/pages/Solo.jsx';
import { Lobby } from '../src/pages/Room.jsx';
import { cleanSettings, loadSettings, saveSettings } from '../src/storage.js';
import { DEFAULT_SETTINGS, THEME_IDS, THEME_LABELS, themeCounts } from '@typing/shared';

// Los dos bloques juntos, como en el lobby y en el diálogo de la práctica.
function Host({ initial = {}, disabled = false, spy = null }) {
  const [s, setS] = useState({ ...DEFAULT_SETTINGS, ...initial });
  const onChange = (p) => {
    spy?.(p);
    setS((x) => ({ ...x, ...p }));
  };
  return (
    <>
      <SettingsFields settings={s} disabled={disabled} onChange={onChange} />
      <ThemeSettings settings={s} disabled={disabled} onChange={onChange} />
    </>
  );
}
const card = (name) => screen.getByRole('checkbox', { name });
const all = () => card(/Todas \(al azar\)/);

describe('Bloque de categorías (aparte, como el de poderes)', () => {
  it('es un bloque propio: ya no hay un selector de categoría entre los ajustes normales', () => {
    render(<Host />);
    expect(screen.queryByRole('combobox', { name: /Categoría/ })).not.toBeInTheDocument();
    expect(screen.getAllByRole('combobox').map((c) => c.closest('label').querySelector('span').textContent)).toEqual(['Modo', 'Idioma', 'Nivel', 'Al equivocarte']);
  });

  it('muestra "Todas (al azar)" y una tarjeta por categoría, en orden; por omisión están todas', () => {
    render(<Host />);
    const names = screen.getAllByRole('checkbox').map((c) => c.closest('label').querySelector('strong').textContent);
    expect(names).toEqual(['Todas (al azar)', ...THEME_IDS.map((t) => THEME_LABELS[t])]);
    expect(all()).toBeChecked();
    expect(screen.getByText(/elige un texto al azar de cualquier categoría/)).toBeInTheDocument();
    for (const t of THEME_IDS) expect(card(new RegExp(THEME_LABELS[t]))).not.toBeChecked();
  });

  it('cada tarjeta dice cuántos textos tiene en el idioma y nivel elegidos', () => {
    render(<Host initial={{ lang: 'es', level: 'intermedio' }} />);
    const counts = themeCounts('es', 'intermedio');
    expect(counts.terror).toBeGreaterThan(1);
    expect(card(/Historias de terror/).closest('label')).toHaveTextContent(`${counts.terror} textos`);
    const single = THEME_IDS.find((t) => counts[t] === 1);
    if (single) expect(card(new RegExp(THEME_LABELS[single])).closest('label')).toHaveTextContent('1 texto');
  });

  it('las categorías sin textos en ese idioma y nivel aparecen desactivadas', () => {
    render(<Host initial={{ lang: 'en', level: 'principiante' }} />);
    const terror = card(/Historias de terror/);
    expect(terror).toBeDisabled();
    expect(terror.closest('label')).toHaveTextContent('Sin textos aquí');
    expect(terror.closest('label')).toHaveClass('unavailable');
    expect(card(/Literatura/)).toBeEnabled();
    expect(all()).toBeEnabled();
  });

  it('marcar una tarjeta elige esa categoría y desmarca "Todas"', async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    render(<Host spy={spy} />);
    await user.click(card(/Historias de drift/));
    expect(spy).toHaveBeenCalledWith({ themes: ['drift'] });
    expect(card(/Historias de drift/)).toBeChecked();
    expect(all()).not.toBeChecked();
    expect(screen.getByText('Solo saldrán textos de: Historias de drift.')).toBeInTheDocument();
  });

  it('se pueden marcar varias y se guardan siempre en el mismo orden', async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    render(<Host spy={spy} initial={{ level: 'intermedio' }} />);
    await user.click(card(/Dragon Ball Z/));
    await user.click(card(/Historias de terror/));
    expect(spy).toHaveBeenLastCalledWith({ themes: ['terror', 'dbz'] });
    expect(screen.getByText('Solo saldrán textos de: Historias de terror, Dragon Ball Z.')).toBeInTheDocument();
  });

  it('desmarcar la última vuelve a "Todas (al azar)"', async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    render(<Host spy={spy} initial={{ themes: ['terror'], level: 'intermedio' }} />);
    await user.click(card(/Historias de terror/));
    expect(spy).toHaveBeenLastCalledWith({ themes: [] });
    expect(all()).toBeChecked();
  });

  it('pulsar "Todas" limpia la selección; si ya estaba, no hace nada', async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    render(<Host spy={spy} initial={{ themes: ['terror', 'drift'], level: 'intermedio' }} />);
    await user.click(all());
    expect(spy).toHaveBeenCalledWith({ themes: [] });
    spy.mockClear();
    await user.click(all());
    expect(spy).not.toHaveBeenCalled();
    expect(all()).toBeChecked();
  });

  it('al cambiar de idioma se quitan las categorías que se quedan sin textos y se conservan las demás', async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    render(<Host initial={{ themes: ['terror', 'literatura'], level: 'intermedio' }} spy={spy} />);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Idioma' }), 'English');
    expect(spy).toHaveBeenCalledWith({ lang: 'en', themes: ['literatura'] });
    expect(card(/Literatura/)).toBeChecked();
    expect(card(/Historias de terror/)).not.toBeChecked();
  });

  it('si todas las elegidas se quedan sin textos, vuelve a "Todas (al azar)"', async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    render(<Host initial={{ themes: ['terror', 'drift'], level: 'intermedio' }} spy={spy} />);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Idioma' }), 'English');
    expect(spy).toHaveBeenCalledWith({ lang: 'en', themes: [] });
    expect(all()).toBeChecked();
  });

  it('al cambiar de nivel se conservan las categorías que siguen teniendo textos', async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    render(<Host initial={{ themes: ['terror'], level: 'intermedio' }} spy={spy} />);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Nivel' }), 'Avanzado');
    expect(spy).toHaveBeenLastCalledWith({ level: 'avanzado' }); // no hubo que quitar nada
    expect(card(/Historias de terror/)).toBeChecked();
  });

  it('quien no es anfitrión ve las categorías elegidas pero no puede cambiarlas', () => {
    render(<Host disabled initial={{ themes: ['dbz'], level: 'intermedio' }} />);
    expect(card(/Dragon Ball Z/)).toBeChecked();
    expect(card(/Dragon Ball Z/)).toBeDisabled();
    expect(all()).toBeDisabled();
    expect(card(/Dragon Ball Z/).closest('label')).toHaveClass('locked');
  });
});

describe('Categorías guardadas', () => {
  beforeEach(() => localStorage.clear());

  it('se limpian: lo desconocido se descarta, sin repetidos y en orden fijo', () => {
    expect(cleanSettings(null).themes).toEqual([]);
    expect(cleanSettings({ themes: ['cocina'] }).themes).toEqual([]);
    expect(cleanSettings({ themes: ['dbz', 'terror', 'dbz', 'cocina'] }).themes).toEqual(['terror', 'dbz']);
    expect(cleanSettings({ themes: 'terror' }).themes).toEqual([]);
  });

  it('se migra la categoría única que se guardaba antes', () => {
    expect(cleanSettings({ theme: 'terror' }).themes).toEqual(['terror']);
    expect(cleanSettings({ theme: 'all' }).themes).toEqual([]);
    expect(cleanSettings({ theme: 'cocina' }).themes).toEqual([]);
    expect(cleanSettings({ theme: 'terror', themes: ['drift'] }).themes).toEqual(['drift']);
    expect(cleanSettings({ theme: 'terror' })).not.toHaveProperty('theme');
  });

  it('se recuerdan para la próxima vez, por separado en solitario y en salas', () => {
    saveSettings('solo', { ...DEFAULT_SETTINGS, themes: ['drift', 'terror'] });
    saveSettings('room', { ...DEFAULT_SETTINGS, themes: ['dbz'] });
    expect(loadSettings('solo').themes).toEqual(['terror', 'drift']);
    expect(loadSettings('room').themes).toEqual(['dbz']);
  });

  it('lo que ya estaba guardado con la versión anterior sigue funcionando', () => {
    localStorage.setItem('typing:settings:solo', JSON.stringify({ ...DEFAULT_SETTINGS, theme: 'trabalenguas', themes: undefined }));
    expect(loadSettings('solo').themes).toEqual(['trabalenguas']);
  });
});

describe('Categorías en la práctica en solitario', () => {
  beforeEach(() => localStorage.clear());
  const renderSolo = () => render(<MemoryRouter><Solo /></MemoryRouter>);
  const ficha = () => screen.getByLabelText('Ficha del texto');
  const dialog = () => screen.getByRole('dialog');

  it('con categorías guardadas, todos los textos son de ellas', () => {
    saveSettings('solo', { ...DEFAULT_SETTINGS, level: 'intermedio', themes: ['terror'] });
    for (let i = 0; i < 8; i += 1) {
      const { unmount } = renderSolo();
      expect(ficha().querySelector('.tag.theme')).toHaveTextContent('Historias de terror');
      expect(ficha()).not.toHaveTextContent('No había textos de esa categoría');
      unmount();
    }
  });

  const themeChip = () => ficha().querySelector('.chip.theme');

  it('la etiqueta de categoría abre el bloque de categorías, con "Todas (al azar)" marcada por omisión', async () => {
    const user = userEvent.setup();
    renderSolo();
    await user.click(themeChip());
    expect(screen.getByRole('checkbox', { name: /Todas \(al azar\)/ })).toBeChecked();
    expect(screen.getAllByRole('checkbox')).toHaveLength(THEME_IDS.length + 1);
  });

  it('marcar una categoría cambia el texto y se guarda, sin cerrar el bloque', async () => {
    const user = userEvent.setup();
    saveSettings('solo', { ...DEFAULT_SETTINGS, level: 'intermedio' });
    renderSolo();
    await user.click(themeChip());
    await user.click(screen.getByRole('checkbox', { name: /Historias de drift/ }));
    expect(themeChip()).toHaveAttribute('aria-expanded', 'true');
    expect(ficha().querySelector('.tag.theme')).toHaveTextContent('Historias de drift');
    expect(JSON.parse(localStorage.getItem('typing:settings:solo')).themes).toEqual(['drift']);
  });

  const themeName = () => ficha().querySelector('.tag.theme').textContent.replace(/[▾🎲]/gu, '').replace(/^\S+\s/, '').trim();

  it('con dos categorías elegidas salen textos de ambas y de ninguna otra', async () => {
    const user = userEvent.setup();
    saveSettings('solo', { ...DEFAULT_SETTINGS, level: 'intermedio', themes: ['terror', 'dbz'] });
    renderSolo();
    const seen = new Set();
    for (let i = 0; i < 40; i += 1) {
      await user.click(screen.getByRole('button', { name: /sec|00:00/ }));
      seen.add(themeName());
    }
    expect([...seen].sort()).toEqual(['Dragon Ball Z', 'Historias de terror']);
  });

  it('al volver a "Todas" salen textos de distintas categorías', async () => {
    const user = userEvent.setup();
    saveSettings('solo', { ...DEFAULT_SETTINGS, level: 'intermedio', themes: ['dbz'] });
    renderSolo();
    await user.click(themeChip());
    await user.click(screen.getByRole('checkbox', { name: /Todas \(al azar\)/ }));
    await user.keyboard('{Escape}');
    const seen = new Set();
    for (let i = 0; i < 30; i += 1) {
      await user.click(screen.getByRole('button', { name: /sec|00:00/ }));
      seen.add(themeName());
    }
    expect(seen.size).toBeGreaterThan(2);
  });

  it('una categoría guardada que no existe en inglés muestra un aviso en la ficha y sale un texto al azar', () => {
    localStorage.setItem('typing:settings:solo', JSON.stringify({ ...DEFAULT_SETTINGS, lang: 'en', themes: ['terror'] }));
    renderSolo();
    expect(ficha()).toHaveTextContent('No había textos de esa categoría aquí: salió uno al azar.');
  });

  it('el modo Tiempo también respeta las categorías', () => {
    saveSettings('solo', { ...DEFAULT_SETTINGS, mode: 'time', duration: 30, level: 'principiante', themes: ['terror'] });
    renderSolo();
    expect(ficha().querySelector('.tag.theme')).toHaveTextContent('Historias de terror');
  });
});

describe('Categorías en el lobby de las salas', () => {
  beforeEach(() => {
    localStorage.clear();
    request.mockReset();
    request.mockResolvedValue({ ok: true });
  });
  const room = (extra = {}) => ({
    code: 'ABCD', hostId: 'a', public: false, autoStartInMs: null, phase: 'lobby', settings: { ...DEFAULT_SETTINGS },
    players: [{ id: 'a', name: 'Ana', color: '#e5484d', ready: false }, { id: 'b', name: 'Beto', color: '#3e63dd', ready: false }],
    round: 0, standings: [], ...extra,
  });
  const block = () => screen.getByRole('heading', { name: 'Categorías' }).closest('section');

  it('es un bloque propio, igual que Poderes', () => {
    render(<Lobby room={room()} me="a" isHost />);
    expect(block()).toHaveClass('card', 'section');
    expect(screen.getByRole('heading', { name: 'Poderes' }).closest('section')).toHaveClass('card', 'section');
    expect(within(block()).getAllByRole('checkbox').length).toBe(THEME_IDS.length + 1);
  });

  it('el anfitrión marca categorías y se envían a la sala (y se recuerdan)', async () => {
    const user = userEvent.setup();
    render(<Lobby room={room()} me="a" isHost />);
    await user.click(within(block()).getByRole('checkbox', { name: /Historias de terror/ }));
    expect(request).toHaveBeenCalledWith('room:settings', { themes: ['terror'] });
    expect(JSON.parse(localStorage.getItem('typing:settings:room')).themes).toEqual(['terror']);
  });

  it('quien no es anfitrión ve las categorías elegidas pero no puede cambiarlas', () => {
    render(<Lobby room={room({ settings: { ...DEFAULT_SETTINGS, themes: ['dbz'] } })} me="b" isHost={false} />);
    const dbz = within(block()).getByRole('checkbox', { name: /Dragon Ball Z/ });
    expect(dbz).toBeChecked();
    expect(dbz).toBeDisabled();
  });

  it('en una sala pública también se pueden elegir', async () => {
    const user = userEvent.setup();
    render(<Lobby room={room({ public: true })} me="a" isHost />);
    await user.click(within(block()).getByRole('checkbox', { name: /Récords Guinness/ }));
    expect(request).toHaveBeenCalledWith('room:settings', { themes: ['guinness'] });
  });

  it('cambiar el idioma desde los ajustes quita las categorías sin textos y lo envía junto', async () => {
    const user = userEvent.setup();
    render(<Lobby room={room({ settings: { ...DEFAULT_SETTINGS, level: 'intermedio', themes: ['terror', 'literatura'] } })} me="a" isHost />);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Idioma' }), 'English');
    expect(request).toHaveBeenCalledWith('room:settings', { lang: 'en', themes: ['literatura'] });
  });
});
