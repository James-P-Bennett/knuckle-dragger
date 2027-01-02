// The game page: eight riders in the gate, a race down the mountain and the results, plus a free
// ride with one sparring rival. The camera, the input and the main loop live here.

import * as THREE from 'three';
import { CAST, type CastMember } from './art/cast';
import { TrickHud } from './hud';
import { getRails, setRails } from './sim/rails';
import { crashScore } from './sim/combo';
import { KEY_J, KEY_K, KEY_L } from './sim/tricks';
import { Input, NO_INPUT, Rider, TUNE, createRider, forward, stepRider } from './sim/rider';
import { type Bout, FightView } from './fight-view';
import { ItemView } from './item-view';
import { type ItemEvent, type ItemKind, newItemField, stepItems, useItem } from './sim/items';
import { RiderView } from './rider-view';
import { Dir, Fight, FightInput, falling, isWary, locked, newFight, startGrab, stepPair } from './sim/fight';
import { Sparring } from './sim/sparring';
import { pilot } from './course/pilot';
import { type Mode, Race } from './race/race';
import { LEVELS, RaceHud, firstName, ordinal } from './race-hud';
import { RaceTalk, type Speaker } from './audio/voice';
import { film } from './ui/film';
import { itemCall } from './ui/items';
import { hideLoading, showLoading } from './ui/loading';
import { runScreen } from './ui/run-screen';
import { throughWindow } from './ui/select';
import { PlayerSound } from './game-audio';
import { COURSES, RAILS, TERRAIN, height, loadCourse, rescueAt, surfaceAt } from './sim/terrain';
import { clearView } from './world/chase';
import { buildWorld } from './world/world';

const STEP = 1 / 120;

// ---------- renderer and scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.3, 1600);

// ?course=big-mountain in the address starts on another course than the first.
const wanted = COURSES[new URLSearchParams(location.search).get('course') ?? ''];
if (wanted) {
  loadCourse(wanted);
  setRails(RAILS);
}
await showLoading(TERRAIN.course.name);
let world = buildWorld(scene, TERRAIN);
const sound = new PlayerSound();
sound.start();

// ---------- the rider ----------
// One view for each cast member, built once. The player drives whichever one is picked.
const field = CAST.map((c) => new RiderView(scene, c));
let castIndex = 0;
let view = field[castIndex];

// Snow spray.
const SPRAY = 240;
/** A round dot, drawn here so there is no image file to load. */
function flake(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.arc(16, 16, 15, 0, Math.PI * 2);
  g.fill();
  return new THREE.CanvasTexture(c);
}
const sprayPos = new Float32Array(SPRAY * 3);
const sprayVel = new Float32Array(SPRAY * 3);
const sprayLife = new Float32Array(SPRAY);
const sprayGeo = new THREE.BufferGeometry();
sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3));
const spray = new THREE.Points(sprayGeo, new THREE.PointsMaterial({ map: flake(), color: 0xc9defa, size: 0.24, transparent: true, alphaTest: 0.5 }));
spray.frustumCulled = false;
scene.add(spray);
let sprayNext = 0;

function emitSpray(r: Rider, amount: number, side: number, power = 1): void {
  for (let i = 0; i < amount; i++) {
    const k = sprayNext++ % SPRAY;
    const way = side || (Math.random() < 0.5 ? -1 : 1);
    sprayPos[k * 3] = r.pos.x + (Math.random() - 0.5) * 0.5;
    sprayPos[k * 3 + 1] = r.pos.y + 0.1;
    sprayPos[k * 3 + 2] = r.pos.z + (Math.random() - 0.5) * 0.5;
    sprayVel[k * 3] = r.vel.x * (side ? 0.25 : 0.6) + way * (2 + Math.random() * 4) * power;
    sprayVel[k * 3 + 1] = (side ? 1.5 + Math.random() * 3.5 : 0.5 + Math.random() * 2) * power;
    sprayVel[k * 3 + 2] = r.vel.z * (side ? 0.25 : 0.6) + (Math.random() - 0.5) * 3;
    sprayLife[k] = (0.5 + Math.random() * 0.4) * power;
  }
}

function updateSpray(dt: number): void {
  for (let k = 0; k < SPRAY; k++) {
    if (sprayLife[k] <= 0) {
      sprayPos[k * 3 + 1] = -9999;
      continue;
    }
    sprayLife[k] -= dt;
    // Snow that drifts into the lens would fill the screen, so drop it.
    const near = Math.hypot(sprayPos[k * 3] - camPos.x, sprayPos[k * 3 + 1] - camPos.y, sprayPos[k * 3 + 2] - camPos.z);
    if (near < 4) sprayLife[k] = 0;
    sprayVel[k * 3 + 1] -= 12 * dt;
    sprayPos[k * 3] += sprayVel[k * 3] * dt;
    sprayPos[k * 3 + 1] += sprayVel[k * 3 + 1] * dt;
    sprayPos[k * 3 + 2] += sprayVel[k * 3 + 2] * dt;
  }
  sprayGeo.attributes.position.needsUpdate = true;
}

// ---------- input ----------
const keys = new Set<string>();
// Keys that went down since the last step. A tap shorter than one frame still counts.
const tapped = new Set<string>();
const down = (code: string): boolean => keys.has(code) || tapped.has(code);
window.addEventListener('keydown', (e) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.code === 'Escape') {
    if (!e.repeat) ui.pause.toggle();
    return;
  }
  // While the sheet is up, every key belongs to it.
  if (ui.pause.open) {
    if (!e.repeat) ui.pause.key(e.code);
    return;
  }
  if (building) return;
  keys.add(e.code);
  if (!e.repeat) tapped.add(e.code);
  if (e.repeat) return;
  if (stage === 'gate' && gateKey(e.code)) return;
  if (e.code === 'KeyF') {
    if (stage !== 'free') leaveRace();
    toggleRival();
  }
  if (e.code === 'KeyR') restart();
  if (e.code === 'KeyT') {
    if (stage === 'free') reset();
    else openGate();
  }
  if (e.code === 'Enter') {
    if (stage === 'free' || race?.phase === 'done') openGate(stage !== 'free');
    else if (race?.player?.finishTime != null) skipToResults();
  }
  if (e.code === 'KeyC') flipCamera();
  if (e.code === 'KeyM') say(sound.toggleMute() ? 'Sound off' : 'Sound on');
  const pick = /^Digit([1-9])$/.exec(e.code);
  if (pick && Number(pick[1]) <= CAST.length) {
    if (stage === 'race') say('Press T to change rider at the gate');
    else pickRider(Number(pick[1]) - 1);
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => {
  keys.clear();
  tapped.clear();
});

function readInput(): Input {
  const left = down('KeyA') || down('ArrowLeft');
  const right = down('KeyD') || down('ArrowRight');
  return {
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    tuck: down('KeyW') || down('ArrowUp'),
    brake: down('KeyS') || down('ArrowDown'),
    jump: down('Space'),
    trick: (down('KeyJ') ? KEY_J : 0) | (down('KeyK') ? KEY_K : 0) | (down('KeyL') ? KEY_L : 0),
    super: down('KeyI'),
  };
}

/** A direction pressed on this very step. Holding a key does nothing in a fight. */
function freshDir(): Dir | null {
  if (tapped.has('KeyW') || tapped.has('ArrowUp')) return 'up';
  if (tapped.has('KeyS') || tapped.has('ArrowDown')) return 'down';
  if (tapped.has('KeyA') || tapped.has('ArrowLeft')) return 'left';
  if (tapped.has('KeyD') || tapped.has('ArrowRight')) return 'right';
  return null;
}

// ---------- game state ----------
// At the gate the riders wait for Enter. A race runs from the countdown to the results. Free is a
// ride with no race, alone or with the sparring rival.
let stage: 'gate' | 'race' | 'free' = 'gate';
let race: Race | null = null;
let level = 1;
let mode: Mode = 'race';
let safeScore = 0; // points at the last checkpoint
let seed = Math.floor(Math.random() * 100000);
let auto = false; // the player rides itself, for the automated check
let rider = createRider();

function clearRide(): void {
  checkpoint = -1;
  safeScore = 0;
  bestAir = 0;
  topSpeed = 0;
  shake = air01 = fight01 = fall01 = swing = hidden = 0;
  foe = null;
  camReady = false;
  items = newItemField();
  holding = null;
  trickHud.reset();
  say('');
}

/** A fresh field in the gate. With go set the countdown starts right away. */
function openGate(go = false): void {
  if (rival) removeRival();
  race = new Race({ entrants: CAST, player: castIndex, mode, skill: LEVELS[level].skill, closeness: 0.6, seed });
  for (const r of race.racers) r.sim.wary = isWary(r.member.id);
  rider = race.player!.sim;
  view = field[castIndex];
  const today = race;
  talk.gate(race);
  field.forEach((v, i) => {
    v.reset();
    v.show3d(today.racerFor(i) !== null);
    v.label('', camera, false);
    v.ch.hold('gate', true);
  });
  fightView.heal(field);
  clearRide();
  stage = 'gate';
  raceHud.showGate(CAST[castIndex], level, mode);
  if (go) startRace();
}

function startRace(): void {
  stage = 'race';
  seed++; // the next one is a new race
  camReady = false;
  raceHud.start();
  sound.audio.event('uiStart');
}

let building = false; // keys wait while a course is going up
/** The next course on the list, with its own scenery. Building it holds the page up, so the card goes up first. */
async function nextCourse(): Promise<void> {
  const all = Object.values(COURSES);
  const next = all[(all.indexOf(TERRAIN.course) + 1) % all.length];
  building = true;
  await showLoading(next.name, true);
  loadCourse(next);
  setRails(RAILS);
  world.dispose();
  world = buildWorld(scene, TERRAIN);
  openGate();
  building = false;
  void hideLoading();
}

/** Keys that mean something else while waiting in the gate. True when the key was used. */
function gateKey(code: string): boolean {
  const by = code === 'KeyD' || code === 'ArrowRight' ? 1 : code === 'KeyA' || code === 'ArrowLeft' ? -1 : 0;
  const harder = code === 'KeyW' || code === 'ArrowUp' ? 1 : code === 'KeyS' || code === 'ArrowDown' ? -1 : 0;
  if (code === 'Enter') startRace();
  else if (by) pickRider((castIndex + by + CAST.length) % CAST.length);
  else if (harder) {
    level = Math.max(0, Math.min(LEVELS.length - 1, level + harder));
    sound.audio.event('uiMove');
    openGate();
  } else if (code === 'KeyE') {
    mode = mode === 'race' ? 'tricks' : 'race';
    sound.audio.event('uiMove');
    openGate();
  } else if (code === 'KeyQ') {
    sound.audio.event('uiMove');
    void nextCourse();
  } else return false;
  return true;
}

function pickRider(i: number): void {
  if (stage === 'gate') {
    castIndex = i;
    sound.audio.event('uiMove');
    return openGate();
  }
  view.reset();
  view.show3d(false);
  castIndex = i;
  view = field[i];
  view.reset();
  view.show3d(true);
  say(CAST[i].name);
}

/** Drop out of the race and keep riding from here, with nobody else on the hill. */
function leaveRace(): void {
  stage = 'free';
  race = null;
  raceHud.hide();
  field.forEach((v, i) => {
    v.label('', camera, false);
    v.show3d(i === castIndex);
  });
  view.ch.hold(null);
  camReady = false;
  if (rider.finished) reset();
}

/** Let the clock run out on the riders still on the hill. */
function skipToResults(): void {
  if (!race) return;
  race.settle();
  talk.race(race);
  say('');
  raceHud.showResults(race);
}

// One opponent to try the fight against. F brings them in and sends them away.
interface Rival { member: CastMember; sim: Rider; view: RiderView; brain: Sparring; input: Input; ride: 'board' | 'skis' }
let rival: Rival | null = null;
let fight = newFight();
const fightView = new FightView(sound.audio);
/** A fight between two racers, a being the first of the pair. */
const boutOf = (r: Race, a: number, b: number, f: Fight): Bout => {
  const [p, q] = [r.racers[a], r.racers[b]];
  return { f, views: [field[p.entrant], field[q.entrant]], riders: [p.sim, q.sim], names: [firstName(p.member), firstName(q.member)], me: p.isPlayer ? 0 : q.isPlayer ? 1 : null };
};
/** The fight the player is in, in a race or sparring, or null. */
function myBout(): Bout | null {
  const me = race?.player;
  if (!me) return rival && locked(fight) ? sparring() : null;
  if (!me.fight || me.partner === null) return null;
  return me.side === 0 ? boutOf(race!, me.index, me.partner, me.fight) : boutOf(race!, me.partner, me.index, me.fight);
}
/** The sparring fight, or null when riding alone. */
const sparring = (): Bout | null =>
  rival && { f: fight, views: [view, rival.view], riders: [rider, rival.sim], names: [firstName(CAST[castIndex]), firstName(rival.member)], me: 0 };

// Items in a free ride, where the player is rider 0 and the rival is rider 1.
const itemView = new ItemView(scene);
let items = newItemField();
let holding: ItemKind | null = null;
const ITEM_NAMES: Record<ItemKind, string> = { wax: 'Rocket Wax', snowball: 'Snowball', airbag: 'Airbag', rope: 'Tow Rope' };
/** What the card on the run screen shows. The card does its own flipping before it settles. */
function itemName(): string {
  const kind = race?.player ? race.player.item : holding;
  return kind ? ITEM_NAMES[kind] : '';
}
const pair = (): Rider[] => (rival ? [rider, rival.sim] : [rider]);

/** What an item just did, heard and seen. me is the player's number. */
function itemEvent(e: ItemEvent, riders: readonly Rider[], members: readonly CastMember[], me: number): void {
  const where = (i: number | null): { at?: Rider['pos'] } => (i === null || i === me ? {} : { at: riders[i].pos });
  const name = (i: number | null): string => (i === null ? '' : firstName(members[i]));
  const mine = e.by === me;
  const hitMe = e.target === me;
  const other = members[mine ? (e.target ?? e.by) : e.by];
  if (e.type === 'wax') {
    sound.audio.event('rocketWax', where(e.by));
    if (mine) ui.callouts.push(itemCall('wax'));
  } else if (e.type === 'puff') sound.audio.event('airbag', where(e.by));
  else if (e.type === 'throw') sound.audio.event('snowball', where(e.by));
  else if (e.type === 'splat') {
    sound.audio.event('snowballHit', where(e.target));
    emitSpray(riders[e.target!], 45, 0, 0.7);
    if (hitMe) ui.callouts.push(itemCall('snowballTaken', other));
    else if (mine) ui.callouts.push(itemCall('snowballHit', other));
  } else if (e.type === 'pop') {
    sound.audio.event('airbagHit', where(e.target));
    if (hitMe) ui.callouts.push(itemCall('airbagSaved'));
    else if (mine) say(`${name(e.target)} had an airbag`, 1.2);
  } else if (e.type === 'hook') {
    sound.audio.event('grabRider', where(mine ? e.by : e.target));
    if (hitMe) ui.callouts.push(itemCall('ropeTaken', other));
    else if (mine) ui.callouts.push(itemCall('ropeHit', other));
  } else if (e.type === 'dodge' && hitMe) say('Shook the rope', 1);
  else if (e.type === 'dodge' && mine) say(`${name(e.target)} got away`, 1);
}
const talk = new RaceTalk(sound.audio.mixer);

/** Put the rival next to the player, moving the same way. */
function placeRival(): void {
  if (!rival) return;
  const sim = createRider();
  let z = Math.max(6, rider.pos.z - 1);
  let x = rider.pos.x + (rider.pos.x > TERRAIN.centerX(z) ? -5 : 5);
  if (surfaceAt(x, z) === 'gap') ({ x, z } = rescueAt(x, z));
  sim.pos = { x, y: height(x, z), z };
  sim.vel = { x: rider.vel.x, y: 0, z: rider.vel.z };
  sim.yaw = Math.atan2(rider.vel.x, rider.vel.z || 1);
  rival.sim = sim;
  rival.brain = new Sparring();
  fight = newFight();
  fight.rest = 1;
}

function removeRival(): void {
  if (rival) itemView.strip(rival.view);
  rival?.view.dispose();
  rival = null;
  fight = newFight();
  view.turn = 0;
  view.ch.aim(null);
  view.ch.hold(null);
}

function toggleRival(): void {
  if (rival) {
    removeRival();
    return say('Rival gone');
  }
  const joe = CAST.findIndex((m) => m.id === 'joe');
  const c = CAST[castIndex === joe ? 0 : joe];
  rival = { member: c, sim: createRider(), view: new RiderView(scene, c), brain: new Sparring(), input: NO_INPUT, ride: c.ride };
  talk.load([CAST[castIndex].id, c.id]);
  placeRival();
  say(`${c.name} wants a word. Steer in to grab`);
}
let checkpoint = -1;
let bestAir = 0;
let topSpeed = 0;
let message = '';
let messageTime = 0;
const camDir = new THREE.Vector3(0, 0, 1);
const camPos = new THREE.Vector3();
let camReady = false;

/** Back to the last checkpoint, rolling. The score stays but an open chain is lost. */
function restart(): void {
  if (stage === 'race') {
    // The field does not wait, so there is nothing to go back to before the first checkpoint.
    if (rider.finished || race?.phase !== 'running') return;
    if (race.player!.fight) return say('Shift to bail out first');
    if (checkpoint < 0) return openGate(true);
  } else if (stage === 'gate') return;
  else if (checkpoint < 0 || rider.finished) return reset();
  const { z, x } = TERRAIN.checkpoints[checkpoint];
  // The race holds on to this rider, so change it in place.
  const { time, score, wary } = rider;
  Object.assign(rider, createRider(), { time, score, wary });
  // In a trick event, going back must not be a way to score the same jump over and over.
  if (race?.setup.mode === 'tricks') score.total = safeScore;
  crashScore(rider.score, []);
  const slope = TERRAIN.centerSlope(z);
  const k = 14 / Math.hypot(slope, 1);
  rider.pos = { x, y: height(x, z), z };
  rider.vel = { x: slope * k, y: 0, z: k };
  rider.yaw = Math.atan2(slope, 1);
  placeRival();
  camReady = false;
  say('');
}

function reset(): void {
  rider = createRider();
  placeRival();
  fightView.heal(rival ? [view, rival.view] : [view]);
  clearRide();
}

const hud = document.getElementById('hud')!;
const msg = document.getElementById('msg')!;
const ui = runScreen();
const trickHud = new TrickHud();
const raceHud = new RaceHud();
/** A short remark goes up as a callout. The line in #msg is for what has to stay, and for the menus. */
function say(text: string, seconds = 1.6): void {
  message = text;
  if (text && seconds < 60 && !document.body.classList.contains('menu')) return ui.callouts.push({ word: text, rank: 1, seconds });
  messageTime = seconds;
  msg.textContent = text;
}

/** What the race itself has to say about this step. */
function raceEvents(r: Race): void {
  const me = r.player!;
  for (const e of r.events) {
    if (e.type === 'count') {
      raceHud.shout(String(e.left), 1);
      sound.audio.event('count');
    } else if (e.type === 'go') {
      raceHud.shout('GO!', 0.9);
      sound.audio.event('go');
      for (const v of field) v.ch.hold(null);
    } else if (e.type === 'pass') sound.audio.event(e.place < lastPlace ? 'passed' : 'gotPassed');
    else if (e.type === 'bump' && (e.a === me.index || e.b === me.index) && e.force > 2) {
      say(`Bumped ${firstName(r.racers[e.a === me.index ? e.b : e.a].member)}!`, 1);
    } else if (e.type === 'finish' && e.who === me.index) {
      // In a trick event the place is open until everyone is down.
      raceHud.shout(r.setup.mode === 'race' ? `${ordinal(e.place)}!` : 'Finish!', 3);
      say('Enter for the results', 9999);
    } else if (e.type === 'fight') {
      // The race has already let go of a fight that just ended, so draw from the event.
      const b = boutOf(r, e.a, e.b, { ...e.f, events: e.events });
      fightView.step(b, say);
      if (b.me !== null && (e.events.includes('hit') || e.events.includes('knockdown'))) shake = Math.max(shake, 0.25);
      const speaker = (i: number): Speaker => ({ id: r.racers[i].member.id, sim: r.racers[i].sim });
      talk.fight(b.f, [speaker(e.a), speaker(e.b)], speaker(me.index));
    } else if (e.type === 'item') itemEvent({ type: e.kind, by: e.by, target: e.target }, r.racers.map((q) => q.sim), r.racers.map((q) => q.member), me.index);
    else if (e.type === 'crate' && e.who === me.index) sound.audio.event('itemBox');
    else if (e.type === 'done') {
      say('');
      raceHud.showResults(r);
    }
  }
  lastPlace = me.place;
}
let lastPlace = 0;

function tick(): void {
  if (ui.pause.open) return;
  if (stage === 'gate') {
    tapped.clear();
    return;
  }
  const { x, z } = rider.pos;
  const input = auto && !rider.finished ? pilot(rider) : rider.finished ? { ...NO_INPUT, brake: rider.grounded } : readInput();
  const fists: FightInput = { press: freshDir(), bail: tapped.has('ShiftLeft') || tapped.has('ShiftRight') };
  const use = tapped.has('KeyE');
  tapped.clear();
  if (race) {
    race.step(input, STEP, { item: use, fist: fists });
    raceEvents(race);
    talk.race(race);
    for (const r of race.racers) if (!r.isPlayer) sound.audio.riderEvents(r.sim, r.member.ride, r.sim.pos);
  } else if (rival) {
    rider.wary = isWary(CAST[castIndex].id);
    rival.sim.wary = isWary(rival.member.id);
    rival.input = rival.brain.ride(rival.sim, rider, fight, STEP);
    stepPair(fight, [rider, rival.sim], [input, rival.input], [fists, rival.brain.fists(fight, rival.sim)], STEP);
    sound.audio.riderEvents(rival.sim, rival.ride, rival.sim.pos);
    talk.ride({ id: CAST[castIndex].id, sim: rider }, { id: rival.member.id, sim: rival.sim }, fight);
  } else {
    stepRider(rider, input, STEP);
    talk.ride({ id: CAST[castIndex].id, sim: rider });
  }
  if (!race) {
    const two = pair();
    stepItems(items, two, STEP);
    if (rival && items.events.some((e) => e.type === 'reeled' && e.by === 0)) startGrab(fight, [rider, rival.sim], 0);
    for (const e of items.events) itemEvent(e, two, rival ? [CAST[castIndex], rival.member] : [CAST[castIndex]], 0);
  }
  sound.step(rider, CAST[castIndex].ride, !race || race.player!.place <= 3);
  const gate = TERRAIN.checkpoints[checkpoint + 1];
  if (gate && rider.pos.z > gate.z) {
    checkpoint++;
    safeScore = rider.score.total;
    sound.audio.event('checkpoint');
    say(gate.name);
  }
  const speed = Math.hypot(rider.vel.x, rider.vel.y, rider.vel.z);
  topSpeed = Math.max(topSpeed, speed);
  for (const e of rider.events) {
    if (e === 'land') {
      bestAir = Math.max(bestAir, rider.lastAir);
      emitSpray(rider, 40, 0);
    } else if (e === 'crash') {
      emitSpray(rider, 90, 0);
      shake = 0.5;
    } else if (e === 'fell') {
      shake = 0.5;
    } else if (e === 'finish' && !race) {
      say(`Finished in ${rider.time.toFixed(1)} s with ${rider.score.total.toLocaleString('en-US')} points. R to ride again`, 9999);
    }
  }
  if (rival && fight.events.length) {
    fightView.step(sparring()!, say);
    if (fight.events.includes('hit') || fight.events.includes('knockdown')) shake = Math.max(shake, 0.25);
  }
  trickHud.events(rider);
  // Put down somewhere else: cut to it, a swing across the hill would only confuse.
  if (Math.hypot(rider.pos.x - x, rider.pos.z - z) > 3) camReady = false;
  if (rider.rail && Math.random() < 0.4) emitSpray(rider, 1, Math.random() < 0.5 ? -1 : 1, 0.35);
  if (rider.grounded && speed > 6) {
    const carve = Math.abs(rider.lean);
    if (carve > 0.25 || input.brake) emitSpray(rider, input.brake ? 3 : 1, -Math.sign(rider.lean));
  }
}

// Two chase cameras to compare. C flips between them. Distances in meters, angles in degrees.
const CAMERAS = {
  wide: { dist: 7.5, perSpeed: 0.06, up: 2.6, clear: 1.2, fov: 62, open: 24, rate: 0.42, follow: 9 },
  close: { dist: 5.2, perSpeed: 0, up: 1.7, clear: 0.9, fov: 55, open: 13, rate: 0.3, follow: 15 },
};
let chase: keyof typeof CAMERAS = 'wide';
function flipCamera(): void {
  chase = chase === 'wide' ? 'close' : 'wide';
  say(chase === 'wide' ? 'Old camera' : 'New camera');
}

let shake = 0;
let air01 = 0;
let fight01 = 0;
let fall01 = 0; // the same for a fight in the air
let foe: Rider | null = null; // the last one fought, kept in the picture while the camera swings back
let rimY = 0; // camera height before a fall
let swing = 0; // how far the camera has gone around a slow rider to see them
let hidden = 0; // seconds something has been in the way

const look = new THREE.Vector3();
const want = new THREE.Vector3();
const mid = new THREE.Vector3();
const back = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const arm = new THREE.Vector3();

/** With the camera turned this far around the rider, is a tree, a wall or a cliff in the way? */
function inTheWay(angle: number): boolean {
  arm.copy(want).sub(look).applyAxisAngle(UP, angle);
  for (const s of TERRAIN.solidsNear(look.z)) {
    const k = THREE.MathUtils.clamp(((s.x - look.x) * arm.x + (s.z - look.z) * arm.z) / (arm.x ** 2 + arm.z ** 2), 0, 1);
    // The branches reach out farther than the part that hurts.
    const near = Math.hypot(look.x + arm.x * k - s.x, look.z + arm.z * k - s.z) < s.radius + 0.9;
    if (k > 0.1 && near && look.y + arm.y * k < height(s.x, s.z) + s.size * 3.5) return true;
  }
  // A little snow in the way is fine, the camera just goes up. Not over a whole cliff or a roof.
  for (let k = 0.2; k <= 1; k += 0.1) if (height(look.x + arm.x * k, look.z + arm.z * k) > look.y + (arm.y + 4) * k) return true;
  return false;
}

/** A rider who is down or hardly moving may sit right behind a tree or under a cliff. Go around it. */
function seeSlowRider(speed: number, dt: number): void {
  const slow = stage !== 'gate' && !rider.pit && speed < 12 && fight01 < 0.1;
  const bad = slow && inTheWay(swing);
  hidden = bad ? hidden + dt : 0;
  if (hidden > 0.25) {
    const next = [0, 0.6, -0.6, 1.1, -1.1, 1.6, -1.6].find((a) => !inTheWay(a));
    if (next !== undefined) {
      swing = next;
      camReady = false; // cut, or it would fly through the thing it avoids
    }
    hidden = 0;
  } else if (!slow || !inTheWay(0)) swing *= Math.exp(-2.5 * dt);
  arm.copy(want).sub(look).applyAxisAngle(UP, swing);
  want.copy(look).add(arm);
}

/** Every rider in the race, posed by what they pressed on the last step. */
function drawField(r: Race, dt: number): void {
  for (const q of r.racers) {
    const v = field[q.entrant];
    fightView.pose(v, q.sim, q.fight, q.side, dt);
    v.update(q.sim, q.lastInput, dt);
    fightView.after(v, q.sim);
    itemView.wear(v, q.sim, q.itemWait > 0 ? null : q.item, dt);
  }
}

function draw(dt: number): void {
  sound.hush(ui.pause.open);
  if (ui.pause.open) return renderer.render(scene, camera);
  if (race) drawField(race, dt);
  else if (rival) {
    fightView.pose(view, rider, fight, 0, dt);
    fightView.pose(rival.view, rival.sim, fight, 1, dt);
    view.update(rider, locked(fight) ? NO_INPUT : readInput(), dt);
    rival.view.update(rival.sim, rival.input, dt);
    fightView.after(view, rider);
    fightView.after(rival.view, rival.sim);
  } else view.update(rider, readInput(), dt);
  const bout = myBout();
  fightView.draw(bout, dt);
  world.crates(race?.crates?.open ?? null);
  if (!race) {
    itemView.wear(view, rider, holding, dt);
    if (rival) itemView.wear(rival.view, rival.sim, null, dt);
  }
  if (race) itemView.draw(race.items, race.racers.map((q) => field[q.entrant]), dt);
  else itemView.draw(items, rival ? [view, rival.view] : [view], dt);
  const f = forward(rider);

  // Chase camera: behind the direction of travel, not the board, so spins read well.
  const speed = Math.hypot(rider.vel.x, rider.vel.z);
  if (speed > 2) want.set(rider.vel.x, 0, rider.vel.z).normalize();
  else want.set(f.x, 0, f.z);
  camDir.lerp(want, 1 - Math.exp(-4 * dt)).normalize();
  // Pull back a little in big air so the whole rider and the landing stay in frame.
  air01 += ((rider.airTime > 0.35 ? 1 : 0) - air01) * (1 - Math.exp(-3 * dt));
  // Move in and swing to the side for a fight, so both faces and every wind up can be seen.
  fight01 += ((bout ? 1 : 0) - fight01) * (1 - Math.exp(-(bout ? 5 : 1.6) * dt));
  // In the air go right beside the two, and keep up with them on the way down.
  const dropping = bout !== null && falling(bout.f);
  fall01 += ((dropping ? 1 : 0) - fall01) * (1 - Math.exp(-(dropping ? 4 : 2.5) * dt));
  if (bout) foe = bout.riders[bout.me === 0 ? 1 : 0];
  const cam = CAMERAS[chase];
  const dist = (cam.dist + speed * cam.perSpeed + air01 * 1.6) * (1 - 0.58 * fight01) + 1.2 * fall01;
  look.set(rider.pos.x, rider.pos.y + 1.2, rider.pos.z);
  if (foe && fight01 > 0.01) {
    mid.set(foe.pos.x, foe.pos.y + 1.2, foe.pos.z);
    if (mid.distanceTo(look) < 9) look.lerp(mid, 0.5 * fight01);
  }
  back.copy(camDir).applyAxisAngle(UP, 0.35 * fight01 + 0.95 * fall01);
  want.copy(look).addScaledVector(back, -dist);
  want.y += cam.up + (0.7 - cam.up) * fight01;
  seeSlowRider(speed, dt);
  // Stay above the edge of a crevasse and watch the rider drop into it.
  if (rider.pit) want.copy(look).addScaledVector(camDir, -4).setY(rimY + 3);
  else rimY = camPos.y;
  const clear = cam.clear + (0.9 - cam.clear) * fight01;
  // Right after a drop the lip is between the camera and the rider, so look over it.
  if (rider.pit) want.y = Math.max(want.y, height(want.x, want.z) + clear);
  else clearView(want, look, clear);
  // Just past a crevasse the camera hangs over the hole. Lift it until it sees the rider over the rim.
  if (rider.grounded && surfaceAt(want.x, want.z) === 'gap') {
    for (let k = 0.2; k < 1; k += 0.1) {
      const x = look.x + (want.x - look.x) * k;
      const z = look.z + (want.z - look.z) * k;
      if (surfaceAt(x, z) !== 'gap') want.y = Math.max(want.y, look.y + (height(x, z) + 1 - look.y) / k);
    }
  }
  if (!camReady) {
    camPos.copy(want);
    camReady = true;
  } else {
    camPos.lerp(want, 1 - Math.exp(-(cam.follow + 14 * fall01) * dt));
  }
  if (!rider.pit) clearView(camPos, look, 0.8);
  camera.position.copy(camPos);
  if (shake > 0) {
    shake = Math.max(0, shake - dt);
    camera.position.x += (Math.random() - 0.5) * shake * 0.8;
    camera.position.y += (Math.random() - 0.5) * shake * 0.8;
  }
  if (!rider.pit) look.addScaledVector(back.copy(camDir).applyAxisAngle(UP, swing), 6 * (1 - Math.max(fight01, fall01)));
  camera.lookAt(look);
  throughWindow(camera, stage === 'gate' ? rider.pos : null);
  // Over a lip the camera flies through arches and banners. In a fight, leave out whatever is closer
  // than the two of them, but never so much that the snow under the camera goes too.
  const over = camera.position.y - height(camera.position.x, camera.position.z);
  const near = bout ? THREE.MathUtils.clamp(Math.min(camera.position.distanceTo(look) - 2.6, over * 0.8), 0.3, 12) : 0.3;
  if (Math.abs(camera.near - near) > 0.01) {
    camera.near = near;
    camera.updateProjectionMatrix();
  }
  const fov = stage === 'gate' ? 50 : cam.fov + (50 - cam.fov) * fight01 + Math.min(cam.open, speed * cam.rate) * (1 - fight01) + (rider.score.lit > 0 ? 4 : 0);
  if (Math.abs(camera.fov - fov) > 0.05) {
    camera.fov += (fov - camera.fov) * Math.min(1, dt * 4);
    camera.updateProjectionMatrix();
  }

  updateSpray(dt);

  world.update(camera, dt);
  camera.updateMatrixWorld();
  // Names go last: whether one fits on the screen depends on where the camera is now.
  if (race) for (const q of race.racers) field[q.entrant].label(firstName(q.member), camera, !q.isPlayer && stage === 'race' && film() !== 'clean' && q.sim !== bout?.riders[bout.me === 0 ? 1 : 0]);
  talk.frame();
  sound.frame(rider, readInput(), CAST[castIndex].ride, camera, world.fog(), dt);

  const kmh = Math.round(Math.hypot(rider.vel.x, rider.vel.y, rider.vel.z) * 3.6);
  const air = rider.grounded ? '' : ` &nbsp; air ${rider.airTime.toFixed(1)} s`;
  hud.innerHTML = `${kmh} km/h${air}<small>time ${rider.time.toFixed(1)} s &nbsp; best air ${bestAir.toFixed(1)} s &nbsp; top ${Math.round(topSpeed * 3.6)} km/h</small>`;
  trickHud.item = itemName();
  trickHud.draw(rider, dt);
  if (race) raceHud.draw(race, dt);
  else ui.fighting = rival !== null && locked(fight);
  if (messageTime > 0) {
    messageTime -= dt;
    if (messageTime <= 0) msg.textContent = '';
  }
  renderer.render(scene, camera);
}

// ---------- main loop: fixed simulation steps, drawn as fast as the screen allows ----------
let last = performance.now();
let acc = 0;
let frames = 0;
openGate();
function frame(now: number): void {
  // The first frame can carry a time from before the page finished building.
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
  last = now;
  acc += dt;
  while (acc >= STEP) {
    tick();
    acc -= STEP;
  }
  draw(dt);
  frames++;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
void hideLoading();

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
});

// For the automated checks: read the state and press keys without a person.
declare global {
  interface Window {
    kd: { rider: () => Rider; frames: () => number; keys: Set<string>; tune: typeof TUNE; message: () => string; rails: typeof getRails; sound: PlayerSound; place: (z: number) => { x: number; y: number; z: number }; info: () => object; fight: () => Fight; frameShare: () => number; camera: () => THREE.Vector3; course: () => typeof TERRAIN.course; land: () => typeof TERRAIN; pilot: typeof pilot; rival: () => Rider | null; race: () => Race | null; stage: () => string; hold: (k: ItemKind | null) => void; use: (k: ItemKind, by?: number) => boolean; auto: (on: boolean) => void; free: () => void; skip: (seconds: number) => void };
  }
}
window.kd = { rider: () => rider, camera: () => camera.position, course: () => TERRAIN.course, land: () => TERRAIN, pilot, frames: () => frames, keys, tune: TUNE, message: () => message, rails: getRails, sound, place: (z) => ({ x: TERRAIN.centerX(z), y: height(TERRAIN.centerX(z), z), z }), info: () => ({ ...renderer.info.render }), fight: () => fight, rival: () => rival?.sim ?? null,
  /** How much of the frame height a standing rider would fill right now. */
  frameShare: () => 1.75 / (2 * camera.position.distanceTo(new THREE.Vector3(rider.pos.x, rider.pos.y + 0.9, rider.pos.z)) * Math.tan((camera.fov * Math.PI) / 360)), race: () => race, stage: () => stage,
  /** Put an item in the player's hand, or use one in a free ride. 1 is the rival. */
  hold: (k) => void (holding = k), use: (k, by = 0) => useItem(items, k, pair(), by, rival ? 1 - by : null),
  auto: (on) => void (auto = on),
  /** A ride alone from the top, with no race. */
  free: () => { if (stage !== 'free') leaveRace(); reset(); },
  /** Run the game forward without drawing it. */
  skip: (seconds) => { for (let t = 0; t < seconds; t += STEP) tick(); camReady = false; } };
