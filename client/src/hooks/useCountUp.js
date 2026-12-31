import { useEffect, useState } from 'react';

// ¿El sistema pide menos animación? Entonces los números aparecen ya en su valor final.
export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const easeOut = (p) => 1 - (1 - p) ** 3;

/**
 * Número que sube de `from` a `to` con una animación suave, tras un `delay`.
 * Sirve para ver cómo se suman los puntos.
 */
export function useCountUp(to, { from = 0, duration = 1100, delay = 0 } = {}) {
  const [value, setValue] = useState(prefersReducedMotion() ? to : from);

  useEffect(() => {
    if (prefersReducedMotion() || from === to) {
      setValue(to);
      return undefined;
    }
    setValue(from);
    let interval = null;
    const timer = setTimeout(() => {
      const t0 = Date.now();
      interval = setInterval(() => {
        const p = Math.min(1, (Date.now() - t0) / duration);
        setValue(Math.round(from + (to - from) * easeOut(p)));
        if (p >= 1) clearInterval(interval);
      }, 30);
    }, delay);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [to, from, duration, delay]);

  return value;
}
