import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const backend = process.env.BACKEND_URL ?? 'http://localhost:3001';

export default defineConfig({
  plugins: [react()],
  server: {
    host: true, // accesible desde la red local
    proxy: {
      '/socket.io': { target: backend, ws: true },
      '/health': backend,
    },
  },
});
