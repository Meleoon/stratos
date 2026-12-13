import { useEffect, useState } from 'preact/hooks';
import { db, save, remove, uid, alive, useLive } from '../db.js';
import { MEASURES, cleanMeasures, measureSeries, fitSize, fmtKg } from '../calc.js';
import { LineChart, Chips, PERIODS, sinceOf } from '../chart.jsx';
import { Icon, Sheet, toast, dateFr } from '../ui.jsx';

const POSES = [['face', 'Face'], ['profil', 'Profil'], ['dos', 'Dos']];
export const toDay = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const fromDay = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12).getTime(); };

export function Body() {
  return <><Measures /><Photos /></>;
}

// ——— Poids (seule mesure affichée ; les anciennes mensurations restent en base, masquées, avec export)
function Measures() {
  const entries = useLive(async () => alive(await db.measures.orderBy('date').reverse().toArray()), [], []);
  const [period, setPeriod] = useState('6m'), [edit, setEdit] = useState(null);
  const series = measureSeries(entries, 'poids'), since = sinceOf(period);
  const withWeight = entries.filter(e => typeof e.values?.poids === 'number');
  const others = entries.filter(e => MEASURES.some(([k]) => k !== 'poids' && e.values?.[k] != null));
  const last = series.at(-1), first = series.find(p => p.t >= since);

  const exportOld = () => {
    const keys = MEASURES.map(m => m[0]);
    const csv = ['date;' + MEASURES.map(([, l, u]) => `${l} (${u})`).join(';'),
      ...[...entries].reverse().map(e => toDay(e.date) + ';' + keys.map(k => (e.values?.[k] != null ? String(e.values[k]).replace('.', ',') : '')).join(';'))].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' }));
    a.download = `stratos-mensurations-${toDay(Date.now())}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };

  return (
    <section class="card">
      <div class="routine-top"><h3>Poids</h3><button class="btn small" onClick={() => setEdit({})}><Icon n="plus" size={18} /> Pesée</button></div>
      {!series.length && <p class="muted small">Note ton poids le matin, ou envoie-le depuis Santé (Réglages › Synchronisation › Poids depuis Santé).</p>}
      {last && <p><b class="big-num">{fmtKg(last.v)} kg</b>{first && first !== last && <small class="muted"> {last.v - first.v > 0 ? '+' : ''}{fmtKg(Math.round((last.v - first.v) * 10) / 10)} kg sur la période</small>}</p>}
      {series.length > 0 && <><Chips items={PERIODS} value={period} onChange={setPeriod} /><LineChart points={series.filter(p => p.t >= since)} fmt={fmtKg} unit="kg" /></>}
      {withWeight.slice(0, 8).map(e => (
        <button class="hist-line meas-line" onClick={() => setEdit(e)}>
          <span class="muted">{dateFr(e.date)}</span><span>{fmtKg(e.values.poids)} kg{e.src === 'sante' ? ' · Santé' : ''}</span><span />
        </button>
      ))}
      {others.length > 0 && <p class="muted small">Tes autres mensurations ({others.length} relevé{others.length > 1 ? 's' : ''}) sont conservées mais masquées. <button class="link" onClick={exportOld}>Les exporter (CSV)</button></p>}
      {edit && <WeightForm entry={edit} onClose={() => setEdit(null)} />}
    </section>
  );
}

function WeightForm({ entry, onClose }) {
  const [day, setDay] = useState(toDay(entry.date || Date.now()));
  const [raw, setRaw] = useState(entry.values?.poids != null ? fmtKg(entry.values.poids) : '');
  const rest = { ...entry.values }; delete rest.poids;
  const ok = async () => {
    const { values, bad } = cleanMeasures({ poids: raw });
    if (bad.length || values.poids == null) return toast('Poids invalide.');
    await save('measures', { ...entry, id: entry.id || uid(), date: fromDay(day), values: { ...entry.values, poids: values.poids } });
    onClose();
  };
  const del = async () => {
    if (!confirm('Supprimer cette pesée ?')) return;
    // Un ancien relevé avec d'autres mesures les garde : seul le poids est retiré.
    Object.keys(rest).length ? await save('measures', { ...entry, values: rest }) : await remove('measures', entry);
    onClose();
  };
  return (
    <Sheet title={entry.id ? 'Modifier la pesée' : 'Nouvelle pesée'} onClose={onClose}>
      <label>Date<input type="date" value={day} max={toDay(Date.now())} onChange={e => e.target.value && setDay(e.target.value)} /></label>
      <label>Poids (kg)<input inputmode="decimal" value={raw} onInput={e => setRaw(e.target.value)} /></label>
      <button class="btn wide" onClick={ok}>Enregistrer</button>
      {entry.id && <button class="btn ghost danger wide" onClick={del}>Supprimer</button>}
    </Sheet>
  );
}

// ——— Photos (jamais synchronisées : elles restent dans ce téléphone)
// Réencodage en JPEG : réduit à 1600 px, vise ~300 Ko et supprime les métadonnées (position GPS, appareil…).
async function compress(file) {
  if (!file.type.startsWith('image/') || file.size > 50e6) throw new Error('Ce fichier n’est pas une photo utilisable.');
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw new Error('Photo illisible (format non pris en charge).'); }
  const { w, h } = fitSize(bmp.width, bmp.height, 1600);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d').drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  for (const q of [0.82, 0.72, 0.62, 0.5]) {
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', q));
    if (blob && (blob.size <= 300e3 || q === 0.5)) return { blob, w, h };
  }
  throw new Error('Compression impossible.');
}

function Img({ p, ...rest }) {
  const [url, setUrl] = useState(null);
  useEffect(() => { const u = URL.createObjectURL(p.blob); setUrl(u); return () => URL.revokeObjectURL(u); }, [p.id]);
  return url && <img src={url} alt={`Photo ${p.pose} du ${dateFr(p.date)}`} {...rest} />;
}

function Photos() {
  // shortcut: toutes les photos (blobs ~300 Ko) chargées d'un coup ; passer à des vignettes si la galerie dépasse ~200 photos.
  const photos = useLive(() => db.photos.orderBy('date').reverse().toArray(), [], []);
  const [pose, setPose] = useState('face'), [day, setDay] = useState(toDay(Date.now()));
  const [open, setOpen] = useState(null), [cmp, setCmp] = useState(false), [busy, setBusy] = useState(false), [used, setUsed] = useState(null);
  const list = photos.filter(p => p.pose === pose);
  useEffect(() => { navigator.storage?.estimate?.().then(e => setUsed(e.usage)); }, [photos.length]);

  const add = async e => {
    const files = [...e.target.files];
    e.target.value = '';
    setBusy(true);
    try {
      for (const f of files) {
        const { blob, w, h } = await compress(f);
        await db.photos.put({ id: uid(), date: fromDay(day), pose, blob, w, h, updatedAt: Date.now() });
      }
      if (files.length) toast(files.length > 1 ? `${files.length} photos ajoutées` : 'Photo ajoutée');
    } catch (err) { toast(err.message); }
    setBusy(false);
  };

  const exportAll = async () => {
    const files = photos.map((p, i) => new File([p.blob], `fonte-${p.pose}-${toDay(p.date)}-${i + 1}.jpg`, { type: 'image/jpeg' }));
    if (navigator.canShare?.({ files })) { try { return await navigator.share({ files }); } catch (e) { if (e.name === 'AbortError') return; } }
    for (const f of files) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
  };

  return (
    <section class="card">
      <h3>Photos de progression</h3>
      <Chips items={POSES} value={pose} onChange={setPose} />
      <div class="row2">
        <label class="inline-date">Date<input type="date" value={day} max={toDay(Date.now())} onChange={e => e.target.value && setDay(e.target.value)} /></label>
        <label class={'btn file-btn' + (busy ? ' busy' : '')}>{busy ? 'Compression…' : '+ Photo'}<input type="file" accept="image/*" multiple disabled={busy} onChange={add} /></label>
      </div>
      {list.length > 0
        ? <div class="photos">{list.map(p => <button onClick={() => setOpen(p)}><Img p={p} loading="lazy" /><small>{new Date(p.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: '2-digit' })}</small></button>)}</div>
        : <p class="muted small">Aucune photo de {POSES.find(x => x[0] === pose)[1].toLowerCase()}. Même lumière, même distance, même tenue : la comparaison sera plus parlante.</p>}
      {list.length > 1 && <button class="btn ghost wide" onClick={() => setCmp(true)}>Comparer deux photos</button>}
      <p class="muted small">Les photos restent uniquement sur ce téléphone : jamais synchronisées, ni dans la sauvegarde JSON, ni envoyées au Dashboard. Leurs métadonnées (position GPS…) sont supprimées.
        {used != null && ` Espace utilisé par Stratos : ${fmtKg(Math.round(used / 1e5) / 10)} Mo.`}</p>
      {photos.length > 0 && <button class="btn ghost wide" onClick={exportAll}>Exporter mes photos ({photos.length})</button>}

      {open && (
        <Sheet title={`${POSES.find(x => x[0] === open.pose)[1]} · ${dateFr(open.date)}`} onClose={() => setOpen(null)} full>
          <Img p={open} class="photo-big" />
          {/* Suppression réelle (pas douce) : photo privée, jamais synchronisée. */}
          <button class="btn ghost danger wide" onClick={async () => { if (confirm('Supprimer définitivement cette photo ?')) { await db.photos.delete(open.id); setOpen(null); } }}>Supprimer la photo</button>
        </Sheet>
      )}
      {cmp && <Compare list={list} onClose={() => setCmp(false)} />}
    </section>
  );
}

// Comparaison : la photo récente glisse par-dessus l'ancienne (curseur), ou les deux côte à côte.
function Compare({ list, onClose }) {
  const [a, setA] = useState(list.at(-1).id), [b, setB] = useState(list[0].id);
  const [mode, setMode] = useState('glisser'), [pos, setPos] = useState(50);
  const pa = list.find(p => p.id === a), pb = list.find(p => p.id === b);
  const days = Math.round(Math.abs(pb.date - pa.date) / 864e5);
  const opt = p => <option value={p.id}>{dateFr(p.date)}</option>;
  return (
    <Sheet title="Comparer" onClose={onClose} full>
      <div class="row2">
        <label>Avant<select value={a} onChange={e => setA(e.target.value)}>{list.map(opt)}</select></label>
        <label>Après<select value={b} onChange={e => setB(e.target.value)}>{list.map(opt)}</select></label>
      </div>
      <Chips items={[['glisser', 'Glisser'], ['cote', 'Côte à côte']]} value={mode} onChange={setMode} />
      <p class="muted small center">{days} jour{days > 1 ? 's' : ''} d’écart</p>
      {mode === 'cote'
        ? <div class="row2"><Img p={pa} class="photo-big" /><Img p={pb} class="photo-big" /></div>
        : (
          <>
            <div class="slide" style={{ aspectRatio: `${pa.w} / ${pa.h}` }}>
              <Img p={pa} />
              <Img p={pb} style={{ clipPath: `inset(0 0 0 ${pos}%)` }} />
              <i style={{ left: pos + '%' }} />
              <span class="slide-l">Avant</span><span class="slide-r">Après</span>
            </div>
            <input type="range" min="0" max="100" value={pos} onInput={e => setPos(Number(e.target.value))} aria-label="Curseur avant / après" />
          </>
        )}
    </Sheet>
  );
}
