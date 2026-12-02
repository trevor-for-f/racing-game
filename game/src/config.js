// Shared constants for Sunset Grand Prix: the cars you can pick, the circuit
// they race on, and the numbers that tune how the race feels.
// Everything here is data: the maths lives in track.js, the motion in car.js.
export const STEP = 1 / 60;

// The world is a fixed-size paddock the camera pans across.
export const WORLD = { width: 2600, height: 1800 };

// A lap is three times round the circuit.
export const TOTAL_LAPS = 3;

// How wide the asphalt is, in world units, and how far a car may stray onto
// the grass before the grass starts eating its speed.
export const TRACK_HALF_WIDTH = 92;
export const GRASS_SLOW = 0.55;

// The circuit's shape, as control points for a closed Catmull-Rom spline.
// It reads as one memorable loop: a long start straight, a fast right
// sweeper, a tight left hairpin, an S through the infield, then a final
// kink back onto the straight. The finish line sits on the straight.
export const TRACK_POINTS = [
  [300, 900], [520, 620], [900, 480], [1300, 460], [1680, 500],
  [1980, 640], [2220, 900], [2300, 1180], [2140, 1420], [1820, 1520],
  [1500, 1440], [1380, 1240], [1180, 1180], [980, 1300], [760, 1480],
  [480, 1460], [300, 1240],
];

// Two glowing boost pads sit on the racing line: one out of the hairpin,
// one on the run to the final kink.
export const BOOST_PADS = [
  { u: 0.52, label: 'BOOST' },
  { u: 0.86, label: 'BOOST' },
];

// The three cars on the title screen. Same engine, different character:
// the Comet is fastest flat out but slides, the Falcon is the all-rounder,
// the Badger grips and launches hardest but tops out early.
export const CARS = [
  {
    id: 'falcon', name: 'FALCON GT', color: '#ff7a1a', dark: '#c2410c',
    topSpeed: 620, accel: 420, brake: 760, grip: 3.4, drift: 0.55,
    blurb: 'Balanced · forgiving in the corners',
  },
  {
    id: 'comet', name: 'COMET S', color: '#22d3ee', dark: '#0e7490',
    topSpeed: 700, accel: 380, brake: 700, grip: 2.7, drift: 0.8,
    blurb: 'Fastest on the straight · slides wide',
  },
  {
    id: 'badger', name: 'BADGER R', color: '#a3e635', dark: '#4d7c0f',
    topSpeed: 560, accel: 520, brake: 820, grip: 4.2, drift: 0.35,
    blurb: 'Grips and launches · tops out early',
  },
];

// The rivals, each with its own silhouette colour and temperament.
export const RIVALS = [
  { name: 'VEX', color: '#f472b6', dark: '#be185d', skill: 0.97, wobble: 0.05 },
  { name: 'ORIN', color: '#a78bfa', dark: '#6d28d9', skill: 0.93, wobble: 0.09 },
  { name: 'MOSS', color: '#facc15', dark: '#a16207', skill: 0.89, wobble: 0.13 },
];

// Countdown timing and the palette the renderer paints with.
export const COUNTDOWN_SECONDS = 3;
export const PALETTE = {
  grassA: '#3f7d3a', grassB: '#356f31', asphalt: '#3a3f4a', asphaltEdge: '#e8e8e8',
  curbA: '#e11d48', curbB: '#f8fafc', sand: '#c2a878', wall: '#f1f5f9',
  hud: '#0f172a', hudSoft: 'rgba(15, 23, 42, 0.72)', accent: '#fb923c',
};
