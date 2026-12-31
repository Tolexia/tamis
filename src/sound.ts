let context: AudioContext | null = null;
let noise: AudioBuffer | null = null;

function ready(): AudioContext | null {
  if (typeof AudioContext === 'undefined') return null;
  if (!context) {
    context = new AudioContext();
    noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  void context.resume();
  return context;
}

/** One burst of filtered noise: a swift start, then a fade. */
function hiss(audio: AudioContext, at: number, tone: number, level: number, rise: number, length: number) {
  const source = audio.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  const filter = audio.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = tone;
  filter.Q.value = 0.8;
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(level, at + rise);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  source.connect(filter).connect(gain).connect(audio.destination);
  source.start(at, Math.random());
  source.stop(at + length);
}

/** The sieve going back and forth, then sand landing under it. `amount` goes from 0 to 1. */
export function playSand(amount: number, delay: number) {
  const audio = ready();
  if (!audio) return;
  const start = audio.currentTime + delay;
  // In step with the shake of the sieve in scene.ts: 5.2 swings a second, for a little over one second.
  for (let swing = 0; swing < 6; swing++) {
    const level = (0.04 + 0.08 * amount) * (1 - swing / 8);
    hiss(audio, start + swing / 5.2, swing % 2 ? 3100 : 3800, level, 0.04, 0.19);
  }
  if (amount > 0) hiss(audio, start + 0.35, 2200, 0.01 + 0.07 * amount, 0.45, 1.5);
}

/** A nugget dropped in a tin pan. */
export function playNugget(delay: number) {
  const audio = ready();
  if (!audio) return;
  for (const [ratio, level] of [[1, 0.12], [2.76, 0.06], [5.4, 0.03]]) {
    const at = audio.currentTime + delay;
    const tone = audio.createOscillator();
    tone.frequency.value = 620 * ratio;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(level, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 1.1 / ratio ** 0.5);
    tone.connect(gain).connect(audio.destination);
    tone.start(at);
    tone.stop(at + 1.2);
  }
}
