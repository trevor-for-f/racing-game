// The rival drivers: each follows the racing line a little off-centre, brakes
// for the corner ahead, and keeps the field close — a rival far behind gets a
// nudge of extra pace, one far ahead eases off, so the race stays a race.
// A small wobble per driver keeps them from looking like trains.
import { curvatureAt, pointAt, tangentAt } from './track.js';

/** The drive input { steer, throttle, brake } for one rival this step. */
export function driveAi(car, race, dt) {
  const rival = car.rival;
  // Look ahead by the braking distance, not a fixed time: the faster the
  // car, the earlier it must commit to the corner's speed.
  const lookDist = car.speed * 0.9 + 120;
  const ahead = car.progress + lookDist / race.trackLength;
  const curve = Math.abs(curvatureAt(ahead));
  const cornerSpeed = Math.min(car.spec.topSpeed, 640 / (1 + curve * 900));
  const targetSpeed = cornerSpeed * rival.skill;

  // Rubber-banding: the gap to the player, in lap fractions, sets the pace —
  // applied to the target speed, so a car behind genuinely drives faster.
  const gap = raceGap(car, race);
  const pace = Math.max(0.86, Math.min(1.1, 1 - gap * 0.9));

  // Aim at a point a little ahead on the racing line, offset to this car's lane.
  const lookU = car.progress + (car.speed * 0.35 + 60) / race.trackLength;
  const point = pointAt(lookU);
  const tangent = tangentAt(lookU);
  const lane = rival.lane * 46;
  const tx = point[0] - tangent[1] * lane + (Math.sin(race.time * 0.7 + rival.wobble * 40) * rival.wobble * 30);
  const ty = point[1] + tangent[0] * lane;
  const dx = tx - car.x;
  const dy = ty - car.y;
  const wantAngle = Math.atan2(dy, dx);
  let diff = wantAngle - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  const speed = car.speed;
  const throttle = speed < targetSpeed * pace ? 1 : 0;
  const brake = speed > targetSpeed * pace * 1.05 ? 1 : 0;
  void dt;
  return { steer, throttle, brake };
}

/** This car's lap progress minus the player's, wrapped to (-0.5, 0.5]. */
function raceGap(car, race) {
  let gap = car.raceProgress - race.player.raceProgress;
  while (gap > 0.5) gap -= 1;
  while (gap < -0.5) gap += 1;
  return gap;
}
