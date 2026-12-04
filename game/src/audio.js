// Starlight Salvage — tiny WebAudio synth for game sounds. No audio files:
// every sound is an oscillator envelope built at run time. Silent until the
// first key press (browsers require a gesture before audio starts).
export function createAudio() {
  let context = null;

  function ensure() {
    if (context) return context;
    try {
      const Ctor = window.AudioContext ?? window.webkitAudioContext;
      if (!Ctor) return null;
      context = new Ctor();
    } catch {
      return null;
    }
    return context;
  }

  function tone(freq, duration, type, gainValue, slideTo) {
    const ctx = ensure();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + duration);
      gain.gain.setValueAtTime(gainValue, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch {
      // Audio is decoration; a failure must never break the game.
    }
  }

  return {
    unlock() {
      ensure();
    },
    scanPing() {
      tone(880, 0.35, 'sine', 0.12, 1320);
    },
    discover() {
      tone(523, 0.18, 'triangle', 0.14);
      setTimeout(() => tone(784, 0.3, 'triangle', 0.14), 120);
    },
    mineTick() {
      tone(220, 0.08, 'square', 0.05, 180);
    },
    deliver() {
      tone(659, 0.12, 'triangle', 0.14);
      setTimeout(() => tone(988, 0.25, 'triangle', 0.14), 100);
    },
    alarm() {
      tone(196, 0.25, 'sawtooth', 0.08, 147);
    },
    thrust() {
      tone(70, 0.12, 'sawtooth', 0.03, 55);
    },
  };
}
