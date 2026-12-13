// Deterministic screenshot scenes (?shot=cover|explore|exit|finish).
// Each one is the real game state walked part-way along its own solution,
// so the pictures show exactly what a player sees mid-run.
import { bfsPath, cellCenter } from './maze.js';
import { revealAround, say } from './world.js';

function walkAlongSolution(state, fraction) {
  const path = bfsPath(state.maze, state.start, state.exit) ?? [state.start];
  const upto = Math.max(1, Math.floor(path.length * fraction));
  for (let i = 0; i < upto; i++) {
    const pos = cellCenter(path[i].cx, path[i].cy);
    state.player.x = pos.x;
    state.player.y = pos.y;
    state.player.cell = { ...path[i] };
    state.visited.add(path[i].cy * state.maze.cols + path[i].cx);
    revealAround(state);
    if (i % 4 === 0) state.chalkMarks.push({ x: pos.x, y: pos.y });
  }
  return path;
}

export function applyShot(state, name) {
  state.clock = 12.4;
  if (name === 'cover') {
    const path = walkAlongSolution(state, 0.55);
    // Stand the keeper mid-frame so the cover shows lantern and hedge.
    const stand = path.reduce((best, c) =>
      (Math.hypot(c.cx - 10, c.cy - 5) < Math.hypot(best.cx - 10, best.cy - 5) ? c : best), path[0]);
    const pos = cellCenter(stand.cx, stand.cy);
    state.player.x = pos.x; state.player.y = pos.y; state.player.cell = { ...stand };
    revealAround(state);
    state.mode = 'title';
    state.time = 42; state.steps = 87; state.retraces = 9;
    state.keysHeld = 1; state.keys[0].taken = true;
    state.oil = 74; state.chalkLeft = 7;
    return state;
  }
  if (name === 'explore') {
    walkAlongSolution(state, 0.58);
    state.mode = 'playing';
    state.time = 68; state.steps = 131; state.retraces = 17;
    state.keysHeld = 1; state.keys[0].taken = true;
    state.oil = 46; state.chalkLeft = 5;
    // A wisp closing in down the corridor behind the keeper.
    const path = bfsPath(state.maze, state.start, state.exit) ?? [];
    const behind = path[Math.max(0, Math.floor(path.length * 0.58) - 3)] ?? state.start;
    const pos = cellCenter(behind.cx, behind.cy);
    state.wisps[0].x = pos.x; state.wisps[0].y = pos.y;
    say(state, 'Moon key 1 of 2. The gate still sleeps — and something follows.', 30);
    return state;
  }
  if (name === 'exit') {
    walkAlongSolution(state, 0.93);
    state.mode = 'playing';
    state.time = 104; state.steps = 196; state.retraces = 21;
    state.keysHeld = state.keys.length;
    state.keys.forEach((k) => { k.taken = true; });
    state.oil = 31; state.chalkLeft = 3;
    // Reveal the gate cell so the map shows the way out too.
    state.explored.add(state.exit.cy * state.maze.cols + state.exit.cx);
    say(state, 'The last moon key turns. The exit gate is open!', 30);
    return state;
  }
  if (name === 'finish') {
    walkAlongSolution(state, 1);
    const pos = cellCenter(state.exit.cx, state.exit.cy);
    state.player.x = pos.x - 1.2; state.player.y = pos.y;
    state.mode = 'complete';
    state.time = 118; state.penalty = 5; state.steps = 214; state.retraces = 24;
    state.keysHeld = state.keys.length;
    state.keys.forEach((k) => { k.taken = true; });
    state.oil = 24; state.chalkLeft = 2;
    state.finished = { total: 123, stars: 2 };
    for (let i = 0; i < state.maze.cols * state.maze.rows; i++) state.explored.add(i);
    return state;
  }
  return state;
}
