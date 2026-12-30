import { createRateLimiter, RoomError } from './validation.js';

// Cuántos eventos por segundo acepta cada tipo antes de ignorarlos.
const LIMITS = { 'game:progress': 40, default: 10 };

export function registerSockets(io, manager) {
  io.on('connection', (socket) => {
    const limiters = new Map();
    const underLimit = (event) => {
      if (!limiters.has(event)) {
        limiters.set(event, createRateLimiter({ limit: LIMITS[event] ?? LIMITS.default, windowMs: 1000 }));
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

    socket.on('disconnect', leave);
  });
}
