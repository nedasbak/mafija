import { useEffect, useRef, useState } from 'react';
import { useGame } from '../game/GameContext.jsx';
import { SPLASH } from '../game/constants.js';

// Trumpas perėjimo užsklandos ekranas, kai prasideda naktis, diena ar balsavimas
export default function PhaseSplash() {
  const { view } = useGame();
  const phase = view.room.phase;
  const prev = useRef(phase);
  const [shown, setShown] = useState(null);

  useEffect(() => {
    if (prev.current !== phase && SPLASH[phase]) {
      setShown(phase);
      const id = setTimeout(() => setShown(null), 2200);
      prev.current = phase;
      return () => clearTimeout(id);
    }
    prev.current = phase;
  }, [phase]);

  if (!shown) return null;
  return (
    <div className={`splash splash-${shown}`} onClick={() => setShown(null)} role="status">
      <div>
        <h2>{SPLASH[shown].title}</h2>
        <p>{SPLASH[shown].sub}</p>
      </div>
    </div>
  );
}
