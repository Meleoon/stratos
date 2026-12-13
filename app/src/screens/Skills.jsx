import { useEffect, useState } from 'preact/hooks';
import { db, alive, save, uid, useLive, finishedWorkouts, useExercises, kvGet, kvSet } from '../db.js';
import { CHAINS, withKnowledge, mastered, levelOf, critText, validateKnowledge } from '../skills.js';
import { Icon, toast } from '../ui.jsx';

// Figures : niveau actuel de chaque progression, critère de passage, conseils tirés de tes vidéos (fichier importé).
export function Skills() {
  const ws = useLive(finishedWorkouts, [], []);
  const profile = useLive(async () => alive(await db.profile.toArray()).sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null, [], null);
  const exs = useExercises(), name = id => exs.find(e => e.id === id)?.name || id;
  const [kn, setKn] = useState(null);
  useEffect(() => { kvGet('knowledge').then(setKn); }, []);
  const chains = withKnowledge(CHAINS, kn);

  const setLevel = async (chain, i) => {
    const p = profile || { id: uid() };
    await save('profile', { ...p, skills: { ...p.skills, [chain.id]: i } });
  };
  const pick = async e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      if (f.size > 1_000_000) throw new Error('Fichier trop volumineux.');
      const k = validateKnowledge(JSON.parse(await f.text()));
      await kvSet('knowledge', k); setKn(k); toast(`${k.items.length} critère(s) importé(s)`);
    } catch (err) { toast(err.message || 'Fichier illisible.'); }
  };

  return (
    <>
      <p class="muted small">Ton niveau dans chaque progression. Quand le critère est atteint dans une séance (28 derniers jours), le niveau suivant t’est proposé au lancement de la séance.</p>
      {chains.map(c => {
        const i = levelOf(profile, c), l = c.levels[i], ok = mastered(l, ws);
        return (
          <section class="card sk">
            <div class="routine-top">
              <h3>{c.name}</h3>
              <span class="sk-nav">
                <button class="icon-btn" disabled={i === 0} onClick={() => setLevel(c, i - 1)} aria-label="Niveau précédent"><Icon n="back" size={18} /></button>
                <small>{i + 1}/{c.levels.length}</small>
                <button class="icon-btn sk-fwd" disabled={i === c.levels.length - 1} onClick={() => setLevel(c, i + 1)} aria-label="Niveau suivant"><Icon n="back" size={18} /></button>
              </span>
            </div>
            <div class="sk-steps">{c.levels.map((x, j) => <i class={j < i ? 'done' : j === i ? 'on' : ''} title={name(x.exId)} />)}</div>
            <p><b>{name(l.exId)}{l.kg ? ' lesté' : ''}</b></p>
            {l.crit ? <p class="small">Passage : {critText(l.crit)}, forme propre. {ok ? <b class="ok">Atteint ✓</b> : ''}<br />
              <span class="muted">{l.validated ? 'Critère tiré de tes vidéos' : 'Critère provisoire, à valider d’après les vidéos'}</span></p>
              : <p class="small muted">Dernier niveau de la chaîne.</p>}
            {l.info && <details class="small"><summary>Exécution, erreurs, conseils</summary>
              {[['Standards', l.info.standards], ['Erreurs fréquentes', l.info.errors], ['Conseils', l.info.tips]].map(([t, list]) => list.length > 0 && <><b>{t}</b><ul>{list.map(x => <li>{x}</li>)}</ul></>)}
              {l.info.sources.length > 0 && <p class="muted">Sources : {l.info.sources.map(s => s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a> : s.title).reduce((a, b) => [a, ' · ', b])}</p>}
            </details>}
          </section>
        );
      })}
      <section class="card">
        <h3>Critères tirés de tes vidéos</h3>
        <p class="small muted">{kn ? `${kn.items.length} critère(s) importé(s) le ${new Date(kn.importedAt).toLocaleDateString('fr-FR')}. Ils remplacent les critères provisoires.` : 'Aucun fichier importé : les critères affichés sont provisoires.'} Le fichier reste sur ce téléphone.</p>
        <label class="btn ghost wide file-btn">Importer un fichier de critères (.json)<input type="file" accept="application/json,.json" onChange={pick} /></label>
      </section>
    </>
  );
}
