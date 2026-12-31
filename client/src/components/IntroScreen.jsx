import { useEffect, useState } from 'react';
import TextInfo from './TextInfo.jsx';

// Antes de la cuenta regresiva: misma tarjeta que la partida, con la ficha del texto en el centro
// (igual que luego el número de la cuenta) y una barra que se llena hasta que empieza.
export default function IntroScreen({ room }) {
  const total = room.introMs > 0 ? room.introMs : 5000;
  const [left, setLeft] = useState(total);

  useEffect(() => {
    const t0 = Date.now();
    setLeft(total);
    const id = setInterval(() => setLeft(Math.max(0, total - (Date.now() - t0))), 100);
    return () => clearInterval(id);
  }, [total, room.info]);

  const secs = Math.ceil(left / 1000);
  return (
    <div className="card intro-card" data-testid="intro-screen">
      {/* Líneas de texto difuminadas: el texto real se revela cuando empieza la cuenta regresiva. */}
      <div className="intro-skeleton" aria-hidden="true">
        {[92, 78, 96, 64].map((w, i) => (
          <span key={i} style={{ width: `${w}%` }} />
        ))}
      </div>

      <div className="overlay intro-overlay">
        <p className="intro-kicker">¡Prepárate!</p>
        <TextInfo info={room.info} variant="intro" animate />
        <div className="intro-timer">
          <div
            className="intro-bar"
            role="progressbar"
            aria-label="Tiempo para empezar"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={total - left}
          >
            <span style={{ animationDuration: `${total}ms` }} />
          </div>
          <span className="intro-secs">{secs} s</span>
        </div>
      </div>
    </div>
  );
}
