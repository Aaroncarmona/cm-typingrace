// Iniciales para la gota del cursor: primera letra de las dos primeras palabras,
// o las dos primeras letras si el nombre es de una sola palabra.
export function initials(name) {
  const words = String(name).trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  const letters =
    words.length >= 2 ? [...words[0]][0] + [...words[1]][0] : [...words[0]].slice(0, 2).join('');
  return letters.toUpperCase();
}
