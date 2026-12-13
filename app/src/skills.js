// Progressions de calisthénie : chaînes de niveaux, critère de maîtrise, proposition du niveau suivant.
// Logique pure (testée par skills.test.js). Les critères embarqués sont provisoires ; les critères tirés
// de tes vidéos arrivent par import d'un fichier de connaissances (jamais embarqué dans l'appli publique).
import { fail, isObj, str } from './share.js';

// crit : maîtrise quand une même séance compte `sets` séries d'au moins `sec` secondes ou `reps` répétitions.
export const CHAINS = [
  { id: 'planche', name: 'Planche', levels: [
    { exId: 'planche-lean', crit: { sec: 30, sets: 3 } },
    { exId: 'tuck-planche', crit: { sec: 15, sets: 3 } },
    { exId: 'adv-tuck-planche', crit: { sec: 15, sets: 3 } },
    { exId: 'straddle-planche', crit: { sec: 15, sets: 1 } },
    { exId: 'full-planche', crit: null }] },
  { id: 'front-lever', name: 'Front lever', levels: [
    { exId: 'tuck-front-lever', crit: { sec: 15, sets: 3 } },
    { exId: 'adv-tuck-front-lever', crit: { sec: 15, sets: 3 } },
    { exId: 'one-leg-front-lever', crit: { sec: 10, sets: 3 } },
    { exId: 'straddle-front-lever', crit: { sec: 15, sets: 1 } },
    { exId: 'full-front-lever', crit: null }] },
  { id: 'handstand', name: 'Handstand', levels: [
    { exId: 'wall-handstand', crit: { sec: 60, sets: 1 } },
    { exId: 'handstand', crit: { sec: 60, sets: 1 } },
    { exId: 'one-arm-handstand', crit: null }] },
  { id: 'muscle-up', name: 'Muscle-up', levels: [
    { exId: 'pullup', crit: { reps: 15, sets: 1 } },
    { exId: 'chest-to-bar', crit: { reps: 5, sets: 3 } },
    { exId: 'negative-muscle-up', crit: { reps: 3, sets: 3 } },
    { exId: 'muscle-up', crit: { reps: 5, sets: 1 } },
    { exId: 'muscle-up', kg: true, crit: null }] },
  { id: 'l-sit', name: 'L-sit', levels: [
    { exId: 'l-sit', crit: { sec: 20, sets: 3 } },
    { exId: 'v-sit', crit: null }] }
];

export const critText = c => (c ? `${c.sets > 1 ? `${c.sets} séries de ` : ''}${c.sec ? `${c.sec} s` : `${c.reps} reps`}${c.sets > 1 ? '' : ' d’affilée'}` : 'dernier niveau');

// Critères en vigueur : ceux importés (tes vidéos) remplacent les provisoires, niveau par niveau.
export function withKnowledge(chains, kn) {
  const by = new Map((kn?.items || []).map(k => [`${k.chain}|${k.exId}`, k]));
  return chains.map(c => ({ ...c, levels: c.levels.map(l => {
    const k = !l.kg && by.get(`${c.id}|${l.exId}`);
    return k ? { ...l, crit: k.crit ?? l.crit, info: k, validated: true } : { ...l, validated: false };
  }) }));
}

// Meilleure séance récente (28 jours) pour un exercice : nombre de séries au niveau du critère.
export function mastered(level, workouts, now = Date.now()) {
  const c = level.crit;
  if (!c) return false;
  return workouts.some(w => now - w.start <= 28 * 864e5 && w.exercises.some(e => e.exId === level.exId &&
    e.sets.filter(s => s.type !== 'w' && (c.sec ? (s.sec || 0) >= c.sec : (s.reps || 0) >= c.reps) && (!level.kg || s.kg > 0)).length >= c.sets));
}

// Niveau actuel d'une chaîne : celui enregistré au profil, sinon le premier.
export const levelOf = (profile, chain) => Math.min(Math.max(0, profile?.skills?.[chain.id] ?? 0), chain.levels.length - 1);

// Au lancement : pour un exercice de la séance, proposition du niveau suivant si le niveau est maîtrisé.
export function levelUp(chains, exId, workouts, now) {
  for (const c of chains) {
    const i = c.levels.findIndex(l => l.exId === exId && !l.kg);
    if (i >= 0 && i < c.levels.length - 1 && mastered(c.levels[i], workouts, now)) return { chain: c.id, name: c.name, from: i, to: i + 1, crit: c.levels[i].crit, next: c.levels[i + 1] };
  }
  return null;
}

// Fichier de connaissances (critères tirés de tes vidéos) : {app:'stratos', kind:'criteres', v:1, items:[…]}.
// Chaque objet est reconstruit ; seuls les mouvements et niveaux connus sont gardés.
const BAD = 'Fichier de critères invalide.';
const list = (v, max, f) => (Array.isArray(v) ? v.slice(0, max).map(f).filter(Boolean) : []);
const int = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : null);
const url = v => { try { const u = new URL(String(v)); return u.protocol === 'https:' ? u.href.slice(0, 300) : ''; } catch { return ''; } };
export function validateKnowledge(d) {
  if (!isObj(d) || d.app !== 'stratos' || d.kind !== 'criteres' || d.v !== 1 || !Array.isArray(d.items)) fail(BAD);
  const known = new Set(CHAINS.flatMap(c => c.levels.map(l => `${c.id}|${l.exId}`)));
  const items = list(d.items, 200, x => {
    if (!isObj(x) || !known.has(`${x.chain}|${x.exId}`)) return null;
    const c = isObj(x.crit) ? { sec: int(x.crit.sec, 1, 600), reps: int(x.crit.reps, 1, 100), sets: int(x.crit.sets, 1, 10) ?? 1 } : null;
    const crit = c && (c.sec || c.reps) ? (c.sec ? { sec: c.sec, sets: c.sets } : { reps: c.reps, sets: c.sets }) : null;
    const texts = v => list(v, 12, t => str(t, 300) || null);
    return { chain: x.chain, exId: x.exId, crit, standards: texts(x.standards), errors: texts(x.errors), tips: texts(x.tips),
      sources: list(x.sources, 10, s => (isObj(s) && str(s.title, 160) ? { title: str(s.title, 160), url: url(s.url) } : null)) };
  });
  if (!items.length) fail('Aucun critère reconnu dans ce fichier.');
  return { items, importedAt: Date.now() };
}
