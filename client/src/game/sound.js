// Garsai sintetinami naršyklėje (Web Audio), todėl jokių garso failų nereikia.
const KEY_SFX = 'mafija-sfx';
const KEY_MUSIC = 'mafija-music';

const read = (key, fallback) => {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v === '1';
  } catch {
    return fallback;
  }
};
const write = (key, val) => {
  try {
    localStorage.setItem(key, val ? '1' : '0');
  } catch {
    /* localStorage gali būti nepasiekiamas */
  }
};

let ctx = null;
let master = null;
let musicNodes = null;
let musicTimer = null;
const state = { sfx: read(KEY_SFX, true), music: read(KEY_MUSIC, true), unlocked: false };
const listeners = new Set();

function ensureCtx() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.8;
  master.connect(ctx.destination);
  return ctx;
}

function tone(freq, start, dur, { type = 'sine', vol = 0.15, slideTo = null, dest = null } = {}) {
  const c = ensureCtx();
  if (!c) return;
  const t0 = c.currentTime + start;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.03, dur / 3));
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(dest || master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

const EFFECTS = {
  click: () => tone(520, 0, 0.06, { type: 'triangle', vol: 0.08 }),
  night: () => {
    tone(330, 0, 1.8, { type: 'sine', vol: 0.16, slideTo: 110 });
    tone(165, 0.1, 1.8, { type: 'triangle', vol: 0.08, slideTo: 82 });
  },
  day: () => [262, 330, 392, 523].forEach((f, i) => tone(f, i * 0.12, 1.2, { type: 'sine', vol: 0.12 })),
  voteStart: () => {
    tone(440, 0, 0.12, { type: 'square', vol: 0.06 });
    tone(440, 0.2, 0.12, { type: 'square', vol: 0.06 });
    tone(660, 0.4, 0.25, { type: 'square', vol: 0.06 });
  },
  eliminated: () => {
    tone(160, 0, 0.7, { type: 'sawtooth', vol: 0.14, slideTo: 40 });
    tone(80, 0, 0.9, { type: 'sine', vol: 0.2, slideTo: 30 });
  },
  tick: () => tone(1000, 0, 0.05, { type: 'square', vol: 0.04 }),
  win: () => [392, 494, 587, 784].forEach((f, i) => tone(f, i * 0.14, 0.9, { type: 'triangle', vol: 0.14 })),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, i * 0.2, 1, { type: 'sawtooth', vol: 0.07 })),
};

// Fono muzika: tamsus dronas su retais lėtais "varpeliais"
function startMusic() {
  const c = ensureCtx();
  if (!c || musicNodes) return;
  const gain = c.createGain();
  gain.gain.value = 0.0001;
  gain.gain.exponentialRampToValueAtTime(0.10, c.currentTime + 3);
  const filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  filter.connect(gain).connect(master);

  const oscs = [55, 55.4, 82.4, 110.3].map((f, i) => {
    const o = c.createOscillator();
    o.type = i % 2 ? 'sawtooth' : 'triangle';
    o.frequency.value = f;
    const g = c.createGain();
    g.gain.value = i < 2 ? 0.5 : 0.25;
    o.connect(g).connect(filter);
    o.start();
    return o;
  });
  const lfo = c.createOscillator();
  const lfoGain = c.createGain();
  lfo.frequency.value = 0.07;
  lfoGain.gain.value = 180;
  lfo.connect(lfoGain).connect(filter.frequency);
  lfo.start();
  musicNodes = { gain, oscs, lfo };

  const scale = [220, 261.6, 293.7, 329.6, 392, 440]; // a-moll
  const ping = () => {
    if (!musicNodes) return;
    tone(scale[Math.floor(Math.random() * scale.length)], 0, 2.6, { type: 'sine', vol: 0.05, dest: gain });
    musicTimer = setTimeout(ping, 3500 + Math.random() * 5000);
  };
  musicTimer = setTimeout(ping, 2500);
}

function stopMusic() {
  if (!musicNodes) return;
  const { gain, oscs, lfo } = musicNodes;
  musicNodes = null;
  clearTimeout(musicTimer);
  const c = ctx;
  gain.gain.cancelScheduledValues(c.currentTime);
  gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), c.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.8);
  setTimeout(() => {
    oscs.forEach((o) => o.stop());
    lfo.stop();
  }, 900);
}

function emit() {
  listeners.forEach((fn) => fn({ ...state }));
}

export const sound = {
  get state() {
    return { ...state };
  },
  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  // Naršyklės reikalauja vartotojo veiksmo prieš paleidžiant garsą
  unlock() {
    const c = ensureCtx();
    if (!c) return;
    if (c.state === 'suspended') c.resume();
    state.unlocked = true;
    if (state.music) startMusic();
  },
  play(name) {
    if (!state.sfx || !state.unlocked) return;
    try {
      EFFECTS[name]?.();
    } catch {
      /* garso klaidos nekritinės */
    }
  },
  setSfx(on) {
    state.sfx = on;
    write(KEY_SFX, on);
    emit();
  },
  setMusic(on) {
    state.music = on;
    write(KEY_MUSIC, on);
    if (state.unlocked) (on ? startMusic : stopMusic)();
    emit();
  },
};
