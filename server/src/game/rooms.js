const crypto = require('crypto');
const { Room } = require('./Room');

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // be painiojamų simbolių (0/O, 1/I)
const EMPTY_ROOM_TTL_MS = 15 * 60 * 1000;
const MAX_ROOMS = 500;

class RoomManager {
  // hooks: { notify(room), onEnded(room), onKick(player) }
  constructor(hooks = {}) {
    this.hooks = hooks;
    this.rooms = new Map();
    this.cleanupTimer = setInterval(() => this.cleanup(), 60 * 1000);
    this.cleanupTimer.unref?.();
  }

  generateCode() {
    for (let attempt = 0; attempt < 50; attempt++) {
      let code = '';
      for (let i = 0; i < 5; i++) code += CODE_CHARS[crypto.randomInt(0, CODE_CHARS.length)];
      if (!this.rooms.has(code)) return code;
    }
    throw new Error('Nepavyko sugeneruoti kambario kodo');
  }

  create() {
    if (this.rooms.size >= MAX_ROOMS) throw Object.assign(new Error('Serveris užimtas, bandykite vėliau'), { game: true });
    const code = this.generateCode();
    const room = new Room(code, {
      notify: this.hooks.notify,
      onEnded: this.hooks.onEnded,
      onKick: this.hooks.onKick,
      onEmpty: (r) => this.rooms.delete(r.code),
    });
    this.rooms.set(code, room);
    return room;
  }

  get(code) {
    return this.rooms.get(String(code || '').trim().toUpperCase()) || null;
  }

  // Šalina kambarius, kuriuose seniai nėra prisijungusių žaidėjų
  cleanup() {
    const now = Date.now();
    for (const room of this.rooms.values()) {
      const anyoneOnline = room.players.some((p) => p.connected);
      if (anyoneOnline) {
        room.lastActiveAt = now;
        continue;
      }
      room.lastActiveAt = room.lastActiveAt || room.createdAt;
      if (now - room.lastActiveAt > EMPTY_ROOM_TTL_MS) {
        room.destroy();
        this.rooms.delete(room.code);
      }
    }
  }
}

module.exports = { RoomManager };
