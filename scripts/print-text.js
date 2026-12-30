import { pickText } from '@typing/shared';

const [lang = 'es', level = 'principiante', minLength = '0'] = process.argv.slice(2);
console.log(pickText({ lang, level, minLength: Number(minLength) }));
