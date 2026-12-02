// The race itself: the grid, the laps, the positions, the clock and the
// collisions. A car finishes a lap when its progress wraps past the line;
// positions come from total distance covered. The race ends when the player
// crosses the line after the final lap, and the rivals keep their own times.
import { BOOST_PADS, CARS, RIVALS, TOTAL_LAPS } from './config.js';
import { createCar, stepCar } from './car.js';
import { driveAi } from './ai.js';
import { pointAt, nearestSampleGlobal, progressOf, tangentAt, TRACK } from './track.js';

export const EVENT_FINISH = 1;
export const EVENT_LAP = 2;
export const EVENT_SCRAPE = 4;

const GRID_GAP = 150;
const CAR_LENGTH = 46;

/** Place the four cars on the grid behind the finish line, player last. */
export function createRace(carIndex) {
  const playerSpec = CARS[carIndex];
  const cars = [];
  const startU = 0.985;
  const start = pointAt(startU);
  const tangent = tangentAt(startU);
  const normal = [-tangent[1], tangent[0]];
  // Grid slots: two columns, rivals ahead, player at the back.
  const slots = [
    { lane: -1, row: 0, rival: RIVALS[0] },
    { lane: 1, row: 0, rival: RIVALS[1] },
    { lane: -1, row: 1, rival: RIVALS[2] },
    { lane: 1, row: 1, rival: null },
  ];
  for (const slot of slots) {
    const back = GRID_GAP * (slot.row + 1);
    const x = start[0] - tangent[0] * back + normal[0] * slot.lane * 46;
    const y = start[1] - tangent[1] * back + normal[1] * slot.lane * 46;
    const angle = Math.atan2(tangent[1], tangent[0]);
    if (slot.rival === null) {
      const car = createCar(playerSpec, x, y, angle);
      car.isPlayer = true;
      cars.push(car);
    } else {
      const spec = { ...playerSpec, topSpeed: playerSpec.topSpeed * 0.96, accel: playerSpec.accel * 0.97 };
      const car = createCar(spec, x, y, angle);
      car.rival = { ...slot.rival, lane: slot.lane };
      car.color = slot.rival.color;
      car.dark = slot.rival.dark;
      car.name = slot.rival.name;
      cars.push(car);
    }
  }
  const player = cars.find((c) => c.isPlayer);
  // Seed each car's sample from its actual grid slot with a whole-circuit
  // search, so the windowed tracker locks on at once. The lap clock starts
  // at zero distance: the short run from the grid to the line does not
  // count as a lap, the first full loop does.
  for (const car of cars) {
    const near = nearestSampleGlobal(car.x, car.y);
    car.sample = near.index;
    car.progress = progressOf(car.sample);
    car.raceProgress = raceProgress(car);
    car.sinceLine = 0;
    car.prevProgress = car.progress;
  }
  return {
    cars, player, time: 0, trackLength: TRACK.total,
    finished: false, finishTime: 0, results: [],
    playerLap: 1, playerPosition: 4, lastLapTime: 0, bestLapTime: 0,
    lapStartTime: 0, lapTimes: [], countdown: 0,
  };
}

/** Total distance covered, in laps plus lap fraction, for ranking. */
function raceProgress(car) {
  return car.laps * 1 + progressOf(car.sample);
}

/**
 * Advance the race one fixed step. `drive` is the player's input; during the
 * countdown every car holds still. Returns an event bitmask.
 */
export function stepRace(race, drive, dt) {
  let events = 0;
  race.time += dt;
  if (race.countdown > 0) return events;

  for (const car of race.cars) {
    const input = car.isPlayer ? drive : driveAi(car, race, dt);
    // Boost pads: crossing one arms a short burst.
    const before = car.sample;
    stepCar(car, input, dt);
    car.raceProgress = raceProgress(car);
    if (car.isPlayer && car.boostCooldown <= 0) {
      for (const pad of BOOST_PADS) {
        const padSample = Math.floor(pad.u * TRACK.samples);
        const crossed = before < padSample && car.sample >= padSample
          || before > TRACK.samples - 20 && car.sample < 20 && pad.u < 0.05;
        if (crossed) { car.boost = 1.5; car.boostCooldown = 4; break; }
      }
    }
    if (car.scraping && car.isPlayer) events |= EVENT_SCRAPE;
  }

  // Car-to-car bumps: push overlapping cars apart and trade a little speed.
  for (let i = 0; i < race.cars.length; i += 1) {
    for (let j = i + 1; j < race.cars.length; j += 1) {
      const a = race.cars[i];
      const b = race.cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = CAR_LENGTH * 0.9;
      if (dist > 0.01 && dist < min) {
        const push = (min - dist) / 2;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        const swap = a.speed;
        a.speed = a.speed * 0.7 + b.speed * 0.3;
        b.speed = b.speed * 0.7 + swap * 0.3;
      }
    }
  }

  // Laps: a car laps when its progress wraps from near 1 back to near 0,
  // and only once it has covered most of a lap since the last line crossing.
  // The distance since the line is accumulated step by step (a wrap-aware
  // delta), never derived from the lap count: deriving it from the count
  // deadlocks, because the count is what the crossing is meant to raise.
  for (const car of race.cars) {
    const frac = car.raceProgress - Math.floor(car.raceProgress);
    let delta = frac - car.prevProgress;
    if (delta < -0.5) delta += 1;
    if (delta > 0.5) delta -= 1;
    car.sinceLine = (car.sinceLine || 0) + delta;
    if (car.prevProgress > 0.9 && frac < 0.1 && car.sinceLine > 0.8) {
      car.laps += 1;
      car.sinceLine -= 1;
      if (car.isPlayer) {
        const lapTime = race.time - race.lapStartTime;
        race.lapTimes.push(lapTime);
        race.lastLapTime = lapTime;
        if (!race.bestLapTime || lapTime < race.bestLapTime) race.bestLapTime = lapTime;
        race.lapStartTime = race.time;
        race.playerLap = Math.min(TOTAL_LAPS, car.laps + 1);
        events |= EVENT_LAP;
      }
    }
    car.prevProgress = frac;
  }

  // Positions, best first, by total distance covered. Refresh the totals
  // first: the lap loop above may just have raised a car's lap count, and
  // the totals the car loop wrote still carry the old one — ranking on
  // them would put a car that just finished the race last.
  for (const car of race.cars) car.raceProgress = raceProgress(car);
  const order = [...race.cars].sort((a, b) => b.raceProgress - a.raceProgress);
  race.playerPosition = order.indexOf(race.player) + 1;

  // The player's finish: crossing the line after the final lap. The
  // results rank by distance covered; each car's time is estimated from
  // the gap in distance, so the winner's time is the smallest and every
  // gap behind it is positive.
  if (!race.finished && (race.player.laps || 0) >= TOTAL_LAPS) {
    race.finished = true;
    race.finishTime = race.time;
    const secondsPerUnit = race.time / Math.max(0.5, race.player.raceProgress);
    const winner = order[0];
    const winnerTime = race.time - (winner.raceProgress - race.player.raceProgress) * secondsPerUnit;
    race.results = order.map((car, i) => ({
      place: i + 1,
      name: car.isPlayer ? 'YOU' : car.name,
      color: car.isPlayer ? car.spec.color : car.color,
      laps: car.laps || 0,
      progress: car.raceProgress,
      time: winnerTime + (winner.raceProgress - car.raceProgress) * secondsPerUnit,
    }));
    events |= EVENT_FINISH;
  }
  return events;
}

/** Reset every car to the grid for a fresh race with the same car pick. */
export function resetRace(race, carIndex) {
  const fresh = createRace(carIndex);
  Object.assign(race, fresh);
}
