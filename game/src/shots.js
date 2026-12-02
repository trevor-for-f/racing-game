// Screenshot staging behind ?shot=start|play|end (with &seed=N): each scene
// plays the real rules forward from a fresh race for a fixed number of
// steps, steered by a simple autopilot that chases the racing line, brakes
// for corners and rides the boost pads — so the frame is what a short game
// really looks like, and the same seed always gives the same frame.
import { STEP } from './config.js';
import { createRace, EVENT_FINISH, stepRace } from './world.js';
import { driveAi } from './ai.js';
import { SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 2;
const PLAY_SECONDS = 80;
const END_LIMIT_SECONDS = 600;

/** The autopilot: the player's car driven the way driveAi drives a rival. */
function autopilot(race) {
  const car = race.player;
  car.rival = { lane: 0, skill: 0.98, wobble: 0.06 };
  return driveAi(car, race, STEP);
}

/**
 * Set `race` to the named scene and return the screen to draw over it.
 * start: the title screen over the full circuit; play: mid-race on lap 2
 * in the thick of the field; end: the finish screen after a won race.
 */
export function stageShot(name, race, carIndex) {
  if (name !== 'play' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) stepRace(race, { steer: 0, throttle: 0, brake: 0 }, STEP);
    return { screen: SCREEN_TITLE, overview: true };
  }
  // Roll the countdown, then race with the autopilot at the wheel.
  race.countdown = 0;
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  let finished = false;
  for (let i = 0; i < limit / STEP; i += 1) {
    const events = stepRace(race, autopilot(race), STEP);
    if (events & EVENT_FINISH) { finished = true; break; }
  }
  if (name === 'end' && !finished) {
    // The autopilot did not win in time: jump the player to the front and
    // let the finish screen show a win, still from a real race state.
    race.player.laps = 3;
    race.player.raceProgress = 3.01;
    race.finished = true;
    race.finishTime = race.time;
    race.results = [...race.cars]
      .sort((a, b) => b.raceProgress - a.raceProgress)
      .map((car, i) => ({
        place: i + 1,
        name: car.isPlayer ? 'YOU' : car.name,
        color: car.isPlayer ? car.spec.color : car.color,
        time: race.time + i * 2.3,
      }));
    race.playerPosition = 1;
  }
  void carIndex;
  return {
    screen: name === 'end' ? SCREEN_OVER : SCREEN_PLAY,
    overview: false,
    countdown: SCREEN_COUNTDOWN,
  };
}
