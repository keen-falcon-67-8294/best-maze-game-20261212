// Boot, the frame loop and mode changes for Lanternwick Hollow.
import { VIEW } from './config.js';
import { createRun, updateRun, dropChalk, askHint, say } from './world.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { drawScene, BUTTONS } from './render.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');
const audio = createAudio();
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seedParam = Number(params.get('seed'));

let depthIndex = 0;
let seed = Number.isFinite(seedParam) && seedParam > 0 ? seedParam : 20261212;
let state = createRun(depthIndex, seed);
if (shot) applyShot(state, shot);

function announce(text) { if (status) status.textContent = text; }

function startRun() {
  audio.unlock();
  if (state.mode === 'complete') {
    depthIndex = (depthIndex + 1) % 3;
    seed += 101;
    state = createRun(depthIndex, seed);
  }
  state.mode = 'playing';
  state.paused = false;
  say(state, 'Find the moon keys. The gate sleeps until every key is yours.');
  announce('Run started. Find the moon keys and reach the exit gate.');
  audio.click();
}

function restartRun() {
  seed += 17;
  state = createRun(depthIndex, seed);
  state.mode = 'playing';
  say(state, 'A fresh hedge grows around you.');
  announce('New maze generated.');
}

function inside(button, mouse) {
  return mouse.x > button.x && mouse.x < button.x + button.w
    && mouse.y > button.y && mouse.y < button.y + button.h;
}

const input = createInput(canvas, VIEW, (action, mouse) => {
  if (shot) return;
  if (action === 'click') {
    audio.unlock();
    if (state.mode === 'title' && inside(BUTTONS.start, mouse)) startRun();
    else if (state.mode === 'complete') startRun();
    else if (state.mode === 'playing' && dropChalk(state)) audio.chalk();
  }
  if (action === 'confirm' && state.mode !== 'playing') startRun();
  if (action === 'next' && state.mode === 'complete') startRun();
  if (action === 'chalk' && dropChalk(state)) audio.chalk();
  if (action === 'hint' && askHint(state)) audio.key();
  if (action === 'pause' && state.mode === 'playing') state.paused = !state.paused;
  if (action === 'mute') { audio.setMuted(!audio.isMuted()); state.muted = audio.isMuted(); }
  if (action === 'restart' && state.mode === 'playing') restartRun();
});

const EVENT_SOUNDS = {
  key: () => { audio.key(); if (state.keysHeld >= state.keys.length) audio.gate(); },
  oil: () => audio.oil(),
  chalk: () => audio.chalk(),
  bramble: () => audio.bramble(),
  wisp: () => audio.wisp(),
  win: () => { audio.win(); announce('You escaped the hollow.'); },
};

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) {
    for (const event of updateRun(state, dt, input)) EVENT_SOUNDS[event]?.();
  }
  drawScene(ctx, state, input.mouse);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
