import { useEffect, useRef, useState } from 'preact/hooks';
import { useLive, finishedWorkouts, useExercises, useSettings, kvSet } from '../db.js';
import { MUSCLES } from '../exercises.js';
import { globalStats, streaks, weekStart, dayKey, fmtDur, fmtKg, volumeBuckets } from '../calc.js';
import { Chips, PERIODS, sinceOf, BarChart } from '../chart.jsx';
import { Sheet, dateFr } from '../ui.jsx';
import { WorkoutDetail } from './History.jsx';
import { Body } from './Body.jsx';
import { Review } from './Review.jsx';
import { Level } from './Level.jsx';
import { Challenges } from './Challenges.jsx';
import { Skills } from './Skills.jsx';

const DAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;

export function Progress({ onStart, initial }) {
  const ws = useLive(finishedWorkouts, [], []);
  const exs = useExercises(), settings = useSettings();
  const [period, setPeriod] = useState('1m'), [view, setView] = useState(initial || 'entr');
  const [open, setOpen] = useState(null), [day, setDay] = useState(null);
  const byId = Object.fromEntries(exs.map(e => [e.id, e]));
  const n = settings.streakN;

  const since = sinceOf(period);
  const inPeriod = ws.filter(w => w.start >= since);
  const days = since ? (Date.now() - since) / 864e5 : ws.length ? (Date.now() - ws.at(-1).start) / 864e5 : 7;
  const st = globalStats(inPeriod, id => byId[id], days);
  const muscles = Object.entries(st.byMuscle).sort((a, b) => b[1] - a[1]);
  const maxM = muscles[0]?.[1] || 1;
  const reg = streaks(ws, n);
  const last12 = reg.weeks.slice(-12);

  // Plusieurs séances le même jour → liste ; une seule → détail direct.
  const openDay = list => (list.length === 1 ? setOpen(list[0]) : setDay(list));

  return (
    <div class="page">
      <h2>Progrès</h2>
      <Chips items={[['entr', 'Entraînement'], ['corps', 'Corps'], ['niveau', 'Niveau'], ['figures', 'Figures'], ['defis', 'Défis']]} value={view} onChange={setView} />
      {view === 'corps' ? <Body /> : view === 'niveau' ? <Level /> : view === 'defis' ? <Challenges /> : view === 'figures' ? <Skills /> : <>

      <section class="card">
        <h3>Régularité</h3>
        <div class="streak">
          <div><b>{reg.current}</b><small>{reg.current > 1 ? 'semaines de suite' : 'semaine de suite'}</small></div>
          <div><b>{reg.best}</b><small>meilleure série</small></div>
          <div><b>{reg.thisWeek}/{n}</b><small>cette semaine</small></div>
        </div>
        <div class="weeks" aria-label="12 dernières semaines">
          {last12.map(w => (
            <div class={'wk' + (w.n >= n ? ' ok' : '')} title={dateFr(w.t)}>
              <i style={{ height: Math.min(100, (w.n / Math.max(n, 1)) * 100) + '%' }} /><small>{w.n || ''}</small>
            </div>
          ))}
        </div>
        <label class="inline">Objectif : séances par semaine (du lundi au dimanche)
          <select value={n} onChange={e => kvSet('settings', { ...settings, streakN: Number(e.target.value) })}>
            {[1, 2, 3, 4, 5, 6, 7].map(v => <option value={v}>{v}</option>)}
          </select>
        </label>
        <p class="muted small">Une semaine compte si tu fais au moins {plural(n, 'séance')}. La semaine en cours ne casse jamais la série.</p>
      </section>

      <Chips items={PERIODS.map(([k, l]) => [k, l])} value={period} onChange={setPeriod} />
      <div class="stats">
        <div><b>{st.count}</b><small>séances</small></div>
        <div><b>{fmtKg(Math.round(st.perWeek * 10) / 10)}</b><small>par semaine</small></div>
        <div><b>{st.count ? fmtDur(st.avgDuration) : '–'}</b><small>durée moyenne</small></div>
        <div><b>{st.volume >= 10000 ? fmtKg(Math.round(st.volume / 100) / 10) + ' t' : fmtKg(st.volume)}</b><small>{st.volume >= 10000 ? 'soulevées' : 'kg soulevés'}</small></div>
        <div><b>{st.sets}</b><small>séries</small></div>
      </div>

      <section class="card">
        <h3>Séries par muscle</h3>
        {!muscles.length && <p class="muted small">Aucune série sur cette période.</p>}
        {muscles.map(([m, v]) => (
          <div class="mbar">
            <span>{MUSCLES[m]?.label || m}</span>
            <span class="mbar-track"><i style={{ width: (v / maxM) * 100 + '%' }} /></span>
            <b>{fmtKg(Math.round(v * 10) / 10)}</b>
          </div>
        ))}
        {muscles.length > 0 && <p class="muted small">Muscle principal = 1 série, muscle secondaire = ½ série. Échauffements exclus.</p>}
      </section>

      <VolumeCard ws={ws} byId={byId} />
      <Review ws={ws} byId={byId} />
      <MonthCalendar ws={ws} onDay={openDay} />
      <YearMap ws={ws} />

      </>}
      {day && (
        <Sheet title={dateFr(day[0].start)} onClose={() => setDay(null)}>
          {day.map(w => <button class="card hist" onClick={() => { setDay(null); setOpen(w); }}><b>{w.name}</b></button>)}
        </Sheet>
      )}
      {open && <WorkoutDetail w={open} all={ws} onStart={onStart} onClose={() => setOpen(null)} />}
    </div>
  );
}

export function MonthCalendar({ ws, onDay }) {
  const [m, setM] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).getTime(); });
  const first = new Date(m), y = first.getFullYear(), mo = first.getMonth();
  const nDays = new Date(y, mo + 1, 0).getDate(), lead = (first.getDay() + 6) % 7;
  const byDay = {};
  for (const w of ws) (byDay[dayKey(w.start)] ||= []).push(w);
  const count = ws.filter(w => { const d = new Date(w.start); return d.getFullYear() === y && d.getMonth() === mo; }).length;
  const today = dayKey(Date.now());
  return (
    <section class="card">
      <div class="cal-head">
        <button class="icon-btn" onClick={() => setM(new Date(y, mo - 1, 1).getTime())} aria-label="Mois précédent">‹</button>
        <h3><span class="cap">{first.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</span> <small class="muted">· {plural(count, 'séance')}</small></h3>
        <button class="icon-btn" onClick={() => setM(new Date(y, mo + 1, 1).getTime())} aria-label="Mois suivant">›</button>
      </div>
      <div class="cal">
        {DAYS.map(d => <span class="cal-dow">{d}</span>)}
        {Array.from({ length: lead }, () => <span />)}
        {Array.from({ length: nDays }, (_, i) => {
          const k = `${y}-${mo + 1}-${i + 1}`, list = byDay[k];
          return list
            ? <button class={'cal-day on' + (k === today ? ' today' : '')} onClick={() => onDay(list)} aria-label={`${i + 1} : ${plural(list.length, 'séance')}`}>{i + 1}</button>
            : <span class={'cal-day' + (k === today ? ' today' : '')}>{i + 1}</span>;
        })}
      </div>
    </section>
  );
}

// Carte annuelle : une case par jour, colonnes = semaines (lundi en haut).
function YearMap({ ws }) {
  const [y, setY] = useState(new Date().getFullYear());
  const counts = {};
  for (const w of ws) { const k = dayKey(w.start); counts[k] = (counts[k] || 0) + 1; }
  const start = weekStart(new Date(y, 0, 1).getTime()), end = new Date(y, 11, 31).getTime();
  const cells = [];
  for (let d = new Date(start), i = 0; d.getTime() <= end; d.setDate(d.getDate() + 1), i++) {
    if (d.getFullYear() === y) cells.push({ x: Math.floor(i / 7), y: i % 7, n: counts[dayKey(d.getTime())] || 0, m: d.getMonth(), d: d.getDate() });
  }
  const total = ws.filter(w => new Date(w.start).getFullYear() === y).length;
  const activeDays = cells.filter(c => c.n).length;
  const box = useRef();
  // Ouvre sur les derniers mois (à droite) : c'est là que se trouvent les séances récentes.
  useEffect(() => { box.current.scrollLeft = box.current.scrollWidth; }, [y]);
  const C = 11, G = 2, W = 53 * (C + G) + 20, H = 7 * (C + G) + 16;
  return (
    <section class="card">
      <div class="cal-head">
        <button class="icon-btn" onClick={() => setY(y - 1)} aria-label="Année précédente">‹</button>
        <h3>{y} <small class="muted">· {plural(total, 'séance')} · {plural(activeDays, 'jour')} actif{activeDays > 1 ? 's' : ''}</small></h3>
        <button class="icon-btn" onClick={() => setY(y + 1)} aria-label="Année suivante">›</button>
      </div>
      <div class="ymap" ref={box}>
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={`${total} séances en ${y}`}>
          {cells.filter(c => c.d === 1).map(c => <text x={20 + c.x * (C + G)} y="9" class="axis">{new Date(y, c.m, 1).toLocaleDateString('fr-FR', { month: 'short' })}</text>)}
          {['L', 'M', 'V'].map((l, i) => <text x="0" y={16 + [0, 2, 4][i] * (C + G) + 9} class="axis">{l}</text>)}
          {cells.map(c => <rect x={20 + c.x * (C + G)} y={16 + c.y * (C + G)} width={C} height={C} rx="2" class={'hm' + Math.min(c.n, 2)} />)}
        </svg>
      </div>
    </section>
  );
}

// Volume total ou répétitions : 3 mois et 1 an par semaine, tout l'historique par mois ; filtre global, groupe ou exercice.
const VPERIODS = [['3m', '3 mois', 92], ['1a', 'L’année', 366], ['tout', 'Tout', 0]];
function VolumeCard({ ws, byId }) {
  const [period, setPeriod] = useState('3m'), [metric, setMetric] = useState('volume'), [filter, setFilter] = useState('');
  const days = VPERIODS.find(p => p[0] === period)[2], month = period === 'tout';
  const used = [...new Set(ws.flatMap(w => w.exercises.map(e => e.exId)))].filter(id => byId[id]).sort((a, b) => byId[a].name.localeCompare(byId[b].name, 'fr'));
  const groups = [...new Set(Object.values(MUSCLES).map(m => m.group))];
  const keep = !filter ? null : filter.startsWith('g:') ? id => MUSCLES[byId[id]?.muscle]?.group === filter.slice(2) : id => id === filter;
  const pts = volumeBuckets(ws, { since: days ? Date.now() - days * 864e5 : 0, metric, month, keep });
  const total = pts.reduce((a, p) => a + p.v, 0);
  const fmt = v => (metric === 'volume' && v >= 10000 ? fmtKg(Math.round(v / 100) / 10) + ' t' : fmtKg(Math.round(v)));
  return (
    <section class="card">
      <div class="routine-top"><h3>{metric === 'volume' ? 'Volume' : 'Répétitions'}</h3><Chips items={[['volume', 'Volume'], ['reps', 'Reps']]} value={metric} onChange={setMetric} /></div>
      <Chips items={VPERIODS.map(([k, l]) => [k, l])} value={period} onChange={setPeriod} />
      <select aria-label="Filtre" value={filter} onChange={e => setFilter(e.target.value)}>
        <option value="">Tous les exercices</option>
        <optgroup label="Groupes musculaires">{groups.map(g => <option value={'g:' + g}>{g}</option>)}</optgroup>
        <optgroup label="Exercices">{used.map(id => <option value={id}>{byId[id].name}</option>)}</optgroup>
      </select>
      <BarChart points={pts} fmt={fmt} unit={metric === 'volume' && !(Math.max(...pts.map(p => p.v)) >= 10000) ? 'kg' : ''} month={month} />
      <p class="muted small">Total : {fmt(total)}{metric === 'volume' ? (total >= 10000 ? '' : ' kg') : ' reps'} · par {month ? 'mois' : 'semaine'}, échauffements exclus{metric === 'volume' ? ', poids du corps non compté (seul le lest l’est)' : ''}.</p>
    </section>
  );
}
