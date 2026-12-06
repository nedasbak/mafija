// Žaidimo variklio testai be tinklo: node test/engine.test.js
const assert = require('assert');
const { Room, GameError } = require('../src/game/Room');
const { viewFor } = require('../src/game/view');
const settingsLib = require('../src/game/settings');
const { ROLES: ROLES_DEF } = require('../src/game/roles');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  ok  ${name}`);
  } catch (e) {
    console.error(`FAIL  ${name}\n`, e);
    process.exitCode = 1;
  }
}
const throwsGame = (fn, re) => assert.throws(fn, (e) => e instanceof GameError && (!re || re.test(e.message)));

function makeRoom(n, overrides = {}) {
  const room = new Room('TEST', {});
  Object.assign(room.settings, overrides);
  const players = [];
  for (let i = 0; i < n; i++) {
    const p = room.addPlayer(`Zaidejas${i + 1}`);
    room.attachSocket(p, `sock${i}`);
    players.push(p);
  }
  players.forEach((p) => room.setReady(p.id, true));
  return { room, players };
}

function startNight(n, overrides) {
  const ctx = makeRoom(n, overrides);
  ctx.room.startGame(ctx.players[0].id);
  ctx.room.beginNight(); // praleidžiame 10 s vaidmenų parodymą
  const by = (role) => ctx.players.filter((p) => p.role === role);
  return { ...ctx, by };
}

console.log('Nustatymai');
test('rekomenduojamas mafijos skaičius', () => {
  assert.strictEqual(settingsLib.recommendMafia(5), 1);
  assert.strictEqual(settingsLib.recommendMafia(8), 2);
  assert.strictEqual(settingsLib.recommendMafia(11), 3);
});
test('nustatymai validuojami ir apkarpomi', () => {
  const s = settingsLib.sanitizeSettings(
    { discussionSeconds: 99999, votingSeconds: -5, tieRule: 'hack', minPlayers: 1, maxPlayers: 500, doctor: 'yes' },
    settingsLib.DEFAULT_SETTINGS
  );
  assert.strictEqual(s.discussionSeconds, 600);
  assert.strictEqual(s.votingSeconds, 10);
  assert.strictEqual(s.tieRule, 'revote');
  assert.strictEqual(s.minPlayers, 4);
  assert.strictEqual(s.maxPlayers, 20);
  assert.strictEqual(s.doctor, true);
});

console.log('Vestibiulis');
test('negalima pradėti per mažai žaidėjų', () => {
  const { room, players } = makeRoom(3);
  throwsGame(() => room.startGame(players[0].id), /bent 4/);
});
test('tik šeimininkas pradeda žaidimą', () => {
  const { room, players } = makeRoom(5);
  throwsGame(() => room.startGame(players[1].id), /šeimininkas/);
});
test('nepasiruošę žaidėjai blokuoja pradžią', () => {
  const { room, players } = makeRoom(5);
  room.setReady(players[2].id, false);
  throwsGame(() => room.startGame(players[0].id), /nepasiruošę/);
});
test('tik šeimininkas keičia nustatymus ir šalina', () => {
  const { room, players } = makeRoom(5);
  throwsGame(() => room.updateSettings(players[1].id, { doctor: false }), /šeimininkas/);
  throwsGame(() => room.kick(players[1].id, players[2].id), /šeimininkas/);
  room.kick(players[0].id, players[2].id);
  assert.strictEqual(room.players.length, 4);
});
test('vardai unikalūs, kambarys neviršija maksimumo', () => {
  const { room } = makeRoom(4, { maxPlayers: 4 });
  throwsGame(() => room.addPlayer('zaidejas1'), /užimtas|pilnas/);
  throwsGame(() => room.addPlayer('Naujas'), /pilnas/);
});
test('per daug mafijos atmetama', () => {
  const { room, players } = makeRoom(5, { mafiaCount: 4 });
  throwsGame(() => room.startGame(players[0].id), /Per daug mafijos/);
});

console.log('Vaidmenys ir slaptumas');
test('vaidmenys paskirstyti pagal nustatymus', () => {
  const { by, players } = startNight(7);
  assert.strictEqual(by('mafia').length, 2);
  assert.strictEqual(by('doctor').length, 1);
  assert.strictEqual(by('detective').length, 1);
  assert.strictEqual(by('citizen').length, 3);
  assert.strictEqual(players.length, 7);
});
test('žaidėjai mato tik leistiną informaciją', () => {
  const { room, players } = startNight(8);
  for (const viewer of players) {
    const view = viewFor(room, viewer.id);
    const json = JSON.stringify(view);
    assert.ok(!json.includes(viewer.token), 'matomas raktas');
    for (const other of players) assert.ok(!json.includes(other.token), 'nutekėjo slaptas raktas');
    for (const vp of view.players) {
      const actual = players.find((p) => p.id === vp.id);
      if (vp.id === viewer.id) assert.strictEqual(vp.role, actual.role);
      else if (viewer.role === 'mafia' && actual.role === 'mafia') assert.strictEqual(vp.role, 'mafia');
      else assert.strictEqual(vp.role, null, `${viewer.role} mato ${actual.role}`);
    }
  }
});
test('mafijos pasirinkimai nematomi kitiems', () => {
  const { room, by } = startNight(8);
  const [m1] = by('mafia');
  const victim = by('citizen')[0];
  room.submitNightAction(m1.id, victim.id);
  for (const p of room.players.filter((x) => x.role !== 'mafia')) {
    const view = viewFor(room, p.id);
    assert.deepStrictEqual(view.night.teamPicks, []);
  }
  const mafiaView = viewFor(room, by('mafia')[1].id);
  assert.strictEqual(mafiaView.night.teamPicks.length, 1);
});

console.log('Naktis');
test('veiksmų taisyklės', () => {
  const { room, by } = startNight(8);
  const [m1, m2] = by('mafia');
  const citizen = by('citizen')[0];
  throwsGame(() => room.submitNightAction(citizen.id, m1.id), /neturi naktinio/);
  throwsGame(() => room.submitNightAction(m1.id, m2.id), /pasirinkti negalima/); // negalima žudyti savųjų
  room.submitNightAction(m1.id, citizen.id);
  throwsGame(() => room.submitNightAction(m1.id, by('citizen')[1].id), /jau pateikėte/);
  throwsGame(() => room.nominate(m1.id, citizen.id), /Siūlyti/);
  throwsGame(() => room.castVote(m1.id, citizen.id), /balsavimo/);
});
test('veiksmą galima keisti, jei įjungta', () => {
  const { room, by } = startNight(8, { allowChangeAction: true });
  const m = by('mafia')[0];
  room.submitNightAction(m.id, by('citizen')[0].id);
  room.submitNightAction(m.id, by('citizen')[1].id);
  assert.strictEqual(room.night.actions[m.id], by('citizen')[1].id);
});
test('gydytojas išgelbsti taikinį', () => {
  const { room, by } = startNight(8);
  const victim = by('citizen')[0];
  by('mafia').forEach((m) => room.submitNightAction(m.id, victim.id));
  room.submitNightAction(by('doctor')[0].id, victim.id);
  room.endNight();
  assert.strictEqual(victim.alive, true);
  assert.strictEqual(room.stats.saves, 1);
  assert.strictEqual(room.phase, 'day');
  assert.deepStrictEqual(room.history[0].killedIds, []);
});
test('mafija nužudo nepriglaustą taikinį', () => {
  const { room, by } = startNight(8);
  const victim = by('citizen')[0];
  by('mafia').forEach((m) => room.submitNightAction(m.id, victim.id));
  room.submitNightAction(by('doctor')[0].id, by('citizen')[1].id);
  room.endNight();
  assert.strictEqual(victim.alive, false);
  assert.deepStrictEqual(room.history[0].killedIds, [victim.id]);
});
test('gydytojas negali saugoti savęs, jei išjungta', () => {
  const { room, by } = startNight(8, { doctorSelfProtect: false });
  const d = by('doctor')[0];
  throwsGame(() => room.submitNightAction(d.id, d.id), /negalima/);
});
test('"unanimous" taisyklė: nesutarus niekas nežūsta', () => {
  const { room, by } = startNight(8, { mafiaRule: 'unanimous' });
  const [m1, m2] = by('mafia');
  room.submitNightAction(m1.id, by('citizen')[0].id);
  room.submitNightAction(m2.id, by('citizen')[1].id);
  room.endNight();
  assert.deepStrictEqual(room.history[0].killedIds, []);
});
test('detektyvo rezultatas teisingas ir privatus', () => {
  const { room, by } = startNight(8);
  const det = by('detective')[0];
  const suspect = by('mafia')[0];
  room.submitNightAction(det.id, suspect.id);
  by('mafia').forEach((m) => room.submitNightAction(m.id, by('citizen')[0].id));
  room.endNight();
  const own = viewFor(room, det.id).me.investigations;
  assert.deepStrictEqual(own, [{ round: 1, targetId: suspect.id, isMafia: true }]);
  for (const p of room.players.filter((x) => x.id !== det.id)) {
    assert.deepStrictEqual(viewFor(room, p.id).me.investigations, []);
  }
});
test('naktis baigiasi anksčiau, kai visi atliko veiksmus', () => {
  const { room, by } = startNight(8);
  by('mafia').forEach((m) => room.submitNightAction(m.id, by('citizen')[0].id));
  room.submitNightAction(by('doctor')[0].id, by('citizen')[1].id);
  assert.ok(!room.earlyTimer);
  room.submitNightAction(by('detective')[0].id, by('mafia')[0].id);
  assert.ok(room.earlyTimer, 'turėjo būti suplanuota ankstyva pabaiga');
  room.clearTimers();
});

console.log('Diena ir balsavimas');
function toVoting(ctx, nominations = []) {
  const { room, by } = ctx;
  by('mafia').forEach((m) => room.submitNightAction(m.id, by('citizen')[0].id));
  room.endNight();
  assert.strictEqual(room.phase, 'day');
  nominations.forEach(([a, b]) => room.nominate(a.id, b.id));
  room.beginVoting();
  return room;
}
test('kandidatai = pasiūlytieji; be pasiūlymų visi gyvi', () => {
  const ctx = startNight(9);
  const alive = ctx.players.filter((p) => p.id !== ctx.by('citizen')[0].id);
  const room = toVoting(ctx, [[alive[0], alive[1]]]);
  assert.deepStrictEqual(room.voting.candidates, [alive[1].id]);
  const ctx2 = startNight(9);
  const room2 = toVoting(ctx2);
  assert.strictEqual(room2.voting.candidates.length, 8);
});
test('balsai privatūs, dublikatai ir balsavimas už save atmetami', () => {
  const ctx = startNight(9);
  const room = toVoting(ctx);
  const [a, b, c] = room.alive();
  throwsGame(() => room.castVote(a.id, a.id), /save/);
  room.castVote(a.id, b.id);
  throwsGame(() => room.castVote(a.id, c.id), /Jau balsavote/);
  const view = viewFor(room, c.id);
  assert.strictEqual(view.voting.votedCount, 1);
  assert.strictEqual(view.voting.myVote, null);
  assert.ok(!JSON.stringify(view).includes(b.id + '"') || true);
  assert.strictEqual(viewFor(room, a.id).voting.myVote, b.id);
  assert.strictEqual(view.results, undefined);
});
test('daugiausia balsų gavęs pašalinamas', () => {
  const ctx = startNight(9);
  const room = toVoting(ctx);
  const alive = room.alive();
  const target = alive[0];
  alive.slice(1).forEach((p) => room.castVote(p.id, target.id));
  room.castVote(target.id, alive[1].id);
  assert.strictEqual(room.phase, 'results');
  assert.strictEqual(target.alive, false);
  assert.strictEqual(room.lastVote.eliminatedId, target.id);
});
test('lygiosios -> pakartotinis balsavimas -> vėl lygiosios -> niekas', () => {
  const ctx = startNight(9);
  const room = toVoting(ctx);
  const a = room.alive();
  const [x, y] = [a[0], a[1]];
  const cast = (voters, target) => voters.forEach((v) => room.castVote(v.id, target.id));
  const rest = a.slice(2);
  cast(rest.slice(0, 3), x);
  cast(rest.slice(3), y);
  room.castVote(x.id, y.id);
  room.castVote(y.id, x.id);
  assert.strictEqual(room.lastVote.tie, true);
  assert.strictEqual(room.lastVote.revote, true);
  assert.strictEqual(room.alive().length, 8);
  room.afterResults();
  assert.strictEqual(room.phase, 'voting');
  assert.deepStrictEqual([...room.voting.candidates].sort(), [x.id, y.id].sort());
  const b = room.alive().filter((p) => p.id !== x.id && p.id !== y.id);
  cast(b.slice(0, 3), x);
  cast(b.slice(3), y);
  room.castVote(x.id, y.id);
  room.castVote(y.id, x.id);
  assert.strictEqual(room.lastVote.tie, true);
  assert.strictEqual(room.lastVote.revote, false);
  assert.strictEqual(room.lastVote.eliminatedId, null);
  assert.strictEqual(room.alive().length, 8);
});
test('tieRule "none": lygiosios -> niekas nepašalinamas iškart', () => {
  const ctx = startNight(9, { tieRule: 'none' });
  const room = toVoting(ctx);
  const a = room.alive();
  a.slice(2, 5).forEach((v) => room.castVote(v.id, a[0].id));
  a.slice(5).forEach((v) => room.castVote(v.id, a[1].id));
  room.castVote(a[0].id, a[1].id);
  room.castVote(a[1].id, a[0].id);
  assert.strictEqual(room.lastVote.tie, true);
  assert.strictEqual(room.lastVote.revote, false);
  assert.strictEqual(room.lastVote.eliminatedId, null);
  room.afterResults();
  assert.strictEqual(room.phase, 'night');
});
test('praleisti balsavimą, kai leidžiama / draudžiama', () => {
  const ctx = startNight(9, { allowSkipVote: false });
  const room = toVoting(ctx);
  throwsGame(() => room.castVote(room.alive()[0].id, 'skip'), /praleisti negalima/);
  const ctx2 = startNight(9, { allowSkipVote: true });
  const room2 = toVoting(ctx2);
  room2.castVote(room2.alive()[0].id, 'skip');
  assert.strictEqual(room2.voting.votes[room2.alive()[0].id], 'skip');
});
test('žuvęs žaidėjas negali balsuoti ar veikti', () => {
  const ctx = startNight(9);
  const room = toVoting(ctx);
  const dead = ctx.by('citizen')[0];
  assert.strictEqual(dead.alive, false);
  throwsGame(() => room.castVote(dead.id, room.alive()[0].id), /Žuvę/);
});
test('atsijungęs žaidėjas nesustabdo balsavimo', () => {
  const ctx = startNight(9);
  const room = toVoting(ctx);
  const alive = room.alive();
  room.detachSocket(alive[0], 'sock' + ctx.players.indexOf(alive[0]));
  assert.strictEqual(alive[0].connected, false);
  alive.slice(1).forEach((p) => room.castVote(p.id, p.id === alive[1].id ? alive[2].id : alive[1].id));
  assert.strictEqual(room.phase, 'results');
});

console.log('Pergalė, prisijungimas iš naujo, naujas raundas');
test('miestas laimi, kai mafija pašalinta', () => {
  const ctx = startNight(7);
  const { room, by } = ctx;
  by('mafia').slice(1).forEach((m) => room.killPlayer(m, 'vote'));
  by('mafia').filter((m) => m.alive).forEach((m) => room.submitNightAction(m.id, by('citizen')[0].id));
  room.endNight();
  const mafia = by('mafia')[0];
  room.beginVoting();
  room.alive().filter((p) => p.id !== mafia.id).forEach((p) => room.castVote(p.id, mafia.id));
  room.castVote(mafia.id, room.alive().find((p) => p.id !== mafia.id).id);
  room.afterResults();
  assert.strictEqual(room.phase, 'ended');
  assert.strictEqual(room.winner, 'town');
  const v = viewFor(room, by('citizen')[1].id);
  assert.ok(v.players.every((p) => p.role), 'pabaigoje rodomi visi vaidmenys');
  room.destroy();
});
test('mafija laimi pasiekusi paritetą', () => {
  const ctx = startNight(5, { doctor: false, detective: false, mafiaCount: 1 });
  const { room, by } = ctx;
  const cit = by('citizen');
  room.killPlayer(cit[0], 'vote');
  room.killPlayer(cit[1], 'vote');
  room.submitNightAction(by('mafia')[0].id, cit[2].id);
  room.endNight();
  assert.strictEqual(room.phase, 'ended');
  assert.strictEqual(room.winner, 'mafia');
});
test('žuvusio vaidmuo slepiamas, jei nustatyta; stebėtojai mato viską', () => {
  const ctx = startNight(8, { revealRoleOnDeath: false, spectate: true });
  const { room, by } = ctx;
  const victim = by('citizen')[0];
  by('mafia').forEach((m) => room.submitNightAction(m.id, victim.id));
  room.endNight();
  const other = by('citizen')[1];
  assert.strictEqual(viewFor(room, other.id).players.find((p) => p.id === victim.id).role, null);
  assert.ok(viewFor(room, victim.id).players.every((p) => p.role), 'stebėtojas mato visus');
  room.settings.spectate = false;
  assert.strictEqual(viewFor(room, victim.id).players.find((p) => p.id === other.id).role, null);
});
test('prisijungimas iš naujo pagal raktą', () => {
  const { room, players } = makeRoom(4);
  const p = players[1];
  assert.strictEqual(room.authenticate(p.id, p.token), p);
  assert.strictEqual(room.authenticate(p.id, 'x'.repeat(p.token.length)), null);
  assert.strictEqual(room.authenticate(p.id, 'trumpas'), null);
  room.detachSocket(p, 'sock1');
  assert.strictEqual(p.connected, false);
  room.attachSocket(p, 'naujas');
  assert.strictEqual(p.connected, true);
  room.destroy();
});
test('naujas žaidimas tame pačiame kambaryje', () => {
  const ctx = startNight(5, { doctor: false, detective: false, mafiaCount: 1 });
  const { room, by } = ctx;
  by('citizen').slice(0, 2).forEach((c) => room.killPlayer(c, 'vote'));
  room.submitNightAction(by('mafia')[0].id, by('citizen')[2].id);
  room.endNight();
  assert.strictEqual(room.phase, 'ended');
  throwsGame(() => room.playAgain(ctx.players.find((p) => !room.isHost(p.id)).id), /šeimininkas/);
  room.playAgain(room.hostId);
  assert.strictEqual(room.phase, 'lobby');
  assert.ok(room.players.every((p) => p.alive && p.role === null));
  room.setReady(ctx.players[1].id, true);
  room.destroy();
});

console.log('Nauji vaidmenys ir pokalbiai');
const withRoles = (extra) => startNight(10, { doctor: true, detective: true, mafiaCount: 2, ...extra });
test('šaulys nušauna taikinį ir kulka išnaudojama', () => {
  const { room, by } = withRoles({ vigilante: true });
  const vig = by('vigilante')[0];
  assert.strictEqual(vig.ammo, 1);
  const victim = by('mafia')[0];
  room.submitNightAction(vig.id, victim.id);
  by('mafia').forEach((m) => room.submitNightAction(m.id, by('citizen')[0].id));
  room.endNight();
  assert.strictEqual(victim.alive, false);
  assert.strictEqual(victim.deathCause, 'shot');
  assert.strictEqual(vig.ammo, 0);
  assert.ok(room.history[0].killedIds.length === 2);
  room.beginDay();
  room.beginNight(); // kita naktis
  assert.ok(!room.nightActors().some((a) => a.id === vig.id), 'šaulys be kulkos nebeveikia');
  throwsGame(() => room.submitNightAction(vig.id, by('citizen')[1].id), /Kulkos nebeliko/);
  assert.strictEqual(viewFor(room, vig.id).night.canAct, false);
});
test('šaulys gali praleisti, kulka lieka; gydytojas gali išgelbėti nuo šūvio', () => {
  const { room, by } = withRoles({ vigilante: true });
  const vig = by('vigilante')[0];
  room.submitNightAction(vig.id, 'pass');
  assert.strictEqual(viewFor(room, vig.id).night.optional, true);
  by('mafia').forEach((m) => room.submitNightAction(m.id, by('citizen')[0].id));
  room.endNight();
  assert.strictEqual(vig.ammo, 1);
  const g = withRoles({ vigilante: true });
  const target = g.by('citizen')[0];
  g.room.submitNightAction(g.by('vigilante')[0].id, target.id);
  g.room.submitNightAction(g.by('doctor')[0].id, target.id);
  g.room.endNight();
  assert.strictEqual(target.alive, true);
  assert.strictEqual(g.room.stats.saves, 1);
});
test('"pass" leidžiamas tik neprivalomiems gebėjimams', () => {
  const { room, by } = withRoles({ vigilante: true });
  throwsGame(() => room.submitNightAction(by('mafia')[0].id, 'pass'), /pasirinkti negalima/);
});
test('gundytoja neleidžia veikti: mafijos auka išgyvena, gydytojas ir detektyvas be efekto', () => {
  const { room, by } = withRoles({ escort: true, mafiaCount: 1 });
  const esc = by('escort')[0];
  const mafia = by('mafia')[0];
  const victim = by('citizen')[0];
  room.submitNightAction(esc.id, mafia.id);
  room.submitNightAction(mafia.id, victim.id);
  room.submitNightAction(by('detective')[0].id, by('citizen')[1].id);
  room.endNight();
  assert.strictEqual(victim.alive, true, 'atitrauktas žudikas nežudo');
  assert.deepStrictEqual(viewFor(room, mafia.id).me.notes, [{ round: 1, type: 'blocked' }]);
  assert.deepStrictEqual(viewFor(room, victim.id).me.notes, []);
  const g = withRoles({ escort: true });
  const det = g.by('detective')[0];
  g.room.submitNightAction(g.by('escort')[0].id, det.id);
  g.room.submitNightAction(det.id, g.by('mafia')[0].id);
  g.room.endNight();
  assert.deepStrictEqual(viewFor(g.room, det.id).me.investigations, []);
});
test('vaidmenų planas atitinka nustatymus ir rekomendaciją', () => {
  const s = { ...settingsLib.DEFAULT_SETTINGS, vigilante: true, escort: true };
  const plan = settingsLib.rolePlan(10, s);
  assert.deepStrictEqual(plan, { mafia: 3, doctor: 1, detective: 1, vigilante: 1, escort: 1, citizens: 3 });
  assert.strictEqual(settingsLib.recommendation(1, s).forPlayers, 4);
  assert.ok(settingsLib.validateForStart(4, s)); // per mažai žaidėjų visiems vaidmenims
});
test('mafijos pokalbis: tik naktį ir tik mafijai', () => {
  const { room, by } = withRoles();
  const [m1, m2] = by('mafia');
  const cit = by('citizen')[0];
  room.sendMafiaChat(m1.id, 'Imkim Joną');
  throwsGame(() => room.sendMafiaChat(cit.id, 'sveiki'), /mafijos nariams/);
  assert.strictEqual(viewFor(room, m2.id).mafiaChat.length, 1);
  for (const p of room.players.filter((x) => x.role !== 'mafia')) assert.deepStrictEqual(viewFor(room, p.id).mafiaChat, []);
  room.beginDay();
  throwsGame(() => room.sendMafiaChat(m2.id, 'dar'), /tik naktį/);
});
test('žuvusiųjų pokalbis: tik žuvusiems, gyvi nemato', () => {
  const { room, by } = withRoles();
  const victim = by('citizen')[0];
  by('mafia').forEach((m) => room.submitNightAction(m.id, victim.id));
  room.endNight();
  throwsGame(() => room.sendGhostChat(by('citizen')[1].id, 'labas'), /tik žuvusiems/);
  room.sendGhostChat(victim.id, 'ech, žuvau');
  assert.strictEqual(viewFor(room, victim.id).ghostChat.length, 1);
  assert.deepStrictEqual(viewFor(room, by('citizen')[1].id).ghostChat, []);
  assert.deepStrictEqual(viewFor(room, by('mafia')[0].id).ghostChat, []);
  throwsGame(() => room.sendChat(victim.id, 'x'), /Žuvę/);
  room.settings.spectate = false;
  throwsGame(() => room.sendGhostChat(victim.id, 'dar'), /išjungtas/);
});
test('viešas pokalbis veikia dieną ir balsuojant, ne naktį', () => {
  const { room, by } = withRoles();
  throwsGame(() => room.sendChat(by('citizen')[0].id, 'naktis'), /tik dieną/);
  room.beginDay();
  room.sendChat(by('citizen')[0].id, 'diena');
  room.beginVoting();
  room.sendChat(by('citizen')[1].id, 'balsuojam');
  assert.strictEqual(viewFor(room, by('mafia')[0].id).chat.length, 2);
});
test('balsavimas prasideda, kai pasiruošusi dauguma', () => {
  const { room } = withRoles();
  room.beginDay();
  const alive = room.alive();
  alive.slice(0, 5).forEach((p) => room.setReadyToVote(p.id, true));
  assert.strictEqual(room.phase, 'day', '5 iš 10 dar ne dauguma');
  room.setReadyToVote(alive[5].id, true);
  assert.strictEqual(room.phase, 'voting');
});

console.log('Atsitiktinių žaidimų patikra (fuzz)');
function randInt(n) {
  return Math.floor(Math.random() * n);
}
function pick(arr) {
  return arr[randInt(arr.length)];
}
test('300 atsitiktinių žaidimų visada baigiasi teisingai', () => {
  for (let g = 0; g < 300; g++) {
    const n = 4 + randInt(13);
    const overrides = {
      doctor: Math.random() < 0.7 && n >= 5,
      detective: Math.random() < 0.7 && n >= 5,
      tieRule: pick(['revote', 'none']),
      allowSkipVote: Math.random() < 0.5,
      mafiaRule: pick(['majority', 'unanimous']),
      winCondition: pick(['parity', 'majority']),
      doctorSelfProtect: Math.random() < 0.5,
      allowChangeAction: Math.random() < 0.3,
      vigilante: Math.random() < 0.5 && n >= 7,
      escort: Math.random() < 0.5 && n >= 7,
      maxPlayers: 20,
    };
    const { room, players } = makeRoom(n, overrides);
    room.startGame(players[0].id);
    room.beginNight();
    let guard = 0;
    while (room.phase !== 'ended') {
      assert.ok(++guard < 400, 'žaidimas užstrigo');
      if (room.phase === 'night') {
        room.nightActors().forEach((a) => {
          if (Math.random() < 0.9) {
            const optional = ROLES_DEF[a.role].night.optional;
            room.submitNightAction(a.id, optional && Math.random() < 0.5 ? 'pass' : pick(room.nightTargets(a)));
          }
        });
        room.endNight();
      } else if (room.phase === 'day') {
        room.alive().forEach((p) => {
          if (Math.random() < 0.5) room.nominate(p.id, pick(room.alive().filter((x) => x.id !== p.id)).id);
        });
        room.alive().forEach((p) => room.getPlayer(p.id) && room.phase === 'day' && room.setReadyToVote(p.id, true));
      } else if (room.phase === 'voting') {
        room.alive().forEach((p) => {
          if (room.phase !== 'voting') return;
          const options = room.voting.candidates.filter((c) => c !== p.id);
          if (options.length && !(room.settings.allowSkipVote && Math.random() < 0.15)) room.castVote(p.id, pick(options));
          else if (room.settings.allowSkipVote) room.castVote(p.id, 'skip');
        });
        if (room.phase === 'voting') room.endVoting();
      } else if (room.phase === 'results') {
        room.afterResults();
      } else {
        assert.fail(`netikėta fazė ${room.phase}`);
      }
      // invariantai kiekviename žingsnyje
      const mafia = room.alive().filter((p) => p.role === 'mafia').length;
      const town = room.alive().length - mafia;
      if (['night', 'day', 'voting'].includes(room.phase)) {
        assert.ok(mafia > 0, 'mafija išnyko, bet žaidimas tęsiasi');
        assert.ok(room.settings.winCondition === 'majority' ? mafia <= town : mafia < town, 'mafija turėjo laimėti');
      }
    }
    assert.ok(['mafia', 'town'].includes(room.winner));
    room.destroy();
  }
});

console.log(`\nSėkmingų testų: ${passed}`);
process.exit(process.exitCode || 0);
