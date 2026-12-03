// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and race over. Sound
// is synthesised live and starts on the first gesture that starts a race.
//
// ?seed=N fixes the traffic pattern. ?shot=start|play|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, CAR, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_COUNTDOWN_GO, EVENT_FINISH, EVENT_LAP, EVENT_RACE_OVER } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return window.localStorage.getItem(BEST_KEY) || null;
  } catch {
    return null;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, value);
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, false);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and the laps.
  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    audio.ensure();
    audio.resume();
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Racing. Three laps. Lights out soon.');
  }

  function endRace() {
    screen = SCREEN_OVER;
    const player = world.player;
    const standing = world.positions().indexOf(player) + 1;
    const result = `P${standing} · best lap ${player.bestLap === null ? '--' : player.bestLap.toFixed(1)}s`;
    if (best === null || (standing === 1 && !best.startsWith('P1'))) {
      best = result;
      saveBest(best);
    }
    audio.finishFanfare();
    announce(`Race over. You finished P${standing} of ${world.cars.length}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) audio.setMuted(!audio.muted);
    if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_OVER)) startRace();
    else if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startRace();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Racing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) return;
    const events = world.step(STEP, input.drive());
    if (events & EVENT_COUNTDOWN_GO) {
      audio.countdownGo();
      announce('Go!');
    }
    if (events & EVENT_LAP) {
      audio.lapChime();
      announce(`Lap ${world.player.lap} of 3.`);
    }
    if (events & EVENT_FINISH && !world.player.finished) announce('A car has finished.');
    if (events & EVENT_RACE_OVER) endRace();
    // The engine and the skid follow the player's car every frame.
    const player = world.player;
    audio.engine(Math.min(1, Math.abs(player.forwardSpeed) / CAR.maxSpeed), player.throttle);
    audio.skid(player.drifting ? 1 : 0);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, audio.muted);
  }

  // Leaving the tab pauses a running race rather than letting the field drive off unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberline GP. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
