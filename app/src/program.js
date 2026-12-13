// Programme d'entraînement : validation de l'import (reconstruit chaque objet) et avancement par séquence.
// Données personnelles : jamais embarquées dans l'appli, seulement importées (téléphone + ton serveur).
import { fail, isObj, str } from './share.js';
import { norm } from './exercises.js';
import { e1rm } from './calc.js';

export const CATS = { lourd: 'Lourd', volume: 'Volume', technique: 'Technique', hypertrophie: 'Hypertrophie', endurance: 'Endurance' };
const SET_TYPES = ['n', 'w', 'd', 'f'];
const UNITS = ['kg', 'reps', 's'];
const MAX = { blocks: 30, weeks: 26, sessions: 14, exercises: 30, sets: 20, phases: 20, json: 2_000_000 };
const BAD = 'Programme invalide ou abîmé.';
const uid = () => crypto.randomUUID();

const num = (v, lo, hi, k = 100) => {
  if (v == null || v === '') return null;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) fail(BAD);
  return Math.round(v * k) / k;
};
// Nombre ou plage [min, max] → [min, max|null]
const range = (v, hi) => {
  if (Array.isArray(v)) {
    if (v.length !== 2) fail(BAD);
    const a = num(v[0], 0, hi, 1), b = num(v[1], 0, hi, 1);
    if (a != null && b != null && b < a) fail(BAD);
    return [a, b === a ? null : b];
  }
  return [num(v, 0, hi, 1), null];
};
const list = (v, max) => {
  if (v == null) return [];
  if (!Array.isArray(v) || v.length > max) fail(BAD);
  return v;
};

function cleanSet(s) {
  if (!isObj(s)) fail(BAD);
  const type = s.type == null ? 'n' : SET_TYPES.includes(s.type) ? s.type : fail(BAD);
  const [reps, repsMax] = range(s.reps, 1000), [sec, secMax] = range(s.sec, 7200);
  const rpe = num(s.rpe, 5, 10, 2); // pas de 0,5
  return { type, cat: Object.hasOwn(CATS, s.cat) ? s.cat : null, reps, repsMax, sec, secMax, kg: num(s.kg, 0, 600), pct: num(s.pct, 0, 120, 1), rpe };
}

// known : exercices de la bibliothèque et persos [{id, name, alias}]. Un nom inconnu est gardé et signalé.
function cleanExercise(x, known, warn, where) {
  if (!isObj(x)) fail(BAD);
  let exId = null, name = str(x.name, 80);
  if (typeof x.exId === 'string' && known.byId.has(x.exId)) exId = x.exId;
  else if (name) exId = known.byName.get(norm(name)) ?? null;
  if (!exId && !name) fail(BAD);
  const msg = `exercice « ${name} » absent de la bibliothèque, à associer ou créer.`;
  if (!exId && !warn.some(w => w.endsWith(msg))) warn.push(`${where} : ${msg}`); // une fois par nom
  const sets = list(x.sets, MAX.sets).map(cleanSet);
  if (!sets.length) warn.push(`${where} : « ${name || exId} » n’a aucune série.`);
  return {
    key: uid(), exId, name: exId ? '' : name, rest: num(x.rest, 0, 900, 1) ?? 90, tempo: str(x.tempo, 20),
    ss: typeof x.ss === 'string' && x.ss ? str(x.ss, 64) : null, note: str(x.note, 500, true), sets
  };
}

// Données importées → { program, warnings } ; erreur en français si la structure est fausse.
export function validateProgram(d, knownList) {
  if (!isObj(d) || d.app !== 'stratos' || d.kind !== 'programme' || d.v !== 1 || !isObj(d.program)) fail('Ce fichier n’est pas un programme Stratos.');
  const known = { byId: new Map(), byName: new Map() };
  for (const e of knownList) {
    known.byId.set(e.id, e);
    for (const n of [e.name, ...(e.alias || '').split(',')]) if (n?.trim() && !known.byName.has(norm(n.trim()))) known.byName.set(norm(n.trim()), e.id);
  }
  const p = d.program, warnings = [];
  const name = str(p.name, 80) || fail('Programme sans nom.');
  let wn = 0;
  const blocks = list(p.blocks, MAX.blocks).map((b, bi) => {
    if (!isObj(b)) fail(BAD);
    const bname = str(b.name, 80) || `Bloc ${bi + 1}`;
    const weeks = list(b.weeks, MAX.weeks).map((w, wi) => {
      if (!isObj(w)) fail(BAD);
      wn++;
      const sessions = list(w.sessions, MAX.sessions).map((s, si) => {
        if (!isObj(s)) fail(BAD);
        const sname = str(s.name, 80) || `Séance ${si + 1}`;
        const where = `${bname}, semaine ${wi + 1}, ${sname}`;
        const exercises = list(s.exercises, MAX.exercises).map(x => cleanExercise(x, known, warnings, where));
        if (!exercises.length) warnings.push(`${where} : séance vide.`);
        return { id: uid(), name: sname, note: str(s.note, 1000, true), exercises };
      });
      if (!sessions.length) warnings.push(`${bname}, semaine ${wi + 1} : aucune séance.`);
      return { id: uid(), n: wn, deload: w.deload === true, sessions };
    });
    if (!weeks.length) warnings.push(`${bname} : aucune semaine.`);
    return { id: uid(), name: bname, goal: str(b.goal, 300, true), weeks };
  });
  if (!blocks.length) fail('Programme sans bloc.');
  const phases = list(p.phases, MAX.phases).map(ph => {
    if (!isObj(ph)) fail(BAD);
    const from = num(ph.from, 1, wn, 1), to = num(ph.to, 1, wn, 1);
    if (from == null || to == null || to < from) fail(BAD);
    return { name: str(ph.name, 80) || 'Phase', from, to };
  });
  // Synthèse du programme (guide) : sections de texte simple, affichées dans l'onglet Programme.
  const guide = list(p.guide, 30).map(g => isObj(g) && str(g.title, 80) ? { title: str(g.title, 80), items: list(g.items, 40).map(t => str(t, 500)).filter(Boolean) } : null).filter(Boolean);
  // Lien vers le document source : https seulement (jamais javascript: ou autre).
  let link = null;
  if (p.link != null) { try { const u = new URL(str(p.link, 500)); if (u.protocol !== 'https:') fail(BAD); link = u.href; } catch { fail(BAD); } }
  // L'essentiel : pourquoi, but, comment, et ce qu'il faut dépasser (paliers par exercice).
  let brief = null;
  if (p.brief != null) {
    const b = isObj(p.brief) ? p.brief : fail(BAD);
    const beat = list(b.beat, 12).map(t => isObj(t) && str(t.label, 80) ? { label: str(t.label, 80), exId: str(t.exId, 60) || null, unit: UNITS.includes(t.unit) ? t.unit : 'kg', steps: list(t.steps, 5).map(v => num(v, 0, 1000)).filter(v => v != null) } : null).filter(t => t?.steps.length);
    brief = { why: str(b.why, 400, true), goal: str(b.goal, 400, true), how: list(b.how, 8).map(t => str(t, 300)).filter(Boolean), beat };
  }
  // Training max : kg retirés du max pour calculer les %, par type d'exercice (kg = charge, pdc = lest).
  let tm = null;
  if (p.tm != null) { if (!isObj(p.tm)) fail(BAD); tm = { kg: num(p.tm.kg, 0, 50) ?? 0, pdc: num(p.tm.pdc, 0, 50) ?? 0 }; }
  return { program: { id: uid(), name, note: str(p.note, 2000, true), source: str(p.source, 120), link, brief, tm, guide, phases, blocks, skipped: [] }, warnings };
}

export function parseProgram(text, known) {
  if (typeof text !== 'string' || text.length > MAX.json) fail('Fichier trop volumineux.');
  let d;
  try { d = JSON.parse(text); } catch { fail('Fichier illisible.'); }
  return validateProgram(d, known);
}

// Meilleure valeur réelle d'un exercice dans l'historique : reps (sans lest), secondes, ou kg (1RM estimé, lest compris).
export function bestOf(ws, exId, unit) {
  let best = 0;
  for (const w of ws) for (const e of w.exercises) if (e.exId === exId) for (const t of e.sets) {
    if (t.type === 'w') continue;
    const v = unit === 'reps' ? (t.kg > 0 ? 0 : t.reps) : unit === 's' ? t.sec : e1rm(t.kg, t.reps);
    if (v > best) best = v;
  }
  return best;
}

export const exportProgram = p => JSON.stringify({ app: 'stratos', kind: 'programme', v: 1, program: p }, null, 1);

// Toutes les séances dans l'ordre du programme.
export const sessionsOf = p => p.blocks.flatMap((block, b) => block.weeks.flatMap((week, w) => week.sessions.map((session, s) => ({ b, w, s, block, week, session }))));

// Avancement par séquence : la prochaine séance est la première ni faite ni passée, dans l'ordre.
// Une séance est faite quand une séance terminée porte sa référence (workout.prog.sessionId).
export function progressOf(p, workouts, now = Date.now()) {
  const doneAt = new Map();
  for (const w of workouts) if (w.prog?.programId === p.id && !doneAt.has(w.prog.sessionId)) doneAt.set(w.prog.sessionId, w.start);
  const skipped = new Set(p.skipped || []), all = sessionsOf(p);
  const state = id => (doneAt.has(id) ? 'done' : skipped.has(id) ? 'skipped' : 'todo');
  const next = all.find(x => state(x.session.id) === 'todo') || null;
  const blocks = p.blocks.map(block => {
    const ss = block.weeks.flatMap(w => w.sessions);
    return { total: ss.length, done: ss.filter(s => state(s.id) === 'done').length, skipped: ss.filter(s => state(s.id) === 'skipped').length };
  });
  // Rappel si la semaine en cours a commencé il y a plus de 9 jours.
  const started = next ? Math.min(...next.week.sessions.map(s => doneAt.get(s.id) ?? Infinity)) : Infinity;
  const late = Number.isFinite(started) && now - started > 9 * 864e5;
  return { state, next, blocks, total: all.length, done: doneAt.size, late };
}

const pctNote = sets => { const p = [...new Set(sets.map(s => s.pct).filter(v => v != null))]; return p.length ? `Charge : ${p.join(' puis ')} % du max.` : ''; };

// Séance du programme → modèle de séance (même forme qu'une routine), cibles du programme en priorité.
export const toRoutine = (p, session) => ({
  id: null, name: session.name, fromProgram: true, prog: { programId: p.id, sessionId: session.id }, tm: p.tm || null,
  exercises: session.exercises.filter(x => x.exId).map(x => ({
    // shortcut: les % du max restent en note tant que le moteur (étape 3) ne connaît pas les max.
    key: uid(), exId: x.exId, rest: x.rest, ss: x.ss, note: [x.note, pctNote(x.sets)].filter(Boolean).join(' '),
    sets: x.sets.map(s => ({ type: s.type, kg: s.kg, reps: s.repsMax ?? s.reps, sec: s.secMax ?? s.sec, rpe: s.rpe, rx: { cat: s.cat, reps: s.reps, repsMax: s.repsMax, kg: s.kg, pct: s.pct, rpe: s.rpe } }))
  }))
});

// Résumé lisible d'une série : « 6–8 × 80 kg @ RPE 8 »
export function setText(s) {
  const r = (a, b) => (a == null ? '' : b ? `${a}–${b}` : String(a));
  const amount = s.sec != null ? `${r(s.sec, s.secMax)} s` : (r(s.reps, s.repsMax) ? `${r(s.reps, s.repsMax)} reps` : 'reps libres');
  const load = s.kg != null ? ` × ${String(s.kg).replace('.', ',')} kg` : s.pct != null ? ` × ${s.pct} %` : '';
  return `${amount}${load}${s.rpe != null ? ` @ RPE ${String(s.rpe).replace('.', ',')}` : ''}${s.cat ? ` · ${CATS[s.cat]}` : ''}`;
}

// Repère stable d'une séance pour comparer deux versions : bloc, semaine, nom.
const sessKey = x => `${norm(x.block.name)}|${x.w}|${norm(x.session.name)}`;
const sessLabel = x => `${x.block.name}, semaine ${x.w + 1}, ${x.session.name}`;
const body = s => JSON.stringify(s.exercises.map(({ key, ...x }) => x));

// Différences entre l'ancien et le nouveau programme (réimport) : séances ajoutées, retirées, modifiées.
export function diffPrograms(a, b) {
  const old = new Map(sessionsOf(a).map(x => [sessKey(x), x])), now = new Map(sessionsOf(b).map(x => [sessKey(x), x]));
  const out = { added: [], removed: [], changed: [] };
  for (const [k, x] of now) !old.has(k) ? out.added.push(sessLabel(x)) : body(old.get(k).session) !== body(x.session) && out.changed.push(sessLabel(x));
  for (const [k, x] of old) if (!now.has(k)) out.removed.push(sessLabel(x));
  return out;
}

// Réimport : le nouveau programme garde l'id de l'ancien et l'id des séances retrouvées, donc l'avancement.
export function carryOver(oldP, newP) {
  const old = new Map(sessionsOf(oldP).map(x => [sessKey(x), x.session.id]));
  const p = structuredClone(newP);
  p.id = oldP.id;
  for (const x of sessionsOf(p)) { const id = old.get(sessKey(x)); if (id) x.session.id = id; }
  const ids = new Set(sessionsOf(p).map(x => x.session.id));
  p.skipped = (oldP.skipped || []).filter(id => ids.has(id));
  return p;
}

// Décaler : la séance passe en fin de semaine (programme par séquence).
export function postpone(p, b, w, s) {
  const list = p.blocks[b].weeks[w].sessions;
  list.push(list.splice(s, 1)[0]);
}
