import { useState } from 'preact/hooks';

const W = 340, H = 170, L = 40, R = 10, T = 14, B = 24;
const dShort = t => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

// Courbe simple : points [{t, v}] triés par date. Toucher le graphique sélectionne le point le plus proche.
export function LineChart({ points, fmt = String, unit = '' }) {
  const [sel, setSel] = useState(null);
  if (!points.length) return <p class="muted small">Pas encore de données sur cette période.</p>;
  const vs = points.map(p => p.v), lo = Math.min(...vs), hi = Math.max(...vs);
  const pad = (hi - lo) * 0.12 || hi * 0.1 || 1, y0 = Math.max(0, lo - pad), y1 = hi + pad;
  const t0 = points[0].t, t1 = points.at(-1).t;
  const x = t => (t1 === t0 ? (L + W - R) / 2 : L + ((t - t0) / (t1 - t0)) * (W - L - R));
  const y = v => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
  const s = sel != null ? points[sel] : points.at(-1);
  const pick = e => {
    const r = e.currentTarget.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * W;
    let best = 0;
    points.forEach((p, i) => { if (Math.abs(x(p.t) - px) < Math.abs(x(points[best].t) - px)) best = i; });
    setSel(best);
  };
  return (
    <div class="chart">
      <div class="chart-val"><b>{fmt(s.v)}{unit && ' ' + unit}</b> <span class="muted small">{dShort(s.t)}</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} onClick={pick} role="img" aria-label={`Évolution : de ${fmt(points[0].v)} à ${fmt(points.at(-1).v)} ${unit}`}>
        {[y0, (y0 + y1) / 2, y1].map(v => (
          <g>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} class="grid" />
            <text x={L - 6} y={y(v) + 4} text-anchor="end" class="axis">{fmt(Math.round(v * 10) / 10)}</text>
          </g>
        ))}
        <text x={L} y={H - 6} class="axis">{dShort(t0)}</text>
        {t1 !== t0 && <text x={W - R} y={H - 6} text-anchor="end" class="axis">{dShort(t1)}</text>}
        <path d={path} class="line" />
        {points.map((p, i) => <circle cx={x(p.t)} cy={y(p.v)} r={(sel ?? points.length - 1) === i ? 5 : 3} class={'pt' + ((sel ?? points.length - 1) === i ? ' on' : '')} />)}
      </svg>
    </div>
  );
}

export const PERIODS = [['1m', '1 mois', 31], ['3m', '3 mois', 92], ['6m', '6 mois', 183], ['1a', '1 an', 366], ['tout', 'Tout', 0]];
export const sinceOf = key => { const d = PERIODS.find(p => p[0] === key)[2]; return d ? Date.now() - d * 864e5 : 0; };

export const Chips = ({ items, value, onChange }) => (
  <div class="chips seg">{items.map(([k, label]) => <button type="button" class={'chip' + (value === k ? ' on' : '')} onClick={() => onChange(k)}>{label}</button>)}</div>
);

// Barres : points [{t, v}] (semaines ou mois). Toucher une barre affiche sa valeur.
export function BarChart({ points, fmt = String, unit = '', month = false }) {
  const [sel, setSel] = useState(null);
  if (!points.length || points.every(p => !p.v)) return <p class="muted small">Pas encore de données sur cette période.</p>;
  const hi = Math.max(...points.map(p => p.v)) || 1, n = points.length, bw = (W - L - R) / n;
  const y = v => T + (1 - v / hi) * (H - T - B);
  const s = points[sel ?? n - 1];
  const label = t => (month ? new Date(t).toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' }) : dShort(t));
  const pick = e => { const r = e.currentTarget.getBoundingClientRect(); setSel(Math.min(n - 1, Math.max(0, Math.floor((((e.clientX - r.left) / r.width) * W - L) / bw)))); };
  return (
    <div class="chart">
      <div class="chart-val"><b>{fmt(s.v)}{unit && ' ' + unit}</b> <span class="muted small">{month ? label(s.t) : 'semaine du ' + dShort(s.t)}</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} onClick={pick} role="img" aria-label={`${n} ${month ? 'mois' : 'semaines'}, maximum ${fmt(hi)} ${unit}`}>
        {[0, hi / 2, hi].map(v => <g><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} class="grid" /><text x={L - 6} y={y(v) + 4} text-anchor="end" class="axis">{fmt(v)}</text></g>)}
        {points.map((p, i) => p.v > 0 && <rect x={L + i * bw + bw * 0.15} y={y(p.v)} width={Math.max(1, bw * 0.7)} height={H - B - y(p.v)} rx={Math.min(3, bw / 3)} class={'bar' + ((sel ?? n - 1) === i ? ' on' : '')} />)}
        <text x={L} y={H - 6} class="axis">{label(points[0].t)}</text>
        <text x={W - R} y={H - 6} text-anchor="end" class="axis">{label(points[n - 1].t)}</text>
      </svg>
    </div>
  );
}
