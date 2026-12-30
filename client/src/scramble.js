// Mezcla las letras de las próximas palabras (poder "Revoltijo"). Solo cambia lo que se ve;
// lo que hay que escribir sigue siendo el texto original. Es determinista para no parpadear.
function rng(seed) {
  let a = seed + 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function scrambleDisplay(text, pos, span = 90) {
  const out = text.split('');
  const end = Math.min(text.length, pos + 1 + span);
  let i = pos + 1;
  while (i < text.length && text[i] !== ' ') i += 1; // el resto de la palabra actual no se toca
  while (i < end) {
    if (text[i] === ' ') {
      i += 1;
      continue;
    }
    let j = i;
    while (j < text.length && text[j] !== ' ') j += 1;
    const rand = rng(i);
    const letters = out.slice(i, j);
    for (let k = letters.length - 1; k > 0; k -= 1) {
      const r = Math.floor(rand() * (k + 1));
      [letters[k], letters[r]] = [letters[r], letters[k]];
    }
    out.splice(i, j - i, ...letters);
    i = j;
  }
  return out;
}
