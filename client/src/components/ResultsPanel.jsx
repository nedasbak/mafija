import { useGame } from '../game/GameContext.jsx';
import { ROLE_INFO } from '../game/constants.js';

export default function ResultsPanel() {
  const { view } = useGame();
  const { results, players } = view;
  const byId = Object.fromEntries(players.map((p) => [p.id, p]));
  const name = (id) => byId[id]?.name || '?';
  const max = Math.max(1, ...results.tally.map((t) => t.count), results.skipCount);
  const out = results.eliminatedId ? byId[results.eliminatedId] : null;
  const role = out?.role ? ROLE_INFO[out.role] : null;

  let headline;
  let tone = 'calm';
  if (out) {
    headline = (
      <>
        <strong>{out.name}</strong> išvarytas iš miesto{role ? ` (${role.icon} ${role.name})` : ''}.
      </>
    );
    tone = 'death';
  } else if (results.tie && results.revote) {
    headline = <>Lygiosios! Balsuojama dar kartą: {results.tiedIds.map(name).join(', ')}.</>;
    tone = 'alert';
  } else if (results.tie) {
    headline = <>Lygiosios. Niekas nepašalintas.</>;
  } else {
    headline = <>Miestas nesusitarė. Niekas nepašalintas.</>;
  }

  return (
    <section className="panel results">
      <h2>Balsavimo rezultatai</h2>
      <p className={`announce-text ${tone}`}>{headline}</p>

      <div className="tally">
        {results.tally.map((t) => (
          <div className="tally-row" key={t.id}>
            <span className="tally-name">{name(t.id)}</span>
            <div className="tally-bar">
              <i style={{ width: `${(t.count / max) * 100}%` }} />
            </div>
            <span className="tally-count">{t.count}</span>
          </div>
        ))}
        {results.skipCount > 0 && (
          <div className="tally-row">
            <span className="tally-name muted">Susilaikė</span>
            <div className="tally-bar">
              <i className="skip" style={{ width: `${(results.skipCount / max) * 100}%` }} />
            </div>
            <span className="tally-count">{results.skipCount}</span>
          </div>
        )}
      </div>

      <details className="vote-detail">
        <summary>Kas už ką balsavo</summary>
        <ul>
          {results.votes.map((v) => (
            <li key={v.voterId}>
              {name(v.voterId)} →{' '}
              {!v.voted ? <span className="muted">nebalsavo</span> : v.targetId ? name(v.targetId) : <span className="muted">susilaikė</span>}
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
