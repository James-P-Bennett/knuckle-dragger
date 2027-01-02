// Recorded lines for staged scenes: one clip by name, and how far the mouth is open at any moment of it.

import type { Mixer, Point } from '../audio/mixer';

const files = import.meta.glob<string>('../../assets/voice/lines/*.ogg', { eager: true, query: '?url', import: 'default' });
const urls = new Map(Object.entries(files).map(([path, url]) => [path.split('/').pop()!.replace('.ogg', ''), url]));

const RATE = 60; // mouth shapes a second

interface Clip { buffer: AudioBuffer; mouth: Float32Array }

/** Loudness over time, scaled so the loudest syllables open the mouth all the way. */
function mouthOf(buffer: AudioBuffer): Float32Array {
  const data = buffer.getChannelData(0);
  const size = Math.floor(buffer.sampleRate / RATE);
  const out = new Float32Array(Math.ceil(data.length / size));
  let top = 1e-4;
  for (let i = 0; i < out.length; i++) {
    let sum = 0;
    for (let k = i * size; k < Math.min(data.length, (i + 1) * size); k++) sum += data[k] * data[k];
    out[i] = Math.sqrt(sum / size);
    top = Math.max(top, out[i]);
  }
  return out.map((v) => Math.min(1, Math.max(0, (v / top - 0.08) * 1.5)));
}

/** Made up syllables for a line nobody has recorded yet. */
export function mumble(t: number, seconds: number): number {
  if (t < 0 || t >= seconds) return 0;
  return Math.max(0, Math.sin(t * 24) * 0.55 + Math.sin(t * 9.7 + 1) * 0.45);
}

export class Lines {
  private clips = new Map<string, Clip>();

  constructor(private mixer: Mixer) {}

  async load(names: readonly string[]): Promise<void> {
    await Promise.all(names.filter((n) => !this.clips.has(n)).map(async (n) => {
      const url = urls.get(n);
      if (!url) throw new Error(`there is no recorded line called ${n}`);
      const buffer = await this.mixer.ctx.decodeAudioData(await (await fetch(url)).arrayBuffer());
      this.clips.set(n, { buffer, mouth: mouthOf(buffer) });
    }));
  }

  say(name: string, at: Point): void {
    const clip = this.clips.get(name);
    if (clip) this.mixer.playVoice(clip.buffer, { at, priority: 9 });
  }

  /** 0 shut to 1 wide open, this many seconds into the line. */
  mouth(name: string, t: number): number {
    return this.clips.get(name)?.mouth[Math.floor(t * RATE)] ?? 0;
  }
}
