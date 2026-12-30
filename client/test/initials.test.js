import { describe, it, expect } from 'vitest';
import { initials } from '../src/initials.js';

describe('initials', () => {
  it('usa la inicial de las dos primeras palabras', () => {
    expect(initials('Aaron Carmona')).toBe('AC');
    expect(initials('  ana   maría  lópez ')).toBe('AM');
  });
  it('usa las dos primeras letras si es una palabra', () => {
    expect(initials('Luis')).toBe('LU');
    expect(initials('Z')).toBe('Z');
  });
  it('maneja vacíos y emojis', () => {
    expect(initials('   ')).toBe('?');
    expect(initials('😀x')).toBe('😀X');
  });
});
