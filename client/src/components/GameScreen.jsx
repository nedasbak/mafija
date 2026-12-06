import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGame } from '../game/GameContext.jsx';
import { PHASE_LABEL, ROLE_INFO } from '../game/constants.js';
import Timer from './Timer.jsx';
import RolePanel from './RolePanel.jsx';
import PlayerList from './PlayerList.jsx';
import RoleReveal from './RoleReveal.jsx';
import NightPanel from './NightPanel.jsx';
import DayPanel from './DayPanel.jsx';
import VotingPanel from './VotingPanel.jsx';
import ResultsPanel from './ResultsPanel.jsx';
import ChatBox from './ChatBox.jsx';
import Chronicle from './Chronicle.jsx';
import PhaseSplash from './PhaseSplash.jsx';

export default function GameScreen() {
  const { view, leaveRoom } = useGame();
  const navigate = useNavigate();
  const [confirmLeave, setConfirmLeave] = useState(false);
  const { room, me, ghostChat } = view;
  const role = ROLE_INFO[me.role];

  async function leave() {
    await leaveRoom();
    navigate('/');
  }

  const panel = {
    roles: <RoleReveal />,
    night: <NightPanel />,
    day: <DayPanel />,
    voting: <VotingPanel />,
    results: <ResultsPanel />,
  }[room.phase];

  const showGhostChat = !me.alive && room.settings.spectate && room.phase !== 'roles';

  return (
    <main className={`screen game phase-${room.phase}`}>
      <PhaseSplash />
      <header className="topbar game-top">
        <div className="phase-info">
          <div>
            <span className="eyebrow">{room.round > 0 ? `${room.round}-as raundas` : 'Pradžia'}</span>
            <strong className="phase-name">{PHASE_LABEL[room.phase]}</strong>
          </div>
        </div>
        <Timer />
        <div className="top-right">
          {role && (
            <span className="role-pill" style={{ borderColor: role.color }} title={`Jūsų vaidmuo: ${role.name}`}>
              {role.icon} {role.name}
            </span>
          )}
          {confirmLeave ? (
            <button className="btn btn-red btn-sm" onClick={leave}>
              Tikrai išeiti?
            </button>
          ) : (
            <button className="btn btn-ghost btn-sm" onClick={() => setConfirmLeave(true)} onBlur={() => setConfirmLeave(false)}>
              Išeiti
            </button>
          )}
        </div>
      </header>

      {!me.alive && room.phase !== 'roles' && <div className="dead-banner">Jūs žuvote{room.settings.spectate ? '. Galite stebėti žaidimą ir kalbėtis su kitais žuvusiaisiais' : ''}.</div>}

      <div className="game-grid">
        <div className="game-main">
          {panel}
          {showGhostChat && (
            <section className="panel ghost-panel">
              <h3>Kapinės</h3>
              <p className="muted small">Šį pokalbį mato tik žuvusieji. Gyvi žaidėjai jo nemato.</p>
              <ChatBox messages={ghostChat} event="chat:ghost" canSend placeholder="Rašykite žuvusiems…" emptyText="Čia ramu. Galite aptarti, kas iš tiesų yra mafija." height={150} />
            </section>
          )}
        </div>
        <aside className="game-side">
          <RolePanel />
          <PlayerList />
          <Chronicle />
        </aside>
      </div>
    </main>
  );
}
