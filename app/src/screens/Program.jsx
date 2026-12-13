import { useEffect, useRef, useState } from 'preact/hooks';
import { db, save, remove, uid, alive, useLive, finishedWorkouts, useExercises, useSettings, kvGet, kvSet } from '../db.js';
import { MUSCLES, norm, search } from '../exercises.js';
import { parseProgram, exportProgram, progressOf, toRoutine, setText, diffPrograms, carryOver, postpone, bestOf } from '../program.js';
import { weekStart, dayKey, e1rm, fmtKg } from '../calc.js';
import { maxOf } from '../overload.js';
import { Icon, Sheet, Menu, toast } from '../ui.jsx';
import { RoutineEdit } from './Routines.jsx';
import { getSync, syncNow } from '../sync.js';

// Onglet Programme : séance du jour (par séquence), blocs et semaines avec avancement, import et édition.
const DAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const STATE = { done: '✓', skipped: '⤼', todo: '' };

// « 3 × 6–8 reps × 80 kg » : séries identiques regroupées.
const summary = ex => {
  const out = [];
  for (const s of ex.sets) { const t = setText(s), l = out.at(-1); l && l.t === t ? l.n++ : out.push({ t, n: 1 }); }
  return out.map(o => (o.n > 1 ? `${o.n} × ${o.t}` : o.t)).join(' · ');
};

export function Program({ onStart }) {
  const programs = useLive(async () => alive(await db.programs.toArray()).sort((a, b) => b.updatedAt - a.updatedAt), [], undefined);
  const ws = useLive(finishedWorkouts, [], []);
  const exs = useExercises(), settings = useSettings();
  const fileRef = useRef(null);
  const [review, setReview] = useState(null), [menu, setMenu] = useState(null), [edit, setEdit] = useState(null), [open, setOpen] = useState({});
  const [versions, setVersions] = useState([]), [redo, setRedo] = useState([]), [showV, setShowV] = useState(false), [phases, setPhases] = useState(null);
  const p = programs?.[0];
  // Versions : les 30 dernières, sur ce téléphone seulement (pas synchronisées).
  const vKey = p && 'pv:' + p.id;
  useEffect(() => { if (vKey) kvGet(vKey, []).then(setVersions); setRedo([]); }, [vKey]);
  if (programs === undefined) return null;
  const exName = x => exs.find(e => e.id === x.exId)?.name || x.name || x.exId;

  const pick = async e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try { setReview(parseProgram(await f.text(), exs)); } catch (err) { toast(err.message); }
  };
  const importBtn = label => <label class="btn ghost wide file-btn">{label}<input type="file" accept="application/json,.json" onChange={pick} /></label>;
  const hiddenInput = <input ref={fileRef} type="file" accept="application/json,.json" onChange={pick} hidden />;

  if (!p) return (
    <div class="page">
      <h2>Programme</h2>
      <section class="empty">
        <Icon n="calendar" size={44} /><b>Aucun programme</b>
        <p class="muted">Récupère ton programme depuis ton serveur, ou importe un fichier : la séance du jour se lance en un appui et tout reste modifiable.</p>
        {importBtn('Importer un programme (.json)')}
        <button class="btn ghost wide" onClick={async () => { if (!(await getSync())?.token) return toast('Synchronisation non activée : Réglages › Synchronisation.'); try { await syncNow(); toast('Synchronisé'); } catch (e) { toast(e.message); } }}>Récupérer mon programme depuis le serveur</button>
      </section>
      {review && <Review {...review} onClose={() => setReview(null)} />}
    </div>
  );

  const pr = progressOf(p, ws);
  // Toute modification : copie, changement, renumérotation des semaines (repères des phases), enregistrement.
  const keep = async (list) => { const v = list.slice(-30); setVersions(v); await kvSet(vKey, v); };
  const mutP = async fn => {
    const c = structuredClone(p); fn(c); let n = 0; for (const b of c.blocks) for (const w of b.weeks) w.n = ++n;
    await keep([...versions, { at: Date.now(), p }]); setRedo([]);
    return save('programs', c);
  };
  const undo = async () => { const v = versions.at(-1); if (!v) return; setRedo([...redo, p]); await keep(versions.slice(0, -1)); await save('programs', v.p); toast('Modification annulée'); };
  const redoIt = async () => { const r = redo.at(-1); if (!r) return; setRedo(redo.slice(0, -1)); await keep([...versions, { at: Date.now(), p }]); await save('programs', r); toast('Modification rétablie'); };
  const restore = async v => { if (!confirm('Revenir à cette version ? La version actuelle reste dans la liste.')) return; await keep([...versions, { at: Date.now(), p }]); await save('programs', v.p); setShowV(false); toast('Version restaurée'); };
  const sportDays = settings.sportDays ?? [1, 2, 4]; // mardi, mercredi, vendredi (lundi = 0)
  const monday = weekStart(Date.now()), trained = new Set(ws.filter(w => w.start >= monday).map(w => dayKey(w.start)));
  const nx = pr.next;
  const curBlock = nx ? nx.b : -1;
  const isOpen = b => open[b] ?? b === curBlock;
  const start = s => { const r = toRoutine(p, s); if (!r.exercises.length) return toast('Séance sans exercice.'); onStart(r); };
  const exportIt = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([exportProgram(p)], { type: 'application/json' }));
    a.download = 'stratos-programme.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };

  return (
    <div class="page">
      <div class="sec-head"><h2>Programme</h2>
        {versions.length > 0 && <button class="icon-btn" onClick={undo} aria-label="Annuler la dernière modification"><Icon n="undo" /></button>}
        {redo.length > 0 && <button class="icon-btn" onClick={redoIt} aria-label="Rétablir"><Icon n="redo" /></button>}
        <button class="icon-btn" onClick={() => setMenu({ kind: 'prog' })} aria-label="Options du programme"><Icon n="dots" /></button></div>
      <p class="muted small pg-name">{p.name} · {pr.done}/{pr.total} séances</p>

      {(p.brief || p.link) && <section class="card pg-brief">
        {p.brief?.why && <p><b>Pourquoi</b>{p.brief.why}</p>}
        {p.brief?.goal && <p><b>But</b>{p.brief.goal}</p>}
        {p.brief?.how.length > 0 && <div><b>Comment</b><ul>{p.brief.how.map(t => <li>{t}</li>)}</ul></div>}
        {/^https:\/\//.test(p.link || "") && <a class="btn ghost wide" href={p.link} target="_blank" rel="noopener noreferrer">Programme complet (Google Doc) ↗</a>}
      </section>}

      <section class="card pg-today">
        {nx ? <>
          <small class="muted">{nx.block.name} · semaine {nx.w + 1}/{nx.block.weeks.length}{nx.week.deload ? ' · décharge' : ''}</small>
          <h3>{nx.session.name}</h3>
          {nx.block.goal && <p class="small pg-why">{nx.block.goal}</p>}
          {nx.session.exercises.map(x => <p class="small pg-ex"><b>{exName(x)}</b> <span class="muted">{summary(x)}</span></p>)}
          {pr.late && <p class="small warn">Cette semaine a commencé il y a plus de 9 jours : passe une séance ou continue, c’est toi qui vois.</p>}
          <div class="pg-go">
            <button class="btn big" onClick={() => start(nx.session)}><Icon n="play" /> Démarrer</button>
            <button class="btn ghost" onClick={() => mutP(c => { c.skipped = [...(c.skipped || []), nx.session.id]; })}>Passer</button>
            {nx.s < nx.week.sessions.length - 1 && <button class="btn ghost" onClick={() => mutP(c => postpone(c, nx.b, nx.w, nx.s))}>Décaler</button>}
          </div>
        </> : <p>Programme terminé. Bravo ! Importe le suivant depuis le menu ⋯.</p>}
      </section>

      {p.brief?.beat.length > 0 && <Beat items={p.brief.beat} ws={ws} exs={exs} />}

      <details class="pg-all">
      <summary class="btn ghost wide">Tout le programme, mes max et ma semaine</summary>
      <Maxes p={p} ws={ws} exs={exs} />

      <section class="card">
        <div class="pg-week">
          {DAYS.map((d, i) => {
            const t = monday + i * 864e5;
            return <div class={'pg-day' + (trained.has(dayKey(t)) ? ' on' : '') + (dayKey(t) === dayKey(Date.now()) ? ' today' : '')}><b>{d}</b><small>{sportDays.includes(i) ? 'Sport' : ''}</small></div>;
          })}
        </div>
        <details class="small muted"><summary>Jours de handball ou de sport collectif</summary>
          <div class="chips">{DAYS.map((d, i) => <button class={'chip' + (sportDays.includes(i) ? ' on' : '')} onClick={() => kvSet('settings', { ...settings, sportDays: sportDays.includes(i) ? sportDays.filter(x => x !== i) : [...sportDays, i].sort() })}>{['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'][i]}</button>)}</div>
          <p>Affichés comme jours de charge ; ils ne comptent pas dans le programme.</p>
        </details>
      </section>

      {p.phases?.length > 0 && <Phases p={p} cur={nx ? nx.week.n : Infinity} />}

      {!p.brief && p.guide?.length > 0 && <section class="card pg-guide">
        <h3>Le programme en bref</h3>
        {p.guide.map((g, i) => <details open={i === 0}><summary><b>{g.title}</b></summary><ul class="small">{g.items.map(t => <li>{t}</li>)}</ul></details>)}
      </section>}

      {p.blocks.map((block, b) => {
        const bp = pr.blocks[b];
        return (
          <section class="card">
            <div class="routine-top">
            <button class="pg-block" onClick={() => setOpen({ ...open, [b]: !isOpen(b) })} aria-expanded={isOpen(b)}>
              <span><b>{block.name}</b><small class="muted">{bp.done}/{bp.total} séances{bp.skipped ? ` · ${bp.skipped} passée${bp.skipped > 1 ? 's' : ''}` : ''}{b === curBlock ? ` · semaine ${nx.w + 1}/${block.weeks.length}` : ''}</small></span>
              <Icon n={isOpen(b) ? 'up' : 'down'} size={18} />
            </button>
            <button class="icon-btn" onClick={() => setMenu({ kind: 'block', b })} aria-label={`Options du bloc ${block.name}`}><Icon n="dots" size={18} /></button>
            </div>
            <div class="pg-bar"><i style={{ width: (bp.total ? ((bp.done + bp.skipped) / bp.total) * 100 : 0) + '%' }} /></div>
            {isOpen(b) && <>
              {block.goal && <p class="small muted">{block.goal}</p>}
              {block.weeks.map((week, w) => (
                <div class="pg-wk">
                  <div class="routine-top"><small class="muted">Semaine {w + 1}{week.deload ? ' · décharge' : ''}</small>
                    <button class="icon-btn" onClick={() => setMenu({ kind: 'week', b, w })} aria-label={`Options de la semaine ${w + 1}`}><Icon n="dots" size={18} /></button></div>
                  {week.sessions.map((s, si) => {
                    const st = pr.state(s.id), isNext = nx?.session.id === s.id;
                    return (
                      <button class={'pg-sess ' + st + (isNext ? ' next' : '')} onClick={() => setMenu({ kind: 'sess', b, w, s: si })}>
                        <span class="pg-st" aria-hidden="true">{isNext ? '▶' : STATE[st]}</span>
                        <span>{s.name}<small class="muted">{s.exercises.length} exercice{s.exercises.length > 1 ? 's' : ''}{st === 'done' ? ' · faite' : st === 'skipped' ? ' · passée' : ''}</small></span>
                      </button>
                    );
                  })}
                </div>
              ))}
              <button class="btn ghost small" onClick={() => mutP(c => { const wk = c.blocks[b].weeks; wk.push({ id: uid(), n: 0, deload: false, sessions: [] }); })}><Icon n="plus" size={18} /> Semaine</button>
            </>}
          </section>
        );
      })}
      </details>

      {menu?.kind === 'prog' && <Menu title={p.name} onClose={() => setMenu(null)} items={[
        { label: 'Exporter le programme (.json)', fn: exportIt },
        { label: 'Importer un autre programme', fn: () => fileRef.current.click() },
        { label: 'Renommer', fn: () => { const n = prompt('Nom du programme', p.name); if (n?.trim()) mutP(c => { c.name = n.trim().slice(0, 80); }); } },
        versions.length > 0 && { label: `Versions précédentes (${versions.length})`, fn: () => setShowV(true) },
        { label: 'Modifier les phases', fn: () => setPhases(structuredClone(p.phases || [])) },
        { label: 'Ajouter un bloc', fn: () => mutP(c => { c.blocks.push({ id: uid(), name: `Bloc ${c.blocks.length + 1}`, goal: '', weeks: [{ id: uid(), n: 0, deload: false, sessions: [] }] }); }) },
        { label: 'Supprimer le programme', danger: true, fn: () => confirm('Supprimer ce programme ? Tes séances faites restent dans l’historique.') && remove('programs', p) }
      ]} />}
      {hiddenInput}
      {menu?.kind === 'block' && (() => {
        const { b } = menu, bl = p.blocks[b];
        return <Menu title={bl.name} onClose={() => setMenu(null)} items={[
          { label: 'Renommer', fn: () => { const n = prompt('Nom du bloc', bl.name); if (n?.trim()) mutP(c => { c.blocks[b].name = n.trim().slice(0, 80); }); } },
          { label: 'Modifier l’objectif', fn: () => { const g = prompt('Objectif du bloc', bl.goal || ''); if (g != null) mutP(c => { c.blocks[b].goal = g.trim().slice(0, 500); }); } },
          { label: 'Dupliquer le bloc', fn: () => mutP(c => { const copy = structuredClone(bl); copy.id = uid(); copy.name += ' (copie)'; copy.weeks.forEach(w => { w.id = uid(); w.sessions.forEach(s => { s.id = uid(); }); }); c.blocks.splice(b + 1, 0, copy); }) },
          b > 0 && { label: 'Monter', fn: () => mutP(c => { c.blocks.splice(b - 1, 0, c.blocks.splice(b, 1)[0]); }) },
          p.blocks.length > 1 && { label: 'Supprimer le bloc', danger: true, fn: () => confirm('Supprimer ce bloc et ses séances ?') && mutP(c => { c.blocks.splice(b, 1); }) }
        ]} />;
      })()}
      {showV && <Sheet title="Versions précédentes" onClose={() => setShowV(false)}>
        <p class="small muted">Les 30 dernières versions, gardées sur ce téléphone.</p>
        {[...versions].reverse().map(v => <button class="pg-sess" onClick={() => restore(v)}><span>{new Date(v.at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}<small class="muted">{v.p.name} · {v.p.blocks.length} blocs</small></span></button>)}
      </Sheet>}
      {phases && <Sheet title="Phases de l’année" onClose={() => setPhases(null)}>
        <p class="small muted">Numéros de semaine du programme (1 à {p.blocks.reduce((n, b) => n + b.weeks.length, 0)}). Sans phase, la frise est masquée.</p>
        {phases.map((ph, i) => <div class="pg-phase-row">
          <input aria-label="Nom de la phase" value={ph.name} onInput={e => { ph.name = e.target.value; setPhases([...phases]); }} />
          <input aria-label="Première semaine" inputMode="numeric" value={ph.from} onInput={e => { ph.from = +e.target.value || 1; setPhases([...phases]); }} />
          <input aria-label="Dernière semaine" inputMode="numeric" value={ph.to} onInput={e => { ph.to = +e.target.value || 1; setPhases([...phases]); }} />
          <button class="icon-btn" aria-label="Supprimer la phase" onClick={() => setPhases(phases.filter((_, j) => j !== i))}><Icon n="x" size={18} /></button>
        </div>)}
        <button class="btn ghost small" onClick={() => setPhases([...phases, { name: 'Phase', from: 1, to: 1 }])}><Icon n="plus" size={18} /> Phase</button>
        <button class="btn wide" onClick={() => { const total = p.blocks.reduce((n, b) => n + b.weeks.length, 0); mutP(c => { c.phases = phases.filter(x => x.name.trim()).map(x => ({ name: x.name.trim().slice(0, 80), from: Math.min(Math.max(1, x.from), total), to: Math.min(Math.max(x.from, x.to), total) })); }); setPhases(null); }}>Enregistrer</button>
      </Sheet>}
      {menu?.kind === 'week' && (() => {
        const { b, w } = menu, wk = p.blocks[b].weeks;
        return <Menu title={`Semaine ${w + 1}`} onClose={() => setMenu(null)} items={[
          { label: 'Ajouter une séance', fn: () => setEdit({ b, w, s: -1, session: { id: uid(), name: `Séance ${wk[w].sessions.length + 1}`, note: '', exercises: [] } }) },
          { label: 'Dupliquer la semaine', fn: () => mutP(c => { const copy = structuredClone(c.blocks[b].weeks[w]); copy.id = uid(); copy.sessions.forEach(s => { s.id = uid(); }); c.blocks[b].weeks.splice(w + 1, 0, copy); }) },
          { label: wk[w].deload ? 'Ce n’est pas une décharge' : 'Marquer comme décharge', fn: () => mutP(c => { c.blocks[b].weeks[w].deload = !wk[w].deload; }) },
          wk.length > 1 && { label: 'Supprimer la semaine', danger: true, fn: () => confirm('Supprimer cette semaine et ses séances ?') && mutP(c => { c.blocks[b].weeks.splice(w, 1); }) }
        ]} />;
      })()}
      {menu?.kind === 'sess' && (() => {
        const { b, w, s } = menu, ses = p.blocks[b].weeks[w].sessions[s], st = pr.state(ses.id);
        return <Menu title={ses.name} onClose={() => setMenu(null)} items={[
          { label: 'Démarrer cette séance', fn: () => start(ses) },
          { label: 'Modifier', fn: () => setEdit({ b, w, s, session: ses }) },
          st === 'todo' && { label: 'Passer', fn: () => mutP(c => { c.skipped = [...(c.skipped || []), ses.id]; }) },
          st === 'skipped' && { label: 'Remettre dans la liste', fn: () => mutP(c => { c.skipped = c.skipped.filter(x => x !== ses.id); }) },
          { label: 'Dupliquer', fn: () => mutP(c => { const copy = { ...structuredClone(ses), id: uid(), name: ses.name + ' (copie)' }; c.blocks[b].weeks[w].sessions.splice(s + 1, 0, copy); }) },
          st === 'todo' && s < p.blocks[b].weeks[w].sessions.length - 1 && { label: 'Décaler en fin de semaine', fn: () => mutP(c => postpone(c, b, w, s)) },
          s > 0 && { label: 'Monter', fn: () => mutP(c => { const l = c.blocks[b].weeks[w].sessions; l.splice(s - 1, 0, l.splice(s, 1)[0]); }) },
          { label: 'Supprimer', danger: true, fn: () => confirm('Supprimer cette séance du programme ?') && mutP(c => { c.blocks[b].weeks[w].sessions.splice(s, 1); }) }
        ]} />;
      })()}
      {edit && <RoutineEdit routine={edit.session} onClose={() => setEdit(null)} onSave={r => mutP(c => {
        const list = c.blocks[edit.b].weeks[edit.w].sessions, ses = { id: edit.session.id, name: r.name, note: r.note || '', exercises: r.exercises };
        edit.s < 0 ? list.push(ses) : (list[edit.s] = ses);
      })} />}
      {review && <Review {...review} replacing={p} onClose={() => setReview(null)} />}
    </div>
  );
}

// Frise des phases de l'année (seulement si le programme en a).
function Phases({ p, cur }) {
  const total = p.blocks.reduce((n, b) => n + b.weeks.length, 0) || 1;
  return (
    <section class="card">
      <h3>Phases</h3>
      <div class="pg-phases">{p.phases.map(ph => <div class={cur >= ph.from && cur <= ph.to ? 'on' : ''} style={{ flex: ph.to - ph.from + 1 }}><small>{ph.name}</small></div>)}</div>
      <small class="muted">Semaine {Math.min(cur, total)} sur {total}</small>
    </section>
  );
}

// « Voici ce que j'ai compris » : contrôle avant d'enregistrer, exercices inconnus à créer.
function Review({ program, warnings, replacing, onClose }) {
  const unknown = [...new Map(program.blocks.flatMap(b => b.weeks.flatMap(w => w.sessions.flatMap(s => s.exercises)))
    .filter(x => !x.exId).map(x => [norm(x.name), x])).values()];
  const exs = useExercises(), exName = x => exs.find(e => e.id === x.exId)?.name || x.name;
  // Nom inconnu : exercices proches proposés (les plus courts d'abord). Une seule piste : choisie d'office ; plusieurs : à toi de choisir.
  const near = x => search(exs, x.name.replace(/\(.*?\)/g, ' ').split(/\s+/).filter(w => w.length > 2).slice(0, 2).join(' ')).sort((a, b) => a.name.length - b.name.length).slice(0, 6);
  const [choice, setChoice] = useState(() => Object.fromEntries(unknown.map(x => { const n = near(x); return [norm(x.name), n.length === 1 ? n[0].id : n.length ? '' : 'new']; })));
  const [muscles, setMuscles] = useState({});
  const nWeeks = program.blocks.reduce((n, b) => n + b.weeks.length, 0);
  const nSess = program.blocks.reduce((n, b) => n + b.weeks.reduce((m, w) => m + w.sessions.length, 0), 0);
  const diff = replacing && diffPrograms(replacing, program);
  const [keepProgress, setKeep] = useState(true);

  const ok = async () => {
    if (replacing && !confirm(`Remplacer « ${replacing.name} » ? Tes séances faites restent dans l’historique.`)) return;
    const ids = {};
    for (const x of unknown) {
      if (choice[norm(x.name)] !== 'new') { ids[norm(x.name)] = choice[norm(x.name)]; continue; }
      const timed = x.sets.length > 0 && x.sets.every(s => s.sec != null);
      const id = uid();
      await save('exercises', { id, name: x.name, alias: '', muscle: muscles[norm(x.name)] || 'abdos', secondary: [], equipment: 'autre', type: timed ? 'duree' : 'kg', desc: '', video: '', custom: true });
      ids[norm(x.name)] = id;
    }
    for (const b of program.blocks) for (const w of b.weeks) for (const s of w.sessions) for (const x of s.exercises) if (!x.exId) { x.exId = ids[norm(x.name)]; x.name = ''; }
    if (replacing && keepProgress) {
      const merged = carryOver(replacing, program);
      await kvSet('pv:' + replacing.id, [...(await kvGet('pv:' + replacing.id, [])), { at: Date.now(), p: replacing }].slice(-30));
      await save('programs', merged);
    } else {
      await save('programs', program);
      if (replacing) await remove('programs', replacing);
    }
    toast('Programme importé');
    onClose();
  };

  return (
    <Sheet title="Voici ce que j’ai compris" onClose={onClose} full>
      <p><b>{program.name}</b><br /><small class="muted">{program.blocks.length} bloc{program.blocks.length > 1 ? 's' : ''} · {nWeeks} semaines · {nSess} séances{program.phases.length ? ` · ${program.phases.length} phases` : ''}</small></p>
      {diff && <section class="card">
        <b class="small">Par rapport à « {replacing.name} »</b>
        {!diff.added.length && !diff.removed.length && !diff.changed.length && <p class="small">Aucune différence dans les séances.</p>}
        {[['Ajoutées', diff.added], ['Modifiées', diff.changed], ['Retirées', diff.removed]].map(([t, l]) => l.length > 0 && <details class="small"><summary>{t} : {l.length}</summary>{l.slice(0, 100).map(x => <p>{x}</p>)}</details>)}
        <label class="inline small"><input type="checkbox" checked={keepProgress} onChange={e => setKeep(e.target.checked)} /> Garder mon avancement (séances faites, versions)</label>
      </section>}
      {warnings.length > 0 && <section class="card lv-safety"><b class="small">À vérifier</b>{warnings.map(w => <p class="small">{w}</p>)}</section>}
      {unknown.length > 0 && <section class="card">
        <b class="small">Exercices non reconnus</b>
        {unknown.map(x => {
          const k = norm(x.name);
          return (
            <div class="pg-rev">
              <label>« {x.name} » correspond à
                <select value={choice[k]} onChange={e => setChoice({ ...choice, [k]: e.target.value })}>
                  {choice[k] === '' && <option value="">— à choisir —</option>}
                  {near(x).map(e => <option value={e.id}>{e.name}</option>)}
                  <option value="new">Créer « {x.name} » comme exercice perso</option>
                </select>
              </label>
              {choice[k] === 'new' && <label class="inline">Muscle principal
                <select value={muscles[k] || 'abdos'} onChange={e => setMuscles({ ...muscles, [k]: e.target.value })}>
                  {Object.entries(MUSCLES).map(([m, v]) => <option value={m}>{v.label}</option>)}
                </select>
              </label>}
            </div>
          );
        })}
      </section>}
      {program.blocks.map(b => (
        <details class="card" open={program.blocks.length === 1}>
          <summary><b>{b.name}</b> <small class="muted">{b.weeks.length} semaines</small></summary>
          {b.weeks.map((w, wi) => (
            <div class="pg-wk">
              <small class="muted">Semaine {wi + 1}{w.deload ? ' · décharge' : ''}</small>
              {w.sessions.map(s => (
                <div class="pg-rev">
                  <b class="small">{s.name}</b>
                  {s.exercises.map(x => <p class="small">{exName(x)} <span class="muted">{summary(x)}</span>{x.note && <><br /><span class="muted">{x.note}</span></>}</p>)}
                </div>
              ))}
            </div>
          ))}
        </details>
      ))}
      {Object.values(choice).includes('') && <p class="small warn">Choisis une correspondance pour chaque exercice non reconnu.</p>}
      <div class="row2">
        <button class="btn ghost" onClick={onClose}>Annuler</button>
        <button class="btn" disabled={Object.values(choice).includes('')} onClick={ok}>Importer</button>
      </div>
    </Sheet>
  );
}

// Mes max : base des charges en % du programme. Saisis ici, montent tout seuls quand une séance fait mieux.
function Maxes({ p, ws, exs }) {
  const prof = useLive(async () => alive(await db.profile.toArray()).sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null, [], null);
  const ids = [...new Set(p.blocks.flatMap(b => b.weeks.flatMap(w => w.sessions.flatMap(s => s.exercises.filter(x => x.sets.some(t => t.pct != null)).map(x => x.exId)))))];
  if (!ids.length) return null;
  const est = id => Math.max(0, ...ws.filter(w => w.exercises.some(e => e.exId === id)).slice(0, 3).flatMap(w => w.exercises.filter(e => e.exId === id).flatMap(e => e.sets.filter(s => s.type !== 'w').map(s => e1rm(s.kg, s.reps)))));
  const set = async (id, v) => {
    const kg = parseFloat(String(v).replace(',', '.'));
    const maxes = { ...(prof?.maxes || {}) };
    if (kg > 0 && kg < 1000) maxes[id] = { kg: Math.round(kg * 2) / 2, at: Date.now() }; else delete maxes[id];
    await save('profile', { ...(prof || { id: uid() }), maxes });
  };
  return (
    <section class="card pg-max">
      <h3>Mes max</h3>
      <p class="small muted">Ton 1RM (une répétition). Pour les mouvements lestés, la charge ajoutée. Les charges en % du programme en dépendent, ajustées selon ta dernière séance.</p>
      {ids.map(id => {
        const ex = exs.find(e => e.id === id), m = maxOf(prof?.maxes, id), e = Math.round(est(id) * 2) / 2;
        return (
          <label class="pg-max-row">
            <span><b>{ex?.name || id}</b><small class="muted">{m ? (prof.maxes[id].auto ? 'mis à jour par une séance' : 'saisi') + (e > m ? ` · estimé ${fmtKg(e)} kg, utilisé` : '') : e ? `estimé d’après tes séances : ${fmtKg(e)} kg` : 'à saisir'}{ex?.type === 'pdc' ? ' · lest' : ''}</small></span>
            <input type="text" inputmode="decimal" placeholder={e ? fmtKg(e) : 'kg'} value={m ? fmtKg(m) : ''} onChange={ev => set(id, ev.target.value)} />
          </label>
        );
      })}
    </section>
  );
}


// À dépasser : où tu en es (max saisi ou meilleure série) face au prochain palier.
function Beat({ items, ws, exs }) {
  const prof = useLive(async () => alive(await db.profile.toArray()).sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null, [], null);
  const U = { kg: ' kg', reps: ' reps', s: ' s' };
  return (
    <section class="card pg-beat">
      <h3>À dépasser</h3>
      {items.map(t => {
        const ex = t.exId && exs.find(e => e.id === t.exId), sign = t.unit === 'kg' && ex?.type === 'pdc' ? '+' : '';
        const cur = !t.exId ? 0 : Math.round(Math.max(bestOf(ws, t.exId, t.unit), t.unit === 'kg' ? maxOf(prof?.maxes, t.exId) : 0) * 2) / 2;
        const i = t.steps.findIndex(v => v > cur), goal = i < 0 ? t.steps.at(-1) : t.steps[i];
        const fmt = v => sign + (t.unit === 'kg' ? fmtKg(v) : v) + U[t.unit];
        return (
          <div class="pg-beat-row">
            <span><b>{t.label}</b><small class="muted">{i < 0 ? 'Objectif atteint ✓' : (t.steps.length > 1 ? `Palier ${i + 1}/${t.steps.length} · ` : '') + 'toi : ' + (cur ? fmt(cur) : '—')}</small></span>
            <b class="pg-goal">{fmt(goal)}</b>
            <div class="pg-bar"><i style={{ width: Math.min(100, goal ? (cur / goal) * 100 : 0) + '%' }} /></div>
          </div>
        );
      })}
    </section>
  );
}
