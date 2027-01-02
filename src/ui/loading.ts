// The loading card: a lift ticket shown while a course is built. Building holds up the page, so
// the only thing that moves is a chair on a cable, which the browser can slide on its own.

import { box, drawing, make } from './dom';
import { paper } from './paper';
import { runScreen } from './run-screen';
import './loading.css';

const EXCUSES = ['The lift stopped. Nobody knows why.', 'Somebody is still looking for a ski.', 'Raking the landing. Mostly.', 'Waking up the lift guy.', 'Hiding the worst rocks.'];

let card: HTMLElement | null = null;
let title: HTMLElement;
let excuse: HTMLElement;
let turn = Math.floor(Math.random() * EXCUSES.length);
let showing = 0;

function build(): HTMLElement {
  title = make('h1');
  excuse = make('p');
  const chair = drawing('0 0 70 92', '<path d="M35 2V44" class="ink" stroke-width="5"/><path d="M27 4H43" class="ink" stroke-width="8"/><path d="M12 44H58V66H12Z" class="ink" stroke-width="5" fill="#d8532f"/><path d="M6 66H64V76H6Z" class="ink" stroke-width="5" fill="#333a4a"/><path d="M16 76V88H8M54 76V88H46" class="ink" stroke-width="4" fill="none"/>', 'chair');
  const peaks = drawing('0 0 588 140', '<path d="M-10 150L70 62L112 104L190 30L262 112L330 58L402 120L480 40L600 150Z" class="ink" stroke-width="4" fill="#5f86c9"/><path d="M190 30L226 71L206 66L192 82L176 62L160 59ZM480 40L518 75L498 72L482 90L468 68L450 74ZM70 62L90 82L70 78L54 80Z" class="ink" stroke-width="3" fill="#fff"/>', 'peaks');
  const sheet = box('sheet', paper(640, 292, 77), box('sky', peaks, box('cable'), chair), title, excuse);
  return box('kd-load', box('kd-load-wall'), sheet);
}

const frame = (): Promise<void> => new Promise((done) => requestAnimationFrame(() => done()));
const atMost = (ms: number, p: Promise<unknown>): Promise<unknown> => Promise.race([p, new Promise((done) => setTimeout(done, ms))]);

/**
 * Puts the card up and resolves once it is really on the screen. Build the course after that, then
 * call hideLoading. At the gate it hangs over the window, otherwise it fills the screen.
 */
export async function showLoading(course: string, atGate = false): Promise<void> {
  runScreen(); // brings the styles and the fonts
  if (!card) document.body.append((card = build()));
  showing++;
  title.textContent = course;
  excuse.textContent = EXCUSES[turn++ % EXCUSES.length];
  card.classList.toggle('gate', atGate);
  card.hidden = false;
  await atMost(600, Promise.all(['10px Knewave', '10px "Patrick Hand SC"'].map((f) => document.fonts.load(f))));
  await frame();
  await frame();
}

/** Takes the card down once the new course has been drawn underneath it. */
export async function hideLoading(): Promise<void> {
  const mine = showing;
  await frame();
  await frame();
  // Another course may have been asked for in the meantime.
  if (card && mine === showing) card.hidden = true;
}
