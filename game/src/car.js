// One racing car: position, heading, speed and the arcade physics that move
// it. Steering bites harder the faster the car goes up to a point, then the
// rear steps out: steer hard at speed and the car drifts, scrubs speed and
// leaves marks. Grass drags, walls scrape, boost pads shove.
import { GRASS_SLOW, TRACK_HALF_WIDTH } from './config.js';
import { nearestSample, progressOf, TRACK } from './track.js';

/** A fresh car on the grid, facing along the start straight. */
export function createCar(spec, x, y, angle) {
  return {
    spec, x, y, angle, speed: 0,
    // Slip angle: how far the car's velocity points away from its nose.
    slip: 0, drifting: false, scraping: false, offTrack: false,
    boost: 0, boostCooldown: 0, sample: 0, lateral: 0, progress: 0,
    laps: 0, raceProgress: 0, prevProgress: 0, sinceLine: 0, scrapeTime: 0,
    // Skid marks the renderer draws: {x, y, life} pairs, newest last.
    marks: [],
  };
}

/**
 * Advance one car a fixed step. `drive` is { steer (-1..1), throttle (0..1),
 * brake (0..1) }; `onPad` is true while the car sits on a boost pad.
 * Returns nothing; the car is mutated in place.
 */
export function stepCar(car, drive, dt) {
  const s = car.spec;
  const speed = car.speed;
  const absSpeed = Math.abs(speed);

  // Steering: the turn rate grows with speed and then levels off, so the car
  // stays nimble in the slow corners but cannot take the hairpin flat out —
  // the corners reward braking early. Almost nothing in reverse.
  const steerAuthority = 2.4 * (absSpeed / (absSpeed + 140));
  const steer = drive.steer * steerAuthority * (speed < -10 ? -1 : 1);
  const wantSlip = drive.steer * Math.min(0.55, absSpeed / 900);
  car.slip += (wantSlip - car.slip) * Math.min(1, s.grip * dt * 2.2);
  car.drifting = Math.abs(car.slip) > 0.22 && absSpeed > 260;
  car.angle += steer * dt * (1 - Math.abs(car.slip) * 0.35);

  // Throttle, braking and drag. Boost multiplies the engine for a moment.
  const boosting = car.boost > 0;
  if (boosting) car.boost -= dt;
  if (car.boostCooldown > 0) car.boostCooldown -= dt;
  const engine = s.accel * (boosting ? 1.9 : 1);
  if (drive.throttle > 0 && speed < s.topSpeed * (boosting ? 1.25 : 1)) {
    car.speed += engine * drive.throttle * dt;
  }
  if (drive.brake > 0) {
    car.speed -= s.brake * drive.brake * dt * Math.sign(speed || 1);
    if (Math.sign(car.speed) !== Math.sign(speed) && Math.abs(car.speed) < 30) car.speed = 0;
  }
  // Rolling drag plus the extra scrub a drift costs.
  car.speed -= car.speed * (0.12 + (car.drifting ? 0.55 : 0)) * dt;
  if (Math.abs(car.speed) < 4 && drive.throttle === 0 && drive.brake === 0) car.speed = 0;

  // Move along the nose, with the slip angle bending the velocity sideways.
  const velAngle = car.angle + car.slip;
  car.x += Math.cos(velAngle) * car.speed * dt;
  car.y += Math.sin(velAngle) * car.speed * dt;

  // Off the asphalt the grass drags the car down hard. The sample tracker
  // follows the car's own motion: the hint advances by the distance the car
  // just covered, so the window never has to reach across the circuit to a
  // section that merely lies nearby (the hairpin folds back on the straight).
  const spacing = TRACK.total / TRACK.samples;
  const advance = Math.round((car.speed * dt) / spacing);
  const predicted = (((car.sample + advance) % TRACK.samples) + TRACK.samples) % TRACK.samples;
  const ground = nearestSample(car.x, car.y, predicted, 30);
  car.offTrack = Math.abs(ground.lateral) > TRACK_HALF_WIDTH;
  car.sample = ground.index;
  car.lateral = ground.lateral;
  car.progress = progressOf(car.sample);
  if (car.offTrack) car.speed *= 1 - (1 - GRASS_SLOW) * 2.4 * dt;

  // Too far off the racing surface is a wall: clamp only the sideways
  // distance back to it, keeping the along-track distance the car just
  // covered — snapping the car to the wall point of its sample would throw
  // that progress away and pin it there forever. A scrape costs speed over
  // time, not per frame.
  const wallAt = TRACK_HALF_WIDTH + 46;
  car.scraping = false;
  if (Math.abs(car.lateral) > wallAt) {
    const side = Math.sign(car.lateral) || 1;
    const p = TRACK.points[car.sample];
    const tg = TRACK.tangents[car.sample];
    const nx = -tg[1];
    const ny = tg[0];
    // Split the car's offset from the centreline into along-track and
    // sideways parts; keep the first, clamp the second to the wall.
    const along = (car.x - p[0]) * tg[0] + (car.y - p[1]) * tg[1];
    car.x = p[0] + tg[0] * along + nx * side * wallAt;
    car.y = p[1] + tg[1] * along + ny * side * wallAt;
    car.speed *= Math.max(0, 1 - 1.5 * dt);
    car.scraping = true;
    // Slide along the wall instead of grinding into it: bend the nose
    // toward the track direction so the car follows the wall round the
    // corner instead of sitting in the pocket.
    const trackAngle = Math.atan2(tg[1], tg[0]);
    let diff = trackAngle - car.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    car.angle += diff * Math.min(1, 3 * dt);
    car.slip *= 0.5;
    const fresh = nearestSample(car.x, car.y, car.sample, 30);
    car.sample = fresh.index;
    car.lateral = fresh.lateral;
    // A car that grinds the wall for over a second is put back on the
    // asphalt at its place on the track, half its speed gone: the arcade
    // reset, with a time loss instead of a dead end.
    car.scrapeTime += dt;
    if (car.scrapeTime > 1.2) {
      car.scrapeTime = 0;
      const at = TRACK.points[car.sample];
      const tt = TRACK.tangents[car.sample];
      car.x = at[0];
      car.y = at[1];
      car.angle = Math.atan2(tt[1], tt[0]);
      car.slip = 0;
      car.speed *= 0.5;
    }
  } else {
    car.scrapeTime = 0;
  }

  // Drifting lays rubber: keep the last couple of seconds of marks.
  if (car.drifting) {
    car.marks.push({ x: car.x, y: car.y, life: 1 });
    if (car.marks.length > 240) car.marks.splice(0, car.marks.length - 240);
  }
  for (let i = car.marks.length - 1; i >= 0; i -= 1) {
    car.marks[i].life -= dt * 0.25;
    if (car.marks[i].life <= 0) car.marks.splice(i, 1);
  }
}
