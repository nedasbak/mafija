const mongoose = require('mongoose');

// Pasibaigusio žaidimo įrašas (istorija / statistika). Aktyvūs žaidimai gyvena serverio atmintyje.
const gameRecordSchema = new mongoose.Schema(
  {
    code: { type: String, required: true },
    winner: { type: String, enum: ['mafia', 'town'], required: true },
    rounds: { type: Number, required: true },
    startedAt: { type: Date, required: true },
    endedAt: { type: Date, required: true },
    players: [
      {
        name: String,
        role: { type: String, enum: ['mafia', 'citizen', 'doctor', 'detective', 'vigilante', 'escort'] },
        survived: Boolean,
        diedRound: Number,
        deathCause: String,
        votesReceived: Number,
      },
    ],
    stats: {
      mafiaKills: Number,
      saves: Number,
      investigations: Number,
      votedOut: Number,
      noElimination: Number,
      shots: Number,
      blocks: Number,
    },
    settings: mongoose.Schema.Types.Mixed,
  },
  { timestamps: true }
);

module.exports = mongoose.model('GameRecord', gameRecordSchema);
