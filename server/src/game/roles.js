// Vaidmenų registras. Norint pridėti naują vaidmenį:
//  1) čia aprašykite jį (team, night veiksmas),
//  2) jei veiksmas naujo tipo - pridėkite jo apdorojimą Room.resolveNight() faile Room.js,
//  3) įtraukite į assignRoles() (settings.js) ir sąsajos aprašymą kliente.

const TEAMS = { MAFIA: 'mafia', TOWN: 'town' };

const ROLES = {
  mafia: {
    id: 'mafia',
    team: TEAMS.MAFIA,
    name: 'Mafija',
    icon: '🔪',
    description:
      'Žinote kitus mafijos narius. Kiekvieną naktį kartu pasirenkate vieną žaidėją, kuris bus nužudytas. Dieną apsimeskite nekaltais.',
    night: { action: 'kill', prompt: 'Pasirinkite auką', allowSelf: false, allowTeam: false },
  },
  citizen: {
    id: 'citizen',
    team: TEAMS.TOWN,
    name: 'Pilietis',
    icon: '🏘️',
    description: 'Neturite naktinio gebėjimo. Dienos diskusijoje ir balsavime padėkite miestui išaiškinti mafiją.',
    night: null,
  },
  vigilante: {
    id: 'vigilante',
    team: TEAMS.TOWN,
    name: 'Šaulys',
    icon: '🔫',
    description:
      'Per visą žaidimą turite vieną kulką. Naktį galite nušauti įtariamąjį, bet jei suklysite, žus nekaltas. Galite ir nešauti.',
    night: { action: 'shoot', prompt: 'Ar šausite?', allowSelf: false, allowTeam: true, optional: true },
  },
  escort: {
    id: 'escort',
    team: TEAMS.TOWN,
    name: 'Gundytoja',
    icon: '💃',
    description: 'Kiekvieną naktį užimate vieną žaidėją, todėl jo naktinis gebėjimas tą naktį neveikia. Nukentėjęs tik gauna žinią, kad buvo atitrauktas.',
    night: { action: 'block', prompt: 'Ką atitraukti?', allowSelf: false, allowTeam: true },
  },
  doctor: {
    id: 'doctor',
    team: TEAMS.TOWN,
    name: 'Gydytojas',
    icon: '🩺',
    description: 'Kiekvieną naktį galite apsaugoti vieną žaidėją. Jei mafija pasirinks jį auka, jis išgyvens.',
    night: { action: 'protect', prompt: 'Ką apsaugoti?', allowSelf: 'doctorSelfProtect', allowTeam: true },
  },
  detective: {
    id: 'detective',
    team: TEAMS.TOWN,
    name: 'Detektyvas',
    icon: '🕵️',
    description: 'Kiekvieną naktį galite ištirti vieną žaidėją ir sužinoti, ar jis priklauso mafijai.',
    night: { action: 'investigate', prompt: 'Ką ištirti?', allowSelf: false, allowTeam: true },
  },
};

const getRole = (id) => ROLES[id];
const teamOf = (roleId) => ROLES[roleId].team;

module.exports = { ROLES, TEAMS, getRole, teamOf };
