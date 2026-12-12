// THREADLIGHT level book: three chapters, twelve seeded labyrinths, and the
// maze mathematics every other module leans on (generation, distances, paths).

export const CHAPTERS = [
  {
    id: 'moss', name: 'I · MOSSWARD', place: 'the green undercroft',
    wall: '#256b42', wallTop: '#3da866', floor: '#14351f', floorAlt: '#1a4228',
    fog: 'rgba(4,18,10,0.66)', accent: '#7ee787', thread: '#ffe066',
    glow: '#b7ff9e', sky: '#06150d', panel: '#0a2013', ink: '#eaffea',
    motif: 'moss', blurb: 'Learn the thread. No wardens yet.',
  },
  {
    id: 'ember', name: 'II · EMBERDEEP', place: 'the furnace galleries',
    wall: '#7a3312', wallTop: '#c25e24', floor: '#38180d', floorAlt: '#45200f',
    fog: 'rgba(20,6,2,0.66)', accent: '#ffb347', thread: '#ffe9a3',
    glow: '#ff9d5c', sky: '#170a05', panel: '#241009', ink: '#fff3e0',
    motif: 'ember', blurb: 'One warden patrols. A touch costs 8 seconds.',
  },
  {
    id: 'abyss', name: 'III · ABYSSAL', place: 'the drowned vaults',
    wall: '#1a4f7a', wallTop: '#2c8ac2', floor: '#0d2a42', floorAlt: '#12354f',
    fog: 'rgba(2,10,20,0.66)', accent: '#6fd3ff', thread: '#fff3b0',
    glow: '#8be9ff', sky: '#04101c', panel: '#081c2c', ink: '#e6f6ff',
    motif: 'tide', blurb: 'Two wardens, wider dark, longer thread.',
  },
];

// cols/rows are maze cells. Difficulty grows by size, braid (loops that make
// wrong turns tempting), warden count and how far the keys stray.
export const LEVELS = [
  { name: 'First Thread', cols: 13, rows: 10,  braid: 0.04, wardens: 0, shards: 4 },
  { name: 'Moss Stair',   cols: 14, rows: 11, braid: 0.06, wardens: 0, shards: 5 },
  { name: 'Fern Hollow',  cols: 15, rows: 12, braid: 0.08, wardens: 0, shards: 5 },
  { name: 'Green Gate',   cols: 16, rows: 12, braid: 0.10, wardens: 0, shards: 6 },
  { name: 'Coal Seam',    cols: 16, rows: 13, braid: 0.08, wardens: 1, shards: 6 },
  { name: 'Furnace Row',  cols: 17, rows: 13, braid: 0.10, wardens: 1, shards: 7 },
  { name: 'Cinder Loop',  cols: 18, rows: 14, braid: 0.12, wardens: 1, shards: 7 },
  { name: 'Ember Throne', cols: 19, rows: 14, braid: 0.14, wardens: 1, shards: 8 },
  { name: 'Tide Vault',   cols: 19, rows: 15, braid: 0.10, wardens: 2, shards: 8 },
  { name: 'Drowned Choir',cols: 20, rows: 15, braid: 0.12, wardens: 2, shards: 9 },
  { name: 'Pressure Dark',cols: 21, rows: 16, braid: 0.14, wardens: 2, shards: 9 },
  { name: 'The Last Gate',cols: 22, rows: 17, braid: 0.16, wardens: 2, shards: 10 },
];

export function chapterOf(levelIndex) {
  return CHAPTERS[Math.floor(levelIndex / 4)];
}

// Deterministic PRNG so every seeded labyrinth is the same for every player
// (and every screenshot) while still feeling hand-placed.
export function seededRandom(seed) {
  let state = (seed * 2654435761) >>> 0 || 1;
  return function next() {
    state ^= state << 13; state >>>= 0;
    state ^= state >> 17;
    state ^= state << 5; state >>>= 0;
    return state / 4294967296;
  };
}

const DIRS = [
  { dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];
export { DIRS };

// Recursive-backtracker maze, then braid: knock out a few extra walls so the
// labyrinth has loops — a wrong turn can circle back instead of dead-ending,
// which is where the thread earns its keep.
export function generateMaze(levelIndex) {
  const spec = LEVELS[levelIndex];
  const rand = seededRandom(1200 + levelIndex * 977);
  const { cols, rows } = spec;
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, seen: false });
    }
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows) ? null : cells[y * cols + x];
  const stack = [at(0, rows - 1)];
  stack[0].seen = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS
      .map((d) => ({ d, next: at(cur.x + d.dx, cur.y + d.dy) }))
      .filter((o) => o.next && !o.next.seen);
    if (!options.length) { stack.pop(); continue; }
    const { d, next } = options[Math.floor(rand() * options.length)];
    cur.walls[d.wall] = false;
    next.walls[d.opposite] = false;
    next.seen = true;
    stack.push(next);
  }
  // Braid loops.
  for (const cell of cells) {
    if (rand() > spec.braid) continue;
    const closed = DIRS.filter((d) => cell.walls[d.wall] && at(cell.x + d.dx, cell.y + d.dy));
    if (!closed.length) continue;
    const d = closed[Math.floor(rand() * closed.length)];
    cell.walls[d.wall] = false;
    at(cell.x + d.dx, cell.y + d.dy).walls[d.opposite] = false;
  }

  const start = { x: 0, y: rows - 1 };
  const dist = distancesFrom(cells, cols, rows, start);
  // The gate is the farthest cell from the start: worth finding, never free.
  let gate = start, gateDist = -1;
  for (const cell of cells) {
    const d = dist[cell.y * cols + cell.x];
    if (d > gateDist) { gateDist = d; gate = { x: cell.x, y: cell.y }; }
  }
  // Three keys, spread into different thirds of the distance field and kept
  // apart from each other, so the route zig-zags instead of beelining.
  const keys = pickSpread(cells, dist, cols, rand, 3, [start, gate], gateDist * 0.35);
  const shards = pickSpread(cells, dist, cols, rand, spec.shards, [start, gate, ...keys], 4);
  const braziers = pickSpread(cells, dist, cols, rand, 4, [start, gate, ...keys], 6);
  return { spec, cols, rows, cells, start, gate, keys, shards, braziers, solution: gateDist };
}

function pickSpread(cells, dist, cols, rand, count, avoid, minDist) {
  const far = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  const pool = cells
    .filter((c) => dist[c.y * cols + c.x] >= minDist)
    .filter((c) => avoid.every((a) => far(c, a) >= 3))
    .map((c) => ({ c, jitter: rand() }))
    .sort((a, b) => b.jitter - a.jitter)
    .map((o) => o.c);
  const picked = [];
  for (const cell of pool) {
    if (picked.length >= count) break;
    if (picked.every((p) => far(p, cell) >= 4)) picked.push({ x: cell.x, y: cell.y });
  }
  // Relax spacing if the maze was too tight to satisfy it.
  for (const cell of pool) {
    if (picked.length >= count) break;
    if (!picked.some((p) => p.x === cell.x && p.y === cell.y)) picked.push({ x: cell.x, y: cell.y });
  }
  return picked;
}

export function neighboursOf(cells, cols, rows, x, y) {
  const cell = cells[y * cols + x];
  const out = [];
  for (const d of DIRS) {
    if (cell.walls[d.wall]) continue;
    const nx = x + d.dx, ny = y + d.dy;
    if (nx >= 0 && ny >= 0 && nx < cols && ny < rows) out.push({ x: nx, y: ny });
  }
  return out;
}

export function distancesFrom(cells, cols, rows, from) {
  const dist = new Array(cols * rows).fill(-1);
  const queue = [from];
  dist[from.y * cols + from.x] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const n of neighboursOf(cells, cols, rows, cur.x, cur.y)) {
      if (dist[n.y * cols + n.x] === -1) {
        dist[n.y * cols + n.x] = dist[cur.y * cols + cur.x] + 1;
        queue.push(n);
      }
    }
  }
  return dist;
}

// Shortest open route between two cells (mouse pathfinding, warden patrols,
// and the solvability proof in the test harness all share this).
export function findPath(maze, from, to) {
  const { cells, cols, rows } = maze;
  const prev = new Map();
  const key = (p) => p.y * cols + p.x;
  const queue = [from];
  prev.set(key(from), null);
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    if (cur.x === to.x && cur.y === to.y) break;
    for (const n of neighboursOf(cells, cols, rows, cur.x, cur.y)) {
      if (!prev.has(key(n))) { prev.set(key(n), cur); queue.push(n); }
    }
  }
  if (!prev.has(key(to))) return null;
  const path = [];
  let cur = to;
  while (cur) { path.push(cur); cur = prev.get(key(cur)); }
  return path.reverse();
}

// Par for the star rating: the honest route start -> keys (best order) -> gate.
export function parSteps(maze) {
  const stops = [maze.start, ...maze.keys, maze.gate];
  let best = Infinity;
  const orders = [
    [0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0],
  ];
  for (const order of orders) {
    let total = 0, from = maze.start, ok = true;
    for (const i of order) {
      const leg = findPath(maze, from, maze.keys[i]);
      if (!leg) { ok = false; break; }
      total += leg.length - 1;
      from = maze.keys[i];
    }
    if (!ok) continue;
    const last = findPath(maze, from, maze.gate);
    if (last) best = Math.min(best, total + last.length - 1);
  }
  return Number.isFinite(best) ? best : maze.solution;
}
