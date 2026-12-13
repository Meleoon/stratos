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
import { ImportSheet } from './screens/Share.jsx';
import { codeFrom } from './share.js';
import { autoSync } from './sync.js';

// Réglages : ouverts depuis l'icône de l'écran Séance (5 onglets au plus sur un téléphone).
const TABS = [['seance', 'Séance', 'barbell'], ['programme', 'Programme', 'calendar'], ['historique', 'Historique', 'clock'], ['progres', 'Progrès', 'chart'], ['exercices', 'Exercices', 'list']];

export function App() {
  const [tab, setTab] = useState('seance');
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
    setTab('seance');
  };
  const finished = async rec => { await db.kv.delete('active'); setActive(null); if (rec) { setSummary(rec); autoSync(); } };

  if (active === undefined) return null;
  return (
    <>
      <main class={'main' + (active && tab === 'seance' ? ' in-workout' : '')}>
        {tab === 'seance' && (active ? <Workout w={active} update={update} onFinished={finished} /> : <Routines onStart={start} onSettings={() => setTab('reglages')} />)}
        {tab === 'programme' && <Program onStart={start} />}
        {tab === 'historique' && <History onStart={start} />}
        {tab === 'exercices' && <div class="page"><h2>Exercices</h2><ExerciseList /></div>}
        {tab === 'progres' && <Progress onStart={start} />}
        {tab === 'reglages' && <Settings onBack={() => setTab('seance')} />}
      </main>
      <nav class="tabs">
        {TABS.map(([id, label, icon]) => (
          <button class={'tab' + (tab === id ? ' on' : '')} onClick={() => setTab(id)} aria-current={tab === id}>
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
