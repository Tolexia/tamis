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

/** Sand running through the mesh: two strokes of filtered noise. `amount` goes from 0 to 1. */
export function playSand(amount: number, delay: number) {
  const audio = ready();
  if (!audio) return;
  for (const [offset, tone] of [[0, 3800], [0.19, 3100]]) {
    const at = audio.currentTime + delay + offset;
    const source = audio.createBufferSource();
    source.buffer = noise;
    const filter = audio.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = tone;
    filter.Q.value = 0.8;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.05 + 0.12 * amount, at + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.2 + 0.4 * amount);
    source.connect(filter).connect(gain).connect(audio.destination);
    source.start(at, Math.random() * 0.3, 0.7);
  }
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
