// Tinklo sluoksnio testas su netikru socket.io (be realaus tinklo): node test/socket.test.js
const assert = require('assert');
const Module = require('module');

// --- netikras socket.io ---
const emitted = []; // {to, event, data}
let connectionHandler;
class FakeServer {
  constructor() {
    this.sockets = { sockets: new Map() };
  }
  on(ev, fn) {
    if (ev === 'connection') connectionHandler = fn;
  }
  to(id) {
    return { emit: (event, data) => emitted.push({ to: id, event, data }) };
  }
}
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  return request === 'socket.io' ? 'socket.io' : origResolve.call(this, request, ...rest);
};
require.cache['socket.io'] = { id: 'socket.io', filename: 'socket.io', loaded: true, exports: { Server: FakeServer } };

const { attachSocketServer } = require('../src/socket');
const { io, rooms } = attachSocketServer({}, { clientUrl: '', onGameEnded: () => {} });

let counter = 0;
function connect() {
  const handlers = {};
  const socket = {
    id: `s${++counter}`,
    data: {},
    on: (ev, fn) => (handlers[ev] = fn),
    call: (ev, payload = {}) => new Promise((resolve) => handlers[ev](payload, resolve)),
    disconnect: () => handlers.disconnect && handlers.disconnect(),
  };
  io.sockets.sockets.set(socket.id, socket);
  connectionHandler(socket);
  return socket;
}
const lastState = (sock) => [...emitted].reverse().find((e) => e.to === sock.id && e.event === 'state')?.data;

(async () => {
  const host = connect();
  const created = await host.call('room:create', { name: 'Šeimininkas' });
  assert.ok(created.ok && created.code && created.token);

  const clients = [{ sock: host, ...created }];
  for (let i = 1; i < 6; i++) {
    const s = connect();
    const res = await s.call('room:join', { code: created.code.toLowerCase(), name: `Žaidėjas${i}` });
    assert.ok(res.ok, res.error);
    clients.push({ sock: s, ...res });
  }
  console.log('  ok  kambarys sukurtas, 6 žaidėjai prisijungė');

  assert.strictEqual((await connect().call('room:join', { code: 'NERAS', name: 'X' })).ok, false);
  assert.strictEqual((await connect().call('room:join', { code: created.code, name: 'žaidėjas1' })).ok, false);
  console.log('  ok  neegzistuojantis kambarys ir pasikartojantis vardas atmetami');

  // neprisijungęs socket'as negali nieko daryti
  const stranger = connect();
  assert.strictEqual((await stranger.call('game:start')).ok, false);
  assert.strictEqual((await stranger.call('vote:cast', { targetId: 'x' })).ok, false);
  console.log('  ok  nepriregistruotas socket negali atlikti veiksmų');

  // ne šeimininkas negali pradėti
  assert.strictEqual((await clients[1].sock.call('game:start')).ok, false);
  for (const c of clients.slice(1)) assert.ok((await c.sock.call('lobby:ready', { ready: true })).ok);
  assert.strictEqual((await clients[1].sock.call('lobby:settings', { settings: { doctor: false } })).ok, false);
  assert.ok((await host.call('lobby:settings', { settings: { nightSeconds: 20 } })).ok);
  assert.strictEqual(lastState(clients[3].sock).room.settings.nightSeconds, 20);

  // žaidėjas atsijungia ir prisijungia iš naujo su raktu
  const c2 = clients[2];
  c2.sock.disconnect();
  assert.strictEqual(lastState(host).players.find((p) => p.id === c2.playerId).connected, false);
  const back = connect();
  assert.strictEqual((await back.call('room:resume', { code: created.code, playerId: c2.playerId, token: 'blogas' })).ok, false);
  assert.ok((await back.call('room:resume', { code: created.code, playerId: c2.playerId, token: c2.token })).ok);
  assert.strictEqual(lastState(host).players.find((p) => p.id === c2.playerId).connected, true);
  c2.sock = back;
  console.log('  ok  atsijungimas ir sugrįžimas su raktu');

  assert.ok((await host.call('game:start')).ok);
  const room = rooms.get(created.code);
  assert.strictEqual(room.phase, 'roles');
  room.beginNight();

  // kiekvienas klientas gauna tik savo informaciją
  for (const c of clients) {
    const st = lastState(c.sock);
    assert.strictEqual(st.me.id, c.playerId);
    assert.ok(st.me.role);
    const json = JSON.stringify(st);
    clients.filter((o) => o !== c).forEach((o) => assert.ok(!json.includes(o.token), 'nutekėjo raktas'));
    const visible = st.players.filter((p) => p.role).map((p) => p.id);
    const mine = st.me.role === 'mafia' ? room.players.filter((p) => p.role === 'mafia').map((p) => p.id) : [c.playerId];
    assert.deepStrictEqual(visible.sort(), mine.sort(), `${st.me.role} mato per daug`);
  }
  console.log('  ok  kiekvienas žaidėjas mato tik leistinus vaidmenis');

  // naktinis veiksmas per socket'ą
  const mafia = clients.find((c) => lastState(c.sock).me.role === 'mafia');
  const citizen = clients.find((c) => lastState(c.sock).me.role === 'citizen');
  assert.strictEqual((await citizen.sock.call('night:action', { targetId: mafia.playerId })).ok, false);
  const tgt = lastState(mafia.sock).night.targets[0];
  assert.ok((await mafia.sock.call('night:action', { targetId: tgt })).ok);
  assert.strictEqual((await mafia.sock.call('night:action', { targetId: tgt })).ok, false);
  assert.strictEqual(lastState(mafia.sock).night.locked, true);
  console.log('  ok  naktiniai veiksmai per socket, pakartotinis atmetamas');

  // šeimininko išmetimas po žaidimo pradžios negalimas
  assert.strictEqual((await host.call('lobby:kick', { targetId: clients[1].playerId })).ok, false);

  // spam apsauga
  const spammer = connect();
  let blocked = 0;
  for (let i = 0; i < 60; i++) if ((await spammer.call('room:join', { code: 'XXXXX', name: 'a' })).error?.includes('Per daug')) blocked++;
  assert.ok(blocked > 0, 'spam apsauga neveikia');
  console.log('  ok  spam apsauga veikia');

  room.destroy();
  console.log('\nTinklo sluoksnio testai praėjo');
  process.exit(0);
})().catch((e) => {
  console.error('FAIL', e);
  process.exit(1);
});
