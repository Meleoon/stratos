// Calculs purs (testés dans calc.test.js).

// 1RM estimé (Epley). Au-delà de 12 reps l'estimation devient peu fiable : on l'ignore.
export const e1rm = (kg, reps) => (kg > 0 && reps > 0 && reps <= 12 ? (reps === 1 ? kg : kg * (1 + reps / 30)) : 0);

export const round = (x, step = 0.5) => Math.round(x / step) * step;

// Disques à mettre DE CHAQUE CÔTÉ pour atteindre total, avec les disques dispo (gourmand, du plus lourd au plus léger).
export function plates(total, bar, available) {
  let side = (total - bar) / 2;
  if (side < 0) return { plates: [], rest: side * 2 };
  const out = [];
  for (const p of [...available].sort((a, b) => b - a)) {
    while (side >= p - 1e-9) { out.push(p); side -= p; }
  }
  return { plates: out, rest: Math.round(side * 2 * 100) / 100 };
}

// Échauffement vers une charge de travail : barre à vide puis 40/60/80 %, arrondis au plus petit écart de disques.
export function warmup(work, bar, step = 2.5) {
  const steps = [[0, 10], [0.4, 8], [0.6, 5], [0.8, 3]];
  const sets = [];
  for (const [pct, reps] of steps) {
    const kg = pct ? Math.max(bar, round(work * pct, step)) : bar;
    if (kg >= work) break;
    if (!sets.length || kg > sets[sets.length - 1].kg) sets.push({ kg, reps });
  }
  return sets;
}

export const setVolume = s => (s.kg || 0) * (s.reps || 0);

export function workoutStats(w) {
  let volume = 0, sets = 0;
  for (const ex of w.exercises) for (const s of ex.sets) if (s.done && s.type !== 'w') { sets++; volume += setVolume(s); }
  return { volume, sets, duration: (w.end || Date.now()) - w.start - (w.pausedMs || 0) };
}

// Meilleures valeurs d'un exercice dans une liste de séances (séries d'échauffement exclues).
export function bests(workouts, exId) {
  const b = { kg: 0, e1rm: 0, vol: 0, reps: 0, sec: 0 };
  for (const w of workouts) for (const ex of w.exercises) if (ex.exId === exId) for (const s of ex.sets) {
    if (!s.done || s.type === 'w') continue;
    b.kg = Math.max(b.kg, s.kg || 0);
    b.e1rm = Math.max(b.e1rm, e1rm(s.kg, s.reps));
    b.vol = Math.max(b.vol, setVolume(s));
    b.reps = Math.max(b.reps, s.reps || 0);
    b.sec = Math.max(b.sec, s.sec || 0);
  }
  return b;
}

// Records battus par une série par rapport aux meilleures valeurs précédentes (b est mis à jour).
export function newRecords(s, b, type) {
  if (!s.done || s.type === 'w') return [];
  const r = [];
  if (type === 'kg') {
    if (s.kg > b.kg && b.kg > 0) r.push('kg');
    if (e1rm(s.kg, s.reps) > b.e1rm && b.e1rm > 0) r.push('1rm');
    if (setVolume(s) > b.vol && b.vol > 0) r.push('vol');
  } else if (type === 'pdc') {
    if (s.reps > b.reps && b.reps > 0) r.push('reps');
  } else if (type === 'duree' || type === 'cardio') {
    if (s.sec > b.sec && b.sec > 0) r.push('sec');
  }
  b.kg = Math.max(b.kg, s.kg || 0); b.e1rm = Math.max(b.e1rm, e1rm(s.kg, s.reps)); b.vol = Math.max(b.vol, setVolume(s));
  b.reps = Math.max(b.reps, s.reps || 0); b.sec = Math.max(b.sec, s.sec || 0);
  return r;
}

export const fmtKg = x => (x == null || x === '' ? '' : String(Math.round(x * 100) / 100).replace('.', ','));
export function fmtDur(ms) {
  const t = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60;
  return h ? `${h} h ${String(m).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}
export const fmtSec = t => (t == null || t === '' ? '' : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);

// Une valeur par séance pour un exercice, dans l'ordre chronologique (pour les graphiques).
export function exerciseSeries(workouts, exId) {
  const out = [];
  for (const w of workouts) {
    const sets = w.exercises.filter(e => e.exId === exId).flatMap(e => e.sets).filter(s => s.done && s.type !== 'w');
    if (!sets.length) continue;
    const p = { t: w.start, id: w.id, kg: 0, e1rm: 0, vol: 0, reps: 0, sec: 0, km: 0, sets: sets.length };
    for (const s of sets) {
      p.kg = Math.max(p.kg, s.kg || 0);
      p.e1rm = Math.max(p.e1rm, e1rm(s.kg, s.reps));
      p.vol += setVolume(s);
      p.reps = Math.max(p.reps, s.reps || 0);
      p.sec = Math.max(p.sec, s.sec || 0);
      p.km = Math.max(p.km, (s.m || 0) / 1000);
    }
    p.e1rm = Math.round(p.e1rm * 10) / 10;
    out.push(p);
  }
  return out.sort((a, b) => a.t - b.t);
}

// Record actuel par type, avec la date où il a été établi (première séance qui l'atteint).
export function recordsOf(series, keys) {
  const r = {};
  for (const k of keys) for (const p of series) if (p[k] > 0 && (!r[k] || p[k] > r[k].v)) r[k] = { v: p[k], t: p.t, id: p.id };
  return r;
}

// Comparaison de deux séances, exercice par exercice (a = la plus récente).
export function compareWorkouts(a, b) {
  const ids = [...new Set([...a.exercises, ...b.exercises].map(e => e.exId))];
  return ids.map(exId => {
    const [pa] = exerciseSeries([a], exId), [pb] = exerciseSeries([b], exId);
    const name = [...a.exercises, ...b.exercises].find(e => e.exId === exId).name;
    return { exId, name, a: pa || null, b: pb || null };
  });
}

// Lundi 0 h (heure locale) de la semaine de t, en ms.
export function weekStart(t) {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}
const nextWeek = w => { const d = new Date(w); d.setDate(d.getDate() + 7); return d.getTime(); };
export const dayKey = t => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };

// Régularité : une semaine (lundi → dimanche) est « tenue » si elle compte au moins n séances.
// La semaine en cours ne casse jamais la série : elle ne compte que si elle est déjà tenue.
export function streaks(workouts, n, now = Date.now()) {
  const per = new Map();
  for (const w of workouts) { const k = weekStart(w.start); per.set(k, (per.get(k) || 0) + 1); }
  const cur = weekStart(now);
  if (!per.size) return { current: 0, best: 0, thisWeek: 0, weeks: [] };
  const weeks = [];
  for (let k = Math.min(...per.keys()); k <= cur; k = nextWeek(k)) weeks.push({ t: k, n: per.get(k) || 0 });
  let best = 0, run = 0;
  for (const w of weeks) { run = w.n >= n ? run + 1 : w.t === cur ? run : 0; best = Math.max(best, run); }
  return { current: run, best, thisWeek: per.get(cur) || 0, weeks };
}

// Statistiques d'une liste de séances. muscleOf(exId) → { muscle, secondary } ; un muscle secondaire compte pour ½ série.
export function globalStats(workouts, muscleOf, days) {
  const s = { count: workouts.length, volume: 0, sets: 0, duration: 0, byMuscle: {} };
  for (const w of workouts) {
    const st = workoutStats(w);
    s.volume += st.volume; s.sets += st.sets; s.duration += st.duration;
    for (const e of w.exercises) {
      const n = e.sets.filter(x => x.done && x.type !== 'w').length, m = muscleOf(e.exId);
      if (!n || !m) continue;
      s.byMuscle[m.muscle] = (s.byMuscle[m.muscle] || 0) + n;
      for (const sec of m.secondary || []) s.byMuscle[sec] = (s.byMuscle[sec] || 0) + n / 2;
    }
  }
  s.avgDuration = s.count ? s.duration / s.count : 0;
  s.perWeek = s.count / Math.max(1, days / 7);
  return s;
}

// Seuls les liens web sont acceptés (jamais « javascript: », « data: » ou autre schéma).
export const safeUrl = s => { try { const u = new URL(String(s).trim()); return /^https?:$/.test(u.protocol) ? u.href : null; } catch { return null; } };

// Suivi physique : [clé, libellé, unité, maximum plausible].
export const MEASURES = [
  ['poids', 'Poids', 'kg', 400], ['gras', 'Masse grasse', '%', 75], ['cou', 'Cou', 'cm', 80], ['epaules', 'Épaules', 'cm', 200],
  ['poitrine', 'Poitrine', 'cm', 200], ['bras', 'Bras', 'cm', 80], ['taille', 'Tour de taille', 'cm', 250], ['hanches', 'Hanches', 'cm', 250],
  ['cuisse', 'Cuisse', 'cm', 120], ['mollet', 'Mollet', 'cm', 80]
];
// Saisie texte → { values, bad } : virgule acceptée, valeurs hors limites refusées (renvoyées dans bad).
export function cleanMeasures(raw) {
  const values = {}, bad = [];
  for (const [k, label, , max] of MEASURES) {
    const s = String(raw[k] ?? '').trim().replace(',', '.');
    if (!s) continue;
    const v = Number(s);
    if (Number.isFinite(v) && v > 0 && v <= max) values[k] = Math.round(v * 10) / 10; else bad.push(label);
  }
  return { values, bad };
}
export const measureSeries = (entries, k) => entries
  .filter(e => !e.deleted && typeof e.values?.[k] === 'number').map(e => ({ t: e.date, v: e.values[k] })).sort((a, b) => a.t - b.t);
// Dimensions réduites pour qu'aucun côté ne dépasse max (jamais agrandi).
export const fitSize = (w, h, max) => { const s = Math.min(1, max / Math.max(w, h)); return { w: Math.round(w * s), h: Math.round(h * s) }; };

// Bilan d'une période [from, to[ : chiffres clés, records, exercices et muscles les plus travaillés, répartition (semaines du mois ou mois de l'année).
export function periodRange(kind, t) {
  const d = new Date(t);
  return kind === 'annee'
    ? [new Date(d.getFullYear(), 0, 1).getTime(), new Date(d.getFullYear() + 1, 0, 1).getTime()]
    : [new Date(d.getFullYear(), d.getMonth(), 1).getTime(), new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime()];
}
export function review(workouts, kind, t, muscleOf) {
  const [from, to] = periodRange(kind, t);
  const ws = workouts.filter(w => w.start >= from && w.start < to);
  const st = globalStats(ws, muscleOf, (to - from) / 864e5);
  const ex = {};
  let prs = 0;
  for (const w of ws) for (const e of w.exercises) {
    const done = e.sets.filter(s => s.done && s.type !== 'w');
    prs += done.filter(s => s.pr?.length).length;
    if (done.length) (ex[e.exId] ||= { exId: e.exId, name: muscleOf(e.exId)?.name || e.name || '?', sets: 0 }).sets += done.length;
  }
  // Mois : 1 case par semaine commencée dans le mois (1 à 5 ou 6) ; année : 12 mois.
  const buckets = kind === 'annee' ? Array(12).fill(0) : Array(Math.ceil((new Date(to - 1).getDate() + (new Date(from).getDay() + 6) % 7) / 7)).fill(0);
  for (const w of ws) {
    const d = new Date(w.start);
    buckets[kind === 'annee' ? d.getMonth() : Math.floor((d.getDate() - 1 + (new Date(from).getDay() + 6) % 7) / 7)]++;
  }
  return {
    from, to, count: ws.length, duration: st.duration, volume: st.volume, sets: st.sets, prs,
    activeDays: new Set(ws.map(w => dayKey(w.start))).size,
    topEx: Object.values(ex).sort((a, b) => b.sets - a.sets).slice(0, 3),
    muscles: Object.entries(st.byMuscle).sort((a, b) => b[1] - a[1]).slice(0, 5),
    buckets
  };
}

// Volume (kg × reps) ou répétitions par semaine (ou par mois), échauffements exclus, semaines vides comprises.
// keep(exId) filtre les exercices (un exercice, un groupe musculaire) ; null = tout.
export function volumeBuckets(workouts, { since = 0, metric = 'volume', month = false, keep = null, now = Date.now() } = {}) {
  const key = t => (month ? new Date(new Date(t).getFullYear(), new Date(t).getMonth(), 1).getTime() : weekStart(t));
  const sum = new Map();
  let first = Infinity;
  for (const w of workouts) {
    if (w.start < since) continue;
    let v = 0;
    for (const e of w.exercises) if (!keep || keep(e.exId)) for (const s of e.sets) if (s.type !== 'w') v += metric === 'reps' ? s.reps || 0 : (s.kg || 0) * (s.reps || 0);
    const k = key(w.start);
    sum.set(k, (sum.get(k) || 0) + v);
    first = Math.min(first, k);
  }
  const out = [];
  for (let k = since ? key(since) : first; k <= key(now) && Number.isFinite(k); k = month ? new Date(new Date(k).getFullYear(), new Date(k).getMonth() + 1, 1).getTime() : nextWeek(k)) out.push({ t: k, v: sum.get(k) || 0 });
  return out;
}

// Bibliothèque : épinglés d'abord (dans l'ordre d'épinglage), puis les plus utilisés (nombre de séances), n au plus.
export function topUsed(workouts, pins = [], n = 10) {
  const count = new Map();
  for (const w of workouts) for (const id of new Set(w.exercises.map(e => e.exId))) count.set(id, (count.get(id) || 0) + 1);
  const used = [...count].sort((a, b) => b[1] - a[1]).map(([id]) => id).filter(id => !pins.includes(id));
  return [...pins, ...used].slice(0, n);
}
