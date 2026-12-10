// Every tuning number, colour and name in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below
// depends on the screen size. The map is an 80x30 ASCII grid per region.

export const COLS = 80;
export const ROWS = 30;
export const CELL_W = 16;
export const CELL_H = 18;
export const MAP_TOP = 88;
export const LOG_LINES = 3;

export const REGION_COUNT = 9;

// The nine regions of the pass, in order. Each has a name, a floor glyph and the
// hazard that gates its far side (null when the region is open ground).
export const REGIONS = [
  { name: 'Pine Gate', floor: ',', hazard: null },
  { name: 'Scree Slope', floor: '.', hazard: null },
  { name: "Hermit's Hollow", floor: ',', hazard: null },
  { name: 'Frozen Tarn', floor: '.', hazard: 'ice' },
  { name: 'Chasm Crossing', floor: '.', hazard: 'chasm' },
  { name: 'Dark Hollow', floor: '.', hazard: 'dark' },
  { name: 'Wraith Ridge', floor: '.', hazard: null },
  { name: 'Cursed Shrine', floor: '.', hazard: 'curse' },
  { name: 'The Summit', floor: '.', hazard: null },
];

// One quest per seed, picked by the seed's hash.
export const QUESTS = [
  { id: 'relic', verb: 'Recover the Sunken Relic', target: 'the Summit vault', region: 9 },
  { id: 'curse', verb: 'Break the Shrine Curse', target: 'the Shrine Altar', region: 8 },
  { id: 'beast', verb: 'Drive Out the Mountain Beast', target: 'the Summit den', region: 9 },
];

export const GEAR = {
  rope: { name: 'rope', glyph: 'r', text: 'cross the chasm' },
  crampons: { name: 'crampons', glyph: 'c', text: 'cross the ice' },
  torch: { name: 'torch', glyph: 't', text: 'enter the dark' },
  ward: { name: 'ward charm', glyph: 'w', text: 'face the curse' },
};

// Which gear each hazard demands, and where that gear is hidden (region index).
export const HAZARD_GEAR = { ice: 'crampons', chasm: 'rope', dark: 'torch', curse: 'ward' };
export const GEAR_REGION = { crampons: 2, rope: 3, torch: 4, ward: 6 };

export const ENEMIES = {
  crow: { glyph: 'c', name: 'mountain crow', hp: 3, dmg: 1, flies: true, fearTorch: true },
  wolf: { glyph: 'w', name: 'grey wolf', hp: 6, dmg: 2, flies: false, fearTorch: true },
  wraith: { glyph: 'W', name: 'rock wraith', hp: 8, dmg: 2, heavy: 5, flies: false, fearTorch: false },
  beast: { glyph: 'B', name: 'the mountain beast', hp: 16, dmg: 3, flies: false, fearTorch: false },
};

export const PLAYER = { hp: 20, stamina: 10, attack: 4, attackCost: 2, waitRestore: 3 };

export const PALETTE = {
  backdrop: '#0d0f14',
  panel: '#171b24',
  panelEdge: '#3a4152',
  text: '#e8e4d8',
  muted: '#9aa0ae',
  dim: '#5c6270',
  gold: '#f2c94c',
  green: '#7fd08a',
  red: '#e5534b',
  blue: '#6fb3e8',
  purple: '#c792ea',
  orange: '#f2994a',
  cyan: '#4fc3f7',
  floor: '#8a8f98',
  grass: '#6f9e5f',
  tree: '#4e7d46',
  wall: '#565d6b',
  water: '#3f7fa8',
  ice: '#a8d8e8',
  chasm: '#2a2f3a',
  pit: '#1a1d24',
  dark: '#232733',
  curse: '#b06fd8',
  player: '#ffd94d',
  enemyCrow: '#c9c9c9',
  enemyWolf: '#b0b8c8',
  enemyWraith: '#c792ea',
  enemyBeast: '#e5534b',
};

export const FONT = '"DejaVu Sans Mono", "Liberation Mono", Menlo, Consolas, monospace';
export const FONT_UI = '"DejaVu Sans Mono", "Liberation Mono", Menlo, Consolas, monospace';
