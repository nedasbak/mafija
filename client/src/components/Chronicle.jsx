import { useGame } from '../game/GameContext.jsx';
import { ROLE_INFO } from '../game/constants.js';

// Visų ankstesnių įvykių santrauka: patogu tiems, kurie praleido diskusiją ar prisijungė iš naujo
export default function Chronicle() {
  const { view } = useGame();
  const { history, players } = view;
  const byId = Object.fromEntries(players.map((p) => [p.id, p]));
  if (history.length === 0) return null;

  const who = (id) => {
    const p = byId[id];
    const role = p?.role ? ROLE_INFO[p.role] : null;
    return `${p?.name || '?'}${role ? ` (${role.name})` : ''}`;
  };

  const lines = history
    .slice()
    .reverse()
    .map((h, i) => {
      if (h.type === 'night') {
        return {
          key: `n${h.round}-${i}`,
          label: `${h.round}-a naktis`,
          text: h.killedIds.length ? `Žuvo ${h.killedIds.map(who).join(' ir ')}` : 'Niekas nežuvo',
          bad: h.killedIds.length > 0,
        };
      }
      return {
        key: `v${h.round}-${i}`,
        label: `${h.round}-a diena`,
        text: h.eliminatedId ? `Išvarytas ${who(h.eliminatedId)}` : h.tie && h.revote ? 'Lygiosios, balsuota iš naujo' : h.tie ? 'Lygiosios, niekas neišvarytas' : 'Niekas neišvarytas',
        bad: Boolean(h.eliminatedId),
      };
    });

  return (
    <section className="panel chronicle">
      <details>
        <summary>Kronika</summary>
        <ul>
          {lines.map((l) => (
            <li key={l.key} className={l.bad ? 'bad' : ''}>
              <span className="eyebrow">{l.label}</span> {l.text}
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
