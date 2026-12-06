import { ROLE_INFO } from '../game/constants.js';

const ROLE_TEXT = {
  mafia: 'Žino vienas kitą. Naktį kartu pasirenka auką. Dieną apsimeta nekaltais.',
  citizen: 'Naktį miega. Dieną aiškinasi, kas meluoja, ir balsuoja.',
  doctor: 'Naktį gali apsaugoti vieną žaidėją nuo mafijos.',
  detective: 'Naktį gali ištirti vieną žaidėją ir sužinoti, ar jis mafijos narys.',
  vigilante: 'Turi vieną kulką visam žaidimui. Gali nušauti įtariamąjį, bet klaida kainuoja nekalto gyvybę. (Pasirenkamas)',
  escort: 'Naktį užima vieną žaidėją, ir jo gebėjimas tą naktį neveikia. (Pasirenkamas)',
};

export default function HowToPlay() {
  return (
    <section className="how" id="kaip-zaisti">
      <h2>Kaip žaisti</h2>
      <ol className="how-steps">
        <li>
          <strong>Susirinkite.</strong> Vienas sukuria kambarį ir išsiunčia draugams kodą ar nuorodą. Reikia bent 4 žaidėjų.
        </li>
        <li>
          <strong>Gaukite slaptus vaidmenis.</strong> Serveris atsitiktinai paskirsto vaidmenis. Savo vaidmenį matote tik jūs.
        </li>
        <li>
          <strong>Naktis.</strong> Mafija pasirenka auką, gydytojas saugo, detektyvas tiria.
        </li>
        <li>
          <strong>Diena.</strong> Sužinote, kas nutiko naktį. Diskutuokite, siūlykite įtariamuosius ir balsuokite.
        </li>
        <li>
          <strong>Pergalė.</strong> Miestas laimi, kai išvaromi visi mafijos nariai. Mafija laimi, kai jų pasidaro tiek pat, kiek miestiečių.
        </li>
        <li>
          <strong>Kalbėkitės.</strong> Žaidime yra bendras dienos pokalbis, tačiau smagiausia žaisti kartu balso skambutyje. Mafija naktį turi slaptą pokalbį, o žuvusieji turi savo „kapines“.
        </li>
      </ol>
      <div className="how-roles">
        {Object.entries(ROLE_INFO).map(([id, r]) => (
          <div className="how-role" key={id}>
            <span className="how-icon">{r.icon}</span>
            <div>
              <strong style={{ color: r.color }}>{r.name}</strong>
              <p>{ROLE_TEXT[id]}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
