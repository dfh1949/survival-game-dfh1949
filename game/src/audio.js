// Sound, synthesised with WebAudio only — no audio files. Short oscillator
// and noise bursts: a chop thock, a pickup blip, a wolf growl, a fire crackle,
// a hurt thud, a swing whoosh and a day/night sting. Mute toggles everything.
export function createAudio() {
  let context = null;
  let muted = false;
  let crackleTimer = 0;

  function ensureContext() {
    if (context) {
      if (context.state === 'suspended') context.resume();
      return context;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      context = new AudioContext();
    } catch {
      context = null;
    }
    return context;
  }

  function tone(frequency, duration, type, volume, slideTo) {
    const ctx = ensureContext();
    if (!ctx || muted) return;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, ctx.currentTime);
    if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + duration);
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start();
    oscillator.stop(ctx.currentTime + duration);
  }

  function noiseBurst(duration, volume, filterFrequency) {
    const ctx = ensureContext();
    if (!ctx || muted) return;
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) data[index] = (Math.random() * 2 - 1) * (1 - index / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFrequency;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();
  }

  return {
    unlock() {
      ensureContext();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    chop() {
      noiseBurst(0.09, 0.35, 900);
      tone(140, 0.08, 'triangle', 0.25, 70);
    },
    gather() {
      tone(660, 0.12, 'sine', 0.22, 990);
      tone(990, 0.1, 'sine', 0.14, 1320);
    },
    build() {
      tone(220, 0.12, 'square', 0.14, 180);
      tone(330, 0.16, 'square', 0.12, 260);
      noiseBurst(0.12, 0.18, 1400);
    },
    torch() {
      noiseBurst(0.25, 0.2, 2400);
      tone(520, 0.2, 'sine', 0.12, 780);
    },
    cook() {
      tone(440, 0.14, 'sine', 0.16, 660);
      noiseBurst(0.2, 0.14, 1800);
    },
    eat() {
      tone(300, 0.1, 'sine', 0.2, 420);
      tone(420, 0.12, 'sine', 0.16, 560);
    },
    swing() {
      noiseBurst(0.14, 0.22, 3200);
    },
    hit() {
      tone(180, 0.1, 'square', 0.2, 90);
      noiseBurst(0.08, 0.25, 1200);
    },
    hurt() {
      tone(110, 0.3, 'sawtooth', 0.3, 55);
      noiseBurst(0.18, 0.28, 500);
    },
    wolfDie() {
      tone(220, 0.5, 'sawtooth', 0.2, 60);
    },
    growl() {
      tone(75, 0.7, 'sawtooth', 0.16, 55);
      tone(82, 0.7, 'sawtooth', 0.1, 60);
    },
    dawn() {
      tone(392, 0.25, 'sine', 0.18);
      tone(523, 0.3, 'sine', 0.18);
      tone(659, 0.45, 'sine', 0.16);
    },
    night() {
      tone(330, 0.3, 'sine', 0.16, 220);
      tone(220, 0.5, 'sine', 0.14, 165);
    },
    gameOver() {
      tone(392, 0.35, 'triangle', 0.2, 370);
      tone(311, 0.4, 'triangle', 0.2, 294);
      tone(233, 0.8, 'triangle', 0.2, 220);
    },
    // A soft crackle near a lit campfire, called once a frame with the frame
    // time; it fires a short burst every second or so.
    crackle(dt, nearFire) {
      if (!nearFire || muted) return;
      crackleTimer -= dt;
      if (crackleTimer <= 0) {
        crackleTimer = 0.7 + Math.random() * 0.9;
        noiseBurst(0.05, 0.07, 3200);
      }
    },
  };
}
