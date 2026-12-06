import { useEffect, useState } from 'react';
import { useGame } from '../game/GameContext.jsx';
import { ACTION_TEXT } from '../game/constants.js';
import TargetGrid from './TargetGrid.jsx';
import ChatBox from './ChatBox.jsx';

export default function NightPanel() {
  const { view, act } = useGame();
  const { night, me, players, room, mafiaChat } = view;
  const [pick, setPick] = useState(night.selectedId);
  const [busy, setBusy] = useState(false);
  const byId = Object.fromEntries(players.map((p) => [p.id, p]));

  useEffect(() => setPick(night.selectedId), [night.selectedId, room.round]);

  if (!me.alive) {
    return (
      <section className="panel night-wait">
        <h2>Naktis</h2>
        <p className="muted">Jūs žuvote. {room.settings.spectate ? 'Galite stebėti, kaip klostosi įvykiai.' : 'Palaukite žaidimo pabaigos.'}</p>
      </section>
    );
  }

  if (!night.canAct) {
    const spent = me.role === 'vigilante';
    return (
      <>
        <section className="panel night-wait">
          <h2>{spent ? 'Kulkos nebeliko' : 'Miestas miega'}</h2>
          <p className="muted">
            {spent ? 'Savo vienintelę kulką jau panaudojote. Šią naktį galite tik laukti ryto.' : 'Užmerkite akis. Kažkas šią naktį budi, bet ne jūs. Palaukite ryto.'}
          </p>
        </section>
        {me.role === 'mafia' && <MafiaChat messages={mafiaChat} />}
      </>
    );
  }

  const text = ACTION_TEXT[night.action];
  const targets = players.filter((p) => night.targets.includes(p.id));
  const locked = night.locked;
  const passed = night.selectedId === 'pass';
  const changed = night.selectedId && pick !== night.selectedId;
  const badges = {};
  night.teamPicks.forEach((tp) => {
    badges[tp.targetId] = `🔪 ${byId[tp.playerId]?.name}`;
  });

  async function send(targetId) {
    setBusy(true);
    await act('night:action', { targetId });
    setBusy(false);
  }

  return (
    <>
      <section className="panel night-action">
        <h2>{night.prompt}</h2>
        <p className="muted">
          {me.role === 'mafia'
            ? `Pasirinkite auką kartu su komanda. ${room.settings.mafiaRule === 'unanimous' ? 'Reikia vienbalsio sprendimo.' : 'Nugali balsų dauguma.'}`
            : me.role === 'vigilante'
            ? 'Turite vieną kulką. Jei nušausite nekaltą, žus nekaltas. Galite ir nešauti.'
            : 'Jūsų pasirinkimas privatus.'}
        </p>

        <TargetGrid players={targets} selectedId={pick === 'pass' ? null : pick} onSelect={setPick} disabled={locked || busy} badges={badges} />

        {locked ? (
          <div className="confirmed">
            {passed ? 'Nusprendėte šią naktį nešauti.' : (<>{text.done}: <strong>{byId[night.selectedId]?.name}</strong>.</>)} Laukite ryto…
          </div>
        ) : (
          <>
            <button
              className="btn btn-red btn-lg btn-block"
              disabled={!pick || pick === 'pass' || busy || (night.selectedId && !changed)}
              onClick={() => send(pick)}
            >
              {night.selectedId && !passed ? 'Pakeisti pasirinkimą' : `${text.verb}${pick && pick !== 'pass' ? `: ${byId[pick]?.name}` : ''}`}
            </button>
            {night.optional && (
              <button className="btn btn-ghost btn-block" disabled={busy || passed} onClick={() => send('pass')}>
                {passed ? 'Nutarta nešauti (galite pakeisti)' : 'Šią naktį nešauti'}
              </button>
            )}
          </>
        )}
        {!locked && night.selectedId && !passed && (
          <p className="muted small center">Dabartinis pasirinkimas: {byId[night.selectedId]?.name}. Galite keisti, kol baigsis naktis.</p>
        )}
      </section>
      {me.role === 'mafia' && <MafiaChat messages={mafiaChat} />}
    </>
  );
}

function MafiaChat({ messages }) {
  return (
    <section className="panel mafia-chat">
      <h3>Mafijos pokalbis</h3>
      <p className="muted small">Slaptas. Šias žinutes mato tik mafijos nariai.</p>
      <ChatBox messages={messages} event="chat:mafia" canSend placeholder="Aptarkite auką…" emptyText="Aptarkite, ką šią naktį nužudyti." height={140} />
    </section>
  );
}
