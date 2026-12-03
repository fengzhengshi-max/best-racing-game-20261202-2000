// Game orchestration: state machine, input, HUD, race loop and the
// deterministic `?shot=` staging used for screenshots.
// One clear job: own the race from menu to results.

import {
  VIEW_W, VIEW_H, TRACK_POINTS, TRACK_SAMPLES, LAPS_TO_WIN,
  RACER_COUNT, PLAYER_CARS, AI_DRIVERS,
} from './config.js';
import { mulberry32 } from './random.js';
import { buildTrack } from './track.js';
import { makeCar, stepCar, lapCheck, resolveCollisions, raceDistance } from './physics.js';
import { makeDriver, aiInputs } from './ai.js';
import { makeGround, makeSkidLayer, addSkid, makeParticles, spawnBoostParticles, spawnDustParticles, stepParticles, drawFrame } from './render.js';
import { makeAudio, audioStart, audioUpdate, audioBlip, audioToggleMute } from './audio.js';

const DT = 1 / 60;

export function createGame(canvas, hud) {
  const ctx = canvas.getContext('2d');
  const params = new URLSearchParams(window.location.search);
  const seed = Number(params.get('seed') || '7');
  const shot = params.get('shot') || '';
  const rng = mulberry32(seed);

  const track = buildTrack(TRACK_POINTS, TRACK_SAMPLES);
  const ground = makeGround(track, mulberry32(seed ^ 0x9e37));
  const skidLayer = makeSkidLayer();
  const particles = makeParticles();
  const audio = makeAudio();

  const state = {
    mode: 'menu', // menu | countdown | racing | paused | finished
    cars: [],
    player: null,
    drivers: [],
    raceTime: 0,
    countdown: 0,
    countdownShown: 4,
    selectedCar: 0,
    results: null,
    keys: {},
    shot,
    muted: false,
  };

  // ---- Grid ------------------------------------------------------------------
  function placeOnGrid() {
    state.cars = [];
    state.drivers = [];
    const chosen = PLAYER_CARS[state.selectedCar];
    const specs = [chosen, ...AI_DRIVERS.map((d) => ({
      topSpeed: 545 + d.skill * 30,
      accel: 400,
      grip: 0.98,
      handling: 0.98,
      color: d.color,
      dark: d.dark,
      id: d.name.toLowerCase(),
    }))];
    const names = ['YOU', ...AI_DRIVERS.map((d) => d.name)];
    for (let i = 0; i < RACER_COUNT; i++) {
      // Two columns, staggered rows, just past the start line.
      const row = Math.floor(i / 2);
      const col = i % 2;
      const idx = (6 + row * 9 + col * 4) % track.count;
      const s = track.samples[idx];
      const nx = -Math.sin(s.angle);
      const ny = Math.cos(s.angle);
      const lat = col === 0 ? -24 : 24;
      const car = makeCar(specs[i], s.x + nx * lat, s.y + ny * lat, s.angle, idx);
      car.driverName = names[i];
      car.progress = s.dist; // grid spot counts from the first HUD read
      car.lapStart = 0;
      state.cars.push(car);
      if (i > 0) state.drivers.push(makeDriver(AI_DRIVERS[i - 1], rng));
    }
    state.player = state.cars[0];
    // A real driver object for the auto-player (staged screenshots): the
    // AI mutates its mistake timers, so a bare literal would go NaN.
    state.autoDriver = makeDriver(
      { name: 'YOU', skill: 1.0, offset: 0, aggression: 0.5 }, rng);
  }

  // ---- Race flow ---------------------------------------------------------------
  function startRace() {
    placeOnGrid();
    state.raceTime = 0;
    state.countdown = 3.2;
    state.countdownShown = 4;
    state.mode = 'countdown';
    state.results = null;
    showOverlay(null);
    audioStart(audio);
    audioBlip(audio, 440);
  }

  function finishRace() {
    state.mode = 'finished';
    const order = [...state.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return raceDistance(b, track) - raceDistance(a, track);
    });
    state.results = order.map((c, i) => ({
      pos: i + 1,
      name: c.driverName,
      color: c.spec.color,
      time: c.finished ? c.finishTime : null,
      bestLap: c.bestLap,
    }));
    showResults(state.results, state.player);
    audioBlip(audio, 880, 0.25);
  }

  // ---- Input -------------------------------------------------------------------
  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    Space: 'drift',
  };

  function onKeyDown(e) {
    if (e.code === 'KeyM') {
      state.muted = audioToggleMute(audio);
      hud.muteBtn.textContent = state.muted ? 'SOUND OFF' : 'SOUND ON';
      return;
    }
    if (e.code === 'KeyP' && (state.mode === 'racing' || state.mode === 'paused')) {
      state.mode = state.mode === 'racing' ? 'paused' : 'racing';
      showOverlay(state.mode === 'paused' ? pauseOverlay() : null);
      return;
    }
    if (e.code === 'KeyR' && (state.mode === 'racing' || state.mode === 'paused' || state.mode === 'finished')) {
      startRace();
      return;
    }
    if (e.code === 'Enter' && state.mode === 'menu') {
      startRace();
      return;
    }
    const k = KEYMAP[e.code];
    if (k) {
      state.keys[k] = true;
      e.preventDefault();
    }
    if (e.code === 'Space') e.preventDefault();
  }

  function onKeyUp(e) {
    const k = KEYMAP[e.code];
    if (k) state.keys[k] = false;
  }

  // ---- HUD ---------------------------------------------------------------------
  function fmtTime(t) {
    if (!t && t !== 0) return '--:--.---';
    const m = Math.floor(t / 60);
    const s = t - m * 60;
    return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
  }

  function positionOf(car) {
    // Finished cars rank by finish time, the rest by distance covered;
    // a finisher always ranks ahead of a car still racing.
    const order = [...state.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return raceDistance(b, track) - raceDistance(a, track);
    });
    return order.indexOf(car) + 1;
  }

  function updateHud() {
    const p = state.player;
    hud.lap.textContent = `LAP ${Math.min(p.lap, LAPS_TO_WIN)}/${LAPS_TO_WIN}`;
    hud.pos.textContent = `${positionOf(p)} / ${RACER_COUNT}`;
    hud.time.textContent = fmtTime(state.raceTime);
    hud.best.textContent = fmtTime(p.bestLap);
    const kmh = Math.round(Math.abs(p.speed) * 0.32);
    hud.speed.textContent = String(kmh);
    hud.boost.classList.toggle('on', p.boosting);
    hud.boostFill.style.width = p.boostTimer > 0 ? '100%' : '0%';
  }

  // ---- Overlays (DOM) ------------------------------------------------------------
  function showOverlay(node) {
    hud.overlay.innerHTML = '';
    if (node) hud.overlay.appendChild(node);
    hud.overlay.classList.toggle('hidden', !node);
    // The menu docks to the bottom so the starting grid stays visible
    // above it; countdown / pause / results stay centred.
    hud.overlay.classList.toggle('menu-mode', !!node && node.classList.contains('menu'));
  }

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function menuOverlay() {
    const box = el('div', 'panel menu');
    box.appendChild(el('h1', 'title', 'EMBER COAST GP'));
    box.appendChild(el('p', 'subtitle', 'Sunset circuit · 8 cars · 3 laps · one winner'));
    const list = el('div', 'carlist');
    PLAYER_CARS.forEach((c, i) => {
      const card = el('button', 'carcard' + (i === state.selectedCar ? ' picked' : ''));
      card.style.setProperty('--car', c.color);
      card.appendChild(el('span', 'carname', c.name));
      card.appendChild(el('span', 'carblurb', c.blurb));
      card.addEventListener('click', () => {
        state.selectedCar = i;
        showOverlay(menuOverlay());
        audioStart(audio);
        audioBlip(audio, 520);
      });
      list.appendChild(card);
    });
    box.appendChild(list);
    const go = el('button', 'bigbtn', 'START RACE  ▶');
    go.addEventListener('click', () => { startRace(); });
    box.appendChild(go);
    const help = el('p', 'help',
      'Steer ← → or A/D · Accelerate ↑ / W · Brake ↓ / S · Drift SPACE · Pause P · Restart R · Mute M');
    box.appendChild(help);
    return box;
  }

  function pauseOverlay() {
    const box = el('div', 'panel');
    box.appendChild(el('h2', '', 'PAUSED'));
    box.appendChild(el('p', 'help', 'P to resume · R to restart'));
    return box;
  }

  function countdownOverlay(n) {
    const box = el('div', 'countdown');
    box.textContent = n > 0 ? String(n) : 'GO!';
    return box;
  }

  function showResults(results, player) {
    const box = el('div', 'panel results');
    const myPos = results.findIndex((r) => r.name === 'YOU') + 1;
    box.appendChild(el('h2', '', myPos === 1 ? '🏆 YOU WIN!' : `FINISHED ${myPos}${myPos === 2 ? 'nd' : myPos === 3 ? 'rd' : 'th'}`));
    const table = el('table', 'restable');
    const head = el('tr');
    for (const h of ['POS', 'DRIVER', 'TIME', 'BEST LAP']) head.appendChild(el('th', '', h));
    table.appendChild(head);
    for (const r of results) {
      const row = el('tr', r.name === 'YOU' ? 'me' : '');
      row.appendChild(el('td', '', String(r.pos)));
      const name = el('td', '');
      const dot = el('span', 'dot');
      dot.style.background = r.color;
      name.appendChild(dot);
      name.appendChild(document.createTextNode(' ' + r.name));
      row.appendChild(name);
      row.appendChild(el('td', '', r.time ? fmtTime(r.time) : 'DNF'));
      row.appendChild(el('td', '', fmtTime(r.bestLap)));
      table.appendChild(row);
    }
    box.appendChild(table);
    const again = el('button', 'bigbtn', 'RACE AGAIN  ▶');
    again.addEventListener('click', () => startRace());
    box.appendChild(again);
    showOverlay(box);
  }

  // ---- Simulation ---------------------------------------------------------------
  function playerInputs() {
    return {
      throttle: state.keys.up ? 1 : 0,
      brake: state.keys.down ? 1 : 0,
      steer: (state.keys.left ? -1 : 0) + (state.keys.right ? 1 : 0),
      drift: !!state.keys.drift,
    };
  }

  // One fixed step of the whole race. `autoPlayer` drives the player car
  // with the AI (used by the staged screenshot modes).
  function stepRace(autoPlayer) {
    state.raceTime += DT;
    const cars = state.cars;
    for (let i = 0; i < cars.length; i++) {
      const car = cars[i];
      if (car.finished) continue;
      const prevIdx = car.sampleIdx;
      let inputs;
      if (i === 0) {
        inputs = autoPlayer
          ? aiInputs(car, state.autoDriver, track, null, DT, rng)
          : playerInputs();
      } else {
        inputs = aiInputs(car, state.drivers[i - 1], track, state.player, DT, rng);
      }
      stepCar(car, inputs, DT, track);
      const ev = lapCheck(car, prevIdx, state.raceTime, track);
      if (ev === 'finish' && car === state.player) audioBlip(audio, 990, 0.2);
      if (car.skid) addSkid(skidLayer, car);
      if (car.boosting) spawnBoostParticles(particles, car);
      if (car.offTrack && Math.abs(car.speed) > 120) spawnDustParticles(particles, car);
    }
    resolveCollisions(cars);
    stepParticles(particles, DT);
    if (state.cars.every((c) => c.finished)) finishRace();
  }

  // ---- Shot staging ---------------------------------------------------------------
  // Deterministic staged states for screenshots: the game fast-forwards
  // itself with the seeded RNG, then renders one frame.
  function stageShot() {
    if (shot === 'start') {
      placeOnGrid();
      state.mode = 'menu';
      showOverlay(menuOverlay());
      return true;
    }
    if (shot === 'play') {
      placeOnGrid();
      state.mode = 'racing';
      state.raceTime = 0;
      // Fast-forward ~62 s of racing: lap 2, mid-pack, speed on.
      for (let i = 0; i < 3720; i++) stepRace(true);
      showOverlay(null);
      return true;
    }
    if (shot === 'end') {
      placeOnGrid();
      state.mode = 'racing';
      state.raceTime = 0;
      // Fast-forward until the field finishes (capped so it always ends).
      for (let i = 0; i < 60 * 240 && state.mode !== 'finished'; i++) stepRace(true);
      if (state.mode !== 'finished') finishRace();
      return true;
    }
    return false;
  }

  // ---- Main loop --------------------------------------------------------------------
  let last = 0;
  function frame(t) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (t - last) / 1000 || DT);
    last = t;
    if (state.mode === 'countdown') {
      state.countdown -= dt;
      const n = Math.ceil(state.countdown);
      if (n !== state.countdownShown) {
        state.countdownShown = n;
        showOverlay(countdownOverlay(n));
        audioBlip(audio, n > 0 ? 440 : 880, n > 0 ? 0.12 : 0.3);
      }
      if (state.countdown <= 0) {
        state.mode = 'racing';
        showOverlay(null);
      }
    } else if (state.mode === 'racing') {
      stepRace(false);
      updateHud();
    }
    audioUpdate(audio, Math.abs(state.player ? state.player.speed : 0),
      state.player ? state.player.spec.topSpeed : 500,
      !!(state.player && state.player.skid > 0.4), !!(state.player && state.player.offTrack));
    if (state.player) drawFrame(ctx, { ground, skidLayer, track, cars: state.cars, player: state.player, particles });
  }

  // ---- Boot ---------------------------------------------------------------------------
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  hud.muteBtn.addEventListener('click', () => {
    state.muted = audioToggleMute(audio);
    hud.muteBtn.textContent = state.muted ? 'SOUND OFF' : 'SOUND ON';
  });
  placeOnGrid();
  if (!stageShot()) {
    state.mode = 'menu';
    showOverlay(menuOverlay());
  }
  updateHud();
  drawFrame(ctx, { ground, skidLayer, track, cars: state.cars, player: state.player, particles });
  requestAnimationFrame(frame);
  return state;
}
