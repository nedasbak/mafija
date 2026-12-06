require('dotenv').config();
const path = require('path');
const fs = require('fs');
const http = require('http');
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const { attachSocketServer } = require('./socket');

const PORT = process.env.PORT || 4000;
const CLIENT_URL = process.env.CLIENT_URL || '';

const app = express();
app.use(cors(CLIENT_URL ? { origin: CLIENT_URL.split(',') } : undefined));
app.get('/api/health', (req, res) => res.json({ ok: true }));

// Produkcijoje serveris pats aptarnauja sukompiliuotą React klientą (client/dist)
const dist = path.join(__dirname, '..', '..', 'client', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

// Neprivaloma: pasibaigusių žaidimų istorija MongoDB
let GameRecord = null;
async function connectDB() {
  if (!process.env.MONGODB_URI) {
    console.log('MONGODB_URI nenurodytas: žaidimų istorija nebus saugoma (žaidimas veikia normaliai)');
    return;
  }
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    GameRecord = require('./models/GameRecord');
    console.log('Prisijungta prie MongoDB');
  } catch (e) {
    console.error('Nepavyko prisijungti prie MongoDB, istorija nebus saugoma:', e.message);
  }
}

function saveGame(room) {
  if (!GameRecord) return;
  GameRecord.create({
    code: room.code,
    winner: room.winner,
    rounds: room.round,
    startedAt: new Date(room.startedAt),
    endedAt: new Date(room.endedAt),
    players: room.players.map((p) => ({
      name: p.name,
      role: p.role,
      survived: p.alive,
      diedRound: p.diedRound ?? undefined,
      deathCause: p.deathCause ?? undefined,
      votesReceived: p.votesReceived,
    })),
    stats: room.stats,
    settings: room.settings,
  }).catch((e) => console.error('Nepavyko išsaugoti žaidimo:', e.message));
}

const server = http.createServer(app);
attachSocketServer(server, { clientUrl: CLIENT_URL, onGameEnded: saveGame });

if (process.env.VERCEL) {
  module.exports = server;
  connectDB();
} else {
  connectDB().finally(() => {
    server.listen(PORT, () => console.log(`Mafijos serveris veikia: http://localhost:${PORT}`));
  });
}
