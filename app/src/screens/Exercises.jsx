import { useEffect, useState } from 'preact/hooks';
import { MUSCLES, EQUIPMENT, TYPES, search, LIBRARY } from '../exercises.js';
import { db, useExercises, useLive, finishedWorkouts, save, remove, uid, useSettings, kvGet, kvSet } from '../db.js';
import { exerciseSeries, recordsOf, safeUrl, fmtKg, fmtSec, topUsed } from '../calc.js';
import { Figure, FIGURE_OF } from '../figures.jsx';
import { TIPS } from '../tips.js';
import { LineChart, Chips, PERIODS, sinceOf } from '../chart.jsx';
import { Sheet, Icon, toast, dateFr } from '../ui.jsx';
import { MuscleMap } from '../muscles.jsx';


const GROUPS = [...new Set(Object.values(MUSCLES).map(m => m.group))];

export function MuscleSelect({ value, onChange }) {
  return (
    <select value={value} onChange={e => onChange(e.target.value)} aria-label="Muscle">
      <option value="">Tous les muscles</option>
      {GROUPS.map(g => (
        <optgroup label={g}>
          {Object.keys(MUSCLES).filter(k => MUSCLES[k].group === g).length > 1 && <option value={'g:' + g}>{g} (tout)</option>}
          {Object.entries(MUSCLES).filter(([, m]) => m.group === g).map(([k, m]) => <option value={k}>{m.label}</option>)}
        </optgroup>
      ))}
    </select>
  );
}

// Liste filtrable. pick : (ids[]) => void pour le mode sélection multiple.
export function ExerciseList({ pick, onCancel }) {
  const all = useExercises();
  const [q, setQ] = useState(''), [mu, setMu] = useState(''), [eq, setEq] = useState('');
  const [sel, setSel] = useState([]);
  const [open, setOpen] = useState(null), [edit, setEdit] = useState(null);
  const list = search(all, q, mu, eq);
  const ws = useLive(finishedWorkouts, [], []), settings = useSettings();
  const byId = Object.fromEntries(all.map(e => [e.id, e]));
  const top = q || mu || eq ? [] : topUsed(ws, (settings.pins || []).filter(id => byId[id]), 10).map(id => byId[id]).filter(Boolean);
  const row = e => {
    const on = sel.includes(e.id);
    return (
      <button class={'ex-row' + (on ? ' on' : '')} onClick={() => pick ? setSel(on ? sel.filter(x => x !== e.id) : [...sel, e.id]) : setOpen(e)}>
        <span class="ex-badge">{(MUSCLES[e.muscle]?.label || '?').slice(0, 2)}</span>
        <span class="ex-txt"><b>{e.name}{settings.pins?.includes(e.id) ? ' 📌' : ''}</b><small>{MUSCLES[e.muscle]?.label} · {EQUIPMENT[e.equipment]}{e.custom ? ' · perso' : ''}{FIGURE_OF[e.id] || TIPS[e.id] ? ' · schéma et conseils' : ''}</small></span>
        {pick && <span class="tick">{on ? <Icon n="check" /> : ''}</span>}
      </button>
    );
  };

  return (
    <div class="ex-list">
      <div class="filters">
        <input type="search" placeholder="Rechercher (français ou anglais)" value={q} onInput={e => setQ(e.target.value)} />
        <div class="row2">
          <MuscleSelect value={mu} onChange={setMu} />
          <select value={eq} onChange={e => setEq(e.target.value)} aria-label="Équipement">
            <option value="">Tout équipement</option>
            {Object.entries(EQUIPMENT).map(([k, v]) => <option value={k}>{v}</option>)}
          </select>
        </div>
      </div>
      {!pick && <button class="btn ghost wide" onClick={() => setEdit({})}><Icon n="plus" /> Créer un exercice</button>}
      {top.length > 0 && <><div class="count">Les plus utilisés{settings.pins?.length ? ' et épinglés' : ''}</div>{top.map(row)}</>}
      <div class="count">{list.length} exercice{list.length > 1 ? 's' : ''}</div>
      {list.map(row)}
      {pick && (
        <div class="pick-bar">
          <button class="btn ghost" onClick={onCancel}>Annuler</button>
          <button class="btn" disabled={!sel.length} onClick={() => pick(sel)}>Ajouter {sel.length || ''}</button>
        </div>
      )}
      {open && <ExerciseDetail ex={open} onClose={() => setOpen(null)} onEdit={() => { setEdit(open); setOpen(null); }} />}
      {edit && <ExerciseForm ex={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

const METRICS = {
  kg: [['e1rm', '1RM estimé', 'kg'], ['kg', 'Charge max', 'kg'], ['vol', 'Volume', 'kg'], ['reps', 'Reps max', '']],
  pdc: [['reps', 'Reps max', ''], ['vol', 'Volume (lest)', 'kg']],
  assist: [['reps', 'Reps max', '']],
  duree: [['sec', 'Durée max', '']],
  cardio: [['sec', 'Durée', ''], ['km', 'Distance', 'km']]
};

export function ExerciseDetail({ ex: ex0, onClose, onEdit }) {
  const ws = useLive(finishedWorkouts, [], []), settings = useSettings();
  const ex = useExercises().find(e => e.id === ex0.id) || ex0; // version à jour (lien vidéo modifié)
  const pins = settings.pins || [], pinned = pins.includes(ex.id);
  const togglePin = () => kvSet('settings', { ...settings, pins: pinned ? pins.filter(x => x !== ex.id) : [...pins, ex.id].slice(-10) });
  const [kn, setKn] = useState(null);
  useEffect(() => { kvGet('knowledge').then(k => setKn(k?.items.filter(x => x.exId === ex.id) || [])); }, [ex.id]);
  const tip = TIPS[ex.id];
  const setVideo = async () => {
    const v = prompt('Lien vers ta vidéo (YouTube, Drive, iCloud…). Laisse vide pour supprimer.', ex.video || '');
    if (v === null) return;
    const url = v.trim() ? safeUrl(v) : '';
    if (url === null) return toast('Lien invalide : il doit commencer par https://');
    const own = await db.exercises.get(ex.id);
    await save('exercises', { ...(own || { id: ex.id }), video: url });
  };
  const metrics = METRICS[ex.type] || METRICS.kg;
  const [metric, setMetric] = useState(metrics[0][0]), [period, setPeriod] = useState('3m');
  const series = exerciseSeries(ws, ex.id);
  const fmt = k => v => (k === 'sec' ? fmtSec(v) : fmtKg(v));
  const m = metrics.find(x => x[0] === metric) || metrics[0];
  const since = sinceOf(period);
  const recs = recordsOf(series, metrics.map(x => x[0]));
  const hist = ws.filter(w => w.exercises.some(e => e.exId === ex.id)).slice(0, 8);
  return (
    <Sheet title={ex.name} onClose={onClose} full>
      <p class="muted">{MUSCLES[ex.muscle]?.label}{ex.secondary?.length ? ' · aussi : ' + ex.secondary.map(m => MUSCLES[m]?.label).join(', ') : ''}</p>
      <p class="muted">{EQUIPMENT[ex.equipment]} · {TYPES[ex.type]}</p>
      <div class="fig-row">{FIGURE_OF[ex.id] && <Figure id={ex.id} />}<MuscleMap muscle={ex.muscle} secondary={ex.secondary || []} /></div>
      {ex.desc && <p>{ex.desc}</p>}
      <button class="btn ghost small" onClick={togglePin}>{pinned ? 'Désépingler' : 'Épingler en tête de liste'}</button>
      {tip && <details class="card tips" open>
        <summary><b>Conseils de technique</b></summary>
        {[['Placement', tip.cues], ['Erreurs fréquentes', tip.errors], ['Exercices d’approche et régressions', tip.approach], ['C’est bien fait si…', tip.check]].map(([t, l]) => <><b class="small">{t}</b><ul class="small">{l.map(x => <li>{x}</li>)}</ul></>)}
        <p class="small muted">Repères généraux, pas des certitudes. Sources : {tip.sources.join(' ; ')}.</p>
      </details>}
      {kn?.map(k => <details class="card tips">
        <summary><b>D’après tes vidéos</b></summary>
        {[['Standards', k.standards], ['Erreurs fréquentes', k.errors], ['Conseils', k.tips]].map(([t, l]) => l.length > 0 && <><b class="small">{t}</b><ul class="small">{l.map(x => <li>{x}</li>)}</ul></>)}
        {k.sources.length > 0 && <p class="small muted">Sources : {k.sources.map(s => s.title).join(' ; ')}</p>}
      </details>)}
      <div class="video-row">
        {ex.video && safeUrl(ex.video) && <a class="btn small" href={safeUrl(ex.video)} target="_blank" rel="noopener noreferrer"><Icon n="play" size={18} /> Ma vidéo</a>}
        <button class="btn ghost small" onClick={setVideo}>{ex.video ? 'Modifier le lien vidéo' : 'Ajouter mon lien vidéo'}</button>
      </div>
      <h3>Progression</h3>
      {metrics.length > 1 && <Chips items={metrics.map(([k, l]) => [k, l])} value={m[0]} onChange={setMetric} />}
      <LineChart points={series.filter(p => p.t >= since && p[m[0]] > 0).map(p => ({ t: p.t, v: p[m[0]] }))} fmt={fmt(m[0])} unit={m[2]} />
      <Chips items={PERIODS.map(([k, l]) => [k, l])} value={period} onChange={setPeriod} />
      <h3>Records</h3>
      <div class="stats">
        {metrics.map(([k, label, unit]) => (
          <div><b>{recs[k] ? fmt(k)(recs[k].v) : '–'}</b><small>{label}{unit && recs[k] ? ' (' + unit + ')' : ''}</small>{recs[k] && <small class="rec-date">{dateFr(recs[k].t)}</small>}</div>
        ))}
      </div>
      <h3>Dernières séances</h3>
      {!hist.length && <p class="muted">Pas encore fait.</p>}
      {hist.map(w => (
        <div class="hist-line">
          <span>{dateFr(w.start)}</span>
          <span>{w.exercises.filter(e => e.exId === ex.id).flatMap(e => e.sets).filter(s => s.type !== 'w').map(s => s.sec ? fmtSec(s.sec) : `${fmtKg(s.kg) || 0}×${s.reps}`).join(' · ')}</span>
        </div>
      ))}
      {ex.custom && onEdit && <button class="btn ghost wide" onClick={onEdit}>Modifier l’exercice</button>}
    </Sheet>
  );
}

function ExerciseForm({ ex, onClose }) {
  const [f, setF] = useState({ name: '', alias: '', muscle: 'pecs', secondary: [], equipment: 'barre', type: 'kg', desc: '', ...ex });
  const set = (k, v) => setF({ ...f, [k]: v });
  const ok = async () => {
    if (!f.name.trim()) return toast('Donne un nom à l’exercice.');
    const video = f.video?.trim() ? safeUrl(f.video) : '';
    if (video === null) return toast('Lien vidéo invalide : il doit commencer par https://');
    await save('exercises', { ...f, id: f.id || uid(), name: f.name.trim(), video, custom: true });
    onClose();
  };
  return (
    <Sheet title={ex.id ? 'Modifier l’exercice' : 'Nouvel exercice'} onClose={onClose} full>
      <label>Nom<input value={f.name} onInput={e => set('name', e.target.value)} /></label>
      <label>Autres noms (recherche)<input value={f.alias} onInput={e => set('alias', e.target.value)} /></label>
      <label>Muscle principal<select value={f.muscle} onChange={e => set('muscle', e.target.value)}>{Object.entries(MUSCLES).map(([k, m]) => <option value={k}>{m.group} – {m.label}</option>)}</select></label>
      <fieldset><legend>Muscles secondaires</legend>
        <div class="chips">{Object.entries(MUSCLES).filter(([k]) => k !== f.muscle).map(([k, m]) => (
          <button type="button" class={'chip' + (f.secondary.includes(k) ? ' on' : '')} onClick={() => set('secondary', f.secondary.includes(k) ? f.secondary.filter(x => x !== k) : [...f.secondary, k])}>{m.label}</button>
        ))}</div>
      </fieldset>
      <label>Équipement<select value={f.equipment} onChange={e => set('equipment', e.target.value)}>{Object.entries(EQUIPMENT).map(([k, v]) => <option value={k}>{v}</option>)}</select></label>
      <label>Type<select value={f.type} onChange={e => set('type', e.target.value)}>{Object.entries(TYPES).map(([k, v]) => <option value={k}>{v}</option>)}</select></label>
      <label>Description<textarea rows="3" value={f.desc} onInput={e => set('desc', e.target.value)} /></label>
      <label>Lien vers ma vidéo (facultatif)<input type="url" inputmode="url" placeholder="https://" value={f.video || ''} onInput={e => set('video', e.target.value)} /></label>
      <button class="btn wide" onClick={ok}>Enregistrer</button>
      {ex.id && !LIBRARY.some(l => l.id === ex.id) && <button class="btn ghost danger wide" onClick={async () => { if (confirm('Supprimer cet exercice ? Les séances passées le gardent.')) { await remove('exercises', ex); onClose(); } }}>Supprimer</button>}
    </Sheet>
  );
}

export const ExercisePicker = ({ onPick, onClose }) => (
  <Sheet title="Ajouter des exercices" onClose={onClose} full>
    <ExerciseList pick={onPick} onCancel={onClose} />
  </Sheet>
);
