// Bootstrap: wire the canvas and HUD elements into the game.

import { createGame } from './game.js';

const canvas = document.getElementById('game');
const hud = {
  lap: document.getElementById('hud-lap'),
  pos: document.getElementById('hud-pos'),
  time: document.getElementById('hud-time'),
  best: document.getElementById('hud-best'),
  speed: document.getElementById('hud-speed'),
  boost: document.getElementById('hud-boost'),
  boostFill: document.getElementById('hud-boost-fill'),
  overlay: document.getElementById('overlay'),
  muteBtn: document.getElementById('hud-mute'),
};

createGame(canvas, hud);
