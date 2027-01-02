// How each rider behaves in a race, worked out from their cast card.

import type { CastMember } from '../art/cast';

// How heavy each rider is built. The look no longer carries it, so it lives here.
const BUILD: Record<string, number> = { moss: 0.95, brayden: 0.86, serenity: 0.9, vadim: 1.42, bex: 0.86, duke: 1.08, mabel: 0.98, tori: 1.26, joe: 1.16 };

export interface Personality {
  pace: number; // added to the effort the event asks for
  reaction: number; // seconds after the gate opens before they move
  ramps: number; // 0..1, how often they go out of their way for a ramp
  rails: number; // same for rails
  flair: number; // 0..1, how much they try in the air
  slips: number; // chance that a trick goes wrong
  elbows: number; // 0..1, how little they care about riding close to others
  weight: number; // in a bump, the light one moves
  leadPace: number; // extra effort while in first
  wary: boolean; // hard to sneak up on, so a hit from behind moves them less
}

export function personalityOf(c: CastMember): Personality {
  const p: Personality = {
    pace: (c.speed - 3) * 0.012,
    reaction: 0.42 - c.speed * 0.05,
    ramps: 0.25 + c.tricks * 0.15,
    rails: c.tricks <= 1 ? 0.05 : c.tricks * 0.16,
    flair: (c.tricks - 1) / 4,
    slips: 0.1 - c.tricks * 0.014,
    elbows: c.fight / 5,
    weight: (BUILD[c.id] ?? 1) * c.look.height,
    leadPace: 0,
    wary: c.id === 'moss',
  };
  // The few things a cast card says about riding that the numbers do not.
  if (c.id === 'brayden') p.reaction = 0.05;
  if (c.id === 'vadim') p.reaction = 0.55;
  if (c.id === 'duke') p.leadPace = 0.03;
  if (c.id === 'serenity') p.slips += 0.05;
  if (c.id === 'tori') p.slips += 0.03;
  if (c.id === 'mabel') p.ramps = 1;
  return p;
}
