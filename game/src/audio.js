// Synthesized sound only: soft chimes, a low gate chord and night air.
export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    startNightAir();
    return true;
  }
  function tone(freq, seconds, type = 'sine', gain = 0.16, when = 0, slideTo = null) {
    if (!ensure() || muted) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + seconds);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(gain, t + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    osc.connect(env).connect(master);
    osc.start(t); osc.stop(t + seconds + 0.05);
  }
  function startNightAir() {
    // Two detuned low sines breathing slowly under everything.
    for (const freq of [110, 164.8]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      osc.type = 'sine'; osc.frequency.value = freq;
      gain.gain.value = 0.018;
      lfo.frequency.value = 0.07; lfoGain.gain.value = 0.008;
      lfo.connect(lfoGain).connect(gain.gain);
      osc.connect(gain).connect(master);
      osc.start(); lfo.start();
    }
  }
  return {
    unlock() { ensure(); },
    setMuted(value) { muted = value; if (master) master.gain.value = muted ? 0 : 0.5; },
    isMuted: () => muted,
    key() { tone(880, 0.35, 'sine', 0.18); tone(1318, 0.5, 'sine', 0.14, 0.09); },
    oil() { tone(392, 0.25, 'triangle', 0.14); tone(587, 0.35, 'triangle', 0.12, 0.08); },
    chalk() { tone(240, 0.09, 'triangle', 0.1, 0, 180); },
    bramble() { tone(140, 0.12, 'sawtooth', 0.03, 0, 90); },
    wisp() { tone(620, 0.5, 'sine', 0.16, 0, 210); },
    gate() { [262, 392, 523].forEach((f, i) => tone(f, 0.9, 'triangle', 0.13, i * 0.12)); },
    win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.7, 'sine', 0.16, i * 0.14)); },
    click() { tone(660, 0.08, 'triangle', 0.08); },
  };
}
