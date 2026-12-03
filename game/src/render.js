// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. The whole circuit is always on screen, so one frame shows the track, the cars,
// the lap counter, the speed and the finish line together. Flat shapes and canvas text;
// text that holds a number is rebuilt only when the number changes, so a frame allocates
// almost nothing.
import { CAR, FIELD, FONT, HUD_HEIGHT, LAPS, PALETTE } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 680, line: 32 };
const CAR_NUMBERS = ['7', '3', '12', '21', '44'];

/** Format seconds as m:ss.t, or a dash when there is no time yet. */
export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.-';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  const whole = Math.floor(rest);
  const tenths = Math.floor((rest - whole) * 10);
  return `${minutes}:${String(whole).padStart(2, '0')}.${tenths}`;
}

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const lapLabel = cachedLabel('LAP ');
  const speedLabel = cachedLabel('');
  const timeLabel = cachedLabel('');
  const positionLabel = cachedLabel('P');
  const bestLabel = cachedLabel('BEST ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${weight || ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight || ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  // ---- scenery, fixed for the life of the page: grass tufts, trees and grandstands,
  // all placed clear of the road by the track's own nearest-point test. ----
  let scenery = null;
  function buildScenery(track) {
    if (scenery) return scenery;
    const random = createRandom(20261202);
    const tufts = [];
    const trees = [];
    for (let index = 0; index < 130; index += 1) {
      const x = random() * FIELD.width;
      const y = HUD_HEIGHT + random() * (FIELD.height - HUD_HEIGHT);
      if (track.nearest(x, y).distance < track.halfWidth + 46) continue;
      tufts.push({ x, y, r: 2 + random() * 4 });
    }
    for (let index = 0; index < 26; index += 1) {
      const x = 30 + random() * (FIELD.width - 60);
      const y = HUD_HEIGHT + 20 + random() * (FIELD.height - HUD_HEIGHT - 40);
      if (track.nearest(x, y).distance < track.halfWidth + 60) continue;
      trees.push({ x, y, r: 13 + random() * 9 });
    }
    scenery = { tufts, trees };
    return scenery;
  }

  /** The five tightest corners, labelled T1..T5 where the road turns hardest. */
  function cornerLabels(track) {
    const peaks = [];
    for (let index = 0; index < track.count; index += 1) {
      const curve = track.samples[index].curve;
      if (curve < 0.055) continue;
      if (peaks.some((peak) => Math.abs(peak.index - index) < 70 || Math.abs(peak.index - index) > track.count - 70)) continue;
      peaks.push({ index, curve });
    }
    peaks.sort((a, b) => b.curve - a.curve);
    return peaks.slice(0, 5).sort((a, b) => a.index - b.index);
  }

  function drawGrass(track) {
    context.fillStyle = PALETTE.grass;
    context.fillRect(0, HUD_HEIGHT, FIELD.width, FIELD.height - HUD_HEIGHT);
    const { tufts, trees } = buildScenery(track);
    context.fillStyle = PALETTE.grassDark;
    for (const tuft of tufts) {
      context.beginPath();
      context.arc(tuft.x, tuft.y, tuft.r, 0, Math.PI * 2);
      context.fill();
    }
    // Two grandstands watch the main straight from below the road.
    for (const stand of [{ x: 350, y: 664 }, { x: 700, y: 664 }]) {
      context.fillStyle = '#5a6068';
      context.fillRect(stand.x, stand.y, 220, 34);
      context.fillStyle = '#39404a';
      context.fillRect(stand.x, stand.y, 220, 8);
      const random = createRandom(stand.x);
      for (let row = 0; row < 2; row += 1) {
        for (let seat = 0; seat < 20; seat += 1) {
          context.fillStyle = ['#e5484d', '#ffc233', '#3f8cff', '#f4f6f8'][Math.floor(random() * 4)];
          context.fillRect(stand.x + 8 + seat * 10, stand.y + 12 + row * 10, 6, 6);
        }
      }
    }
    for (const tree of trees) {
      context.fillStyle = '#1d3a1a';
      context.beginPath();
      context.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#2c5a26';
      context.beginPath();
      context.arc(tree.x - tree.r * 0.2, tree.y - tree.r * 0.2, tree.r * 0.65, 0, Math.PI * 2);
      context.fill();
    }
  }

  function traceCentreline(track) {
    context.beginPath();
    context.moveTo(track.samples[0].x, track.samples[0].y);
    for (let index = 1; index < track.count; index += 1) context.lineTo(track.samples[index].x, track.samples[index].y);
    context.closePath();
  }

  function drawTrack(track) {
    const half = track.halfWidth;
    // Asphalt ribbon with a pale edge: a wide pale stroke, then a slightly narrower dark one.
    traceCentreline(track);
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.strokeStyle = PALETTE.asphaltEdge;
    context.lineWidth = half * 2 + 6;
    context.stroke();
    context.strokeStyle = PALETTE.asphalt;
    context.lineWidth = half * 2;
    context.stroke();
    // Centre dashes down the middle of the road.
    traceCentreline(track);
    context.strokeStyle = PALETTE.centreDash;
    context.lineWidth = 3;
    context.setLineDash([18, 26]);
    context.stroke();
    context.setLineDash([]);

    // Red-and-white curbs on the outside of the tight corners.
    const labels = cornerLabels(track);
    for (const peak of labels) {
      const sample = track.samples[peak.index];
      const before = track.samples[(peak.index - 8 + track.count) % track.count].angle;
      const after = track.samples[(peak.index + 8) % track.count].angle;
      let turn = after - before;
      while (turn > Math.PI) turn -= Math.PI * 2;
      while (turn < -Math.PI) turn += Math.PI * 2;
      const outside = turn > 0 ? -1 : 1;
      for (let step = -16; step <= 16; step += 8) {
        const at = track.samples[(peak.index + step + track.count) % track.count];
        const px = at.x - Math.sin(at.angle) * outside * (half + 2);
        const py = at.y + Math.cos(at.angle) * outside * (half + 2);
        context.save();
        context.translate(px, py);
        context.rotate(at.angle);
        context.fillStyle = ((step / 8 + 2) % 2 === 0) ? PALETTE.curbRed : PALETTE.curbWhite;
        context.fillRect(-5, -7, 10, 14);
        context.restore();
      }
      // The corner's name, just outside the road.
      const lx = sample.x - Math.sin(sample.angle) * outside * (half + 26);
      const ly = sample.y + Math.cos(sample.angle) * outside * (half + 26);
      context.fillStyle = 'rgba(16,21,29,0.85)';
      context.beginPath();
      context.arc(lx, ly, 15, 0, Math.PI * 2);
      context.fill();
      text(`T${labels.indexOf(peak) + 1}`, lx, ly + 5, 15, PALETTE.text, 'center', '700 ');
    }

    // The chequered start/finish line across the road.
    const start = track.samples[track.startIndex];
    context.save();
    context.translate(start.x, start.y);
    context.rotate(start.angle);
    const cols = 8;
    const rows = 2;
    const cell = (half * 2) / cols;
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        context.fillStyle = (row + col) % 2 === 0 ? '#f2f2f2' : '#141414';
        context.fillRect(-half + col * cell, -6 + row * 6, cell, 6);
      }
    }
    context.restore();
  }

  function drawMarks(marks) {
    for (const mark of marks) {
      context.save();
      context.globalAlpha = Math.max(0, mark.life / 5) * 0.55;
      context.translate(mark.x, mark.y);
      context.rotate(mark.angle);
      context.fillStyle = '#101216';
      context.fillRect(-7, -2.5, 14, 5);
      context.restore();
    }
    context.globalAlpha = 1;
  }

  function drawParticles(particles) {
    for (const particle of particles) {
      const ratio = particle.life / particle.max;
      if (particle.kind === 'spark') {
        context.fillStyle = '#ffd94d';
        context.fillRect(particle.x - 2, particle.y - 2, 4, 4);
      } else if (particle.kind === 'smoke') {
        context.globalAlpha = ratio * 0.5;
        context.fillStyle = '#c8ccd2';
        context.beginPath();
        context.arc(particle.x, particle.y, 4 + (1 - ratio) * 9, 0, Math.PI * 2);
        context.fill();
        context.globalAlpha = 1;
      } else {
        context.globalAlpha = ratio * 0.7;
        context.fillStyle = '#b59a6a';
        context.beginPath();
        context.arc(particle.x, particle.y, 3 + (1 - ratio) * 4, 0, Math.PI * 2);
        context.fill();
        context.globalAlpha = 1;
      }
    }
  }

  /** One car, drawn nose-first along its heading: body, stripe, spoiler, wheels, number. */
  function drawCar(car) {
    const halfLength = CAR.length / 2;
    const halfWidth = CAR.width / 2;
    context.save();
    context.translate(car.x, car.y);
    context.rotate(car.angle);
    // Wheels, the fronts turned with the steering.
    context.fillStyle = '#0c0e11';
    for (const [wx, wy, front] of [
      [halfLength - 7, -halfWidth - 2, true], [halfLength - 7, halfWidth - 2, true],
      [-halfLength + 4, -halfWidth - 2, false], [-halfLength + 4, halfWidth - 2, false],
    ]) {
      context.save();
      context.translate(wx, wy);
      if (front) context.rotate(car.steer * 0.35);
      context.fillRect(-4, -2, 9, 5);
      context.restore();
    }
    // Body: a wedge with a flat tail, its nose longer on some cars.
    const nose = car.style === 2 ? 8 : 0;
    const tail = car.style === 1 ? -3 : 0;
    context.fillStyle = car.color;
    context.beginPath();
    context.moveTo(halfLength + nose, 0);
    context.lineTo(halfLength - 8, -halfWidth);
    context.lineTo(-halfLength + tail, -halfWidth);
    context.lineTo(-halfLength + tail, halfWidth);
    context.lineTo(halfLength - 8, halfWidth);
    context.closePath();
    context.fill();
    // Windshield and roof stripe.
    context.fillStyle = 'rgba(16,22,30,0.85)';
    context.beginPath();
    context.moveTo(halfLength - 12, -halfWidth + 3);
    context.lineTo(halfLength - 2, 0);
    context.lineTo(halfLength - 12, halfWidth - 3);
    context.closePath();
    context.fill();
    context.fillStyle = car.stripe;
    context.fillRect(-halfLength + 2, -2.5, halfLength - 4, 5);
    // Spoiler on the tail, wider on the cars that wear one.
    context.fillStyle = '#14181d';
    context.fillRect(-halfLength - 2, -halfWidth - (car.style === 3 ? 4 : 2), 5, (halfWidth + (car.style === 3 ? 4 : 2)) * 2);
    // Number on the roof, so the cars tell apart at a glance.
    context.fillStyle = '#ffffff';
    context.font = `700 11px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(CAR_NUMBERS[car.index], -2, 0);
    context.restore();
  }

  function drawSpeedLines(state) {
    const player = state.player;
    const speed = Math.abs(player.forwardSpeed);
    if (speed < 470) return;
    const strength = Math.min(1, (speed - 470) / 180);
    const random = createRandom(Math.floor(state.elapsed * 24));
    context.save();
    context.globalAlpha = 0.35 * strength;
    context.strokeStyle = '#ffffff';
    context.lineWidth = 2;
    for (let index = 0; index < 7; index += 1) {
      const edge = random();
      const x = edge < 0.5 ? random() * 120 : FIELD.width - random() * 120;
      const y = random() * FIELD.height;
      const length = 30 + random() * 50;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + (player.velX > 0 ? -length : length) * 0.4, y + (player.velY > 0 ? -length : length) * 0.4);
      context.stroke();
    }
    context.restore();
  }

  function drawHud(state, muted) {
    const player = state.player;
    const order = state.results || null;
    context.fillStyle = PALETTE.hudBar;
    context.fillRect(0, 0, FIELD.width, HUD_HEIGHT);
    context.fillStyle = PALETTE.hudLine;
    context.fillRect(0, HUD_HEIGHT - 2, FIELD.width, 2);

    context.textBaseline = 'alphabetic';
    text('LAP', 20, 24, 15, PALETTE.muted, 'left', '700 ');
    text(lapLabel(player.lap) + `/${LAPS}`, 20, 54, 30, PALETTE.text, 'left', '800 ');

    const standing = [...state.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgress - a.totalProgress;
    });
    const position = standing.indexOf(player) + 1;
    text('POSITION', 190, 24, 15, PALETTE.muted, 'left', '700 ');
    text(positionLabel(position) + `/${state.cars.length}`, 190, 54, 30, player.isPlayer ? PALETTE.accent : PALETTE.text, 'left', '800 ');

    text('TIME', 400, 24, 15, PALETTE.muted, 'left', '700 ');
    text(timeLabel(formatTime(state.elapsed)), 400, 54, 28, PALETTE.text, 'left', '700 ');
    text(bestLabel(formatTime(player.bestLap)), 560, 54, 20, PALETTE.muted, 'left', '700 ');

    const kmh = Math.round(Math.abs(player.forwardSpeed) * 0.55);
    text('SPEED', FIELD.width - 210, 24, 15, PALETTE.muted, 'right', '700 ');
    text(speedLabel(String(kmh)), FIELD.width - 150, 56, 36, PALETTE.text, 'right', '800 ');
    text('km/h', FIELD.width - 140, 54, 18, PALETTE.muted, 'left', '700 ');
    // Speed bar under the number.
    context.fillStyle = PALETTE.accent;
    context.fillRect(FIELD.width - 210, 58, 70 * Math.min(1, Math.abs(player.forwardSpeed) / CAR.maxSpeed), 4);
    text(muted ? 'SOUND OFF (M)' : 'SOUND ON (M)', FIELD.width - 20, 24, 13, PALETTE.muted, 'right', '700 ');
    if (order) return;
  }

  function drawLights(state) {
    const cx = FIELD.width / 2;
    const cy = 128;
    context.fillStyle = 'rgba(16,21,29,0.9)';
    context.beginPath();
    context.arc(cx - 44, cy, 20, 0, Math.PI * 2);
    context.arc(cx, cy, 20, 0, Math.PI * 2);
    context.arc(cx + 44, cy, 20, 0, Math.PI * 2);
    context.fill();
    if (state.phase === 'countdown') {
      const lit = Math.min(3, Math.floor((state.countdownTotal - state.countdown) / 0.9) + 1);
      for (let index = 0; index < 3; index += 1) {
        context.fillStyle = index < lit ? PALETTE.lightRed : PALETTE.lightOff;
        context.beginPath();
        context.arc(cx - 44 + index * 44, cy, 14, 0, Math.PI * 2);
        context.fill();
      }
    } else if (state.phase === 'racing' && state.elapsed < 0.9) {
      for (let index = 0; index < 3; index += 1) {
        context.fillStyle = PALETTE.lightGreen;
        context.beginPath();
        context.arc(cx - 44 + index * 44, cy, 14, 0, Math.PI * 2);
        context.fill();
      }
      text('GO!', cx, cy + 52, 40, PALETTE.lightGreen, 'center', '800 ');
    }
  }

  function drawPanel(title, lines, prompt) {
    const height = 120 + lines.length * PANEL.line + 64;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(10,14,18,0.72)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelLine;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 72, 46, PALETTE.text, 'center', '800 ');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + 122 + index * PANEL.line, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 34, 23, PALETTE.accent, 'center', '700 ');
  }

  function drawResults(state) {
    const results = state.results;
    const height = 150 + results.length * 36 + 70;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(10,14,18,0.72)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelLine;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text('RACE COMPLETE', FIELD.width / 2, y + 62, 42, PALETTE.text, 'center', '800 ');
    text('Emberline Circuit  ·  3 laps', FIELD.width / 2, y + 96, 20, PALETTE.muted, 'center');
    for (let index = 0; index < results.length; index += 1) {
      const row = results[index];
      const rowY = y + 132 + index * 36;
      context.fillStyle = row.isPlayer ? 'rgba(255,194,51,0.14)' : 'transparent';
      context.fillRect(x + 16, rowY - 24, PANEL.width - 32, 32);
      context.fillStyle = row.color;
      context.fillRect(x + 28, rowY - 18, 14, 14);
      text(`${row.position}`, x + 64, rowY, 22, PALETTE.text, 'left', '800 ');
      text(row.name + (row.isPlayer ? '  (YOU)' : ''), x + 100, rowY, 22, PALETTE.text, 'left', '700 ');
      text(formatTime(row.bestLap), x + 330, rowY, 20, PALETTE.muted, 'left');
      const tail = row.total !== null
        ? (row.position === 1 ? formatTime(row.total) : `+${row.gap.toFixed(1)}s`)
        : `+${row.lapsBehind} LAP${row.lapsBehind === 1 ? '' : 'S'}`;
      text(tail, x + PANEL.width - 28, rowY, 20, PALETTE.text, 'right', '700 ');
    }
    text('Press SPACE or click to race again', FIELD.width / 2, y + height - 28, 22, PALETTE.accent, 'center', '700 ');
  }

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, muted) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawGrass(state.track);
    drawTrack(state.track);
    drawMarks(state.marks);
    drawParticles(state.particles);
    for (const car of state.cars) drawCar(car);
    drawSpeedLines(state);
    if (screen === SCREEN_TITLE) {
      const lines = [
        '3 laps · 5 cars · one circuit to learn',
        'Arrows or WASD to drive · S to brake · P to pause · M for sound',
        best ? `Best result: ${best}` : 'No race yet — set the pace.',
      ];
      drawPanel('EMBERLINE GP', lines, 'Press SPACE or click to start');
      return;
    }
    drawHud(state, muted);
    if (state.player.wrongWay > 1 && state.phase === 'racing') {
      context.textBaseline = 'alphabetic';
      text('WRONG WAY!', FIELD.width / 2, 108, 34, PALETTE.lightRed, 'center', '800 ');
    }
    if (state.phase === 'countdown' || (state.phase === 'racing' && state.elapsed < 0.9)) drawLights(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The lights will wait for you.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      drawResults(state);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
