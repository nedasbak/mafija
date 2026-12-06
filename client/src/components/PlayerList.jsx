import { useGame } from '../game/GameContext.jsx';
import { DEATH_CAUSE, ROLE_INFO } from '../game/constants.js';
import Avatar from './Avatar.jsx';

export default function PlayerList() {
  const { view } = useGame();
  const { players, me } = view;
  const nominations = view.day?.nominations || [];
  const nomCount = (id) => nominations.filter((n) => n.targetId === id).length;
  const verdict = Object.fromEntries(me.investigations.map((i) => [i.targetId, i.isMafia]));
  const aliveCount = players.filter((p) => p.alive).length;

  return (
    <section className="panel players-panel">
      <h3>
        Žaidėjai <span className="muted small">gyvi {aliveCount}/{players.length}</span>
      </h3>
      <ul className="player-rows compact">
        {players.map((p) => {
          const role = p.role ? ROLE_INFO[p.role] : null;
          const noms = nomCount(p.id);
          return (
            <li key={p.id} className={`player-row ${p.alive ? '' : 'dead'} ${p.connected ? '' : 'offline'}`}>
              <Avatar player={p} size={36} dead={!p.alive} />
              <div className="player-main">
                <strong>
                  {p.name}
                  {p.id === me.id && <span className="tag">jūs</span>}
                  {p.isHost && <span title="Šeimininkas"> 👑</span>}
                </strong>
                <span className="muted small">
                  {!p.alive
                    ? `${DEATH_CAUSE[p.deathCause] || 'žuvo'} (${p.diedRound}-ą raundą)`
                    : p.connected
                    ? 'gyvas'
                    : 'ryšys nutrūko…'}
                </span>
              </div>
              <span className="player-badges">
                {noms > 0 && <span className="tag tag-gold" title="Pasiūlyta balsavimui">⚖️ {noms}</span>}
                {p.id in verdict && <span className={`tag ${verdict[p.id] ? 'tag-red' : 'tag-green'}`}>{verdict[p.id] ? '🔪' : '✓'}</span>}
                {role && p.id !== me.id && (
                  <span className="role-chip" title={role.name}>
                    {role.icon}
                  </span>
                )}
                {!p.alive && !role && <span className="role-chip" title="Vaidmuo paslėptas">❓</span>}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
