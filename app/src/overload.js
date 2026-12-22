// Moteur de surcharge progressive : propose charge et répétitions d'une série à partir du programme
// et des dernières séances. Logique pure (testée par overload.test.js). Ce n'est pas un avis médical.
import { e1rm } from './calc.js';

// Règles par défaut, modifiables dans Réglages › Règles de progression (clé kv « rules »).
export const DEFAULT_RULES = {
  steps: { barre: 2.5, halteres: 2, poulie: 2.5, machine: 5, smith: 2.5, kettlebell: 4, elastique: 0, pdc: 1.25, autre: 2.5 },
  maxJumpPct: 5, // hausse maximale d'une séance à l'autre
  pauseDays: 21, // au-delà : reprise à −10 %
  cats: {
    lourd: { lo: 1, hi: 5, rpe: 8.5, rest: 180, mode: 'rpe' },
    volume: { lo: 6, hi: 10, rpe: 8, rest: 120, mode: 'rpe' },
    technique: { lo: 1, hi: 6, rpe: 7, rest: 120, mode: 'tenir' },
    hypertrophie: { lo: 8, hi: 12, rpe: 8.5, rest: 90, mode: 'double' },
    endurance: { lo: 15, hi: 25, rpe: 8, rest: 60, mode: 'double' }
  }
};
export const MODES = { rpe: 'Selon le RPE', double: 'Double progression (reps puis charge)', tenir: 'Charge tenue (technique)' };

// Fusionne des règles enregistrées avec les règles par défaut (valeurs hors bornes ignorées).
export function mergeRules(r) {
  const out = structuredClone(DEFAULT_RULES), n = (v, lo, hi) => (typeof v === 'number' && v >= lo && v <= hi ? v : null);
  if (!r || typeof r !== 'object') return out;
  for (const k in out.steps) out.steps[k] = n(r.steps?.[k], 0, 20) ?? out.steps[k];
  out.maxJumpPct = n(r.maxJumpPct, 1, 20) ?? out.maxJumpPct;
  out.pauseDays = n(r.pauseDays, 7, 120) ?? out.pauseDays;
  for (const k in out.cats) {
    const c = r.cats?.[k] || {}, d = out.cats[k];
    d.lo = n(c.lo, 1, 100) ?? d.lo; d.hi = Math.max(d.lo, n(c.hi, 1, 100) ?? d.hi);
    d.rpe = n(c.rpe, 5, 10) ?? d.rpe; d.rest = n(c.rest, 0, 900) ?? d.rest;
    if (Object.hasOwn(MODES, c.mode)) d.mode = c.mode;
  }
  return out;
}

const fmt = x => String(Math.round(x * 100) / 100).replace('.', ',');
const roundTo = (x, step) => (step > 0 ? Math.round(x / step) * step : Math.round(x * 2) / 2);
const work = s => s.type !== 'w';

// set : cible du programme {cat, reps, repsMax, kg, pct, rpe} (ou {} hors programme).
// hist : séances passées de cet exercice, la plus récente d'abord : [{at, sets:[{kg, reps, rpe, type}]}].
// opts : {step, rules, now, bias, max, tm} — bias : correction apprise (kg), plafonnée à un palier ; max : ton 1RM saisi (kg, charge ajoutée pour les lestés) ;
// tm : kg retirés du max pour les % (training max, marge voulue par le programme).
// Retour : {kg, reps, why} ; kg null = pas de proposition de charge.
export function suggest(set, hist, { step = 2.5, rules = DEFAULT_RULES, now = Date.now(), bias = 0, bw = false, max = 0, tm = 0 } = {}) {
  const cat = rules.cats[set.cat] || null;
  const tgt = set.rpe ?? cat?.rpe ?? 8;
  const lo = set.reps ?? cat?.lo ?? null, hi = set.repsMax ?? set.reps ?? cat?.hi ?? null;
  const mode = set.repsMax != null && set.repsMax > set.reps ? 'double' : cat?.mode || 'rpe';
  const past = hist.map(h => ({ at: h.at, sets: h.sets.filter(work) })).filter(h => h.sets.length);
  const last = past[0];
  const est = Math.max(0, ...past.slice(0, 3).flatMap(h => h.sets.map(s => e1rm(s.kg, s.reps))));
  const best = Math.max(est, max > 0 ? max : 0), bestTxt = max > 0 && max >= est ? 'ton max' : 'ton max estimé';
  const anchor = set.kg != null ? { kg: set.kg, why: `${fmt(set.kg)} kg prévus au programme` }
    : set.pct != null && best ? (tm > 0 && best - tm > 0
      ? { kg: roundTo(((best - tm) * set.pct) / 100, step), why: `${set.pct} % de ton training max (${fmt(Math.round(best))} − ${fmt(tm)} = ${fmt(Math.round(best - tm))} kg)` }
      : { kg: roundTo((best * set.pct) / 100, step), why: `${set.pct} % de ${bestTxt} (${fmt(Math.round(best))} kg)` })
    : null;
  const out = (kg, why, reps = hi) => {
    if (kg != null && bias) { const b = Math.max(-step, Math.min(step, bias)); if (Math.abs(b) >= step / 2) { kg = roundTo(kg + b, step); why += ' · ajusté selon tes corrections'; } }
    return { kg: kg != null ? Math.max(0, kg) : null, reps, why };
  };

  if (!last) {
    if (anchor) return out(anchor.kg, anchor.why + ' (première fois : garde 2 à 3 reps en réserve)');
    if (set.pct != null) return out(null, `${set.pct} % du max : fais d'abord un test, ou choisis une charge à RPE ${fmt(tgt)}`);
    return out(null, bw ? 'Première fois : séries propres, garde 2 à 3 reps en réserve' : `Première fois : choisis une charge où il te reste 2 à 3 reps (RPE ${fmt(Math.min(tgt, 7.5))})`);
  }

  const lk = Math.max(...last.sets.map(s => s.kg || 0)), minReps = Math.min(...last.sets.map(s => s.reps || 0));
  const rpes = last.sets.map(s => s.rpe).filter(v => v != null), la = rpes.length ? rpes.reduce((a, b) => a + b, 0) / rpes.length : null;
  // Raté = reps sous la cible à une charge proche de celle prévue (une séance d'un autre bloc ne compte pas).
  const missed = h => lo != null && h.sets.some(s => (s.reps || 0) < lo) && (!anchor || Math.abs(Math.max(...h.sets.map(s => s.kg || 0)) - anchor.kg) <= anchor.kg * 0.05);
  const days = Math.floor((now - last.at) / 864e5);
  const cap = kg => (lk > 0 ? Math.min(kg, Math.max(lk + step, roundTo(lk * (1 + rules.maxJumpPct / 100), step))) : kg);
  const bounded = kg => (anchor && set.kg != null ? Math.min(Math.max(kg, roundTo(anchor.kg * 0.9, step)), roundTo(anchor.kg * 1.05, step)) : kg);
  const hold = why => out(anchor ? Math.min(anchor.kg, lk || anchor.kg) : lk || null, why, anchor || !lk ? hi : Math.max(minReps, lo ?? minReps));
  const down = (pct, why) => out(lk ? bounded(roundTo(lk * (1 - pct / 100), step)) : anchor?.kg ?? null, why);

  if (days > rules.pauseDays) return down(10, `Reprise après ${Math.round(days / 7)} semaines : −10 %`);
  // Nouveau format (reps très différentes de la dernière fois) : charge recalculée depuis le max estimé, reps en réserve comprises.
  if (!anchor && lo != null && best && (minReps < lo - 2 || minReps > hi + 2) && lk > 0)
    return out(roundTo(best / (1 + (hi + 10 - tgt) / 30), step), `Nouveau format (${hi} reps) : charge tirée de ${bestTxt} (${fmt(Math.round(best))} kg), RPE ${fmt(tgt)}`);
  // Charge prévue dans un autre format (reps toutes hors plage et charge éloignée) : le RPE de la dernière fois ne se compare pas.
  if (anchor && lo != null && lk > 0 && last.sets.every(s => s.reps < lo || s.reps > hi) && Math.abs(lk - anchor.kg) > anchor.kg * 0.05)
    return out(anchor.kg, anchor.why);
  // Sans lest, rien à alléger : la dernière séance suffit pour fixer les reps.
  if (lk && past.length >= 3 && past.slice(0, 3).every(missed)) return down(10, '3 séances difficiles de suite : décharge conseillée (−10 %)');
  if (lk && past.length >= 2 && missed(past[0]) && missed(past[1])) return down(5, 'Répétitions manquées deux séances de suite : −5 %');
  if (missed(last)) return hold(`Répétitions manquées la dernière fois (${minReps} < ${lo}) : même charge`);
  if (last.sets.some(s => s.rpe >= 10)) return hold('RPE 10 la dernière fois : même charge');
  if (la != null && la > tgt + 0.5) return hold(`RPE ${fmt(la)} au-dessus de la cible ${fmt(tgt)} : même charge`);

  if (!lk && !anchor) { // poids du corps sans lest : on progresse en répétitions
    const reps = hi != null ? Math.min(hi, minReps + 1) : minReps + 1;
    return out(null, `${minReps} reps la dernière fois : vise ${reps}`, reps);
  }
  if (mode === 'tenir') return out(anchor?.kg ?? lk, anchor ? anchor.why : 'Technique : même charge, priorité à la qualité');
  if (mode === 'double' && hi != null) {
    if (minReps >= hi && (la == null || la <= tgt)) return out(bounded(cap(lk + step)), `Haut de la plage atteint (${hi} reps) : +${fmt(step)} kg, retour à ${lo} reps`, lo);
    if (!anchor) { const reps = Math.min(hi, minReps + 1); return out(lk, `Double progression : même charge, vise ${reps} reps`, reps); }
  }
  if (la != null && la <= tgt - 1) {
    const n = la <= tgt - 2 ? 2 : 1, base = anchor ? Math.max(anchor.kg, lk) : lk;
    return out(bounded(cap(base + n * step)), `+${fmt(n * step)} kg car RPE ${fmt(la)} au lieu de ${fmt(tgt)} la dernière fois`);
  }
  if (anchor) return out(anchor.kg, anchor.why + (la != null ? ` · RPE ${fmt(la)} conforme` : ''));
  if (la == null) return out(cap(lk + step), `Toutes les reps faites (RPE non noté) : +${fmt(step)} kg`);
  return out(lk, `RPE ${fmt(la)} conforme à la cible : même charge`);
}

// Correction apprise : médiane des 3 derniers écarts (charge faite − charge proposée), si elles vont dans le même sens.
export function learnedBias(deltas = []) {
  const d = deltas.slice(-3);
  if (d.length < 2 || !(d.every(x => x > 0) || d.every(x => x < 0))) return 0;
  return [...d].sort((a, b) => a - b)[Math.floor(d.length / 2)];
}

// Max saisis (profile.maxes = {exId: {kg, at}}) : valeur sûre ou 0.
export const maxOf = (maxes, exId) => { const k = maxes?.[exId]?.kg; return typeof k === 'number' && k > 0 && k < 1000 ? k : 0; };
// Après une séance : un max saisi monte tout seul si une série fait mieux (1RM estimé). Retourne les nouveaux max, ou null.
export function raiseMaxes(maxes, exercises, now = Date.now()) {
  let out = null;
  for (const e of exercises) {
    const cur = maxOf(maxes, e.exId);
    if (!cur) continue;
    const b = Math.max(0, ...e.sets.filter(work).map(s => e1rm(s.kg, s.reps)));
    if (b > cur) (out ||= { ...maxes })[e.exId] = { kg: Math.round(b * 2) / 2, at: now, auto: true };
  }
  return out;
}

