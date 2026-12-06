import { Routes, Route, Navigate } from 'react-router-dom';
import { useGame } from './game/GameContext.jsx';
import { Atmosphere, ConnectionBanner, SoundControls, Toasts } from './components/Overlays.jsx';
import Landing from './pages/Landing.jsx';
import RoomPage from './pages/RoomPage.jsx';

export default function App() {
  const { view } = useGame();
  const phase = view?.room.phase || 'none';
  return (
    <div className="app" data-phase={phase}>
      <Atmosphere />
      <ConnectionBanner />
      <SoundControls />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/sala/:code" element={<RoomPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toasts />
    </div>
  );
}
