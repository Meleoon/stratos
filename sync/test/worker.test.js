// Teste le Worker en entier, sans Cloudflare : une fausse D1 au-dessus de node:sqlite (même moteur SQLite).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { handle } from '../src/index.js';

function fakeD1() {
  const db = new DatabaseSync(':memory:');
  for (const f of ['0001_init.sql', '0002_key_scope.sql']) db.exec(readFileSync(new URL('../migrations/' + f, import.meta.url), 'utf8'));
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }),
    _run: () => db.prepare(sql).run(...args)
  });
  return {
    sql: db,
    prepare: sql => stmt(sql),
    batch: async list => { db.exec('BEGIN'); try { list.forEach(s => s._run()); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; } }
  };
}

const setup = () => {
  const env = { DB: fakeD1(), ORIGINS: 'https://meleoon.github.io' };
  let ip = 0;
  const call = async (method, path, { token, body, origin, raw, from } = {}) => {
    const r = await handle(new Request('https://x.workers.dev' + path, {
      method, body: raw ?? (body ? JSON.stringify(body) : undefined),
      headers: { ...(token && { authorization: 'Bearer ' + token }), ...(origin && { origin }), 'cf-connecting-ip': from || 'ip' + ip++ }
    }), env);
    return { status: r.status, headers: r.headers, data: r.headers.get('content-type')?.includes('json') ? await r.json() : null };
  };
  return { env, call };
};
const row = (t, id, updatedAt, extra = {}) => ({ t, id, updatedAt, data: { id, updatedAt, ...extra } });

test('initialisation unique, association par code, révocation', async () => {
  const { call } = setup();
  assert.equal((await call('GET', '/v1/status')).data.initialized, false);
  const a = await call('POST', '/v1/init', { body: { name: 'iPhone' } });
  assert.match(a.data.token, /^fdv_/);
  assert.equal((await call('POST', '/v1/init', { body: {} })).status, 409, 'un inconnu ne peut pas réinitialiser');
  const { code } = (await call('POST', '/v1/pair', { token: a.data.token })).data;
  assert.match(code, /^[A-Z2-9]{8}$/);
  const b = await call('POST', '/v1/claim', { body: { code: code.toLowerCase().replace(/(....)/, '$1-'), name: 'iPad' } });
  assert.equal(b.status, 200);
  assert.equal((await call('POST', '/v1/claim', { body: { code } })).status, 403, 'code à usage unique');
  const devs = (await call('GET', '/v1/devices', { token: a.data.token })).data.devices;
  assert.deepEqual(devs.map(d => d.name), ['iPhone', 'iPad']);
  await call('DELETE', '/v1/devices/' + b.data.deviceId, { token: a.data.token });
  assert.equal((await call('POST', '/v1/sync', { token: b.data.token, body: {} })).status, 401);
  assert.equal((await call('GET', '/v1/devices', { token: 'fdv_nimportequoi' })).status, 401);
  assert.equal((await call('GET', '/v1/devices')).status, 401);
});

test('synchro : la version la plus récente gagne, curseur, suppression douce, jamais de photos', async () => {
  const { call } = setup();
  const A = (await call('POST', '/v1/init', { body: {} })).data.token;
  const B = (await call('POST', '/v1/claim', { body: { code: (await call('POST', '/v1/pair', { token: A })).data.code } })).data.token;
  let r = await call('POST', '/v1/sync', { token: A, body: { cursor: 0, rows: [row('routines', 'r1', 100, { name: 'A v1' }), row('workouts', 'w1', 100, { name: 'S1' })] } });
  assert.equal(r.data.rows.length, 2);
  // B reçoit tout, puis envoie une version plus récente de r1 et une plus ancienne de w1.
  r = await call('POST', '/v1/sync', { token: B, body: { cursor: 0 } });
  assert.equal(r.data.rows.length, 2);
  const curB = r.data.cursor;
  r = await call('POST', '/v1/sync', { token: B, body: { cursor: curB, rows: [row('routines', 'r1', 200, { name: 'A v2' }), row('workouts', 'w1', 50, { name: 'vieux' })] } });
  assert.deepEqual(r.data.rows.map(x => x.row.name), ['A v2'], 'la vieille version de w1 est ignorée');
  // A repart de son curseur et ne reçoit que le changement.
  r = await call('POST', '/v1/sync', { token: A, body: { cursor: 2, rows: [row('routines', 'r1', 300, { name: 'A v1', deleted: true })] } });
  assert.equal(r.data.rows.at(-1).row.deleted, true);
  // Pièges : table interdite, id bizarre, date dans le futur, données incohérentes, trop de lignes, JSON cassé.
  const bad = async rows => (await call('POST', '/v1/sync', { token: A, body: { cursor: 0, rows } })).status;
  assert.equal(await bad([row('photos', 'p1', 1)]), 400);
  assert.equal(await bad([row('kv', 'active', 1)]), 400);
  assert.equal(await bad([row('workouts', '../x', 1)]), 400);
  assert.equal(await bad([row('workouts', 'w2', Date.now() + 5 * 864e5)]), 400);
  assert.equal(await bad([{ t: 'workouts', id: 'w3', updatedAt: 1, data: { id: 'autre', updatedAt: 1 } }]), 400);
  assert.equal(await bad(Array.from({ length: 301 }, (_, i) => row('workouts', 'w' + i, 1))), 400);
  assert.equal((await call('POST', '/v1/sync', { token: A, raw: '{pas du json' })).status, 400);
  assert.equal((await call('POST', '/v1/sync', { token: A, raw: 'x'.repeat(3_000_001) })).status, 413);
  // Un lot refusé n'écrit rien du tout.
  assert.equal(await bad([row('workouts', 'ok1', 1), row('photos', 'p', 1)]), 400);
  r = await call('POST', '/v1/sync', { token: A, body: { cursor: 0 } });
  assert.ok(!r.data.rows.some(x => x.row.id === 'ok1'));
});

test('clés API : lecture seule, format Dashboard, révocables, empreinte seulement', async () => {
  const { call, env } = setup();
  const A = (await call('POST', '/v1/init', { body: {} })).data.token;
  const w = {
    name: 'Jambes', start: Date.UTC(2026, 10, 2, 17), end: Date.UTC(2026, 10, 2, 18),
    exercises: [{ exId: 'squat', name: 'Squat (barre)', sets: [{ type: 'w', kg: 60, reps: 8, done: true }, { type: 'n', kg: 100, reps: 5, done: true, rpe: 8 }] }]
  };
  await call('POST', '/v1/sync', { token: A, body: { rows: [row('workouts', 'w1', 1, w), row('workouts', 'w2', 1, { ...w, deleted: true })] } });
  const k = await call('POST', '/v1/keys', { token: A, body: { name: 'Dashboard' } });
  assert.match(k.data.key, /^fnt_/);
  assert.ok(!JSON.stringify(env.DB.sql.prepare('SELECT * FROM keys').all()).includes(k.data.key), 'la clé n’est pas stockée en clair');
  const d = await call('GET', '/v1/api/workouts', { token: k.data.key });
  assert.equal(d.data.count, 1);
  assert.deepEqual(d.data.workouts[0].exercises[0].sets, [{ kg: 100, reps: 5, sec: null, m: null, type: 'n', type_label: 'normale', rpe: 8, e1rm: 116.7, record: false }]);
  const ex0 = d.data.workouts[0].exercises[0];
  assert.deepEqual([ex0.equipment, ex0.type, ex0.kg_meaning, ex0.volume_kg, ex0.best_e1rm], ['Barre', 'kg', 'charge totale', 500, 116.7]);
  assert.deepEqual(d.data.workouts[0].totals, { exercises: 1, sets: 1, reps: 5, volume_kg: 500 });
  assert.equal(d.data.workouts[0].duration_min, 60);
  const g = (await call('GET', '/v1/api/guide', { token: k.data.key })).data;
  assert.equal(g.data.workouts, 1); assert.ok(g.endpoints['GET /v1/api/exercises']); assert.equal(g.glossary.set_types.f, 'jusqu’à l’échec');
  const ex = (await call('GET', '/v1/api/exercises', { token: k.data.key })).data.exercises;
  assert.deepEqual(ex.map(e => [e.exId, e.sessions, e.best_e1rm]), [['squat', 1, 116.7]]);
  assert.equal(d.data.workouts[0].start, '2026-11-02T17:00:00.000Z');
  assert.equal(d.data.workouts[0].exercises[0].muscle, 'Quadriceps');
  // La clé ne peut pas écrire ni lire la synchro.
  assert.equal((await call('POST', '/v1/sync', { token: k.data.key, body: {} })).status, 401);
  assert.equal((await call('POST', '/v1/api/workouts', { token: k.data.key })).status, 405);
  // Un jeton d'appareil n'ouvre pas l'API Dashboard (accès séparés).
  assert.equal((await call('GET', '/v1/api/ping', { token: A })).status, 401);
  await call('DELETE', '/v1/keys/' + k.data.id, { token: A });
  assert.equal((await call('GET', '/v1/api/ping', { token: k.data.key })).status, 401);
});

test('limitation de débit et CORS', async () => {
  const { call } = setup();
  await call('POST', '/v1/init', { body: {} });
  let last;
  for (let i = 0; i < 11; i++) last = await call('POST', '/v1/claim', { body: { code: 'AAAAAAAA' }, from: 'meme-ip' });
  assert.equal(last.status, 429, '10 essais de code par minute au plus');
  const ok = await call('OPTIONS', '/v1/sync', { origin: 'https://meleoon.github.io' });
  assert.equal(ok.status, 204);
  assert.equal(ok.headers.get('access-control-allow-origin'), 'https://meleoon.github.io');
  const evil = await call('OPTIONS', '/v1/sync', { origin: 'https://evil.example' });
  assert.equal(evil.status, 403);
  assert.equal((await call('GET', '/v1/status', { origin: 'https://evil.example' })).headers.get('access-control-allow-origin'), null);
});

test('poids depuis Santé : clé dédiée, écriture seule, une pesée par jour', async () => {
  const { call } = setup();
  const A = (await call('POST', '/v1/init', { body: {} })).data.token;
  const k = (await call('POST', '/v1/keys', { token: A, body: { name: 'Santé', scope: 'poids' } })).data.key;
  const read = (await call('POST', '/v1/keys', { token: A, body: {} })).data.key;
  assert.match(k, /^fpw_/);
  const r = await call('POST', '/v1/api/weight', { token: k, body: { kg: '72,4', date: '2026-12-13T07:30:00Z' } });
  assert.equal(r.status, 200); assert.equal(r.data.kg, 72.4);
  await call('POST', '/v1/api/weight', { token: k, body: { kg: 72.1, date: '2026-12-13T08:00:00Z' } }); // même jour : remplace
  assert.equal((await call('POST', '/v1/api/weight', { token: k, body: { kg: 5 } })).status, 400);
  assert.equal((await call('POST', '/v1/api/weight', { token: k, body: { kg: 'abc' } })).status, 400);
  assert.equal((await call('GET', '/v1/api/measures', { token: k })).status, 403, 'la clé poids ne lit rien');
  assert.equal((await call('POST', '/v1/api/weight', { token: read, body: { kg: 70 } })).status, 403, 'la clé Dashboard n’écrit rien');
  assert.equal((await call('POST', '/v1/api/weight', { token: A, body: { kg: 70 } })).status, 401);
  const m = await call('GET', '/v1/api/measures', { token: read });
  assert.deepEqual(m.data.measures.map(x => x.values.poids), [72.1]);
  assert.equal(m.data.measures[0].source, 'sante'); assert.equal(m.data.units.poids, 'kg');
  const pulled = await call('POST', '/v1/sync', { token: A, body: { cursor: 0 } });
  assert.ok(pulled.data.rows.some(x => x.t === 'measures' && x.row.values.poids === 72.1), 'le téléphone reçoit la pesée');
});
