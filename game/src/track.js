// Track geometry: Catmull-Rom spline through the control points,
// flattened into samples with tangents, curvature and cumulative length.
// One clear job: answer "where on the track is this point?" and draw it.

import { TRACK_POINTS, TRACK_SAMPLES, TRACK_WIDTH, PALETTE, BOOST_PADS } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Build the sampled loop. Each sample: x, y, angle (tangent), curvature,
// dist (cumulative length from the start line).
export function buildTrack(points, count) {
  const n = points.length;
  const samples = [];
  for (let i = 0; i < count; i++) {
    const seg = (i / count) * n;
    const i0 = Math.floor(seg) % n;
    const t = seg - Math.floor(seg);
    const p0 = points[(i0 - 1 + n) % n];
    const p1 = points[i0];
    const p2 = points[(i0 + 1) % n];
    const p3 = points[(i0 + 2) % n];
    const [x, y] = catmullRom(p0, p1, p2, p3, t);
    samples.push({ x, y, angle: 0, curve: 0, dist: 0 });
  }
  // Tangents, curvature and cumulative length.
  let total = 0;
  for (let i = 0; i < count; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % count];
    const c = samples[(i - 1 + count) % count];
    a.angle = Math.atan2(b.y - c.y, b.x - c.x);
    const dx = b.x - c.x;
    const dy = b.y - c.y;
    const dNext = Math.hypot(b.x - a.x, b.y - a.y);
    const dPrev = Math.hypot(a.x - c.x, a.y - c.y);
    const cross = dx * (samples[(i + 2) % count].y - b.y) - dy * (samples[(i + 2) % count].x - b.x);
    a.curve = cross / Math.max(1, (dNext + dPrev) * (dNext + dPrev));
    if (i > 0) total += Math.hypot(a.x - samples[i - 1].x, a.y - samples[i - 1].y);
    a.dist = total;
  }
  total += Math.hypot(samples[0].x - samples[count - 1].x, samples[0].y - samples[count - 1].y);
  return { samples, count, length: total };
}

// Nearest sample index to a point. Searches around a hint first (cars move
// a little per frame), falls back to a full scan.
export function nearestSample(track, x, y, hint) {
  const { samples, count } = track;
  let best = hint >= 0 ? hint : 0;
  let bestD = Infinity;
  const probe = (i) => {
    const s = samples[((i % count) + count) % count];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) {
      bestD = d;
      best = ((i % count) + count) % count;
    }
  };
  if (hint >= 0) {
    for (let k = -24; k <= 24; k++) probe(hint + k);
    // If the local window is far away, the car jumped — scan everything.
    if (bestD > TRACK_WIDTH * TRACK_WIDTH * 4) {
      for (let i = 0; i < count; i += 2) probe(i);
    }
  } else {
    for (let i = 0; i < count; i++) probe(i);
  }
  return best;
}

// Signed lateral offset from the centreline at a sample (+ = left of travel).
export function lateralOffset(track, sampleIdx, x, y) {
  const s = track.samples[sampleIdx];
  const nx = -Math.sin(s.angle);
  const ny = Math.cos(s.angle);
  return (x - s.x) * nx + (y - s.y) * ny;
}

// Is the point on the asphalt? Returns { onTrack, dist } where dist is the
// distance from the centreline.
export function trackQuery(track, x, y, hint) {
  const idx = nearestSample(track, x, y, hint);
  const s = track.samples[idx];
  const dist = Math.hypot(x - s.x, y - s.y);
  return { idx, dist, onTrack: dist <= TRACK_WIDTH / 2, sample: s };
}

// Boost pad check by sample index: is the car on a pad? Returns the pad
// or null. Pads are placed by lap fraction, so their centre is the sample
// at that fraction of the lap; the check measures in samples because the
// spline's samples are uniform in parameter, not in arc length.
export function boostPadAt(track, sampleIdx) {
  const spacing = track.length / track.count;
  for (const [frac, half] of BOOST_PADS) {
    const centre = Math.floor(frac * track.count) % track.count;
    let d = Math.abs(sampleIdx - centre);
    d = Math.min(d, track.count - d);
    if (d * spacing <= half) return { frac, half };
  }
  return null;
}

// ---- Drawing ---------------------------------------------------------------

// Draw the whole track: asphalt ribbon, edge lines, red/white curbs on the
// corners, the chequered start line and the boost pads.
export function drawTrack(ctx, track) {
  const { samples, count } = track;
  const half = TRACK_WIDTH / 2;

  // Asphalt ribbon.
  ctx.beginPath();
  for (let i = 0; i <= count; i++) {
    const s = samples[i % count];
    if (i === 0) ctx.moveTo(s.x, s.y);
    else ctx.lineTo(s.x, s.y);
  }
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = PALETTE.asphalt;
  ctx.lineWidth = TRACK_WIDTH;
  ctx.stroke();

  // Darker outer edge.
  ctx.strokeStyle = PALETTE.asphaltEdge;
  ctx.lineWidth = TRACK_WIDTH + 10;
  ctx.globalCompositeOperation = 'destination-over';
  ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';

  // Centre dashed line.
  ctx.beginPath();
  for (let i = 0; i <= count; i++) {
    const s = samples[i % count];
    if (i === 0) ctx.moveTo(s.x, s.y);
    else ctx.lineTo(s.x, s.y);
  }
  ctx.closePath();
  ctx.strokeStyle = PALETTE.lineWhite;
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 34]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;

  // Red/white curbs where the track bends hard.
  for (let i = 0; i < count; i += 2) {
    const s = samples[i];
    if (Math.abs(s.curve) < 0.0016) continue;
    const nx = -Math.sin(s.angle);
    const ny = Math.cos(s.angle);
    const side = s.curve > 0 ? -1 : 1;
    const cx = s.x + nx * half * side;
    const cy = s.y + ny * half * side;
    const segLen = Math.hypot(samples[(i + 1) % count].x - s.x, samples[(i + 1) % count].y - s.y);
    ctx.fillStyle = (Math.floor(i / 2) % 2 === 0) ? PALETTE.curbRed : PALETTE.curbWhite;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(s.angle);
    ctx.fillRect(-segLen / 2 - 1, -6, segLen + 2, 12);
    ctx.restore();
  }

  drawStartLine(ctx, track);
  drawBoostPads(ctx, track);
}

function drawStartLine(ctx, track) {
  const s = track.samples[0];
  const half = TRACK_WIDTH / 2;
  const nx = -Math.sin(s.angle);
  const ny = Math.cos(s.angle);
  const cell = 12;
  const cols = Math.floor(TRACK_WIDTH / cell);
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.angle);
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f5f2e8' : '#141414';
      ctx.fillRect(-6 + r * cell, -half + c * cell, cell, cell);
    }
  }
  ctx.restore();
}

function drawBoostPads(ctx, track) {
  for (const [frac] of BOOST_PADS) {
    const idx = Math.floor(frac * track.count) % track.count;
    const s = track.samples[idx];
    const half = TRACK_WIDTH / 2 - 8;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    ctx.fillStyle = 'rgba(53, 208, 165, 0.85)';
    ctx.fillRect(-40, -half, 80, half * 2);
    ctx.fillStyle = '#eafff7';
    ctx.beginPath();
    ctx.moveTo(-18, -half + 10);
    ctx.lineTo(6, 0);
    ctx.lineTo(-18, half - 10);
    ctx.lineTo(-6, 0);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(2, -half + 10);
    ctx.lineTo(26, 0);
    ctx.lineTo(2, half - 10);
    ctx.lineTo(14, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
