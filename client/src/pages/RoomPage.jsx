import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useGame } from '../game/GameContext.jsx';
import Lobby from '../components/Lobby.jsx';
import GameScreen from '../components/GameScreen.jsx';
import Ended from '../components/Ended.jsx';

function JoinPrompt({ code }) {
  const { joinRoom, savedName, toast, connection } = useGame();
  const navigate = useNavigate();
  const [name, setName] = useState(savedName);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await joinRoom(code, name);
      navigate(`/sala/${code}`, { replace: true });
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="landing">
      <header className="hero">
        <h1 className="logo small">MAFIJA</h1>
      </header>
      <form onSubmit={submit} className="panel landing-card stack">
        <h2>Kvietimas į žaidimą</h2>
        <p className="muted">
          Kambarys: <strong className="code-chip">{code}</strong>
        </p>
        <label className="field">
          Jūsų vardas
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={16} placeholder="Pvz. Tomas" required autoFocus />
        </label>
        <div className="row-gap">
          <button className="btn btn-red" disabled={busy || connection !== 'online'}>
            {busy ? 'Palaukite…' : 'Prisijungti'}
          </button>
          <Link to="/" className="btn btn-ghost">
            Į pradžią
          </Link>
        </div>
      </form>
    </main>
  );
}

export default function RoomPage() {
  const { code: rawCode } = useParams();
  const code = rawCode.toUpperCase();
  const { view, resuming } = useGame();

  if (resuming) return <p className="center-note loading">Jungiamasi prie kambario…</p>;
  if (!view || view.room.code !== code) return <JoinPrompt code={code} />;

  const { phase } = view.room;
  if (phase === 'lobby') return <Lobby />;
  if (phase === 'ended') return <Ended />;
  return <GameScreen />;
}
