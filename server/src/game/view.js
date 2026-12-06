// Kiekvienam žaidėjui sudaromas ASMENINIS būsenos vaizdas.
// Klientas niekada negauna informacijos, kurios jam matyti negalima (kitų vaidmenų, naktinių veiksmų, nebaigto balsavimo).
const { ROLES, teamOf } = require('./roles');
const { recommendation } = require('./settings');

function canSeeRole(room, viewer, target) {
  if (!target.role) return false;
  if (viewer.id === target.id) return true;
  if (room.phase === 'ended') return true;
  if (room.phase === 'lobby') return false;
  if (viewer.role === 'mafia' && target.role === 'mafia') return true; // mafija pažįsta vienas kitą
  if (!viewer.alive && room.settings.spectate) return true; // stebėtojai mato viską
  if (!target.alive && room.settings.revealRoleOnDeath) return true;
  return false;
}

function viewFor(room, viewerId) {
  const viewer = room.getPlayer(viewerId);
  if (!viewer) return null;
  const inGame = room.phase !== 'lobby';

  const players = room.players.map((p) => ({
    id: p.id,
    name: p.name,
    color: p.color,
    connected: p.connected,
    ready: p.ready,
    alive: p.alive,
    isHost: room.isHost(p.id),
    role: canSeeRole(room, viewer, p) ? p.role : null,
    diedRound: p.alive ? null : p.diedRound,
    deathCause: p.alive ? null : p.deathCause,
    votesReceived: room.phase === 'ended' ? p.votesReceived : undefined,
  }));

  const roleDef = viewer.role ? ROLES[viewer.role] : null;
  const view = {
    serverNow: Date.now(),
    room: {
      code: room.code,
      phase: room.phase,
      phaseEndsAt: room.phaseEndsAt,
      round: room.round,
      hostId: room.hostId,
      settings: room.settings,
      recommendation: recommendation(room.players.length, room.settings),
    },
    players,
    me: {
      id: viewer.id,
      name: viewer.name,
      isHost: room.isHost(viewer.id),
      alive: viewer.alive,
      role: viewer.role,
      team: viewer.role ? teamOf(viewer.role) : null,
      roleInfo: roleDef && { name: roleDef.name, icon: roleDef.icon, description: roleDef.description },
      investigations: viewer.role === 'detective' ? room.investigations[viewer.id] || [] : [],
      notes: room.notes[viewer.id] || [],
      ammo: viewer.role === 'vigilante' ? viewer.ammo : null,
    },
    history: inGame ? room.history : [],
    chat: inGame ? room.chat.filter((m) => m.round === room.round) : [],
    // slapti pokalbiai: mafija mato tik savo, žuvusieji tik savo
    mafiaChat: inGame && viewer.role === 'mafia' ? room.mafiaChat.slice(-100) : [],
    ghostChat: inGame && !viewer.alive && room.settings.spectate ? room.ghostChat.slice(-100) : [],
  };

  if (room.phase === 'night') {
    const canAct = room.nightActors().some((a) => a.id === viewer.id);
    const def = canAct ? ROLES[viewer.role].night : null;
    const selectedId = room.night.actions[viewer.id] || null;
    view.night = {
      canAct,
      optional: Boolean(def && def.optional),
      action: def ? def.action : null,
      prompt: def ? def.prompt : null,
      targets: def ? room.nightTargets(viewer) : [],
      selectedId,
      locked: Boolean(selectedId) && !room.settings.allowChangeAction,
      // mafija mato tik savo komandos pasirinkimus
      teamPicks:
        viewer.alive && viewer.role === 'mafia'
          ? room.alive()
              .filter((p) => p.role === 'mafia' && room.night.actions[p.id])
              .map((p) => ({ playerId: p.id, targetId: room.night.actions[p.id] }))
          : [],
    };
  }

  if (room.phase === 'day') {
    view.day = {
      nominations: Object.entries(room.day.nominations).map(([nominatorId, targetId]) => ({ nominatorId, targetId })),
      iAmReady: room.day.ready.has(viewer.id),
      readyCount: room.alive().filter((p) => room.day.ready.has(p.id)).length,
      aliveCount: room.alive().length,
    };
  }

  if (room.phase === 'voting') {
    const mine = room.voting.votes[viewer.id];
    view.voting = {
      candidates: room.voting.candidates,
      revote: room.voting.revote,
      myVote: mine === undefined ? null : mine, // 'skip' arba žaidėjo id
      votedCount: Object.keys(room.voting.votes).length, // tik kiek, bet ne kas ir už ką
      aliveCount: room.alive().length,
    };
  }

  if (room.phase === 'results') view.results = room.lastVote;

  if (room.phase === 'ended') {
    view.ended = {
      winner: room.winner,
      rounds: room.round,
      durationMs: room.endedAt - room.startedAt,
      stats: room.stats,
      lastVote: room.lastVote,
    };
  }

  return view;
}

module.exports = { viewFor, canSeeRole };
