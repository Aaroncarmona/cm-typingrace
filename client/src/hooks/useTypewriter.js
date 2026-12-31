import { useEffect, useState } from 'react';
import { prefersReducedMotion } from './useCountUp.js';

/**
 * Va "escribiendo" un texto letra a letra, tras una espera. Con `enabled: false` o con "reducir
 * movimiento" en el sistema, devuelve el texto completo al instante.
 */
export function useTypewriter(text, { enabled = true, delay = 0, speed = 30 } = {}) {
  const instant = !enabled || prefersReducedMotion();
  const [count, setCount] = useState(instant ? text.length : 0);

  useEffect(() => {
    if (instant) {
      setCount(text.length);
      return undefined;
    }
    setCount(0);
    let interval = null;
    const timer = setTimeout(() => {
      let i = 0;
      interval = setInterval(() => {
        i += 1;
        setCount(i);
        if (i >= text.length) clearInterval(interval);
      }, speed);
    }, delay);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [text, instant, delay, speed]);

  return text.slice(0, count);
}
