import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { sound } from './sound.js';

const GameContext = createContext(null);
const SESSION_KEY = 'mafija-session';
const NAME_KEY = 'mafija-name';

const storage = {
  get(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key, val) {
    try {
      if (val === null) localStorage.removeItem(key);
      else localStorage.setItem(key, val);
    } catch {
      /* ignoruojame */
    }
  },
};

const loadSession = () => {
  try {
    return JSON.parse(storage.get(SESSION_KEY));
  } catch {
    return null;
  }
};

// Vercel Socket.IO funkcijoms reikia WebSocket transporto (vietoj ilgo apklausimo).
const socket = io(import.meta.env.VITE_SERVER_URL || undefined, {
  autoConnect: false,
  transports: ['websocket'],
});

export function GameProvider({ children }) {
  const [connection, setConnection] = useState('connecting'); // connecting | online | offline
  const [resuming, setResuming] = useState(Boolean(loadSession()));
  const [view, setView] = useState(null);
  const [offset, setOffset] = useState(0); // serverio ir kliento laikrodžių skirtumas
  const [toasts, setToasts] = useState([]);
  const sessionRef = useRef(loadSession());
  const prev = useRef({ phase: null, alive: null });

  const toast = useCallback((message, type = 'info') => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t.slice(-3), { id, message, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);

  const saveSession = (s) => {
    sessionRef.current = s;
    storage.set(SESSION_KEY, s ? JSON.stringify(s) : null);
  };

  const emit = useCallback(
    (event, payload = {}) =>
      new Promise((resolve, reject) => {
        if (!socket.connected) return reject(new Error('Nėra ryšio su serveriu'));
        socket.timeout(8000).emit(event, payload, (err, res) => {
          if (err) return reject(new Error('Serveris neatsakė. Bandykite dar kartą'));
          if (!res?.ok) return reject(new Error(res?.error || 'Nežinoma klaida'));
          resolve(res);
        });
      }),
    []
  );

  // Ryšio valdymas ir automatinis prisijungimas iš naujo
  useEffect(() => {
    const resume = async () => {
      const s = sessionRef.current;
      if (!s) return setResuming(false);
      try {
        await emit('room:resume', s);
      } catch (e) {
        if (/nebeegzistuoja|negalioja/.test(e.message)) {
          saveSession(null);
          setView(null);
          toast(e.message, 'error');
        }
      } finally {
        setResuming(false);
      }
    };
    const onConnect = () => {
      setConnection('online');
      resume();
    };
    const onDisconnect = () => setConnection('offline');
    const onState = (v) => {
      setOffset(v.serverNow - Date.now());
      setView(v);
    };
    const onKicked = () => {
      saveSession(null);
      setView(null);
      toast('Šeimininkas jus pašalino iš kambario', 'error');
    };
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onDisconnect);
    socket.on('state', onState);
    socket.on('kicked', onKicked);
    socket.connect();
    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onDisconnect);
      socket.off('state', onState);
      socket.off('kicked', onKicked);
      socket.disconnect();
    };
  }, [emit, toast]);

  // Garso efektai pagal būsenos pasikeitimus
  useEffect(() => {
    if (!view) {
      prev.current = { phase: null, alive: null };
      return;
    }
    const { phase } = view.room;
    const aliveCount = view.players.filter((p) => p.alive).length;
    const before = prev.current;
    if (before.phase !== null && before.phase !== phase) {
      if (phase === 'night') sound.play('night');
      else if (phase === 'day') sound.play('day');
      else if (phase === 'voting') sound.play('voteStart');
      else if (phase === 'ended') sound.play(view.me.team === view.ended?.winner ? 'win' : 'lose');
      // telefono vibracija, kai laikas veikti (kur palaikoma)
      try {
        if (navigator.vibrate) {
          if (phase === 'voting') navigator.vibrate([120, 60, 120]);
          else if (phase === 'day') navigator.vibrate(150);
          else if (phase === 'night' && view.night?.canAct) navigator.vibrate(250);
        }
      } catch {
        /* vibracija nekritinė */
      }
    }
    if (before.alive !== null && aliveCount < before.alive && phase !== 'ended') sound.play('eliminated');
    prev.current = { phase, alive: aliveCount };
  }, [view]);

  /* ----------- veiksmai ----------- */

  const enter = useCallback(
    async (event, payload) => {
      sound.unlock();
      const res = await emit(event, payload);
      saveSession({ code: res.code, playerId: res.playerId, token: res.token });
      storage.set(NAME_KEY, payload.name);
      return res.code;
    },
    [emit]
  );

  const createRoom = useCallback((name) => enter('room:create', { name }), [enter]);
  const joinRoom = useCallback((code, name) => enter('room:join', { code, name }), [enter]);

  const leaveRoom = useCallback(async () => {
    try {
      await emit('room:leave');
    } catch {
      /* vis tiek išvalome vietinę sesiją */
    }
    saveSession(null);
    setView(null);
  }, [emit]);

  // Paprastas veiksmas su klaidos pranešimu
  const act = useCallback(
    async (event, payload) => {
      try {
        sound.unlock();
        return await emit(event, payload);
      } catch (e) {
        toast(e.message, 'error');
        return null;
      }
    },
    [emit, toast]
  );

  const value = useMemo(
    () => ({
      connection,
      resuming,
      view,
      offset,
      toasts,
      toast,
      savedName: storage.get(NAME_KEY) || '',
      createRoom,
      joinRoom,
      leaveRoom,
      act,
    }),
    [connection, resuming, view, offset, toasts, toast, createRoom, joinRoom, leaveRoom, act]
  );

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export const useGame = () => useContext(GameContext);
