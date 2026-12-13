import { useEffect, useState } from 'preact/hooks';
import { kvGet, kvSet, db, getSettings } from './db.js';
import { Icon, Toasts } from './ui.jsx';
import { Workout, makeWorkout } from './screens/Workout.jsx';
import { Routines } from './screens/Routines.jsx';
import { History, WorkoutDetail } from './screens/History.jsx';
import { ExerciseList } from './screens/Exercises.jsx';
import { Settings } from './screens/Settings.jsx';
import { Progress } from './screens/Progress.jsx';
import { Program } from './screens/Program.jsx';
import { Home } from './screens/Home.jsx';
import { ImportSheet } from './screens/Share.jsx';
import { codeFrom } from './share.js';
import { autoSync } from './sync.js';

// Réglages : ouverts depuis l'Accueil. Onglet Séance : séance en cours, sinon séance libre et routines.
const TABS = [['accueil', 'Accueil', 'home'], ['seance', 'Séance', 'play'], ['programme', 'Programme', 'calendar'], ['historique', 'Historique', 'clock'], ['progres', 'Progrès', 'chart'], ['exercices', 'Exercices', 'list']];

export function App() {
  const [tab, setTab] = useState('accueil'), [sub, setSub] = useState(null);
  const go = (t, s = null) => { setTab(t); setSub(s); scrollTo(0, 0); };
  const [active, setActive] = useState(undefined); // undefined = chargement
  const [summary, setSummary] = useState(null);
  // Lien de partage ouvert (…#r=…) : on garde le code et on nettoie l'adresse.
  const [incoming, setIncoming] = useState(() => codeFrom(location.hash));
  useEffect(() => { if (incoming) history.replaceState(null, '', location.pathname + location.search); }, []);

  useEffect(() => { kvGet('active', null).then(setActive); }, []);
  // Synchro : au démarrage, au retour dans l'appli et toutes les 5 minutes (sans effet si elle n'est pas activée).
  useEffect(() => {
    autoSync();
    const vis = () => document.visibilityState === 'visible' && autoSync();
    document.addEventListener('visibilitychange', vis);
    const t = setInterval(vis, 5 * 60000);
    return () => { document.removeEventListener('visibilitychange', vis); clearInterval(t); };
  }, []);

  // Chaque modification de la séance en cours est écrite tout de suite (rien ne se perd si l'appli est fermée).
  const update = w => { setActive(w); kvSet('active', w); };
  const start = async routine => {
    if (active && !confirm('Une séance est déjà en cours. La remplacer ?')) return;
    update(await makeWorkout(routine, await getSettings()));
    setTab('seance'); scrollTo(0, 0);
  };
  const finished = async rec => { await db.kv.delete('active'); setActive(null); if (rec) { setSummary(rec); autoSync(); } };

  if (active === undefined) return null;
  return (
    <>
      <main class={'main' + (active && tab === 'seance' ? ' in-workout' : '')}>
        {tab === 'accueil' && <>{active && <button class="card resume" onClick={() => go('seance')}><Icon n="play" /><span><b>Séance en cours</b><small class="muted">{active.name || 'Séance libre'} · reprendre</small></span></button>}<Home onStart={start} go={go} /></>}
        {tab === 'seance' && (active ? <Workout w={active} update={update} onFinished={finished} /> : <Routines onStart={start} />)}
        {tab === 'programme' && <Program onStart={start} />}
        {tab === 'historique' && <History onStart={start} />}
        {tab === 'exercices' && <div class="page"><h2>Exercices</h2><ExerciseList /></div>}
        {tab === 'progres' && <Progress key={sub} initial={sub} onStart={start} />}
        {tab === 'reglages' && <Settings onBack={() => go('accueil')} />}
      </main>
      <nav class="tabs">
        {TABS.map(([id, label, icon]) => (
          <button class={'tab' + (tab === id ? ' on' : '')} onClick={() => go(id)} aria-current={tab === id}>
            <Icon n={icon} /><span>{label}</span>{id === 'seance' && active && <i class="dot" />}
          </button>
        ))}
      </nav>
      {summary && <WorkoutDetail w={summary} title="Séance enregistrée 💪" onClose={() => setSummary(null)} />}
      {incoming && <ImportSheet code={incoming} onClose={() => setIncoming('')} />}
      <Toasts />
    </>
  );
}
