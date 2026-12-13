// Schémas originaux : un personnage vu de profil, dessiné à partir de ses articulations, animé entre deux positions
// (début → fin du mouvement) ou figé pour les figures statiques. Aucune image externe : quelques Ko, hors ligne.
// Articulations : H tête, S épaule, E coude, W poignet, P hanche, K genou, A cheville. Repère 100 × 100, sol à y = 95.
const P = (H, S, E, W, Pp, K, A) => ({ H, S, E, W, P: Pp, K, A });

export const POSES = {
  squat: { props: ['floor'], bar: 'S', frames: [
    P([50, 16], [50, 26], [43, 32], [47, 25], [50, 55], [50, 75], [50, 95]),
    P([56, 37], [53, 46], [45, 52], [49, 45], [37, 70], [57, 73], [50, 95])] },
  bench: { props: ['floor', 'bench'], bar: 'W', frames: [
    P([30, 67], [38, 69], [38, 55], [38, 40], [66, 69], [80, 78], [84, 95]),
    P([30, 67], [38, 69], [46, 79], [40, 63], [66, 69], [80, 78], [84, 95])] },
  deadlift: { props: ['floor'], bar: 'W', frames: [
    P([62, 43], [56, 50], [56, 65], [55, 81], [40, 63], [57, 78], [50, 95]),
    P([50, 20], [50, 30], [50, 45], [50, 59], [50, 58], [50, 77], [50, 95])] },
  rdl: { props: ['floor'], bar: 'W', frames: [
    P([50, 20], [50, 30], [50, 45], [50, 59], [50, 58], [51, 77], [50, 95]),
    P([66, 43], [60, 48], [59, 61], [58, 73], [40, 58], [53, 77], [50, 95])] },
  pullup: { props: ['bar'], frames: [
    P([55, 27], [50, 32], [49, 21], [50, 10], [50, 60], [50, 77], [50, 92]),
    P([56, 6], [50, 16], [42, 20], [50, 10], [50, 46], [50, 63], [50, 80])] },
  dips: { props: ['dipbar'], frames: [
    P([52, 21], [50, 30], [50, 40], [50, 50], [50, 58], [45, 74], [50, 88]),
    P([57, 38], [53, 46], [39, 45], [50, 50], [48, 70], [43, 84], [49, 94])] },
  pushup: { props: ['floor'], frames: [
    P([23, 72], [30, 76], [30, 86], [30, 95], [60, 84], [75, 89], [90, 94]),
    P([23, 85], [31, 88], [41, 86], [30, 95], [60, 91], [75, 93], [90, 95])] },
  muscleup: { props: ['mubar'], frames: [
    P([55, 56], [50, 61], [49, 50], [50, 40], [50, 84], [52, 92], [50, 99]),
    P([52, 11], [50, 20], [50, 30], [50, 40], [50, 48], [50, 62], [50, 75])] },
  'planche-tuck': { props: ['floor'], frames: [P([40, 76], [48, 80], [52, 88], [55, 95], [66, 78], [58, 70], [68, 68])] },
  planche: { props: ['floor'], frames: [P([40, 78], [48, 80], [52, 88], [55, 95], [76, 80], [87, 80], [98, 80])] },
  'fl-tuck': { props: ['bar20'], frames: [P([38, 42], [46, 42], [48, 31], [50, 20], [64, 42], [56, 32], [66, 30])] },
  'front-lever': { props: ['bar20'], frames: [P([38, 42], [46, 42], [48, 31], [50, 20], [72, 42], [84, 42], [96, 42])] },
  handstand: { props: ['floor'], frames: [P([50, 82], [50, 75], [50, 85], [50, 95], [50, 48], [50, 30], [50, 12])] },
  'l-sit': { props: ['floor'], frames: [P([50, 66], [50, 75], [50, 85], [50, 95], [54, 89], [70, 89], [86, 89])] }
};

// Exercice de la bibliothèque → schéma.
export const FIGURE_OF = {
  squat: 'squat', 'pause-squat': 'squat', 'box-squat': 'squat', 'smith-squat': 'squat', 'air-squat': 'squat', 'front-squat': 'squat', 'goblet-squat': 'squat',
  'bench-bb': 'bench', 'smith-bench': 'bench',
  deadlift: 'deadlift', 'rack-pull': 'deadlift', rdl: 'rdl',
  pullup: 'pullup', chinup: 'pullup', 'wide-pullup': 'pullup', 'neutral-pullup': 'pullup', 'chest-to-bar': 'pullup', 'negative-pullup': 'pullup',
  dips: 'dips', 'dips-chest': 'dips', 'straight-bar-dips': 'dips',
  pushup: 'pushup', 'pushup-wide': 'pushup', 'pushup-diamond': 'pushup', 'pushup-decline': 'pushup',
  'muscle-up': 'muscleup', 'negative-muscle-up': 'muscleup',
  'planche-lean': 'planche-tuck', 'tuck-planche': 'planche-tuck', 'adv-tuck-planche': 'planche-tuck', 'straddle-planche': 'planche', 'full-planche': 'planche',
  'tuck-front-lever': 'fl-tuck', 'adv-tuck-front-lever': 'fl-tuck', 'one-leg-front-lever': 'front-lever', 'straddle-front-lever': 'front-lever', 'full-front-lever': 'front-lever', 'front-lever-raise': 'fl-tuck',
  handstand: 'handstand', 'wall-handstand': 'handstand', 'l-sit': 'l-sit', 'v-sit': 'l-sit'
};

const SEG = [['S', 'P'], ['S', 'E'], ['E', 'W'], ['P', 'K'], ['K', 'A']];
const PROPS = {
  floor: <line x1="5" y1="96" x2="95" y2="96" class="fig-prop" />,
  bench: <line x1="28" y1="73" x2="72" y2="73" class="fig-prop thick" />,
  bar: <line x1="30" y1="10" x2="70" y2="10" class="fig-prop thick" />,
  bar20: <line x1="30" y1="20" x2="70" y2="20" class="fig-prop thick" />,
  mubar: <line x1="30" y1="40" x2="70" y2="40" class="fig-prop thick" />,
  dipbar: <line x1="38" y1="51" x2="62" y2="51" class="fig-prop thick" />
};

// Valeurs d'animation : aller-retour entre les deux positions, pause à chaque extrémité.
const anim = (frames, f) => (frames.length < 2 ? null : [f(frames[0]), f(frames[0]), f(frames[1]), f(frames[1]), f(frames[0])].join(';'));

export function Figure({ id, size = 150 }) {
  const pose = POSES[FIGURE_OF[id]];
  if (!pose) return null;
  const fr = pose.frames, a = fr[0], dur = '3s', kt = '0;0.15;0.5;0.65;1';
  const A = (attr, f) => fr.length > 1 && <animate attributeName={attr} values={anim(fr, f)} keyTimes={kt} dur={dur} repeatCount="indefinite" />;
  return (
    <svg class="fig" viewBox="0 0 100 100" width={size} height={size} role="img" aria-label="Schéma du mouvement">
      {pose.props.map(p => PROPS[p])}
      {SEG.map(([u, v]) => (
        <line x1={a[u][0]} y1={a[u][1]} x2={a[v][0]} y2={a[v][1]} class="fig-limb">
          {A('x1', f => f[u][0])}{A('y1', f => f[u][1])}{A('x2', f => f[v][0])}{A('y2', f => f[v][1])}
        </line>
      ))}
      <circle cx={a.H[0]} cy={a.H[1]} r="5.5" class="fig-head">{A('cx', f => f.H[0])}{A('cy', f => f.H[1])}</circle>
      {pose.bar && <circle cx={a[pose.bar][0]} cy={a[pose.bar][1]} r="4" class="fig-plate">{A('cx', f => f[pose.bar][0])}{A('cy', f => f[pose.bar][1])}</circle>}
    </svg>
  );
}
