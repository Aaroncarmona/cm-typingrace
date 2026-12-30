import { io } from 'socket.io-client';

// Un único socket por pestaña. Se conecta al primer uso.
export const socket = io({ autoConnect: false });

export function ensureConnected() {
  if (socket.connected) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error('No se pudo conectar con el servidor.'));
    }, 5000);
    const onConnect = () => {
      cleanup();
      resolve();
    };
    const cleanup = () => {
      clearTimeout(timer);
      socket.off('connect', onConnect);
    };
    socket.on('connect', onConnect);
    socket.connect();
  });
}

// Envía un evento y devuelve la respuesta; rechaza con un mensaje legible si falla.
export async function request(event, payload = {}) {
  await ensureConnected();
  return new Promise((resolve, reject) => {
    socket.timeout(5000).emit(event, payload, (err, res) => {
      if (err) return reject(new Error('El servidor no responde.'));
      if (!res?.ok) return reject(new Error(res?.message ?? 'Algo salió mal.'));
      resolve(res);
    });
  });
}
