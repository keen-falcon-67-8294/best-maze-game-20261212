// Lanternwick Hollow: tuning, depths and palette in one place.
export const VIEW = { width: 1280, height: 720, tile: 46, hud: 64 };

export const DEPTHS = [
  { name: 'Depth I — The Outer Hedge', cols: 15, rows: 11, keys: 2, wisps: 1, oil: 3, chalk: 2, par: 95 },
  { name: 'Depth II — Bramble Court', cols: 19, rows: 13, keys: 3, wisps: 2, oil: 4, chalk: 3, par: 150 },
  { name: 'Depth III — The Hollow Heart', cols: 23, rows: 15, keys: 3, wisps: 3, oil: 5, chalk: 3, par: 215 },
];

export const PLAYER = {
  radius: 0.3, walk: 4.7, sprint: 6.6, staminaMax: 100,
  staminaDrain: 26, staminaRegen: 17, sightCells: 2.7,
};

export const LANTERN = { oilMax: 100, drainPerSecond: 1.35, flask: 48, baseRadius: 3.1, oilRadius: 2.9 };

export const COSTS = { wispTouchSeconds: 5, hintSeconds: 3, chalkStart: 10 };

export const PALETTE = {
  night: '#0d1526', deep: '#13203a', floor: '#24344f', floorAlt: '#2a3d5c',
  hedge: '#1e4d3a', hedgeLight: '#2f7a55', hedgeDark: '#123527',
  stone: '#5b6b82', chalk: '#f4ecd8', gold: '#ffc857', moon: '#ffe9a8',
  exit: '#7df0c8', danger: '#b388ff', ink: '#eef3ff', dim: '#9fb3d9',
  panel: 'rgba(10,17,32,0.88)', panelEdge: 'rgba(159,179,217,0.45)',
};
