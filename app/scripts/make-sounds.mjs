// Synthesises the game's sound effects as small WAV files (original sounds, no samples).
// Run: npm run sounds   (writes assets/sounds/*.wav)
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RATE = 22050;
const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'sounds');
mkdirSync(out, { recursive: true });

function wav(samples) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((v, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32000), i * 2));
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8); h.write('fmt ', 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(RATE, 24);
  h.writeUInt32LE(RATE * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

let seed = 7;
const noise = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x3fffffff - 1; };

/** A bell-like note: a few harmonics with an exponential decay. */
function note(freq, dur, { gain = 0.5, decay = 6, harmonics = [1, 0.4, 0.15] } = {}) {
  const n = Math.round(dur * RATE);
  return Array.from({ length: n }, (_, i) => {
    const t = i / RATE;
    const env = Math.min(1, t * 400) * Math.exp(-decay * t);
    return gain * env * harmonics.reduce((s, a, k) => s + a * Math.sin(2 * Math.PI * freq * (k + 1) * t), 0);
  });
}

function mix(...parts) {
  const len = Math.max(...parts.map(([, s]) => 0).concat(parts.map(([o, s]) => Math.round(o * RATE) + s.length)));
  const buf = new Array(len).fill(0);
  for (const [offset, s] of parts) { const o = Math.round(offset * RATE); s.forEach((v, i) => { buf[o + i] += v; }); }
  return buf;
}

// Card play: a short papery snap (filtered noise burst) with a tiny knock.
function cardSnap() {
  const n = Math.round(0.09 * RATE);
  let lp = 0;
  const s = Array.from({ length: n }, (_, i) => {
    const t = i / RATE;
    lp += 0.35 * (noise() - lp);
    return 0.9 * lp * Math.exp(-55 * t) + 0.25 * Math.sin(2 * Math.PI * 180 * t) * Math.exp(-40 * t);
  });
  return s;
}

const sounds = {
  card: cardSnap(),
  turn: mix([0, note(880, 0.25, { gain: 0.35 })], [0.11, note(1318.5, 0.35, { gain: 0.3 })]),
  trickWon: mix([0, note(659.3, 0.22, { gain: 0.3 })], [0.08, note(784, 0.22, { gain: 0.3 })], [0.16, note(1046.5, 0.4, { gain: 0.32 })]),
  trickLost: mix([0, note(392, 0.3, { gain: 0.3, decay: 8 })], [0.1, note(330, 0.35, { gain: 0.25, decay: 8 })]),
  handWon: mix(
    [0, note(523.3, 0.3, { gain: 0.28 })], [0.12, note(659.3, 0.3, { gain: 0.28 })],
    [0.24, note(784, 0.3, { gain: 0.28 })], [0.36, note(1046.5, 0.8, { gain: 0.34, decay: 3 })],
  ),
  handLost: mix([0, note(440, 0.35, { gain: 0.28 })], [0.18, note(392, 0.35, { gain: 0.28 })], [0.36, note(311.1, 0.7, { gain: 0.3, decay: 4 })]),
  invite: mix([0, note(987.8, 0.5, { gain: 0.3, decay: 4 })], [0.18, note(1318.5, 0.7, { gain: 0.3, decay: 3 })]),
  levelUp: mix(
    [0, note(523.3, 0.2, { gain: 0.25 })], [0.09, note(659.3, 0.2, { gain: 0.25 })], [0.18, note(784, 0.2, { gain: 0.25 })],
    [0.27, note(1046.5, 0.2, { gain: 0.25 })], [0.36, note(1318.5, 0.9, { gain: 0.32, decay: 2.5 })],
  ),
  tap: note(1500, 0.04, { gain: 0.12, decay: 60, harmonics: [1] }),
};

for (const [name, s] of Object.entries(sounds)) writeFileSync(join(out, `${name}.wav`), wav(s));
console.log('wrote', Object.keys(sounds).map((n) => n + '.wav').join(', '));
