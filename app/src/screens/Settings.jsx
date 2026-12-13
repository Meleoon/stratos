import { useEffect, useState } from 'preact/hooks';
import { useSettings, kvGet, kvSet, exportAll, importAll, DEFAULT_SETTINGS } from '../db.js';
import { DEFAULT_RULES, MODES as PMODES, mergeRules } from '../overload.js';
import { CATS } from '../program.js';
import { EQUIPMENT } from '../exercises.js';
import { fmtKg, fmtSec } from '../calc.js';
import { Icon, toast } from '../ui.jsx';
import { Chips } from '../chart.jsx';
import { SyncCards } from './Sync.jsx';
import { resendAll, autoSync } from '../sync.js';
import { THEMES, MODES, DENSITIES, getLook, setLook, resolvedMode } from '../theme.js';

const REST = [0, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300];

export function Settings({ onBack }) {
  const s = useSettings();
  const [persist, setPersist] = useState(null);
  useEffect(() => { navigator.storage?.persisted?.().then(setPersist); }, []);
  const [look, setL] = useState(getLook);
  const changeLook = l => { setLook(l); setL(l); };
  const set = (k, v) => kvSet('settings', { ...s, [k]: v });

  async function doExport() {
    const data = JSON.stringify(await exportAll());
    const name = `fonte-${new Date().toISOString().slice(0, 10)}.json`;
    const file = new File([data], name, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  async function doImport(e) {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try { toast(`${await importAll(JSON.parse(await f.text()))} élément(s) importé(s).`); await resendAll(); autoSync(); }
    catch (err) { toast('Import impossible : ' + err.message); }
  }

  return (
    <div class="page">
      <div class="sec-head"><button class="icon-btn" onClick={onBack} aria-label="Retour"><Icon n="back" /></button><h2>Réglages</h2></div>
      <section class="card">
        <h3>Apparence</h3>
        <Chips items={MODES} value={look.mode} onChange={mode => changeLook({ ...look, mode })} />
        <div class="looks">
          {THEMES.map(([id, name, hint]) => (
            <button class={'look' + (look.theme === id ? ' on' : '')} data-theme={id} data-mode={resolvedMode(look.mode)} aria-pressed={look.theme === id} onClick={() => changeLook({ ...look, theme: id })}>
              <b>{name}</b><small>{hint}</small>
              <span class="look-card"><span /><i /><i /><i /></span>
            </button>
          ))}
        </div>
        <p class="muted small">Auto suit le réglage clair / sombre de l’iPhone. Choix propre à cet appareil.</p>
        <b class="small">Densité</b>
        <Chips items={DENSITIES} value={look.density} onChange={density => changeLook({ ...look, density })} />
      </section>
      <section class="card">
        <h3>Séance</h3>
        <label class="inline">Repos par défaut
          <select value={s.rest} onChange={e => set('rest', Number(e.target.value))}>{REST.map(r => <option value={r}>{r ? fmtSec(r) : 'aucun'}</option>)}</select>
        </label>
        <label class="inline">Pas des boutons +/− (kg)
          <select value={s.kgStep} onChange={e => set('kgStep', Number(e.target.value))}>{[0.5, 1, 1.25, 2, 2.5, 5].map(v => <option value={v}>{fmtKg(v)}</option>)}</select>
        </label>
      </section>
      <Rules />
      <section class="card">
        <h3>Matériel (calculateur de disques)</h3>
        <label class="inline">Barre (kg)<input inputmode="decimal" value={fmtKg(s.bar)} onChange={e => set('bar', Number(e.target.value.replace(',', '.')) || DEFAULT_SETTINGS.bar)} /></label>
        <label>Disques disponibles (kg, séparés par des espaces)
          <input value={s.plates.map(fmtKg).join(' ')} onChange={e => {
            const p = e.target.value.split(/[\s;]+/).map(x => Number(x.replace(',', '.'))).filter(x => x > 0);
            set('plates', p.length ? p : DEFAULT_SETTINGS.plates);
          }} />
        </label>
      </section>
      <SyncCards />
      <section class="card">
        <h3>Mes données</h3>
        <p class="muted small">Tout est enregistré sur ce téléphone, même sans réseau.
          {persist === true && ' Stockage protégé contre l’effacement automatique.'}
          {persist === false && ' Le stockage n’est pas encore protégé : installe l’appli sur l’écran d’accueil et exporte régulièrement.'}
        </p>
        <button class="btn wide" onClick={doExport}>Exporter une sauvegarde (JSON)</button>
        <label class="btn ghost wide file-btn">Importer une sauvegarde<input type="file" accept="application/json,.json" onChange={doImport} /></label>
      </section>
      <p class="muted small center">Stratos {__VERSION__}</p>
    </div>
  );
}

// Règles du moteur de surcharge (séances du programme). Les cibles écrites dans le programme restent prioritaires.
function Rules() {
  const [r, setR] = useState(null);
  useEffect(() => { kvGet('rules').then(x => setR(mergeRules(x))); }, []);
  if (!r) return null;
  const num = v => Number(String(v).replace(',', '.'));
  const put = fn => { const c = structuredClone(r); fn(c); const m = mergeRules(c); setR(m); kvSet('rules', m); };
  const N = (label, v, fn, w = 'decimal') => <label class="inline">{label}<input inputmode={w} value={fmtKg(v)} onChange={e => put(c => fn(c, num(e.target.value)))} /></label>;
  return (
    <section class="card">
      <details>
        <summary><h3>Règles de progression</h3></summary>
        <p class="muted small">Au lancement d’une séance du programme, l’appli propose charge et répétitions avec une explication. Les cibles du programme restent prioritaires : la charge proposée reste entre −10 % et +5 % de celle prévue.</p>
        {Object.entries(CATS).map(([k, label]) => {
          const c = r.cats[k];
          return (
            <div class="rule-cat">
              <b>{label}</b>
              <div class="rule-grid">
                {N('Reps min', c.lo, (x, v) => { x.cats[k].lo = v; }, 'numeric')}
                {N('Reps max', c.hi, (x, v) => { x.cats[k].hi = v; }, 'numeric')}
                {N('RPE visé', c.rpe, (x, v) => { x.cats[k].rpe = v; })}
                {N('Repos (s)', c.rest, (x, v) => { x.cats[k].rest = v; }, 'numeric')}
              </div>
              <select aria-label={`Progression ${label}`} value={c.mode} onChange={e => put(x => { x.cats[k].mode = e.target.value; })}>{Object.entries(PMODES).map(([m, t]) => <option value={m}>{t}</option>)}</select>
            </div>
          );
        })}
        <b class="small">Paliers de charge (kg)</b>
        <div class="rule-grid">{Object.entries(EQUIPMENT).filter(([k]) => k !== 'elastique').map(([k, label]) => N(label, r.steps[k], (x, v) => { x.steps[k] = v; }))}</div>
        {N('Hausse max par séance (%)', r.maxJumpPct, (x, v) => { x.maxJumpPct = v; }, 'numeric')}
        {N('Pause avant reprise allégée (jours)', r.pauseDays, (x, v) => { x.pauseDays = v; }, 'numeric')}
        <ul class="small muted">
          <li>RPE plus bas que prévu, toutes les reps faites : +1 palier (+2 si 2 points d’écart), plafonné.</li>
          <li>RPE au-dessus de la cible, RPE 10 ou reps manquées : même charge.</li>
          <li>Reps manquées deux séances de suite : −5 % ; trois : décharge (−10 %).</li>
          <li>Reprise après une longue pause : −10 %. Tes corrections répétées décalent la proposition d’un palier au plus.</li>
        </ul>
        <button class="btn ghost small" onClick={() => { setR(structuredClone(DEFAULT_RULES)); kvSet('rules', DEFAULT_RULES); }}>Remettre les règles par défaut</button>
      </details>
    </section>
  );
}
