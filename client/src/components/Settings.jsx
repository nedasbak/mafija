const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const DISCUSSION = [30, 60, 90, 120, 180, 240, 300, 420, 600];
const VOTING = [15, 30, 45, 60, 90, 120, 180];
const NIGHT = [15, 20, 30, 40, 60, 90, 120];

const fmt = (s) => (s >= 60 ? `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ''}` : `${s} s`);

function Toggle({ label, hint, checked, disabled, onChange }) {
  return (
    <label className={`toggle ${disabled ? 'disabled' : ''}`}>
      <span>
        {label}
        {hint && <small>{hint}</small>}
      </span>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <i className="switch" aria-hidden="true" />
    </label>
  );
}

function Select({ label, value, options, disabled, onChange, format = (v) => v }) {
  return (
    <label className="field inline">
      {label}
      <select value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => {
          const [v, text] = Array.isArray(o) ? o : [o, format(o)];
          return (
            <option key={String(v)} value={v}>
              {text}
            </option>
          );
        })}
      </select>
    </label>
  );
}

export default function Settings({ room, editable, playerCount, onChange }) {
  const s = room.settings;
  const rec = room.recommendation;
  const dis = !editable;
  const set = (key) => (val) => onChange({ [key]: val });
  const num = (key) => (val) => onChange({ [key]: Number(val) });

  return (
    <section className="panel settings">
      <h2>Nustatymai {!editable && <span className="muted small">(keičia šeimininkas)</span>}</h2>

      <div className="recommend">
        <strong>Su {rec.forPlayers} žaidėjais bus:</strong> mafija {rec.mafia}
        {rec.doctor ? ', gydytojas 1' : ''}
        {rec.detective ? ', detektyvas 1' : ''}
        {rec.vigilante ? ', šaulys 1' : ''}
        {rec.escort ? ', gundytoja 1' : ''}, piliečių {rec.citizens}
        {playerCount < s.minPlayers && <span className="muted"> (kol kas prisijungę {playerCount})</span>}
      </div>

      <h3>Žaidėjai</h3>
      <div className="grid-2">
        <Select label="Mažiausiai" value={s.minPlayers} options={range(4, 20)} disabled={dis} onChange={num('minPlayers')} />
        <Select label="Daugiausiai" value={s.maxPlayers} options={range(4, 20)} disabled={dis} onChange={num('maxPlayers')} />
        <Select
          label="Mafijos narių"
          value={s.mafiaCount ?? 'auto'}
          options={[['auto', `Automatiškai (${rec.mafia})`], ...range(1, 6)]}
          disabled={dis}
          onChange={(v) => onChange({ mafiaCount: v === 'auto' ? null : Number(v) })}
        />
      </div>

      <h3>Vaidmenys</h3>
      <Toggle label="Gydytojas" checked={s.doctor} disabled={dis} onChange={set('doctor')} />
      <Toggle label="Detektyvas" checked={s.detective} disabled={dis} onChange={set('detective')} />
      <Toggle label="Šaulys" hint="Viena kulka visam žaidimui" checked={s.vigilante} disabled={dis} onChange={set('vigilante')} />
      <Toggle label="Gundytoja" hint="Kiekvieną naktį užima vieną žaidėją" checked={s.escort} disabled={dis} onChange={set('escort')} />
      <Toggle label="Gydytojas gali saugoti save" checked={s.doctorSelfProtect} disabled={dis} onChange={set('doctorSelfProtect')} />

      <h3>Trukmė</h3>
      <div className="grid-2">
        <Select label="Diskusija" value={s.discussionSeconds} options={DISCUSSION} format={fmt} disabled={dis} onChange={num('discussionSeconds')} />
        <Select label="Balsavimas" value={s.votingSeconds} options={VOTING} format={fmt} disabled={dis} onChange={num('votingSeconds')} />
        <Select label="Naktis" value={s.nightSeconds} options={NIGHT} format={fmt} disabled={dis} onChange={num('nightSeconds')} />
      </div>

      <h3>Taisyklės</h3>
      <div className="grid-2">
        <Select
          label="Lygiosios"
          value={s.tieRule}
          options={[['revote', 'Pakartotinis balsavimas'], ['none', 'Niekas nepašalinamas']]}
          disabled={dis}
          onChange={set('tieRule')}
        />
        <Select
          label="Mafijos sprendimas"
          value={s.mafiaRule}
          options={[['majority', 'Balsų dauguma'], ['unanimous', 'Vienbalsiai']]}
          disabled={dis}
          onChange={set('mafiaRule')}
        />
        <Select
          label="Mafija laimi, kai"
          value={s.winCondition}
          options={[['parity', 'jų tiek pat, kiek miesto'], ['majority', 'jų daugiau nei miesto']]}
          disabled={dis}
          onChange={set('winCondition')}
        />
      </div>
      <Toggle label="Galima praleisti balsavimą" checked={s.allowSkipVote} disabled={dis} onChange={set('allowSkipVote')} />
      <Toggle label="Galima keisti naktinį veiksmą" hint="Kol baigsis naktis" checked={s.allowChangeAction} disabled={dis} onChange={set('allowChangeAction')} />
      <Toggle label="Žuvusieji stebi žaidimą" hint="Mato visų vaidmenis" checked={s.spectate} disabled={dis} onChange={set('spectate')} />
      <Toggle label="Žuvusiojo vaidmuo parodomas iš karto" hint="Kitaip tik žaidimo pabaigoje" checked={s.revealRoleOnDeath} disabled={dis} onChange={set('revealRoleOnDeath')} />
    </section>
  );
}
