import { useNavigate } from 'react-router-dom';
import { useGame } from '../game/GameContext.jsx';
import Avatar from './Avatar.jsx';
import Settings from './Settings.jsx';

export default function Lobby() {
  const { view, act, leaveRoom, toast } = useGame();
  const navigate = useNavigate();
  const { room, players, me } = view;
  const link = `${window.location.origin}/sala/${room.code}`;
  const { settings } = room;

  const missing = players.filter((p) => !p.ready);
  let startBlock = null;
  if (players.length < settings.minPlayers) startBlock = `Reikia bent ${settings.minPlayers} žaidėjų (dabar ${players.length})`;
  else if (missing.length) startBlock = `Dar nepasiruošę: ${missing.map((p) => p.name).join(', ')}`;

  async function copy(text, okMsg) {
    try {
      await navigator.clipboard.writeText(text);
      toast(okMsg, 'success');
    } catch {
      toast('Nepavyko nukopijuoti. Pažymėkite ir nukopijuokite ranka', 'error');
    }
  }

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Mafija', text: `Žaiskime Mafiją! Kambario kodas: ${room.code}`, url: link });
        return;
      } catch {
        /* vartotojas atšaukė */
      }
    }
    copy(link, 'Kvietimo nuoroda nukopijuota');
  }

  async function leave() {
    await leaveRoom();
    navigate('/');
  }

  const myPlayer = players.find((p) => p.id === me.id);

  return (
    <main className="screen lobby">
      <header className="topbar">
        <h1 className="logo small">MAFIJA</h1>
        <button className="btn btn-ghost btn-sm" onClick={leave}>
          Išeiti
        </button>
      </header>

      <section className="panel invite">
        <div>
          <span className="muted">Kambario kodas</span>
          <div className="room-code" onClick={() => copy(room.code, 'Kodas nukopijuotas')} title="Spustelėkite, kad nukopijuotumėte">
            {room.code}
          </div>
        </div>
        <div className="row-gap">
          <button className="btn btn-ghost" onClick={() => copy(link, 'Kvietimo nuoroda nukopijuota')}>
            🔗 Kopijuoti nuorodą
          </button>
          <button className="btn btn-gold" onClick={share}>
            Pakviesti
          </button>
        </div>
      </section>

      <div className="lobby-grid">
        <section className="panel">
          <h2>
            Žaidėjai{' '}
            <span className="muted">
              {players.length}/{settings.maxPlayers}
            </span>
          </h2>
          <ul className="player-rows">
            {players.map((p) => (
              <li key={p.id} className={`player-row ${p.connected ? '' : 'offline'}`}>
                <Avatar player={p} />
                <div className="player-main">
                  <strong>
                    {p.name} {p.id === me.id && <span className="tag">jūs</span>}
                  </strong>
                  <span className="muted small">{p.connected ? 'prisijungęs' : 'ryšys nutrūko…'}</span>
                </div>
                {p.isHost && <span className="tag tag-gold">👑 šeimininkas</span>}
                {!p.isHost && <span className={`tag ${p.ready ? 'tag-green' : 'tag-dim'}`}>{p.ready ? 'pasiruošęs' : 'nepasiruošęs'}</span>}
                {me.isHost && !p.isHost && (
                  <button className="icon-btn danger" title={`Pašalinti ${p.name}`} aria-label={`Pašalinti ${p.name}`} onClick={() => act('lobby:kick', { targetId: p.id })}>
                    ✕
                  </button>
                )}
              </li>
            ))}
          </ul>

          <div className="lobby-actions">
            {me.isHost ? (
              <>
                <button className="btn btn-red btn-lg btn-block" disabled={Boolean(startBlock)} onClick={() => act('game:start')}>
                  Pradėti žaidimą
                </button>
                {startBlock && <p className="muted small center">{startBlock}</p>}
              </>
            ) : (
              <>
                <button className={`btn btn-lg btn-block ${myPlayer?.ready ? 'btn-ghost' : 'btn-red'}`} onClick={() => act('lobby:ready', { ready: !myPlayer?.ready })}>
                  {myPlayer?.ready ? 'Nebesu pasiruošęs' : 'Esu pasiruošęs'}
                </button>
                <p className="muted small center">Žaidimą pradės šeimininkas</p>
              </>
            )}
          </div>
        </section>

        <Settings room={room} editable={me.isHost} playerCount={players.length} onChange={(patch) => act('lobby:settings', { settings: patch })} />
      </div>
    </main>
  );
}
