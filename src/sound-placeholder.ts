// A test pattern for the music player. Not music for the game: Hazmad picks every real track.
// Four plain layers, two bars each, so it is easy to hear which ones are open.

import type { Track } from './audio';

export function testTrack(rate = 48000): Track {
  const bpm = 120;
  const beat = 60 / bpm;
  const n = Math.round(8 * beat * rate);
  const layer = (fill: (add: (at: number, len: number, f: (t: number) => number) => void) => void): AudioBuffer => {
    const b = new AudioBuffer({ length: n, sampleRate: rate, numberOfChannels: 1 });
    const d = b.getChannelData(0);
    fill((at, len, f) => {
      const s = Math.round(at * rate);
      for (let i = 0; i < len * rate; i++) d[(s + i) % n] += f(i / rate) * Math.min(1, i / 60);
    });
    return b;
  };
  const sine = (hz: number, t: number): number => Math.sin(2 * Math.PI * hz * t);
  return {
    bpm, beatsPerBar: 4,
    layers: [
      { from: 0, buffer: layer((add) => { for (let i = 0; i < 8; i++) add(i * beat, 0.25, (t) => 0.3 * sine(55 + 90 * Math.exp(-t * 40), t) * Math.exp(-t * 14)); }) },
      { from: 0.3, buffer: layer((add) => { for (let i = 0; i < 16; i++) add(i * beat / 2, 0.22, (t) => 0.13 * sine([110, 110, 131, 98][i >> 2], t) * Math.exp(-t * 8)); }) },
      { from: 0.55, buffer: layer((add) => { for (let i = 0; i < 16; i++) add((i + 0.5) * beat / 2, 0.05, (t) => 0.05 * (Math.random() * 2 - 1) * Math.exp(-t * 90)); }) },
      { from: 0.8, buffer: layer((add) => { for (let i = 0; i < 16; i++) add(i * beat / 2, 0.3, (t) => 0.06 * sine([440, 523, 659, 784][i % 4], t) * Math.exp(-t * 11)); }) },
    ],
  };
}
