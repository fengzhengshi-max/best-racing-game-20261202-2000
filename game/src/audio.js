// Synthesised sound: engine hum, skid noise and UI blips, all WebAudio.
// One clear job: make noise without any audio files. Silent until the
// player interacts (browsers block audio before a gesture).

export function makeAudio() {
  return {
    ctx: null,
    engine: null,
    engineGain: null,
    skid: null,
    skidGain: null,
    muted: false,
    started: false,
  };
}

function ensureCtx(audio) {
  if (audio.ctx) return audio.ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  audio.ctx = new AC();
  // Engine: two detuned sawtooth oscillators through a low-pass filter.
  const osc1 = audio.ctx.createOscillator();
  osc1.type = 'sawtooth';
  const osc2 = audio.ctx.createOscillator();
  osc2.type = 'square';
  const filter = audio.ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 700;
  const gain = audio.ctx.createGain();
  gain.gain.value = 0;
  osc1.connect(filter);
  osc2.connect(filter);
  filter.connect(gain);
  gain.connect(audio.ctx.destination);
  osc1.start();
  osc2.start();
  audio.engine = [osc1, osc2];
  audio.engineGain = gain;
  // Skid: looped noise buffer through a band-pass filter.
  const len = audio.ctx.sampleRate;
  const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = audio.ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const bp = audio.ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 900;
  const sg = audio.ctx.createGain();
  sg.gain.value = 0;
  src.connect(bp);
  bp.connect(sg);
  sg.connect(audio.ctx.destination);
  src.start();
  audio.skid = src;
  audio.skidGain = sg;
  return audio.ctx;
}

export function audioStart(audio) {
  if (audio.started) return;
  const ctx = ensureCtx(audio);
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume();
  audio.started = true;
}

export function audioUpdate(audio, speed, topSpeed, skidding, offTrack) {
  if (!audio.ctx || !audio.started || audio.muted) {
    if (audio.engineGain) audio.engineGain.gain.value = 0;
    if (audio.skidGain) audio.skidGain.gain.value = 0;
    return;
  }
  const ratio = Math.max(0, Math.min(1, speed / topSpeed));
  const freq = 55 + ratio * 165 + (offTrack ? 18 : 0);
  audio.engine[0].frequency.value = freq;
  audio.engine[1].frequency.value = freq * 1.5;
  audio.engineGain.gain.value = 0.05 + ratio * 0.05;
  audio.skidGain.gain.value = skidding ? 0.06 : 0;
}

export function audioBlip(audio, freq = 660, dur = 0.09) {
  if (!audio.ctx || !audio.started || audio.muted) return;
  const t = audio.ctx.currentTime;
  const osc = audio.ctx.createOscillator();
  const gain = audio.ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.12, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain);
  gain.connect(audio.ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export function audioToggleMute(audio) {
  audio.muted = !audio.muted;
  return audio.muted;
}
