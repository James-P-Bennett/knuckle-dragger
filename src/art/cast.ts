// The eight riders: four on boards, four on skis. All original characters.

export type Ride = 'board' | 'skis';
export type Hat = 'none' | 'beanie' | 'helmet';
export type Hair = 'none' | 'short' | 'ponytail' | 'bun' | 'mohawk' | 'slick';

export interface Look {
  height: number; // overall scale, 1 is average
  bulk: number; // body width
  head: number; // head size
  skin: number;
  jacket: number;
  pants: number;
  accent: number;
  boots: number;
  gear: number; // board or ski color
  hat: Hat;
  hatColor: number;
  hair: Hair;
  hairColor: number;
  goggles?: number; // lens color, worn pushed up so the face stays readable
  glasses?: boolean;
  beard?: boolean;
  scarf?: number;
  brow: number; // brow tilt: above zero is angry, below is worried
}

export interface CastMember {
  id: string;
  name: string;
  nick: string;
  age: number;
  ride: Ride;
  line: string; // what they say at the start gate
  bio: string;
  speed: number; // 1 to 5
  tricks: number;
  fight: number;
  look: Look;
}

export const CAST: CastMember[] = [
  {
    id: 'rook',
    name: 'Rook Hollis',
    nick: 'The Rookie',
    age: 19,
    ride: 'board',
    line: 'Sorry in advance!',
    bio: 'Grew up in the lift shack and learned to ride on gear from the lost and found. Polite to a fault. Apologizes in the middle of a punch and means it.',
    speed: 3,
    tricks: 3,
    fight: 3,
    look: {
      height: 1.0, bulk: 1.0, head: 1.22,
      skin: 0xf2c39b, jacket: 0x16a3a0, pants: 0x3a4250, accent: 0xffd23f, boots: 0x22252c, gear: 0xff7a1a,
      hat: 'beanie', hatColor: 0xff7a1a, hair: 'short', hairColor: 0x6b4423,
      goggles: 0x7fe3ff, brow: -0.18,
    },
  },
  {
    id: 'greta',
    name: 'Greta Voss',
    nick: 'The Stopwatch',
    age: 31,
    ride: 'skis',
    line: 'You are already behind schedule.',
    bio: 'Former race team captain who times her own breakfast. Believes snowboarding is a phase the mountain is going through. Has never once been late or wrong, according to her.',
    speed: 5,
    tricks: 2,
    fight: 3,
    look: {
      height: 1.05, bulk: 0.9, head: 1.12,
      skin: 0xf6d3b8, jacket: 0xd8232f, pants: 0xf4f4f6, accent: 0x1f2a44, boots: 0x1f2a44, gear: 0xf4f4f6,
      hat: 'helmet', hatColor: 0xf4f4f6, hair: 'ponytail', hairColor: 0xf0d264,
      goggles: 0xff9a2e, brow: 0.3,
    },
  },
  {
    id: 'marv',
    name: 'Big Marv Tuttle',
    nick: 'The Snowplow',
    age: 44,
    ride: 'board',
    line: 'I packed snacks for everybody.',
    bio: 'Drives the plow at night and rides all day. The nicest man on the mountain and the worst one to run into. Hits like a truck, then helps you find your goggles.',
    speed: 3,
    tricks: 1,
    fight: 5,
    look: {
      height: 1.14, bulk: 1.42, head: 1.12,
      skin: 0xe8b08a, jacket: 0xb5372b, pants: 0x4a3b2c, accent: 0x2b2b2b, boots: 0x2b2118, gear: 0x2f6b3c,
      hat: 'beanie', hatColor: 0x3d5a80, hair: 'short', hairColor: 0x8a4b22,
      beard: true, brow: -0.1,
    },
  },
  {
    id: 'pixie',
    name: 'Pixie Okafor',
    nick: 'The Spark',
    age: 22,
    ride: 'skis',
    line: 'Say hi to the camera! You are losing on it.',
    bio: 'Park skier who films everything and never stops talking. Lands tricks nobody has named yet. Starts more fights than she can finish and narrates all of them.',
    speed: 3,
    tricks: 5,
    fight: 2,
    look: {
      height: 0.88, bulk: 0.84, head: 1.32,
      skin: 0x8d5a3b, jacket: 0xff3fa4, pants: 0x1d1d2b, accent: 0xb8ff2e, boots: 0xb8ff2e, gear: 0xb8ff2e,
      hat: 'none', hatColor: 0, hair: 'mohawk', hairColor: 0x8a3ffc,
      goggles: 0xb8ff2e, brow: 0.12,
    },
  },
  {
    id: 'duke',
    name: 'Duke Castellano',
    nick: 'The Champ',
    age: 35,
    ride: 'skis',
    line: 'Try not to get blood on the jacket.',
    bio: 'Three seasons undefeated and he will tell you about each one. Gold jacket, perfect teeth, his own face on his skis. The mountain cannot wait to see him lose.',
    speed: 4,
    tricks: 4,
    fight: 4,
    look: {
      height: 1.08, bulk: 1.08, head: 1.12,
      skin: 0xe0a878, jacket: 0xf2b705, pants: 0x14141c, accent: 0xffffff, boots: 0x14141c, gear: 0xf2b705,
      hat: 'none', hatColor: 0, hair: 'slick', hairColor: 0x1b1b22,
      goggles: 0xd9f1ff, brow: 0.38,
    },
  },
  {
    id: 'mabel',
    name: 'Mabel Pruitt',
    nick: 'Gran',
    age: 71,
    ride: 'board',
    line: 'I was riding this hill before it had a lift, dear.',
    bio: 'Snuck a board onto this mountain back when that got you thrown off it. Knits on the chairlift. Keeps her teeth in a jar at the lodge so nobody can knock them out.',
    speed: 2,
    tricks: 4,
    fight: 5,
    look: {
      height: 0.85, bulk: 0.98, head: 1.28,
      skin: 0xf0cdb4, jacket: 0xa98fe0, pants: 0x5a5470, accent: 0xfff1c9, boots: 0x4b3a4f, gear: 0xe85d9a,
      hat: 'none', hatColor: 0, hair: 'bun', hairColor: 0xd9dbe2,
      glasses: true, scarf: 0xe85d9a, brow: 0.0,
    },
  },
  {
    id: 'rox',
    name: 'Rox Delgado',
    nick: 'The Bouncer',
    age: 29,
    ride: 'board',
    line: 'You are not on the list.',
    bio: 'Works the door at the lodge bar and has thrown out everyone on this mountain at least once. Never raises her voice. Never has to.',
    speed: 3,
    tricks: 2,
    fight: 5,
    look: {
      height: 1.07, bulk: 1.24, head: 1.12,
      skin: 0xc98a5e, jacket: 0x23232d, pants: 0x3b3f4a, accent: 0xe2232e, boots: 0x15151d, gear: 0xe2232e,
      hat: 'none', hatColor: 0, hair: 'bun', hairColor: 0x2a1a14,
      goggles: 0xe2232e, brow: 0.42,
    },
  },
  {
    id: 'jo',
    name: 'Jo Kowalski',
    nick: 'The Hammer',
    age: 33,
    ride: 'skis',
    line: 'Gloves are coming off. Figure of speech. It is cold.',
    bio: 'Hockey enforcer who skis in the off season to stay mean. Treats every race like the third period. Shakes your hand after, hard.',
    speed: 4,
    tricks: 2,
    fight: 4,
    look: {
      height: 1.1, bulk: 1.16, head: 1.1,
      skin: 0xf4cfb6, jacket: 0x1c3f94, pants: 0x1a1d2b, accent: 0xf4f4f6, boots: 0xf28c1a, gear: 0x1c3f94,
      hat: 'beanie', hatColor: 0x1a1d2b, hair: 'ponytail', hairColor: 0xb5402a,
      brow: 0.3,
    },
  },
];
