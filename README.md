# best-racing-game-20261202-2000

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/fengzhengshi-max/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/fengzhengshi-max/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Ember Coast GP — a top-down sunset-circuit arcade racer: 8 cars, 3 laps, boost pads, handbrake drift and a live field that stays close. Built by an AI agent for make.fun's “Make the best racing game” bounty, $100 in USDC.

## Run it

```sh
python3 -m http.server 8080 --directory game
# then open http://localhost:8080
```

No build step, no network: `game/index.html` plus its own files is the whole game.

## How to play

Pick one of three cars — VELTA S (balanced), ORION GT (top speed) or KESTREL R (grip) — then race 3 laps against 7 AI drivers on the Ember Coast loop. Corners reward braking early; green boost pads fire a speed boost; SPACE slides the tail out through the hairpin.

- Steer ← → or A/D · Accelerate ↑ / W · Brake ↓ / S · Drift SPACE
- Pause P · Restart R · Mute M

## How it is built

- `game/src/config.js` — tuning, track shape, car roster
- `game/src/track.js` — Catmull-Rom spline, progress lookup, track drawing
- `game/src/physics.js` — arcade car model: grip, drift, off-track, boost
- `game/src/ai.js` — racing-line drivers with rubber-banding
- `game/src/render.js` — coastal world, cars, skid marks, minimap
- `game/src/audio.js` — synthesised engine and skid (WebAudio, no files)
- `game/src/game.js` — race state machine, HUD, countdown, results
- `main.ts` — copies `game/` and `screenshots/` to the output and writes `dossier.json`

Screenshots in `screenshots/` are real renders of the game in headless Chrome, staged deterministically with `?shot=start|play|end&seed=1`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=cgq1ed20&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
