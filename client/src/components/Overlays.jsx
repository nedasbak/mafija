import { useEffect, useState } from 'react';
import { useGame } from '../game/GameContext.jsx';
import { sound } from '../game/sound.js';

export function Toasts() {
  const { toasts } = useGame();
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast-${t.type}`}>
          {t.message}
        </div>
      ))}
    </div>
  );
}

export function ConnectionBanner() {
  const { connection } = useGame();
  if (connection === 'online') return null;
  return (
    <div className="conn-banner" role="alert">
      {connection === 'connecting' ? 'Jungiamasi prie serverio…' : 'Ryšys nutrūko. Bandoma prisijungti iš naujo…'}
    </div>
  );
}

export function SoundControls() {
  const [s, setS] = useState(sound.state);
  useEffect(() => sound.subscribe(setS), []);
  return (
    <div className="sound-controls">
      <button
        className={`icon-btn ${s.sfx ? '' : 'off'}`}
        onClick={() => {
          sound.unlock();
          sound.setSfx(!s.sfx);
        }}
        title={s.sfx ? 'Išjungti garso efektus' : 'Įjungti garso efektus'}
        aria-label="Garso efektai"
        aria-pressed={s.sfx}
      >
        {s.sfx ? '🔊' : '🔇'}
      </button>
      <button
        className={`icon-btn ${s.music ? '' : 'off'}`}
        onClick={() => {
          sound.unlock();
          sound.setMusic(!s.music);
        }}
        title={s.music ? 'Išjungti muziką' : 'Įjungti muziką'}
        aria-label="Fono muzika"
        aria-pressed={s.music}
      >
        🎵
      </button>
    </div>
  );
}

export function Atmosphere() {
  return (
    <div className="atmosphere" aria-hidden="true">
      <div className="grain" />
      <div className="vignette" />
    </div>
  );
}
