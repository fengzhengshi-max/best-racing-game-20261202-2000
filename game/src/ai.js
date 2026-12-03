// AI driver: follows the racing line, brakes for corners, and bends its
// target speed toward the player so the field stays close all race.
// One clear job: turn a car's state into throttle/brake/steer inputs.

import { RUBBER_BAND, RUBBER_BAND_RANGE } from './config.js';
import { raceDistance } from './physics.js';

// Per-driver state: racing-line offset target, mistake timer.
export function makeDriver(driver, rng) {
  return {
    driver,
    wobble: rng() * Math.PI * 2,
    mistake: 0,
    mistakeTimer: 2 + rng() * 6,
  };
}

export function aiInputs(car, ai, track, player, dt, rng) {
  const { samples, count, length } = track;
  const s = samples[car.sampleIdx];

  // Look ahead: faster cars aim further down the road.
  const lookahead = Math.floor(10 + Math.abs(car.speed) * 0.055);
  const target = samples[(car.sampleIdx + lookahead) % count];
  const aim = samples[(car.sampleIdx + Math.floor(lookahead * 0.45)) % count];

  // Aim point: racing line = centreline + driver's offset, eased toward
  // the corner's inside (the curvature tells us which side that is).
  const cornerSide = aim.curve > 0 ? -1 : 1;
  const cornerPull = Math.min(1, Math.abs(aim.curve) * 900) * 18 * cornerSide;
  const offset = ai.driver.offset * 0.6 + cornerPull;
  const nx = -Math.sin(target.angle);
  const ny = Math.cos(target.angle);
  const tx = target.x + nx * offset;
  const ty = target.y + ny * offset;

  // Steering: angle to the aim point, in car space.
  const dx = tx - car.x;
  const dy = ty - car.y;
  let want = Math.atan2(dy, dx) - car.angle;
  while (want > Math.PI) want -= Math.PI * 2;
  while (want < -Math.PI) want += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, want * 2.4));

  // Target speed: slow for the corner ahead, faster on the straight.
  // Corner speed comes from the sharpest curvature in the lookahead.
  let maxCurve = 0;
  for (let k = 2; k <= lookahead; k++) {
    maxCurve = Math.max(maxCurve, Math.abs(samples[(car.sampleIdx + k) % count].curve));
  }
  const cornerSpeed = 620 - Math.min(1, maxCurve * 1100) * 380;
  let targetSpeed = Math.min(car.spec.topSpeed, cornerSpeed) * ai.driver.skill;

  // Rubber-band: behind the player they find a little pace, ahead of them
  // they ease off — the field stays close without feeling rigged.
  if (player && !player.finished) {
    const gap = raceDistance(player, track) - raceDistance(car, track);
    const bend = Math.max(-1, Math.min(1, gap / RUBBER_BAND_RANGE)) * RUBBER_BAND;
    targetSpeed *= 1 + bend;
  }

  // Occasional mistakes: a wobble that costs a little time, never a crash.
  ai.mistakeTimer -= dt;
  if (ai.mistakeTimer <= 0) {
    ai.mistake = 0.5 + rng() * 0.8;
    ai.mistakeTimer = 5 + rng() * 9;
  }
  if (ai.mistake > 0) {
    ai.mistake -= dt;
    targetSpeed *= 0.86;
  }

  const throttle = car.speed < targetSpeed ? 1 : 0;
  const brake = car.speed > targetSpeed + 30 ? 0.9 : 0;
  const drift = Math.abs(want) > 0.9 && car.speed > 300;

  return { throttle, brake, steer, drift };
}
