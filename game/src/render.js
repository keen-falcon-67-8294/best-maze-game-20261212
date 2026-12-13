// Drawing: hedge maze under lantern light, fog of memory, minimap that
// fills as you explore, and the timed/counted HUD.
import { VIEW, PALETTE } from './config.js';
import { cellCenter, isWallTile } from './maze.js';
import { lanternRadius, formatTime } from './world.js';
import { hash2, clamp } from './random.js';

const { width: W, height: H, tile: TILE } = VIEW;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 1.5; ctx.stroke();
}

function cameraFor(state) {
  const mazeW = state.maze.tileCols * TILE, mazeH = state.maze.tileRows * TILE;
  // A little overscroll past the hedge so corner gates sit inside the frame.
  const cx = clamp(state.player.x * TILE - W / 2, Math.min(0, mazeW - W) - 70, Math.max(0, mazeW - W) + 70);
  const cy = clamp(state.player.y * TILE - H / 2, Math.min(0, mazeH - H) - 70, Math.max(0, mazeH - H) + 70);
  return { x: mazeW <= W ? (mazeW - W) / 2 : cx, y: mazeH <= H ? (mazeH - H) / 2 : cy };
}

function drawFloorAndWalls(ctx, state, cam) {
  const { maze } = state;
  const x0 = Math.max(0, Math.floor(cam.x / TILE)), x1 = Math.min(maze.tileCols - 1, Math.ceil((cam.x + W) / TILE));
  const y0 = Math.max(0, Math.floor(cam.y / TILE)), y1 = Math.min(maze.tileRows - 1, Math.ceil((cam.y + H) / TILE));
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const px = tx * TILE - cam.x, py = ty * TILE - cam.y;
      if (isWallTile(maze, tx, ty)) {
        ctx.fillStyle = PALETTE.hedgeDark;
        ctx.fillRect(px, py, TILE + 1, TILE + 1);
        ctx.fillStyle = PALETTE.hedge;
        roundRect(ctx, px + 2, py + 2, TILE - 4, TILE - 4, 11); ctx.fill();
        // Deterministic leaf clusters so hedges feel grown, not tiled.
        for (let i = 0; i < 5; i++) {
          const hx = hash2(tx * 7 + i, ty * 13, state.seed);
          const hy = hash2(tx * 11, ty * 5 + i, state.seed + 1);
          ctx.fillStyle = i % 2 ? PALETTE.hedgeLight : '#27694a';
          ctx.beginPath();
          ctx.arc(px + 7 + hx * (TILE - 14), py + 7 + hy * (TILE - 14), 4.5 + hx * 4, 0, 6.29);
          ctx.fill();
        }
        if (hash2(tx, ty, state.seed + 9) > 0.86) {
          ctx.fillStyle = '#ffd9e8';
          ctx.beginPath(); ctx.arc(px + TILE * 0.7, py + TILE * 0.3, 2.6, 0, 6.29); ctx.fill();
        }
      } else {
        ctx.fillStyle = (tx + ty) % 2 ? PALETTE.floor : PALETTE.floorAlt;
        ctx.fillRect(px, py, TILE + 1, TILE + 1);
        const h = hash2(tx, ty, state.seed + 4);
        ctx.fillStyle = 'rgba(190,205,235,0.13)';
        ctx.beginPath();
        ctx.ellipse(px + 10 + h * 24, py + 12 + h * 20, 7, 4, h * 3, 0, 6.29);
        ctx.fill();
      }
    }
  }
}

function drawChalkAndHint(ctx, state, cam) {
  ctx.strokeStyle = PALETTE.chalk;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (const mark of state.chalkMarks) {
    const x = mark.x * TILE - cam.x, y = mark.y * TILE - cam.y;
    ctx.beginPath();
    ctx.moveTo(x - 8, y - 8); ctx.lineTo(x + 8, y + 8);
    ctx.moveTo(x + 8, y - 8); ctx.lineTo(x - 8, y + 8);
    ctx.stroke();
  }
  if (state.hint) {
    ctx.fillStyle = PALETTE.gold;
    state.hint.path.forEach((cell, i) => {
      const c = cellCenter(cell.cx, cell.cy);
      const pulse = 3.5 + Math.sin(state.clock * 6 - i * 0.7) * 1.4;
      ctx.beginPath();
      ctx.arc(c.x * TILE - cam.x, c.y * TILE - cam.y, Math.max(1.6, pulse), 0, 6.29);
      ctx.fill();
    });
  }
}

function drawPickups(ctx, state, cam) {
  const bob = Math.sin(state.clock * 3) * 3;
  for (const key of state.keys) {
    if (key.taken) continue;
    const x = key.x * TILE - cam.x, y = key.y * TILE - cam.y + bob;
    const glow = ctx.createRadialGradient(x, y, 2, x, y, 34);
    glow.addColorStop(0, 'rgba(255,200,87,0.55)');
    glow.addColorStop(1, 'rgba(255,200,87,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(x, y, 34, 0, 6.29); ctx.fill();
    ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(x - 6, y - 4, 8, 0, 6.29); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y + 2); ctx.lineTo(x + 15, y + 15);
    ctx.moveTo(x + 9, y + 9); ctx.lineTo(x + 15, y + 4);
    ctx.moveTo(x + 13, y + 13); ctx.lineTo(x + 19, y + 8);
    ctx.stroke();
  }
  for (const oil of state.oils) {
    if (oil.taken) continue;
    const x = oil.x * TILE - cam.x, y = oil.y * TILE - cam.y;
    ctx.fillStyle = '#e8873a';
    roundRect(ctx, x - 8, y - 11, 16, 23, 5); ctx.fill();
    ctx.fillStyle = '#ffd9a0';
    ctx.fillRect(x - 3, y - 16, 6, 6);
    ctx.fillStyle = 'rgba(255,240,210,0.9)';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('OIL', x, y + 4);
  }
  for (const chalk of state.chalks) {
    if (chalk.taken) continue;
    const x = chalk.x * TILE - cam.x, y = chalk.y * TILE - cam.y;
    ctx.fillStyle = PALETTE.chalk;
    ctx.save(); ctx.translate(x, y); ctx.rotate(-0.6);
    roundRect(ctx, -13, -4, 26, 8, 4); ctx.fill();
    ctx.restore();
  }
  for (const b of state.brambles) {
    const x = b.x * TILE - cam.x, y = b.y * TILE - cam.y;
    ctx.strokeStyle = '#7a4a6b'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.28 + hash2(b.cx, b.cy + i, state.seed) * 0.8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + Math.cos(a) * 18, y + Math.sin(a) * 18 - 6, x + Math.cos(a + 0.5) * 24, y + Math.sin(a + 0.5) * 20);
      ctx.stroke();
    }
    ctx.fillStyle = '#c65b8f';
    ctx.beginPath(); ctx.arc(x, y - 4, 4, 0, 6.29); ctx.fill();
  }
}

function drawExitGate(ctx, state, cam) {
  const pos = cellCenter(state.exit.cx, state.exit.cy);
  const x = pos.x * TILE - cam.x, y = pos.y * TILE - cam.y;
  const open = state.keysHeld >= state.keys.length;
  const pulse = 0.75 + Math.sin(state.clock * 4) * 0.25;
  const glow = ctx.createRadialGradient(x, y, 4, x, y, 62);
  glow.addColorStop(0, open ? `rgba(125,240,200,${0.65 * pulse})` : 'rgba(125,240,200,0.22)');
  glow.addColorStop(1, 'rgba(125,240,200,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y, 62, 0, 6.29); ctx.fill();
  ctx.strokeStyle = open ? PALETTE.exit : '#4d7a6e';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(x - 24, y + 26); ctx.lineTo(x - 24, y - 8);
  ctx.quadraticCurveTo(x, y - 38, x + 24, y - 8);
  ctx.lineTo(x + 24, y + 26);
  ctx.stroke();
  if (!open) {
    ctx.strokeStyle = '#93a7c9'; ctx.lineWidth = 4;
    for (const dx of [-14, 0, 14]) {
      ctx.beginPath(); ctx.moveTo(x + dx, y - 20); ctx.lineTo(x + dx, y + 26); ctx.stroke();
    }
    ctx.fillStyle = PALETTE.gold;
    roundRect(ctx, x - 9, y - 2, 18, 16, 4); ctx.fill();
    ctx.fillStyle = '#5a3d05';
    ctx.beginPath(); ctx.arc(x, y + 5, 3.4, 0, 6.29); ctx.fill();
  }
  ctx.fillStyle = open ? PALETTE.exit : PALETTE.dim;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(open ? 'EXIT — OPEN' : 'EXIT', clamp(x, 72, W - 72), y - 46);
}

function drawKeeper(ctx, state, cam, mouse) {
  const p = state.player;
  const x = p.x * TILE - cam.x, y = p.y * TILE - cam.y;
  const aim = mouse && mouse.inside ? Math.atan2(mouse.y - y, mouse.x - x) : p.facing;
  // Lantern beam toward the mouse: where you look is where light reaches.
  const beam = ctx.createRadialGradient(x, y, 6, x + Math.cos(aim) * 120, y + Math.sin(aim) * 120, 190);
  beam.addColorStop(0, 'rgba(255,214,140,0.34)');
  beam.addColorStop(1, 'rgba(255,214,140,0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x, y, 230, aim - 0.42, aim + 0.42);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(x, y + 16, 15, 6, 0, 0, 6.29); ctx.fill();
  // Cloak, hood and the lantern held out front.
  ctx.fillStyle = '#31517d';
  ctx.beginPath();
  ctx.moveTo(x, y - 20);
  ctx.quadraticCurveTo(x + 17, y - 2, x + 13, y + 18);
  ctx.quadraticCurveTo(x, y + 23, x - 13, y + 18);
  ctx.quadraticCurveTo(x - 17, y - 2, x, y - 20);
  ctx.fill();
  ctx.fillStyle = '#f2c99a';
  ctx.beginPath(); ctx.arc(x, y - 9, 8.5, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#22365a';
  ctx.beginPath(); ctx.arc(x, y - 13, 10, Math.PI, 6.29); ctx.fill();
  ctx.fillStyle = '#1b2a47';
  ctx.beginPath(); ctx.arc(x - 3, y - 8, 1.6, 0, 6.29); ctx.arc(x + 3, y - 8, 1.6, 0, 6.29); ctx.fill();
  const lx = x + Math.cos(aim) * 24, ly = y + 4 + Math.sin(aim) * 18;
  ctx.strokeStyle = '#8a6a35'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x + Math.cos(aim) * 8, y + 2); ctx.lineTo(lx, ly - 8); ctx.stroke();
  ctx.fillStyle = '#3a2c14';
  roundRect(ctx, lx - 7, ly - 8, 14, 18, 3); ctx.fill();
  ctx.fillStyle = PALETTE.moon;
  ctx.beginPath(); ctx.arc(lx, ly + 1, 5 + Math.sin(state.clock * 9) * 0.8, 0, 6.29); ctx.fill();
}

function drawWisps(ctx, state, cam) {
  for (const wisp of state.wisps) {
    if (wisp.banished > 0) continue;
    const x = wisp.x * TILE - cam.x;
    const y = wisp.y * TILE - cam.y + Math.sin(state.clock * 3.4 + wisp.phase) * 5;
    const glow = ctx.createRadialGradient(x, y, 2, x, y, 44);
    glow.addColorStop(0, 'rgba(179,136,255,0.6)');
    glow.addColorStop(1, 'rgba(179,136,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(x, y, 44, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#6d4bb0';
    ctx.beginPath();
    ctx.arc(x, y - 4, 14, Math.PI, 6.29);
    for (let i = 0; i <= 4; i++) {
      const fx = x + 14 - i * 7;
      ctx.quadraticCurveTo(fx - 3, y + 12 + (i % 2) * 7, fx - 7, y + 9);
    }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f3eaff';
    ctx.beginPath(); ctx.arc(x - 5, y - 5, 3, 0, 6.29); ctx.arc(x + 5, y - 5, 3, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#241243';
    ctx.beginPath(); ctx.arc(x - 5, y - 4, 1.4, 0, 6.29); ctx.arc(x + 5, y - 4, 1.4, 0, 6.29); ctx.fill();
  }
}

function drawDarkness(ctx, state, cam) {
  // Memory fog: explored ground stays dimly readable, the rest is night.
  const px = state.player.x * TILE - cam.x, py = state.player.y * TILE - cam.y;
  const radius = lanternRadius(state) * TILE;
  const shade = ctx.createRadialGradient(px, py, radius * 0.35, px, py, radius * 1.55);
  shade.addColorStop(0, 'rgba(6,10,22,0)');
  const veil = state.mode === 'title' ? 0.42 : 0.78;
  shade.addColorStop(0.55, `rgba(6,10,22,${veil * 0.36})`);
  shade.addColorStop(1, `rgba(5,8,18,${veil})`);
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);
  // Fireflies drifting in the lit circle.
  ctx.fillStyle = 'rgba(255,233,168,0.85)';
  for (let i = 0; i < 26; i++) {
    const a = hash2(i, 3, state.seed) * 6.28 + state.clock * (0.12 + hash2(i, 5, state.seed) * 0.2);
    const r = 40 + hash2(i, 7, state.seed) * radius * 1.15;
    const x = px + Math.cos(a) * r, y = py + Math.sin(a) * r * 0.8 + Math.sin(state.clock * 2 + i) * 4;
    ctx.globalAlpha = 0.35 + 0.4 * Math.abs(Math.sin(state.clock * 1.7 + i * 1.3));
    ctx.beginPath(); ctx.arc(x, y, 2, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function minimapRect(state) {
  const w = 284;
  const cell = Math.min((w - 28) / state.maze.cols, 15);
  const h = state.maze.rows * cell + 58;
  return { x: W - w - 16, y: VIEW.hud + 12, w, h, cell };
}

function drawMinimap(ctx, state) {
  const { x, y, w, h, cell } = minimapRect(state);
  panel(ctx, x, y, w, h);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'left';
  const pct = Math.round((state.explored.size / (state.maze.cols * state.maze.rows)) * 100);
  ctx.fillText(`MAP — ${pct}% explored`, x + 14, y + 22);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('fills as you walk', x + w - 104, y + 22);
  const ox = x + (w - state.maze.cols * cell) / 2, oy = y + 34;
  for (let cy = 0; cy < state.maze.rows; cy++) {
    for (let cx = 0; cx < state.maze.cols; cx++) {
      const px = ox + cx * cell, py = oy + cy * cell;
      if (!state.explored.has(cy * state.maze.cols + cx)) {
        ctx.fillStyle = 'rgba(70,88,125,0.18)';
        ctx.fillRect(px, py, cell - 1, cell - 1);
        continue;
      }
      ctx.fillStyle = '#2c4a3e';
      ctx.fillRect(px, py, cell - 1, cell - 1);
      ctx.strokeStyle = '#79b894';
      ctx.lineWidth = 2;
      const walls = state.maze.cells[cy * state.maze.cols + cx];
      ctx.beginPath();
      if (walls[0]) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
      if (walls[1]) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
      if (walls[2]) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
      if (walls[3]) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
      ctx.stroke();
    }
  }
  const dot = (cx, cy, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ox + (cx + 0.5) * cell, oy + (cy + 0.5) * cell, r, 0, 6.29);
    ctx.fill();
  };
  for (const mark of state.chalkMarks) {
    dot(Math.floor(mark.x / 2), Math.floor(mark.y / 2), PALETTE.chalk, 2.2);
  }
  for (const key of state.keys) {
    if (!key.taken && state.explored.has(key.cy * state.maze.cols + key.cx)) dot(key.cx, key.cy, PALETTE.gold, 3.6);
  }
  if (state.explored.has(state.exit.cy * state.maze.cols + state.exit.cx) || state.mode === 'complete') {
    dot(state.exit.cx, state.exit.cy, PALETTE.exit, 4.6);
    ctx.fillStyle = PALETTE.exit;
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('EXIT', ox + (state.exit.cx + 0.5) * cell - 7, oy + (state.exit.cy + 0.5) * cell + 4);
  }
  const pc = { cx: Math.floor(state.player.x / 2), cy: Math.floor(state.player.y / 2) };
  dot(pc.cx, pc.cy, '#ffffff', 4);
  ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ox + (pc.cx + 0.5) * cell, oy + (pc.cy + 0.5) * cell, 6.5, 0, 6.29);
  ctx.stroke();
}

function meter(ctx, x, y, w, fraction, color, label) {
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(ctx, x, y, w, 10, 5); ctx.fill();
  ctx.fillStyle = color;
  if (fraction > 0.01) { roundRect(ctx, x, y, w * clamp(fraction, 0, 1), 10, 5); ctx.fill(); }
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y - 4);
}

function drawHud(ctx, state) {
  ctx.fillStyle = 'rgba(8,13,26,0.92)';
  ctx.fillRect(0, 0, W, VIEW.hud);
  ctx.fillStyle = PALETTE.panelEdge;
  ctx.fillRect(0, VIEW.hud - 1, W, 1);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.moon;
  ctx.font = 'bold 21px Georgia, serif';
  ctx.fillText('Lanternwick Hollow', 18, 28);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(state.depth.name, 18, 50);
  const stats = [
    ['TIME', formatTime(state.time + state.penalty)],
    ['STEPS', String(state.steps)],
    ['RETRACES', String(state.retraces)],
    ['MOON KEYS', `${state.keysHeld} / ${state.keys.length}`],
    ['CHALK', String(state.chalkLeft)],
  ];
  let x = 330;
  for (const [label, value] of stats) {
    ctx.fillStyle = PALETTE.dim;
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(label, x, 22);
    ctx.fillStyle = label === 'MOON KEYS' && state.keysHeld >= state.keys.length ? PALETTE.exit : PALETTE.ink;
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(value, x, 52);
    x += label === 'MOON KEYS' ? 128 : 104;
  }
  meter(ctx, 872, 38, 120, state.oil / 100, '#e8873a', 'LANTERN OIL');
  meter(ctx, 1012, 38, 120, state.player.stamina / 100, '#7df0c8', 'SPRINT');
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(state.muted ? 'M sound off' : 'M sound on', W - 18, 52);
}

function drawMessage(ctx, state) {
  if (!state.message || state.clock > state.messageUntil) return;
  ctx.font = '600 17px system-ui, sans-serif';
  const w = ctx.measureText(state.message).width + 44;
  panel(ctx, (W - w) / 2, H - 64, w, 42);
  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'center';
  ctx.fillText(state.message, W / 2, H - 37);
}

export const BUTTONS = {
  start: { x: 64, y: 512, w: 300, h: 56, label: 'Light the lantern  ▶' },
  next: { x: W / 2 - 170, y: 500, w: 340, h: 56, label: 'Deeper into the hollow  ▶' },
};

function drawButton(ctx, button, hover) {
  ctx.fillStyle = hover ? '#ffc857' : '#e8a93d';
  roundRect(ctx, button.x, button.y, button.w, button.h, 14); ctx.fill();
  ctx.fillStyle = '#2c1e04';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(button.label, button.x + button.w / 2, button.y + 36);
}

function drawTitle(ctx, state, mouse) {
  const grad = ctx.createLinearGradient(0, 0, 560, 0);
  grad.addColorStop(0, 'rgba(7,11,22,0.94)');
  grad.addColorStop(1, 'rgba(7,11,22,0.55)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, VIEW.hud, 620, H - VIEW.hud);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('A TIMED MAZE OF HEDGES, KEYS AND GLOOM WISPS', 64, 138);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = 'bold 58px Georgia, serif';
  ctx.fillText('Lanternwick', 62, 202);
  ctx.fillText('Hollow', 62, 264);
  ctx.fillStyle = '#d7e2f7';
  ctx.font = '18px system-ui, sans-serif';
  const lines = [
    'Find every moon key, unlock the glowing',
    'exit gate, and get out before the wisps',
    'tax your clock. Your map fills as you walk;',
    'chalk the turns you trust, sprint the straights,',
    'and mind the brambles in the dead ends.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 64, 308 + i * 27));
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('WASD / arrows move · Shift sprint · mouse aims lantern', 64, 468);
  ctx.fillText('Click / Space chalk · H guide-moth (+3s) · P pause · R restart', 64, 492);
  const hover = mouse && mouse.x > BUTTONS.start.x && mouse.x < BUTTONS.start.x + BUTTONS.start.w
    && mouse.y > BUTTONS.start.y && mouse.y < BUTTONS.start.y + BUTTONS.start.h;
  drawButton(ctx, BUTTONS.start, hover);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('Three depths, each larger and darker. Par times on the clock.', 64, 600);
}

function drawComplete(ctx, state, mouse) {
  ctx.fillStyle = 'rgba(6,10,20,0.55)';
  ctx.fillRect(0, VIEW.hud, W, H - VIEW.hud);
  const w = 560, h = 400, x = (W - w) / 2 - 120, y = 140;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.exit;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('THE GATE SWINGS WIDE', x + w / 2, y + 46);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = 'bold 46px Georgia, serif';
  ctx.fillText('Out of the Hollow!', x + w / 2, y + 102);
  const stars = state.finished?.stars ?? 1;
  ctx.font = '44px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('★'.repeat(stars) + '☆'.repeat(3 - stars), x + w / 2, y + 158);
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillStyle = '#d7e2f7';
  const rows = [
    `Time  ${formatTime(state.finished?.total ?? state.time)}   (par ${formatTime(state.depth.par)})`,
    `Steps  ${state.steps}      Retraces  ${state.retraces}`,
    `Moon keys  ${state.keysHeld} / ${state.keys.length}      Map  100% revealed`,
  ];
  rows.forEach((row, i) => ctx.fillText(row, x + w / 2, y + 208 + i * 34));
  const button = { ...BUTTONS.next, x: x + (w - BUTTONS.next.w) / 2, y: y + h - 82 };
  const hover = mouse && mouse.x > button.x && mouse.x < button.x + button.w
    && mouse.y > button.y && mouse.y < button.y + button.h;
  drawButton(ctx, button, hover);
}

export function drawScene(ctx, state, mouse) {
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, PALETTE.deep);
  bg.addColorStop(1, PALETTE.night);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const cam = cameraFor(state);
  drawFloorAndWalls(ctx, state, cam);
  drawChalkAndHint(ctx, state, cam);
  drawDarkness(ctx, state, cam);
  // Beacons and creatures glow through the fog so the exit stays findable.
  drawPickups(ctx, state, cam);
  drawExitGate(ctx, state, cam);
  drawWisps(ctx, state, cam);
  drawKeeper(ctx, state, cam, mouse);
  if (state.flash > 0) {
    ctx.fillStyle = `rgba(179,136,255,${Math.min(0.35, state.flash)})`;
    ctx.fillRect(0, 0, W, H);
  }
  drawHud(ctx, state);
  if (state.mode === 'title') drawTitle(ctx, state, mouse);
  if (state.mode === 'complete') drawComplete(ctx, state, mouse);
  drawMinimap(ctx, state);
  if (state.paused && state.mode === 'playing') {
    panel(ctx, W / 2 - 190, H / 2 - 62, 380, 124);
    ctx.fillStyle = PALETTE.ink;
    ctx.font = 'bold 34px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Paused', W / 2, H / 2 - 8);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.dim;
    ctx.fillText('The lantern waits. P to walk on.', W / 2, H / 2 + 28);
  }
  drawMessage(ctx, state);
  ctx.fillStyle = 'rgba(215,226,247,0.75)';
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  if (state.mode === 'playing') {
    ctx.fillText('WASD move · Shift sprint · click chalk · H guide-moth · P pause', 18, H - 16);
  }
}
