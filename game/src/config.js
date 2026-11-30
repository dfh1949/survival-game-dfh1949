// Every tuning number and colour in one place. The world is a fixed 3200x2400
// forest the camera scrolls over; the renderer draws a 1280x720 logical view
// scaled to the window, so no rule below depends on the screen size.
export const VIEW = { width: 1280, height: 720 };

export const WORLD = { width: 3200, height: 2400 };

export const STEP = 1 / 60;

// One full day (dawn to dawn) lasts this many seconds of play.
export const DAY_LENGTH = 150;
// Fraction of the day that is daylight; the rest is night.
export const DAY_FRACTION = 0.55;

export const PLAYER = {
  radius: 16,
  speed: 250,
  swingRange: 88,
  swingArc: 1.9,
  swingDamage: 12,
  swingTime: 0.35,
  swingCooldown: 0.42,
  hurtInvulnerable: 0.9,
  gatherRange: 130,
  placeRange: 280,
};

export const VITALS = {
  maxHealth: 100,
  maxHunger: 100,
  hungerDrainDay: 100 / 300,
  hungerDrainNight: 100 / 170,
  starveDamage: 2.5,
  campfireHeal: 3,
  campfireHealRange: 210,
  berryHunger: 18,
  cookedHunger: 48,
  wolfBite: 9,
};

export const RESOURCE = {
  tree: { hp: 3, yield: { wood: 3 }, respawn: 25 },
  rock: { hp: 4, yield: { stone: 3 }, respawn: 30 },
  bush: { hp: 2, yield: { berries: 4 }, respawn: 20 },
  fibre: { hp: 1, yield: { fibre: 2 }, respawn: 15 },
};

export const WOLF = {
  radius: 17,
  hp: 30,
  speed: 165,
  stalkSpeed: 70,
  chaseRange: 520,
  attackRange: 36,
  attackCooldown: 1.1,
  fireFearRange: 190,
  fireBurn: 6,
  nightCapBase: 2,
  nightCapPerDay: 1,
  nightCapMax: 6,
  spawnInterval: 7,
};

export const CAMPFIRE = { lightRadius: 230, burnRange: 190, cookRange: 210 };

export const INVENTORY_SLOTS = ['wood', 'stone', 'berries', 'fibre', 'torch', 'cooked'];
export const INVENTORY_MAX = 99;

export const ITEM_INFO = {
  wood: { name: 'Wood', color: '#8a5a2b', glyph: 'W' },
  stone: { name: 'Stone', color: '#9aa0a8', glyph: 'S' },
  berries: { name: 'Berries', color: '#d9394f', glyph: 'B' },
  fibre: { name: 'Fibre', color: '#c9b458', glyph: 'F' },
  torch: { name: 'Torch', color: '#ff9d2e', glyph: 'T' },
  cooked: { name: 'Cooked food', color: '#e07b39', glyph: 'C' },
};

export const PALETTE = {
  backdrop: '#0d1420',
  skyDay: '#8ec6e8',
  skyDusk: '#e08a4e',
  skyNight: '#0b1026',
  grassDay: '#5d9b4a',
  grassNight: '#1e3a24',
  groundPatch: '#6fae57',
  dirt: '#7a5c38',
  trunk: '#6b4423',
  leafDay: '#2f7a33',
  leafNight: '#163d22',
  leafLight: '#4da34a',
  rock: '#8d9299',
  rockDark: '#6a6f76',
  berry: '#d9394f',
  fibre: '#c9b458',
  playerCloak: '#3f6fb5',
  playerHood: '#2c4f86',
  playerSkin: '#e8b98a',
  axeHandle: '#7a4a22',
  axeHead: '#c8ccd2',
  wolf: '#7d838d',
  wolfDark: '#565b64',
  wolfEye: '#ffd94d',
  fireCore: '#ffd23e',
  fireMid: '#ff7a1a',
  fireOuter: '#e8481f',
  wall: '#8a5a2b',
  wallTop: '#a9743a',
  panel: '#1c2433',
  panelEdge: '#3a4a63',
  text: '#f2f0e4',
  muted: '#aab4c4',
  health: '#e8483f',
  healthBack: '#3a1a18',
  hunger: '#f2a541',
  hungerBack: '#3a2c14',
  gold: '#f2c94c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export const BEST_KEY = 'emberwood-survive-the-night.best-days';
