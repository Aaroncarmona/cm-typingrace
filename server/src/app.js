import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'node:http';
import express from 'express';
import { Server } from 'socket.io';
import { GlobalChat } from './chat.js';
import { RoomManager } from './rooms.js';
import { registerSockets } from './sockets.js';

export function createGameServer({ clientDist, now, rng } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.get('/health', (_req, res) => res.json({ ok: true }));

  if (clientDist && fs.existsSync(path.join(clientDist, 'index.html'))) {
    app.use(express.static(clientDist));
    // Rutas del cliente (p. ej. /sala/ABCD) devuelven index.html.
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/socket.io')) return next();
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  const httpServer = createServer(app);
  const io = new Server(httpServer, { maxHttpBufferSize: 10_000 });

  const manager = new RoomManager({
    now,
    rng,
    onEvent: (code, type, payload) => {
      if (type === 'state') io.to(code).emit('room:state', payload);
      else if (type === 'progress') io.to(code).emit('game:progress', payload);
      else if (type === 'power') io.to(code).emit('game:power', payload);
    },
  });
  const chat = new GlobalChat({ now });
  registerSockets(io, manager, chat);

  return {
    app,
    httpServer,
    io,
    manager,
    chat,
    listen: (port, host) =>
      new Promise((resolve) => {
        httpServer.listen(port, host, () => resolve(httpServer.address().port));
      }),
    close: () =>
      new Promise((resolve) => {
        manager.dispose();
        io.close(() => resolve());
      }),
  };
}
