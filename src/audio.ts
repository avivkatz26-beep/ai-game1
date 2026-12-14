export type SoundEffectType =
  | 'chop'
  | 'mine'
  | 'pickup'
  | 'build'
  | 'fish'
  | 'chest'
  | 'hurt'
  | 'wolf'
  | 'slash'
  | 'cook';

const getAudioContextClass = () =>
  window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

export const playRetroSound = (type: SoundEffectType, muted: boolean) => {
  if (muted) return;
  try {
    const AudioCtx = getAudioContextClass();
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    const now = ctx.currentTime;
    if (type === 'chop') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.12);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);
      osc.start(now);
      osc.stop(now + 0.12);
    } else if (type === 'slash') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(120, now + 0.14);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.14);
      osc.start(now);
      osc.stop(now + 0.14);
    } else if (type === 'mine') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.14);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.14);
      osc.start(now);
      osc.stop(now + 0.14);
    } else if (type === 'pickup' || type === 'fish' || type === 'cook') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(type === 'cook' ? 520 : 440, now);
      osc.frequency.setValueAtTime(type === 'cook' ? 780 : 660, now + 0.08);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.18);
    } else if (type === 'chest' || type === 'build') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(330, now);
      osc.frequency.setValueAtTime(440, now + 0.09);
      osc.frequency.setValueAtTime(660, now + 0.18);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
      osc.start(now);
      osc.stop(now + 0.3);
    } else if (type === 'hurt' || type === 'wolf') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.linearRampToValueAtTime(60, now + 0.25);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);
      osc.start(now);
      osc.stop(now + 0.25);
    }
  } catch {
    // התעלמות משגיאות שמע בדפדפן
  }
};

export const startBackgroundMusic = (
  getState: () => { isNight: boolean; isPaused: boolean }
): (() => void) => {
  let audioCtx: AudioContext | null = null;
  try {
    const AudioCtx = getAudioContextClass();
    audioCtx = new AudioCtx();
  } catch {
    return () => {};
  }

  const dayMelody = [261.63, 329.63, 392.0, 523.25, 392.0, 329.63, 293.66, 349.23, 440.0, 349.23, 329.63, 293.66];
  const nightMelody = [220.0, 261.63, 329.63, 246.94, 220.0, 196.0, 164.81, 196.0];
  let step = 0;

  const timer = setInterval(() => {
    const { isNight, isPaused } = getState();
    if (!audioCtx || isPaused) return;
    if (audioCtx.state === 'suspended') audioCtx.resume();

    const notes = isNight ? nightMelody : dayMelody;
    const freq = notes[step % notes.length];
    step++;

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = isNight ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);

    gain.gain.setValueAtTime(0.035, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.36);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.38);
  }, 420);

  return () => {
    clearInterval(timer);
    if (audioCtx) audioCtx.close().catch(() => {});
  };
};