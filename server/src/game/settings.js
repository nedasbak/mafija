const crypto = require('crypto');

const HARD_MIN_PLAYERS = 4;
const HARD_MAX_PLAYERS = 20;

const DEFAULT_SETTINGS = {
  minPlayers: 4,
  maxPlayers: 12,
  mafiaCount: null, // null = automatiškai pagal žaidėjų skaičių
  doctor: true,
  detective: true,
  vigilante: false, // šaulys (viena kulka)
  escort: false, // gundytoja (atitraukia žaidėją)
  discussionSeconds: 120,
  votingSeconds: 45,
  nightSeconds: 40,
  spectate: true, // žuvę žaidėjai mato visų vaidmenis
  revealRoleOnDeath: true, // žuvusio vaidmuo parodomas iš karto
  doctorSelfProtect: true,
  allowSkipVote: true,
  tieRule: 'revote', // 'revote' | 'none'
  allowChangeAction: false, // ar galima keisti naktinį veiksmą jį pateikus
  mafiaRule: 'majority', // 'majority' | 'unanimous'
  winCondition: 'parity', // 'parity' (mafija >= miestas) | 'majority' (mafija > miestas)
};

// Rekomenduojamas mafijos skaičius pagal žaidėjų skaičių
function recommendMafia(n) {
  if (n <= 6) return 1;
  if (n <= 9) return 2;
  if (n <= 12) return 3;
  if (n <= 16) return 4;
  return 5;
}

const maxMafiaFor = (n) => Math.max(1, Math.floor((n - 1) / 2)); // mafija visada mažuma pradžioje

// Vaidmenų skaičiai n žaidėjų žaidimui pagal nustatymus (naudojama ir rekomendacijai, ir paskirstymui)
function rolePlan(n, settings) {
  const mafia = settings.mafiaCount ?? Math.min(recommendMafia(n), maxMafiaFor(n));
  const doctor = settings.doctor ? 1 : 0;
  const detective = settings.detective ? 1 : 0;
  const vigilante = settings.vigilante ? 1 : 0;
  const escort = settings.escort ? 1 : 0;
  const citizens = n - mafia - doctor - detective - vigilante - escort;
  return { mafia, doctor, detective, vigilante, escort, citizens };
}

// Rodoma vestibiulyje: kaip vaidmenys pasiskirstytų dabartiniam (arba mažiausiam leistinam) žaidėjų skaičiui
function recommendation(n, settings) {
  const forPlayers = Math.max(n, settings.minPlayers);
  const plan = rolePlan(forPlayers, settings);
  return { ...plan, citizens: Math.max(0, plan.citizens), forPlayers };
}

const num = (v, min, max, fallback) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
};
const bool = (v, fallback) => (typeof v === 'boolean' ? v : fallback);
const oneOf = (v, list, fallback) => (list.includes(v) ? v : fallback);

// Švarina ir tikrina nustatymus (naudojama serveryje, klientui nepasitikima)
function sanitizeSettings(input, current) {
  const s = { ...current };
  if (input.minPlayers !== undefined) s.minPlayers = num(input.minPlayers, HARD_MIN_PLAYERS, HARD_MAX_PLAYERS, s.minPlayers);
  if (input.maxPlayers !== undefined) s.maxPlayers = num(input.maxPlayers, HARD_MIN_PLAYERS, HARD_MAX_PLAYERS, s.maxPlayers);
  if (s.maxPlayers < s.minPlayers) {
    if (input.maxPlayers !== undefined && input.minPlayers === undefined) s.minPlayers = s.maxPlayers;
    else s.maxPlayers = s.minPlayers;
  }
  if (input.mafiaCount !== undefined) {
    s.mafiaCount = input.mafiaCount === null || input.mafiaCount === '' ? null : num(input.mafiaCount, 1, 8, 1);
  }
  s.doctor = bool(input.doctor, s.doctor);
  s.detective = bool(input.detective, s.detective);
  s.vigilante = bool(input.vigilante, s.vigilante);
  s.escort = bool(input.escort, s.escort);
  if (input.discussionSeconds !== undefined) s.discussionSeconds = num(input.discussionSeconds, 20, 600, s.discussionSeconds);
  if (input.votingSeconds !== undefined) s.votingSeconds = num(input.votingSeconds, 10, 180, s.votingSeconds);
  if (input.nightSeconds !== undefined) s.nightSeconds = num(input.nightSeconds, 10, 120, s.nightSeconds);
  s.spectate = bool(input.spectate, s.spectate);
  s.revealRoleOnDeath = bool(input.revealRoleOnDeath, s.revealRoleOnDeath);
  s.doctorSelfProtect = bool(input.doctorSelfProtect, s.doctorSelfProtect);
  s.allowSkipVote = bool(input.allowSkipVote, s.allowSkipVote);
  s.allowChangeAction = bool(input.allowChangeAction, s.allowChangeAction);
  s.tieRule = oneOf(input.tieRule, ['revote', 'none'], s.tieRule);
  s.mafiaRule = oneOf(input.mafiaRule, ['majority', 'unanimous'], s.mafiaRule);
  s.winCondition = oneOf(input.winCondition, ['parity', 'majority'], s.winCondition);
  return s;
}

// Patikrina, ar su šiais nustatymais galima pradėti žaidimą su n žaidėjų. Grąžina klaidos tekstą arba null.
function validateForStart(n, settings) {
  const plan = rolePlan(n, settings);
  if (plan.mafia > maxMafiaFor(n)) {
    return `Per daug mafijos narių (${plan.mafia}) ${n} žaidėjams. Daugiausia: ${maxMafiaFor(n)}`;
  }
  if (plan.citizens < 0) return 'Nepakanka žaidėjų visiems vaidmenims. Sumažinkite mafiją arba išjunkite vaidmenis';
  return null;
}

// Saugus (kriptografinis) vaidmenų paskirstymas. Grąžina masyvą vaidmenų id eilės tvarka.
function assignRoles(n, settings) {
  const plan = rolePlan(n, settings);
  const roles = [];
  Object.entries(plan).forEach(([key, count]) => {
    const id = key === 'citizens' ? 'citizen' : key;
    for (let i = 0; i < count; i++) roles.push(id);
  });
  secureShuffle(roles);
  return roles;
}

// Fisher-Yates su crypto.randomInt
function secureShuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

module.exports = {
  DEFAULT_SETTINGS,
  HARD_MIN_PLAYERS,
  HARD_MAX_PLAYERS,
  recommendMafia,
  recommendation,
  rolePlan,
  sanitizeSettings,
  validateForStart,
  assignRoles,
  secureShuffle,
};
