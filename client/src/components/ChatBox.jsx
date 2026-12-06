import { useEffect, useRef, useState } from 'react';
import { useGame } from '../game/GameContext.jsx';

// Bendras pokalbio langas: viešam dienos, slaptam mafijos ir žuvusiųjų pokalbiams
export default function ChatBox({ messages, event, canSend, placeholder, disabledText, emptyText, height }) {
  const { view, act } = useGame();
  const { players, me } = view;
  const [text, setText] = useState('');
  const logRef = useRef(null);
  const byId = Object.fromEntries(players.map((p) => [p.id, p]));

  // Slenkame tik pokalbio langą, ne visą puslapį
  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  async function send(e) {
    e.preventDefault();
    const value = text.trim();
    if (!value) return;
    setText('');
    const res = await act(event, { text: value });
    if (!res) setText(value);
  }

  return (
    <div className="chat">
      <div className="chat-log" ref={logRef} style={height ? { height } : undefined} aria-live="polite">
        {messages.length === 0 && <p className="muted small center">{emptyText || 'Kol kas tylu.'}</p>}
        {messages.map((m) => (
          <div key={m.id} className={`msg ${m.authorId === me.id ? 'mine' : ''}`}>
            <span className="msg-author" style={{ color: byId[m.authorId]?.color }}>
              {byId[m.authorId]?.name}
            </span>
            <span>{m.text}</span>
          </div>
        ))}
      </div>
      <form onSubmit={send} className="chat-form">
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder={canSend ? placeholder : disabledText} disabled={!canSend} aria-label="Žinutė" />
        <button className="btn btn-gold" disabled={!canSend || !text.trim()}>
          Siųsti
        </button>
      </form>
    </div>
  );
}
