let sharedCtx = null;

function getAudioCtx() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedCtx) {
    sharedCtx = new Ctx();
  }
  return sharedCtx;
}

export function unlockRingtoneAudio() {
  const ctx = getAudioCtx();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}

function playTone(ctx, freq, startOffset, duration, volume = 0.14) {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function startIncomingRingtone() {
  const pulse = () => {
    const ctx = getAudioCtx();
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      playTone(ctx, 587.33, 0, 0.22, 0.16);
      playTone(ctx, 880.0, 0.24, 0.34, 0.16);
    }
    try {
      navigator.vibrate && navigator.vibrate([260, 140, 260]);
    } catch {
      // ignore vibration errors
    }
  };
  pulse();
  const id = setInterval(pulse, 2000);
  return () => {
    clearInterval(id);
    try {
      navigator.vibrate && navigator.vibrate(0);
    } catch {
      // ignore
    }
  };
}

export function startOutgoingRingback() {
  const pulse = () => {
    const ctx = getAudioCtx();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    playTone(ctx, 440, 0, 0.38, 0.07);
    playTone(ctx, 480, 0, 0.38, 0.05);
  };
  pulse();
  const id = setInterval(pulse, 2600);
  return () => clearInterval(id);
}
