// THREADLIGHT sound: tiny WebAudio synth, no assets, created on first input
// so the browser autoplay policy is never tripped.

let ctx = null;
let muted = false;
let unlocked = false;

// Only a real user gesture may create the context; before that every sound
// is a silent no-op (demo/screenshot runs stay warning-free).
window.addEventListener('pointerdown', () => { unlocked = true; ensure(); }, { once: false });
window.addEventListener('keydown', () => { unlocked = true; ensure(); }, { once: false });

function ensure() {
  if (!unlocked) return null;
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.08, when = 0, slide = 0) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t = ac.currentTime + when;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export const sfx = {
  step() { tone(190 + Math.random() * 40, 0.05, 'triangle', 0.018); },
  bump() { tone(90, 0.09, 'square', 0.03, 0, -30); },
  key(count) { tone(660 + count * 140, 0.16, 'sine', 0.09); tone(990 + count * 140, 0.22, 'sine', 0.07, 0.08); },
  shard() { tone(1320, 0.1, 'sine', 0.05); tone(1760, 0.14, 'sine', 0.04, 0.05); },
  brazier() { tone(320, 0.3, 'sawtooth', 0.03, 0, 260); },
  gateOpen() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.24, 'triangle', 0.08, i * 0.09)); },
  warden() { tone(220, 0.28, 'sawtooth', 0.09, 0, -140); },
  win() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.34, 'triangle', 0.09, i * 0.11)); },
  click() { tone(740, 0.06, 'triangle', 0.05); },
  toggleMute() { muted = !muted; return muted; },
};
