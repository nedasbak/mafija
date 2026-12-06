import { useNavigate } from 'react-router-dom';
import { useGame } from '../game/GameContext.jsx';
import { DEATH_CAUSE, ROLE_INFO, TEAM_NAME, formatDuration } from '../game/constants.js';
import Avatar from './Avatar.jsx';

export default function Ended() {
  const { view, act, leaveRoom } = useGame();
  const navigate = useNavigate();
  const { ended, players, me, room } = view;
  const won = me.team === ended.winner;
  const mafiaWon = ended.winner === 'mafia';
  const st = ended.stats;

  async function leave() {
    await leaveRoom();
    navigate('/');
  }

  const statItems = [
    ['Raundų', ended.rounds],
    ['Trukmė', formatDuration(ended.durationMs)],
    ['Mafijos aukų', st.mafiaKills],
    ['Gydytojo išgelbėjimų', st.saves],
    ['Detektyvo tyrimų', st.investigations],
    ['Šaulio šūvių', st.shots],
    ['Atitraukimų', st.blocks],
    ['Išvaryta balsavimu', st.votedOut],
    ['Dienų be aukų', st.noElimination],
  ];

  return (
    <main className={`screen ended ${mafiaWon ? 'mafia-win' : 'town-win'}`}>
      <section className="victory">
        <div className="victory-icon">{mafiaWon ? '🔪' : '🏙️'}</div>
        <h1>{mafiaWon ? 'Mafija laimėjo!' : 'Miestas laimėjo!'}</h1>
        <p className="muted">{won ? 'Jūsų komanda triumfavo. 🎉' : `Jūsų komanda (${TEAM_NAME[me.team]}) pralaimėjo.`}</p>
      </section>

      <section className="panel">
        <h2>Visi vaidmenys</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Žaidėjas</th>
                <th>Vaidmuo</th>
                <th>Likimas</th>
                <th>Balsų prieš</th>
              </tr>
            </thead>
            <tbody>
              {[...players]
                .sort((a, b) => (a.role === 'mafia' ? -1 : 1) - (b.role === 'mafia' ? -1 : 1))
                .map((p) => {
                  const r = ROLE_INFO[p.role];
                  return (
                    <tr key={p.id} className={p.id === me.id ? 'me' : ''}>
                      <td>
                        <span className="cell-player">
                          <Avatar player={p} size={30} dead={!p.alive} /> {p.name}
                        </span>
                      </td>
                      <td style={{ color: r.color }}>
                        {r.icon} {r.name}
                      </td>
                      <td>{p.alive ? 'išgyveno' : `${DEATH_CAUSE[p.deathCause]} (${p.diedRound}-ą raundą)`}</td>
                      <td>{p.votesReceived}</td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel">
        <h2>Statistika</h2>
        <div className="stat-grid">
          {statItems.map(([label, value]) => (
            <div className="stat" key={label}>
              <strong>{value}</strong>
              <span className="muted small">{label}</span>
            </div>
          ))}
        </div>
      </section>

      <div className="end-actions">
        {me.isHost ? (
          <button className="btn btn-red btn-lg" onClick={() => act('game:again')}>
            Žaisti dar kartą
          </button>
        ) : (
          <p className="muted">Laukiama, kol šeimininkas pradės naują žaidimą…</p>
        )}
        <button className="btn btn-ghost" onClick={leave}>
          Išeiti iš kambario
        </button>
      </div>
      <p className="muted small center">Kambarys {room.code}</p>
    </main>
  );
}
