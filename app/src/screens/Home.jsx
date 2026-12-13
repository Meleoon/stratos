import { useState } from 'preact/hooks';
import B from '../baremes.json';
import { db, alive, save, uid, useLive, finishedWorkouts, useExercises } from '../db.js';
import { evaluate } from '../ranks.js';
import { TIERS, tierState, okAttempt } from '../defis.js';
import { progressOf, toRoutine } from '../program.js';
import { measureSeries, fmtKg } from '../calc.js';
import { flame, DEFAULT_GOALS, goalValue, goalProgress, dailyChallenge } from '../home.js';
import { MonthCalendar } from './Progress.jsx';
import { WorkoutDetail } from './History.jsx';
import { Icon, Sheet, toast } from '../ui.jsx';

// Accueil : flamme, rang, prochaine séance, objectifs, mois en cours, défi du jour.
export function Home({ onStart, go }) {
  const ws = useLive(finishedWorkouts, [], []);
  const data = useLive(async () => {
    const newest = rows => alive(rows).sort((a, b) => b.updatedAt - a.updatedAt);
    return {
      profile: newest(await db.profile.toArray())[0] ?? null, tests: alive(await db.tests.toArray()),
      program: newest(await db.programs.toArray())[0] ?? null, attempts: alive(await db.attempts.toArray()).filter(okAttempt),
      weights: measureSeries(await db.measures.toArray(), 'poids')
    };
  }, [], null);
  const exs = useExercises();
  const [open, setOpen] = useState(null), [day, setDay] = useState(null), [goal, setGoal] = useState(null);
  if (!data) return null;
  const { profile, tests, program, attempts, weights } = data;

  const fl = flame(ws);
  const ev = profile?.birth ? evaluate(B, profile, tests) : null;
  const nx = program && progressOf(program, ws).next;
  const muscleOf = id => exs.find(e => e.id === id)?.muscle;
  const heavyToday = nx ? nx.session.exercises.filter(x => x.sets.some(s => s.cat === 'lourd')).map(x => muscleOf(x.exId)) : [];
  const dc = dailyChallenge(id => tierState(attempts, id).next, heavyToday);
  const goals = DEFAULT_GOALS.map(g => ({ ...g, ...profile?.goals?.[g.id] })).filter(g => !g.hidden);
  const saveGoal = async (id, v) => {
    const p = profile || { id: uid() };
    await save('profile', { ...p, goals: { ...p.goals, [id]: { ...p.goals?.[id], ...v } } });
  };
  const openDay = list => (list.length === 1 ? setOpen(list[0]) : setDay(list));

  return (
    <div class="page home">
      <div class="sec-head"><h2>Stratos</h2><button class="icon-btn" onClick={() => go('reglages')} aria-label="Réglages"><Icon n="gear" /></button></div>

      <div class="home-top">
        <section class={'card flame' + (fl.lit ? ' lit' : '') + (fl.fading ? ' fading' : '')} aria-label={`Flamme : ${fl.count} jours`}>
          <svg viewBox="0 0 24 24" width="44" height="44" aria-hidden="true"><path d="M12 22c-4.4 0-8-3.2-8-7.6 0-4.2 3.1-6.6 4.6-10.9 2.2 2.1 3.4 4.3 3.4 6.4 1.2-1 2-2.4 2.2-4.4 3.3 2.3 5.8 5.6 5.8 9 0 4.3-3.6 7.5-8 7.5z" /></svg>
          <b>{fl.count}</b>
          <small>{!fl.lit ? 'Éteinte : une séance la rallume' : fl.fading ? `S’éteint dans ${fl.left} jour${fl.left > 1 ? 's' : ''}` : `jour${fl.count > 1 ? 's' : ''} de séance`}</small>
        </section>
        <button class="card rank-card" onClick={() => go('progres', 'niveau')}>
          <span class={'rank big r' + (ev?.global?.note || 0)}>{ev?.global?.rank || '?'}</span>
          <small>{ev?.global ? 'Rang global' : profile?.birth ? 'Fais un test' : 'Remplis ton profil'}</small>
          {ev && <span class="rank-comps">{B.competences.filter(c => ev.comps[c.id]).map(c => <i title={c.label}>{c.label.slice(0, 3)} <b>{ev.comps[c.id].rank}</b></i>)}</span>}
        </button>
      </div>

      <section class="card">
        <small class="muted">Prochaine séance{nx ? ` · ${nx.block.name}, semaine ${nx.w + 1}` : ''}</small>
        {nx ? <>
          <h3>{nx.session.name}</h3>
          <p class="small muted">{nx.session.exercises.map(x => exs.find(e => e.id === x.exId)?.name).filter(Boolean).slice(0, 4).join(' · ')}</p>
          <button class="btn big wide" onClick={() => { const r = toRoutine(program, nx.session); r.exercises.length ? onStart(r) : toast('Séance sans exercice.'); }}><Icon n="play" /> Démarrer</button>
        </> : <p class="small">{program ? 'Programme terminé.' : 'Aucun programme : importe-le dans l’onglet Programme.'}</p>}
        <div class="row2">
          <button class="btn ghost small" onClick={() => onStart(null)}><Icon n="plus" size={18} /> Séance libre</button>
          <button class="btn ghost small" onClick={() => go('routines')}>Mes routines</button>
        </div>
      </section>

      {dc && <section class="card daily">
        <small class="muted">Défi du jour</small>
        <h3>{dc.ch.label} en {dc.ch.sec} s</h3>
        <p class="small">Palier {TIERS[dc.tier]} : {dc.ch.targets[dc.tier]} {dc.ch.unit} strictes. Court et sans risque : arrête si la forme se dégrade.</p>
        <button class="btn small" onClick={() => go('progres', 'defis')}>Relever le défi</button>
      </section>}

      <section class="card">
        <h3>Objectifs</h3>
        {goals.map(g => {
          const v = goalValue(g, ws, weights), pr = goalProgress(g, v, weights);
          const late = g.deadline && Date.now() > new Date(g.deadline).getTime() && (pr ?? 0) < 1;
          return (
            <button class="goal" onClick={() => setGoal(g)}>
              <span><b>{g.label}</b><small class="muted">{v != null ? `${fmtKg(Math.round(v * 10) / 10)} ${g.unit}` : '–'}{g.target ? ` / ${fmtKg(g.target)} ${g.unit}` : ' · fixe une cible'}{g.deadline ? ` · ${new Date(g.deadline).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: '2-digit' })}` : ''}{g.kind === 'e1rm' ? ' (1RM estimé)' : ''}</small></span>
              <div class={'pg-bar' + (late ? ' late' : '')}><i style={{ width: (pr ?? 0) * 100 + '%' }} /></div>
            </button>
          );
        })}
      </section>

      <MonthCalendar ws={ws} onDay={openDay} />

      {goal && <GoalSheet g={goal} onSave={v => { saveGoal(goal.id, v); setGoal(null); }} onClose={() => setGoal(null)} />}
      {day && <Sheet title="Séances du jour" onClose={() => setDay(null)}>{day.map(w => <button class="pg-sess" onClick={() => { setDay(null); setOpen(w); }}><span>{w.name}</span></button>)}</Sheet>}
      {open && <WorkoutDetail w={open} all={ws} onStart={onStart} onClose={() => setOpen(null)} />}
    </div>
  );
}

function GoalSheet({ g, onSave, onClose }) {
  const [t, setT] = useState(g.target != null ? fmtKg(g.target) : ''), [d, setD] = useState(g.deadline || '');
  const ok = () => {
    const v = t.trim() ? Number(t.replace(',', '.')) : null;
    if (v != null && !(v > 0 && v < 1000)) return toast('Cible invalide.');
    onSave({ target: v, deadline: /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null, since: g.kind === 'poids' && v !== g.target ? Date.now() : g.since });
  };
  return (
    <Sheet title={g.label} onClose={onClose}>
      <label class="inline">Cible ({g.unit}{g.kind === 'e1rm' ? ', 1RM estimé' : ''})<input inputmode="decimal" value={t} onInput={e => setT(e.target.value)} /></label>
      <label class="inline">Échéance<input type="date" value={d} onInput={e => setD(e.target.value)} /></label>
      <p class="small muted">{g.kind === 'reps' ? 'Mesure : ta meilleure série sans lest.' : g.kind === 'e1rm' ? 'Mesure : ton meilleur 1RM estimé en séance.' : 'Mesure : ta dernière pesée.'}</p>
      <div class="row2">
        <button class="btn ghost" onClick={() => onSave({ hidden: true })}>Masquer</button>
        <button class="btn" onClick={ok}>Enregistrer</button>
      </div>
    </Sheet>
  );
}
