// Partage de routines : lien (données compressées dans le # de l'adresse, jamais envoyées à un serveur) ou fichier .json.
// Tout ce qui arrive de l'extérieur est revalidé champ par champ : on reconstruit des objets neufs, rien n'est recopié tel quel.
import { LIBRARY, MUSCLES, EQUIPMENT, TYPES } from './exercises.js';
import { safeUrl } from './calc.js';

export const MAX_CODE = 60000;    // caractères dans le lien
export const MAX_JSON = 200000;   // octets une fois décompressé (protège contre les « bombes » de compression)
const MAX_EX = 40, MAX_SETS = 30;
const SET_TYPES = ['n', 'w', 'd', 'f'];
const LIB = new Set(LIBRARY.map(e => e.id));
const own = (o, k) => Object.hasOwn(o, k); // « __proto__ », « constructor »… ne passent pas

export const fail = m => { throw new Error(m); };
const BAD = 'Partage invalide ou abîmé.';
export const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
// Texte : caractères de contrôle et d'inversion de sens retirés, longueur bornée.
export const str = (v, max, lines = false) => typeof v !== 'string' ? ''
  : v.replace(lines ? /[\u0000-\u0009\u000b-\u001f\u007f‪-‮⁦-⁩]/g : /[\u0000-\u001f\u007f‪-‮⁦-⁩]/g, ' ').trim().slice(0, max);
const num = (v, max, k = 100) => { // k = 100 : arrondi au centième ; 1 : entier
  if (v == null) return null;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > max) fail(BAD);
  return Math.round(v * k) / k;
};

function cleanSet(s) {
  if (!isObj(s) || !SET_TYPES.includes(s.type)) fail(BAD);
  return { type: s.type, kg: num(s.kg, 2000), reps: num(s.reps, 10000, 1), sec: num(s.sec, 86400, 1) };
}

function cleanExercise(e) {
  if (!isObj(e) || typeof e.id !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(e.id)) fail(BAD);
  const name = str(e.name, 80) || fail(BAD);
  if (!own(MUSCLES, e.muscle) || !own(EQUIPMENT, e.equipment) || !own(TYPES, e.type)) fail(BAD);
  const secondary = Array.isArray(e.secondary) ? [...new Set(e.secondary.slice(0, 6).filter(m => typeof m === 'string' && own(MUSCLES, m) && m !== e.muscle))] : [];
  return { id: e.id, name, alias: str(e.alias, 120), muscle: e.muscle, secondary, equipment: e.equipment, type: e.type, desc: str(e.desc, 1000, true), video: (e.video && safeUrl(e.video)) || '', custom: true };
}

// Données reçues → routine propre { name, note, exercises, customs } ou erreur en français.
export function validateShare(d) {
  if (!isObj(d) || d.app !== 'fonte' || d.kind !== 'routine' || d.v !== 1) fail('Ce n’est pas un partage de routine Stratos.');
  if (d.exercises != null && (!Array.isArray(d.exercises) || d.exercises.length > MAX_EX)) fail(BAD);
  const customs = new Map();
  for (const e of d.exercises || []) { const c = cleanExercise(e); if (!LIB.has(c.id)) customs.set(c.id, c); }
  const r = d.routine;
  if (!isObj(r)) fail(BAD);
  const name = str(r.name, 80) || fail('Routine sans nom.');
  if (!Array.isArray(r.exercises) || !r.exercises.length || r.exercises.length > MAX_EX) fail(BAD);
  const exercises = r.exercises.map(x => {
    if (!isObj(x) || typeof x.exId !== 'string' || !(LIB.has(x.exId) || customs.has(x.exId))) fail('Exercice inconnu dans le partage.');
    if (!Array.isArray(x.sets) || x.sets.length > MAX_SETS) fail(BAD);
    return { exId: x.exId, rest: num(x.rest, 3600, 1) ?? 90, ss: typeof x.ss === 'string' && x.ss ? x.ss.slice(0, 64) : null, sets: x.sets.map(cleanSet) };
  });
  const used = new Set(exercises.map(x => x.exId));
  return { name, note: str(r.note, 1000, true), exercises, customs: [...customs.values()].filter(c => used.has(c.id)) };
}

export function parseShare(text) {
  if (typeof text !== 'string' || text.length > MAX_JSON) fail('Fichier trop volumineux.');
  let d;
  try { d = JSON.parse(text); } catch { fail('Fichier illisible.'); }
  return validateShare(d);
}

// Routine locale → données à partager (seuls les exercices perso utilisés partent avec ; jamais l'historique ni les liens vidéo des exercices intégrés).
export function buildShare(routine, exercises) {
  const byId = new Map(exercises.map(e => [e.id, e]));
  const customs = [...new Set(routine.exercises.map(x => x.exId))].filter(id => !LIB.has(id) && byId.has(id)).map(id => {
    const { name, alias, muscle, secondary, equipment, type, desc, video } = byId.get(id);
    return { id, name, alias, muscle, secondary, equipment, type, desc, video };
  });
  return {
    app: 'fonte', kind: 'routine', v: 1,
    routine: { name: routine.name, note: routine.note || '', exercises: routine.exercises.map(x => ({ exId: x.exId, rest: x.rest, ss: x.ss || null, sets: x.sets.map(s => ({ type: s.type, kg: s.kg ?? null, reps: s.reps ?? null, sec: s.sec ?? null })) })) },
    exercises: customs
  };
}

// Compression (deflate) + base64 compatible avec une adresse.
async function pipe(bytes, stream, max = Infinity) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const parts = []; let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > max) { reader.cancel(); fail('Partage trop volumineux.'); }
    parts.push(value);
  }
  const out = new Uint8Array(n); let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
const toB64u = bytes => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const fromB64u = c => Uint8Array.from(atob(c.replace(/-/g, '+').replace(/_/g, '/')), ch => ch.charCodeAt(0));

export async function encodeShare(payload) {
  return toB64u(await pipe(new TextEncoder().encode(JSON.stringify(payload)), new CompressionStream('deflate-raw')));
}

export async function decodeShare(code) {
  if (typeof code !== 'string' || !code || code.length > MAX_CODE || !/^[A-Za-z0-9_-]+$/.test(code)) fail('Lien de partage invalide.');
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(await pipe(fromB64u(code), new DecompressionStream('deflate-raw'), MAX_JSON)); }
  catch (e) { fail(e.message === 'Partage trop volumineux.' ? e.message : 'Lien de partage illisible.'); }
  return parseShare(text);
}

// Accepte un lien complet (…#r=CODE) ou le code seul.
export const codeFrom = s => { const t = String(s ?? '').trim(); return t.match(/[#&]r=([A-Za-z0-9_-]+)/)?.[1] ?? (/^[A-Za-z0-9_-]+$/.test(t) ? t : ''); };
