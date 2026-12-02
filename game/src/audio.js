// Tiny synth: no audio files, just a WebAudio oscillator and a noise buffer.
// Countdown beeps, the green-light chime, a scrape hiss and a soft engine
// hum that follows the player's speed. Everything is best-effort: if the
// browser blocks audio, the game plays on silently.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let noiseBuffer = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 0.4, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 60;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
      engineOsc.start();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  /** A short tone: frequency in Hz, seconds long, at the given volume. */
  function beep(freq, seconds, volume, when = 0) {
    const c = ensure();
    if (!c) return;
    try {
      if (c.state === 'suspended') void c.resume();
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(volume, c.currentTime + when);
      gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + when + seconds);
      osc.connect(gain).connect(c.destination);
      osc.start(c.currentTime + when);
      osc.stop(c.currentTime + when + seconds + 0.02);
    } catch { /* audio is decoration */ }
  }

  return {
    /** The three countdown beeps and the higher green-light chime. */
    countdown(step) {
      if (step < 3) beep(440, 0.16, 0.18);
      else beep(880, 0.4, 0.22);
    },
    /** A short hiss while the car scrapes the wall. */
    scrape() {
      const c = ensure();
      if (!c || !noiseBuffer) return;
      try {
        if (c.state === 'suspended') void c.resume();
        const src = c.createBufferSource();
        src.buffer = noiseBuffer;
        const gain = c.createGain();
        gain.gain.setValueAtTime(0.12, c.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.18);
        const filter = c.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.value = 1200;
        src.connect(filter).connect(gain).connect(c.destination);
        src.start();
        src.stop(c.currentTime + 0.2);
      } catch { /* ignore */ }
    },
    /** Engine hum follows the player's speed; call every frame, muted silences. */
    engine(speed01, on, muted) {
      const c = ensure();
      if (!c || !engineOsc || !engineGain) return;
      try {
        const target = on && !muted ? 0.02 + speed01 * 0.05 : 0;
        engineGain.gain.setTargetAtTime(target, c.currentTime, 0.08);
        engineOsc.frequency.setTargetAtTime(55 + speed01 * 130, c.currentTime, 0.08);
      } catch { /* ignore */ }
    },
  };
}
