# THREADLIGHT — 12 seeded labyrinths in 3 chapters, lay a glowing thread, 3 keys open the gate, fog minimap fills as you explore, timed escape

[![make.fun bounty](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/mlzl1426/makefun-maze-game/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/mlzl1426/makefun-maze-game/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

You are the thread-runner. Every corridor you walk extends a glowing thread
behind you, so a wrong turn is never invisible — it is written in light.
Three golden keys unlock the beacon-lit gate, braziers push back the fog,
and the minimap fills in only where you have actually been. Every run is
timed and step-counted against par, and rated up to three stars.

## The labyrinths

- **12 seeded mazes in 3 chapters** — Mossward (green, no wardens),
  Emberdeep (furnace orange, one patrolling warden), Abyssal (drowned blue,
  two wardens). Same seed, same maze, for every player.
- Mazes grow from 13×10 to 22×17 cells and braid more loops as you go, so
  wrong turns circle back instead of dead-ending — the thread tells you
  where you have already been.
- The gate always sits at the farthest cell from the start, marked by a
  beacon; its three lock pips fill as you collect keys.
- A warden touch costs **+8 seconds**; a hint costs **+3 seconds** and
  dots the route to the next key. Cyan shards are optional score.

## Controls

- **Arrow keys / WASD** — move (hold to keep walking)
- **Mouse click** a corridor — pathfind there; **drag** to steer
- **H** hint · **R** restart · **M** atlas · **P / Esc** pause · **Enter** next

Progress (stars and unlocks) is saved in `localStorage`.

## Run it

Static files, no build step, no network: serve `game/` with any static
server (or open `game/index.html`) in desktop Chrome.

Hand-in: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` copies
`game/` and `screenshots/` to `out/` and writes `out/dossier.json`.

## Layout

- `game/index.html` — page shell and canvas
- `game/src/levels.js` — chapters, the 12 level specs, seeded maze
  generation, BFS distances/paths, par calculation
- `game/src/game.js` — rules, input, wardens, timer, demo states
- `game/src/render.js` — atlas / run / victory rendering, fog minimap, HUD
- `game/src/audio.js` — WebAudio synth sound effects, no assets
- `main.ts` — dossier hand-in via `vendor/makefun-game.ts` (kit copy)

MIT licensed. Original name, art and code; no third-party libraries.
