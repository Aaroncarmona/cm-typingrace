import { useSyncExternalStore } from 'react';
import { audio } from '../audio/index.js';
import { ensureConnected, request, socket } from '../net.js';
import { loadName } from '../storage.js';

// Chat general: un único canal para todos los conectados. El estado vive fuera de React
// para que siga igual al cambiar de página (inicio, práctica, sala).

const ID_KEY = 'typing:clientId';
const MAX_MESSAGES = 100;

const initial = () => ({ messages: [], me: null, online: 0, open: false, seenId: 0, connected: false });
let state = initial();
let started = false;
const listeners = new Set();

const set = (patch) => {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
};

// Identificador propio de este navegador: permite reconocer "mis" mensajes tras recargar.
export function clientId() {
  try {
    let id = localStorage.getItem(ID_KEY);
    if (!id || !/^[\w-]{8,64}$/.test(id)) {
      id = globalThis.crypto?.randomUUID?.() ?? `c-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
      localStorage.setItem(ID_KEY, id);
    }
    return id;
  } catch {
    return `c-${Math.random().toString(36).slice(2, 14)}`;
  }
}

const lastId = (messages) => messages.at(-1)?.id ?? 0;

async function join() {
  try {
    const res = await request('chat:join', { clientId: clientId() });
    set({
      me: res.you,
      messages: res.chat.slice(-MAX_MESSAGES),
      online: res.online,
      connected: true,
      seenId: state.open ? lastId(res.chat) : Math.max(state.seenId, 0),
    });
  } catch {
    set({ connected: false });
  }
}

const onMessage = (msg) => {
  if (state.messages.some((m) => m.id === msg.id)) return;
  const messages = [...state.messages, msg].slice(-MAX_MESSAGES);
  set({ messages, seenId: state.open ? msg.id : state.seenId });
  if (msg.from !== state.me) audio.play('chat');
};

// Se llama una vez al abrir la app. Si la conexión se cae, al reconectar se vuelve a unir solo.
export function startChat() {
  if (started) return;
  started = true;
  socket.on('chat:message', onMessage);
  socket.on('chat:online', (online) => set({ online }));
  socket.on('connect', join);
  socket.on('disconnect', () => set({ connected: false, online: 0 }));
  ensureConnected().then(join, () => set({ connected: false }));
}

export async function sendChat(text) {
  const name = loadName().trim();
  if (!name) throw new Error('Escribe tu nombre para chatear.');
  await request('chat:send', { text, name });
}

export function setChatOpen(open) {
  set({ open, seenId: open ? lastId(state.messages) : state.seenId });
}

export const getChat = () => state;
const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
export const useChat = () => useSyncExternalStore(subscribe, getChat);

// Mensajes de otras personas que aún no has visto.
export const unreadCount = (s) => s.messages.filter((m) => m.id > s.seenId && m.from !== s.me).length;

// Solo para pruebas.
export function resetChat() {
  socket.off?.('chat:message', onMessage);
  started = false;
  state = initial();
  listeners.forEach((fn) => fn());
}
