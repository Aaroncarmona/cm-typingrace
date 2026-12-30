import { describe, it, expect } from 'vitest';
import { scrambleDisplay } from '../src/scramble.js';

const text = 'hola mundo bonito para todos los jugadores del juego';

describe('scrambleDisplay', () => {
  it('mantiene la longitud y los mismos caracteres', () => {
    const out = scrambleDisplay(text, 0);
    expect(out).toHaveLength(text.length);
    expect([...out].sort().join('')).toBe([...text].sort().join(''));
  });

  it('no toca lo ya escrito ni la palabra actual', () => {
    const out = scrambleDisplay(text, 2).join('');
    expect(out.slice(0, 4)).toBe('hola');
  });

  it('mezcla las palabras siguientes y conserva los espacios', () => {
    const out = scrambleDisplay(text, 0).join('');
    expect(out).not.toBe(text);
    expect(out.split(' ').map((w) => w.length)).toEqual(text.split(' ').map((w) => w.length));
  });

  it('es determinista', () => {
    expect(scrambleDisplay(text, 5)).toEqual(scrambleDisplay(text, 5));
  });

  it('no mezcla más allá del alcance', () => {
    const long = Array.from({ length: 40 }, () => 'palabra').join(' ');
    const out = scrambleDisplay(long, 0, 30).join('');
    expect(out.slice(-40)).toBe(long.slice(-40));
  });
});
