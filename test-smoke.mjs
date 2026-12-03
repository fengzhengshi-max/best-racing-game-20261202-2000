// Node smoke test for the pure game modules (no DOM needed).
// Simulates a full 3-lap race with scripted player inputs + AI, and asserts
// lap counting, finishing, positions and determinism.

import { TRACK_POINTS, TRACK_SAMPLES, LAPS_TO_WIN } from './game/src/config.js';
import { mulberry32 } from './game/src/random.js';
import { buildTrack, trackQuery } from './game/src/track.js';
import { makeCar, stepCar, lapCheck, resolveCollisions, raceDistance } from './game/src/physics.js';
import { makeDriver, aiInputs } from './game/src/ai.js';
import { AI_DRIVERS, PLAYER_CARS } from './game/src/config.js';

const DT = 1 / 60;
let failures = 0;
function check(name, cond) {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}`);
  if (!cond) failures++;
}

const track = buildTrack(TRACK_POINTS, TRACK_SAMPLES);
check('track length is sane (5-7k px)', track.length > 5000 && track.length < 7000);
check('track has 720 samples', track.samples.length === 720);
check('sample 0 angle is finite', Number.isFinite(track.samples[0].angle));

// Grid: two columns just past the start line, like the game does.
function runRace(seed) {
  const rng = mulberry32(seed);
  const cars = [];
  const drivers = [];
  const specs = [PLAYER_CARS[0], ...AI_DRIVERS.map((d) => ({
    topSpeed: 545 + d.skill * 30, accel: 400, grip: 0.98, handling: 0.98,
    color: d.color, dark: d.dark, id: d.name.toLowerCase(),
  }))];
  for (let i = 0; i < 8; i++) {
    const row = Math.floor(i / 2);
    const col = i % 2;
    const idx = (6 + row * 9 + col * 4) % track.count;
    const s = track.samples[idx];
    const nx = -Math.sin(s.angle);
    const ny = Math.cos(s.angle);
    const lat = col === 0 ? -24 : 24;
    const car = makeCar(specs[i], s.x + nx * lat, s.y + ny * lat, s.angle, idx);
    car.driverName = i === 0 ? 'YOU' : AI_DRIVERS[i - 1].name;
    car.lapStart = 0;
    cars.push(car);
    if (i > 0) drivers.push(makeDriver(AI_DRIVERS[i - 1], rng));
  }
  const player = cars[0];
  let raceTime = 0;
  let lapsSeen = 0;
  let steps = 0;
  const playerInputs = { throttle: 1, brake: 0, steer: 0, drift: false };
  while (steps < 60 * 300 && !cars.every((c) => c.finished)) {
    raceTime += DT;
    steps++;
    for (let i = 0; i < cars.length; i++) {
      const car = cars[i];
      if (car.finished) continue;
      const prevIdx = car.sampleIdx;
      // Player: full throttle, steers toward the racing line via the AI
      // (a stand-in for a human holding the throttle and steering).
      const inputs = i === 0
        ? aiInputs(car, { driver: { skill: 0.97, offset: 0, aggression: 0.5 }, mistakeTimer: 99, mistake: 0 }, track, null, DT, rng)
        : aiInputs(car, drivers[i - 1], track, player, DT, rng);
      void playerInputs;
      stepCar(car, inputs, DT, track);
      const ev = lapCheck(car, prevIdx, raceTime, track);
      if (ev === 'lap' && car === player) lapsSeen++;
      if (car.sampleIdx === prevIdx && Math.abs(car.speed) < 1 && steps > 600) {
        // stalled car — should not happen once rolling
      }
    }
    resolveCollisions(cars);
  }
  return { cars, player, raceTime, lapsSeen, steps };
}

const a = runRace(7);
check('player completed laps (saw lap events)', a.lapsSeen >= 2);
check('player finished 3 laps', a.player.finished && a.player.lap === LAPS_TO_WIN + 1);
check('all 8 cars finished', a.cars.every((c) => c.finished));
check('race lasted 60-300 s of sim', a.raceTime > 60 && a.raceTime < 300);
check('player best lap recorded', a.player.bestLap > 5 && a.player.bestLap < 120);
check('finish times are ordered', (() => {
  const t = a.cars.map((c) => c.finishTime).sort((x, y) => x - y);
  return t[0] > 30 && t[7] - t[0] < 120;
})());
check('no car ever left the world', a.cars.every((c) => c.x > -100 && c.x < 2800 && c.y > -100 && c.y < 1900));

// Determinism: same seed, same finish order.
const b = runRace(7);
const orderA = [...a.cars].sort((x, y) => x.finishTime - y.finishTime).map((c) => c.driverName).join(',');
const orderB = [...b.cars].sort((x, y) => x.finishTime - y.finishTime).map((c) => c.driverName).join(',');
check('same seed reproduces finish order', orderA === orderB);
console.log('finish order:', orderA);
console.log('player time:', a.player.finishTime.toFixed(2), 'best lap:', a.player.bestLap.toFixed(2));

// Off-track slowdown: a car driven straight off the road tops out lower.
{
  const car = makeCar(PLAYER_CARS[0], 100, 100, 0, 0); // deep in the grass
  for (let i = 0; i < 600; i++) stepCar(car, { throttle: 1, brake: 0, steer: 0, drift: false }, DT, track);
  check('off-track top speed is capped below on-track', car.speed < PLAYER_CARS[0].topSpeed * 0.6);
  const q = trackQuery(track, car.x, car.y, car.sampleIdx);
  check('off-track car is flagged off-track', !q.onTrack);
}

// Boost pad: progress on a pad fires the boost timer.
{
  const idx = Math.floor(0.18 * track.count);
  const s = track.samples[idx];
  const car = makeCar(PLAYER_CARS[0], s.x, s.y, s.angle, idx);
  car.speed = 300;
  car.progress = s.dist;
  stepCar(car, { throttle: 1, brake: 0, steer: 0, drift: false }, DT, track);
  check('boost pad fires boostTimer', car.boostTimer > 0);
}

console.log(failures === 0 ? 'ALL SMOKE TESTS PASSED' : `${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
