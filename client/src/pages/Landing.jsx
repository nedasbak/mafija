import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useGame } from '../game/GameContext.jsx';
import HowToPlay from '../components/HowToPlay.jsx';

export default function Landing() {
  const { createRoom, joinRoom, savedName, view, toast, connection } = useGame();
  const navigate = useNavigate();
  const [mode, setMode] = useState(null); // 'create' | 'join'
  const [name, setName] = useState(savedName);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const roomCode = mode === 'create' ? await createRoom(name) : await joinRoom(code, name);
      navigate(`/sala/${roomCode}`);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="landing">
      <header className="hero">
        <span className="eyebrow">Čikaga · 1931</span>
        <h1 className="logo">MAFIJA</h1>
        <p className="tagline">Susirinkite draugus. Vienas iš jūsų nėra tas, kuo apsimeta.</p>
      </header>

      <section className="panel landing-card">
        {view && (
          <Link to={`/sala/${view.room.code}`} className="btn btn-gold btn-block return-btn">
            ↩ Grįžti į kambarį {view.room.code}
          </Link>
        )}

        {!mode && (
          <div className="choice">
            <button className="btn btn-red btn-lg" onClick={() => setMode('create')}>
              Kurti žaidimą
            </button>
            <button className="btn btn-ghost btn-lg" onClick={() => setMode('join')}>
              Prisijungti
            </button>
          </div>
        )}

        {mode && (
          <form onSubmit={submit} className="stack">
            <h2>{mode === 'create' ? 'Naujas žaidimas' : 'Prisijungti prie žaidimo'}</h2>
            {mode === 'join' && (
              <label className="field">
                Kambario kodas
                <input
                  className="code-input"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5))}
                  placeholder="ABCDE"
                  autoCapitalize="characters"
                  autoComplete="off"
                  autoFocus
                  required
                />
              </label>
            )}
            <label className="field">
              Jūsų vardas
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Pvz. Tomas" maxLength={16} required autoFocus={mode === 'create'} />
            </label>
            <div className="row-gap">
              <button className="btn btn-red" disabled={busy || connection !== 'online'}>
                {busy ? 'Palaukite…' : mode === 'create' ? 'Sukurti kambarį' : 'Prisijungti'}
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setMode(null)}>
                Atgal
              </button>
            </div>
          </form>
        )}
      </section>

      <HowToPlay />
    </main>
  );
}
