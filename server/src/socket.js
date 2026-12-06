const { Server } = require('socket.io');
const { RoomManager } = require('./game/rooms');
const { GameError } = require('./game/Room');
const { viewFor } = require('./game/view');

// Paprastas apsauga nuo spamo: ne daugiau kaip N įvykių per langą vienam sujungimui
function makeLimiter(max, windowMs) {
  let count = 0;
  let start = Date.now();
  return () => {
    const now = Date.now();
    if (now - start > windowMs) {
      start = now;
      count = 0;
    }
    count += 1;
    return count <= max;
  };
}

function attachSocketServer(httpServer, { clientUrl, onGameEnded }) {
  const io = new Server(httpServer, {
    cors: clientUrl ? { origin: clientUrl.split(',') } : undefined,
    maxHttpBufferSize: 10_000,
  });

  const rooms = new RoomManager({
    // Kiekvienam žaidėjui siunčiamas jo asmeninis vaizdas
    notify(room) {
      for (const p of room.players) {
        if (p.sockets.size === 0) continue;
        const view = viewFor(room, p.id);
        for (const sid of p.sockets) io.to(sid).emit('state', view);
      }
    },
    onEnded: onGameEnded,
    onKick(player) {
      for (const sid of player.sockets) {
        io.to(sid).emit('kicked');
        const s = io.sockets.sockets.get(sid);
        if (s) {
          s.data.roomCode = null;
          s.data.playerId = null;
        }
      }
    },
  });

  io.on('connection', (socket) => {
    const allowed = makeLimiter(40, 5000);

    // Apgaubia įvykio apdorojimą: tikrina limitą, klaidas paverčia atsakymu {ok:false, error}
    const handle = (event, fn) => {
      socket.on(event, (payload, ack) => {
        const reply = typeof ack === 'function' ? ack : () => {};
        if (!allowed()) return reply({ ok: false, error: 'Per daug užklausų. Palaukite akimirką' });
        try {
          const result = fn(payload && typeof payload === 'object' ? payload : {}) || {};
          reply({ ok: true, ...result });
        } catch (e) {
          if (e instanceof GameError || e.game) return reply({ ok: false, error: e.message });
          console.error(`Klaida (${event}):`, e);
          reply({ ok: false, error: 'Serverio klaida' });
        }
      });
    };

    // Dabartinis socket'o kambarys ir žaidėjas (nustatomi tik po autentifikacijos)
    const ctx = () => {
      const room = rooms.get(socket.data.roomCode);
      const player = room && room.getPlayer(socket.data.playerId);
      if (!room || !player) throw new GameError('Nesate jokiame kambaryje');
      return { room, player };
    };

    const bind = (room, player) => {
      leaveCurrent();
      socket.data.roomCode = room.code;
      socket.data.playerId = player.id;
      room.attachSocket(player, socket.id);
    };

    const leaveCurrent = () => {
      const room = rooms.get(socket.data.roomCode);
      const player = room && room.getPlayer(socket.data.playerId);
      if (room && player) room.detachSocket(player, socket.id);
      socket.data.roomCode = null;
      socket.data.playerId = null;
    };

    handle('room:create', ({ name }) => {
      const room = rooms.create();
      try {
        const player = room.addPlayer(name);
        bind(room, player);
        return { code: room.code, playerId: player.id, token: player.token };
      } catch (e) {
        room.destroy();
        rooms.rooms.delete(room.code);
        throw e;
      }
    });

    handle('room:join', ({ code, name }) => {
      const room = rooms.get(code);
      if (!room) throw new GameError('Kambarys su tokiu kodu nerastas');
      const player = room.addPlayer(name);
      bind(room, player);
      return { code: room.code, playerId: player.id, token: player.token };
    });

    // Prisijungimas iš naujo (perkrovus puslapį ar dingus ryšiui)
    handle('room:resume', ({ code, playerId, token }) => {
      const room = rooms.get(code);
      if (!room) throw new GameError('Kambarys nebeegzistuoja');
      const player = room.authenticate(String(playerId || ''), token);
      if (!player) throw new GameError('Sesija negalioja');
      bind(room, player);
      return { code: room.code, playerId: player.id };
    });

    handle('room:leave', () => {
      const { room, player } = ctx();
      leaveCurrent();
      room.leave(player.id);
    });

    handle('lobby:ready', ({ ready }) => {
      const { room, player } = ctx();
      room.setReady(player.id, ready);
    });

    handle('lobby:settings', ({ settings }) => {
      const { room, player } = ctx();
      room.updateSettings(player.id, settings);
    });

    handle('lobby:kick', ({ targetId }) => {
      const { room, player } = ctx();
      room.kick(player.id, String(targetId));
    });

    handle('game:start', () => {
      const { room, player } = ctx();
      room.startGame(player.id);
    });

    handle('game:again', () => {
      const { room, player } = ctx();
      room.playAgain(player.id);
    });

    handle('night:action', ({ targetId }) => {
      const { room, player } = ctx();
      room.submitNightAction(player.id, String(targetId));
    });

    handle('day:nominate', ({ targetId }) => {
      const { room, player } = ctx();
      room.nominate(player.id, String(targetId));
    });

    handle('day:ready', ({ ready }) => {
      const { room, player } = ctx();
      room.setReadyToVote(player.id, ready !== false);
    });

    handle('day:chat', ({ text }) => {
      const { room, player } = ctx();
      room.sendChat(player.id, text);
    });

    handle('chat:mafia', ({ text }) => {
      const { room, player } = ctx();
      room.sendMafiaChat(player.id, text);
    });

    handle('chat:ghost', ({ text }) => {
      const { room, player } = ctx();
      room.sendGhostChat(player.id, text);
    });

    handle('vote:cast', ({ targetId }) => {
      const { room, player } = ctx();
      room.castVote(player.id, String(targetId));
    });

    socket.on('disconnect', () => leaveCurrent());
  });

  return { io, rooms };
}

module.exports = { attachSocketServer };
