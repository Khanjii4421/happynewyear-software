let sharedCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;

function getAudioContext(): AudioContext | null {
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!sharedCtx) {
      sharedCtx = new Ctx();
    }
    if (sharedCtx.state === 'suspended') {
      sharedCtx.resume().catch(() => {});
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const length = ctx.sampleRate * 1.4;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buffer;
  return buffer;
}

/**
 * Synthesizes a realistic layered firework launch + boom + golden crackle
 * using Web Audio API (no external audio assets required).
 */
export function playFireworkSound(intensity: 'soft' | 'grand' = 'soft'): void {
  const ctx = getAudioContext();
  if (!ctx || ctx.state !== 'running') return;

  try {
    const now = ctx.currentTime;
    const buf = getNoiseBuffer(ctx);
    const volScale = intensity === 'grand' ? 1.0 : 0.45;

    // 1. Sub bass thump / burst boom
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(intensity === 'grand' ? 150 : 125, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.36);
    oscGain.gain.setValueAtTime(0.22 * volScale, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.44);

    // 2. Filtered explosion burst
    const boomSrc = ctx.createBufferSource();
    boomSrc.buffer = buf;
    const boomFilter = ctx.createBiquadFilter();
    boomFilter.type = 'lowpass';
    boomFilter.frequency.setValueAtTime(intensity === 'grand' ? 1400 : 950, now);
    boomFilter.frequency.exponentialRampToValueAtTime(140, now + 0.55);
    const boomGain = ctx.createGain();
    boomGain.gain.setValueAtTime(0.32 * volScale, now);
    boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
    boomSrc.connect(boomFilter);
    boomFilter.connect(boomGain);
    boomGain.connect(ctx.destination);
    boomSrc.start(now);
    boomSrc.stop(now + 0.65);

    // 3. Sparkling crackle tail
    const crackles = intensity === 'grand' ? 9 : 4;
    for (let i = 0; i < crackles; i++) {
      const delay = 0.09 + Math.random() * 0.55;
      const cSrc = ctx.createBufferSource();
      cSrc.buffer = buf;
      const cFilter = ctx.createBiquadFilter();
      cFilter.type = 'bandpass';
      cFilter.frequency.setValueAtTime(2200 + Math.random() * 3200, now + delay);
      cFilter.Q.setValueAtTime(1.8, now + delay);
      const cGain = ctx.createGain();
      cGain.gain.setValueAtTime(0.0001, now + delay);
      cGain.gain.linearRampToValueAtTime(0.11 * volScale, now + delay + 0.01);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.07 + Math.random() * 0.06);
      cSrc.connect(cFilter);
      cFilter.connect(cGain);
      cGain.connect(ctx.destination);
      cSrc.start(now + delay);
      cSrc.stop(now + delay + 0.16);
    }
  } catch {
    // Never interrupt celebration UI if browser audio fails
  }
}

/**
 * Unlocks Web Audio on the first user gesture and plays a celebratory salvo.
 */
export function unlockAndCelebrateSound(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const trigger = () => {
    playFireworkSound('grand');
    setTimeout(() => playFireworkSound('soft'), 280);
    setTimeout(() => playFireworkSound('grand'), 620);
  };
  if (ctx.state === 'suspended') {
    ctx.resume().then(trigger).catch(() => {});
  } else {
    trigger();
  }
}
