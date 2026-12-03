# Build plan — Ember Coast GP (best-racing-game-20261202-2000)

## Game
Original top-down 2D arcade racer, canvas 2D, no libraries, no network.
Sunset coastal circuit: one recognisable loop track (Catmull-Rom spline),
8 cars (player + 7 AI), 3 laps, countdown start, boost pads, off-track
slowdown, handbrake drift with skid marks, live position / lap / speed /
timer / best lap, minimap, results screen.

- Cars play differently: 3 player cars (balanced / top speed / acceleration).
- Corners reward braking early: target-speed AI + grip model; rubber-band
  keeps the field close for a whole race.
- Original art, names, colours. No copied assets, no external requests.

## Files
- `game/index.html` — page, HUD DOM, canvas
- `game/style.css` — interface styling (sunset palette, system fonts)
- `game/src/config.js` — tuning constants, track control points, cars
- `game/src/random.js` — seeded RNG (mulberry32, deterministic)
- `game/src/track.js` — spline sampling, progress lookup, track drawing
- `game/src/physics.js` — car step, off-track, boost pads, car collisions
- `game/src/ai.js` — racing-line driver, rubber-band, per-driver skill
- `game/src/audio.js` — WebAudio synth engine / skid (no audio files)
- `game/src/render.js` — world, cars, particles, minimap
- `game/src/game.js` — state machine, input, HUD, loop, `?shot=` staging
- `game/src/main.js` — bootstrap
- `main.ts` — copies game/ + screenshots/ to output, writes dossier.json
- `vendor/makefun-game.ts` — kit copy, unchanged
- `screenshots/1-start.jpg 2-play.jpg 3-end.jpg` — real headless-Chrome renders

## Shot staging (`?shot=` + `?seed=`)
- `start` — title menu, cars on the starting grid
- `play` — deterministic fast-forward to lap 2 mid-race, HUD live
- `end` — deterministic fast-forward to the results screen

## Verification
1. `node --check`-style import smoke test of pure modules (track/physics/ai)
   in Node: simulate laps, assert lap counting, finish, positions.
2. Serve `game/` on localhost, capture 3 screenshots with headless Chrome
   (`--screenshot --window-size=1280,720`), check each <=256 KiB, 1280x720.
3. `MAKEFUN_OUTPUT_DIR=out node main.ts` twice into two dirs, `diff -r`
   (grader runs it twice, bytes must match).
4. `git init`, commit, push via gh.py, set About/topics, verify remote SHA.
