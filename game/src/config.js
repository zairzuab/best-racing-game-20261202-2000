// Emberline GP — every tuning number, colour and the circuit's shape in one place.
// The whole circuit fits in one fixed 1280x720 logical field, so one screenshot shows the
// entire track: a long start straight, a fast right sweeper, a top-right hairpin, a top
// straight, S-curves through the middle-left and a tight left-hander back onto the straight.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The top band the HUD lives in; the road never reaches it. */
export const HUD_HEIGHT = 64;

/** Laps in a race, and cars on the grid including the player. */
export const LAPS = 3;
export const CAR_COUNT = 5;

/** The circuit, clockwise, as control points the track spline runs through (y grows down). */
export const TRACK_POINTS = [
  [200, 590], [640, 590], [1000, 590], [1140, 500], [1160, 360],
  [1090, 230], [940, 170], [760, 150], [580, 150], [450, 200],
  [360, 300], [420, 420], [250, 470],
];

/** Half the road's width, in pixels; the racing surface is twice this wide. */
export const TRACK_HALF_WIDTH = 54;

/** How many samples the centreline spline is cut into (more samples, smoother laps). */
export const TRACK_SAMPLES = 720;

/** The start/finish line sits on the long straight, near this point. */
export const START_POINT = { x: 640, y: 590 };

/** Car physics, in pixels and seconds. Top speed reads about 350 km/h on the HUD. */
export const CAR = {
  length: 32,
  width: 17,
  accel: 540,
  brake: 980,
  reverseMax: 190,
  maxSpeed: 650,
  /** Steering rate at full lock, radians per second, before the speed falloff. */
  steerRate: 3.1,
  /** Grip: how fast sideways slide dies on road (higher grips harder). */
  gripRoad: 9.0,
  gripGrass: 4.2,
  gripDrift: 3.0,
  /** Above this forward speed, full steering starts to slide the tail out. */
  driftSpeed: 380,
  /** Grass (off the road) caps speed and drags harder. */
  grassMaxSpeed: 250,
  grassDrag: 1.15,
  roadDrag: 0.22,
};

/** AI drivers: one line each, with their own pace, nerve and racing line. */
export const DRIVERS = [
  { name: 'You', color: '#ffc233', stripe: '#1d2733', skill: 1.0, offset: 0, style: 0 },
  { name: 'Mara Voss', color: '#e5484d', stripe: '#ffffff', skill: 0.97, offset: -18, style: 1 },
  { name: 'Kenji Sato', color: '#3f8cff', stripe: '#ffffff', skill: 0.95, offset: 16, style: 2 },
  { name: 'Lena Ortiz', color: '#37c978', stripe: '#10231a', skill: 0.93, offset: -8, style: 3 },
  { name: 'Idris Cole', color: '#a55eea', stripe: '#ffffff', skill: 0.9, offset: 22, style: 4 },
];

/** Rubber-banding: how much pace an AI gains when it trails the player, and loses ahead. */
export const RUBBER_BAND = { behind: 1.07, ahead: 0.94, range: 420 };

/** Countdown lights: three reds, then green. Seconds of each light. */
export const COUNTDOWN = { lights: 3, lightSeconds: 0.9 };

/** Skid marks and dust puffs kept on screen; older ones fade out. */
export const MARKS = { max: 420, life: 5 };
export const PARTICLES = { max: 160 };

export const PALETTE = {
  backdrop: '#141a12',
  grass: '#2c4a26',
  grassDark: '#26411f',
  asphalt: '#3a3f46',
  asphaltEdge: '#e8e8e8',
  curbRed: '#d8443c',
  curbWhite: '#f2f2f2',
  centreDash: '#c9a227',
  hudBar: '#10151d',
  hudLine: '#2b3542',
  text: '#f4f6f8',
  muted: '#9aa7b4',
  accent: '#ffc233',
  panel: '#181f28',
  panelLine: '#2b3542',
  lightRed: '#ff3b30',
  lightGreen: '#34e07a',
  lightOff: '#3a2a2a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'emberline-gp.best';

/** HUD speed: pixels per second times this reads as km/h. */
export const KMH_PER_PXS = 0.55;
