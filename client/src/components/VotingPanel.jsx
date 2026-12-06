import { useState } from 'react';
import { useGame } from '../game/GameContext.jsx';
import TargetGrid from './TargetGrid.jsx';
import ChatBox from './ChatBox.jsx';

export default function VotingPanel() {
  const { view, act } = useGame();
  const { voting, me, players, room, chat } = view;
  const [pick, setPick] = useState(null);
  const [busy, setBusy] = useState(false);
  const byId = Object.fromEntries(players.map((p) => [p.id, p]));
  const options = voting.candidates.map((id) => byId[id]).filter((p) => p && p.id !== me.id);
  const voted = voting.myVote !== null;

  async function cast(targetId) {
    setBusy(true);
    await act('vote:cast', { targetId });
    setBusy(false);
  }

  return (
    <div className="stack">
      <section className="panel voting">
        <h2>{voting.revote ? 'Pakartotinis balsavimas' : 'Balsavimas'}</h2>
        {voting.revote && <p className="alert-note">Buvo lygiosios. Balsuokite dar kartą tarp likusių kandidatų.</p>}
        <p className="muted">Balsai slapti, kol visi nubalsuos arba pasibaigs laikas.</p>

        {!me.alive ? (
          <p className="muted">Jūs žuvote ir balsuoti negalite.</p>
        ) : voted ? (
          <div className="confirmed">
            Jūsų balsas priimtas: <strong>{voting.myVote === 'skip' ? 'susilaikėte' : byId[voting.myVote]?.name}</strong>. Laukiame kitų…
          </div>
        ) : (
          <>
            {options.length > 0 ? <TargetGrid players={options} selectedId={pick} onSelect={setPick} disabled={busy} /> : <p className="muted">Nėra kandidatų, už kuriuos galėtumėte balsuoti.</p>}
            <button className="btn btn-red btn-lg btn-block" disabled={!pick || busy} onClick={() => cast(pick)}>
              {pick ? `Išvaryti: ${byId[pick]?.name}` : 'Pasirinkite kandidatą'}
            </button>
            {room.settings.allowSkipVote && (
              <button className="btn btn-ghost btn-block" disabled={busy} onClick={() => cast('skip')}>
                Susilaikyti
              </button>
            )}
          </>
        )}

        <div className="vote-progress" aria-label="Balsavimo eiga">
          <div className="vote-bar">
            <i style={{ width: `${(voting.votedCount / Math.max(1, voting.aliveCount)) * 100}%` }} />
          </div>
          <span className="muted small">
            Nubalsavo {voting.votedCount} iš {voting.aliveCount}
          </span>
        </div>
      </section>

      <section className="panel">
        <h3>Pokalbis</h3>
        <ChatBox messages={chat} event="day:chat" canSend={me.alive} placeholder="Paskutinis žodis…" disabledText="Žuvusieji rašyti negali" emptyText="Tylu." height={150} />
      </section>
    </div>
  );
}
