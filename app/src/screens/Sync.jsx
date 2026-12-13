import { useEffect, useState } from 'preact/hooks';
import { kvSet, useLive, db } from '../db.js';
import { api, serverUrl, syncNow } from '../sync.js';
import { Sheet, toast, dateFr } from '../ui.jsx';

const ago = t => {
  if (!t) return 'jamais';
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? 'à l’instant' : m < 60 ? `il y a ${m} min` : dateFr(t) + ' ' + new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
};
const deviceName = () => (/iPhone/.test(navigator.userAgent) ? 'iPhone' : /iPad/.test(navigator.userAgent) ? 'iPad' : 'Navigateur');
const copy = async t => { try { await navigator.clipboard.writeText(t); toast('Copié'); } catch { prompt('Copie :', t); } };

export function SyncCards() {
  const s = useLive(async () => (await db.kv.get('sync'))?.v ?? null, [], null);
  return s?.token ? <><SyncOn s={s} /><DashboardKeys s={s} /><DashboardKeys s={s} scope="poids" /></> : <SyncSetup />;
}

// Premier branchement : adresse du serveur, puis « premier appareil » ou code d'association.
function SyncSetup() {
  const [url, setUrl] = useState(''), [status, setStatus] = useState(null), [code, setCode] = useState(''), [busy, setBusy] = useState(false);
  const run = async fn => { setBusy(true); try { await fn(); } catch (e) { toast(e.message); } setBusy(false); };
  const check = () => run(async () => {
    const u = serverUrl(url);
    if (!u) throw new Error('Adresse invalide : elle doit commencer par https://');
    setStatus({ url: u, ...(await api(u, '/v1/status')) });
  });
  const connect = (path, body) => run(async () => {
    const d = await api(status.url, path, { method: 'POST', body: { ...body, name: deviceName() } });
    await kvSet('sync', { url: status.url, token: d.token, deviceId: d.deviceId, cursor: 0, pushed: 0 });
    await syncNow();
    toast('Synchro activée');
  });
  return (
    <section class="card">
      <h3>Synchronisation</h3>
      <p class="muted small">Optionnelle. Copie tes séances, routines, exercices perso et mensurations sur ton propre serveur Cloudflare (gratuit) : sauvegarde, plusieurs appareils et lecture par le Dashboard. Les photos ne partent jamais.</p>
      {!status && (
        <>
          <label>Adresse du serveur<input value={url} onInput={e => setUrl(e.target.value)} placeholder="https://fonte-sync….workers.dev" autocomplete="off" /></label>
          <button class="btn ghost wide" disabled={busy || !url.trim()} onClick={check}>Vérifier</button>
        </>
      )}
      {status && !status.initialized && <button class="btn wide" disabled={busy} onClick={() => connect('/v1/init', {})}>Activer : premier appareil</button>}
      {status?.initialized && (
        <>
          <p class="muted small">Ce serveur est déjà utilisé. Sur ton autre appareil : Réglages › Associer un appareil, puis saisis le code ici.</p>
          <label>Code d’association<input value={code} onInput={e => setCode(e.target.value)} placeholder="ABCD-EFGH" autocomplete="off" autocapitalize="characters" /></label>
          <button class="btn wide" disabled={busy || code.replace(/[^a-z0-9]/gi, '').length !== 8} onClick={() => connect('/v1/claim', { code })}>Associer cet appareil</button>
        </>
      )}
    </section>
  );
}

function SyncOn({ s }) {
  const [busy, setBusy] = useState(false), [pair, setPair] = useState(null), [devices, setDevices] = useState(null);
  const call = (path, opt) => api(s.url, path, { token: s.token, ...opt });
  const now = async () => { setBusy(true); try { await syncNow(); toast('Synchronisé'); } catch (e) { toast(e.message); } setBusy(false); };
  const loadDevices = () => call('/v1/devices').then(setDevices).catch(e => toast(e.message));
  useEffect(() => { loadDevices(); }, []);
  const revoke = async d => {
    if (!confirm(`Retirer l’accès de « ${d.name} » ? Il ne pourra plus synchroniser.`)) return;
    await call('/v1/devices/' + d.id, { method: 'DELETE' }).catch(e => toast(e.message));
    if (d.id === s.deviceId) return kvSet('sync', null);
    loadDevices();
  };
  return (
    <section class="card">
      <h3>Synchronisation</h3>
      <p class="small">Dernière synchro : <b>{ago(s.at)}</b>{s.error && <span class="warn"> · {s.error}</span>}</p>
      <button class="btn wide" disabled={busy} onClick={now}>{busy ? 'Synchro…' : 'Synchroniser maintenant'}</button>
      <button class="btn ghost wide" onClick={() => call('/v1/pair', { method: 'POST' }).then(setPair).catch(e => toast(e.message))}>Associer un autre appareil</button>
      {devices && (
        <div>
          {devices.devices.map(d => (
            <div class="hist-line"><span>{d.name}{d.id === devices.me && <span class="tag">cet appareil</span>}</span><small class="muted">{ago(d.lastSeen)}</small>
              <button class="btn ghost small danger" onClick={() => revoke(d)}>Retirer</button></div>
          ))}
        </div>
      )}
      <p class="muted small">Serveur : {s.url.replace(/^https:\/\//, '')}. Les photos restent sur ce téléphone.</p>
      {pair && (
        <Sheet title="Associer un appareil" onClose={() => setPair(null)}>
          <p>Sur l’autre appareil : Réglages › Synchronisation, adresse <b>{s.url}</b>, puis ce code :</p>
          <p class="pair-code">{pair.code.slice(0, 4)}-{pair.code.slice(4)}</p>
          <p class="muted small center">Valable 10 minutes, une seule fois.</p>
          <button class="btn ghost wide" onClick={() => copy(s.url)}>Copier l’adresse</button>
        </Sheet>
      )}
    </section>
  );
}

// Clés : Dashboard (lecture seule) ou « poids » (envoi du poids depuis Santé par un Raccourci, écriture seule).
// Affichées une seule fois, révocables.
function DashboardKeys({ s, scope = 'read' }) {
  const health = scope === 'poids';
  const [keys, setKeys] = useState(null), [fresh, setFresh] = useState(null);
  const call = (path, opt) => api(s.url, path, { token: s.token, ...opt });
  const load = () => call('/v1/keys').then(d => setKeys(d.keys.filter(k => (k.scope || 'read') === scope))).catch(e => toast(e.message));
  useEffect(() => { load(); }, []);
  const create = async () => {
    const name = prompt('Nom de la clé', health ? 'Raccourci Santé' : 'Dashboard');
    if (name == null) return;
    try { setFresh(await call('/v1/keys', { method: 'POST', body: { name, scope } })); load(); } catch (e) { toast(e.message); }
  };
  const test = async () => {
    if (health) return toast('Le test se fait depuis le Raccourci : lance-le une fois, la pesée apparaît dans Progrès › Corps.');
    try { await api(s.url, '/v1/api/ping', { token: fresh.key }); const d = await api(s.url, '/v1/api/workouts?limit=1', { token: fresh.key }); toast(`Clé valide : ${d.count} séance(s) lisible(s).`); }
    catch (e) { toast(e.message); }
  };
  return (
    <section class="card">
      <h3>{health ? 'Poids depuis Santé' : 'Accès Dashboard'}</h3>
      {health
        ? <p class="muted small">Un Raccourci iPhone lit ton dernier poids dans Santé et l’envoie à ton serveur avec une clé qui ne peut rien lire. Gratuit, sans appli en plus.</p>
        : <p class="muted small">Une clé permet à ton Dashboard de lire tes séances et mensurations. Lecture seule, jamais les photos. Limitée à 60 appels par minute.</p>}
      {keys?.map(k => (
        <div class="hist-line"><span>{k.name}</span><small class="muted">utilisée {ago(k.lastUsed)}</small>
          <button class="btn ghost small danger" onClick={async () => { if (confirm(`Révoquer « ${k.name} » ? Elle ne pourra plus accéder à ton serveur.`)) { await call('/v1/keys/' + k.id, { method: 'DELETE' }); load(); } }}>Révoquer</button></div>
      ))}
      <button class="btn ghost wide" onClick={create}>Créer une clé</button>
      {fresh && (
        <Sheet title="Nouvelle clé" onClose={() => setFresh(null)}>
          <p class="small">Copie-la maintenant : elle ne sera plus jamais affichée (le serveur n’en garde qu’une empreinte).</p>
          <p class="key-box">{fresh.key}</p>
          <button class="btn wide" onClick={() => copy(fresh.key)}>Copier la clé</button>
          <button class="btn ghost wide" onClick={test}>Tester la clé</button>
          {health ? <ol class="small">
            <li>App Raccourcis › nouveau raccourci › action « Rechercher des échantillons de santé » : Poids, trier par date de début, le plus récent d’abord, limite 1.</li>
            <li>Action « Obtenir le contenu de l’URL » : adresse <span class="key-box">{s.url}/v1/api/weight</span> méthode POST, en-tête <b>Authorization</b> = <b>Bearer</b> suivi d’un espace et de la clé, corps JSON : <b>kg</b> = la valeur de l’échantillon (en kg), <b>date</b> = sa date de début (format ISO 8601).</li>
            <li>Onglet Automatisation › « Heure de la journée » (par exemple 9 h) › lancer ce raccourci sans confirmation.</li>
          </ol> : null}
          <p class="muted small">{health ? 'Une pesée par jour est gardée (la dernière envoyée). ' : 'À coller dans le Dashboard. '}Ne la mets jamais dans un dépôt Git ni dans un message.</p>
        </Sheet>
      )}
    </section>
  );
}
