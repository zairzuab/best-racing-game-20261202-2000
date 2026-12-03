// The race itself, with no drawing and no browser in it: five cars on the circuit, their
// physics (throttle, braking, steering that fades at speed, a tail that slides out when
// you turn hard and fast, grass that drags), the AI drivers chasing the racing line with
// rubber-banding, lap counting off the centreline, positions, the start lights and the
// finish. step() advances one fixed step and returns what happened as bit flags.

import {
  CAR, CAR_COUNT, COUNTDOWN, DRIVERS, LAPS, MARKS, PARTICLES, RUBBER_BAND,
} from './config.js';
import { createTrack } from './track.js';

export const EVENT_COUNTDOWN_GO = 1;
export const EVENT_LAP = 2;
export const EVENT_FINISH = 4;
export const EVENT_RACE_OVER = 8;

const TWO_PI = Math.PI * 2;

/** The smallest signed turn from one heading to another, in (-PI, PI]. */
function angleTo(from, to) {
  let diff = to - from;
  while (diff > Math.PI) diff -= TWO_PI;
  while (diff <= -Math.PI) diff += TWO_PI;
  return diff;
}

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

/** A sample index as a signed offset from the start line (behind the line is negative). */
function signedProgress(track, index) {
  return index <= track.count / 2 ? index : index - track.count;
}

/**
 * How one car drives itself: steer toward a point up the road, brake for the corner
 * ahead, and (for the AI) ease off when another car sits right in front of it.
 */
function driveAi(car, world, player) {
  const track = world.track;
  const lookAhead = 7 + Math.floor(Math.abs(car.forwardSpeed) * 0.045);
  const target = track.pointAt(car.sample + lookAhead, car.offset);
  const wantAngle = Math.atan2(target.y - car.y, target.x - car.x);
  const steer = clamp(angleTo(car.angle, wantAngle) * 2.4, -1, 1);

  // The corner ahead sets the pace: the tighter it is, the slower the target speed.
  // The scan reaches well past the steering lookahead, so the car is already slow
  // when a hairpin arrives instead of discovering it mid-corner.
  let corner = 0;
  for (let step = 4; step <= 40; step += 2) corner = Math.max(corner, track.samples[(car.sample + step) % track.count].curve);
  let targetSpeed = clamp(640 - corner * 2200, 220, 640);
  targetSpeed *= car.skill;
  if (player && car !== player) {
    const gap = car.totalProgress - player.totalProgress;
    if (gap < -RUBBER_BAND.range) targetSpeed *= RUBBER_BAND.behind;
    else if (gap > RUBBER_BAND.range) targetSpeed *= RUBBER_BAND.ahead;
  }
  let throttle = 1;
  let brake = 0;
  if (car.forwardSpeed > targetSpeed + 30) {
    throttle = 0;
    brake = car.forwardSpeed > targetSpeed + 80 ? 1 : 0;
  }
  // Do not ram the car ahead: lift when it is close and slower.
  for (const other of world.cars) {
    if (other === car || other.finished) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const along = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
    const across = Math.abs(-dx * Math.sin(car.angle) + dy * Math.cos(car.angle));
    if (along > 0 && along < 64 && across < 26 && other.forwardSpeed < car.forwardSpeed) {
      throttle = 0;
      if (along < 40) brake = 1;
    }
  }
  return { steer, throttle, brake };
}

export function createWorld(random) {
  const track = createTrack();
  const cars = [];
  for (let index = 0; index < CAR_COUNT; index += 1) {
    const driver = DRIVERS[index];
    cars.push({
      index,
      name: driver.name,
      color: driver.color,
      stripe: driver.stripe,
      skill: driver.skill,
      offset: driver.offset,
      style: driver.style,
      x: 0, y: 0, angle: 0,
      velX: 0, velY: 0,
      forwardSpeed: 0,
      steer: 0, throttle: 0, brake: 0,
      sample: track.startIndex,
      prevSigned: 0,
      gridOffset: 0,
      travelled: 0,
      totalProgress: 0,
      lapsCompleted: 0,
      lap: 1,
      lapStart: 0,
      lapTimes: [],
      bestLap: null,
      justLapped: false,
      finished: false,
      finishTime: null,
      offTrack: false,
      drifting: false,
      wrongWay: 0,
      isPlayer: index === 0,
    });
  }
  const player = cars[0];
  const marks = [];
  const particles = [];
  const state = {
    track, cars, player, marks, particles,
    phase: 'countdown',
    countdown: COUNTDOWN.lights * COUNTDOWN.lightSeconds,
    countdownTotal: COUNTDOWN.lights * COUNTDOWN.lightSeconds,
    elapsed: 0,
    results: null,
    resultsAt: 0,
  };

  /** Line the cars up on the grid: two columns, staggered, behind the start line. */
  function gridCars() {
    for (let index = 0; index < cars.length; index += 1) {
      const car = cars[index];
      const row = Math.floor(index / 2);
      const side = index % 2 === 0 ? -1 : 1;
      const spot = track.pointAt(track.startIndex - 12 - row * 12, side * 26);
      car.x = spot.x;
      car.y = spot.y;
      car.angle = spot.angle;
      car.velX = 0;
      car.velY = 0;
      car.forwardSpeed = 0;
      car.sample = (track.startIndex - 12 - row * 12 + track.count * 2) % track.count;
      car.prevSigned = signedProgress(track, car.sample);
      car.gridOffset = -car.prevSigned;
      car.travelled = 0;
      car.totalProgress = -car.gridOffset;
      car.lapsCompleted = 0;
      car.lap = 1;
      car.lapStart = 0;
      car.lapTimes = [];
      car.bestLap = null;
      car.justLapped = false;
      car.finished = false;
      car.finishTime = null;
      car.offTrack = false;
      car.drifting = false;
      car.wrongWay = 0;
    }
  }

  function reset() {
    marks.length = 0;
    particles.length = 0;
    gridCars();
    state.phase = 'countdown';
    state.countdown = state.countdownTotal;
    state.elapsed = 0;
    state.results = null;
    state.resultsAt = 0;
  }

  function addMark(car, rear) {
    if (marks.length >= MARKS.max) marks.shift();
    marks.push({ x: rear.x, y: rear.y, angle: car.angle, life: MARKS.life });
  }

  function addParticle(x, y, kind) {
    if (particles.length >= PARTICLES.max) particles.shift();
    particles.push({
      x, y,
      vx: (random() - 0.5) * 60,
      vy: (random() - 0.5) * 60 - 20,
      life: kind === 'smoke' ? 0.9 : 0.5,
      max: kind === 'smoke' ? 0.9 : 0.5,
      kind,
    });
  }

  /** One car, one step: engine, steering, grip, grass, the soft wall, lap counting. */
  function stepCar(car, input, dt) {
    const near = track.nearest(car.x, car.y, car.sample);
    car.sample = near.index;
    car.offTrack = near.distance > track.halfWidth - 6;

    // Distance travelled along the road, unwrapped: a jump across the sample ring's
    // seam counts as a few steps forward, not a whole lap backwards.
    const signed = signedProgress(track, car.sample);
    let delta = signed - car.prevSigned;
    if (delta < -track.count / 2) delta += track.count;
    else if (delta > track.count / 2) delta -= track.count;
    car.prevSigned = signed;
    car.travelled += delta;
    // Progress from the line itself, so the grid's head start never counts as a lap.
    car.totalProgress = car.travelled - car.gridOffset;

    // Wrong way: the travelled distance falling means the car turned around.
    if (delta < -0.5) car.wrongWay += dt;
    else car.wrongWay = Math.max(0, car.wrongWay - dt * 2);

    // A lap completes each time the distance from the line passes another full loop.
    const laps = Math.max(0, Math.floor((car.travelled - car.gridOffset) / track.count));
    if (laps > car.lapsCompleted) {
      car.lapsCompleted = laps;
      const lapTime = state.elapsed - car.lapStart;
      car.lapStart = state.elapsed;
      car.lapTimes.push(lapTime);
      if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
      car.justLapped = true;
      if (car.lapsCompleted >= LAPS && !car.finished) {
        car.finished = true;
        car.finishTime = state.elapsed;
      }
    }
    car.lap = Math.min(LAPS, car.lapsCompleted + 1);

    const fwdX = Math.cos(car.angle);
    const fwdY = Math.sin(car.angle);
    let fSpeed = car.velX * fwdX + car.velY * fwdY;
    let latX = car.velX - fwdX * fSpeed;
    let latY = car.velY - fwdY * fSpeed;

    const topSpeed = car.offTrack ? CAR.grassMaxSpeed : CAR.maxSpeed;
    if (input.throttle && fSpeed < topSpeed) fSpeed += CAR.accel * dt;
    if (input.brake) {
      fSpeed -= (fSpeed > 40 ? CAR.brake : CAR.accel * 0.55) * dt;
      if (fSpeed < -CAR.reverseMax) fSpeed = -CAR.reverseMax;
    }
    const drag = car.offTrack ? CAR.grassDrag : CAR.roadDrag;
    fSpeed -= fSpeed * drag * dt;

    // Steering bites less the faster you go, and nothing at a standstill.
    const speedFactor = clamp(Math.abs(fSpeed) / 200, 0, 1);
    const falloff = 1 - clamp(Math.abs(fSpeed) / CAR.maxSpeed, 0, 1) * 0.45;
    car.angle += input.steer * CAR.steerRate * speedFactor * falloff * dt * (fSpeed < 0 ? -1 : 1);
    car.steer = input.steer;

    // The tail slides out on full lock at speed: grip drops, the car drifts.
    const sliding = Math.abs(input.steer) > 0.85 && Math.abs(fSpeed) > CAR.driftSpeed;
    const grip = car.offTrack ? CAR.gripGrass : sliding ? CAR.gripDrift : CAR.gripRoad;
    const decay = Math.exp(-grip * dt);
    latX *= decay;
    latY *= decay;
    const slide = Math.hypot(latX, latY);
    car.drifting = sliding && slide > 60;

    const newFwdX = Math.cos(car.angle);
    const newFwdY = Math.sin(car.angle);
    car.velX = newFwdX * fSpeed + latX;
    car.velY = newFwdY * fSpeed + latY;
    car.forwardSpeed = fSpeed;
    car.x += car.velX * dt;
    car.y += car.velY * dt;

    // Soft wall: far off the road the car is put back on the boundary and only the
    // velocity carrying it away from the road is taken off, so it slides along the
    // wall and can steer back instead of being pinned there, crawling.
    const far = track.nearest(car.x, car.y, car.sample);
    if (far.distance > track.halfWidth + 95) {
      const sample = track.samples[far.index];
      const normalX = -Math.sin(sample.angle) * Math.sign(far.side);
      const normalY = Math.cos(sample.angle) * Math.sign(far.side);
      const limit = track.halfWidth + 95;
      car.x = sample.x + normalX * limit;
      car.y = sample.y + normalY * limit;
      const outward = car.velX * normalX + car.velY * normalY;
      if (outward > 0) {
        car.velX -= normalX * outward;
        car.velY -= normalY * outward;
      }
      car.forwardSpeed = car.velX * newFwdX + car.velY * newFwdY;
      if (random() < 0.6) addParticle(car.x, car.y, 'spark');
    }

    // Skid marks from the rear wheels while drifting, dust while off the road.
    if (car.drifting) {
      const rearX = car.x - newFwdX * (CAR.length / 2);
      const rearY = car.y - newFwdY * (CAR.length / 2);
      addMark(car, { x: rearX, y: rearY });
      if (random() < 0.5) addParticle(rearX, rearY, 'smoke');
    } else if (car.offTrack && Math.abs(fSpeed) > 120 && random() < 0.4) {
      addParticle(car.x - newFwdX * (CAR.length / 2), car.y - newFwdY * (CAR.length / 2), 'dust');
    }
    car.throttle = input.throttle;
    car.brake = input.brake;
  }

  /** Keep the cars from driving through each other: a soft shove apart. */
  function separateCars() {
    for (let a = 0; a < cars.length; a += 1) {
      for (let b = a + 1; b < cars.length; b += 1) {
        const first = cars[a];
        const second = cars[b];
        const dx = second.x - first.x;
        const dy = second.y - first.y;
        const distance = Math.hypot(dx, dy);
        const min = CAR.length * 0.92;
        if (distance > 0.01 && distance < min) {
          const push = (min - distance) / 2;
          const nx = dx / distance;
          const ny = dy / distance;
          first.x -= nx * push;
          first.y -= ny * push;
          second.x += nx * push;
          second.y += ny * push;
          first.forwardSpeed *= 0.985;
          second.forwardSpeed *= 0.985;
        }
      }
    }
  }

  /** Positions, best first: finished cars by their finish time, then by progress. */
  function positions() {
    return [...cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgress - a.totalProgress;
    });
  }

  function finishRace() {
    const order = positions();
    const winnerTime = order[0].finishTime;
    state.results = order.map((car, index) => ({
      position: index + 1,
      name: car.name,
      color: car.color,
      bestLap: car.bestLap,
      total: car.finishTime,
      gap: car.finishTime === null ? null : car.finishTime - winnerTime,
      lapsBehind: car.finishTime === null ? LAPS - car.lapsCompleted : 0,
      isPlayer: car.isPlayer,
    }));
    state.phase = 'finished';
    state.resultsAt = state.elapsed;
  }

  /**
   * One fixed step. `drive` is { steer, throttle, brake } for the player. During the
   * countdown the cars hold still; once the lights go green they race. Returns bit flags.
   */
  function step(dt, drive) {
    let events = 0;
    if (state.phase === 'countdown') {
      state.countdown -= dt;
      if (state.countdown <= 0) {
        state.phase = 'racing';
        state.elapsed = 0;
        for (const car of cars) car.lapStart = 0;
        events |= EVENT_COUNTDOWN_GO;
      }
      return events;
    }
    if (state.phase === 'finished') return events;
    state.elapsed += dt;

    for (const car of cars) {
      if (car.finished) continue;
      const input = car.isPlayer ? drive : driveAi(car, { track, cars }, player);
      stepCar(car, input, dt);
      if (car.justLapped) {
        car.justLapped = false;
        if (car.isPlayer) events |= EVENT_LAP;
      }
      if (car.finished) events |= EVENT_FINISH;
    }
    separateCars();

    for (const mark of marks) mark.life -= dt;
    while (marks.length > 0 && marks[0].life <= 0) marks.shift();
    for (let index = particles.length - 1; index >= 0; index -= 1) {
      const particle = particles[index];
      particle.life -= dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      if (particle.life <= 0) particles.splice(index, 1);
    }

    // The race ends when the player finishes; the field is ranked where it stands.
    if (player.finished) {
      finishRace();
      events |= EVENT_RACE_OVER;
    }
    return events;
  }

  reset();
  return { state, track, cars, player, reset, step, positions, driveAi };
}
