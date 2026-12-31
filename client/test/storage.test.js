// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { cleanSettings, loadSettings, saveSettings } from '../src/storage.js';
import { DEFAULT_SETTINGS } from '@typing/shared';

beforeEach(() => localStorage.clear());

describe('ajustes guardados', () => {
  it('sin nada guardado devuelve los de por defecto', () => {
    expect(loadSettings('solo')).toEqual(DEFAULT_SETTINGS);
  });

  it('guarda y recupera la última configuración', () => {
    const custom = { mode: 'time', lang: 'es', level: 'avanzado', themes: ['terror'], duration: 120, errorMode: 'retype', powersEnabled: false, powers: ['fog', 'jump'] };
    saveSettings('solo', custom);
    expect(loadSettings('solo')).toEqual({ ...custom, powers: ['jump', 'fog'] });
  });

  it('solitario y sala se guardan por separado', () => {
    saveSettings('solo', { ...DEFAULT_SETTINGS, mode: 'time' });
    saveSettings('room', { ...DEFAULT_SETTINGS, lang: 'en' });
    expect(loadSettings('solo')).toMatchObject({ mode: 'time', lang: 'es' });
    expect(loadSettings('room')).toMatchObject({ mode: 'race', lang: 'en' });
  });

  it('ignora datos corruptos o valores no válidos', () => {
    localStorage.setItem('typing:settings:solo', '{no es json');
    expect(loadSettings('solo')).toEqual(DEFAULT_SETTINGS);
    expect(cleanSettings({ mode: 'x', duration: 45, powers: ['laser', 'fog'], powersEnabled: 'si' })).toEqual({
      ...DEFAULT_SETTINGS,
      powers: ['fog'],
    });
    expect(cleanSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(cleanSettings('texto')).toEqual(DEFAULT_SETTINGS);
  });
});
