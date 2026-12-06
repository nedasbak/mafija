import { useGame } from '../game/GameContext.jsx';
import { ROLE_INFO, TEAM_NAME } from '../game/constants.js';

export default function RoleReveal() {
  const { view } = useGame();
  const { me, players } = view;
  const role = ROLE_INFO[me.role];
  const mates = players.filter((p) => p.role === 'mafia' && p.id !== me.id);

  return (
    <section className="panel reveal">
      <span className="eyebrow">Asmens byla</span>
      <div className={`reveal-card team-${me.team}`}>
        <span className="stamp">SLAPTA</span>
        <div className="reveal-icon">{role.icon}</div>
        <h2>{role.name}</h2>
        <span className="tag">Komanda: {TEAM_NAME[me.team]}</span>
        <p>{me.roleInfo.description}</p>
        {me.role === 'mafia' && (
          <p className="mates">
            {mates.length ? (
              <>
                <strong>Jūsų bendrai:</strong> {mates.map((m) => m.name).join(', ')}
              </>
            ) : (
              'Esate vienintelis mafijos narys.'
            )}
          </p>
        )}
      </div>
      <p className="muted center">Niekam neparodykite savo ekrano. Netrukus prasidės pirma naktis…</p>
    </section>
  );
}
