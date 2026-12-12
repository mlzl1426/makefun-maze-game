// THREADLIGHT game loop and rules.
//
// You are the thread-runner: every cell you enter extends a glowing thread
// behind you, three golden keys unlock the gate, braziers push back the fog
// map, wardens tax your clock, and the whole run is timed and step-counted.

import { LEVELS, chapterOf, generateMaze, findPath, parSteps } from './levels.js';
import { VIEW, BUTTONS, atlasCardRect, cellGeometry, drawScene } from './render.js';
import { sfx } from './audio.js';

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);

const SAVE_KEY = 'threadlight-progress-v1';
function loadProgress() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (raw && Array.isArray(raw.stars)) return raw;
  } catch { /* file:// or private mode: play unsaved */ }
  return { stars: new Array(12).fill(0), unlocked: 0 };
}
function saveProgress() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ stars: state.stars, unlocked: state.unlocked })); } catch { /* unsaved is fine */ }
}

const progress = loadProgress();
const state = {
  screen: 'atlas',
  levelIndex: 0,
  maze: generateMaze(0),
  par: 0,
  player: { x: 0, y: 0, px: 0, py: 0, face: { x: 1, y: 0 } },
  trail: [],
  explored: new Set(),
  keysGot: new Set(),
  shardsGot: new Set(),
  braziersLit: new Set(),
  wardens: [],
  steps: 0,
  timeMs: 0,
  penaltyMs: 0,
  startedAt: 0,
  running: false,
  message: null,
  floaters: [],
  particles: [],
  hintPath: null,
  hintUntil: 0,
  hoverButton: null,
  hoverCard: -1,
  stars: progress.stars,
  unlocked: progress.unlocked,
  result: null,
};

let moveQueue = [];       // cells still to walk (keyboard repeats or click path)
let moveFrom = null;      // animation endpoints for the current step
let moveTo = null;
let moveT = 1;
const STEP_MS = 118;
let lastFrame = performance.now();
let dragTarget = null;

function startLevel(index) {
  state.levelIndex = index;
  state.maze = generateMaze(index);
  state.par = parSteps(state.maze);
  const { start } = state.maze;
  state.player = { x: start.x, y: start.y, px: start.x, py: start.y, face: { x: 1, y: 0 } };
  state.trail = [{ ...start }];
  state.explored = new Set();
  state.keysGot = new Set();
  state.shardsGot = new Set();
  state.braziersLit = new Set();
  state.steps = 0;
  state.timeMs = 0;
  state.penaltyMs = 0;
  state.running = false;
  state.result = null;
  state.hintPath = null;
  state.floaters = [];
  state.particles = [];
  moveQueue = [];
  moveFrom = moveTo = null;
  moveT = 1;
  state.wardens = spawnWardens();
  revealAround(start.x, start.y, 2);
  // The gate beacon is always marked on the fog map: worth finding, never hidden.
  revealAround(state.maze.gate.x, state.maze.gate.y, 1);
  state.screen = 'playing';
  say(`${LEVELS[index].name} — find 3 keys`, 2200);
}

function spawnWardens() {
  const count = LEVELS[state.levelIndex].wardens;
  const wardens = [];
  const { maze } = state;
  const corners = [
    { x: maze.cols - 1, y: 0 }, { x: 0, y: 0 },
    { x: maze.cols - 1, y: maze.rows - 1 }, { x: Math.floor(maze.cols / 2), y: 0 },
  ];
  for (let i = 0; i < count; i++) {
    const home = corners[i % corners.length];
    wardens.push({
      x: home.x, y: home.y, px: home.x, py: home.y,
      path: [], t: 1, from: home, phase: i * 2.3, cooldown: 0,
    });
  }
  return wardens;
}

function say(text, ms = 1800) {
  state.message = { text, until: performance.now() + ms };
}

function revealAround(cx, cy, radius) {
  const { cols, rows } = state.maze;
  for (let y = cy - radius; y <= cy + radius; y++) {
    for (let x = cx - radius; x <= cx + radius; x++) {
      if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
      if (Math.abs(x - cx) + Math.abs(y - cy) <= radius + 1) state.explored.add(y * cols + x);
    }
  }
}

function cellCentre(cell) {
  const g = cellGeometry(state.maze);
  return [g.ox + (cell.x + 0.5) * g.size, g.oy + (cell.y + 0.5) * g.size];
}

function burst(cell, color, n = 16) {
  const [x, y] = cellCentre(cell);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
    const speed = 0.6 + Math.random() * 1.6;
    state.particles.push({
      x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 0.6,
      r: 2 + Math.random() * 3, life: 1, color,
    });
  }
}

function floater(cell, text, color) {
  const [x, y] = cellCentre(cell);
  state.floaters.push({ x, y: y - 18, text, color, life: 1.4 });
}

function tryStep(dx, dy) {
  const { maze, player } = state;
  const cell = maze.cells[player.y * maze.cols + player.x];
  const wall = dx === 1 ? 'e' : dx === -1 ? 'w' : dy === 1 ? 's' : 'n';
  player.face = { x: dx, y: dy };
  if (cell.walls[wall]) { sfx.bump(); return false; }
  queueWalk([{ x: player.x + dx, y: player.y + dy }]);
  return true;
}

function queueWalk(path) {
  if (!path || !path.length) return;
  if (!state.running) { state.running = true; state.startedAt = performance.now() - state.timeMs; }
  moveQueue = path.slice();
}

function walkTo(target) {
  const path = findPath(state.maze, { x: state.player.x, y: state.player.y }, target);
  if (path && path.length > 1) queueWalk(path.slice(1));
}

function enterCell(cell) {
  const { maze } = state;
  state.player.x = cell.x;
  state.player.y = cell.y;
  state.steps++;
  state.trail.push({ x: cell.x, y: cell.y });
  if (state.trail.length > 900) state.trail.splice(0, state.trail.length - 900);
  revealAround(cell.x, cell.y, 2);
  sfx.step();

  maze.keys.forEach((key, i) => {
    if (key.x === cell.x && key.y === cell.y && !state.keysGot.has(i)) {
      state.keysGot.add(i);
      burst(cell, '#ffd166', 22);
      floater(cell, `KEY ${state.keysGot.size}/3`, '#ffd166');
      if (state.keysGot.size >= 3) {
        sfx.gateOpen();
        say('GATE OPEN — ESCAPE!', 2600);
        revealAround(maze.gate.x, maze.gate.y, 2);
      } else {
        sfx.key(state.keysGot.size);
        say(`Key ${state.keysGot.size} of 3`, 1400);
      }
    }
  });
  maze.shards.forEach((shard, i) => {
    if (shard.x === cell.x && shard.y === cell.y && !state.shardsGot.has(i)) {
      state.shardsGot.add(i);
      burst(cell, '#7df9ff', 10);
      floater(cell, '+shard', '#7df9ff');
      sfx.shard();
    }
  });
  maze.braziers.forEach((brazier, i) => {
    if (brazier.x === cell.x && brazier.y === cell.y && !state.braziersLit.has(i)) {
      state.braziersLit.add(i);
      revealAround(cell.x, cell.y, 5);
      burst(cell, '#ff9d3c', 18);
      floater(cell, 'fog pushed back', '#ffb347');
      sfx.brazier();
    }
  });
  if (cell.x === maze.gate.x && cell.y === maze.gate.y) {
    if (state.keysGot.size >= 3) winLevel();
    else {
      say(`Locked — ${3 - state.keysGot.size} key${3 - state.keysGot.size === 1 ? '' : 's'} missing`, 1600);
      sfx.bump();
    }
  }
}

function winLevel() {
  state.running = false;
  moveQueue = [];
  const timeMs = state.timeMs;
  const stepRatio = state.par / Math.max(1, state.steps);
  const stars = stepRatio >= 0.82 ? 3 : stepRatio >= 0.58 ? 2 : 1;
  const score = Math.max(100,
    3000 - Math.floor(timeMs / 100) - state.steps * 6 + state.shardsGot.size * 120 + stars * 250);
  state.result = { timeMs, steps: state.steps, par: state.par, shards: state.shardsGot.size, stars, score };
  state.stars[state.levelIndex] = Math.max(state.stars[state.levelIndex] || 0, stars);
  state.unlocked = Math.min(11, Math.max(state.unlocked, state.levelIndex + 1));
  saveProgress();
  burst(state.maze.gate, '#ffe066', 42);
  state.floaters = [];
  state.message = null;
  sfx.win();
  state.screen = 'won';
}

function showHint() {
  const target = state.keysGot.size >= 3
    ? state.maze.gate
    : state.maze.keys.find((_, i) => !state.keysGot.has(i));
  if (!target) return;
  const path = findPath(state.maze, { x: state.player.x, y: state.player.y }, target);
  state.hintPath = path;
  state.hintUntil = performance.now() + 2600;
  state.penaltyMs += 3000;
  state.timeMs += 3000;
  say('Hint shown · +3s', 1300);
  sfx.click();
}

function update(now, dt) {
  if (state.screen !== 'playing') return;
  if (state.running) state.timeMs = now - state.startedAt + state.penaltyMs * 0; // penalty folded in below
  // Player step animation.
  if (moveT < 1 && moveFrom && moveTo) {
    moveT = Math.min(1, moveT + dt / STEP_MS);
    const ease = moveT * moveT * (3 - 2 * moveT);
    state.player.px = moveFrom.x + (moveTo.x - moveFrom.x) * ease;
    state.player.py = moveFrom.y + (moveTo.y - moveFrom.y) * ease;
    if (moveT >= 1) {
      const arrived = moveTo;
      moveFrom = moveTo = null;
      enterCell(arrived);
    }
  } else if (moveQueue.length) {
    const next = moveQueue.shift();
    moveFrom = { x: state.player.x, y: state.player.y };
    moveTo = next;
    moveT = 0;
    state.player.face = { x: next.x - moveFrom.x, y: next.y - moveFrom.y };
  }
  updateWardens(dt);
  // Particles & floaters.
  for (const p of state.particles) { p.x += p.vx; p.y += p.vy; p.vy += 0.03; p.life -= dt / 700; }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const f of state.floaters) { f.y -= dt * 0.035; f.life -= dt / 1100; }
  state.floaters = state.floaters.filter((f) => f.life > 0);
}

function updateWardens(dt) {
  const speed = state.levelIndex >= 8 ? 460 : 540; // ms per cell
  for (const warden of state.wardens) {
    if (warden.cooldown > 0) warden.cooldown -= dt;
    if (warden.t < 1) {
      warden.t = Math.min(1, warden.t + dt / speed);
      const ease = warden.t;
      warden.px = warden.from.x + (warden.x - warden.from.x) * ease;
      warden.py = warden.from.y + (warden.y - warden.from.y) * ease;
    } else {
      if (!warden.path.length) {
        // Patrol toward a far random cell; chase briefly when close.
        const distToPlayer = Math.abs(warden.x - state.player.x) + Math.abs(warden.y - state.player.y);
        const target = distToPlayer <= 5
          ? { x: state.player.x, y: state.player.y }
          : { x: Math.floor(Math.random() * state.maze.cols), y: Math.floor(Math.random() * state.maze.rows) };
        const path = findPath(state.maze, { x: warden.x, y: warden.y }, target);
        warden.path = path ? path.slice(1) : [];
      }
      const next = warden.path.shift();
      if (next) {
        warden.from = { x: warden.x, y: warden.y };
        warden.x = next.x; warden.y = next.y;
        warden.t = 0;
      }
    }
    // A touch taxes the clock and throws you back along your own thread.
    if (warden.cooldown <= 0 && state.running &&
        Math.abs(warden.px - state.player.px) < 0.45 &&
        Math.abs(warden.py - state.player.py) < 0.45) {
      warden.cooldown = 2500;
      state.penaltyMs += 8000;
      state.timeMs += 8000;
      state.startedAt -= 8000;
      floater(state.player, '+8s WARDEN!', '#ff7070');
      burst(state.player, '#ff5252', 20);
      sfx.warden();
      say('Warden touch · +8 seconds', 1700);
    }
  }
}

// ---- input ---------------------------------------------------------------
const KEY_DIRS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};
const held = new Set();

window.addEventListener('keydown', (event) => {
  if (KEY_DIRS[event.code]) {
    event.preventDefault();
    held.add(event.code);
    if (state.screen === 'playing' && moveT >= 1 && !moveQueue.length) {
      const [dx, dy] = KEY_DIRS[event.code];
      tryStep(dx, dy);
    }
    return;
  }
  if (event.code === 'KeyM') { state.screen = 'atlas'; sfx.click(); }
  else if (event.code === 'KeyR' && state.screen !== 'atlas') startLevel(state.levelIndex);
  else if (event.code === 'KeyH' && state.screen === 'playing') showHint();
  else if (event.code === 'KeyP' || event.code === 'Escape') {
    if (state.screen === 'playing') { state.screen = 'paused'; state.pausedAt = performance.now(); }
    else if (state.screen === 'paused') resume();
  } else if (event.code === 'Enter') {
    if (state.screen === 'won') {
      if (state.levelIndex < 11) startLevel(state.levelIndex + 1);
      else state.screen = 'atlas';
    } else if (state.screen === 'atlas') startLevel(Math.min(state.unlocked, 11));
  }
});
window.addEventListener('keyup', (event) => held.delete(event.code));

function resume() {
  if (state.running && state.pausedAt) state.startedAt += performance.now() - state.pausedAt;
  state.screen = 'playing';
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (VIEW.w / rect.width),
    y: (event.clientY - rect.top) * (VIEW.h / rect.height),
  };
}

function cellAtPoint(point) {
  const g = cellGeometry(state.maze);
  const x = Math.floor((point.x - g.ox) / g.size);
  const y = Math.floor((point.y - g.oy) / g.size);
  if (x < 0 || y < 0 || x >= state.maze.cols || y >= state.maze.rows) return null;
  return { x, y };
}

canvas.addEventListener('pointermove', (event) => {
  const point = canvasPoint(event);
  state.hoverButton = BUTTONS.find((b) => point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h)?.id || null;
  state.hoverCard = -1;
  if (state.screen === 'atlas') {
    for (let i = 0; i < 12; i++) {
      const r = atlasCardRect(i);
      if (point.x >= r.x && point.x <= r.x + r.w && point.y >= r.y && point.y <= r.y + r.h) state.hoverCard = i;
    }
  }
  if (dragTarget && state.screen === 'playing') {
    const cell = cellAtPoint(point);
    if (cell && (cell.x !== dragTarget.x || cell.y !== dragTarget.y)) {
      dragTarget = cell;
      walkTo(cell);
    }
  }
});

canvas.addEventListener('pointerdown', (event) => {
  const point = canvasPoint(event);
  if (state.screen === 'atlas') {
    for (let i = 0; i < 12; i++) {
      const r = atlasCardRect(i);
      if (point.x >= r.x && point.x <= r.x + r.w && point.y >= r.y && point.y <= r.y + r.h) {
        if (i <= state.unlocked) { sfx.click(); startLevel(i); }
        else say('Locked — escape the previous labyrinth', 1500);
        return;
      }
    }
    return;
  }
  const button = BUTTONS.find((b) => point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h);
  if (button) {
    if (button.id === 'hint' && state.screen === 'playing') showHint();
    else if (button.id === 'restart') startLevel(state.levelIndex);
    else if (button.id === 'atlas') state.screen = 'atlas';
    return;
  }
  if (state.screen === 'won') {
    if (state.levelIndex < 11) startLevel(state.levelIndex + 1);
    else state.screen = 'atlas';
    return;
  }
  if (state.screen === 'paused') { resume(); return; }
  const cell = cellAtPoint(point);
  if (cell) { dragTarget = cell; walkTo(cell); }
});
window.addEventListener('pointerup', () => { dragTarget = null; });

// Held-key continuous movement, checked each frame for a responsive feel.
function pollHeldKeys() {
  if (state.screen !== 'playing' || moveT < 1 || moveQueue.length) return;
  for (const code of held) {
    const [dx, dy] = KEY_DIRS[code];
    if (tryStep(dx, dy)) return;
  }
}

// ---- demo states for reproducible screenshots -----------------------------
// ?demo=cover|ember|abyss|atlas|won — walks a real route through the maze
// instantly (same enterCell rules), so screenshots are honest game frames.
function demoWalk(targets) {
  for (const target of targets) {
    const path = findPath(state.maze, { x: state.player.x, y: state.player.y }, target);
    if (!path) continue;
    for (const cell of path.slice(1)) {
      state.player.px = cell.x; state.player.py = cell.y;
      enterCell(cell);
      if (state.screen === 'won') return;
    }
  }
}

function setupDemo() {
  const demo = params.get('demo');
  if (!demo) return;
  if (demo === 'atlas') {
    state.stars = [3, 3, 2, 3, 2, 3, 2, 0, 0, 0, 0, 0];
    state.unlocked = 7;
    state.screen = 'atlas';
    return;
  }
  const levelByDemo = { cover: 5, ember: 6, abyss: 9, won: 3, moss: 2 };
  const index = levelByDemo[demo] ?? 0;
  state.unlocked = Math.max(state.unlocked, index);
  startLevel(index);
  state.running = true;
  if (demo === 'won') {
    demoWalk([...state.maze.keys, state.maze.gate]);
    state.timeMs = 74000;
    if (state.result) state.result.timeMs = 74000;
    return;
  }
  // Cover/ember/abyss: collect two keys, light a brazier, head for the third
  // so the thread covers most of the maze and the HUD is full.
  const [k1, k2, k3] = state.maze.keys;
  demoWalk([k1, state.maze.braziers[0], k2]);
  const leg = findPath(state.maze, { x: state.player.x, y: state.player.y }, k3);
  if (leg) demoWalk([leg[Math.floor(leg.length * 0.55)]]);
  // Park a warden a few steps back along the thread, in view and threatening.
  if (state.wardens.length) {
    const spot = state.trail[Math.max(0, state.trail.length - 7)] || state.player;
    const w = state.wardens[0];
    w.x = w.px = spot.x; w.y = w.py = spot.y; w.from = { ...spot }; w.path = []; w.t = 1; w.cooldown = 999999;
    if (state.wardens[1]) {
      const spot2 = state.trail[Math.floor(state.trail.length / 3)] || state.player;
      const w2 = state.wardens[1];
      w2.x = w2.px = spot2.x; w2.y = w2.py = spot2.y; w2.from = { ...spot2 }; w2.path = []; w2.t = 1; w2.cooldown = 999999;
    }
  }
  state.floaters = [];
  state.particles = [];
  state.timeMs = demo === 'cover' ? 83000 : 64000;
  state.startedAt = performance.now() - state.timeMs;
  state.message = null;
  // Freeze the clock for the screenshot while keeping the run "live".
  state.running = false;
}

setupDemo();
if (!params.get('demo')) state.screen = 'atlas';

function frame(now) {
  const dt = Math.min(50, now - lastFrame);
  lastFrame = now;
  pollHeldKeys();
  update(now, dt);
  drawScene(ctx, state, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Exposed for the local solvability harness and screenshot driver.
window.__threadlight = { state, startLevel, demoWalk, chapterOf };
