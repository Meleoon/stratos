// Accueil : flamme, objectifs, défi du jour. Logique pure (testée par home.test.js).
import { dayKey, e1rm } from './calc.js';
import { CHALLENGES } from './defis.js';

const DAY = 864e5;
const midnight = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };

// Flamme : nombre de jours de séance de la série en cours. La série continue tant que deux jours de séance
// sont séparés de moins de 7 jours ; elle s'éteint au 7ᵉ jour sans séance et vacille quand il en reste 2 ou moins.
export function flame(workouts, now = Date.now()) {
  const days = [...new Set(workouts.map(w => midnight(w.start)))].sort((a, b) => b - a);
  if (!days.length) return { count: 0, lit: false, left: 0, fading: false };
  const since = Math.round((midnight(now) - days[0]) / DAY);
  if (since >= 7) return { count: 0, lit: false, left: 0, fading: false };
  let count = 1;
  for (let i = 1; i < days.length && Math.round((days[i - 1] - days[i]) / DAY) < 7; i++) count++;
  const left = 7 - since; // jours avant extinction, aujourd'hui compris
  return { count, lit: true, left, fading: left <= 2 };
}

// Objectifs : mesure tirée des données. kind reps (meilleure série), e1rm (1RM estimé), poids (dernière pesée).
export const DEFAULT_GOALS = [
  { id: 'tractions', label: 'Tractions', kind: 'reps', exId: 'pullup', target: 15, unit: 'reps' },
  { id: 'muscle-up', label: 'Muscle-up', kind: 'reps', exId: 'muscle-up', target: 5, unit: 'reps' },
  { id: 'dips', label: 'Dips', kind: 'reps', exId: 'dips', target: 20, unit: 'reps' },
  { id: 'squat', label: 'Squat', kind: 'e1rm', exId: 'squat', target: null, unit: 'kg' },
  { id: 'bench', label: 'Développé couché', kind: 'e1rm', exId: 'bench-bb', target: null, unit: 'kg' },
  { id: 'poids', label: 'Prise de poids', kind: 'poids', target: null, unit: 'kg' }
];

export function goalValue(g, workouts, weights) {
  if (g.kind === 'poids') return weights.length ? weights.at(-1).v : null;
  let best = null;
  for (const w of workouts) for (const e of w.exercises) if (e.exId === g.exId) for (const s of e.sets) {
    if (s.type === 'w') continue;
    const v = g.kind === 'reps' ? (s.kg ? null : s.reps) : e1rm(s.kg, s.reps); // reps : sans lest
    if (v != null && v > 0 && (best == null || v > best)) best = v;
  }
  return best;
}

// Avancée 0 → 1. Poids : de la pesée de départ à la cible.
export function goalProgress(g, value, weights) {
  if (value == null || !g.target) return null;
  if (g.kind === 'poids') {
    const start = weights.find(x => x.t >= (g.since || 0))?.v ?? weights[0]?.v;
    if (start == null || g.target === start) return value >= g.target ? 1 : 0;
    return Math.max(0, Math.min(1, (value - start) / (g.target - start)));
  }
  return Math.max(0, Math.min(1, value / g.target));
}

// Défi du jour : le défi le moins avancé (palier), hors de la zone travaillée lourd aujourd'hui.
// Même défi toute la journée ; en cas d'égalité, il tourne d'un jour à l'autre.
const ZONE = { pushups60: ['pecs', 'triceps', 'delt_ant'], pullups60: ['dorsaux', 'biceps'], muscleups120: ['dorsaux', 'biceps', 'triceps', 'pecs'] };
export function dailyChallenge(nextTierOf, todayMuscles = [], now = Date.now()) {
  const free = CHALLENGES.filter(c => nextTierOf(c.id) != null && !ZONE[c.id].some(m => todayMuscles.includes(m)));
  const list = free.length ? free : CHALLENGES.filter(c => nextTierOf(c.id) != null);
  if (!list.length) return null;
  const low = Math.min(...list.map(c => nextTierOf(c.id)));
  const pool = list.filter(c => nextTierOf(c.id) === low);
  const day = Math.floor(midnight(now) / DAY);
  return { ch: pool[day % pool.length], tier: low, key: dayKey(now) };
}
