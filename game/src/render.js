// Canvas rendering: the coastal world, the cars, skid marks, particles
// and the minimap. One clear job: draw a game state, never mutate it.

import { VIEW_W, VIEW_H, WORLD_W, WORLD_H, PALETTE } from './config.js';
import { drawTrack } from './track.js';
import { CAR_LENGTH, CAR_WIDTH } from './physics.js';

// Pre-rendered ground: grass with mow stripes, sand beach and sea on the
// east edge, drawn once to an offscreen canvas and blitted per frame.
export function makeGround(track, rng) {
  const c = document.createElement('canvas');
  c.width = WORLD_W;
  c.height = WORLD_H;
  const g = c.getContext('2d');

  // Grass base with mow stripes.
  g.fillStyle = PALETTE.grass;
  g.fillRect(0, 0, WORLD_W, WORLD_H);
  for (let i = 0; i < 24; i++) {
    g.fillStyle = i % 2 === 0 ? PALETTE.grassDark : PALETTE.grass;
    g.fillRect(0, i * 72, WORLD_W, 72);
  }

  // Sea along the east edge with a sandy beach.
  g.fillStyle = PALETTE.sea;
  g.fillRect(WORLD_W - 190, 0, 190, WORLD_H);
  g.fillStyle = PALETTE.seaLight;
  for (let y = 0; y < WORLD_H; y += 46) {
    g.beginPath();
    g.moveTo(WORLD_W - 190, y);
    g.quadraticCurveTo(WORLD_W - 150, y + 23, WORLD_W - 190, y + 46);
    g.lineTo(WORLD_W - 120, y + 46);
    g.quadraticCurveTo(WORLD_W - 80, y + 23, WORLD_W - 120, y);
    g.closePath();
    g.fill();
  }
  g.fillStyle = PALETTE.sand;
  g.fillRect(WORLD_W - 260, 0, 70, WORLD_H);

  // Palm trees and bushes, seeded, kept off the asphalt.
  const trees = [];
  for (let i = 0; i < 130; i++) {
    const x = 40 + rng() * (WORLD_W - 320);
    const y = 40 + rng() * (WORLD_H - 80);
    let clear = true;
    for (let k = 0; k < track.count; k += 6) {
      const s = track.samples[k];
      if (Math.hypot(s.x - x, s.y - y) < 96) { clear = false; break; }
    }
    if (clear) trees.push([x, y, 0.7 + rng() * 0.7]);
  }
  for (const [x, y, s] of trees) drawPalm(g, x, y, s);

  // Grandstand beside the start straight.
  g.save();
  g.fillStyle = '#5b6470';
  g.fillRect(880, 96, 420, 46);
  g.fillStyle = '#2f3540';
  g.fillRect(880, 96, 420, 12);
  g.fillStyle = '#e8e4d8';
  for (let i = 0; i < 12; i++) g.fillRect(892 + i * 34, 112, 18, 22);
  g.restore();

  return c;
}

function drawPalm(g, x, y, s) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.strokeStyle = '#7a5230';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(4, -14, 10, -22);
  g.stroke();
  g.fillStyle = '#2f7a33';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    g.beginPath();
    g.ellipse(10 + Math.cos(a) * 12, -22 + Math.sin(a) * 7, 13, 4.5, a, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#3d8b40';
  g.beginPath();
  g.arc(10, -22, 5, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

// Skid marks live in their own world-size canvas so they persist.
export function makeSkidLayer() {
  const c = document.createElement('canvas');
  c.width = WORLD_W;
  c.height = WORLD_H;
  return c;
}

export function addSkid(layer, car) {
  const g = layer.getContext('2d');
  const bx = Math.cos(car.angle);
  const by = Math.sin(car.angle);
  const nx = -by;
  const ny = bx;
  g.fillStyle = 'rgba(20, 20, 24, 0.5)';
  for (const side of [-1, 1]) {
    const rx = car.x - bx * 12 + nx * 8 * side;
    const ry = car.y - by * 12 + ny * 8 * side;
    g.save();
    g.translate(rx, ry);
    g.rotate(car.angle);
    g.fillRect(-7, -2.5, 14, 5);
    g.restore();
  }
}

// ---- Cars ------------------------------------------------------------------

export function drawCar(ctx, car, isPlayer, label) {
  const spec = car.spec;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);

  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.roundRect(-CAR_LENGTH / 2 + 2, -CAR_WIDTH / 2 + 3, CAR_LENGTH, CAR_WIDTH, 6);
  ctx.fill();

  // Body: silhouette differs by car — the GT is long, the R is stubby.
  const len = spec.id === 'orion' ? CAR_LENGTH + 4 : spec.id === 'kestrel' ? CAR_LENGTH - 4 : CAR_LENGTH;
  ctx.fillStyle = spec.dark;
  ctx.beginPath();
  ctx.roundRect(-len / 2, -CAR_WIDTH / 2, len, CAR_WIDTH, 7);
  ctx.fill();
  ctx.fillStyle = spec.color;
  ctx.beginPath();
  ctx.roundRect(-len / 2 + 2, -CAR_WIDTH / 2 + 2, len - 4, CAR_WIDTH - 4, 6);
  ctx.fill();

  // Nose stripe.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(len / 2 - 8, -3, 6, 6);

  // Cockpit + windshield.
  ctx.fillStyle = '#1b2430';
  ctx.beginPath();
  ctx.roundRect(-4, -CAR_WIDTH / 2 + 4, 12, CAR_WIDTH - 8, 4);
  ctx.fill();
  ctx.fillStyle = 'rgba(180,220,255,0.9)';
  ctx.beginPath();
  ctx.roundRect(6, -CAR_WIDTH / 2 + 5, 4, CAR_WIDTH - 10, 2);
  ctx.fill();

  // Wheels.
  ctx.fillStyle = '#141414';
  for (const [wx, wy] of [[-11, -CAR_WIDTH / 2 - 2], [10, -CAR_WIDTH / 2 - 2], [-11, CAR_WIDTH / 2 - 2], [10, CAR_WIDTH / 2 - 2]]) {
    ctx.fillRect(wx, wy, 9, 5);
  }

  // Boost flame (fixed length: the render stays deterministic).
  if (car.boosting) {
    ctx.fillStyle = '#35d0a5';
    ctx.beginPath();
    ctx.moveTo(-len / 2 - 2, -5);
    ctx.lineTo(-len / 2 - 18, 0);
    ctx.lineTo(-len / 2 - 2, 5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Name tag + player arrow.
  ctx.save();
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillText(label, car.x + 1, car.y - CAR_WIDTH / 2 - 8 + 1);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, car.x, car.y - CAR_WIDTH / 2 - 8);
  if (isPlayer) {
    ctx.fillStyle = '#ffd23c';
    ctx.beginPath();
    ctx.moveTo(car.x, car.y - CAR_WIDTH / 2 - 26);
    ctx.lineTo(car.x - 7, car.y - CAR_WIDTH / 2 - 36);
    ctx.lineTo(car.x + 7, car.y - CAR_WIDTH / 2 - 36);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// ---- Particles ---------------------------------------------------------------

export function makeParticles() {
  return [];
}

export function spawnBoostParticles(list, car) {
  for (let i = 0; i < 3; i++) {
    list.push({
      x: car.x - Math.cos(car.angle) * 20,
      y: car.y - Math.sin(car.angle) * 20,
      vx: -Math.cos(car.angle) * 120 + (Math.random() - 0.5) * 60,
      vy: -Math.sin(car.angle) * 120 + (Math.random() - 0.5) * 60,
      life: 0.4,
      max: 0.4,
      color: '#35d0a5',
      size: 5,
    });
  }
}

export function spawnDustParticles(list, car) {
  list.push({
    x: car.x - Math.cos(car.angle) * 10,
    y: car.y - Math.sin(car.angle) * 10,
    vx: (Math.random() - 0.5) * 40,
    vy: (Math.random() - 0.5) * 40,
    life: 0.5,
    max: 0.5,
    color: '#c9b18a',
    size: 7,
  });
}

export function stepParticles(list, dt) {
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) list.splice(i, 1);
  }
}

function drawParticles(ctx, list) {
  for (const p of list) {
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (p.life / p.max), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---- Frame -------------------------------------------------------------------

// Camera: follows the player with a little look-ahead, clamped to the world.
export function cameraFor(player) {
  const look = 90;
  const cx = player.x + Math.cos(player.angle) * look;
  const cy = player.y + Math.sin(player.angle) * look;
  return {
    x: Math.max(VIEW_W / 2 - 40, Math.min(WORLD_W - VIEW_W / 2 + 40, cx)) - VIEW_W / 2,
    y: Math.max(VIEW_H / 2 - 40, Math.min(WORLD_H - VIEW_H / 2 + 40, cy)) - VIEW_H / 2,
  };
}

export function drawFrame(ctx, state) {
  const { ground, skidLayer, track, cars, player, particles } = state;
  const cam = cameraFor(player);
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  ctx.drawImage(ground, 0, 0);
  drawTrack(ctx, track);
  ctx.drawImage(skidLayer, 0, 0);
  drawParticles(ctx, particles);
  // Back markers first so the leaders draw on top.
  const sorted = [...cars].sort((a, b) => a.y - b.y);
  for (const car of sorted) {
    drawCar(ctx, car, car === player, car.driverName);
  }
  ctx.restore();
  drawMinimap(ctx, track, cars, player);
}

function drawMinimap(ctx, track, cars, player) {
  const w = 190;
  const h = 124;
  const x0 = VIEW_W - w - 14;
  const y0 = VIEW_H - h - 14;
  const sx = w / WORLD_W;
  const sy = h / WORLD_H;
  ctx.save();
  ctx.fillStyle = 'rgba(10, 14, 20, 0.72)';
  ctx.beginPath();
  ctx.roundRect(x0 - 6, y0 - 6, w + 12, h + 12, 10);
  ctx.fill();
  ctx.strokeStyle = '#f2ead8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i <= track.count; i++) {
    const s = track.samples[i % track.count];
    const px = x0 + s.x * sx;
    const py = y0 + s.y * sy;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
  for (const car of cars) {
    ctx.fillStyle = car === player ? '#ffd23c' : car.spec.color;
    ctx.beginPath();
    ctx.arc(x0 + car.x * sx, y0 + car.y * sy, car === player ? 4.5 : 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
