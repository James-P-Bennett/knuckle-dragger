import { afterEach, describe, expect, it, vi } from 'vitest';
import { Mixer, type Voice } from './mixer';
import { Deck, RiderVoices, type VoiceManifest, type VoiceOutput } from './voice';

const lines = (n: number, p: string) => Array.from({ length: n }, (_, i) => ({ file: `${p}${i}`, text: p }));
const manifest: VoiceManifest = { vadim: { gate: lines(3, 'g'), passing: lines(1, 'p'), crash: lines(2, 'c') } };
const urls = Object.fromEntries(['g0', 'g1', 'g2', 'p0', 'c0', 'c1'].map((f) => [f, `/${f}`]));

function setup(broken: string[] = []) {
  const played: { file: string; priority?: number }[] = [];
  const state = { now: 0, refuse: false };
  const out: VoiceOutput = {
    ctx: {
      get currentTime() { return state.now; },
      decodeAudioData: async (b: ArrayBuffer) => ({ duration: 2, file: new TextDecoder().decode(b) }) as unknown as AudioBuffer,
    },
    playVoice(b, o) {
      if (state.refuse) return null;
      played.push({ file: (b as unknown as { file: string }).file, priority: o?.priority });
      return {} as Voice;
    },
  };
  vi.stubGlobal('fetch', async (u: string) => broken.includes(u) ? new Response('', { status: 404 }) : new Response(u.slice(1)));
  return { voices: new RiderVoices(out, manifest, urls), played, state };
}
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('deck', () => {
  it('plays every take once per round and never the same one twice in a row', () => {
    const d = new Deck([1, 2, 3]);
    const seen: number[] = [];
    for (let i = 0; i < 300; i++) { seen.push(d.peek()!); d.take(); }
    for (let i = 1; i < seen.length; i++) expect(seen[i]).not.toBe(seen[i - 1]);
    for (let i = 0; i < seen.length; i += 3) expect(new Set(seen.slice(i, i + 3)).size).toBe(3);
  });
});

describe('rider voices', () => {
  it('fits the real mixer', () => {
    const fits = (m: Mixer): VoiceOutput => m;
    expect(fits).toBeTypeOf('function');
  });

  it('rests after a line, but a crash still gets through', async () => {
    const { voices, played, state } = setup();
    await voices.load(['vadim']);
    expect(voices.say('vadim', 'gate')).not.toBeNull();
    state.now = 1;
    expect(voices.say('vadim', 'passing')).toBeNull();
    expect(voices.say('vadim', 'crash')).not.toBeNull();
    state.now = 20;
    expect(voices.say('vadim', 'passing')).not.toBeNull();
    expect(played.map((p) => p.priority)).toEqual([2, 4, 1]);
  });

  it('keeps a refused line for next time', async () => {
    const { voices, played, state } = setup();
    await voices.load(['vadim']);
    state.refuse = true;
    for (let i = 0; i < 5; i++) expect(voices.say('vadim', 'gate')).toBeNull();
    state.refuse = false;
    for (let i = 0; i < 3; i++) { state.now += 100; voices.say('vadim', 'gate'); }
    expect(new Set(played.map((p) => p.file)).size).toBe(3);
  });

  it('carries on without a file that failed, and stays silent for unknown riders', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { voices, played, state } = setup(['/g1']);
    await voices.load(['vadim', 'nobody']);
    for (let i = 0; i < 6; i++) { state.now += 100; expect(voices.say('vadim', 'gate')).not.toBeNull(); }
    expect(played.some((p) => p.file === 'g1')).toBe(false);
    expect(voices.say('nobody', 'gate')).toBeNull();
    expect(voices.say('vadim', 'win')).toBeNull();
  });
});
