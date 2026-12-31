// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Solo from '../src/pages/Solo.jsx';
import { DEFAULT_SETTINGS } from '@typing/shared';
import { saveSettings } from '../src/storage.js';

const renderSolo = () => render(<MemoryRouter><Solo /></MemoryRouter>);
const ficha = () => screen.getByLabelText('Ficha del texto');
const chip = (cls) => ficha().querySelector(`.chip.${cls}`);
const chipByName = (name) => within(ficha()).getByRole('button', { name });
const saved = () => JSON.parse(localStorage.getItem('typing:settings:solo'));
const menu = (name) => screen.getByRole('menu', { name });
const item = (name) => screen.getByRole('menuitemradio', { name });

describe('Práctica en solitario: la tarjeta de escritura queda solo con la cuenta y reiniciar', () => {
  beforeEach(() => localStorage.clear());

  it('el pie de la tarjeta no trae ajustes: solo el tiempo y el botón de reiniciar', () => {
    renderSolo();
    const footer = document.querySelector('.card-footer');
    expect(within(footer).getAllByRole('button')).toHaveLength(1);
    expect(within(footer).getByTestId('timer')).toHaveTextContent('00:00');
    expect(footer.querySelector('.pill')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ajustes' })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('los ajustes están en las etiquetas de la ficha de abajo: categoría, nivel, idioma, modo y "al equivocarte"', () => {
    renderSolo();
    const chips = [...ficha().querySelectorAll('.chip')];
    expect(chips).toHaveLength(5);
    for (const c of chips) {
      expect(c.tagName).toBe('BUTTON');
      expect(c).toHaveAttribute('aria-haspopup', 'true');
      expect(c).toHaveAttribute('aria-expanded', 'false');
    }
    expect(chips.map((c) => c.textContent.replace(/[▾🎲]/gu, '').trim()).slice(1)).toEqual(['Principiante ★☆☆', '🌐 Español', '🏁 Carrera', '✍️ Ratatype']);
  });
});

describe('Etiquetas de la ficha como ajustes', () => {
  beforeEach(() => localStorage.clear());

  it('pulsar el nivel muestra los otros niveles, y elegir uno lo cambia, lo guarda y cierra el menú', async () => {
    const user = userEvent.setup();
    renderSolo();
    await user.click(chipByName(/^Principiante/));
    expect(chip('level')).toHaveAttribute('aria-expanded', 'true');
    expect(within(menu('Nivel')).getAllByRole('menuitemradio').map((b) => b.textContent)).toEqual(['Principiante ★☆☆', 'Intermedio ★★☆', 'Avanzado ★★★']);
    expect(item(/Principiante/)).toHaveAttribute('aria-checked', 'true');
    expect(item(/Avanzado/)).toHaveAttribute('aria-checked', 'false');

    await user.click(item(/Avanzado/));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(chip('level')).toHaveTextContent('Avanzado');
    expect(saved().level).toBe('avanzado');
  });

  it('el idioma se cambia desde su etiqueta y el texto pasa a ser de ese idioma', async () => {
    const user = userEvent.setup();
    saveSettings('solo', { ...DEFAULT_SETTINGS, level: 'intermedio' });
    renderSolo();
    await user.click(chipByName(/Español/));
    expect(within(menu('Idioma')).getAllByRole('menuitemradio').map((b) => b.textContent)).toEqual(['Español', 'English']);
    await user.click(item('English'));
    expect(chipByName(/English/)).toBeInTheDocument();
    expect(saved().lang).toBe('en');
    expect(ficha().querySelector('.text-info-title').textContent).toMatch(/[A-Za-z]/);
  });

  it('al cambiar de idioma, las categorías elegidas que no existen en ese idioma se quitan', async () => {
    const user = userEvent.setup();
    saveSettings('solo', { ...DEFAULT_SETTINGS, level: 'intermedio', themes: ['terror'] });
    renderSolo();
    await user.click(chipByName(/Español/));
    await user.click(item('English'));
    expect(saved().themes).toEqual([]);
    expect(screen.getByRole('img', { name: 'categorías al azar' })).toBeInTheDocument();
  });

  it('el modo y el tiempo van en una sola etiqueta: Carrera o 30, 60 y 120 s', async () => {
    const user = userEvent.setup();
    renderSolo();
    await user.click(chipByName(/Carrera/));
    expect(within(menu('Modo y tiempo')).getAllByRole('menuitemradio').map((b) => b.textContent)).toEqual(['🏁 Carrera', '⏱ 30 s', '⏱ 60 s', '⏱ 120 s']);

    await user.click(item('⏱ 30 s'));
    expect(chip('mode')).toHaveTextContent('⏱ 30 s');
    expect(screen.getByTestId('timer')).toHaveTextContent('00:30'); // la cuenta de arriba ya es la del reloj
    expect(saved()).toMatchObject({ mode: 'time', duration: 30 });

    await user.click(chipByName(/30 s/));
    expect(item('⏱ 30 s')).toHaveAttribute('aria-checked', 'true');
    await user.click(item('🏁 Carrera'));
    expect(chip('mode')).toHaveTextContent('Carrera');
    expect(screen.getByTestId('timer')).toHaveTextContent('00:00');
    expect(saved().mode).toBe('race');
  });

  it('"al equivocarte" muestra las tres formas con su explicación', async () => {
    const user = userEvent.setup();
    renderSolo();
    await user.click(chipByName(/Ratatype/));
    const options = within(menu('Al equivocarte')).getAllByRole('menuitemradio');
    expect(options).toHaveLength(3);
    expect(options[0]).toHaveTextContent('Como Ratatype');
    expect(options[2]).toHaveTextContent('Como EdClub');
    await user.click(item(/EdClub/));
    expect(saved().errorMode).toBe('edclub');
    expect(chipByName(/EdClub/)).toBeInTheDocument();
  });

  it('el ajuste elegido se aplica de verdad al escribir (EdClub: un fallo no frena)', async () => {
    const user = userEvent.setup();
    renderSolo();
    await user.click(chipByName(/Ratatype/));
    await user.click(item(/EdClub/));
    const first = document.querySelector('[data-index="0"]').textContent;
    await user.click(screen.getByLabelText('Escribe aquí'));
    await user.keyboard(first === 'x' ? 'z' : 'x');
    expect(document.querySelector('[data-index="0"]')).toHaveClass('bad');
    expect(document.querySelector('[data-index="1"]')).toHaveClass('cursor'); // el cursor siguió adelante
  });

  it('la categoría abre el bloque de tarjetas y se pueden marcar varias sin que se cierre', async () => {
    const user = userEvent.setup();
    saveSettings('solo', { ...DEFAULT_SETTINGS, level: 'intermedio' });
    renderSolo();
    expect(screen.getByRole('img', { name: 'categorías al azar' })).toBeInTheDocument();
    await user.click(chip('theme'));
    const todas = screen.getByRole('checkbox', { name: /Todas \(al azar\)/ });
    expect(todas).toBeChecked();

    await user.click(screen.getByRole('checkbox', { name: /Historias de terror/ }));
    expect(chip('theme')).toHaveAttribute('aria-expanded', 'true'); // sigue abierto para marcar otra
    await user.click(screen.getByRole('checkbox', { name: /Dragon Ball Z/ }));
    expect(saved().themes).toEqual(['terror', 'dbz']);
    expect(screen.getByRole('checkbox', { name: /Todas \(al azar\)/ })).not.toBeChecked();
    expect(screen.queryByRole('img', { name: 'categorías al azar' })).not.toBeInTheDocument();
    expect(ficha().querySelector('.tag.theme').textContent).toMatch(/Historias de terror|Dragon Ball Z/);
  });

  it('solo hay un menú abierto a la vez', async () => {
    const user = userEvent.setup();
    renderSolo();
    await user.click(chipByName(/^Principiante/));
    expect(screen.getAllByRole('menu')).toHaveLength(1);
    await user.click(chipByName(/Español/));
    expect(screen.getAllByRole('menu')).toHaveLength(1);
    expect(screen.getByRole('menu', { name: 'Idioma' })).toBeInTheDocument();
    expect(chip('level')).toHaveAttribute('aria-expanded', 'false');
  });

  it('se cierra al pulsar la misma etiqueta, con Escape o al pulsar fuera, pero no al pulsar dentro del menú', async () => {
    const user = userEvent.setup();
    renderSolo();
    await user.click(chipByName(/^Principiante/));
    await user.click(chipByName(/^Principiante/));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    await user.click(chipByName(/^Principiante/));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    await user.click(chip('theme'));
    await user.click(screen.getByText(/elige un texto al azar/)); // dentro del menú: sigue abierto
    expect(screen.getByRole('checkbox', { name: /Todas \(al azar\)/ })).toBeInTheDocument();
    fireEvent.pointerDown(document.body); // fuera
    expect(screen.queryByRole('checkbox', { name: /Todas \(al azar\)/ })).not.toBeInTheDocument();
  });

  it('mientras hay un menú abierto el campo de escritura no roba el foco; al cerrarlo, vuelve', async () => {
    const user = userEvent.setup();
    renderSolo();
    await user.click(chipByName(/^Principiante/));
    await user.click(item(/Intermedio/));
    await user.click(chipByName(/^Intermedio/));
    expect(screen.getByLabelText('Escribe aquí')).not.toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.getByLabelText('Escribe aquí')).toHaveFocus();
  });

  it('cambiar un ajuste da un texto nuevo y la ficha lo refleja', async () => {
    const user = userEvent.setup();
    renderSolo();
    expect(chip('level')).toHaveTextContent('Principiante');
    await user.click(chipByName(/^Principiante/));
    await user.click(item(/Intermedio/));
    expect(chip('level')).toHaveTextContent('Intermedio');
    expect(ficha().querySelector('.stars')).toHaveTextContent('★★☆');
  });

  it('lo elegido se recuerda al volver a la práctica', async () => {
    const user = userEvent.setup();
    const { unmount } = renderSolo();
    await user.click(chipByName(/^Principiante/));
    await user.click(item(/Avanzado/));
    await user.click(chipByName(/Ratatype/));
    await user.click(item(/EdClub/));
    unmount();

    renderSolo();
    expect(chip('level')).toHaveTextContent('Avanzado');
    expect(chipByName(/EdClub/)).toBeInTheDocument();
  });

  it('también se puede ajustar con el teclado: las etiquetas son botones y las opciones también', async () => {
    const user = userEvent.setup();
    renderSolo();
    chip('level').focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('menu', { name: 'Nivel' })).toBeInTheDocument();
    item(/Avanzado/).focus();
    await user.keyboard('{Enter}');
    expect(chip('level')).toHaveTextContent('Avanzado');
  });
});
