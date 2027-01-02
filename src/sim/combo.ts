// The chain, the multiplier, the repeat penalty and the meter.
// Landed tricks go into a pot. The pot is paid out times the multiplier once the rider spends
// a moment on the snow without a new trick, and a crash throws the whole pot away.

import type { TrickResult } from './tricks';

export const COMBO = {
  window: 2.6, // seconds on the snow before the pot is paid
  maxMult: 12,
  sketchyPay: 0.5,
  perfectPay: 1.2,
  repeatPay: [1, 0.6, 0.35, 0.2, 0.1], // by how often the trick is in recent memory
  memory: 8, // tricks remembered
  meterPoints: 6000, // trick points that fill an empty meter
  litTime: 14, // seconds a full meter stays lit, counted on the snow and on rails only
  superExtend: 5, // seconds a landed super move adds
  crashMeter: 0.35, // meter lost in a crash
};

export interface Score {
  total: number;
  pot: number;
  mult: number; // 0 when no chain is running
  clock: number; // seconds left before the pot is paid
  recent: string[];
  meter: number; // 0..1
  lit: number; // seconds of lit time left, 0 when not lit
  best: number; // best single payout
  lastPaid: number;
  last: { name: string; points: number; repeat: number } | null;
}

export type ScoreEvent = 'lit' | 'unlit' | 'banked' | 'lost';
export interface EventSink {
  push(...e: ScoreEvent[]): unknown;
}

export const newScore = (): Score => ({
  total: 0,
  pot: 0,
  mult: 0,
  clock: 0,
  recent: [],
  meter: 0,
  lit: 0,
  best: 0,
  lastPaid: 0,
  last: null,
});

/** Anything may feed the meter: tricks here, knockdowns in fights later. */
export function addMeter(s: Score, amount: number, events: EventSink): void {
  if (s.lit > 0) return;
  s.meter = Math.min(1, s.meter + amount);
  if (s.meter >= 1) {
    s.lit = COMBO.litTime;
    events.push('lit');
  }
}

/** A trick was landed or a rail was finished. quality scales the pay. Returns the points added. */
export function addTrick(s: Score, t: TrickResult, quality: 'perfect' | 'clean' | 'sketchy', events: EventSink): number {
  const repeat = s.recent.filter((k) => k === t.key).length;
  const pays = COMBO.repeatPay;
  let points = t.points * pays[Math.min(repeat, pays.length - 1)];
  if (quality === 'sketchy') points *= COMBO.sketchyPay;
  if (quality === 'perfect') points *= COMBO.perfectPay;
  points = Math.round(points);
  s.recent.push(t.key);
  if (s.recent.length > COMBO.memory) s.recent.shift();

  s.pot += points;
  // The first trick opens the chain at 1. After that only fresh, solid tricks raise it.
  if (s.mult === 0) s.mult = 1;
  else if (repeat === 0 && quality !== 'sketchy') s.mult = Math.min(COMBO.maxMult, s.mult + (t.big ? 2 : 1));
  s.clock = COMBO.window;
  s.last = { name: t.name, points, repeat };
  if (s.lit > 0 && t.supers > 0 && quality !== 'sketchy') {
    s.lit = Math.min(COMBO.litTime, s.lit + COMBO.superExtend * t.supers);
  }
  addMeter(s, points / COMBO.meterPoints, events);
  return points;
}

/** Pay the pot now. Also called at the finish line. */
export function bank(s: Score, events: EventSink): void {
  if (s.mult === 0) return;
  s.lastPaid = s.pot * s.mult;
  s.total += s.lastPaid;
  s.best = Math.max(s.best, s.lastPaid);
  s.pot = 0;
  s.mult = 0;
  s.clock = 0;
  events.push('banked');
}

/** The running chain is gone, and nothing else. */
export function dropChain(s: Score, events: EventSink): void {
  if (s.pot > 0) events.push('lost');
  s.pot = 0;
  s.mult = 0;
  s.clock = 0;
}

export function crashScore(s: Score, events: EventSink): void {
  dropChain(s, events);
  if (s.lit > 0) events.push('unlit');
  s.meter = Math.max(0, s.meter - COMBO.crashMeter);
  s.lit = 0;
}

/** The chain clock runs on the snow only. Lit time also runs on rails. Neither runs in the air. */
export function stepScore(s: Score, where: 'ground' | 'air' | 'rail', dt: number, events: EventSink): void {
  if (where === 'air') return;
  if (s.lit > 0) {
    s.lit = Math.max(0, s.lit - dt);
    s.meter = s.lit / COMBO.litTime;
    if (s.lit === 0) events.push('unlit');
  }
  if (where === 'ground' && s.mult > 0) {
    s.clock -= dt;
    if (s.clock <= 0) bank(s, events);
  }
}
