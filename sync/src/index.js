// Fonte — serveur de synchro (Cloudflare Worker + D1). Une seule personne par serveur, pas de compte :
// le premier appareil initialise, les suivants s'associent par un code à usage unique.
// Deux sortes d'accès : jeton d'appareil (lecture/écriture, synchro) et clé API (lecture seule, Dashboard).
import { LIBRARY, MUSCLES, EQUIPMENT, TYPES } from '../../app/src/exercises.js';

const TABLES = ['workouts', 'routines', 'folders', 'exercises', 'measures', 'tests', 'profile', 'attempts', 'runs', 'programs']; // jamais de photos ; tests, profil, défis, courses et programme jamais lus par l'API Dashboard
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_BODY = 3_000_000, MAX_ROWS = 300, MAX_ROW = 1_000_000, PULL = 300; // un programme complet dépasse 200 Ko
const LIB = Object.fromEntries(LIBRARY.map(e => [e.id, e]));

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const fail = (status, msg) => { throw new HttpError(status, msg); };

const b64u = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const randomToken = prefix => prefix + b64u(crypto.getRandomValues(new Uint8Array(32)));
const sha256 = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sans 0/O ni 1/I/L
const pairCode = () => [...crypto.getRandomValues(new Uint8Array(8))].map(b => CODE_CHARS[b % CODE_CHARS.length]).join('');
const cleanName = (s, def) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 40) : '') || def;

// Limitation de débit : au plus `max` appels par minute pour `key`.
async function limit(env, key, max, now) {
  const win = Math.floor(now / 60000);
  const r = await env.DB.prepare('INSERT INTO hits (k, win, n) VALUES (?, ?, 1) ON CONFLICT (k, win) DO UPDATE SET n = n + 1 RETURNING n').bind(key, win).first();
  if (Math.random() < 0.02) await env.DB.prepare('DELETE FROM hits WHERE win < ?').bind(win - 2).run();
  if (r.n > max) fail(429, 'Trop de demandes, réessaie dans une minute.');
}

async function auth(env, req, table, now) {
  const m = (req.headers.get('authorization') || '').match(/^Bearer (\S{10,200})$/);
  if (!m) fail(401, 'Accès refusé.');
  const row = await env.DB.prepare(`SELECT id${table === 'keys' ? ', scope' : ''} FROM ${table} WHERE hash = ? AND revoked = 0`).bind(await sha256(m[1])).first();
  if (!row) fail(401, 'Accès refusé (appareil ou clé révoqué ?).');
  await env.DB.prepare(`UPDATE ${table} SET ${table === 'keys' ? 'last_used' : 'last_seen'} = ? WHERE id = ?`).bind(now, row.id).run();
  return table === 'keys' ? row : row.id;
}

async function body(req) {
  const t = await req.text();
  if (t.length > MAX_BODY) fail(413, 'Envoi trop volumineux.');
  try { const d = JSON.parse(t || '{}'); if (d && typeof d === 'object' && !Array.isArray(d)) return d; } catch {}
  fail(400, 'Requête illisible.');
}

// Une ligne envoyée par l'appli : forme stricte, date plausible (pas dans le futur, sinon elle gagnerait pour toujours).
function checkRow(r, now) {
  if (!r || typeof r !== 'object' || !TABLES.includes(r.t) || typeof r.id !== 'string' || !ID.test(r.id)) fail(400, 'Ligne invalide.');
  if (!Number.isInteger(r.updatedAt) || r.updatedAt < 0 || r.updatedAt > now + 864e5) fail(400, 'Date de modification invalide.');
  if (!r.data || typeof r.data !== 'object' || Array.isArray(r.data) || r.data.id !== r.id || r.data.updatedAt !== r.updatedAt) fail(400, 'Ligne invalide.');
  const data = JSON.stringify(r.data);
  if (data.length > MAX_ROW) fail(413, 'Élément trop volumineux.');
  return { t: r.t, id: r.id, u: r.updatedAt, d: r.data.deleted ? 1 : 0, data };
}

async function sync(env, b, now) {
  const rows = b.rows ?? [];
  if (!Array.isArray(rows) || rows.length > MAX_ROWS) fail(400, 'Trop de lignes en un envoi.');
  const cursor = Number.isInteger(b.cursor) && b.cursor >= 0 ? b.cursor : 0;
  if (rows.length) {
    const json = JSON.stringify(rows.map(r => checkRow(r, now)));
    // Un seul lot (transaction) : numéros de séquence uniques, la version la plus récente gagne.
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO rows (tbl, id, updated_at, deleted, data, seq)
        SELECT json_extract(j.value, '$.t'), json_extract(j.value, '$.id'), json_extract(j.value, '$.u'), json_extract(j.value, '$.d'),
               json_extract(j.value, '$.data'), (SELECT v FROM meta WHERE k = 'seq') + j.key + 1
        FROM json_each(?) j WHERE true
        ON CONFLICT (tbl, id) DO UPDATE SET updated_at = excluded.updated_at, deleted = excluded.deleted, data = excluded.data, seq = excluded.seq
        WHERE excluded.updated_at > rows.updated_at`).bind(json),
      env.DB.prepare("UPDATE meta SET v = v + ? WHERE k = 'seq'").bind(rows.length)
    ]);
  }
  const { results } = await env.DB.prepare('SELECT tbl, data, seq FROM rows WHERE seq > ? ORDER BY seq LIMIT ?').bind(cursor, PULL).all();
  return { rows: results.map(r => ({ t: r.tbl, row: JSON.parse(r.data) })), cursor: results.at(-1)?.seq ?? cursor, more: results.length === PULL };
}

// Format lu par le Dashboard (le même que son ancienne route /api/hevy).
// --- API Dashboard : réponses auto-décrites (libellés, unités), pour qu'un autre outil comprenne sans lire le code. ---
const SET_TYPES = { n: 'normale', d: 'dégressive', f: 'jusqu’à l’échec' };
const KG_MEANING = { kg: 'charge totale', pdc: 'lest ajouté au poids du corps', assist: 'assistance retirée (contrepoids)', duree: 'non utilisé', cardio: 'non utilisé' };
const MEASURE_UNITS = { poids: 'kg', gras: '%', cou: 'cm', epaules: 'cm', poitrine: 'cm', bras: 'cm', taille: 'cm', hanches: 'cm', cuisse: 'cm', mollet: 'cm' };
const iso = t => (Number.isFinite(t) ? new Date(t).toISOString() : null);
const r1 = x => Math.round(x * 10) / 10;
const e1rm = (kg, reps) => (kg > 0 && reps > 0 && reps <= 12 ? (reps === 1 ? kg : kg * (1 + reps / 30)) : 0);
const rowsOf = async (env, tbl, order = '') => (await env.DB.prepare(`SELECT data FROM rows WHERE tbl = ? AND deleted = 0 ${order}`).bind(tbl).all()).results.map(r => JSON.parse(r.data));
const exDefs = async env => { const custom = Object.fromEntries((await rowsOf(env, 'exercises')).map(e => [e.id, e])); return id => ({ ...LIB[id], ...custom[id] }); };
const exInfo = (def, e) => ({
  title: def.name || e?.name || e?.exId, muscle: MUSCLES[def.muscle]?.label || '',
  secondary: (def.secondary || []).map(m => MUSCLES[m]?.label).filter(Boolean),
  equipment: EQUIPMENT[def.equipment] || '', type: def.type || 'kg', type_label: TYPES[def.type || 'kg'] || '',
  kg_meaning: KG_MEANING[def.type || 'kg'], custom: !!def.custom
});

async function dashboardWorkouts(env, limitN) {
  const n = Math.min(Math.max(parseInt(limitN) || 40, 1), 500);
  const count = (await env.DB.prepare("SELECT COUNT(*) AS c FROM rows WHERE tbl = 'workouts' AND deleted = 0").first()).c;
  const { results } = await env.DB.prepare("SELECT data FROM rows WHERE tbl = 'workouts' AND deleted = 0 ORDER BY json_extract(data, '$.start') DESC LIMIT ?").bind(n).all();
  const def = await exDefs(env);
  return {
    about: 'Séances terminées, la plus récente d’abord. Échauffements exclus. Détail des champs : GET /v1/api/guide.',
    count, returned: results.length,
    workouts: results.map(r => JSON.parse(r.data)).map(w => {
      const exercises = (w.exercises || []).map(e => {
        const d = def(e.exId), sets = (e.sets || []).filter(s => s.done !== false && s.type !== 'w').map(s => ({
          kg: s.kg ?? null, reps: s.reps ?? null, sec: s.sec ?? null, m: s.m ?? null, type: s.type || 'n', type_label: SET_TYPES[s.type || 'n'] || '',
          rpe: s.rpe ?? null, e1rm: (d.type || 'kg') !== 'assist' && e1rm(s.kg, s.reps) ? r1(e1rm(s.kg, s.reps)) : null, record: Array.isArray(s.pr) && s.pr.length > 0
        }));
        return { exId: e.exId, ...exInfo(d, e), note: e.note || '', sets,
          best_e1rm: Math.max(0, ...sets.map(s => s.e1rm || 0)) || null,
          volume_kg: (d.type || 'kg') === 'kg' ? r1(sets.reduce((a, s) => a + (s.kg || 0) * (s.reps || 0), 0)) : null };
      });
      const dur = w.end && w.start ? Math.round((w.end - w.start - (w.pausedMs || 0)) / 60000) : null;
      return {
        id: w.id, title: w.name, start: iso(w.start), end: iso(w.end), duration_min: dur, note: w.note || '', from_program: !!w.prog,
        totals: { exercises: exercises.length, sets: exercises.reduce((a, e) => a + e.sets.length, 0), reps: exercises.reduce((a, e) => a + e.sets.reduce((b, s) => b + (s.reps || 0), 0), 0), volume_kg: r1(exercises.reduce((a, e) => a + (e.volume_kg || 0), 0)) },
        exercises
      };
    })
  };
}

// Catalogue des exercices déjà faits (ou créés) : nom, muscles, matériel, type, nombre de séances, meilleur 1RM estimé.
async function dashboardExercises(env) {
  const def = await exDefs(env), ws = await rowsOf(env, 'workouts'), stat = {};
  for (const w of ws) for (const e of w.exercises || []) {
    const s = (stat[e.exId] ||= { exId: e.exId, sessions: 0, last: 0, best: 0 });
    s.sessions++; s.last = Math.max(s.last, w.start || 0);
    for (const x of e.sets || []) if (x.done !== false && x.type !== 'w') s.best = Math.max(s.best, e1rm(x.kg, x.reps));
  }
  for (const c of await rowsOf(env, 'exercises')) stat[c.id] ||= { exId: c.id, sessions: 0, last: 0, best: 0 };
  return {
    about: 'Exercices faits ou créés. exId est stable : clé à utiliser pour relier à la table LIFTS du Dashboard.',
    exercises: Object.values(stat).sort((a, b) => b.sessions - a.sessions).map(s => ({ exId: s.exId, ...exInfo(def(s.exId)), sessions: s.sessions, last_done: iso(s.last || NaN), best_e1rm: s.best ? r1(s.best) : null }))
  };
}

async function dashboardGuide(env) {
  const c = tbl => env.DB.prepare('SELECT COUNT(*) AS c, MAX(updated_at) AS t FROM rows WHERE tbl = ? AND deleted = 0').bind(tbl).first();
  const [w, m, x] = await Promise.all([c('workouts'), c('measures'), c('exercises')]);
  return {
    app: 'Stratos (ex-Fonte), appli de musculation', api_version: 2, language: 'fr', dates: 'ISO 8601 en UTC', weights: 'kg',
    data: { workouts: w.c, measures: m.c, custom_exercises: x.c, last_change: iso(Math.max(w.t || 0, m.t || 0, x.t || 0) || NaN) },
    endpoints: {
      'GET /v1/api/guide': 'Cette description.',
      'GET /v1/api/workouts?limit=40': 'Séances terminées (1 à 500), la plus récente d’abord, avec totaux par séance et par exercice.',
      'GET /v1/api/exercises': 'Exercices faits ou créés, nombre de séances, dernière fois, meilleur 1RM estimé.',
      'GET /v1/api/measures': 'Pesées et mensurations, de la plus ancienne à la plus récente, avec unités.',
      'GET /v1/api/ping': 'Vérifie la clé.'
    },
    fields: {
      'set.kg': 'kg ; sens selon exercise.kg_meaning (charge totale, lest ajouté, ou assistance retirée)',
      'set.reps': 'répétitions', 'set.sec': 'durée en secondes (exercices de durée, gainage, figures)', 'set.m': 'distance en mètres (cardio)',
      'set.rpe': 'effort perçu de 6 à 10 (10 = aucune répétition en réserve), null si non noté',
      'set.e1rm': '1RM estimé en kg (formule d’Epley, séries de 12 reps au plus)', 'set.record': 'true si la série a battu un record',
      'exercise.volume_kg': 'somme kg × reps (exercices à charge seulement)', 'workout.duration_min': 'durée sans les pauses',
      'workout.from_program': 'true si la séance vient du programme (le programme lui-même n’est pas exposé)'
    },
    glossary: { set_types: SET_TYPES, exercise_types: TYPES, kg_meaning: KG_MEANING, equipment: EQUIPMENT, muscles: Object.fromEntries(Object.entries(MUSCLES).map(([k, v]) => [k, v.label])), measure_units: MEASURE_UNITS },
    private: 'Jamais exposés : photos, programme, profil, max, tests de niveau, défis, courses.'
  };
}

// Poids envoyé par un Raccourci iPhone : une pesée par jour (la dernière envoyée gagne), rangée comme une mensuration.
async function addWeight(env, b, now) {
  const kg = Number(String(b.kg ?? '').replace(',', '.'));
  if (!Number.isFinite(kg) || kg < 20 || kg > 400) fail(400, 'Poids invalide (20 à 400 kg).');
  const d = b.date ? Date.parse(b.date) : now;
  const t = Number.isFinite(d) && d <= now + 864e5 && d > now - 3650 * 864e5 ? d : now;
  const id = 'poids-' + new Date(t).toISOString().slice(0, 10);
  const data = { id, date: t, values: { poids: Math.round(kg * 10) / 10 }, src: 'sante', updatedAt: now };
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO rows (tbl, id, updated_at, deleted, data, seq) VALUES ('measures', ?, ?, 0, ?, (SELECT v FROM meta WHERE k = 'seq') + 1)
      ON CONFLICT (tbl, id) DO UPDATE SET updated_at = excluded.updated_at, deleted = 0, data = excluded.data, seq = excluded.seq`).bind(id, now, JSON.stringify(data)),
    env.DB.prepare("UPDATE meta SET v = v + 1 WHERE k = 'seq'")
  ]);
  return { ok: true, date: new Date(t).toISOString(), kg: data.values.poids };
}

async function route(req, env, now) {
  const url = new URL(req.url), p = url.pathname, M = req.method;
  const ip = req.headers.get('cf-connecting-ip') || 'local';
  const DB = env.DB;

  if (p === '/v1/status' && M === 'GET') {
    await limit(env, 'ip:' + ip, 60, now);
    const d = await DB.prepare('SELECT COUNT(*) AS c FROM devices').first();
    return { ok: true, initialized: d.c > 0 };
  }
  if (p === '/v1/init' && M === 'POST') {
    await limit(env, 'init:' + ip, 5, now);
    const b = await body(req);
    const token = randomToken('fdv_'), id = crypto.randomUUID();
    // Seulement si aucun appareil n'a jamais été enregistré : un inconnu ne peut pas créer d'accès ensuite.
    const r = await DB.prepare('INSERT INTO devices (id, hash, name, created) SELECT ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM devices)')
      .bind(id, await sha256(token), cleanName(b.name, 'Appareil 1'), now).run();
    if (!r.meta.changes) fail(409, 'Ce serveur est déjà initialisé : associe cet appareil avec un code.');
    return { token, deviceId: id };
  }
  if (p === '/v1/claim' && M === 'POST') {
    await limit(env, 'claim:' + ip, 10, now);
    const b = await body(req);
    const code = String(b.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const pr = await DB.prepare('DELETE FROM pairs WHERE hash = ? AND expires > ? RETURNING hash').bind(await sha256(code), now).first();
    if (!pr) fail(403, 'Code invalide ou expiré.');
    const token = randomToken('fdv_'), id = crypto.randomUUID();
    await DB.prepare('INSERT INTO devices (id, hash, name, created) VALUES (?, ?, ?, ?)').bind(id, await sha256(token), cleanName(b.name, 'Appareil'), now).run();
    return { token, deviceId: id };
  }

  // API Dashboard : clé en lecture seule.
  if (p.startsWith('/v1/api/')) {
    const key = await auth(env, req, 'keys', now);
    await limit(env, 'key:' + key.id, 60, now);
    // Clé « poids » : seulement l'envoi du poids (Raccourci iPhone depuis Santé), aucune lecture.
    if (p === '/v1/api/weight') {
      if (M !== 'POST') fail(405, 'Envoi seulement.');
      if (key.scope !== 'poids') fail(403, 'Cette clé ne peut pas envoyer le poids.');
      return addWeight(env, await body(req), now);
    }
    if (key.scope !== 'read') fail(403, 'Clé réservée à l’envoi du poids.');
    if (M !== 'GET') fail(405, 'Lecture seule.');
    if (p === '/v1/api/ping') return { ok: true, about: 'Clé valide. Description complète : GET /v1/api/guide.' };
    if (p === '/v1/api/guide' || p === '/v1/api/') return dashboardGuide(env);
    if (p === '/v1/api/workouts') return dashboardWorkouts(env, url.searchParams.get('limit'));
    if (p === '/v1/api/exercises') return dashboardExercises(env);
    if (p === '/v1/api/measures') {
      const ms = await rowsOf(env, 'measures', "ORDER BY json_extract(data, '$.date')");
      return { about: 'Pesées et mensurations, de la plus ancienne à la plus récente. source : sante (Raccourci iPhone) ou appli.', units: MEASURE_UNITS,
        measures: ms.map(m => ({ date: iso(m.date), values: m.values, source: m.src === 'sante' ? 'sante' : 'appli' })) };
    }
    fail(404, 'Adresse inconnue.');
  }

  // Le reste : jeton d'appareil.
  const deviceId = await auth(env, req, 'devices', now);
  await limit(env, 'dev:' + deviceId, 120, now);
  if (p === '/v1/sync' && M === 'POST') return sync(env, await body(req), now);
  if (p === '/v1/pair' && M === 'POST') {
    const code = pairCode(), expires = now + 10 * 60000;
    await DB.batch([DB.prepare('DELETE FROM pairs WHERE expires <= ?').bind(now), DB.prepare('INSERT INTO pairs (hash, expires) VALUES (?, ?)').bind(await sha256(code), expires)]);
    return { code, expires };
  }
  if (p === '/v1/devices' && M === 'GET') {
    const { results } = await DB.prepare('SELECT id, name, created, last_seen AS lastSeen FROM devices WHERE revoked = 0 ORDER BY created').all();
    return { me: deviceId, devices: results };
  }
  if (p === '/v1/keys' && M === 'GET') {
    const { results } = await DB.prepare('SELECT id, name, scope, created, last_used AS lastUsed FROM keys WHERE revoked = 0 ORDER BY created').all();
    return { keys: results };
  }
  if (p === '/v1/keys' && M === 'POST') {
    const b = await body(req), scope = b.scope === 'poids' ? 'poids' : 'read', key = randomToken(scope === 'poids' ? 'fpw_' : 'fnt_'), id = crypto.randomUUID();
    await DB.prepare('INSERT INTO keys (id, hash, name, scope, created) VALUES (?, ?, ?, ?, ?)').bind(id, await sha256(key), cleanName(b.name, scope === 'poids' ? 'Santé' : 'Dashboard'), scope, now).run();
    return { id, key }; // affichée une seule fois
  }
  const del = p.match(/^\/v1\/(devices|keys)\/([0-9a-f-]{36})$/);
  if (del && M === 'DELETE') {
    await DB.prepare(`UPDATE ${del[1]} SET revoked = 1 WHERE id = ?`).bind(del[2]).run();
    return { ok: true };
  }
  fail(404, 'Adresse inconnue.');
}

export async function handle(req, env, now = Date.now()) {
  const origin = req.headers.get('origin');
  const allowed = origin && (env.ORIGINS || '').split(',').includes(origin);
  const cors = allowed ? { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, DELETE', 'access-control-max-age': '86400', vary: 'origin' } : { vary: 'origin' };
  if (req.method === 'OPTIONS') return new Response(null, { status: allowed ? 204 : 403, headers: cors });
  const headers = { ...cors, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
  try {
    return new Response(JSON.stringify(await route(req, env, now)), { headers });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (status === 500) console.error(e);
    return new Response(JSON.stringify({ error: status === 500 ? 'Erreur du serveur.' : e.message }), { status, headers });
  }
}

export default { fetch: (req, env) => handle(req, env) };
