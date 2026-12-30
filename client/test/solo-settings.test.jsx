// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Solo from '../src/pages/Solo.jsx';

const renderSolo = () =>
  render(
    <MemoryRouter initialEntries={['/solo']}>
      <Solo />
    </MemoryRouter>,
  );
const openDialog = async (user) => {
  await user.click(screen.getByRole('button', { name: 'Ajustes' }));
  return screen.getByRole('dialog', { name: 'Ajustes de práctica' });
};

describe('Diálogo de ajustes de la práctica', () => {
  beforeEach(() => localStorage.clear());

  it('se abre centrado con todos los ajustes visibles', async () => {
    const user = userEvent.setup();
    renderSolo();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const dialog = await openDialog(user);
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    for (const name of ['Modo', 'Idioma', 'Nivel', /Al equivocarte/]) {
      expect(within(dialog).getByRole('combobox', { name })).toBeVisible();
    }
    expect(within(dialog).getByRole('button', { name: 'Listo' })).toBeInTheDocument();
  });

  it('el diálogo sigue abierto al cambiar ajustes y se guardan', async () => {
    const user = userEvent.setup();
    renderSolo();
    const dialog = await openDialog(user);
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Nivel' }), 'Avanzado');
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Modo' }), 'Tiempo');

    expect(screen.getByRole('dialog')).toBeInTheDocument(); // no se cierra
    expect(within(screen.getByRole('dialog')).getByRole('combobox', { name: 'Nivel' })).toHaveValue('avanzado');
    expect(within(screen.getByRole('dialog')).getByRole('combobox', { name: 'Duración' })).toBeInTheDocument(); // aparece con Tiempo
    expect(JSON.parse(localStorage.getItem('typing:settings:solo'))).toMatchObject({ level: 'avanzado', mode: 'time' });
    expect(screen.getByText(/Tiempo · Español/)).toBeInTheDocument(); // la píldora de la tarjeta se actualiza
  });

  it('el campo de escritura no le quita el foco al selector mientras el diálogo está abierto', async () => {
    const user = userEvent.setup();
    renderSolo();
    const dialog = await openDialog(user);
    const level = within(dialog).getByRole('combobox', { name: 'Nivel' });
    await user.selectOptions(level, 'Intermedio');
    expect(screen.getByLabelText('Escribe aquí')).not.toHaveFocus();
    expect(level).toHaveFocus();
  });

  it('se cierra con Escape, con ×, con "Listo" y con un clic fuera', async () => {
    const user = userEvent.setup();
    renderSolo();

    await openDialog(user);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await openDialog(user);
    await user.click(screen.getByRole('button', { name: 'Cerrar ajustes' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await openDialog(user);
    await user.click(screen.getByRole('button', { name: 'Listo' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await openDialog(user);
    await user.pointer({ keys: '[MouseLeft]', target: document.querySelector('.modal-backdrop') });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('un clic dentro del diálogo no lo cierra', async () => {
    const user = userEvent.setup();
    renderSolo();
    const dialog = await openDialog(user);
    await user.click(within(dialog).getByRole('heading', { name: 'Ajustes de práctica' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('al cerrar, el cursor vuelve al texto para seguir escribiendo', async () => {
    const user = userEvent.setup();
    renderSolo();
    await openDialog(user);
    await user.keyboard('{Escape}');
    expect(screen.getByLabelText('Escribe aquí')).toHaveFocus();
  });

  it('lo elegido se recuerda al volver a la práctica', async () => {
    const user = userEvent.setup();
    const { unmount } = renderSolo();
    const dialog = await openDialog(user);
    await user.selectOptions(within(dialog).getByRole('combobox', { name: /Al equivocarte/ }), 'EdClub');
    unmount();

    renderSolo();
    const again = await openDialog(user);
    expect(within(again).getByRole('combobox', { name: /Al equivocarte/ })).toHaveValue('edclub');
  });
});
