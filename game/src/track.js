// The circuit: a closed Catmull-Rom spline through the control points, cut into even
// samples. Every sample knows its place on the road, the road's direction there and how
// tight the corner is, so lap counting, positions and the AI's braking all read off it.

import { START_POINT, TRACK_HALF_WIDTH, TRACK_POINTS, TRACK_SAMPLES } from './config.js';

/** Wrap an index onto the sample ring. */
function wrap(index, count) {
  return ((index % count) + count) % count;
}

/** One point of the closed Catmull-Rom spline: t runs 0..points.length, whole numbers are the control points. */
function splinePoint(points, t) {
  const count = points.length;
  const segment = Math.floor(t) % count;
  const u = t - Math.floor(t);
  const p0 = points[wrap(segment - 1, count)];
  const p1 = points[segment];
  const p2 = points[wrap(segment + 1, count)];
  const p3 = points[wrap(segment + 2, count)];
  const u2 = u * u;
  const u3 = u2 * u;
  return {
    x: 0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * u + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * u2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * u3),
    y: 0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * u + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * u2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * u3),
  };
}

/** Build the sampled circuit: positions, headings and a corner-tightness value per sample. */
export function createTrack() {
  const count = TRACK_SAMPLES;
  const samples = [];
  for (let index = 0; index < count; index += 1) {
    const point = splinePoint(TRACK_POINTS, (index / count) * TRACK_POINTS.length);
    samples.push({ x: point.x, y: point.y, angle: 0, curve: 0 });
  }
  // Heading from the neighbours, and corner tightness from how fast the heading turns.
  for (let index = 0; index < count; index += 1) {
    const prev = samples[wrap(index - 1, count)];
    const next = samples[wrap(index + 1, count)];
    samples[index].angle = Math.atan2(next.y - prev.y, next.x - prev.x);
  }
  for (let index = 0; index < count; index += 1) {
    const before = samples[wrap(index - 8, count)].angle;
    const after = samples[wrap(index + 8, count)].angle;
    let turn = after - before;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    samples[index].curve = Math.abs(turn);
  }
  // The start/finish line: the sample nearest the configured start point. The ring is
  // then rotated so that sample is index 0: lap counting, the grid and the signed
  // progress all read from the line, not from the spline's first control point.
  let startIndex = 0;
  let startDistance = Infinity;
  for (let index = 0; index < count; index += 1) {
    const dx = samples[index].x - START_POINT.x;
    const dy = samples[index].y - START_POINT.y;
    const d = dx * dx + dy * dy;
    if (d < startDistance) {
      startDistance = d;
      startIndex = index;
    }
  }
  if (startIndex !== 0) samples.push(...samples.splice(0, startIndex));
  startIndex = 0;
  const halfWidth = TRACK_HALF_WIDTH;

  /**
   * The sample nearest a point, with how far off the centreline it is and on which side
   * (positive is the road's left). With a hint (the car's last sample) only the ring
   * around it is searched: where the road passes near itself, a global scan would snap
   * a car onto the wrong branch, but the car can only have moved a few samples since
   * its last step. Without a hint, or when the window's best is far off the road, the
   * whole ring is scanned instead.
   */
  function nearest(x, y, hint) {
    let best = 0;
    let bestDistance = Infinity;
    const search = (from, to) => {
      for (let index = from; index <= to; index += 1) {
        const wrapped = wrap(index, count);
        const dx = samples[wrapped].x - x;
        const dy = samples[wrapped].y - y;
        const d = dx * dx + dy * dy;
        if (d < bestDistance) {
          bestDistance = d;
          best = wrapped;
        }
      }
    };
    if (hint !== undefined && hint !== null) {
      search(hint - 30, hint + 30);
      if (bestDistance > (halfWidth + 70) * (halfWidth + 70)) {
        bestDistance = Infinity;
        search(0, count - 1);
      }
    } else {
      search(0, count - 1);
    }
    const sample = samples[best];
    const dx = x - sample.x;
    const dy = y - sample.y;
    const side = -Math.sin(sample.angle) * dx + Math.cos(sample.angle) * dy;
    return { index: best, distance: Math.sqrt(bestDistance), side };
  }

  /** The sample `ahead` steps past `index`, around the ring. */
  function ahead(index, steps) {
    return samples[wrap(index + steps, count)];
  }

  /** A point on the road: the sample at `index`, shifted `offset` pixels to its left. */
  function pointAt(index, offset) {
    const sample = samples[wrap(index, count)];
    return {
      x: sample.x - Math.sin(sample.angle) * offset,
      y: sample.y + Math.cos(sample.angle) * offset,
      angle: sample.angle,
    };
  }

  return { samples, count, halfWidth, startIndex, nearest, ahead, pointAt };
}
