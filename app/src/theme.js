// Apparence : préférence de cet appareil seulement (localStorage, lu avant le premier affichage → pas de flash).
export const THEMES = [
  ['braise', 'Braise', 'Graphite et orange, le style d’origine'],
  ['kiwi', 'Kiwi', 'Noir profond, vert kiwi, cartes arrondies'],
  ['taverne', 'Taverne', 'Vert profond, menthe, titres à empattements'],
  ['lecteur', 'Lecteur', 'Relief et écran LCD des années 2000'],
  ['verre', 'Verre', 'Noir profond et surfaces translucides'],
  ['console', 'Console', 'Tableau de bord et vert néon'],
  ['altitude', 'Altitude', 'Très arrondi, citron vert et glacier'],
  ['points', 'Points', 'Noir et blanc, matrice de points'],
  ['pixel', 'Pixel', 'Bords épais, ombres franches, rétro']
];
export const MODES = [['auto', 'Auto'], ['jour', 'Jour'], ['nuit', 'Nuit']];
export const DENSITIES = [['compact', 'Compact'], ['normal', 'Normal']];

const KEY = 'fonte-look';
const dark = matchMedia('(prefers-color-scheme: dark)');

export function getLook() {
  let l = {};
  try { l = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  return {
    theme: THEMES.some(t => t[0] === l.theme) ? l.theme : 'braise',
    mode: MODES.some(m => m[0] === l.mode) ? l.mode : 'auto',
    density: l.density === 'normal' ? 'normal' : 'compact'
  };
}
export const resolvedMode = mode => (mode === 'auto' ? (dark.matches ? 'nuit' : 'jour') : mode);

export function applyLook(look = getLook()) {
  const h = document.documentElement;
  h.dataset.theme = look.theme;
  h.dataset.mode = resolvedMode(look.mode);
  h.dataset.density = look.density;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(h).getPropertyValue('--bg').trim());
}
export function setLook(look) {
  localStorage.setItem(KEY, JSON.stringify(look));
  applyLook(look);
}
dark.addEventListener('change', () => applyLook());
