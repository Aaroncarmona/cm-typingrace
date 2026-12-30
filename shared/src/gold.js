import { GOLD_WORDS } from './powers.js';

// Frases doradas (estilo Guitar Hero): algunas frases de GOLD_WORDS palabras seguidas dan un poder
// a quien las escribe completas y sin fallos. Devuelve rangos [inicio, fin) en caracteres.
const hasLetters = (word) => /\p{L}/u.test(word);

export function makeGoldWords(text, rng = Math.random) {
  const words = [...text.matchAll(/\S+/g)].map((m) => [m.index, m.index + m[0].length]);
  const phraseOk = (i) =>
    words.slice(i, i + GOLD_WORDS).filter(([s, e]) => hasLetters(text.slice(s, e))).length >= GOLD_WORDS - 1;
  const gold = [];
  let i = 8 + Math.floor(rng() * 5); // la primera, hacia la 9.ª-13.ª palabra
  while (i + GOLD_WORDS <= words.length) {
    while (i + GOLD_WORDS <= words.length && !phraseOk(i)) i += 1; // evita frases de números o símbolos
    if (i + GOLD_WORDS > words.length) break;
    gold.push([words[i][0], words[i + GOLD_WORDS - 1][1]]);
    i += GOLD_WORDS + 10 + Math.floor(rng() * 9); // 10 a 18 palabras de descanso
  }
  return gold;
}
