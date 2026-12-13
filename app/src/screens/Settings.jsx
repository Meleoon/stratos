import { useEffect, useState } from 'preact/hooks';
import { useSettings, kvSet, exportAll, importAll, DEFAULT_SETTINGS } from '../db.js';
import { fmtKg, fmtSec } from '../calc.js';
import { Icon, toast } from '../ui.jsx';
import { Chips } from '../chart.jsx';
import { SyncCards } from './Sync.jsx';
import { resendAll, autoSync } from '../sync.js';
import { THEMES, MODES, getLook, setLook, resolvedMode } from '../theme.js';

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
