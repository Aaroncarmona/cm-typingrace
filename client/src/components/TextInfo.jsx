import {
  LANG_LABELS,
  LEVEL_LABELS,
  LEVEL_STARS,
  THEME_ICONS,
  THEME_LABELS,
  THEME_TIPS,
} from '@typing/shared';
import { useTypewriter } from '../hooks/useTypewriter.js';

// "por Miguel de Cervantes · Don Quijote..." Los textos originales no llevan línea de autor.
export function authorLine(info) {
  if (info.author === 'Texto original') return '';
  return info.work ? `por ${info.author} · ${info.work}` : `por ${info.author}`;
}

/**
 * Ficha del texto, simple: etiquetas (tema, nivel, idioma), título, la frase con la que empiezas y el foco.
 *  - variant "card": debajo de la tarjeta en solitario.
 *  - variant "intro": sobre la tarjeta de las salas, antes de la cuenta regresiva, con animación de entrada
 *    (`animate`): las etiquetas aparecen una a una y la frase se va escribiendo.
 */
export default function TextInfo({ info, variant = 'card', animate = false, chips = null }) {
  const phrase = info ? `"${info.startPreview}..."` : '';
  const typed = useTypewriter(phrase, { enabled: animate, delay: 1100, speed: 32 });
  if (!info) return null;

  const stars = LEVEL_STARS[info.level] ?? 1;
  const author = authorLine(info);
  const tags = [
    <span key="theme" className="tag theme">
      <span aria-hidden="true">{THEME_ICONS[info.theme]}</span> {THEME_LABELS[info.theme]}
    </span>,
    <span key="level" className="tag level">
      {LEVEL_LABELS[info.level]}{' '}
      <span className="stars" role="img" aria-label={`${stars} de 3 estrellas`}>
        {'★'.repeat(stars)}
        {'☆'.repeat(3 - stars)}
      </span>
    </span>,
    <span key="lang" className="tag">
      <span aria-hidden="true">🌐</span> {LANG_LABELS[info.lang]}
    </span>,
  ];
  if (info.mode === 'time') {
    tags.push(
      <span key="time" className="tag">
        <span aria-hidden="true">⏱</span> {info.duration} s
      </span>,
    );
  }

  return (
    <section className={`text-info ${variant}${animate ? ' animate' : ''}`} aria-label="Ficha del texto">
      <div className="text-info-tags">
        {chips ??
          tags.map((tag, i) => (
            <span key={tag.key} className="tag-wrap" style={{ '--i': i }}>
              {tag}
            </span>
          ))}
      </div>

      <h3 className="text-info-title">{info.title}</h3>
      {author && <p className="text-info-author">{author}</p>}

      <p className="text-info-start" aria-label={`Empiezas con: ${phrase}`}>
        <span aria-hidden="true">
          Empiezas con <em>{typed}</em>
        </span>
      </p>
      {info.themeFallback && (
        <p className="text-info-note">No había textos de esa categoría aquí: salió uno al azar.</p>
      )}
      <p className="text-info-tip">
        <span aria-hidden="true">💡</span> {THEME_TIPS[info.theme]}
      </p>
    </section>
  );
}
