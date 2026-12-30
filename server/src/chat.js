import { createHmac, randomBytes } from 'node:crypto';
import { PLAYER_COLORS } from '@typing/shared';
import { RoomError, sanitizeChat, sanitizeName } from './validation.js';

export const CHAT_ROOM = 'chat:global'; // sala de socket.io a la que se une quien está en el chat
const HISTORY = 100; // mensajes que se guardan para quien se conecta después

// Color estable por nombre: así una persona se ve siempre igual.
export function colorFor(name) {
  let h = 0;
  for (const ch of name.toLowerCase()) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return PLAYER_COLORS[h % PLAYER_COLORS.length];
}

/**
 * Chat general: un único canal para todos los conectados, sin importar la sala.
 * Sin cuentas: cada navegador manda un identificador propio y el servidor lo convierte en un
 * código opaco (HMAC). Así el cliente sabe cuáles mensajes son suyos sin que nadie pueda
 * copiar el identificador de otro a partir de los mensajes.
 */
export class GlobalChat {
  constructor({ now = Date.now, secret = randomBytes(16) } = {}) {
    this.now = now;
    this.secret = secret;
    this.messages = [];
    this.seq = 0;
  }

  idFor(clientId) {
    if (typeof clientId !== 'string' || !/^[\w-]{8,64}$/.test(clientId)) {
      throw new RoomError('BAD_INPUT', 'Identificador no válido.');
    }
    return createHmac('sha256', this.secret).update(clientId).digest('hex').slice(0, 12);
  }

  post(chatId, rawName, rawText) {
    const name = sanitizeName(rawName);
    const text = sanitizeChat(rawText);
    this.seq += 1;
    const msg = { id: this.seq, from: chatId, name, color: colorFor(name), text, at: this.now() };
    this.messages.push(msg);
    if (this.messages.length > HISTORY) this.messages.shift();
    return msg;
  }
}
