// Maze carving and pathfinding. Cells carry walls [north, east, south, west];
// a tile grid (2*cols+1 by 2*rows+1) is derived for movement and drawing.
import { mulberry32, shuffled } from './random.js';

export const DIRS = [
  { dx: 0, dy: -1, wall: 0, opposite: 2 },
  { dx: 1, dy: 0, wall: 1, opposite: 3 },
  { dx: 0, dy: 1, wall: 2, opposite: 0 },
  { dx: -1, dy: 0, wall: 3, opposite: 1 },
];

export function cellIndex(maze, cx, cy) { return cy * maze.cols + cx; }
export function cellCenter(cx, cy) { return { x: cx * 2 + 1.5, y: cy * 2 + 1.5 }; }
export function cellOfPoint(maze, x, y) {
  return {
    cx: Math.max(0, Math.min(maze.cols - 1, Math.floor(x / 2))),
    cy: Math.max(0, Math.min(maze.rows - 1, Math.floor(y / 2))),
  };
}

export function generateMaze(cols, rows, seed) {
  const rng = mulberry32(seed);
  const cells = Array.from({ length: cols * rows }, () => [true, true, true, true]);
  const seen = new Uint8Array(cols * rows);
  const stack = [{ cx: 0, cy: 0 }];
  seen[0] = 1;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS.filter((d) => {
      const nx = cur.cx + d.dx, ny = cur.cy + d.dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !seen[ny * cols + nx];
    });
    if (!options.length) { stack.pop(); continue; }
    const d = options[Math.floor(rng() * options.length)];
    const nx = cur.cx + d.dx, ny = cur.cy + d.dy;
    cells[cur.cy * cols + cur.cx][d.wall] = false;
    cells[ny * cols + nx][d.opposite] = false;
    seen[ny * cols + nx] = 1;
    stack.push({ cx: nx, cy: ny });
  }
  // Braid: knock through a few extra walls so loops reward route choice
  // instead of one forced corridor, and a wisp can be dodged around a block.
  const braidTries = Math.floor(cols * rows * 0.14);
  for (let i = 0; i < braidTries; i++) {
    const cx = Math.floor(rng() * cols), cy = Math.floor(rng() * rows);
    const d = DIRS[Math.floor(rng() * 4)];
    const nx = cx + d.dx, ny = cy + d.dy;
    if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
    cells[cy * cols + cx][d.wall] = false;
    cells[ny * cols + nx][d.opposite] = false;
  }
  const maze = { cols, rows, cells, seed };
  maze.tiles = buildTiles(maze);
  maze.tileCols = cols * 2 + 1;
  maze.tileRows = rows * 2 + 1;
  return maze;
}

function buildTiles(maze) {
  const tw = maze.cols * 2 + 1, th = maze.rows * 2 + 1;
  const tiles = new Uint8Array(tw * th).fill(1);
  for (let cy = 0; cy < maze.rows; cy++) {
    for (let cx = 0; cx < maze.cols; cx++) {
      tiles[(cy * 2 + 1) * tw + cx * 2 + 1] = 0;
      const walls = maze.cells[cy * maze.cols + cx];
      if (!walls[1]) tiles[(cy * 2 + 1) * tw + cx * 2 + 2] = 0;
      if (!walls[2]) tiles[(cy * 2 + 2) * tw + cx * 2 + 1] = 0;
    }
  }
  return tiles;
}

export function isWallTile(maze, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= maze.tileCols || ty >= maze.tileRows) return true;
  return maze.tiles[ty * maze.tileCols + tx] === 1;
}

export function openNeighbours(maze, cx, cy) {
  const walls = maze.cells[cy * maze.cols + cx];
  const out = [];
  for (const d of DIRS) {
    if (!walls[d.wall]) out.push({ cx: cx + d.dx, cy: cy + d.dy });
  }
  return out;
}

// Breadth-first route between two cells; returns cell list or null.
export function bfsPath(maze, from, to) {
  const key = (cx, cy) => cy * maze.cols + cx;
  const prev = new Map([[key(from.cx, from.cy), null]]);
  const queue = [from];
  while (queue.length) {
    const cur = queue.shift();
    if (cur.cx === to.cx && cur.cy === to.cy) {
      const path = [];
      let node = cur;
      while (node) { path.push(node); node = prev.get(key(node.cx, node.cy)); }
      return path.reverse();
    }
    for (const next of openNeighbours(maze, cur.cx, cur.cy)) {
      if (!prev.has(key(next.cx, next.cy))) {
        prev.set(key(next.cx, next.cy), cur);
        queue.push(next);
      }
    }
  }
  return null;
}

export function bfsDistances(maze, from) {
  const distMap = new Map([[from.cy * maze.cols + from.cx, 0]]);
  const queue = [from];
  while (queue.length) {
    const cur = queue.shift();
    const d = distMap.get(cur.cy * maze.cols + cur.cx);
    for (const next of openNeighbours(maze, cur.cx, cur.cy)) {
      const k = next.cy * maze.cols + next.cx;
      if (!distMap.has(k)) { distMap.set(k, d + 1); queue.push(next); }
    }
  }
  return distMap;
}

// Spread pickups over far, well-separated cells so each key is a real detour.
export function placeSpread(maze, count, seed, avoid) {
  const rng = mulberry32(seed ^ 0x9e3779b9);
  const fromStart = bfsDistances(maze, { cx: 0, cy: 0 });
  const candidates = [];
  for (let cy = 0; cy < maze.rows; cy++) {
    for (let cx = 0; cx < maze.cols; cx++) {
      const k = cy * maze.cols + cx;
      if (avoid.has(k)) continue;
      candidates.push({ cx, cy, d: fromStart.get(k) ?? 0 });
    }
  }
  const pool = shuffled(candidates.filter((c) => c.d >= 5), rng);
  const chosen = [];
  for (const c of pool) {
    if (chosen.every((o) => Math.abs(o.cx - c.cx) + Math.abs(o.cy - c.cy) >= 6)) chosen.push(c);
    if (chosen.length >= count) break;
  }
  for (const c of pool) {
    if (chosen.length >= count) break;
    if (!chosen.includes(c)) chosen.push(c);
  }
  return chosen.slice(0, count);
}

export function deadEnds(maze, avoid) {
  const out = [];
  for (let cy = 0; cy < maze.rows; cy++) {
    for (let cx = 0; cx < maze.cols; cx++) {
      const walls = maze.cells[cy * maze.cols + cx];
      if (walls.filter(Boolean).length === 3 && !avoid.has(cy * maze.cols + cx)) out.push({ cx, cy });
    }
  }
  return out;
}
