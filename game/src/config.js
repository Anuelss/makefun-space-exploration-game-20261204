// Starlight Salvage — tuning constants. One place for every number the rules use,
// so balancing the game never means hunting through the world or renderer.
export const WORLD_W = 3400;
export const WORLD_H = 2400;

export const STEP = 1 / 60;
export const MISSION_SECONDS = 240;

export const SHIP_THRUST = 260; // px/s^2 while the main engine burns
export const SHIP_TURN = 3.4; // rad/s
export const SHIP_DRAG = 0.12; // gentle velocity decay per second
export const SHIP_RADIUS = 14;

export const FUEL_MAX = 100;
export const FUEL_BURN_PER_SECOND = 6;
export const FUEL_REFUEL_AMOUNT = 25;
export const FUEL_REFUEL_COST = 5;

export const HULL_MAX = 100;
export const ASTEROID_DAMAGE = 6;
export const FLARE_DAMAGE_PER_SECOND = 4;
export const FLARE_RADIUS = 320; // danger ring around the sun

export const CARGO_MAX = 6;
export const MINE_SECONDS_PER_UNIT = 0.9;
export const SCAN_RANGE = 170;
export const MINE_RANGE = 150;
export const DOCK_RANGE = 110;

export const SCAN_BONUS_CREDITS = 5;
export const BEST_KEY = 'starlight-salvage-best';

export const SUN = { x: 1700, y: 1200, radius: 120 };

// Colours for the fiction: deep-space blues, warm sun, distinct planet palettes.
export const PALETTE = {
  spaceTop: '#050914',
  spaceBottom: '#0a1226',
  hudPanel: 'rgba(8, 18, 38, 0.82)',
  hudBorder: 'rgba(120, 180, 255, 0.35)',
  hudText: '#d7e6ff',
  hudDim: '#8fa8cc',
  accent: '#ffd166',
  fuel: '#4ade80',
  hull: '#f87171',
  danger: '#fb7185',
};
