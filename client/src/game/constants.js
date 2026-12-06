// Vaidmenų aprašymai kliento pusėje (turi atitikti serverio roles.js)
export const ROLE_INFO = {
  mafia: { name: 'Mafija', icon: '🔪', team: 'mafia', color: '#d9534f' },
  citizen: { name: 'Pilietis', icon: '🏘️', team: 'town', color: '#d8b863' },
  doctor: { name: 'Gydytojas', icon: '🩺', team: 'town', color: '#6fbf94' },
  detective: { name: 'Detektyvas', icon: '🕵️', team: 'town', color: '#7fa6dd' },
  vigilante: { name: 'Šaulys', icon: '🔫', team: 'town', color: '#d9904f' },
  escort: { name: 'Gundytoja', icon: '💃', team: 'town', color: '#cf86c2' },
};

export const TEAM_NAME = { mafia: 'Mafija', town: 'Miestas' };

export const PHASE_LABEL = {
  lobby: 'Vestibiulis',
  roles: 'Vaidmenų paskyrimas',
  night: 'Naktis',
  day: 'Diena',
  voting: 'Balsavimas',
  results: 'Balsavimo rezultatai',
  ended: 'Žaidimas baigtas',
};

export const DEATH_CAUSE = {
  night: 'nužudytas naktį',
  shot: 'nušautas naktį',
  vote: 'išvarytas balsavimu',
};

export const ACTION_TEXT = {
  kill: { verb: 'Nužudyti', done: 'Auka pasirinkta' },
  protect: { verb: 'Apsaugoti', done: 'Apsauga pasirinkta' },
  investigate: { verb: 'Ištirti', done: 'Tyrimas pradėtas' },
  shoot: { verb: 'Šauti', done: 'Šūvis paruoštas' },
  block: { verb: 'Atitraukti', done: 'Atitraukimas pasirinktas' },
};

// Trumpi pasakojimo sakiniai, kad rytai nebūtų vienodi. Parenkama pagal raundą, todėl visi mato tą patį.
export const DEATH_LINES = [
  (n) => `Ryte miestas rado ${n} negyvą. Durys buvo užrakintos iš vidaus.`,
  (n) => `${n} nebeatėjo į rytinį susirinkimą. Jo kėdė liko tuščia.`,
  (n) => `Naktį kažkas girdėjo šūvį. Dabar jau aišku, kad ${n} nebegrįš.`,
  (n) => `Šalta naktis pasiėmė ${n}. Kažkas iš jūsų žino daugiau, nei sako.`,
];
export const DEATH_LINES_PLURAL = [
  (n) => `Baisus rytas: žuvo ${n}.`,
  (n) => `Naktis pareikalavo dviejų gyvybių: ${n}.`,
];
export const CALM_LINES = [
  'Naktis praėjo tyliai. Visi gyvi, bet ar visi sakė tiesą?',
  'Šį rytą niekas nežuvo. Mafija arba sutrikusi, arba kažkas ją sustabdė.',
  'Tylu. Per tylu. Visi pabudo gyvi.',
];

export const SPLASH = {
  night: { title: 'Miestas užmiega', sub: 'Mafija pabunda…' },
  day: { title: 'Aušta rytas', sub: 'Pažiūrėkime, kas išgyveno' },
  voting: { title: 'Laikas spręsti', sub: 'Kas šiandien išeis iš miesto?' },
};

export const pick = (list, seed) => list[Math.abs(seed) % list.length];

export function formatDuration(ms) {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
