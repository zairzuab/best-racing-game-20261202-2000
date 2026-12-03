// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward
// from a fresh world for a fixed number of steps, steered by the same driver the AI cars
// use (look ahead up the road, brake for the corner ahead), so the frame is what a short
// game really looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { EVENT_RACE_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';

const START_SECONDS = 4.5;
const PLAY_SECONDS = 16;
const END_LIMIT_SECONDS = 150;
const IDLE_DRIVE = { steer: 0, throttle: 0, brake: 0 };

/** Run the world forward `seconds`, the player driven by the AI driver. */
function playForward(world, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    const phase = world.state.phase;
    if (phase === 'finished') return true;
    const drive = phase === 'racing'
      ? world.driveAi(world.player, world, world.player)
      : IDLE_DRIVE;
    if (world.step(STEP, drive) & EVENT_RACE_OVER) return true;
  }
  return world.state.phase === 'finished';
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return
 * the screen to draw over it and the best result to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'end') {
    playForward(world, END_LIMIT_SECONDS);
    const best = world.player.bestLap;
    return { screen: SCREEN_OVER, best: best === null ? null : `best lap ${formatLap(best)}` };
  }
  if (name === 'play') {
    playForward(world, PLAY_SECONDS);
    return { screen: SCREEN_PLAY, best: null };
  }
  // The cover: the lights have just gone green and the pack is charging down the
  // main straight — track, cars, lap counter and speed all in one frame.
  playForward(world, START_SECONDS);
  return { screen: SCREEN_PLAY, best: null };
}

function formatLap(seconds) {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${minutes}:${rest.toFixed(1).padStart(4, '0')}`;
}
