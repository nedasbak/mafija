import { useState } from 'react';
import { useGame } from '../game/GameContext.jsx';
import { ROLE_INFO } from '../game/constants.js';

export default function RolePanel() {
  const { view } = useGame();
  const { me, players, room } = view;
  // telefonuose pagal nutylėjimą suskleista, kad nestumtų veiksmų žemyn
  const [open, setOpen] = useState(() => window.innerWidth > 900);
  const role = ROLE_INFO[me.role];
  if (!role) return null;
  const byId = Object.fromEntries(players.map((p) => [p.id, p]));
  const mates = me.role === 'mafia' ? players.filter((p) => p.role === 'mafia' && p.id !== me.id) : [];

  return (
    <section className={`panel role-panel role-${me.team}`}>
      <button className="role-head" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="role-icon">{role.icon}</span>
        <span className="role-head-text">
          <span className="eyebrow">Jūsų vaidmuo</span>
          <strong style={{ color: role.color }}>{role.name}</strong>
        </span>
        <span className="chev" aria-hidden="true">
          {open ? '−' : '+'}
        </span>
      </button>
      {open && (
        <div className="role-body">
          <p>{me.roleInfo?.description}</p>
          {me.role === 'vigilante' && (
            <p>
              <strong>Kulkų liko:</strong> {me.ammo}
            </p>
          )}
          {mates.length > 0 && (
            <p>
              <strong>Jūsų komanda:</strong> {mates.map((m) => `${m.name}${m.alive ? '' : ' (žuvo)'}`).join(', ')}
            </p>
          )}
          {me.role === 'mafia' && mates.length === 0 && <p className="muted">Esate vienintelis mafijos narys.</p>}
          {me.role === 'detective' && (
            <div className="investigations">
              <strong>Tyrimų žurnalas</strong>
              {me.investigations.length === 0 && <p className="muted small">Tyrimų dar nebuvo.</p>}
              <ul>
                {me.investigations.map((i) => (
                  <li key={i.round} className={i.isMafia ? 'bad' : 'good'}>
                    {i.round}-a naktis: <strong>{byId[i.targetId]?.name}</strong> {i.isMafia ? 'yra MAFIJA' : 'nekaltas'}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {room.round > 0 && me.notes.length > 0 && (
            <p className="muted small">Atitraukė jus per naktis: {me.notes.map((n) => n.round).join(', ')}.</p>
          )}
        </div>
      )}
    </section>
  );
}
