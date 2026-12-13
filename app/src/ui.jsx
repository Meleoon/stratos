import { useEffect, useState } from 'preact/hooks';

// Icônes maison (traits simples, 24×24).
const P = {
  barbell: 'M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  clock: 'M12 7v5l3 2M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18z',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  plus: 'M12 5v14M5 12h14',
  check: 'M5 12.5l4.5 4.5L19 7',
  dots: 'M5 12h.01M12 12h.01M19 12h.01',
  pause: 'M9 6v12M15 6v12',
  play: 'M8 5l11 7-11 7z',
  x: 'M6 6l12 12M18 6L6 18',
  folder: 'M3 7h7l2 2h9v10H3z',
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H4a3 3 0 0 0 4 4M16 6h4a3 3 0 0 1-4 4M12 13v4M8 20h8',
  back: 'M15 5l-7 7 7 7',
  chart: 'M4 20V10M10 20V4M16 20v-7M21 20H3',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
  home: 'M3 11l9-7 9 7M5 10v10h14V10',
  flame: 'M12 21c-4 0-7-3-7-7 0-4 3-6 4-10 2 2 3 4 3 6 1-1 2-2 2-4 3 2 5 5 5 8 0 4-3 7-7 7z',
  pin: 'M9 4h6l-1 6 3 3H7l3-3zM12 13v8'
};
export const Icon = ({ n, size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d={P[n]} />
  </svg>
);

export function Sheet({ title, onClose, children, full }) {
  return (
    <div class="overlay" onClick={e => e.target === e.currentTarget && onClose?.()}>
      <div class={'sheet' + (full ? ' full' : '')} role="dialog" aria-label={title}>
        <div class="sheet-head">
          <h2>{title}</h2>
          {onClose && <button class="icon-btn" onClick={onClose} aria-label="Fermer"><Icon n="x" /></button>}
        </div>
        <div class="sheet-body">{children}</div>
      </div>
    </div>
  );
}

// Menu d'actions : [{label, fn, danger}]
export const Menu = ({ title, items, onClose }) => (
  <Sheet title={title} onClose={onClose}>
    {items.filter(Boolean).map(it => (
      <button class={'menu-item' + (it.danger ? ' danger' : '')} onClick={() => { onClose(); it.fn(); }}>{it.label}</button>
    ))}
  </Sheet>
);

let pushToast = () => {};
export const toast = msg => pushToast(msg);
export function Toasts() {
  const [list, setList] = useState([]);
  pushToast = msg => {
    const id = Math.random();
    setList(l => [...l, { id, msg }]);
    setTimeout(() => setList(l => l.filter(t => t.id !== id)), 3200);
  };
  return <div class="toasts">{list.map(t => <div class="toast" key={t.id}>{t.msg}</div>)}</div>;
}

// Écran allumé tant que le composant est affiché (redemandé au retour au premier plan).
export function useWakeLock(on = true) {
  useEffect(() => {
    if (!on) return;
    let lock;
    const get = async () => { try { if (document.visibilityState === 'visible') lock = await navigator.wakeLock?.request('screen'); } catch { /* non dispo */ } };
    get();
    document.addEventListener('visibilitychange', get);
    return () => { document.removeEventListener('visibilitychange', get); lock?.release().catch(() => {}); };
  }, [on]);
}

export function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

// Son de fin de repos : Web Audio, déverrouillé au premier toucher (exigence iOS).
let ctx;
export function unlockAudio() {
  try { ctx ??= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); } catch { /* pas de son */ }
}
const tones = freqs => {
  if (!ctx) return;
  freqs.forEach((f, i) => {
    const t = i * 0.25, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
    g.gain.exponentialRampToValueAtTime(0.4, ctx.currentTime + t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.18);
    o.connect(g).connect(ctx.destination);
    o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.2);
  });
};
export function beep() {
  navigator.vibrate?.([200, 100, 200]); // ignoré sur iPhone, utile ailleurs
  tones([880, 880, 1320]);
}
// Petit arpège montant, distinct du bip de fin de repos.
export function chime() {
  navigator.vibrate?.([80, 60, 80, 60, 160]);
  tones([784, 988, 1175, 1568]);
}

export const dateFr = ts => new Date(ts).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
