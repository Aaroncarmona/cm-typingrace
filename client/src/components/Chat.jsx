import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { loadName, saveName } from '../storage.js';
import { sendChat, setChatOpen, unreadCount, useChat } from '../chat/store.js';

export const CHAT_MAX = 200;

const timeLabel = (at) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

// Burbujas: tus mensajes a la derecha y los de los demás a la izquierda. El nombre aparece arriba
// solo cuando escribe otra persona (una vez por grupo de mensajes seguidos); la hora, dentro de cada burbuja.
export function ChatPanel({ messages, me, onSend }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const listRef = useRef(null);

  // Se queda abajo con los mensajes nuevos, salvo que hayas subido a leer el historial.
  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const last = messages.at(-1);
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 90;
    if (nearBottom || last?.from === me) el.scrollTop = el.scrollHeight;
  }, [messages, me]);

  const submit = async (e) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean || sending) return;
    setSending(true);
    try {
      await onSend(clean);
      setText('');
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="chat-panel">
      <ol className="chat-list" ref={listRef} role="log" aria-live="polite" aria-label="Mensajes del chat general">
        {messages.length === 0 && <li className="chat-empty">Nadie ha escrito todavía. ¡Saluda!</li>}
        {messages.map((m, i) => {
          const mine = m.from === me;
          const showName = !mine && messages[i - 1]?.from !== m.from;
          return (
            <li key={m.id} className={`bubble-row ${mine ? 'mine' : 'theirs'}`}>
              {showName && (
                <span className="bubble-name" style={{ color: m.color }}>
                  {m.name}
                </span>
              )}
              <span className="bubble">
                <span className="bubble-text">{m.text}</span>
                <time dateTime={new Date(m.at).toISOString()}>{timeLabel(m.at)}</time>
              </span>
            </li>
          );
        })}
      </ol>
      <form className="chat-form" onSubmit={submit}>
        <input
          aria-label="Escribe un mensaje"
          placeholder="Escribe un mensaje…"
          value={text}
          maxLength={CHAT_MAX}
          autoComplete="off"
          onChange={(e) => setText(e.target.value)}
        />
        <button className="btn primary small" type="submit" disabled={!text.trim() || sending}>
          Enviar
        </button>
      </form>
      {error && <p className="error chat-error" role="alert">{error}</p>}
    </div>
  );
}

// Pide el nombre la primera vez, para que los demás sepan quién escribe.
function NameForm({ onDone }) {
  const [name, setName] = useState('');
  return (
    <form
      className="chat-name"
      onSubmit={(e) => {
        e.preventDefault();
        const clean = name.trim();
        if (!clean) return;
        saveName(clean);
        onDone(clean);
      }}
    >
      <p>¿Cómo te llamas? Así sabrán quién escribe.</p>
      <input aria-label="Tu nombre" placeholder="Ej. Luis" maxLength={16} value={name} onChange={(e) => setName(e.target.value)} />
      <button className="btn primary small" type="submit" disabled={!name.trim()}>
        Entrar al chat
      </button>
    </form>
  );
}

// Chat general: botón flotante siempre disponible, con contador de mensajes nuevos y de gente en línea.
export default function ChatDock() {
  const chat = useChat();
  const [name, setName] = useState(loadName);
  const unread = unreadCount(chat);

  useEffect(() => {
    if (chat.open) setName(loadName()); // por si lo guardaste en el inicio
  }, [chat.open]);

  return (
    <div className="chat-dock">
      {chat.open && (
        <section className="chat-window" aria-label="Chat general">
          <header>
            <span>
              <strong>Chat general</strong>
              <small className="chat-online">
                {chat.connected ? `👥 ${chat.online} en línea` : 'Conectando…'}
              </small>
            </span>
            <button type="button" className="chat-close" aria-label="Cerrar chat" onClick={() => setChatOpen(false)}>
              ×
            </button>
          </header>
          {name.trim() ? (
            <ChatPanel messages={chat.messages} me={chat.me} onSend={sendChat} />
          ) : (
            <NameForm onDone={setName} />
          )}
        </section>
      )}
      {!chat.open && (
        <button type="button" className="chat-toggle" onClick={() => setChatOpen(true)}>
          <span aria-hidden="true">💬</span> Chat
          {chat.connected && chat.online > 0 && <small className="chat-count">{chat.online} en línea</small>}
          {unread > 0 && (
            <span className="chat-unread" aria-label={`${unread} mensajes nuevos`}>
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </button>
      )}
    </div>
  );
}
