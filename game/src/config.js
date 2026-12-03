// Ember Coast GP — tuning constants, track shape and car roster.
// One clear job: every number the rest of the game reads lives here.

export const VIEW_W = 1280;
export const VIEW_H = 720;

// World: the coastal loop lives in a 2600 x 1700 yard.
export const WORLD_W = 2600;
export const WORLD_H = 1700;

export const TRACK_WIDTH = 96;
export const LAPS_TO_WIN = 3;
export const RACER_COUNT = 8;

// Catmull-Rom control points of the coastal loop, clockwise.
// Top straight doubles as the start/finish straight; the south-east
// hairpin and the west sweeper are the two braking zones.
export const TRACK_POINTS = [
  [420, 320],
  [900, 230],
  [1500, 250],
  [2000, 300],
  [2300, 520],
  [2260, 900],
  [2060, 1180],
  [2120, 1440],
  [1700, 1560],
  [1200, 1480],
  [800, 1560],
  [460, 1360],
  [300, 1000],
  [350, 620],
];

// How many samples the spline is flattened into (one lap = this many).
export const TRACK_SAMPLES = 720;

// Boost pads: [fraction of lap, half-length along track in px].
export const BOOST_PADS = [
  [0.18, 46],
  [0.52, 46],
  [0.86, 46],
];

// Player car choices. Same engine, three personalities.
export const PLAYER_CARS = [
  {
    id: 'velta',
    name: 'VELTA S',
    blurb: 'Balanced — quick everywhere, forgiving in the hairpin.',
    color: '#ff5a3c',
    dark: '#a92c17',
    topSpeed: 560,
    accel: 430,
    grip: 1.0,
    handling: 1.0,
  },
  {
    id: 'orion',
    name: 'ORION GT',
    blurb: 'Top speed — fastest on the straights, late braker.',
    color: '#2fb7ff',
    dark: '#0f5f9e',
    topSpeed: 620,
    accel: 360,
    grip: 0.94,
    handling: 0.92,
  },
  {
    id: 'kestrel',
    name: 'KESTREL R',
    blurb: 'Grippy — rockets off the line, dances through corners.',
    color: '#ffc93c',
    dark: '#a67c08',
    topSpeed: 520,
    accel: 520,
    grip: 1.12,
    handling: 1.1,
  },
];

// AI field: name, colour, skill (target-speed multiplier), aggression
// (how hard they fight for the racing line), racing-line offset.
export const AI_DRIVERS = [
  { name: 'MARA', color: '#e33e8a', dark: '#8f1c54', skill: 1.0, aggression: 0.8, offset: -26 },
  { name: 'JUNO', color: '#7c5cff', dark: '#4530a8', skill: 0.98, aggression: 0.6, offset: 24 },
  { name: 'PIKE', color: '#35d0a5', dark: '#147a5e', skill: 0.96, aggression: 0.9, offset: -14 },
  { name: 'SOLA', color: '#ff8a3c', dark: '#a34d0d', skill: 0.94, aggression: 0.5, offset: 30 },
  { name: 'NIX', color: '#9be15d', dark: '#4d7d1e', skill: 0.92, aggression: 0.7, offset: -32 },
  { name: 'ORLA', color: '#ff5c7a', dark: '#a11e3c', skill: 0.9, aggression: 0.4, offset: 12 },
  { name: 'BECK', color: '#c9ced6', dark: '#6d7278', skill: 0.88, aggression: 0.3, offset: 0 },
];

// Rubber-band: how much the AI target speed bends toward the player.
// Keeps the field close for a whole race without feeling rigged.
export const RUBBER_BAND = 0.09;
export const RUBBER_BAND_RANGE = 2400; // px of progress

// Sunset palette for the world.
export const PALETTE = {
  grass: '#4d7a3a',
  grassDark: '#43682f',
  sand: '#d9b380',
  sea: '#2b6cb0',
  seaLight: '#4299d6',
  asphalt: '#3a3f47',
  asphaltEdge: '#2c3038',
  curbRed: '#d8443c',
  curbWhite: '#f2ead8',
  lineWhite: '#e8e4d8',
  startLine: '#111111',
};
