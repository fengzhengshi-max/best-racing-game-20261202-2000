// Car physics: arcade model with grip, drift and off-track slowdown.
// One clear job: move a car one step, given its inputs.

import { TRACK_WIDTH, LAPS_TO_WIN } from './config.js';
import { trackQuery, boostPadAt, lateralOffset } from './track.js';

export const CAR_LENGTH = 34;
export const CAR_WIDTH = 18;

// A fresh car on the grid. `spec` carries topSpeed/accel/grip/handling.
export function makeCar(spec, x, y, angle, sampleIdx) {
  return {
    spec,
    x, y, angle,
    speed: 0,
    steer: 0,          // smoothed steering, -1..1
    drift: false,
    offTrack: false,
    boosting: false,
    boostTimer: 0,
    sampleIdx,
    progress: 0,       // px along the lap, from the start line
    lap: 1,
    finished: false,
    finishTime: 0,
    lapStart: 0,
    lastLapTime: 0,
    bestLap: 0,
    skid: 0,           // 0..1, how hard the tyres are sliding
  };
}

// inputs: { throttle 0..1, brake 0..1, steer -1..1, drift bool }
export function stepCar(car, inputs, dt, track) {
  const spec = car.spec;
  const q = trackQuery(track, car.x, car.y, car.sampleIdx);
  car.sampleIdx = q.idx;
  car.offTrack = !q.onTrack;

  // Grip: off the asphalt the car slides and tops out much lower.
  const grip = car.offTrack ? 0.45 * spec.grip : spec.grip;
  const topSpeed = car.offTrack ? spec.topSpeed * 0.42 : spec.topSpeed;

  // Longitudinal: engine, brake, drag, rolling resistance.
  const boosting = car.boostTimer > 0;
  car.boosting = boosting;
  let accel = 0;
  if (inputs.throttle > 0) accel += spec.accel * inputs.throttle;
  if (inputs.brake > 0) accel -= spec.accel * 1.5 * inputs.brake;
  if (boosting) accel += 620;
  accel -= car.speed * 0.28; // drag grows with speed
  accel -= Math.sign(car.speed) * 26; // rolling resistance
  car.speed += accel * dt;
  if (car.speed > topSpeed * (boosting ? 1.35 : 1)) car.speed = topSpeed * (boosting ? 1.35 : 1);
  if (car.speed < -140) car.speed = -140; // reversing is slow
  if (Math.abs(car.speed) < 4 && inputs.throttle === 0 && inputs.brake === 0) car.speed = 0;
  if (car.boostTimer > 0) car.boostTimer -= dt;

  // Steering: sharper at low speed, numb at top speed; drift loosens it.
  const speedFactor = Math.min(1, Math.abs(car.speed) / 260);
  const steerAuthority = (2.9 - 1.5 * speedFactor) * spec.handling * (car.drift ? 1.45 : 1);
  const targetSteer = inputs.steer;
  const steerRate = car.drift ? 14 : 9;
  car.steer += (targetSteer - car.steer) * Math.min(1, steerRate * dt);
  const dir = car.speed >= 0 ? 1 : -1;
  car.angle += car.steer * steerAuthority * speedFactor * dir * dt;

  // Lateral slide: grip pulls velocity toward the heading; drift lets the
  // tail hang out and leaves the skid marks the renderer draws.
  const vx = Math.cos(car.angle) * car.speed;
  const vy = Math.sin(car.angle) * car.speed;
  const slide = car.drift && Math.abs(car.speed) > 180 ? 0.35 : 1 - grip * 0.92;
  const px = vx * (1 - slide * 0.12);
  const py = vy * (1 - slide * 0.12);
  car.x += px * dt;
  car.y += py * dt;
  car.drift = inputs.drift && Math.abs(car.speed) > 160;
  car.skid = car.drift ? Math.min(1, car.skid + dt * 6) : Math.max(0, car.skid - dt * 4);

  // Progress along the lap, from the sample's cumulative distance.
  const s = track.samples[car.sampleIdx];
  const lat = lateralOffset(track, car.sampleIdx, car.x, car.y);
  car.progress = s.dist;
  car.lateral = lat;

  // Boost pads: crossing one fires a 1.2 s boost (checked after the
  // sample index is current, so the pad lines up with the car's spot).
  const pad = boostPadAt(track, car.sampleIdx);
  if (pad && car.boostTimer <= 0 && car.speed > 60) car.boostTimer = 1.2;
  return car;
}

// Lap bookkeeping: call after stepCar. Returns 'lap' when a lap is
// completed, 'finish' when the race is done, else null.
export function lapCheck(car, prevIdx, raceTime, track) {
  const count = track.count;
  const crossed = prevIdx > count * 0.75 && car.sampleIdx < count * 0.25;
  if (!crossed || car.finished) return null;
  const lapTime = raceTime - car.lapStart;
  car.lapStart = raceTime;
  car.lastLapTime = lapTime;
  if (!car.bestLap || lapTime < car.bestLap) car.bestLap = lapTime;
  car.lap += 1;
  if (car.lap > LAPS_TO_WIN) {
    car.finished = true;
    car.finishTime = raceTime;
    return 'finish';
  }
  return 'lap';
}

// Simple circle push-apart so cars cannot occupy each other.
export function resolveCollisions(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = CAR_LENGTH * 0.82;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const avg = (a.speed + b.speed) / 2;
        a.speed = avg * 0.96;
        b.speed = avg * 0.96;
      }
    }
  }
}

// Race position: total distance covered = (laps done * lap length) + progress.
export function raceDistance(car, track) {
  return (car.lap - 1) * track.length + car.progress;
}
