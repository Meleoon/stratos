import { Fragment } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { db, alive, finishedWorkouts, save, uid, useExercises, useSettings, kvGet, kvSet, allExercises } from '../db.js';
import { CHAINS, withKnowledge, levelUp, critText } from '../skills.js';
import { suggest, mergeRules, learnedBias, maxOf, raiseMaxes } from '../overload.js';
import { bests, newRecords, plates, warmup, fmtKg, fmtSec, fmtDur, workoutStats } from '../calc.js';
import { Icon, Menu, Sheet, toast, useNow, beep, chime, unlockAudio, useWakeLock } from '../ui.jsx';
import { ExercisePicker } from './Exercises.jsx';

const TYPE_LABEL = { w: 'É', d: 'D', f: 'X' };
const TYPE_NAME = { n: 'Normale', w: 'Échauffement', d: 'Drop set', f: 'Jusqu’à l’échec' };
const REST_CHOICES = [0, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300];
const PR_NAME = { kg: 'charge max', '1rm': '1RM estimé', vol: 'volume sur une série', reps: 'répétitions', sec: 'durée' };

export function fieldsFor(type, showRpe, step) {
  const reps = { k: 'reps', label: 'Reps', step: 1 };
  const kg = label => ({ k: 'kg', label, step, dec: true });
  const f = {
    kg: [kg('kg'), reps], pdc: [kg('+kg'), reps], assist: [kg('−kg'), reps],
    duree: [{ k: 'sec', label: 'Temps', step: 5, time: true }],
    cardio: [{ k: 'sec', label: 'Temps', step: 30, time: true }, { k: 'm', label: 'km', step: 0.5, dec: true, scale: 1000 }]
  }[type] || [kg('kg'), reps];
  return showRpe ? [...f, { k: 'rpe', label: 'RPE', step: 0.5, dec: true, max: 10 }] : f;
}
export const show = (f, v) => (v == null || v === '' ? '' : f.time ? fmtSec(v) : fmtKg(f.scale ? v / f.scale : v));

const target = s => (s ? { kg: s.kg, reps: s.reps, sec: s.sec, m: s.m } : {});
const isW = s => s.type === 'w';
// Série précédente correspondante : on compare échauffements entre eux et séries de travail entre elles.
const matchPrev = (prev, sets, si) => prev.filter(p => isW(p) === isW(sets[si]))[sets.slice(0, si).filter(x => isW(x) === isW(sets[si])).length];

// Exercice de séance : autant de séries que la dernière fois (ou que la routine), valeurs en indication.
// rx.fromProgram : les cibles du programme passent avant la dernière séance.
// ctx : moteur de surcharge (dernière séance + max saisis), qui propose charge et reps avec une explication.
export function newExercise(exId, ws, settings, rx, fromProgram, ctx) {
  const last = ws.find(w => w.exercises.some(e => e.exId === exId))?.exercises.find(e => e.exId === exId);
  const prev = last?.sets || [], tg = rx?.sets || [];
  const n = Math.max(rx ? tg.length : prev.length, 1);
  const sets = Array.from({ length: n }, (_, i) => ({ key: uid(), type: (tg[i] || prev[i])?.type || 'n', done: false, t: fromProgram ? { ...target(tg[i] || prev[i]), rpe: tg[i]?.rpe } : target(prev[i] || tg[i]) }));
  let why = null, sug = null;
  const def = ctx?.exs?.find(e => e.id === exId);
  // assist : plus de kg = plus facile, le moteur irait à l’envers.
  if (ctx && def && !['duree', 'cardio', 'assist'].includes(def.type)) {
    const hist = ws.filter(w => w.exercises.some(e => e.exId === exId)).slice(0, 5).map(w => ({ at: w.start, sets: w.exercises.filter(e => e.exId === exId).flatMap(e => e.sets) }));
    const step = ctx.rules.steps[def.equipment] || settings.kgStep, bias = learnedBias(ctx.bias[exId]), whys = [];
    sets.forEach((s, i) => {
      const x = tg[i]?.rx ?? (fromProgram ? null : {}); // hors programme : progression depuis la dernière séance
      if (s.type === 'w' || !x) return;
      const r = suggest(x, hist, { step, rules: ctx.rules, bias, bw: def.type === 'pdc', max: maxOf(ctx.maxes, exId), tm: (fromProgram && ctx.tm?.[def.type]) || 0 });
      s.t0 = s.t; s.t = { ...s.t, kg: r.kg ?? s.t.kg, reps: r.reps ?? s.t.reps };
      if (sug == null && r.kg != null) sug = r.kg;
      if (!whys.includes(r.why)) whys.push(r.why);
    });
    why = whys.slice(0, 2).join(' · ') || null;
  }
  return {
    key: uid(), exId, rest: rx?.rest ?? last?.rest ?? settings.rest, ss: rx?.ss ?? null, note: rx?.note || '', why, sug,
    up: ctx?.chains ? levelUp(ctx.chains, exId, ws) : null,
    showRpe: tg.some(s => s.rpe != null) || undefined, showNote: !!rx?.note || undefined,
    sets
  };
}

// Contexte du moteur : règles, corrections apprises, exercices, chaînes de figures, max saisis (profil).
const engineCtx = async () => ({
  rules: mergeRules(await kvGet('rules')), bias: await kvGet('obias', {}), exs: await allExercises(),
  chains: withKnowledge(CHAINS, await kvGet('knowledge')), maxes: (await myProfile())?.maxes
});
const myProfile = async () => alive(await db.profile.toArray()).sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null;

export async function makeWorkout(routine, settings) {
  const ws = await finishedWorkouts();
  const ctx = await engineCtx();
  return {
    id: uid(), name: routine?.name || 'Séance libre', routineId: routine?.id || null, prog: routine?.prog || null,
    start: Date.now(), pausedMs: 0, pausedAt: null, note: '', restEnd: null,
    exercises: (routine?.exercises || []).map(rx => newExercise(rx.exId, ws, settings, rx, routine.fromProgram, { ...ctx, tm: routine.tm }))
  };
}

function Keypad({ field, value, ph, onChange, onNext, onClose, extra }) {
  const [buf, setBuf] = useState(null); // null : la prochaine touche remplace la valeur
  const toVal = b => {
    if (b === '') return null;
    if (field.time) { const n = parseInt(b, 10) || 0; return Math.floor(n / 100) * 60 + (n % 100); } // « 130 » = 1:30
    const n = parseFloat(b.replace(',', '.'));
    if (isNaN(n)) return null;
    return field.scale ? Math.round(n * field.scale) : field.max ? Math.min(field.max, n) : n;
  };
  const press = ch => {
    let b = buf ?? '';
    if (ch === '⌫') b = buf === null ? '' : b.slice(0, -1);
    else if (ch === ',') { if (!field.dec || b.includes(',')) return; b = (b || '0') + ','; }
    else if (b.replace(',', '').length >= 6) return;
    else b += ch;
    setBuf(b); onChange(toVal(b));
  };
  const bump = d => {
    const cur = value ?? ph ?? 0, base = field.scale ? cur / field.scale : cur;
    let n = Math.max(0, Math.round((base + d * field.step) * 100) / 100);
    if (field.max) n = Math.min(field.max, n);
    onChange(field.scale ? Math.round(n * field.scale) : n); setBuf(null);
  };
  const K = (ch, cls = '') => <button class={'key ' + cls} onClick={() => press(ch)}>{ch}</button>;
  return (
    <div class="keypad" role="group" aria-label="Pavé numérique">
      <div class="kp-head">
        <span class="kp-label">{field.label}</span>
        <span class="kp-val">{show(field, value) || <span class="ph">{show(field, ph) || '0'}</span>}</span>
        {extra}
      </div>
      <div class="kp-grid">
        {K('1')}{K('2')}{K('3')}<button class="key op" onClick={() => bump(-1)} aria-label="Moins">−</button>
        {K('4')}{K('5')}{K('6')}<button class="key op" onClick={() => bump(1)} aria-label="Plus">+</button>
        {K('7')}{K('8')}{K('9')}<button class="key op" onClick={() => press('⌫')} aria-label="Effacer">⌫</button>
        <button class="key" disabled={!field.dec} onClick={() => press(',')}>,</button>{K('0')}
        <button class="key op" onClick={onNext}>Suivant</button>
        <button class="key ok" onClick={onClose}>OK</button>
      </div>
    </div>
  );
}

function PlatesSheet({ kg, settings, onClose }) {
  const r = plates(kg, settings.bar, settings.plates);
  return (
    <Sheet title={`Disques pour ${fmtKg(kg)} kg`} onClose={onClose}>
      <p class="muted">Barre de {fmtKg(settings.bar)} kg. À mettre de chaque côté :</p>
      {r.rest < 0 ? <p>Charge plus légère que la barre.</p> : (
        <div class="plates">{r.plates.length ? r.plates.map(p => <span class="plate" style={{ '--h': 30 + p * 2.4 + 'px' }}>{fmtKg(p)}</span>) : <span class="muted">Barre seule</span>}</div>
      )}
      {r.rest > 0 && <p class="warn">Impossible exactement : il manque {fmtKg(r.rest)} kg avec tes disques.</p>}
    </Sheet>
  );
}

export function Workout({ w, update, onFinished }) {
  const exs = useExercises(), settings = useSettings(), now = useNow(500);
  const byId = Object.fromEntries(exs.map(e => [e.id, e]));
  const [ws, setWs] = useState([]);
  const [focus, setFocus] = useState(null);
  const [menu, setMenu] = useState(null);
  const [picker, setPicker] = useState(false);
  const [platesKg, setPlatesKg] = useState(null);
  const [flash, setFlash] = useState(false);
  const [prBanner, setPrBanner] = useState(null);
  const [rpeAsk, setRpeAsk] = useState(null); // série qui vient d'être validée : RPE en un appui

  useEffect(() => { finishedWorkouts().then(setWs); }, []);

  useWakeLock(); // écran allumé pendant la séance

  // Fin du repos : on compare à l'heure de fin, donc juste même après une mise en arrière-plan.
  useEffect(() => {
    if (!w.restEnd || w.restRang || now < w.restEnd) return;
    const late = now - w.restEnd > 10000;
    if (!late) { beep(); setFlash(true); setTimeout(() => setFlash(false), 1200); }
    update({ ...w, restRang: true });
  }, [now]);
  useEffect(() => { if (w.restRang && now > w.restEnd + 4000) update({ ...w, restEnd: null, restRang: false }); }, [now]);

  const mut = fn => { const c = structuredClone(w); fn(c); update(c); };
  const prevOf = exId => ws.find(x => x.exercises.some(e => e.exId === exId))?.exercises.find(e => e.exId === exId)?.sets || [];
  const typeOf = ex => byId[ex.exId]?.type || 'kg';
  const fieldsOf = ex => fieldsFor(typeOf(ex), ex.showRpe, settings.kgStep);

  async function toggleDone(ei, si) {
    unlockAudio();
    const s0 = w.exercises[ei].sets[si];
    if (s0.done) return mut(c => { Object.assign(c.exercises[ei].sets[si], { done: false, pr: [] }); });
    const hist = await finishedWorkouts();
    const c = structuredClone(w), ex = c.exercises[ei], s = ex.sets[si], type = typeOf(ex);
    for (const k of ['kg', 'reps', 'sec', 'm']) if (s[k] == null && s.t?.[k] != null) s[k] = s.t[k];
    if (type === 'duree' || type === 'cardio' ? !s.sec : !s.reps) { update(c); return toast(type === 'duree' || type === 'cardio' ? 'Indique la durée.' : 'Indique les répétitions.'); }
    s.done = true;
    setRpeAsk(ex.showRpe && s.rpe == null ? s.key : null);
    const b = bests(hist.filter(x => x.id !== w.id), ex.exId);
    for (const e2 of c.exercises) if (e2.exId === ex.exId) for (const s2 of e2.sets) if (s2 !== s && s2.done) newRecords(s2, b, type);
    s.pr = newRecords(s, b, type);
    const group = c.exercises.filter(e => ex.ss && e.ss === ex.ss);
    if (ex.rest > 0 && (!group.length || group.at(-1) === ex)) Object.assign(c, { restEnd: Date.now() + ex.rest * 1000, restTotal: ex.rest, restRang: false });
    update(c);
    if (s.pr.length) {
      chime();
      const shown = type === 'kg' ? `${fmtKg(s.kg)} kg × ${s.reps}` : type === 'pdc' || type === 'assist' ? `${s.reps} reps` : fmtSec(s.sec);
      setPrBanner({ name: byId[ex.exId]?.name, shown, what: s.pr.map(p => PR_NAME[p]).join(' · '), at: Date.now() });
      setTimeout(() => setPrBanner(b => (b && Date.now() - b.at >= 3900 ? null : b)), 4000);
    }
  }

  function next() {
    const { ei, si, fi } = focus, ex = w.exercises[ei];
    if (fi + 1 < fieldsOf(ex).length) setFocus({ ei, si, fi: fi + 1 });
    else if (si + 1 < ex.sets.length) setFocus({ ei, si: si + 1, fi: 0 });
    else setFocus(null);
  }

  async function addExercises(ids) {
    setPicker(false);
    const ctx = await engineCtx();
    mut(c => { c.exercises.push(...ids.map(id => newExercise(id, ws, settings, null, false, ctx))); });
  }

  async function finish() {
    const done = w.exercises.map(e => ({ ...e, sets: e.sets.filter(s => s.done) })).filter(e => e.sets.length);
    if (!done.length) { if (confirm('Aucune série validée. Abandonner cette séance ?')) onFinished(null); return; }
    const undone = w.exercises.reduce((n, e) => n + e.sets.filter(s => !s.done).length, 0);
    if (undone && !confirm(`${undone} série${undone > 1 ? 's' : ''} non validée${undone > 1 ? 's' : ''} ser${undone > 1 ? 'ont' : 'a'} ignorée${undone > 1 ? 's' : ''}. Terminer ?`)) return;
    const end = Date.now();
    const rec = {
      id: w.id, name: w.name.trim() || 'Séance', routineId: w.routineId, prog: w.prog || null, start: w.start, end,
      pausedMs: w.pausedMs + (w.pausedAt ? end - w.pausedAt : 0), note: w.note,
      exercises: done.map(e => ({ exId: e.exId, name: byId[e.exId]?.name || e.exId, rest: e.rest, ss: e.ss, note: e.note, sets: e.sets.map(({ key, t, t0, ...s }) => s) }))
    };
    await save('workouts', rec);
    // Apprentissage : écart entre la charge faite et la charge proposée (3 derniers par exercice).
    const learn = done.filter(e => e.sug != null && e.why), bias = learn.length ? await kvGet('obias', {}) : null;
    for (const e of learn) { const s = e.sets.find(x => x.type !== 'w' && x.kg != null); if (s) bias[e.exId] = [...(bias[e.exId] || []), s.kg - e.sug].slice(-3); }
    if (bias) await kvSet('obias', bias);
    // Max saisis : mis à jour si une série a fait mieux.
    const p = await myProfile(), up = p && raiseMaxes(p.maxes, rec.exercises);
    if (up) { await save('profile', { ...p, maxes: up }); toast('Nouveau max enregistré 💪'); }
    onFinished(rec);
  }

  const elapsed = (w.pausedAt || now) - w.start - w.pausedMs;
  const stats = workoutStats(w);
  const ssColor = {};
  w.exercises.forEach(e => { if (e.ss && !(e.ss in ssColor)) ssColor[e.ss] = Object.keys(ssColor).length % 4; });
  const restLeft = w.restEnd ? Math.ceil((w.restEnd - now) / 1000) : 0;
  const fex = focus && w.exercises[focus.ei], fset = fex?.sets[focus.si], ffield = fex && fieldsOf(fex)[focus.fi];

  return (
    <div class={'workout' + (flash ? ' flash' : '') + (focus ? ' with-kp' : '')}>
      <header class="wk-head">
        <input class="wk-name" value={w.name} onInput={e => update({ ...w, name: e.target.value })} aria-label="Nom de la séance" />
        <div class="wk-bar">
          <button class="icon-btn" onClick={() => update(w.pausedAt ? { ...w, pausedMs: w.pausedMs + Date.now() - w.pausedAt, pausedAt: null } : { ...w, pausedAt: Date.now() })} aria-label={w.pausedAt ? 'Reprendre' : 'Pause'}>
            <Icon n={w.pausedAt ? 'play' : 'pause'} />
          </button>
          <span class={'chrono' + (w.pausedAt ? ' paused' : '')}>{fmtDur(elapsed)}</span>
          <span class="muted small">{fmtKg(stats.volume)} kg · {stats.sets} séries</span>
          <button class="btn small" onClick={finish}>Terminer</button>
        </div>
      </header>

      {w.exercises.map((ex, ei) => {
        const def = byId[ex.exId] || { name: ex.exId }, fields = fieldsOf(ex), prev = prevOf(ex.exId);
        let n = 0;
        return (
          <section class={'wk-ex' + (ex.ss ? ' ss ss' + ssColor[ex.ss] : '')} key={ex.key}>
            <div class="wk-ex-head">
              <h3>{def.name}{ex.ss && <span class="tag">superset</span>}</h3>
              <button class="icon-btn" onClick={() => setMenu({ kind: 'ex', ei })} aria-label="Options de l’exercice"><Icon n="dots" /></button>
            </div>
            {ex.up && <div class="lvl-up">
              <p class="small"><b>Niveau maîtrisé</b> ({critText(ex.up.crit)}) : passer à <b>{byId[ex.up.next.exId]?.name}{ex.up.next.kg ? ' lesté' : ''}</b> ? Seulement si la forme était propre.</p>
              <div class="row2">
                <button class="btn small ghost" onClick={() => mut(c => { c.exercises[ei].up = null; })}>Pas maintenant</button>
                <button class="btn small" onClick={async () => {
                  const up = ex.up, p = alive(await db.profile.toArray()).sort((a, b) => b.updatedAt - a.updatedAt)[0] || { id: uid() };
                  await save('profile', { ...p, skills: { ...p.skills, [up.chain]: up.to } });
                  mut(c => { const x = c.exercises[ei]; x.up = null; if (x.exId !== up.next.exId) { x.exId = up.next.exId; x.sets.forEach(s => { if (!s.done) s.t = {}; }); } });
                  toast(`${up.name} : nouveau niveau`);
                }}>Passer au niveau</button>
              </div>
            </div>}
            {ex.why && <p class="small sug-why">{ex.why} <button class="link" onClick={() => mut(c => { const x = c.exercises[ei]; x.why = null; x.sug = null; x.sets.forEach(s => { if (s.t0) s.t = s.t0; }); })}>Ignorer</button></p>}
            {ex.showNote && <textarea class="note" rows="1" placeholder="Note sur l’exercice" value={ex.note} onInput={e => mut(c => { c.exercises[ei].note = e.target.value; })} />}
            <div class="set-row head" style={{ '--cols': fields.length }}>
              <span>Série</span><span>Précédent</span>{fields.map(f => <span>{f.label}</span>)}<span class="sr">Fait</span>
            </div>
            {ex.sets.map((s, si) => {
              const label = TYPE_LABEL[s.type] || ++n, p = matchPrev(prev, ex.sets, si);
              const ptxt = p ? (p.sec ? fmtSec(p.sec) : `${fmtKg(p.kg) || 0}×${p.reps ?? 0}`) : '–';
              return (
                <Fragment key={s.key}><div class={'set-row' + (s.done ? ' done' : '')} style={{ '--cols': fields.length }}>
                  <button class={'set-type t-' + s.type} onClick={() => setMenu({ kind: 'set', ei, si })} aria-label={'Série ' + label + ', ' + TYPE_NAME[s.type]}>{label}{s.pr?.length ? <span class="pr"><Icon n="trophy" size={12} /></span> : ''}</button>
                  <button class="prev" disabled={!p} onClick={() => mut(c => { Object.assign(c.exercises[ei].sets[si], target(p)); })}>{ptxt}</button>
                  {fields.map((f, fi) => {
                    const on = focus && focus.ei === ei && focus.si === si && focus.fi === fi;
                    return <button class={'cell' + (on ? ' focus' : '')} onClick={() => setFocus({ ei, si, fi })} aria-label={f.label}>{show(f, s[f.k]) || <span class="ph">{show(f, s.t?.[f.k])}</span>}</button>;
                  })}
                  <button class="done-btn" onClick={() => toggleDone(ei, si)} aria-label={s.done ? 'Annuler la validation' : 'Valider la série'}><Icon n="check" /></button>
                </div>
                {rpeAsk === s.key && s.done && (
                  <div class="rpe-pick" role="group" aria-label="RPE de la série">
                    {[6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10].map(v => (
                      <button class={'rpe-chip' + (s.t?.rpe === v ? ' tgt' : '')} onClick={() => { setRpeAsk(null); mut(c => { c.exercises[ei].sets[si].rpe = v; }); }}>{fmtKg(v)}</button>
                    ))}
                  </div>
                )}
              </Fragment>);
            })}
            <div class="wk-ex-foot">
              <button class="btn ghost small" onClick={() => mut(c => {
                const sets = c.exercises[ei].sets, l = sets.at(-1);
                sets.push({ key: uid(), type: !l || l.type === 'w' ? 'n' : l.type, done: false, t: {} });
                const n = sets.at(-1);
                if (l && l.type !== 'w') {
                  // Nouvelle série = mêmes charge et reps que la série d'avant (valeurs réelles, modifiables).
                  n.t = { ...l.t };
                  for (const k of ['kg', 'reps', 'sec', 'm']) { const v = l[k] ?? l.t?.[k]; if (v != null) n[k] = n.t[k] = v; }
                } else { const p = matchPrev(prev, sets, sets.length - 1); n.t = p ? target(p) : l ? l.t : {}; }
              })}>
                <Icon n="plus" size={18} /> Série
              </button>
              <button class="btn ghost small" onClick={() => setMenu({ kind: 'rest', ei })}>Repos {ex.rest ? fmtSec(ex.rest) : 'désactivé'}</button>
            </div>
          </section>
        );
      })}

      <button class="btn wide" onClick={() => setPicker(true)}><Icon n="plus" /> Ajouter des exercices</button>
      <textarea class="note" rows="2" placeholder="Note de séance" value={w.note} onInput={e => update({ ...w, note: e.target.value })} />
      <button class="btn ghost danger wide" onClick={() => confirm('Abandonner la séance ? Rien ne sera enregistré.') && onFinished(null)}>Abandonner la séance</button>

      {w.restEnd && !focus && (
        <div class={'rest-bar' + (restLeft <= 0 ? ' over' : '')}>
          <div class="rest-fill" style={{ width: Math.max(0, Math.min(100, (restLeft / w.restTotal) * 100)) + '%' }} />
          <button class="btn ghost small" onClick={() => update({ ...w, restEnd: w.restEnd - 15000 })}>−15</button>
          <span class="rest-time">{restLeft > 0 ? fmtSec(restLeft) : 'C’est reparti !'}</span>
          <button class="btn ghost small" onClick={() => update({ ...w, restEnd: w.restEnd + 15000, restRang: false })}>+15</button>
          <button class="btn small" onClick={() => update({ ...w, restEnd: null })}>Passer</button>
        </div>
      )}

      {focus && fset && ffield && (
        <Keypad key={`${fex.key}-${fset.key}-${focus.fi}`} field={ffield} value={fset[ffield.k]} ph={fset.t?.[ffield.k]}
          onChange={v => mut(c => { c.exercises[focus.ei].sets[focus.si][ffield.k] = v; })}
          onNext={next} onClose={() => setFocus(null)}
          extra={ffield.k === 'kg' && byId[fex.exId]?.equipment === 'barre' && <button class="btn ghost small" onClick={() => setPlatesKg(fset.kg ?? fset.t?.kg ?? settings.bar)}>Disques</button>} />
      )}

      {menu?.kind === 'set' && (
        <Menu title="Type de série" onClose={() => setMenu(null)} items={[
          ...Object.entries(TYPE_NAME).map(([t, label]) => ({ label: (w.exercises[menu.ei].sets[menu.si].type === t ? '● ' : '') + label, fn: () => mut(c => { c.exercises[menu.ei].sets[menu.si].type = t; }) })),
          { label: 'Supprimer la série', danger: true, fn: () => { setFocus(null); mut(c => { c.exercises[menu.ei].sets.splice(menu.si, 1); }); } }
        ]} />
      )}
      {menu?.kind === 'rest' && (
        <Menu title="Repos après chaque série" onClose={() => setMenu(null)} items={REST_CHOICES.map(r => ({ label: r ? fmtSec(r) : 'Pas de minuteur', fn: () => mut(c => { c.exercises[menu.ei].rest = r; }) }))} />
      )}
      {menu?.kind === 'ex' && (() => {
        const ei = menu.ei, ex = w.exercises[ei], nextEx = w.exercises[ei + 1], type = typeOf(ex);
        return (
          <Menu title={byId[ex.exId]?.name} onClose={() => setMenu(null)} items={[
            { label: ex.showNote ? 'Masquer la note' : 'Ajouter une note', fn: () => mut(c => { c.exercises[ei].showNote = !ex.showNote; }) },
            { label: ex.showRpe ? 'Masquer le RPE' : 'Afficher le RPE', fn: () => mut(c => { c.exercises[ei].showRpe = !ex.showRpe; }) },
            type === 'kg' && { label: 'Ajouter les séries d’échauffement', fn: () => {
              const ref = ex.sets.find(s => s.type !== 'w'), work = ref?.kg ?? ref?.t?.kg;
              if (!work) return toast('Indique d’abord la charge de ta première série.');
              const bar = byId[ex.exId]?.equipment === 'barre' ? settings.bar : 0;
              mut(c => { c.exercises[ei].sets.unshift(...warmup(work, bar, settings.kgStep).map(s => ({ key: uid(), type: 'w', done: false, t: s }))); });
            } },
            nextEx && !(ex.ss && ex.ss === nextEx.ss) && { label: 'Superset avec l’exercice suivant', fn: () => mut(c => { const g = ex.ss || nextEx.ss || uid(); c.exercises[ei].ss = g; c.exercises[ei + 1].ss = g; }) },
            ex.ss && { label: 'Retirer du superset', fn: () => mut(c => { c.exercises[ei].ss = null; }) },
            ei > 0 && { label: 'Monter', fn: () => mut(c => { c.exercises.splice(ei - 1, 0, c.exercises.splice(ei, 1)[0]); }) },
            nextEx && { label: 'Descendre', fn: () => mut(c => { c.exercises.splice(ei + 1, 0, c.exercises.splice(ei, 1)[0]); }) },
            { label: 'Retirer l’exercice', danger: true, fn: () => { setFocus(null); mut(c => { c.exercises.splice(ei, 1); }); } }
          ]} />
        );
      })()}
      {prBanner && (
        <button class="pr-banner" onClick={() => setPrBanner(null)} role="status">
          <Icon n="trophy" size={34} />
          <span><b>Nouveau record !</b><span>{prBanner.name} · {prBanner.shown}</span><small>{prBanner.what}</small></span>
        </button>
      )}
      {picker && <ExercisePicker onPick={addExercises} onClose={() => setPicker(false)} />}
      {platesKg != null && <PlatesSheet kg={platesKg} settings={settings} onClose={() => setPlatesKg(null)} />}
    </div>
  );
}
