import { useGame } from '../game/GameContext.jsx';
import { CALM_LINES, DEATH_LINES, DEATH_LINES_PLURAL, ROLE_INFO, pick } from '../game/constants.js';
import TargetGrid from './TargetGrid.jsx';
import ChatBox from './ChatBox.jsx';

export default function DayPanel() {
  const { view, act } = useGame();
  const { me, players, room, day, history, chat } = view;
  const byId = Object.fromEntries(players.map((p) => [p.id, p]));
  const night = history.find((h) => h.type === 'night' && h.round === room.round);
  const victims = (night?.killedIds || []).map((id) => byId[id]).filter(Boolean);
  const label = (p) => `${p.name}${p.role ? ` (${ROLE_INFO[p.role].icon} ${ROLE_INFO[p.role].name})` : ''}`;
  const fresh = me.investigations.find((i) => i.round === room.round);
  const blocked = me.notes.find((n) => n.round === room.round && n.type === 'blocked');
  const alive = players.filter((p) => p.alive);
  const nominatedByMe = day.nominations.find((n) => n.nominatorId === me.id)?.targetId || null;
  const counts = {};
  day.nominations.forEach((n) => (counts[n.targetId] = (counts[n.targetId] || 0) + 1));
  const badges = Object.fromEntries(Object.entries(counts).map(([id, c]) => [id, `⚖️ ${c}`]));

  let line;
  if (victims.length === 0) line = pick(CALM_LINES, room.round);
  else if (victims.length === 1) line = pick(DEATH_LINES, room.round + victims[0].name.length)(label(victims[0]));
  else line = pick(DEATH_LINES_PLURAL, room.round)(victims.map(label).join(' ir '));

  return (
    <div className="stack">
      <section className={`panel announce ${victims.length ? 'death' : 'calm'}`}>
        <span className="eyebrow">{room.round}-oji diena</span>
        <p className="announce-text">{line}</p>
        {fresh && (
          <p className={`private-note ${fresh.isMafia ? 'bad' : 'good'}`}>
            Jūsų tyrimas: <strong>{byId[fresh.targetId]?.name}</strong> {fresh.isMafia ? 'yra MAFIJOS narys!' : 'yra nekaltas.'}
          </p>
        )}
        {blocked && <p className="private-note">Praėjusią naktį kažkas jus užsiėmė, todėl jūsų gebėjimas neveikė.</p>}
      </section>

      <section className="panel">
        <h3>Diskusija</h3>
        <ChatBox messages={chat} event="day:chat" canSend={me.alive} placeholder="Ką manote?" disabledText="Žuvusieji į bendrą pokalbį rašyti negali" emptyText="Dar niekas nepradėjo. Būkite pirmi." />
      </section>

      {me.alive && (
        <section className="panel">
          <h3>Ką įtariate?</h3>
          <p className="muted small">Pasiūlytieji pateks į balsavimą. Jei niekas nepasiūlytas, balsuojama už visus. Paspauskite dar kartą, kad atšauktumėte.</p>
          <TargetGrid players={alive.filter((p) => p.id !== me.id)} selectedId={nominatedByMe} onSelect={(id) => act('day:nominate', { targetId: id })} badges={badges} />
          <button className={`btn btn-block ${day.iAmReady ? 'btn-ghost' : 'btn-red'}`} onClick={() => act('day:ready', { ready: !day.iAmReady })}>
            {day.iAmReady ? `Laukiame kitų (${day.readyCount}/${day.aliveCount}) · atšaukti` : `Pasiruošęs balsuoti (${day.readyCount}/${day.aliveCount})`}
          </button>
          <p className="muted small center">Balsavimas prasideda anksčiau, kai to nori daugiau nei pusė žaidėjų.</p>
        </section>
      )}
    </div>
  );
}
