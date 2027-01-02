// The four items: their pictures, and what is shouted when one lands. The pictures are drawn by
// hand here in a 100 by 100 space, in the same ink as the rest of the screen.

import type { Callout } from './callouts';

const INK = 'class="ink" stroke-width="5"';
const THIN = 'class="ink" stroke-width="3" fill="none"';

export const ITEMS: Record<string, string> = {
  'Rocket Wax': `<path ${INK} fill="#ff6a1a" d="M34 62C22 60 20 72 4 70C12 78 6 84 2 94C16 90 20 98 32 92C40 88 44 78 42 70Z"/>
    <path ${INK} fill="#fff4dc" d="M34 68C27 68 24 76 15 77C20 81 18 85 17 89C25 86 30 89 36 84Z"/>
    <path ${INK} fill="#fff4dc" d="M28 54L64 12C74 6 90 18 88 30L52 76C42 78 28 66 28 54Z"/>
    <path ${INK} fill="#d84a9a" d="M39 42L54 24C64 24 75 34 77 44L62 63C52 62 40 52 39 42Z"/>
    <path ${THIN} d="M48 42L58 52M53 36L63 46M58 30L68 40M70 15L77 20"/>`,
  Snowball: `<path ${THIN} d="M3 66L17 60M6 84L22 72M22 96L32 82"/>
    <path ${INK} fill="#fff" d="M30 22C40 8 58 6 70 13C86 15 97 30 94 46C98 62 86 78 71 80C58 90 38 86 30 74C16 66 14 50 21 40C19 32 23 25 30 22Z"/>
    <path fill="#bcd4f4" d="M71 77C59 86 40 82 33 72C46 78 64 75 74 64C82 56 87 46 84 32C92 38 92 48 90 53C91 65 82 74 71 77Z"/>
    <path ${THIN} d="M38 30C42 24 48 22 54 23M35 42L38 36M60 62L72 52M56 70L76 56M62 74L80 62"/>
    <path ${INK} stroke-width="4" fill="#fff" d="M8 40L17 36L19 45L11 48ZM10 18L17 17L17 24L11 25Z"/>`,
  Airbag: `<path ${INK} fill="#ff6a1a" d="M30 74C14 78 4 66 6 50C6 22 26 5 50 5C74 5 94 22 94 50C96 66 86 78 70 74C64 70 64 60 67 52C68 40 62 33 50 33C38 33 32 40 33 52C36 60 36 70 30 74Z"/>
    <path fill="#fff" opacity=".55" d="M17 42C20 26 30 16 44 14C34 20 26 30 24 42C22 48 16 48 17 42Z"/>
    <path ${THIN} d="M50 5V16M50 33V25M24 15L30 24M76 15L70 24M7 46L18 47M93 46L82 47"/>
    <path ${INK} fill="#2f7d8c" d="M33 46C38 40 62 40 67 46L71 90C66 97 34 97 29 90Z"/>
    <path ${INK} stroke-width="4" fill="#fff4dc" d="M36 66L64 66L66 85L34 85Z"/><path ${THIN} d="M44 41C43 33 57 33 56 41M38 56H62M50 66V75"/>`,
  'Tow Rope': `<path class="ink" stroke-width="15" fill="none" d="M60 52C34 58 10 48 12 30C14 12 42 6 64 12C88 18 94 36 80 46C70 54 54 54 50 66C48 72 50 76 54 80"/>
    <path stroke="#e9c27a" stroke-width="7" stroke-linecap="round" fill="none" d="M60 52C34 58 10 48 12 30C14 12 42 6 64 12C88 18 94 36 80 46C70 54 54 54 50 66C48 72 50 76 54 80"/>
    <path class="ink" stroke-width="2.5" fill="none" d="M9 28L16 32M15 18L21 23M27 10L30 17M42 7L43 14M58 8L57 15M73 12L69 19M85 22L79 26M88 35L80 34M81 47L76 41M68 54L66 47M54 57L53 50M40 57L42 50M26 53L30 46M15 43L21 38M47 62L54 65"/>
    <path ${INK} fill="#b5482f" d="M26 84L76 74L79 86L29 96Z"/><path ${THIN} d="M35 83L38 94M67 77L70 87"/>`,
};

export const ITEM_NAMES = Object.keys(ITEMS);

/** What happened, seen from the player's side. */
export type ItemEvent = 'wax' | 'snowballHit' | 'snowballTaken' | 'airbagSaved' | 'ropeHit' | 'ropeTaken';

interface Other {
  id: string;
  name: string;
}

/** The callout for an item landing. Other is who the player hit, or who hit the player. */
export function itemCall(e: ItemEvent, other?: Other): Callout {
  const who = other?.name.split(' ')[0] ?? 'Somebody';
  const face = other?.id;
  switch (e) {
    case 'wax':
      return { word: 'Hot wax', rank: 1, art: 'Rocket Wax', seconds: 0.9 };
    case 'snowballHit':
      return { lead: `Right in the ${who}`, word: 'Splat', rank: 2, face, seconds: 1.2 };
    case 'snowballTaken':
      return { lead: `${who} throws like that?`, word: 'Face full', rank: 2, face, bad: true, seconds: 1.2 };
    case 'airbagSaved':
      return { lead: 'That would have hurt', word: 'Boing', rank: 2, art: 'Airbag', seconds: 1.2 };
    case 'ropeHit':
      return { lead: `You roped ${who}`, word: 'Get back here', rank: 2, face, seconds: 1.3 };
    case 'ropeTaken':
      return { lead: `${who} has a rope`, word: 'Reeled in', rank: 2, face, bad: true, seconds: 1.3 };
  }
}

/** Seconds the card flips through pictures before it lands on the item. */
export const ROLL = 0.8;

/**
 * The flip through the pictures. Kept apart from the page so it can be tested. It slows down as
 * it lands, and the last picture is always the real one.
 */
export function rollAt(t: number, item: string): string {
  if (t >= ROLL) return item;
  const k = t / ROLL;
  const flip = Math.floor((1 - (1 - k) ** 2) * 9); // 9 flips, quick at first
  const others = ITEM_NAMES.filter((n) => n !== item);
  return others[flip % others.length];
}
