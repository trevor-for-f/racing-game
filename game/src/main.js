// Boot and the one loop: input is read every frame, the race advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens:
// title (pick a car), countdown (three red lights), play, paused and over.
// ?seed=N fixes the rivals' wobble. ?shot=start|play|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { COUNTDOWN_SECONDS, STEP } from './config.js';
import { createRace, EVENT_FINISH, EVENT_LAP, EVENT_SCRAPE, resetRace, stepRace } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import {
  createRenderer, SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE,
} from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const audio = createAudio();
const renderer = createRenderer(canvas);
let carIndex = 0; // Falcon GT, the all-rounder, is the default pick.
let race = createRace(carIndex);
let screen = SCREEN_TITLE;
let best = readBest();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem('sunset-gp-best') ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem('sunset-gp-best', String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts one visit.
  }
}

/** A shot scene: stage it, paint it twice, signal readiness. */
function runShot(name) {
  const scene = stageShot(name, race, carIndex);
  let painted = 0;
  function paint() {
    renderer.draw(race, scene.screen, carIndex, scene.overview);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let accumulator = 0;
  let last = performance.now();
  let countdownLeft = 0;
  let lastBeep = -1;
  let nudgeCooldown = 0;

  // Screen readers (and anyone watching the page's text) hear the screen
  // changes, each lap and the finish.
  function announce(message) {
    status.textContent = message;
  }

  function startCountdown() {
    resetRace(race, carIndex);
    race.countdown = COUNTDOWN_SECONDS;
    countdownLeft = COUNTDOWN_SECONDS;
    lastBeep = -1;
    screen = SCREEN_COUNTDOWN;
    announce('Get ready. Three, two, one, go.');
  }

  function endRace() {
    screen = SCREEN_OVER;
    if (race.playerPosition === 1 && race.finishTime > 0) {
      if (!best || race.finishTime < best) {
        best = race.finishTime;
        saveBest(best);
      }
    }
    announce(`Race over. You finished ${race.playerPosition === 1 ? 'first' : `in place ${race.playerPosition}`}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_CONFIRM) startCountdown();
    } else if (screen === SCREEN_OVER) {
      if (actions & ACTION_CONFIRM) {
        screen = SCREEN_TITLE;
        announce('Sunset Grand Prix. Choose your car.');
      }
    } else if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      }
    } else if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Racing.');
      }
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // Arrow keys browse the three cars; the camera stays on the overview.
      nudgeCooldown -= STEP;
      const nudge = input.nudge();
      if (nudge !== 0 && nudgeCooldown <= 0) {
        carIndex = (carIndex + nudge + 3) % 3;
        race = createRace(carIndex);
        nudgeCooldown = 0.25;
      }
      return;
    }
    if (screen === SCREEN_COUNTDOWN) {
      countdownLeft -= STEP;
      race.countdown = Math.max(0, countdownLeft);
      const step = Math.ceil(countdownLeft);
      if (step !== lastBeep && step >= 0) {
        lastBeep = step;
        audio.countdown(step);
      }
      if (countdownLeft <= 0) {
        race.countdown = 0;
        screen = SCREEN_PLAY;
        announce('Go!');
      }
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const drive = {
      steer: input.steer(),
      throttle: input.throttle(),
      brake: input.brake(),
    };
    const events = stepRace(race, drive, STEP);
    if (events & EVENT_LAP) announce(`Lap ${race.playerLap} of 3.`);
    if (events & EVENT_SCRAPE) audio.scrape();
    if (events & EVENT_FINISH) endRace();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY)) {
      step();
      accumulator -= STEP;
    }
    if (screen === SCREEN_PAUSED || screen === SCREEN_OVER) accumulator = 0;
    audio.engine(Math.min(1, Math.abs(race.player.speed) / 620), screen === SCREEN_PLAY, input.isMuted());
    const overview = screen === SCREEN_TITLE;
    renderer.draw(race, screen, carIndex, overview);
  }

  // Leaving the tab pauses a running race rather than letting rivals run on.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Sunset Grand Prix. Choose your car, then press Space to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
