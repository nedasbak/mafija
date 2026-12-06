const crypto = require('crypto');
const { ROLES, TEAMS, teamOf } = require('./roles');
const settingsLib = require('./settings');

const ROLES_REVEAL_MS = 10_000;
const RESULTS_MS = 9_000;
const NIGHT_EARLY_END_MS = [2_000, 4_500]; // atsitiktinė pauzė, kai visi suveikė (kad laikas neišduotų vaidmenų)
const LOBBY_DISCONNECT_GRACE_MS = 60_000;
const HOST_TRANSFER_GRACE_MS = 20_000;
const CHAT_MIN_INTERVAL_MS = 700;
const COLORS = [
  '#b91c1c', '#c2410c', '#a16207', '#4d7c0f', '#15803d', '#0f766e', '#0369a1', '#1d4ed8',
  '#6d28d9', '#a21caf', '#be185d', '#9f1239', '#57534e', '#0e7490', '#7c2d12', '#365314',
  '#4338ca', '#86198f', '#065f46', '#92400e',
];

class GameError extends Error {}
const fail = (msg) => {
  throw new GameError(msg);
};

class Room {
  // hooks: { notify(room), onEnded(room), onEmpty(room), onKick(player) }
  constructor(code, hooks = {}) {
    this.code = code;
    this.hooks = hooks;
    this.createdAt = Date.now();
    this.players = [];
    this.hostId = null;
    this.settings = { ...settingsLib.DEFAULT_SETTINGS };
    this.resetGameState();
    this.phase = 'lobby'; // lobby | roles | night | day | voting | results | ended
    this.phaseEndsAt = null;
    this.phaseSeq = 0;
    this.timer = null;
    this.earlyTimer = null;
  }

  resetGameState() {
    this.round = 0;
    this.winner = null;
    this.history = []; // vieši įvykiai (naktys, balsavimai)
    this.chat = [];
    this.mafiaChat = []; // naktinis mafijos pokalbis
    this.ghostChat = []; // žuvusiųjų pokalbis
    this.notes = {}; // privatūs pranešimai žaidėjams (pvz. buvo atitrauktas)
    this.night = null;
    this.day = null;
    this.voting = null;
    this.lastVote = null;
    this.investigations = {}; // detektyvo id -> [{round, targetId, isMafia}]
    this.startedAt = null;
    this.endedAt = null;
    this.stats = null;
  }

  /* ------------------------- pagalbinės ------------------------- */

  notify() {
    if (this.hooks.notify) this.hooks.notify(this);
  }

  getPlayer(id) {
    return this.players.find((p) => p.id === id) || null;
  }

  requirePlayer(id) {
    return this.getPlayer(id) || fail('Žaidėjas nerastas');
  }

  alive() {
    return this.players.filter((p) => p.alive);
  }

  isHost(id) {
    return this.hostId === id;
  }

  clearTimers() {
    clearTimeout(this.timer);
    clearTimeout(this.earlyTimer);
    this.timer = null;
    this.earlyTimer = null;
  }

  destroy() {
    this.clearTimers();
    this.players.forEach((p) => clearTimeout(p.dcTimer));
  }

  // Nustato naują fazę ir paleidžia jos laikmatį. Pasenę laikmačiai ignoruojami per phaseSeq.
  setPhase(phase, ms, onTimeout) {
    this.clearTimers();
    this.phase = phase;
    this.phaseSeq += 1;
    const seq = this.phaseSeq;
    this.phaseEndsAt = ms ? Date.now() + ms : null;
    if (ms && onTimeout) {
      this.timer = setTimeout(() => {
        if (this.phaseSeq !== seq) return;
        onTimeout();
      }, ms);
    }
  }

  /* ------------------------- žaidėjai ir jungtys ------------------------- */

  static cleanName(raw) {
    const name = String(raw || '').replace(/\s+/g, ' ').trim();
    if (name.length < 2) fail('Vardas turi būti bent 2 simbolių');
    if (name.length > 16) fail('Vardas per ilgas (daugiausia 16 simbolių)');
    return name;
  }

  addPlayer(rawName) {
    if (this.phase !== 'lobby') fail('Žaidimas jau prasidėjo');
    if (this.players.length >= this.settings.maxPlayers) fail('Kambarys pilnas');
    const name = Room.cleanName(rawName);
    if (this.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      fail('Šis vardas jau užimtas kambaryje');
    }
    const used = new Set(this.players.map((p) => p.color));
    const player = {
      id: crypto.randomBytes(6).toString('hex'),
      token: crypto.randomBytes(24).toString('hex'),
      name,
      color: COLORS.find((c) => !used.has(c)) || COLORS[this.players.length % COLORS.length],
      connected: false,
      sockets: new Set(),
      ready: false,
      alive: true,
      role: null,
      diedRound: null,
      deathCause: null,
      votesReceived: 0,
      joinedAt: Date.now(),
      lastChatAt: 0,
      dcTimer: null,
    };
    this.players.push(player);
    if (!this.hostId) {
      this.hostId = player.id;
      player.ready = true;
    }
    return player;
  }

  authenticate(playerId, token) {
    const p = this.getPlayer(playerId);
    if (!p || typeof token !== 'string' || p.token.length !== token.length) return null;
    const ok = crypto.timingSafeEqual(Buffer.from(p.token), Buffer.from(token));
    return ok ? p : null;
  }

  attachSocket(player, socketId) {
    player.sockets.add(socketId);
    player.connected = true;
    clearTimeout(player.dcTimer);
    player.dcTimer = null;
    this.notify();
  }

  detachSocket(player, socketId) {
    player.sockets.delete(socketId);
    if (player.sockets.size > 0) return;
    player.connected = false;
    clearTimeout(player.dcTimer);

    if (this.isHost(player.id)) {
      setTimeout(() => {
        if (this.isHost(player.id) && !player.connected) this.transferHost();
      }, HOST_TRANSFER_GRACE_MS).unref?.();
    }
    if (this.phase === 'lobby') {
      player.dcTimer = setTimeout(() => {
        if (!player.connected && this.phase === 'lobby') this.removePlayer(player);
      }, LOBBY_DISCONNECT_GRACE_MS);
      player.dcTimer.unref?.();
    }
    this.notify();
    // Jei visi gyvi žaidėjai jau atliko veiksmus, atsijungęs nebeturi sulaikyti žaidimo
    if (this.phase === 'day') this.maybeStartVoting();
    if (this.phase === 'voting') this.maybeEndVoting();
  }

  transferHost() {
    const next = this.players.find((p) => p.connected && p.id !== this.hostId);
    if (!next) return;
    this.hostId = next.id;
    if (this.phase === 'lobby') next.ready = true;
    this.notify();
  }

  removePlayer(player) {
    clearTimeout(player.dcTimer);
    this.players = this.players.filter((p) => p.id !== player.id);
    if (this.players.length === 0) {
      this.destroy();
      if (this.hooks.onEmpty) this.hooks.onEmpty(this);
      return;
    }
    if (this.isHost(player.id)) {
      const next = this.players.find((p) => p.connected) || this.players[0];
      this.hostId = next.id;
      if (this.phase === 'lobby') next.ready = true;
    }
    this.notify();
  }

  /* ------------------------- vestibiulis ------------------------- */

  setReady(playerId, ready) {
    if (this.phase !== 'lobby') fail('Žaidimas jau vyksta');
    const p = this.requirePlayer(playerId);
    if (this.isHost(p.id)) return; // šeimininkas visada pasiruošęs
    p.ready = Boolean(ready);
    this.notify();
  }

  updateSettings(playerId, input) {
    if (!this.isHost(playerId)) fail('Tik šeimininkas gali keisti nustatymus');
    if (this.phase !== 'lobby') fail('Nustatymų keisti negalima žaidimo metu');
    const next = settingsLib.sanitizeSettings(input || {}, this.settings);
    if (next.maxPlayers < this.players.length) {
      fail(`Maksimalus žaidėjų skaičius negali būti mažesnis nei dabartinis (${this.players.length})`);
    }
    this.settings = next;
    this.notify();
  }

  kick(hostId, targetId) {
    if (!this.isHost(hostId)) fail('Tik šeimininkas gali šalinti žaidėjus');
    if (this.phase !== 'lobby') fail('Žaidėjų šalinti galima tik vestibiulyje');
    if (targetId === hostId) fail('Savęs pašalinti negalima');
    const target = this.requirePlayer(targetId);
    this.removePlayer(target);
    if (this.hooks.onKick) this.hooks.onKick(target);
  }

  leave(playerId) {
    const p = this.getPlayer(playerId);
    if (!p) return;
    if (this.phase === 'lobby') this.removePlayer(p);
  }

  startGame(hostId) {
    if (!this.isHost(hostId)) fail('Tik šeimininkas gali pradėti žaidimą');
    if (this.phase !== 'lobby') fail('Žaidimas jau vyksta');

    // atsijungusieji vestibiulyje pašalinami prieš pradedant
    this.players.filter((p) => !p.connected).forEach((p) => {
      if (!this.isHost(p.id)) this.removePlayer(p);
    });
    const n = this.players.length;
    if (n < this.settings.minPlayers) fail(`Reikia bent ${this.settings.minPlayers} žaidėjų (dabar ${n})`);
    const notReady = this.players.filter((p) => !p.ready);
    if (notReady.length) fail(`Dar nepasiruošę: ${notReady.map((p) => p.name).join(', ')}`);
    const problem = settingsLib.validateForStart(n, this.settings);
    if (problem) fail(problem);

    this.resetGameState();
    const roles = settingsLib.assignRoles(n, this.settings);
    this.players.forEach((p, i) => {
      p.role = roles[i];
      p.ammo = roles[i] === 'vigilante' ? 1 : 0;
      p.alive = true;
      p.diedRound = null;
      p.deathCause = null;
      p.votesReceived = 0;
    });
    this.startedAt = Date.now();
    this.stats = { mafiaKills: 0, saves: 0, investigations: 0, votedOut: 0, noElimination: 0, shots: 0, blocks: 0 };

    this.setPhase('roles', ROLES_REVEAL_MS, () => this.beginNight());
    this.notify();
  }

  playAgain(hostId) {
    if (!this.isHost(hostId)) fail('Tik šeimininkas gali pradėti naują žaidimą');
    if (this.phase !== 'ended') fail('Žaidimas dar nesibaigė');
    this.clearTimers();
    this.players.filter((p) => !p.connected && !this.isHost(p.id)).forEach((p) => this.removePlayer(p));
    this.resetGameState();
    this.players.forEach((p) => {
      p.role = null;
      p.ammo = 0;
      p.alive = true;
      p.diedRound = null;
      p.deathCause = null;
      p.votesReceived = 0;
      p.ready = this.isHost(p.id);
    });
    this.phase = 'lobby';
    this.phaseEndsAt = null;
    this.notify();
  }

  /* ------------------------- naktis ------------------------- */

  // Gyvi žaidėjai, kurie šią naktį gali veikti (šaulys be kulkos nebeveikia)
  nightActors() {
    return this.alive().filter((p) => {
      const def = ROLES[p.role].night;
      return def && !(def.action === 'shoot' && p.ammo <= 0);
    });
  }

  beginNight() {
    this.round += 1;
    this.night = { actions: {} };
    this.setPhase('night', this.settings.nightSeconds * 1000, () => this.endNight());
    this.notify();
  }

  // Leistini taikiniai konkrečiam žaidėjui šią naktį
  nightTargets(player) {
    const def = ROLES[player.role].night;
    if (!def) return [];
    const allowSelf = typeof def.allowSelf === 'string' ? this.settings[def.allowSelf] : def.allowSelf;
    return this.alive()
      .filter((t) => (t.id === player.id ? allowSelf : true))
      .filter((t) => (def.allowTeam ? true : teamOf(t.role) !== teamOf(player.role)))
      .map((t) => t.id);
  }

  submitNightAction(playerId, targetId) {
    if (this.phase !== 'night') fail('Dabar ne naktis');
    const p = this.requirePlayer(playerId);
    if (!p.alive) fail('Žuvę žaidėjai negali veikti');
    const def = ROLES[p.role].night;
    if (!def) fail('Jūsų vaidmuo neturi naktinio gebėjimo');
    if (!this.nightActors().some((a) => a.id === p.id)) fail('Kulkos nebeliko');
    const isPass = targetId === 'pass' && def.optional; // neprivalomi gebėjimai gali būti praleisti
    if (!isPass && !this.nightTargets(p).includes(targetId)) fail('Šio žaidėjo pasirinkti negalima');
    if (this.night.actions[p.id] && !this.settings.allowChangeAction) fail('Veiksmą jau pateikėte');
    this.night.actions[p.id] = targetId;
    this.scheduleEarlyNightEnd();
    this.notify();
  }

  scheduleEarlyNightEnd() {
    const done = this.nightActors().every((a) => this.night.actions[a.id]);
    if (!done || this.earlyTimer) return;
    const [min, max] = NIGHT_EARLY_END_MS;
    const seq = this.phaseSeq;
    this.earlyTimer = setTimeout(() => {
      if (this.phaseSeq === seq && this.phase === 'night') this.endNight();
    }, crypto.randomInt(min, max));
  }

  endNight() {
    if (this.phase !== 'night') return;
    const result = this.resolveNight();
    this.history.push({ type: 'night', round: this.round, killedIds: result.killedIds });
    const winner = this.checkWin();
    if (winner) return this.endGame(winner);
    this.beginDay();
  }

  // Visi naktiniai veiksmai apdorojami čia, serveryje. Nauji veiksmų tipai pridedami šiame metode.
  // Tvarka: atitraukimas -> mafijos auka -> šūvis -> apsauga -> tyrimai -> mirtys.
  resolveNight() {
    const actions = this.night.actions;
    const actors = this.nightActors();
    const kindOf = (p) => ROLES[p.role].night.action;
    const choice = (p) => (actions[p.id] && actions[p.id] !== 'pass' ? actions[p.id] : null);

    // 1) atitraukimas: atitrauktojo gebėjimas šią naktį neveikia
    const blocked = new Set();
    actors
      .filter((p) => kindOf(p) === 'block')
      .forEach((p) => {
        const t = choice(p);
        if (!t) return;
        blocked.add(t);
        this.stats.blocks += 1;
      });
    blocked.forEach((id) => (this.notes[id] ||= []).push({ round: this.round, type: 'blocked' }));
    const free = (p) => !blocked.has(p.id);

    // 2) mafijos auka pagal nustatytą taisyklę
    const mafiaFree = actors.filter((p) => p.role === 'mafia' && free(p));
    const votes = mafiaFree.map(choice).filter(Boolean);
    let target = null;
    if (votes.length) {
      if (this.settings.mafiaRule === 'unanimous') {
        if (votes.length === mafiaFree.length && new Set(votes).size === 1) target = votes[0];
      } else {
        const counts = {};
        votes.forEach((v) => (counts[v] = (counts[v] || 0) + 1));
        const top = Math.max(...Object.values(counts));
        const best = Object.keys(counts).filter((k) => counts[k] === top);
        target = best[crypto.randomInt(0, best.length)];
      }
    }

    // 3) šaulio šūvis (kulka išnaudojama tik jei šūvis įvyko)
    let shotId = null;
    actors
      .filter((p) => kindOf(p) === 'shoot' && free(p))
      .forEach((p) => {
        const t = choice(p);
        if (!t) return;
        p.ammo -= 1;
        shotId = t;
        this.stats.shots += 1;
      });

    // 4) gydytojo apsauga
    const protectedIds = actors.filter((p) => kindOf(p) === 'protect' && free(p)).map(choice).filter(Boolean);

    // 5) detektyvo tyrimai (rezultatas privatus)
    actors
      .filter((p) => kindOf(p) === 'investigate' && free(p))
      .forEach((p) => {
        const t = choice(p) && this.getPlayer(choice(p));
        if (!t) return;
        (this.investigations[p.id] ||= []).push({ round: this.round, targetId: t.id, isMafia: t.role === 'mafia' });
        this.stats.investigations += 1;
      });

    // 6) rezultatas: kiekvienas taikinys žūsta, nebent apsaugotas
    const killedIds = [];
    const saved = new Set();
    const attempt = (id, cause) => {
      if (!id || killedIds.includes(id) || saved.has(id)) return;
      if (protectedIds.includes(id)) {
        saved.add(id);
        this.stats.saves += 1;
        return;
      }
      killedIds.push(id);
      this.killPlayer(this.getPlayer(id), cause);
      if (cause === 'night') this.stats.mafiaKills += 1;
    };
    attempt(target, 'night');
    attempt(shotId, 'shot');
    return { killedIds };
  }

  killPlayer(p, cause) {
    p.alive = false;
    p.diedRound = this.round;
    p.deathCause = cause;
  }

  /* ------------------------- diena ------------------------- */

  beginDay() {
    this.day = { nominations: {}, ready: new Set() };
    this.setPhase('day', this.settings.discussionSeconds * 1000, () => this.beginVoting());
    this.notify();
  }

  nominate(playerId, targetId) {
    if (this.phase !== 'day') fail('Siūlyti galima tik dienos diskusijos metu');
    const p = this.requirePlayer(playerId);
    if (!p.alive) fail('Žuvę žaidėjai negali siūlyti');
    const t = this.requirePlayer(targetId);
    if (!t.alive) fail('Šis žaidėjas jau žuvo');
    if (t.id === p.id) fail('Savęs siūlyti negalima');
    if (this.day.nominations[p.id] === t.id) delete this.day.nominations[p.id]; // pakartotinis paspaudimas atšaukia
    else this.day.nominations[p.id] = t.id;
    this.notify();
  }

  setReadyToVote(playerId, ready) {
    if (this.phase !== 'day') fail('Dabar ne diskusijos metas');
    const p = this.requirePlayer(playerId);
    if (!p.alive) fail('Žuvę žaidėjai negali balsuoti');
    if (ready) this.day.ready.add(p.id);
    else this.day.ready.delete(p.id);
    this.notify();
    this.maybeStartVoting();
  }

  maybeStartVoting() {
    if (this.phase !== 'day') return;
    // Balsavimas prasideda anksčiau, kai to nori daugiau nei pusė prisijungusių gyvų žaidėjų
    const online = this.alive().filter((p) => p.connected);
    const ready = online.filter((p) => this.day.ready.has(p.id)).length;
    if (online.length > 0 && ready > online.length / 2) this.beginVoting();
  }

  // Bendras žinutės įrašymas: valymas, ilgio riba ir apsauga nuo spamo
  pushMessage(list, player, text) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 200);
    if (!clean) return;
    const now = Date.now();
    if (now - player.lastChatAt < CHAT_MIN_INTERVAL_MS) fail('Per greitai. Palaukite akimirką');
    player.lastChatAt = now;
    list.push({ id: crypto.randomBytes(4).toString('hex'), round: this.round, authorId: player.id, text: clean, at: now });
    if (list.length > 300) list.shift();
    this.notify();
  }

  // Viešas dienos pokalbis (diskusijos ir balsavimo metu), rašyti gali tik gyvi
  sendChat(playerId, text) {
    if (this.phase !== 'day' && this.phase !== 'voting') fail('Žinutes galima rašyti tik dieną');
    const p = this.requirePlayer(playerId);
    if (!p.alive) fail('Žuvę žaidėjai negali rašyti į bendrą pokalbį');
    this.pushMessage(this.chat, p, text);
  }

  // Slaptas mafijos pokalbis naktį
  sendMafiaChat(playerId, text) {
    if (this.phase !== 'night') fail('Mafijos pokalbis veikia tik naktį');
    const p = this.requirePlayer(playerId);
    if (!p.alive || p.role !== 'mafia') fail('Šis pokalbis tik gyviems mafijos nariams');
    this.pushMessage(this.mafiaChat, p, text);
  }

  // Žuvusiųjų pokalbis ("kapinės"), matomas tik žuvusiems
  sendGhostChat(playerId, text) {
    if (!['night', 'day', 'voting', 'results'].includes(this.phase)) fail('Dabar rašyti negalima');
    const p = this.requirePlayer(playerId);
    if (p.alive) fail('Šis pokalbis tik žuvusiems');
    if (!this.settings.spectate) fail('Žuvusiųjų pokalbis išjungtas nustatymuose');
    this.pushMessage(this.ghostChat, p, text);
  }

  /* ------------------------- balsavimas ------------------------- */

  beginVoting(forcedCandidates, isRevote = false) {
    if (this.phase !== 'day' && this.phase !== 'results') return;
    let candidates = forcedCandidates;
    if (!candidates) {
      const nominated = [...new Set(Object.values(this.day?.nominations || {}))].filter((id) => this.getPlayer(id)?.alive);
      candidates = nominated.length ? nominated : this.alive().map((p) => p.id);
    }
    this.voting = { candidates, votes: {}, revote: isRevote };
    this.setPhase('voting', this.settings.votingSeconds * 1000, () => this.endVoting());
    this.notify();
  }

  castVote(playerId, targetId) {
    if (this.phase !== 'voting') fail('Dabar ne balsavimo metas');
    const p = this.requirePlayer(playerId);
    if (!p.alive) fail('Žuvę žaidėjai negali balsuoti');
    if (this.voting.votes[p.id] !== undefined) fail('Jau balsavote');
    if (targetId === 'skip') {
      if (!this.settings.allowSkipVote) fail('Balsavimo praleisti negalima');
    } else {
      if (!this.voting.candidates.includes(targetId)) fail('Šis žaidėjas nėra kandidatas');
      if (targetId === p.id) fail('Už save balsuoti negalima');
    }
    this.voting.votes[p.id] = targetId;
    this.notify();
    this.maybeEndVoting();
  }

  maybeEndVoting() {
    if (this.phase !== 'voting') return;
    const online = this.alive().filter((p) => p.connected);
    if (online.length > 0 && online.every((p) => this.voting.votes[p.id] !== undefined)) this.endVoting();
  }

  endVoting() {
    if (this.phase !== 'voting') return;
    const voters = this.alive();
    const tally = {};
    let skipCount = 0;
    const votes = voters.map((v) => {
      const t = this.voting.votes[v.id];
      if (t === 'skip') skipCount += 1;
      else if (t) tally[t] = (tally[t] || 0) + 1;
      return { voterId: v.id, targetId: t === undefined ? undefined : t === 'skip' ? null : t };
    });

    const entries = Object.entries(tally)
      .map(([id, count]) => ({ id, count }))
      .sort((a, b) => b.count - a.count);
    const top = entries[0]?.count || 0;
    const leaders = entries.filter((e) => e.count === top);

    let eliminatedId = null;
    let tie = false;
    let revote = false;
    if (top > 0) {
      if (leaders.length > 1) {
        tie = true;
        revote = this.settings.tieRule === 'revote' && !this.voting.revote;
      } else if (top > skipCount) {
        eliminatedId = leaders[0].id;
      }
    }
    entries.forEach((e) => (this.getPlayer(e.id).votesReceived += e.count));

    if (eliminatedId) {
      this.killPlayer(this.getPlayer(eliminatedId), 'vote');
      this.stats.votedOut += 1;
    } else if (!revote) {
      this.stats.noElimination += 1;
    }

    this.lastVote = {
      round: this.round,
      revote,
      tie,
      eliminatedId,
      skipCount,
      tally: entries,
      votes: votes.map((v) => ({ voterId: v.voterId, targetId: v.targetId === undefined ? null : v.targetId, voted: v.targetId !== undefined })),
      tiedIds: revote ? leaders.map((l) => l.id) : [],
    };
    this.history.push({ type: 'vote', round: this.round, eliminatedId, tie, revote });

    this.setPhase('results', RESULTS_MS, () => this.afterResults());
    this.notify();
  }

  afterResults() {
    if (this.phase !== 'results') return;
    if (this.lastVote.revote) return this.beginVoting(this.lastVote.tiedIds, true);
    const winner = this.checkWin();
    if (winner) return this.endGame(winner);
    this.beginNight();
  }

  /* ------------------------- pabaiga ------------------------- */

  checkWin() {
    const mafia = this.alive().filter((p) => teamOf(p.role) === TEAMS.MAFIA).length;
    const town = this.alive().length - mafia;
    if (mafia === 0) return TEAMS.TOWN;
    const mafiaWins = this.settings.winCondition === 'majority' ? mafia > town : mafia >= town;
    return mafiaWins ? TEAMS.MAFIA : null;
  }

  endGame(winner) {
    this.winner = winner;
    this.endedAt = Date.now();
    this.setPhase('ended', null);
    this.notify();
    if (this.hooks.onEnded) this.hooks.onEnded(this);
  }
}

module.exports = { Room, GameError, ROLES_REVEAL_MS, RESULTS_MS };
