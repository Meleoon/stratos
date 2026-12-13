import { useState } from 'preact/hooks';
import { useLive, finishedWorkouts, remove, useExercises } from '../db.js';
import { workoutStats, compareWorkouts, fmtDur, fmtKg, fmtSec } from '../calc.js';
import { ExerciseDetail } from './Exercises.jsx';
import { Icon, Menu, Sheet, dateFr } from '../ui.jsx';
import { routineFromWorkout } from './Routines.jsx';

const TYPE_LABEL = { w: 'É', d: 'D', f: 'X' };
const month = ts => new Date(ts).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

export function History({ onStart }) {
  const ws = useLive(finishedWorkouts, [], []);
  const [open, setOpen] = useState(null);
  let last = '';
  return (
    <div class="page">
      <h2>Historique</h2>
      {!ws.length && <div class="empty"><Icon n="clock" size={44} /><b>Pas encore de séance</b><p class="muted">Tes séances terminées apparaîtront ici, avec leurs records.</p></div>}
      {ws.map(w => {
        const st = workoutStats(w), m = month(w.start), head = m !== last && (last = m);
        const prs = w.exercises.reduce((n, e) => n + e.sets.filter(s => s.pr?.length).length, 0);
        return (
          <>
            {head && <h3 class="month">{m}</h3>}
            <button class="card hist" onClick={() => setOpen(w)}>
              <div class="routine-top"><b>{w.name}</b><span class="muted small">{dateFr(w.start)}</span></div>
              <div class="muted small">{fmtDur(st.duration)} · {fmtKg(st.volume)} kg · {st.sets} séries{prs ? ` · ${prs} record${prs > 1 ? 's' : ''}` : ''}</div>
              <div class="small">{w.exercises.map(e => `${e.sets.length}× ${e.name}`).join(' · ')}</div>
            </button>
          </>
        );
      })}
      {open && <WorkoutDetail w={open} all={ws} onStart={onStart} onClose={() => setOpen(null)} />}
    </div>
  );
}

export function WorkoutDetail({ w, onClose, title, all = [], onStart }) {
  const [menu, setMenu] = useState(false), [pick, setPick] = useState(false), [cmp, setCmp] = useState(null), [exOpen, setExOpen] = useState(null);
  const exs = useExercises();
  // Séances candidates à la comparaison : même routine (ou même nom) d'abord, puis les autres.
  const others = all.filter(x => x.id !== w.id).sort((a, b) => same(b, w) - same(a, w) || b.start - a.start);
  const st = workoutStats(w);
  return (
    <Sheet title={title || w.name} onClose={onClose} full>
      <p class="muted">{new Date(w.start).toLocaleString('fr-FR', { dateStyle: 'full', timeStyle: 'short' })}</p>
      <div class="stats">
        <div><b>{fmtDur(st.duration)}</b><small>durée</small></div>
        <div><b>{fmtKg(st.volume)}</b><small>kg soulevés</small></div>
        <div><b>{st.sets}</b><small>séries</small></div>
      </div>
      {w.note && <p class="note-txt">{w.note}</p>}
      {w.exercises.map(e => {
        let n = 0;
        return (
          <section class="card">
            <button class="link-h3" onClick={() => setExOpen(exs.find(x => x.id === e.exId) || { id: e.exId, name: e.name, type: 'kg' })}>{e.name}</button>
            {e.note && <p class="muted small">{e.note}</p>}
            {e.sets.map(s => (
              <div class="hist-line">
                <span class={'set-type t-' + s.type}>{TYPE_LABEL[s.type] || ++n}</span>
                <span>{s.sec ? fmtSec(s.sec) : `${fmtKg(s.kg) || 0} kg × ${s.reps}`}{s.m ? ` · ${fmtKg(s.m / 1000)} km` : ''}{s.rpe ? ` · RPE ${fmtKg(s.rpe)}` : ''}</span>
                {s.pr?.length ? <span class="pr-badge"><Icon n="trophy" size={14} /> record</span> : <span />}
              </div>
            ))}
          </section>
        );
      })}
      <button class="btn ghost wide" onClick={() => setMenu(true)}>Plus d’actions</button>
      {menu && <Menu title={w.name} onClose={() => setMenu(false)} items={[
        onStart && { label: 'Refaire cette séance', fn: () => { onClose(); onStart({ name: w.name, exercises: w.exercises.map(e => ({ exId: e.exId, rest: e.rest, ss: e.ss, sets: e.sets.map(({ type, kg, reps, sec, m }) => ({ type, kg, reps, sec, m })) })) }); } },
        others.length > 0 && { label: 'Comparer avec une autre séance', fn: () => setPick(true) },
        { label: 'Enregistrer comme routine', fn: () => routineFromWorkout(w) },
        { label: 'Supprimer la séance', danger: true, fn: () => { if (confirm('Supprimer définitivement cette séance de l’historique ?')) { remove('workouts', w); onClose(); } } }
      ]} />}
      {pick && (
        <Sheet title="Comparer avec…" onClose={() => setPick(false)} full>
          {others.slice(0, 40).map(o => (
            <button class="card hist" onClick={() => { setPick(false); setCmp(o); }}>
              <div class="routine-top"><b>{o.name}</b><span class="muted small">{dateFr(o.start)}</span></div>
            </button>
          ))}
        </Sheet>
      )}
      {cmp && <Compare a={w.start >= cmp.start ? w : cmp} b={w.start >= cmp.start ? cmp : w} onClose={() => setCmp(null)} />}
      {exOpen && <ExerciseDetail ex={exOpen} onClose={() => setExOpen(null)} />}
    </Sheet>
  );
}

const same = (a, b) => (a.routineId && a.routineId === b.routineId) || a.name === b.name;

function Delta({ a, b, fmt = fmtKg, unit = '' }) {
  if (a == null || b == null || !b) return null;
  const d = Math.round((a - b) * 10) / 10;
  return <span class={'delta ' + (d > 0 ? 'up' : d < 0 ? 'down' : '')}>{d > 0 ? '+' : d < 0 ? '−' : '='}{d ? fmt(Math.abs(d)) + unit : ''}</span>;
}

// a = séance la plus récente, b = la plus ancienne.
function Compare({ a, b, onClose }) {
  const sa = workoutStats(a), sb = workoutStats(b), rows = compareWorkouts(a, b);
  const val = p => (!p ? '–' : p.sec ? fmtSec(p.sec) : p.kg ? `${fmtKg(p.kg)} kg` : `${p.reps} reps`);
  return (
    <Sheet title="Comparaison" onClose={onClose} full>
      <div class="cmp-head"><span /><b>{dateFr(b.start)}</b><b>{dateFr(a.start)}</b></div>
      <div class="cmp-row"><span>Durée</span><span>{fmtDur(sb.duration)}</span><span>{fmtDur(sa.duration)}</span></div>
      <div class="cmp-row"><span>Volume</span><span>{fmtKg(sb.volume)} kg</span><span>{fmtKg(sa.volume)} kg <Delta a={sa.volume} b={sb.volume} /></span></div>
      <div class="cmp-row"><span>Séries</span><span>{sb.sets}</span><span>{sa.sets} <Delta a={sa.sets} b={sb.sets} /></span></div>
      {rows.map(r => (
        <section class="card">
          <h3>{r.name}</h3>
          <div class="cmp-row"><span>Meilleure série</span><span>{val(r.b)}</span><span>{val(r.a)} {r.a?.kg ? <Delta a={r.a.kg} b={r.b?.kg} unit=" kg" /> : r.a?.sec ? <Delta a={r.a.sec} b={r.b?.sec} fmt={fmtSec} /> : <Delta a={r.a?.reps} b={r.b?.reps} />}</span></div>
          {(r.a?.vol || r.b?.vol) > 0 && <div class="cmp-row"><span>Volume</span><span>{r.b ? fmtKg(r.b.vol) : '–'}</span><span>{r.a ? fmtKg(r.a.vol) : '–'} <Delta a={r.a?.vol} b={r.b?.vol} /></span></div>}
          {(r.a?.e1rm || r.b?.e1rm) > 0 && <div class="cmp-row"><span>1RM estimé</span><span>{r.b ? fmtKg(r.b.e1rm) : '–'}</span><span>{r.a ? fmtKg(r.a.e1rm) : '–'} <Delta a={r.a?.e1rm} b={r.b?.e1rm} /></span></div>}
        </section>
      ))}
    </Sheet>
  );
}
