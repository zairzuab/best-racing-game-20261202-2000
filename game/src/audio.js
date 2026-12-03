// Sound, synthesised live with WebAudio: an engine hum that rises with speed, a skid
// hiss when the tail slides, beeps for the start lights and a short fanfare at the
// finish. No audio files: every sound is an oscillator or filtered noise built here.
// Everything is guarded, so a browser without audio (or a screenshot run) just stays quiet.

export function createAudio() {
  let context = null;
  let master = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let engineFilter = null;
  let skidSource = null;
  let skidGain = null;
  let skidFilter = null;
  let muted = false;
  let started = false;

  /** Build the graph on the first user gesture; browsers block audio before one. */
  function ensure() {
    if (started) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(context.destination);

      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      engineOsc2 = context.createOscillator();
      engineOsc2.type = 'square';
      engineOsc2.frequency.value = 28;
      engineFilter = context.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 700;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineFilter);
      engineOsc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);
      engineOsc.start();
      engineOsc2.start();

      const noiseLength = context.sampleRate;
      const noiseBuffer = context.createBuffer(1, noiseLength, context.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let index = 0; index < noiseLength; index += 1) data[index] = Math.random() * 2 - 1;
      skidSource = context.createBufferSource();
      skidSource.buffer = noiseBuffer;
      skidSource.loop = true;
      skidFilter = context.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 950;
      skidFilter.Q.value = 0.8;
      skidGain = context.createGain();
      skidGain.gain.value = 0;
      skidSource.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(master);
      skidSource.start();

      started = true;
      return true;
    } catch {
      return false;
    }
  }

  function resume() {
    if (context && context.state === 'suspended') context.resume().catch(() => {});
  }

  /** One short beep: the countdown lights and the lap chime. */
  function beep(frequency, duration, when) {
    if (!started || muted) return;
    try {
      const time = context.currentTime + (when || 0);
      const osc = context.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = frequency;
      const gain = context.createGain();
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.exponentialRampToValueAtTime(0.35, time + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
      osc.connect(gain);
      gain.connect(master);
      osc.start(time);
      osc.stop(time + duration + 0.05);
    } catch {
      // A beep that fails to play is not worth stopping the race over.
    }
  }

  return {
    ensure,
    resume,
    /** The engine follows the player's speed and throttle every frame. */
    engine(speedRatio, throttle) {
      if (!started || muted) return;
      try {
        const now = context.currentTime;
        const rpm = 55 + speedRatio * 175 + (throttle ? 12 : 0);
        engineOsc.frequency.setTargetAtTime(rpm, now, 0.06);
        engineOsc2.frequency.setTargetAtTime(rpm / 2, now, 0.06);
        engineFilter.frequency.setTargetAtTime(500 + speedRatio * 1600, now, 0.08);
        engineGain.gain.setTargetAtTime(0.05 + speedRatio * 0.09 + (throttle ? 0.02 : 0), now, 0.08);
      } catch {
        // Keep racing even if the audio graph throws.
      }
    },
    /** The skid hiss follows how hard the car is sliding. */
    skid(amount) {
      if (!started || muted) return;
      try {
        skidGain.gain.setTargetAtTime(Math.min(0.22, amount * 0.22), context.currentTime, 0.05);
      } catch {
        // Keep racing even if the audio graph throws.
      }
    },
    beep,
    countdownGo() {
      beep(880, 0.35, 0);
    },
    lapChime() {
      beep(660, 0.12, 0);
      beep(880, 0.18, 0.12);
    },
    finishFanfare() {
      beep(523, 0.16, 0);
      beep(659, 0.16, 0.16);
      beep(784, 0.16, 0.32);
      beep(1047, 0.4, 0.48);
    },
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = muted ? 0 : 0.5;
    },
    get muted() {
      return muted;
    },
  };
}
