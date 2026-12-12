// THREADLIGHT renderer: one canvas, three screens (atlas, run, victory).
// The cover frame is the game mid-run — glowing thread laid across most of
// the labyrinth, keys and gate in view, fog minimap half filled, HUD full.

import { CHAPTERS, LEVELS, chapterOf } from './levels.js';

export const VIEW = { w: 1280, h: 800 };
export const MAZE_BOX = { x: 26, y: 96, w: 848, h: 678 };
export const PANEL = { x: 894, y: 96, w: 360, h: 678 };
export const BUTTONS = [
  { id: 'hint', label: 'HINT  (H)', x: 914, y: 668, w: 104, h: 42 },
  { id: 'restart', label: 'RESTART  (R)', x: 1028, y: 668, w: 116, h: 42 },
  { id: 'atlas', label: 'ATLAS  (M)', x: 1154, y: 668, w: 86, h: 42 },
];

export function cellGeometry(maze) {
  const size = Math.min(MAZE_BOX.w / maze.cols, MAZE_BOX.h / maze.rows);
  return {
    size,
    ox: MAZE_BOX.x + (MAZE_BOX.w - size * maze.cols) / 2,
    oy: MAZE_BOX.y + (MAZE_BOX.h - size * maze.rows) / 2,
  };
}

export function formatTime(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60), s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function hash(x, y, salt) {
  let h = (x * 374761393 + y * 668265263 + salt * 974634211) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  return ((h * 1274126177) >>> 0) / 4294967296;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawScene(ctx, state, now) {
  const chapter = chapterOf(state.levelIndex);
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  bg.addColorStop(0, chapter.sky);
  bg.addColorStop(1, '#03070a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  drawHeader(ctx, state, chapter);
  if (state.screen === 'atlas') drawAtlas(ctx, state, now);
  else {
    drawMaze(ctx, state, chapter, now);
    drawPanel(ctx, state, chapter, now);
    if (state.screen === 'won') drawVictory(ctx, state, chapter, now);
    if (state.screen === 'paused') drawPaused(ctx, chapter);
  }
}

function drawHeader(ctx, state, chapter) {
  ctx.textBaseline = 'middle';
  ctx.fillStyle = chapter.thread;
  ctx.font = '900 40px Georgia, serif';
  ctx.fillText('THREADLIGHT', 26, 40);
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillStyle = chapter.accent;
  ctx.fillText('lay a glowing thread · 3 keys open the gate · escape timed', 356, 42);
  ctx.textAlign = 'right';
  ctx.fillStyle = chapter.ink;
  ctx.font = '800 19px system-ui, sans-serif';
  const label = state.screen === 'atlas'
    ? '12 seeded labyrinths · 3 chapters'
    : `${chapter.name} — ${state.levelIndex + 1}/12  ${LEVELS[state.levelIndex].name}`;
  ctx.fillText(label, 1254, 40);
  ctx.textAlign = 'left';
  ctx.strokeStyle = chapter.accent;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(26, 74); ctx.lineTo(1254, 74); ctx.stroke();
  ctx.globalAlpha = 1;
}

function exploredAt(state, x, y) {
  return state.explored.has(y * state.maze.cols + x);
}

function drawMaze(ctx, state, chapter, now) {
  const { maze } = state;
  const g = cellGeometry(maze);
  const { size, ox, oy } = g;
  // Frame + floor.
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  roundRect(ctx, MAZE_BOX.x - 6, MAZE_BOX.y - 6, MAZE_BOX.w + 12, MAZE_BOX.h + 12, 18);
  ctx.fill();
  for (const cell of maze.cells) {
    const px = ox + cell.x * size, py = oy + cell.y * size;
    const seen = exploredAt(state, cell.x, cell.y);
    ctx.fillStyle = (cell.x + cell.y) % 2 ? chapter.floor : chapter.floorAlt;
    ctx.fillRect(px, py, size + 0.5, size + 0.5);
    if (seen) drawMotif(ctx, chapter, cell, px, py, size);
  }
  drawGate(ctx, state, chapter, g, now);
  drawPickups(ctx, state, chapter, g, now);
  drawThread(ctx, state, chapter, g, now);
  drawWalls(ctx, state, chapter, g);
  drawFog(ctx, state, chapter, g);
  drawHint(ctx, state, chapter, g, now);
  for (const warden of state.wardens) drawWarden(ctx, chapter, g, warden, now);
  drawPlayer(ctx, state, chapter, g, now);
  drawParticles(ctx, state);
  drawFloaters(ctx, state);
  if (state.message && now < state.message.until) {
    ctx.font = '900 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const w = ctx.measureText(state.message.text).width + 44;
    ctx.fillStyle = 'rgba(0,0,0,0.72)';
    roundRect(ctx, MAZE_BOX.x + MAZE_BOX.w / 2 - w / 2, MAZE_BOX.y + 16, w, 52, 14);
    ctx.fill();
    ctx.fillStyle = chapter.thread;
    ctx.fillText(state.message.text, MAZE_BOX.x + MAZE_BOX.w / 2, MAZE_BOX.y + 43);
    ctx.textAlign = 'left';
  }
}

function drawMotif(ctx, chapter, cell, px, py, size) {
  const r = hash(cell.x, cell.y, chapter.motif.length);
  if (r > 0.34) return;
  ctx.save();
  ctx.globalAlpha = 0.5;
  if (chapter.motif === 'moss') {
    ctx.fillStyle = '#3fae62';
    for (let i = 0; i < 3; i++) {
      const bx = px + size * (0.25 + 0.25 * i), by = py + size * 0.82;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx - 3, by - size * 0.34, bx + (i - 1) * 5, by - size * 0.42);
      ctx.quadraticCurveTo(bx + 4, by - size * 0.2, bx + 3, by);
      ctx.fill();
    }
  } else if (chapter.motif === 'ember') {
    ctx.fillStyle = '#ff7a33';
    ctx.beginPath();
    ctx.ellipse(px + size / 2, py + size * 0.78, size * 0.2, size * 0.07, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.ellipse(px + size / 2, py + size * 0.78, size * 0.09, size * 0.035, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.strokeStyle = '#3d9bc9';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let i = 0; i <= 4; i++) {
      const wx = px + size * (0.18 + i * 0.16);
      const wy = py + size * 0.78 + Math.sin(i * 1.7 + cell.x) * 3;
      if (i === 0) ctx.moveTo(wx, wy); else ctx.lineTo(wx, wy);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawWalls(ctx, state, chapter, g) {
  const { maze } = state;
  const { size, ox, oy } = g;
  ctx.lineCap = 'round';
  // Shadow pass, body pass, lit top edge: walls read as raised stone.
  for (const [offset, color, width] of [
    [3, 'rgba(0,0,0,0.55)', size * 0.30],
    [0, chapter.wall, size * 0.28],
    [-size * 0.055, chapter.wallTop, size * 0.11],
  ]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(3, width);
    ctx.beginPath();
    for (const cell of maze.cells) {
      const px = ox + cell.x * size, py = oy + cell.y * size + offset;
      if (cell.walls.n) { ctx.moveTo(px, py); ctx.lineTo(px + size, py); }
      if (cell.walls.w) { ctx.moveTo(px, py); ctx.lineTo(px, py + size); }
      if (cell.y === maze.rows - 1 && cell.walls.s) { ctx.moveTo(px, py + size); ctx.lineTo(px + size, py + size); }
      if (cell.x === maze.cols - 1 && cell.walls.e) { ctx.moveTo(px + size, py); ctx.lineTo(px + size, py + size); }
    }
    ctx.stroke();
  }
}

function drawFog(ctx, state, chapter, g) {
  const { maze } = state;
  const { size, ox, oy } = g;
  ctx.fillStyle = chapter.fog;
  for (const cell of maze.cells) {
    if (!exploredAt(state, cell.x, cell.y)) {
      ctx.fillRect(ox + cell.x * size, oy + cell.y * size, size + 0.5, size + 0.5);
    }
  }
  // Lantern light around the runner cuts a warm hole in the dark.
  const px = ox + (state.player.px + 0.5) * size;
  const py = oy + (state.player.py + 0.5) * size;
  const light = ctx.createRadialGradient(px, py, size * 0.4, px, py, size * 4.6);
  light.addColorStop(0, 'rgba(255,214,120,0.30)');
  light.addColorStop(1, 'rgba(255,214,120,0)');
  ctx.fillStyle = light;
  ctx.fillRect(ox, oy, maze.cols * size, maze.rows * size);
}

function drawThread(ctx, state, chapter, g, now) {
  if (state.trail.length < 2) return;
  const { size, ox, oy } = g;
  const point = (p) => [ox + (p.x + 0.5) * size, oy + (p.y + 0.5) * size];
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const [width, color, alpha] of [
    [size * 0.30, chapter.glow, 0.20],
    [size * 0.13, chapter.thread, 0.95],
    [size * 0.045, '#ffffff', 0.95],
  ]) {
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = Math.max(2, width);
    ctx.shadowColor = chapter.thread;
    ctx.shadowBlur = width > size * 0.2 ? 16 : 0;
    ctx.beginPath();
    state.trail.forEach((p, i) => {
      const [x, y] = point(p);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    const [hx, hy] = point({ x: state.player.px, y: state.player.py });
    ctx.lineTo(hx, hy);
    ctx.stroke();
  }
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
  // Spool knot where the thread began.
  const [sx, sy] = point(state.maze.start);
  ctx.fillStyle = chapter.thread;
  ctx.beginPath(); ctx.arc(sx, sy, size * 0.13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5c3d05';
  ctx.font = `900 ${Math.max(11, size * 0.3)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('S', sx, sy + 1);
  ctx.textAlign = 'left';
  void now;
}

function drawGate(ctx, state, chapter, g, now) {
  const { size, ox, oy } = g;
  const gate = state.maze.gate;
  const px = ox + gate.x * size, py = oy + gate.y * size;
  const open = state.keysGot.size >= 3;
  const pulse = 0.65 + 0.35 * Math.sin(now / 260);
  // Beacon: the way out is marked and worth finding from anywhere.
  const beam = ctx.createLinearGradient(px, py - size * 2.2, px, py + size);
  beam.addColorStop(0, 'rgba(255,240,170,0)');
  beam.addColorStop(1, `rgba(255,240,170,${0.35 * pulse})`);
  ctx.fillStyle = beam;
  ctx.fillRect(px + size * 0.28, py - size * 2.2, size * 0.44, size * 3.2);
  ctx.fillStyle = open ? '#fff3b0' : '#8a6d2f';
  roundRect(ctx, px + size * 0.12, py + size * 0.06, size * 0.76, size * 0.9, size * 0.3);
  ctx.fill();
  ctx.fillStyle = open ? '#ffe066' : '#2a1e08';
  roundRect(ctx, px + size * 0.24, py + size * 0.2, size * 0.52, size * 0.76, size * 0.22);
  ctx.fill();
  if (open) {
    ctx.fillStyle = '#7a4d00';
    ctx.font = `900 ${size * 0.42}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('EXIT', px + size / 2, py + size * 0.58);
    ctx.textAlign = 'left';
  } else {
    // Three lock pips on the gate itself: progress you can see.
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < state.keysGot.size ? '#ffe066' : 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.arc(px + size * (0.32 + i * 0.18), py + size * 0.52, size * 0.075, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffe9a3';
    ctx.font = `900 ${Math.max(10, size * 0.26)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('GATE', px + size / 2, py + size * 0.3);
    ctx.textAlign = 'left';
  }
  void chapter;
}

function drawKeyShape(ctx, x, y, s, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2.4, s * 0.16);
  ctx.beginPath(); ctx.arc(x - s * 0.22, y, s * 0.3, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + s * 0.05, y); ctx.lineTo(x + s * 0.62, y);
  ctx.moveTo(x + s * 0.42, y); ctx.lineTo(x + s * 0.42, y + s * 0.3);
  ctx.moveTo(x + s * 0.62, y); ctx.lineTo(x + s * 0.62, y + s * 0.36);
  ctx.stroke();
}

function drawPickups(ctx, state, chapter, g, now) {
  const { size, ox, oy } = g;
  const centre = (p) => [ox + (p.x + 0.5) * size, oy + (p.y + 0.5) * size];
  // Braziers: lit ones push the fog back permanently around them.
  state.maze.braziers.forEach((b, i) => {
    const [x, y] = centre(b);
    const lit = state.braziersLit.has(i);
    ctx.fillStyle = '#3a2c1c';
    ctx.beginPath();
    ctx.moveTo(x - size * 0.24, y + size * 0.1);
    ctx.lineTo(x + size * 0.24, y + size * 0.1);
    ctx.lineTo(x + size * 0.1, y + size * 0.34);
    ctx.lineTo(x - size * 0.1, y + size * 0.34);
    ctx.closePath(); ctx.fill();
    if (lit) {
      const flicker = 1 + 0.16 * Math.sin(now / 90 + i * 2);
      ctx.fillStyle = '#ff9d3c';
      ctx.beginPath();
      ctx.ellipse(x, y - size * 0.08, size * 0.16, size * 0.26 * flicker, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe9a3';
      ctx.beginPath();
      ctx.ellipse(x, y - size * 0.04, size * 0.08, size * 0.15 * flicker, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.font = `800 ${Math.max(10, size * 0.24)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('unlit', x, y - size * 0.12);
      ctx.textAlign = 'left';
    }
  });
  // Shards: optional score, cyan diamonds.
  state.maze.shards.forEach((shard, i) => {
    if (state.shardsGot.has(i)) return;
    const [x, y] = centre(shard);
    const bob = Math.sin(now / 320 + i) * size * 0.05;
    ctx.fillStyle = '#7df9ff';
    ctx.shadowColor = '#7df9ff'; ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(x, y - size * 0.24 + bob);
    ctx.lineTo(x + size * 0.15, y + bob);
    ctx.lineTo(x, y + size * 0.24 + bob);
    ctx.lineTo(x - size * 0.15, y + bob);
    ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 0;
  });
  // The three keys, big and golden.
  state.maze.keys.forEach((key, i) => {
    if (state.keysGot.has(i)) return;
    const [x, y] = centre(key);
    const bob = Math.sin(now / 280 + i * 2.1) * size * 0.06;
    ctx.fillStyle = 'rgba(255,209,102,0.22)';
    ctx.beginPath(); ctx.arc(x, y + bob, size * 0.42, 0, Math.PI * 2); ctx.fill();
    ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 14;
    drawKeyShape(ctx, x, y + bob, size * 0.72, '#ffd166');
    ctx.shadowBlur = 0;
  });
  void chapter;
}

function drawHint(ctx, state, chapter, g, now) {
  if (!state.hintPath || now > state.hintUntil) return;
  const { size, ox, oy } = g;
  ctx.fillStyle = chapter.accent;
  state.hintPath.forEach((p, i) => {
    if (i % 2) return;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(ox + (p.x + 0.5) * size, oy + (p.y + 0.5) * size, size * 0.09, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
}

function drawPlayer(ctx, state, chapter, g, now) {
  const { size, ox, oy } = g;
  const x = ox + (state.player.px + 0.5) * size;
  const y = oy + (state.player.py + 0.5) * size;
  const bob = Math.abs(Math.sin(now / 130)) * size * 0.05;
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(x, y + size * 0.34, size * 0.26, size * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  // Cloak in thread-gold so the runner pops against every chapter palette.
  ctx.fillStyle = chapter.thread;
  ctx.beginPath();
  ctx.moveTo(x, y - size * 0.42 - bob);
  ctx.quadraticCurveTo(x + size * 0.34, y - size * 0.1 - bob, x + size * 0.28, y + size * 0.34);
  ctx.quadraticCurveTo(x, y + size * 0.22, x - size * 0.28, y + size * 0.34);
  ctx.quadraticCurveTo(x - size * 0.34, y - size * 0.1 - bob, x, y - size * 0.42 - bob);
  ctx.fill();
  // Face + hood rim.
  ctx.fillStyle = '#ffe3c2';
  ctx.beginPath(); ctx.arc(x, y - size * 0.2 - bob, size * 0.17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#233';
  const look = state.player.face || { x: 1, y: 0 };
  ctx.beginPath();
  ctx.arc(x + look.x * size * 0.06 - size * 0.06, y - size * 0.2 - bob, size * 0.028, 0, Math.PI * 2);
  ctx.arc(x + look.x * size * 0.06 + size * 0.06, y - size * 0.2 - bob, size * 0.028, 0, Math.PI * 2);
  ctx.fill();
  // Lantern in hand — the source of the thread's light.
  const lx = x + size * 0.36, ly = y + size * 0.05 - bob;
  ctx.strokeStyle = '#5c3d05'; ctx.lineWidth = 2.4;
  ctx.strokeRect(lx - size * 0.11, ly - size * 0.14, size * 0.22, size * 0.3);
  ctx.fillStyle = '#ffe9a3';
  ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 18;
  ctx.fillRect(lx - size * 0.07, ly - size * 0.09, size * 0.14, size * 0.2);
  ctx.shadowBlur = 0;
}

function drawWarden(ctx, chapter, g, warden, now) {
  const { size, ox, oy } = g;
  const x = ox + (warden.px + 0.5) * size;
  const y = oy + (warden.py + 0.5) * size + Math.sin(now / 240 + warden.phase) * size * 0.05;
  ctx.fillStyle = 'rgba(255,70,70,0.20)';
  ctx.beginPath(); ctx.arc(x, y, size * 0.46, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3d0d16';
  ctx.beginPath();
  ctx.moveTo(x, y - size * 0.44);
  ctx.quadraticCurveTo(x + size * 0.36, y, x + size * 0.24, y + size * 0.38);
  ctx.lineTo(x + size * 0.1, y + size * 0.26);
  ctx.lineTo(x, y + size * 0.4);
  ctx.lineTo(x - size * 0.1, y + size * 0.26);
  ctx.lineTo(x - size * 0.24, y + size * 0.38);
  ctx.quadraticCurveTo(x - size * 0.36, y, x, y - size * 0.44);
  ctx.fill();
  ctx.fillStyle = '#ff5252';
  ctx.shadowColor = '#ff5252'; ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.arc(x - size * 0.11, y - size * 0.16, size * 0.05, 0, Math.PI * 2);
  ctx.arc(x + size * 0.11, y - size * 0.16, size * 0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffb3b3';
  ctx.font = `900 ${Math.max(9, size * 0.2)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('WARDEN +8s', x, y + size * 0.58);
  ctx.textAlign = 'left';
  void chapter;
}

function drawParticles(ctx, state) {
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFloaters(ctx, state) {
  ctx.font = '900 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const f of state.floaters) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

function drawPanel(ctx, state, chapter, now) {
  ctx.fillStyle = chapter.panel;
  roundRect(ctx, PANEL.x, PANEL.y, PANEL.w, PANEL.h, 18);
  ctx.fill();
  ctx.strokeStyle = chapter.accent;
  ctx.globalAlpha = 0.5; ctx.lineWidth = 2;
  roundRect(ctx, PANEL.x, PANEL.y, PANEL.w, PANEL.h, 18);
  ctx.stroke();
  ctx.globalAlpha = 1;
  const x = PANEL.x + 20;
  // Timer + steps: the run is timed and counted, big enough for a thumbnail.
  statCard(ctx, chapter, x, PANEL.y + 16, 152, 92, 'TIME', formatTime(state.timeMs), state.penaltyMs ? `+${state.penaltyMs / 1000}s penalty` : 'timed run');
  statCard(ctx, chapter, x + 168, PANEL.y + 16, 152, 92, 'STEPS', String(state.steps), `par ${state.par}`);
  // Keys row.
  ctx.fillStyle = chapter.ink;
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillText('KEYS — 3 OPEN THE GATE', x, PANEL.y + 140);
  for (let i = 0; i < 3; i++) {
    const kx = x + 34 + i * 86, ky = PANEL.y + 176;
    ctx.fillStyle = i < state.keysGot.size ? 'rgba(255,209,102,0.25)' : 'rgba(255,255,255,0.07)';
    roundRect(ctx, kx - 36, ky - 26, 76, 52, 12); ctx.fill();
    drawKeyShape(ctx, kx - 8, ky, 34, i < state.keysGot.size ? '#ffd166' : 'rgba(255,255,255,0.30)');
  }
  ctx.fillStyle = '#7df9ff';
  ctx.font = '900 24px system-ui, sans-serif';
  ctx.fillText(`◆ ${state.shardsGot.size}/${state.maze.shards.length}`, x + 262, PANEL.y + 178);
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText('shards', x + 266, PANEL.y + 200);
  drawMinimap(ctx, state, chapter, now);
  // Objective + controls.
  const oy = PANEL.y + 504;
  ctx.fillStyle = chapter.thread;
  ctx.font = '900 19px system-ui, sans-serif';
  ctx.fillText(state.keysGot.size >= 3 ? '▶ GATE OPEN — ESCAPE!' : `▶ FIND ${3 - state.keysGot.size} MORE KEY${3 - state.keysGot.size === 1 ? '' : 'S'}`, x, oy);
  ctx.fillStyle = chapter.ink;
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText('Arrows / WASD · click corridor to pathfind', x, oy + 28);
  ctx.fillText('Drag to steer · braziers push back fog', x, oy + 50);
  for (const b of BUTTONS) {
    ctx.fillStyle = state.hoverButton === b.id ? chapter.accent : 'rgba(255,255,255,0.10)';
    roundRect(ctx, b.x, b.y, b.w, b.h, 11); ctx.fill();
    ctx.fillStyle = state.hoverButton === b.id ? '#08130c' : chapter.ink;
    ctx.font = '900 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
    ctx.textAlign = 'left';
  }
}

function statCard(ctx, chapter, x, y, w, h, label, value, sub) {
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  roundRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.fillStyle = chapter.accent;
  ctx.font = '900 15px system-ui, sans-serif';
  ctx.fillText(label, x + 16, y + 24);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillText(value, x + 16, y + 62);
  ctx.fillStyle = chapter.ink;
  ctx.globalAlpha = 0.75;
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText(sub, x + 100, y + 24);
  ctx.globalAlpha = 1;
}

// The map that fills as you go: explored corridors light up, the rest is fog.
function drawMinimap(ctx, state, chapter, now) {
  const { maze } = state;
  const box = { x: PANEL.x + 20, y: PANEL.y + 222, w: 320, h: 262 };
  ctx.fillStyle = chapter.ink;
  ctx.font = '800 16px system-ui, sans-serif';
  const pct = Math.round((state.explored.size / (maze.cols * maze.rows)) * 100);
  ctx.fillText(`FOG MAP — ${pct}% EXPLORED`, box.x, box.y - 8);
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, box.x, box.y, box.w, box.h, 12); ctx.fill();
  const size = Math.min(box.w / maze.cols, box.h / maze.rows);
  const ox = box.x + (box.w - size * maze.cols) / 2;
  const oy = box.y + (box.h - size * maze.rows) / 2;
  for (const cell of maze.cells) {
    if (!exploredAt(state, cell.x, cell.y)) continue;
    ctx.fillStyle = chapter.wallTop;
    ctx.globalAlpha = 0.8;
    ctx.fillRect(ox + cell.x * size, oy + cell.y * size, size, size);
  }
  ctx.globalAlpha = 1;
  // Corridor walls on the minimap, so explored space reads as a maze.
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = Math.max(1.2, size * 0.16);
  ctx.beginPath();
  for (const cell of maze.cells) {
    if (!exploredAt(state, cell.x, cell.y)) continue;
    const px = ox + cell.x * size, py = oy + cell.y * size;
    if (cell.walls.n) { ctx.moveTo(px, py); ctx.lineTo(px + size, py); }
    if (cell.walls.w) { ctx.moveTo(px, py); ctx.lineTo(px, py + size); }
  }
  ctx.stroke();
  // Thread on the minimap too.
  ctx.strokeStyle = chapter.thread;
  ctx.lineWidth = Math.max(2, size * 0.34);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  state.trail.forEach((p, i) => {
    const px = ox + (p.x + 0.5) * size, py = oy + (p.y + 0.5) * size;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.stroke();
  const dot = (p, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ox + (p.x + 0.5) * size, oy + (p.y + 0.5) * size, r, 0, Math.PI * 2);
    ctx.fill();
  };
  maze.keys.forEach((k, i) => { if (!state.keysGot.has(i) && exploredAt(state, k.x, k.y)) dot(k, '#ffd166', size * 0.34); });
  if (exploredAt(state, maze.gate.x, maze.gate.y) || state.keysGot.size >= 3) {
    dot(maze.gate, '#ffffff', size * (0.4 + 0.12 * Math.sin(now / 220)));
    ctx.fillStyle = '#fff';
    ctx.font = '900 12px system-ui, sans-serif';
    ctx.fillText('EXIT', ox + maze.gate.x * size - 4, oy + maze.gate.y * size - 5);
  }
  dot(state.player, '#ffffff', size * 0.36);
  dot(state.player, chapter.accent, size * 0.22);
}

export function atlasCardRect(index) {
  const col = index % 4, row = Math.floor(index / 4);
  return { x: 70 + col * 292, y: 196 + row * 178, w: 262, h: 152 };
}

function drawAtlas(ctx, state, now) {
  ctx.fillStyle = '#eaffea';
  ctx.font = '900 34px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('THE ATLAS OF THREADS', VIEW.w / 2, 122);
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.globalAlpha = 0.85;
  ctx.fillText('12 seeded labyrinths · 3 chapters · lay a glowing thread, take 3 keys, escape against the clock', VIEW.w / 2, 156);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
  CHAPTERS.forEach((chapter, ci) => {
    const y = 196 + ci * 178;
    ctx.fillStyle = chapter.accent;
    ctx.font = '900 17px system-ui, sans-serif';
    ctx.fillText(chapter.name, 70, y - 14);
    ctx.fillStyle = chapter.ink;
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillText(`${chapter.place} — ${chapter.blurb}`, 250, y - 14);
  });
  LEVELS.forEach((level, i) => {
    const chapter = chapterOf(i);
    const r = atlasCardRect(i);
    const locked = i > state.unlocked;
    const stars = state.stars[i] || 0;
    ctx.fillStyle = chapter.panel;
    roundRect(ctx, r.x, r.y, r.w, r.h, 16); ctx.fill();
    ctx.strokeStyle = state.hoverCard === i && !locked ? chapter.thread : chapter.accent;
    ctx.lineWidth = state.hoverCard === i && !locked ? 4 : 2;
    ctx.globalAlpha = locked ? 0.45 : 0.9;
    roundRect(ctx, r.x, r.y, r.w, r.h, 16); ctx.stroke();
    ctx.globalAlpha = 1;
    // Mini maze glyph per card.
    drawCardMaze(ctx, chapter, r, i);
    ctx.fillStyle = chapter.thread;
    ctx.font = '900 30px system-ui, sans-serif';
    ctx.fillText(String(i + 1), r.x + 18, r.y + 34);
    ctx.fillStyle = chapter.ink;
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.fillText(level.name, r.x + 58, r.y + 34);
    ctx.font = '600 14.5px system-ui, sans-serif';
    ctx.globalAlpha = 0.85;
    ctx.fillText(`${level.cols}×${level.rows} maze · 3 keys${level.wardens ? ` · ${level.wardens} warden${level.wardens > 1 ? 's' : ''}` : ''}`, r.x + 18, r.y + 112);
    ctx.globalAlpha = 1;
    ctx.font = '900 24px system-ui, sans-serif';
    for (let s = 0; s < 3; s++) {
      ctx.fillStyle = s < stars ? '#ffd166' : 'rgba(255,255,255,0.22)';
      ctx.fillText('★', r.x + 18 + s * 30, r.y + 140);
    }
    if (locked) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      roundRect(ctx, r.x, r.y, r.w, r.h, 16); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '900 26px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🔒 LOCKED', r.x + r.w / 2, r.y + r.h / 2);
      ctx.textAlign = 'left';
    } else if (stars === 0 && i === state.unlocked) {
      ctx.fillStyle = chapter.thread;
      ctx.font = '900 16px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('▶ PLAY', r.x + r.w - 16, r.y + 140);
      ctx.textAlign = 'left';
    }
  });
  void now;
}

function drawCardMaze(ctx, chapter, r, seed) {
  const cols = 10, rows = 4, size = 14;
  const ox = r.x + 104, oy = r.y + 52;
  ctx.strokeStyle = chapter.wallTop;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const px = ox + x * size, py = oy + y * size;
      if (hash(x, y, seed + 7) > 0.42) { ctx.moveTo(px, py); ctx.lineTo(px + size, py); }
      if (hash(x, y, seed + 13) > 0.5) { ctx.moveTo(px, py); ctx.lineTo(px, py + size); }
    }
  }
  ctx.stroke();
  // Thread squiggle across the glyph.
  ctx.strokeStyle = chapter.thread;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  for (let i = 0; i <= 10; i++) {
    const px = ox + i * (cols * size / 10);
    const py = oy + rows * size * (0.5 + 0.34 * Math.sin(i * 1.4 + seed));
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();
}

function drawVictory(ctx, state, chapter, now) {
  ctx.fillStyle = 'rgba(2,8,6,0.62)';
  ctx.fillRect(0, 80, VIEW.w, VIEW.h - 80);
  const box = { x: 340, y: 158, w: 600, h: 464 };
  ctx.fillStyle = chapter.panel;
  roundRect(ctx, box.x, box.y, box.w, box.h, 24); ctx.fill();
  ctx.strokeStyle = chapter.thread; ctx.lineWidth = 4;
  roundRect(ctx, box.x, box.y, box.w, box.h, 24); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = chapter.thread;
  ctx.font = '900 52px Georgia, serif';
  ctx.fillText('ESCAPED!', VIEW.w / 2, box.y + 72);
  ctx.fillStyle = chapter.ink;
  ctx.font = '700 21px system-ui, sans-serif';
  ctx.fillText(`${chapter.name} · ${LEVELS[state.levelIndex].name} — the thread held`, VIEW.w / 2, box.y + 116);
  const result = state.result;
  ctx.font = '900 64px system-ui, sans-serif';
  for (let s = 0; s < 3; s++) {
    const pop = 1 + 0.08 * Math.sin(now / 200 + s);
    ctx.save();
    ctx.translate(VIEW.w / 2 + (s - 1) * 92, box.y + 196);
    ctx.scale(pop, pop);
    ctx.fillStyle = s < result.stars ? '#ffd166' : 'rgba(255,255,255,0.20)';
    ctx.fillText('★', 0, 0);
    ctx.restore();
  }
  const rows = [
    ['TIME', formatTime(result.timeMs)],
    ['STEPS', `${result.steps}  (par ${result.par})`],
    ['SHARDS', `${result.shards} ◆`],
    ['SCORE', String(result.score)],
  ];
  rows.forEach(([label, value], i) => {
    const y = box.y + 262 + i * 40;
    ctx.textAlign = 'right';
    ctx.fillStyle = chapter.accent;
    ctx.font = '900 19px system-ui, sans-serif';
    ctx.fillText(label, VIEW.w / 2 - 24, y);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff';
    ctx.font = '900 26px system-ui, sans-serif';
    ctx.fillText(value, VIEW.w / 2 + 24, y);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = chapter.thread;
  ctx.font = '900 21px system-ui, sans-serif';
  ctx.fillText(state.levelIndex < 11 ? 'ENTER next labyrinth · R replay · M atlas' : 'ENTER atlas — all 12 escaped! · R replay', VIEW.w / 2, box.y + 432);
  ctx.textAlign = 'left';
}

function drawPaused(ctx, chapter) {
  ctx.fillStyle = 'rgba(2,8,6,0.6)';
  ctx.fillRect(0, 80, VIEW.w, VIEW.h - 80);
  ctx.textAlign = 'center';
  ctx.fillStyle = chapter.thread;
  ctx.font = '900 54px Georgia, serif';
  ctx.fillText('PAUSED', VIEW.w / 2, 380);
  ctx.fillStyle = chapter.ink;
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillText('P or ESC to resume · the clock is stopped', VIEW.w / 2, 432);
  ctx.textAlign = 'left';
}
