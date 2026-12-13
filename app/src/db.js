import Dexie, { liveQuery } from 'dexie';
import { useEffect, useState } from 'preact/hooks';
import { LIBRARY } from './exercises.js';

// Chaque enregistrement : id (UUID créé ici), updatedAt (ms), deleted (suppression douce) → prêt pour la synchro sans doublon.
export const db = new Dexie('fonte');
db.version(1).stores({
  workouts: 'id, start, updatedAt',
  routines: 'id, updatedAt',
  folders: 'id, updatedAt',
  exercises: 'id, updatedAt',
  measures: 'id, date, updatedAt',
  kv: 'k'
});
// Photos : sur ce téléphone seulement (pas dans SYNCED → ni synchro, ni export JSON, ni API Dashboard).
db.version(2).stores({ photos: 'id, date, pose' });
// Niveau : résultats bruts des tests (rangs recalculés à l'affichage) et profil (sexe, mois de naissance).
db.version(3).stores({ tests: 'id, date, test, updatedAt', profile: 'id, updatedAt' });
// Défis (tentatives, avec l'instant de chaque répétition pour le fantôme) et courses (temps + distance, jamais de coordonnées GPS).
db.version(4).stores({ attempts: 'id, ch, date, updatedAt', runs: 'id, date, updatedAt' });
// Programme importé (données perso : jamais embarqué dans l'appli publique).
db.version(5).stores({ programs: 'id, updatedAt' });

export const SYNCED = ['workouts', 'routines', 'folders', 'exercises', 'measures', 'tests', 'profile', 'attempts', 'runs', 'programs'];
export const uid = () => crypto.randomUUID();
export const save = (table, obj) => db[table].put({ ...obj, updatedAt: Date.now() });
export const remove = (table, obj) => save(table, { ...obj, deleted: true });
export const alive = rows => rows.filter(r => !r.deleted);

export const kvGet = async (k, def) => (await db.kv.get(k))?.v ?? def;
export const kvSet = (k, v) => db.kv.put({ k, v });

export const DEFAULT_SETTINGS = { streakN: 2, rest: 90, kgStep: 2.5, bar: 20, plates: [25, 20, 15, 10, 5, 2.5, 1.25] };
export const getSettings = async () => ({ ...DEFAULT_SETTINGS, ...(await kvGet('settings', {})) });

// Hook : relance la requête dès que les tables lues changent.
export function useLive(fn, deps = [], init) {
  const [v, setV] = useState(init);
  useEffect(() => {
    const sub = liveQuery(fn).subscribe({ next: setV, error: e => console.error(e) });
    return () => sub.unsubscribe();
  }, deps);
  return v;
}

export const useSettings = () => useLive(getSettings, [], DEFAULT_SETTINGS);

// Bibliothèque intégrée + exercices perso (un perso peut aussi masquer/modifier un intégré de même id).
export async function allExercises() {
  const custom = await db.exercises.toArray();
  const byId = new Map(LIBRARY.map(e => [e.id, e]));
  for (const c of custom) c.deleted ? byId.delete(c.id) : byId.set(c.id, { ...byId.get(c.id), ...c });
  return [...byId.values()];
}
export const useExercises = () => useLive(allExercises, [], LIBRARY);

export async function finishedWorkouts() {
  return alive(await db.workouts.orderBy('start').reverse().toArray());
}

// Dernières séries faites pour un exercice (pour l'aide « précédent »).
export async function lastSets(exId, excludeId) {
  for (const w of await finishedWorkouts()) {
    if (w.id === excludeId) continue;
    const ex = w.exercises.find(e => e.exId === exId);
    if (ex) return ex.sets.filter(s => s.done);
  }
  return [];
}

// Sauvegarde complète (export) et fusion (import) : la version la plus récente de chaque élément gagne.
export async function exportAll() {
  const out = { app: 'fonte', version: 1, exportedAt: new Date().toISOString(), settings: await kvGet('settings', {}) };
  for (const t of SYNCED) out[t] = await db[t].toArray();
  return out;
}

export async function importAll(data) {
  if (data?.app !== 'fonte') throw new Error('Ce fichier n’est pas une sauvegarde Stratos.');
  let n = 0;
  await db.transaction('rw', SYNCED.map(t => db[t]), async () => {
    for (const t of SYNCED) for (const row of data[t] || []) {
      if (!row?.id || typeof row.updatedAt !== 'number') continue;
      const cur = await db[t].get(row.id);
      if (!cur || cur.updatedAt < row.updatedAt) { await db[t].put(row); n++; }
    }
  });
  if (data.settings && Object.keys(data.settings).length) await kvSet('settings', data.settings);
  return n;
}

// Ajoute une routine reçue (déjà validée par share.js). Ne remplace jamais un exercice existant.
export async function importRoutine(sh) {
  const ss = {};
  await db.transaction('rw', db.routines, db.exercises, async () => {
    for (const c of sh.customs) { const cur = await db.exercises.get(c.id); if (!cur || cur.deleted) await save('exercises', c); }
    await save('routines', {
      id: uid(), name: sh.name, folderId: null, order: 999, note: sh.note,
      exercises: sh.exercises.map(x => ({ ...x, key: uid(), ss: x.ss ? (ss[x.ss] ||= uid()) : null }))
    });
  });
}
