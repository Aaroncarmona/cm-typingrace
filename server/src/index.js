import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGameServer } from './app.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.resolve(here, '../../client/dist');
const port = Number(process.env.PORT) || 3001;

const server = createGameServer({ clientDist });
await server.listen(port, '0.0.0.0');
console.log(`Servidor listo en http://localhost:${port}`);
