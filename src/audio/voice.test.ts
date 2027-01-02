import { afterEach, describe, expect, it, vi } from 'vitest';
import { Mixer, type Voice } from './mixer';
import { CAST } from '../art/cast';
import { Race } from '../race/race';
import { newFight } from '../sim/fight';
import { NO_INPUT, createRider } from '../sim/rider';
import { Deck, RaceTalk, RiderVoices, VOICE_EVENTS, type VoiceEvent, type VoiceManifest, type VoiceOutput } from './voice';

// One test rides a whole race, which takes a while when the machine is busy.
vi.setConfig({ testTimeout: 60000 });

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

describe('race talk', () => {
  /** Every rider has one line per event, and every line is over before the next step. */
  async function stage(ids: string[], roll = () => 0) {
    const events = Object.keys(VOICE_EVENTS) as VoiceEvent[];
    const all: VoiceManifest = Object.fromEntries(ids.map((id) => [id, Object.fromEntries(events.map((e) => [e, [{ file: `${id} ${e}`, text: '' }]]))]));
    const said: { line: string; at: unknown }[] = [];
    const moved: unknown[] = [];
    const state = { now: 0 };
    const out: VoiceOutput = {
      ctx: {
        get currentTime() { return (state.now += 100); },
        decodeAudioData: async (b: ArrayBuffer) => ({ duration: 0, line: new TextDecoder().decode(b) }) as unknown as AudioBuffer,
      },
      playVoice(b, o) {
        said.push({ line: (b as unknown as { line: string }).line, at: o?.at });
        return { playing: true, move: (p: unknown) => moved.push(p) } as unknown as Voice;
      },
    };
    vi.stubGlobal('fetch', async (u: string) => new Response(u));
    const urls = Object.fromEntries(ids.flatMap((id) => events.map((e) => [`${id} ${e}`, `${id} ${e}`])));
    const voices = new RiderVoices(out, all, urls, roll);
    await voices.load(ids);
    return { talk: new RaceTalk(out, voices, roll), said, moved };
  }
  const near = (id: string, x = 0) => {
    const sim = createRider();
    sim.pos = { x, y: 0, z: 0 };
    return { id, sim };
  };

  it('gives a knockout to the loser, not a crash', async () => {
    const { talk, said } = await stage(['serenity', 'joe']);
    const [me, them] = [near('serenity'), near('joe', 2)];
    const f = { ...newFight(), loser: 1 as const, events: ['hit' as const, 'knockdown' as const] };
    talk.ride(me, them, f);
    expect(said[0].line).toBe('joe knockout');
    expect(said.some((s) => s.line.endsWith(' hit'))).toBe(false);
  });

  it('places a rival in the world and follows them, and keeps the player close', async () => {
    const { talk, said, moved } = await stage(['serenity', 'joe']);
    const [me, them] = [near('serenity'), near('joe', 2)];
    talk.fight({ ...newFight(), attacker: 1, events: ['grab'] }, [me, them], me);
    expect(said[0]).toMatchObject({ line: 'joe fight', at: { x: 2 } });
    them.sim.pos = { x: 9, y: 0, z: 0 };
    talk.frame();
    expect(moved).toEqual([{ x: 9, y: 0, z: 0 }]);
    talk.fight({ ...newFight(), attacker: 0, events: ['grab'] }, [me, them], me);
    expect(said[1]).toEqual({ line: 'serenity fight', at: undefined });
  });

  it('keeps riders out of earshot quiet', async () => {
    const { talk, said } = await stage(['serenity', 'joe']);
    const [me, them] = [near('serenity'), near('joe', 60)];
    them.sim.events.push('crash');
    talk.ride(me, them);
    expect(said).toEqual([]);
  });

  it('covers a real race from the countdown to one result', async () => {
    const { talk, said } = await stage(CAST.map((c) => c.id));
    const me = CAST.findIndex((c) => c.id === 'vadim');
    const race = new Race({ entrants: CAST, player: me, mode: 'race', skill: 0.5, closeness: 0.6, seed: 4 });
    talk.gate(race);
    await Promise.resolve();
    for (let i = 0; i < 120 * 240 && race.phase !== 'done'; i++) {
      race.step({ ...NO_INPUT, tuck: true }, 1 / 120);
      talk.race(race);
    }
    talk.race(race);
    const lines = said.map((s) => s.line);
    expect(lines.filter((l) => l.endsWith(' gate'))).toHaveLength(1);
    expect(lines.some((l) => l.endsWith(' passed') || l.endsWith(' passing'))).toBe(true);
    if (race.player!.finishTime !== null) expect(lines.filter((l) => /^vadim (win|loss)$/.test(l))).toHaveLength(1);
  });

  it('ships a clip for every line in the manifest', async () => {
    const files: string[] = [];
    vi.stubGlobal('fetch', async (u: string) => { files.push(u); return new Response('x'); });
    const out = { ctx: { currentTime: 0, decodeAudioData: async () => ({ duration: 1 }) as AudioBuffer }, playVoice: () => null } as VoiceOutput;
    await new RaceTalk(out).voices.load(['vadim', 'serenity']);
    expect(files).toHaveLength(46);
    expect(files.every((f) => f && !f.includes('-b.ogg'))).toBe(true);
  });
});
