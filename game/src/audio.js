// Cloudhook — tiny WebAudio synth: wind pad, cast whoosh, splash, bite, reel, catch.
// Everything is generated; no audio files. Starts on first user gesture.

let ctx = null;
let master = null;
let muted = false;
let windNodes = null;

export function setMuted(m) {
  muted = m;
  if (master) master.gain.value = m ? 0 : 0.5;
}
export function isMuted() { return muted; }

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  startWind();
}

function startWind() {
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = last * 0.98 + white * 0.02;
    d[i] = last * 3.2;
  }
  const src = ctx.createBufferSource();
  src.buffer = buf; src.loop = true;
  const filt = ctx.createBiquadFilter();
  filt.type = 'lowpass'; filt.frequency.value = 420;
  const gain = ctx.createGain(); gain.gain.value = 0.16;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.07;
  lfo.connect(lfoGain); lfoGain.connect(gain.gain);
  src.connect(filt); filt.connect(gain); gain.connect(master);
  src.start(); lfo.start();
  windNodes = { gain, filt };
}

export function setWind(amount) {
  if (!windNodes) return;
  const t = ctx.currentTime;
  windNodes.gain.gain.linearRampToValueAtTime(0.1 + amount * 0.22, t + 1.2);
  windNodes.filt.frequency.linearRampToValueAtTime(380 + amount * 900, t + 1.2);
}

function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g); g.connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function noiseBurst(dur, vol, freqFrom, freqTo, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const filt = ctx.createBiquadFilter(); filt.type = 'bandpass'; filt.Q.value = 0.9;
  filt.frequency.setValueAtTime(freqFrom, t0);
  filt.frequency.exponentialRampToValueAtTime(freqTo, t0 + dur);
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(filt); filt.connect(g); g.connect(master);
  src.start(t0);
}

export const sfx = {
  cast() { noiseBurst(0.45, 0.16, 500, 2400); tone(660, 0.3, 'sine', 0.05, 1320); },
  splash() { noiseBurst(0.35, 0.22, 1400, 300); tone(220, 0.25, 'sine', 0.1, 90); },
  nibble() { tone(980, 0.09, 'sine', 0.1); },
  bite() { tone(1320, 0.14, 'triangle', 0.22); tone(1760, 0.2, 'triangle', 0.18, null, 0.08); noiseBurst(0.2, 0.14, 1800, 500); },
  reelTick() { tone(2400, 0.03, 'square', 0.025); },
  strain() { tone(140, 0.16, 'sawtooth', 0.05, 110); },
  snap() { noiseBurst(0.18, 0.3, 3000, 400); tone(900, 0.3, 'sine', 0.14, 180); },
  escape() { tone(520, 0.4, 'sine', 0.12, 240); },
  catch(rarity = 0) {
    const base = [523, 587, 659, 784, 880, 1047];
    const n = 3 + Math.min(3, rarity);
    for (let i = 0; i < n; i++) tone(base[i], 0.42, 'triangle', 0.16, null, i * 0.09);
    if (rarity >= 3) tone(1568, 0.7, 'sine', 0.12, null, n * 0.09);
    noiseBurst(0.5, 0.08, 900, 2600, 0.05);
  },
  coin() { tone(1568, 0.12, 'square', 0.06); tone(2093, 0.22, 'square', 0.06, null, 0.07); },
  click() { tone(740, 0.06, 'triangle', 0.08); },
  quest() { [659, 784, 988, 1319].forEach((f, i) => tone(f, 0.35, 'triangle', 0.13, null, i * 0.08)); },
  thunder() { noiseBurst(1.4, 0.2, 160, 60); },
};
