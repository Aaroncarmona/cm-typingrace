import { CHAT_ROOM } from './chat.js';
import { createRateLimiter, RoomError } from './validation.js';

// Cuántos eventos acepta cada tipo por ventana de tiempo antes de rechazarlos.
const LIMITS = {
  'game:progress': { limit: 40, windowMs: 1000 },
  'chat:send': { limit: 5, windowMs: 5000 }, // máx. 5 mensajes cada 5 s
  default: { limit: 10, windowMs: 1000 },
};

export function registerSockets(io, manager, chat) {
  const onlineCount = () => io.sockets.adapter.rooms.get(CHAT_ROOM)?.size ?? 0;

  io.on('connection', (socket) => {
    const limiters = new Map();
    const underLimit = (event) => {
      if (!limiters.has(event)) {
        limiters.set(event, createRateLimiter(LIMITS[event] ?? LIMITS.default));
      }
      return limiters.get(event)(socket.id);
    };

    const handle = (event, fn) => {
      socket.on(event, (payload, ack) => {
        const reply = typeof ack === 'function' ? ack : () => {};
        try {
          if (!underLimit(event)) throw new RoomError('RATE_LIMIT', 'Vas demasiado rápido.');
          const data = payload !== null && typeof payload === 'object' ? payload : {};
          reply({ ok: true, ...(fn(data) ?? {}) });
        } catch (err) {
          if (err instanceof RoomError) reply({ ok: false, error: err.code, message: err.message });
          else {
            console.error(`[${event}]`, err);
            reply({ ok: false, error: 'INTERNAL', message: 'Error interno del servidor.' });
          }
        }
      });
    };

    const leave = () => {
      const code = manager.leave(socket.id);
      if (code) socket.leave(code);
      return code;
    };

    handle('room:create', ({ name, settings }) => {
      const room = manager.create(socket.id, name, settings);
      socket.join(room.code);
      return { you: socket.id, state: room.toPublic() };
    });

    handle('online:play', ({ name, settings }) => {
      const room = manager.quickMatch(socket.id, name, settings);
      socket.join(room.code);
      return { you: socket.id, state: room.toPublic() };
    });

    handle('online:info', () => manager.onlineInfo());

    // Chat general: al unirse recibes el historial y cuántas personas hay conectadas.
    handle('chat:join', ({ clientId }) => {
      socket.data.chatId = chat.idFor(clientId);
      socket.join(CHAT_ROOM);
      io.to(CHAT_ROOM).emit('chat:online', onlineCount());
      return { you: socket.data.chatId, chat: chat.messages, online: onlineCount() };
    });

    handle('chat:send', ({ text, name }) => {
      if (!socket.data.chatId) throw new RoomError('NOT_JOINED', 'Conectando con el chat…');
      io.to(CHAT_ROOM).emit('chat:message', chat.post(socket.data.chatId, name, text));
    });

    handle('room:ready', ({ ready }) => {
      manager.requireRoom(socket.id).setReady(socket.id, ready === true);
    });

    handle('room:join', ({ code, name }) => {
      const room = manager.join(code, socket.id, name);
      socket.join(room.code);
      return { you: socket.id, state: room.toPublic() };
    });

    handle('room:sync', () => {
      const room = manager.requireRoom(socket.id);
      return { you: socket.id, state: room.toPublic() };
    });

    handle('room:leave', () => {
      leave();
    });

    handle('room:settings', (settings) => {
      manager.requireRoom(socket.id).setSettings(socket.id, settings);
    });

    handle('game:start', () => {
      manager.requireRoom(socket.id).start(socket.id);
    });

    handle('game:progress', (data) => {
      manager.roomOf(socket.id)?.progress(socket.id, data);
    });

    handle('power:use', () => manager.requireRoom(socket.id).usePower(socket.id));

    handle('room:lobby', () => {
      manager.requireRoom(socket.id).backToLobby(socket.id);
    });

    socket.on('disconnect', () => {
      leave();
      if (socket.data.chatId) io.to(CHAT_ROOM).emit('chat:online', onlineCount());
    });
  });
}
