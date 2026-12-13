// Run state and simulation: the keeper, wisps, pickups, fog and the clock.
import { DEPTHS, PLAYER, LANTERN, COSTS } from './config.js';
import { generateMaze, bfsPath, placeSpread, deadEnds, cellCenter, cellOfPoint, isWallTile } from './maze.js';
import { mulberry32, clamp, dist } from './random.js';

export function createRun(depthIndex, seed) {
  const depth = DEPTHS[depthIndex % DEPTHS.length];
  const maze = generateMaze(depth.cols, depth.rows, seed);
  const start = { cx: 0, cy: 0 };
  const exit = { cx: depth.cols - 1, cy: depth.rows - 1 };
  const avoid = new Set([0, exit.cy * depth.cols + exit.cx]);
  const keyCells = placeSpread(maze, depth.keys, seed + 11, avoid);
  keyCells.forEach((c) => avoid.add(c.cy * depth.cols + c.cx));
  const oilCells = placeSpread(maze, depth.oil, seed + 23, avoid);
  oilCells.forEach((c) => avoid.add(c.cy * depth.cols + c.cx));
  const chalkCells = placeSpread(maze, depth.chalk, seed + 37, avoid);
  chalkCells.forEach((c) => avoid.add(c.cy * depth.cols + c.cx));
  const rng = mulberry32(seed + 53);
  const brambles = deadEnds(maze, avoid)
    .filter(() => rng() < 0.55)
    .map((c) => ({ ...c, ...cellCenter(c.cx, c.cy) }));
  const solution = bfsPath(maze, start, exit) ?? [start, exit];
  const state = {
    mode: 'title', depthIndex, depth, seed, maze, start, exit,
    player: { ...cellCenter(0, 0), vx: 0, vy: 0, facing: 0, stamina: PLAYER.staminaMax, stun: 0, cell: { cx: 0, cy: 0 } },
    keys: keyCells.map((c) => ({ ...c, ...cellCenter(c.cx, c.cy), taken: false })),
    oils: oilCells.map((c) => ({ ...c, ...cellCenter(c.cx, c.cy), taken: false })),
    chalks: chalkCells.map((c) => ({ ...c, ...cellCenter(c.cx, c.cy), taken: false })),
    brambles,
    wisps: [],
    explored: new Set(), visited: new Set([0]),
    chalkMarks: [], chalkLeft: COSTS.chalkStart,
    oil: LANTERN.oilMax, time: 0, penalty: 0, steps: 0, retraces: 0,
    keysHeld: 0, hint: null, hintCooldown: 0, flash: 0, message: '',
    messageUntil: 0, clock: 0, solutionLength: solution.length,
    finished: null, paused: false, muted: false,
  };
  for (let i = 0; i < depth.wisps; i++) {
    const cell = keyCells[i % keyCells.length] ?? exit;
    const pos = cellCenter(cell.cx, cell.cy);
    state.wisps.push({ x: pos.x, y: pos.y, path: [], repath: i * 0.7, banished: 0, phase: rng() * 6.28 });
  }
  revealAround(state);
  return state;
}

export function revealAround(state) {
  const { cx, cy } = cellOfPoint(state.maze, state.player.x, state.player.y);
  const r = Math.ceil(PLAYER.sightCells);
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      if (x < 0 || y < 0 || x >= state.maze.cols || y >= state.maze.rows) continue;
      if (Math.hypot(x - cx, y - cy) <= PLAYER.sightCells) state.explored.add(y * state.maze.cols + x);
    }
  }
}

function circleHitsWall(maze, x, y, radius) {
  const minTx = Math.floor(x - radius), maxTx = Math.floor(x + radius);
  const minTy = Math.floor(y - radius), maxTy = Math.floor(y + radius);
  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      if (!isWallTile(maze, tx, ty)) continue;
      const nearX = clamp(x, tx, tx + 1), nearY = clamp(y, ty, ty + 1);
      if (Math.hypot(x - nearX, y - nearY) < radius) return true;
    }
  }
  return false;
}

function moveWithCollision(state, body, dx, dy, radius) {
  if (!circleHitsWall(state.maze, body.x + dx, body.y, radius)) body.x += dx;
  if (!circleHitsWall(state.maze, body.x, body.y + dy, radius)) body.y += dy;
}

export function say(state, text, seconds = 2.6) {
  state.message = text;
  state.messageUntil = state.clock + seconds;
}

export function dropChalk(state) {
  if (state.mode !== 'playing' || state.chalkLeft <= 0) return false;
  const { x, y } = state.player;
  if (state.chalkMarks.some((m) => dist(m.x, m.y, x, y) < 0.5)) return false;
  state.chalkMarks.push({ x, y });
  state.chalkLeft -= 1;
  return true;
}

export function askHint(state) {
  if (state.mode !== 'playing' || state.hintCooldown > 0) return false;
  const from = cellOfPoint(state.maze, state.player.x, state.player.y);
  const targets = state.keys.filter((k) => !k.taken);
  const goal = targets.length
    ? targets.reduce((best, k) => (dist(k.x, k.y, state.player.x, state.player.y) < dist(best.x, best.y, state.player.x, state.player.y) ? k : best))
    : state.exit;
  const path = bfsPath(state.maze, from, { cx: goal.cx, cy: goal.cy });
  if (!path) return false;
  state.hint = { path, until: state.clock + 4 };
  state.hintCooldown = 8;
  state.penalty += COSTS.hintSeconds;
  say(state, `The guide-moth flutters onward. (+${COSTS.hintSeconds}s)`);
  return true;
}

function collectPickups(state, events) {
  const p = state.player;
  for (const key of state.keys) {
    if (!key.taken && dist(key.x, key.y, p.x, p.y) < 0.62) {
      key.taken = true; state.keysHeld += 1; events.push('key');
      say(state, state.keysHeld >= state.keys.length
        ? 'The last moon key turns. The exit gate is open!'
        : `Moon key ${state.keysHeld} of ${state.keys.length}. The gate still sleeps.`);
    }
  }
  for (const oil of state.oils) {
    if (!oil.taken && dist(oil.x, oil.y, p.x, p.y) < 0.62) {
      oil.taken = true; state.oil = Math.min(LANTERN.oilMax, state.oil + LANTERN.flask);
      events.push('oil'); say(state, 'Lantern oil topped up. The dark steps back.');
    }
  }
  for (const chalk of state.chalks) {
    if (!chalk.taken && dist(chalk.x, chalk.y, p.x, p.y) < 0.62) {
      chalk.taken = true; state.chalkLeft += 6; events.push('chalk');
      say(state, 'A fistful of chalk. Mark the turns you trust.');
    }
  }
}

function updateWisp(state, wisp, dt, events) {
  if (wisp.banished > 0) { wisp.banished -= dt; return; }
  wisp.repath -= dt;
  const wispCell = cellOfPoint(state.maze, wisp.x, wisp.y);
  const playerCell = cellOfPoint(state.maze, state.player.x, state.player.y);
  const hunting = dist(wisp.x, wisp.y, state.player.x, state.player.y) < 8.5;
  if (wisp.repath <= 0 || !wisp.path.length) {
    wisp.repath = hunting ? 0.55 : 2.4;
    let goal = playerCell;
    if (!hunting) {
      const rng = mulberry32((state.seed + Math.floor(state.clock * 7) + wispCell.cx * 31 + wispCell.cy) >>> 0);
      goal = { cx: Math.floor(rng() * state.maze.cols), cy: Math.floor(rng() * state.maze.rows) };
    }
    const cells = bfsPath(state.maze, wispCell, goal) ?? [];
    wisp.path = cells.slice(1).map((c) => cellCenter(c.cx, c.cy));
  }
  const target = wisp.path[0];
  if (target) {
    const d = dist(wisp.x, wisp.y, target.x, target.y);
    const speed = hunting ? 2.55 : 1.7;
    if (d < 0.08) wisp.path.shift();
    else { wisp.x += ((target.x - wisp.x) / d) * speed * dt; wisp.y += ((target.y - wisp.y) / d) * speed * dt; }
  }
  if (state.player.stun <= 0 && dist(wisp.x, wisp.y, state.player.x, state.player.y) < 0.55) {
    state.penalty += COSTS.wispTouchSeconds;
    state.player.stun = 0.9;
    state.flash = 0.45;
    wisp.banished = 5;
    const away = cellCenter(state.start.cx, state.start.cy);
    wisp.x = away.x; wisp.y = away.y; wisp.path = [];
    events.push('wisp');
    say(state, `A gloom wisp snuffs your nerve! (+${COSTS.wispTouchSeconds}s)`);
  }
}

export function updateRun(state, dt, input) {
  const events = [];
  state.clock += dt;
  if (state.flash > 0) state.flash -= dt;
  if (state.hintCooldown > 0) state.hintCooldown -= dt;
  if (state.hint && state.clock > state.hint.until) state.hint = null;
  if (state.mode !== 'playing' || state.paused) return events;
  state.time += dt;
  state.oil = Math.max(0, state.oil - LANTERN.drainPerSecond * dt);
  const p = state.player;
  if (p.stun > 0) p.stun -= dt;
  let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const len = Math.hypot(mx, my);
  if (len > 0) { mx /= len; my /= len; p.facing = Math.atan2(my, mx); }
  const sprinting = input.sprint && len > 0 && p.stamina > 1;
  p.stamina = clamp(p.stamina + (sprinting ? -PLAYER.staminaDrain : PLAYER.staminaRegen) * dt, 0, PLAYER.staminaMax);
  const inBramble = state.brambles.some((b) => dist(b.x, b.y, p.x, p.y) < 0.72);
  const speed = (sprinting ? PLAYER.sprint : PLAYER.walk) * (inBramble ? 0.45 : 1) * (p.stun > 0 ? 0.25 : 1);
  p.vx = mx * speed; p.vy = my * speed;
  moveWithCollision(state, p, p.vx * dt, p.vy * dt, PLAYER.radius);
  if (inBramble && len > 0 && Math.random() < dt * 2) events.push('bramble');
  const cell = cellOfPoint(state.maze, p.x, p.y);
  if (cell.cx !== p.cell.cx || cell.cy !== p.cell.cy) {
    p.cell = cell;
    state.steps += 1;
    const k = cell.cy * state.maze.cols + cell.cx;
    if (state.visited.has(k)) state.retraces += 1;
    state.visited.add(k);
  }
  revealAround(state);
  collectPickups(state, events);
  for (const wisp of state.wisps) updateWisp(state, wisp, dt, events);
  const exitPos = cellCenter(state.exit.cx, state.exit.cy);
  if (state.keysHeld >= state.keys.length && dist(exitPos.x, exitPos.y, p.x, p.y) < 0.62) {
    state.mode = 'complete';
    const total = state.time + state.penalty;
    const stars = total <= state.depth.par && state.retraces <= 12 ? 3 : total <= state.depth.par * 1.6 ? 2 : 1;
    state.finished = { total, stars };
    for (let i = 0; i < state.maze.cols * state.maze.rows; i++) state.explored.add(i);
    events.push('win');
  } else if (dist(exitPos.x, exitPos.y, p.x, p.y) < 0.62 && state.clock > state.messageUntil) {
    say(state, `The gate is sealed: ${state.keys.length - state.keysHeld} moon key(s) still out in the hedge.`);
  }
  return events;
}

export function lanternRadius(state) {
  return LANTERN.baseRadius + (state.oil / LANTERN.oilMax) * LANTERN.oilRadius;
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
