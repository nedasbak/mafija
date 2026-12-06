import { useEffect, useRef, useState } from 'react';
import { useGame } from '../game/GameContext.jsx';
import { sound } from '../game/sound.js';

const PHASE_TOTAL = (room) =>
  ({
    roles: 10,
    results: 9,
    night: room.settings.nightSeconds,
    day: room.settings.discussionSeconds,
    voting: room.settings.votingSeconds,
  })[room.phase] || 0;

// Likęs laikas sekundėmis pagal serverio laikrodį
export function useCountdown(endsAt, offset) {
  const [left, setLeft] = useState(() => (endsAt ? Math.max(0, (endsAt - (Date.now() + offset)) / 1000) : 0));
  useEffect(() => {
    if (!endsAt) return setLeft(0);
    const update = () => setLeft(Math.max(0, (endsAt - (Date.now() + offset)) / 1000));
    update();
    const id = setInterval(update, 200);
    return () => clearInterval(id);
  }, [endsAt, offset]);
  return left;
}

export default function Timer() {
  const { view, offset } = useGame();
  const { room } = view;
  const left = useCountdown(room.phaseEndsAt, offset);
  const total = PHASE_TOTAL(room);
  const secs = Math.ceil(left);
  const lastTick = useRef(null);

  // Įspėjamasis tiksėjimas paskutines 5 sekundes
  useEffect(() => {
    if (room.phaseEndsAt && ['night', 'day', 'voting'].includes(room.phase) && secs > 0 && secs <= 5 && lastTick.current !== secs) {
      lastTick.current = secs;
      sound.play('tick');
    }
  }, [secs, room.phase, room.phaseEndsAt]);

  if (!room.phaseEndsAt || !total) return null;
  const R = 22;
  const C = 2 * Math.PI * R;
  const frac = Math.min(1, left / total);
  const urgent = secs <= 5;
  const mm = Math.floor(secs / 60);
  const ss = String(secs % 60).padStart(2, '0');

  return (
    <div className={`timer ${urgent ? 'urgent' : ''}`} role="timer" aria-label={`Liko ${secs} sekundžių`}>
      <svg width="56" height="56" viewBox="0 0 56 56">
        <circle cx="28" cy="28" r={R} className="timer-track" />
        <circle
          cx="28"
          cy="28"
          r={R}
          className="timer-arc"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - frac)}
          transform="rotate(-90 28 28)"
        />
      </svg>
      <span className="timer-text">
        {mm}:{ss}
      </span>
    </div>
  );
}
