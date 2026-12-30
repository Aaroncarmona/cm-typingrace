// Poderes del modo multijugador. Se ganan escribiendo sin fallos una palabra dorada. `self` te ayuda a ti; `hex` es un hechizo contra un rival.
export const GOLD_WORDS = 5; // palabras seguidas que forman una frase dorada

export const POWERS = {
  jump: {
    id: 'jump', kind: 'self', icon: '⏩', name: 'Salto',
    desc: 'Avanzas 12 caracteres de golpe.', jumpChars: 12,
  },
  shield: {
    id: 'shield', kind: 'self', icon: '🛡️', name: 'Escudo',
    desc: 'Eres inmune a los hechizos durante 15 s.', durationMs: 15000,
  },
  mercy: {
    id: 'mercy', kind: 'self', icon: '✨', name: 'Perdón',
    desc: 'Durante 10 s las teclas equivocadas se ignoran: ni cuentan ni te frenan.', durationMs: 10000,
  },
  easy: {
    id: 'easy', kind: 'self', icon: '🔡', name: 'Modo fácil',
    desc: 'Durante 10 s escribes en minúsculas y sin tildes, y los signos (. , ; etc.) se saltan solos.', durationMs: 10000,
  },
  fog: {
    id: 'fog', kind: 'hex', icon: '🌫️', name: 'Niebla',
    desc: 'Al rival se le borra el texto que viene durante 5 s.', durationMs: 5000,
  },
  scramble: {
    id: 'scramble', kind: 'hex', icon: '🔀', name: 'Revoltijo',
    desc: 'Se mezclan las letras de las próximas palabras del rival durante 7 s.', durationMs: 7000,
  },
  freeze: {
    id: 'freeze', kind: 'hex', icon: '🧊', name: 'Congelar',
    desc: 'El rival no puede escribir durante 2,5 s.', durationMs: 2500,
  },
  dots: {
    id: 'dots', kind: 'hex', icon: '🔴', name: 'Punto final',
    desc: 'Durante 10 s el rival debe terminar cada palabra con un punto antes del espacio.', durationMs: 10000,
  },
};

export const POWER_IDS = Object.keys(POWERS);
export const KIND_LABELS = { self: 'Ventaja', hex: 'Hechizo' };
