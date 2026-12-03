# Emberline GP

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/zairzuab/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/zairzuab/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A top-down 2D circuit racer for [make.fun's best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000): five cars, three laps of the Emberline Circuit, and a field that stays close to the finish.

## The game

The whole circuit fits on one screen: a long start straight, a fast right sweeper, a top-right hairpin, a top straight, S-curves through the middle-left, and a tight left-hander back onto the straight. You drive the yellow #7 against four rivals — Mara Voss, Kenji Sato, Lena Ortiz and Idris Cole — each with their own pace, nerve and racing line.

- **Race:** 3 laps, start lights (three reds, then green), chequered finish line, results table with positions, best laps and gaps.
- **Driving:** throttle, braking and steering that fades at speed; turn hard and fast and the tail slides out, leaving skid marks and smoke. Grass drags you down, so the road matters.
- **Rivals:** AI drivers brake for the corner ahead, hold their own line, lift for the car in front — and rubber-band gently, so the field stays close for a whole race.
- **HUD (off the road, in the top bar):** lap counter, race position, race time, best lap, speed in km/h with a speed bar.
- **Sound:** a synthesised engine that rises with speed, skid hiss, countdown beeps and a finish fanfare — all built with WebAudio, no audio files. Press `M` to mute.

## Controls

| Key | Action |
| --- | --- |
| ↑ / W | Throttle |
| ↓ / S | Brake / reverse |
| ← → / A D | Steer |
| Space / Enter / click | Start / restart |
| P / Esc | Pause |
| R | Restart race |
| M | Mute |

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

Static files only: `game/index.html` and its ES modules, no build step, no network request.

## Layout

- `game/src/config.js` — tuning, palette, the circuit's shape, the drivers
- `game/src/track.js` — the circuit spline, centreline samples, lap geometry
- `game/src/world.js` — car physics, AI drivers, laps, positions, the race
- `game/src/render.js` — all canvas drawing: track, cars, HUD, panels
- `game/src/input.js` — keyboard and pointer input
- `game/src/audio.js` — synthesised WebAudio engine, skid and beeps
- `game/src/shots.js` — the autopilot scenes behind the screenshots
- `game/src/main.js` — boot and the fixed-step loop
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`

## Screenshots

`?shot=start|play|end&seed=1` stages each scene from the real rules (an autopilot drives the player's car), so every screenshot is a real render of the game.

---
Referral code: `3jbcqfgw`
