import { useState } from 'preact/hooks';
import { db, alive, save, remove, uid, useLive, useExercises, useSettings } from '../db.js';
import { fmtSec } from '../calc.js';
import { Icon, Menu, Sheet, toast } from '../ui.jsx';
import { ExercisePicker } from './Exercises.jsx';
import { ShareSheet, ImportSheet } from './Share.jsx';

const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name, 'fr');
const REST_CHOICES = [0, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300];

// Échange l'ordre avec le voisin (dans la même liste triée).
async function move(table, list, i, d) {
  const j = i + d;
  if (j < 0 || j >= list.length) return;
  const a = list[i], b = list[j];
  await Promise.all(list.map((x, k) => (x.order !== k ? save(table, { ...x, order: k }) : null)));
  await save(table, { ...a, order: j });
  await save(table, { ...b, order: i });
}

export function Routines({ onStart }) {
  const data = useLive(async () => ({ routines: alive(await db.routines.toArray()), folders: alive(await db.folders.toArray()) }), [], { routines: [], folders: [] });
  const exs = useExercises();
  const names = Object.fromEntries(exs.map(e => [e.id, e.name]));
  const [edit, setEdit] = useState(null), [menu, setMenu] = useState(null), [closed, setClosed] = useState({});
  const [share, setShare] = useState(null), [importing, setImporting] = useState(false);
  const folders = [...data.folders].sort(byOrder);
  const sections = [...folders, { id: null, name: 'Sans dossier' }];

  const newFolder = async () => {
    const name = prompt('Nom du dossier');
    if (name?.trim()) await save('folders', { id: uid(), name: name.trim(), order: folders.length });
  };

  return (
    <div class="page">
      <h2>Séance</h2>
      <button class="btn big wide" onClick={() => onStart(null)}><Icon n="plus" /> Démarrer une séance libre</button>
      <div class="sec-head">
        <h2>Routines</h2>
        <button class="icon-btn" onClick={newFolder} aria-label="Nouveau dossier"><Icon n="folder" /></button>
        <button class="btn small" onClick={() => setEdit({})}><Icon n="plus" size={18} /> Routine</button>
      </div>
      {!data.routines.length && <div class="empty"><Icon n="list" size={44} /><b>Aucune routine</b><p class="muted">Crée ta première routine (ex. « Haut du corps A ») pour démarrer tes séances en un geste.</p><button class="btn" onClick={() => setEdit({})}><Icon n="plus" size={18} /> Créer une routine</button></div>}
      {sections.map((f, fi) => {
        const list = data.routines.filter(r => (f.id ? r.folderId === f.id : !folders.some(x => x.id === r.folderId))).sort(byOrder);
        if (!f.id && !list.length) return null;
        return (
          <div class="folder">
            <div class="folder-head">
              <button class="folder-name" onClick={() => setClosed({ ...closed, [f.id]: !closed[f.id] })}>
                <Icon n={closed[f.id] ? 'play' : 'down'} size={16} /> {f.name} <small class="muted">({list.length})</small>
              </button>
              {f.id && <button class="icon-btn" onClick={() => setMenu({ kind: 'folder', f, i: fi })} aria-label="Options du dossier"><Icon n="dots" /></button>}
            </div>
            {!closed[f.id] && list.map((r, i) => (
              <div class="card routine">
                <div class="routine-top">
                  <h3>{r.name}</h3>
                  <button class="icon-btn" onClick={() => setMenu({ kind: 'routine', r, list, i })} aria-label="Options de la routine"><Icon n="dots" /></button>
                </div>
                <p class="muted small">{r.exercises.map(e => names[e.exId] || '?').join(' · ') || 'Aucun exercice'}</p>
                <button class="btn wide" onClick={() => onStart(r)}>Démarrer</button>
              </div>
            ))}
          </div>
        );
      })}

      <button class="btn ghost wide" onClick={() => setImporting(true)}>Importer une routine reçue</button>

      {menu?.kind === 'routine' && (
        <Menu title={menu.r.name} onClose={() => setMenu(null)} items={[
          { label: 'Modifier', fn: () => setEdit(menu.r) },
          { label: 'Partager…', fn: () => setShare(menu.r) },
          { label: 'Dupliquer', fn: () => save('routines', { ...structuredClone(menu.r), id: uid(), name: menu.r.name + ' (copie)', order: menu.list.length }) },
          { label: 'Ranger dans un dossier…', fn: () => setMenu({ kind: 'move', r: menu.r }) },
          menu.i > 0 && { label: 'Monter', fn: () => move('routines', menu.list, menu.i, -1) },
          menu.i < menu.list.length - 1 && { label: 'Descendre', fn: () => move('routines', menu.list, menu.i, 1) },
          { label: 'Supprimer', danger: true, fn: () => confirm(`Supprimer « ${menu.r.name} » ?`) && remove('routines', menu.r) }
        ]} />
      )}
      {menu?.kind === 'move' && (
        <Menu title="Ranger dans" onClose={() => setMenu(null)} items={[...folders, { id: null, name: 'Sans dossier' }].map(f => ({ label: f.name, fn: () => save('routines', { ...menu.r, folderId: f.id, order: 999 }) }))} />
      )}
      {menu?.kind === 'folder' && (
        <Menu title={menu.f.name} onClose={() => setMenu(null)} items={[
          { label: 'Renommer', fn: () => { const n = prompt('Nouveau nom', menu.f.name); if (n?.trim()) save('folders', { ...menu.f, name: n.trim() }); } },
          menu.i > 0 && { label: 'Monter', fn: () => move('folders', folders, menu.i, -1) },
          menu.i < folders.length - 1 && { label: 'Descendre', fn: () => move('folders', folders, menu.i, 1) },
          { label: 'Supprimer le dossier', danger: true, fn: async () => {
            if (!confirm(`Supprimer le dossier « ${menu.f.name} » ? Ses routines passent dans « Sans dossier ».`)) return;
            for (const r of data.routines.filter(r => r.folderId === menu.f.id)) await save('routines', { ...r, folderId: null });
            await remove('folders', menu.f);
          } }
        ]} />
      )}
      {share && <ShareSheet routine={share} onClose={() => setShare(null)} />}
      {importing && <ImportSheet onClose={() => setImporting(false)} />}
      {edit && <RoutineEdit routine={edit} folders={folders} onClose={() => setEdit(null)} />}
    </div>
  );
}

// onSave : sert aussi à modifier une séance du programme (pas de dossier, enregistrement par l'appelant).
export function RoutineEdit({ routine, folders = [], onClose, onSave }) {
  const exs = useExercises(), settings = useSettings();
  const byId = Object.fromEntries(exs.map(e => [e.id, e]));
  const [r, setR] = useState(() => ({ name: '', folderId: null, note: '', exercises: [], ...structuredClone(routine) }));
  const [picker, setPicker] = useState(false), [menu, setMenu] = useState(null);
  const mut = fn => { const c = structuredClone(r); fn(c); setR(c); };
  const num = v => (v === '' ? null : Number(String(v).replace(',', '.')));

  const ok = async () => {
    if (!r.name.trim()) return toast('Donne un nom à la routine.');
    if (onSave) { await onSave({ ...r, name: r.name.trim() }); return onClose(); }
    await save('routines', { ...r, id: r.id || uid(), name: r.name.trim(), order: r.order ?? 999 });
    onClose();
  };

  return (
    <Sheet title={onSave ? 'Modifier la séance' : routine.id ? 'Modifier la routine' : 'Nouvelle routine'} onClose={onClose} full>
      <label>Nom<input value={r.name} onInput={e => setR({ ...r, name: e.target.value })} placeholder="ex. Haut du corps A" /></label>
      {!onSave && <label>Dossier
        <select value={r.folderId || ''} onChange={e => setR({ ...r, folderId: e.target.value || null })}>
          <option value="">Sans dossier</option>
          {folders.map(f => <option value={f.id}>{f.name}</option>)}
        </select>
      </label>}
      {r.exercises.map((ex, ei) => {
        const def = byId[ex.exId] || { name: ex.exId, type: 'kg' };
        const time = def.type === 'duree' || def.type === 'cardio';
        return (
          <section class={'card' + (ex.ss ? ' ss' : '')}>
            <div class="routine-top">
              <h3>{def.name}{ex.ss && <span class="tag">superset</span>}</h3>
              <button class="icon-btn" onClick={() => setMenu(ei)} aria-label="Options"><Icon n="dots" /></button>
            </div>
            <label class="inline">Repos
              <select value={ex.rest} onChange={e => mut(c => { c.exercises[ei].rest = Number(e.target.value); })}>
                {REST_CHOICES.map(s => <option value={s}>{s ? fmtSec(s) : 'aucun'}</option>)}
              </select>
            </label>
            <div class="rx-row head"><span>Série</span><span>{time ? 'Secondes' : 'kg'}</span><span>{time ? '' : 'Reps'}</span><span /></div>
            {ex.sets.map((s, si) => (
              <div class="rx-row">
                <select value={s.type} onChange={e => mut(c => { c.exercises[ei].sets[si].type = e.target.value; })} aria-label="Type">
                  <option value="n">{si + 1}</option><option value="w">Échauff.</option><option value="d">Drop</option><option value="f">Échec</option>
                </select>
                {time
                  ? <input inputmode="numeric" value={s.secMax ?? s.sec ?? ''} onInput={e => mut(c => { Object.assign(c.exercises[ei].sets[si], { sec: num(e.target.value), secMax: null }); })} aria-label="Secondes" />
                  : <input inputmode="decimal" value={s.kg ?? ''} onInput={e => mut(c => { c.exercises[ei].sets[si].kg = num(e.target.value); })} aria-label="kg" />}
                {time ? <span /> : <input inputmode="numeric" value={s.repsMax ?? s.reps ?? ''} onInput={e => mut(c => { Object.assign(c.exercises[ei].sets[si], { reps: num(e.target.value), repsMax: null }); })} aria-label="Répétitions" />}
                <button class="icon-btn" onClick={() => mut(c => { c.exercises[ei].sets.splice(si, 1); })} aria-label="Supprimer la série"><Icon n="x" size={18} /></button>
              </div>
            ))}
            <button class="btn ghost small" onClick={() => mut(c => { const l = c.exercises[ei].sets.at(-1); c.exercises[ei].sets.push({ type: 'n', kg: l?.kg ?? null, reps: l?.reps ?? null, sec: l?.sec ?? null }); })}><Icon n="plus" size={18} /> Série</button>
          </section>
        );
      })}
      <button class="btn ghost wide" onClick={() => setPicker(true)}><Icon n="plus" /> Ajouter des exercices</button>
      <label>Note<textarea rows="2" value={r.note} onInput={e => setR({ ...r, note: e.target.value })} /></label>
      <button class="btn wide" onClick={ok}>{onSave ? 'Enregistrer la séance' : 'Enregistrer la routine'}</button>

      {menu != null && (() => {
        const ex = r.exercises[menu], nx = r.exercises[menu + 1];
        return (
          <Menu title={byId[ex.exId]?.name} onClose={() => setMenu(null)} items={[
            nx && !(ex.ss && ex.ss === nx.ss) && { label: 'Superset avec l’exercice suivant', fn: () => mut(c => { const g = ex.ss || nx.ss || uid(); c.exercises[menu].ss = g; c.exercises[menu + 1].ss = g; }) },
            ex.ss && { label: 'Retirer du superset', fn: () => mut(c => { c.exercises[menu].ss = null; }) },
            menu > 0 && { label: 'Monter', fn: () => mut(c => { c.exercises.splice(menu - 1, 0, c.exercises.splice(menu, 1)[0]); }) },
            nx && { label: 'Descendre', fn: () => mut(c => { c.exercises.splice(menu + 1, 0, c.exercises.splice(menu, 1)[0]); }) },
            { label: 'Retirer', danger: true, fn: () => mut(c => { c.exercises.splice(menu, 1); }) }
          ]} />
        );
      })()}
      {picker && <ExercisePicker onClose={() => setPicker(false)} onPick={ids => { setPicker(false); mut(c => { c.exercises.push(...ids.map(exId => ({ key: uid(), exId, rest: settings.rest, ss: null, sets: [1, 2, 3].map(() => ({ type: 'n', kg: null, reps: null, sec: null })) }))); }); }} />}
    </Sheet>
  );
}

// Transforme une séance terminée en routine (charges et reps faites deviennent les cibles).
export async function routineFromWorkout(w) {
  await save('routines', {
    id: uid(), name: w.name, folderId: null, order: 999, note: '',
    exercises: w.exercises.map(e => ({ key: uid(), exId: e.exId, rest: e.rest, ss: e.ss, sets: e.sets.map(s => ({ type: s.type, kg: s.kg ?? null, reps: s.reps ?? null, sec: s.sec ?? null })) }))
  });
  toast('Routine créée');
}
