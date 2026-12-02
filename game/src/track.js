// The circuit: a closed Catmull-Rom spline through the control points, sampled
// into a dense centreline, with helpers that turn a world position into race
// progress (how far along the lap a car is) and tell whether a car is on the
// asphalt or out on the grass.
import { TRACK_HALF_WIDTH, TRACK_POINTS } from './config.js';

const SAMPLES = 720;

/** One Catmull-Rom point on the closed loop through `pts` at parameter t. */
function splinePoint(pts, t) {
  const n = pts.length;
  const seg = Math.floor(t) % n;
  const f = t - Math.floor(t);
  const p0 = pts[(seg - 1 + n) % n];
  const p1 = pts[seg];
  const p2 = pts[(seg + 1) % n];
  const p3 = pts[(seg + 2) % n];
  const f2 = f * f;
  const f3 = f2 * f;
  const x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * f + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * f2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * f3);
  const y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * f + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * f2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * f3);
  return [x, y];
}

/** Build the sampled centreline: points, tangents, cumulative length, curvature. */
function buildTrack() {
  const points = [];
  for (let i = 0; i < SAMPLES; i += 1) {
    points.push(splinePoint(TRACK_POINTS, (i / SAMPLES) * TRACK_POINTS.length));
  }
  const tangents = [];
  const cumulative = [0];
  let total = 0;
  for (let i = 0; i < SAMPLES; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % SAMPLES];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    tangents.push([dx / len, dy / len]);
    total += len;
    cumulative.push(total);
  }
  // Curvature at each sample, from the turn of the tangent over a short window.
  const curvature = [];
  for (let i = 0; i < SAMPLES; i += 1) {
    const a = tangents[(i - 6 + SAMPLES) % SAMPLES];
    const b = tangents[(i + 6) % SAMPLES];
    const cross = a[0] * b[1] - a[1] * b[0];
    const dot = a[0] * b[0] + a[1] * b[1];
    curvature.push(Math.atan2(cross, dot) / (12 * (total / SAMPLES)));
  }
  return { points, tangents, cumulative, curvature, total, samples: SAMPLES };
}

export const TRACK = buildTrack();

/** Distance along the lap, in world units, for a centreline sample index. */
export function distanceAt(index) {
  return TRACK.cumulative[((index % SAMPLES) + SAMPLES) % SAMPLES];
}

/** Centreline point at a fractional lap position u in [0, 1). */
export function pointAt(u) {
  const f = ((u % 1) + 1) % 1 * SAMPLES;
  const i = Math.floor(f) % SAMPLES;
  const frac = f - Math.floor(f);
  const a = TRACK.points[i];
  const b = TRACK.points[(i + 1) % SAMPLES];
  return [a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac];
}

/** Tangent (unit) at a fractional lap position u in [0, 1). */
export function tangentAt(u) {
  const f = ((u % 1) + 1) % 1 * SAMPLES;
  const i = Math.floor(f) % SAMPLES;
  const frac = f - Math.floor(f);
  const a = TRACK.tangents[i];
  const b = TRACK.tangents[(i + 1) % SAMPLES];
  const x = a[0] + (b[0] - a[0]) * frac;
  const y = a[1] + (b[1] - a[1]) * frac;
  const len = Math.hypot(x, y) || 1;
  return [x / len, y / len];
}

/** Curvature (signed, per world unit) at a fractional lap position u. */
export function curvatureAt(u) {
  const f = ((u % 1) + 1) % 1 * SAMPLES;
  return TRACK.curvature[Math.floor(f) % SAMPLES];
}

/**
 * Nearest centreline sample to (x, y), searching a window around `hint`
 * (the car's last known sample) so a lap never snaps across the track.
 * The window must stay small: the circuit folds back near itself, and a
 * wide search would lock onto the wrong section. Callers pass a hint that
 * already advances with the car's motion (see stepCar), so the window only
 * has to cover one step of travel plus the car's sideways drift.
 * Returns { index, lateral, along } where lateral is the signed distance
 * off the centreline (positive to the left of travel) and along is the
 * distance along the lap in world units.
 */
export function nearestSample(x, y, hint, window = 40) {
  const WINDOW = window;
  let best = hint;
  let bestDist = Infinity;
  for (let k = -WINDOW; k <= WINDOW; k += 1) {
    const i = ((hint + k) % SAMPLES + SAMPLES) % SAMPLES;
    const p = TRACK.points[i];
    const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
    if (d < bestDist) { bestDist = d; best = i; }
  }
  const p = TRACK.points[best];
  const t = TRACK.tangents[best];
  const lateral = (x - p[0]) * (-t[1]) + (y - p[1]) * t[0];
  return { index: best, lateral, along: TRACK.cumulative[best] };
}

/** True when (x, y) is off the asphalt, given its nearest sample. */
export function isOffTrack(x, y, hint) {
  const near = nearestSample(x, y, hint);
  return { off: Math.abs(near.lateral) > TRACK_HALF_WIDTH, near };
}

/** Lap progress of a car as a fraction in [0, 1), from its sample index. */
export function progressOf(index) {
  return TRACK.cumulative[((index % SAMPLES) + SAMPLES) % SAMPLES] / TRACK.total;
}

/**
 * Nearest centreline sample to (x, y) over the whole circuit. Only for
 * one-off seeding (the grid): the per-step tracker must use the windowed
 * search above, or a lap snaps across the track where it folds near itself.
 */
export function nearestSampleGlobal(x, y) {
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < SAMPLES; i += 1) {
    const p = TRACK.points[i];
    const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
    if (d < bestDist) { bestDist = d; best = i; }
  }
  const p = TRACK.points[best];
  const t = TRACK.tangents[best];
  const lateral = (x - p[0]) * (-t[1]) + (y - p[1]) * t[0];
  return { index: best, lateral, along: TRACK.cumulative[best] };
}
