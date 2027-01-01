// The eight riders: four on boards, four on skis. All original characters.
// Every one of them is a little full of themselves, so knocking them down feels good.

export type Ride = 'board' | 'skis';
export type Hat = 'none' | 'beanie' | 'helmet' | 'fur';
export type Hair = 'none' | 'short' | 'ponytail' | 'pigtails' | 'bun' | 'mohawk' | 'slick';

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
  brow: number; // brow tilt: above zero is angry, below is worried
  goggles?: number; // lens color, worn pushed up so the face stays readable
  glasses?: boolean;
  beard?: boolean;
  scarf?: number;
  arms?: number; // arm thickness
  midriff?: boolean; // cropped top
  neckline?: boolean; // low cut top
  belt?: number;
  tie?: number; // shirt and tie under the jacket
  pendant?: number;
  headCam?: boolean; // cameras on the head and ski poles
  needles?: boolean; // knitting needles through the bun
  gap?: boolean; // already missing a tooth
}

export interface CastMember {
  id: string;
  name: string;
  nick: string;
  age: number;
  ride: Ride;
  line: string; // what they say at the start gate
  bio: string;
  perk: string;
  flaw: string;
  speed: number; // 1 to 5
  tricks: number;
  fight: number;
  look: Look;
}

export const CAST: CastMember[] = [
  {
    id: 'brayden',
    name: 'Brayden Pike',
    nick: 'The Ankle Biter',
    age: 18,
    ride: 'board',
    line: 'I am eighteen. EIGHTEEN. Stop asking.',
    bio: 'Tiny, blond and baby faced, with an ego three times his size. Mouthy, bratty and not above a low blow. Gets carded at the rental shop.',
    perk: 'Light and quick off the line, and his cheap shots sting.',
    flaw: 'Can be thrown like a rag doll.',
    speed: 4,
    tricks: 3,
    fight: 2,
    look: {
      height: 0.72, bulk: 0.86, head: 1.46,
      skin: 0xf6cfae, jacket: 0x2f7fe0, pants: 0x2b2f3a, accent: 0xff4a3d, boots: 0x22252c, gear: 0xff4a3d,
      hat: 'none', hatColor: 0, hair: 'short', hairColor: 0xf3d55b,
      goggles: 0xff4a3d, brow: 0.45,
    },
  },
  {
    id: 'serenity',
    name: 'Serenity Vale',
    nick: 'Namaste',
    age: 31,
    ride: 'skis',
    line: 'I forgive you for what I am about to do.',
    bio: 'Lectures the whole chairlift about chakras, crystals and inner peace. Calm right up until something sets her off. Then she turns red and screams things the broadcast has to bleep.',
    perk: 'When she snaps she goes red and gets a burst of speed.',
    flaw: 'Anyone can set her off, and she rides sloppy while raging.',
    speed: 5,
    tricks: 2,
    fight: 3,
    look: {
      height: 1.05, bulk: 0.9, head: 1.12,
      skin: 0xf6d3b8, jacket: 0xbfa6f2, pants: 0xf4efe6, accent: 0x7fd8c4, boots: 0x8e6fc9, gear: 0x7fd8c4,
      hat: 'none', hatColor: 0, hair: 'ponytail', hairColor: 0xf0d264,
      pendant: 0x6ff0ff, scarf: 0x7fd8c4, brow: -0.22,
    },
  },
  {
    id: 'vadim',
    name: 'Vadim Sokolov',
    nick: 'The Boss',
    age: 44,
    ride: 'board',
    line: 'We race. After, we discuss what you owe me.',
    bio: 'Rides in a tailored suit and a fur hat. Thick accent, very quiet, very large. Slow to anger. When he finally says something, it is the scariest thing you have ever heard.',
    perk: 'Knock down someone who swung first and he gets a speed boost and shrugs off grapples for a while.',
    flaw: 'Slow to get going and cannot do a trick to save his life.',
    speed: 3,
    tricks: 1,
    fight: 5,
    look: {
      height: 1.14, bulk: 1.42, head: 1.12,
      skin: 0xe8b08a, jacket: 0x2a2d3a, pants: 0x2a2d3a, accent: 0x2a2d3a, boots: 0x15151d, gear: 0x7a1420,
      hat: 'fur', hatColor: 0x5a4636, hair: 'short', hairColor: 0x3a3a42,
      beard: true, tie: 0xb0121f, brow: 0.12,
    },
  },
  {
    id: 'bex',
    name: 'Bex Quinn',
    nick: 'The Streamer',
    age: 22,
    ride: 'skis',
    line: 'Chat, should we ruin this guy? Chat says yes.',
    bio: 'Live from the mountain with a camera on her head and one on each pole. Everything is content. "Chat, did you see that?" "Chat, clip that!" Nobody has ever seen her chat.',
    perk: 'Tricks give her speed, and her meter fills faster than anyone.',
    flaw: 'Folds in a fight. Too busy checking the camera.',
    speed: 3,
    tricks: 5,
    fight: 2,
    look: {
      height: 0.92, bulk: 0.86, head: 1.28,
      skin: 0xf4c9a8, jacket: 0xff3fa4, pants: 0x3a2a5c, accent: 0xb8ff2e, boots: 0xb8ff2e, gear: 0xff3fa4,
      hat: 'none', hatColor: 0, hair: 'pigtails', hairColor: 0xff8fd0,
      neckline: true, midriff: false, headCam: true, brow: 0.1,
    },
  },
  {
    id: 'duke',
    name: 'Duke Castellano',
    nick: 'The Champ',
    age: 35,
    ride: 'skis',
    line: 'Duke does not lose. Duke has equipment problems.',
    bio: 'Trust fund champion, three seasons undefeated, his own face printed on his skis. Talks about himself by name. Every loss was the gear.',
    perk: 'Fastest rider on the mountain while he is in first place.',
    flaw: 'Vain. Once his face takes damage he panics and slows down.',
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
    line: 'Yes dear, I am at bingo. Have to go!',
    bio: 'Her family thinks she is at bingo. She is the most reckless rider on the mountain and has been for fifty years. Everything was harder in her day and she will tell you while passing you.',
    perk: 'Biggest air and best tricks in the cast.',
    flaw: 'Lowest top speed.',
    speed: 2,
    tricks: 5,
    fight: 4,
    look: {
      height: 0.85, bulk: 0.98, head: 1.28,
      skin: 0xf0cdb4, jacket: 0xa98fe0, pants: 0x5a5470, accent: 0xfff1c9, boots: 0x4b3a4f, gear: 0xe85d9a,
      hat: 'none', hatColor: 0, hair: 'bun', hairColor: 0xd9dbe2,
      glasses: true, scarf: 0xe85d9a, needles: true, brow: 0.0,
    },
  },
  {
    id: 'tori',
    name: 'Tori Maddox',
    nick: 'Protein',
    age: 30,
    ride: 'board',
    line: 'Do not worry, sweetie. I will spot you.',
    bio: 'Gym influencer built like a refrigerator with a spray tan. Counts reps while she punches. Everything is content for her fitness brand, and she has a discount code for you.',
    perk: 'Pump: every punch in a row hits harder, and she has the strongest throw in the game.',
    flaw: 'Top heavy on landings, and she stops to flex after a knockout.',
    speed: 3,
    tricks: 1,
    fight: 5,
    look: {
      height: 1.12, bulk: 1.26, head: 1.06,
      skin: 0xc9854f, jacket: 0x23232d, pants: 0x3b3f4a, accent: 0xff5a1f, boots: 0x15151d, gear: 0xff5a1f,
      hat: 'none', hatColor: 0, hair: 'ponytail', hairColor: 0xf2e2a0,
      arms: 1.45, midriff: true, belt: 0x5a3a1c, brow: 0.3,
    },
  },
  {
    id: 'joe',
    name: 'Joe Kowalski',
    nick: 'The Enforcer',
    age: 33,
    ride: 'skis',
    line: 'Drop the puck!',
    bio: 'Something broke in Joe a while ago. He sincerely believes this is a hockey game and nobody has been able to tell him otherwise. Knock him down and he yells for the ref.',
    perk: 'Power Play: a burst of speed after every knockout. "HE SCORES!"',
    flaw: 'Start three fights in one race and he serves time in the penalty box.',
    speed: 4,
    tricks: 2,
    fight: 4,
    look: {
      height: 1.1, bulk: 1.16, head: 1.1,
      skin: 0xf4cfb6, jacket: 0x1c3f94, pants: 0x1a1d2b, accent: 0xf4f4f6, boots: 0xf28c1a, gear: 0x1c3f94,
      hat: 'helmet', hatColor: 0x1a1d2b, hair: 'short', hairColor: 0xb5402a,
      gap: true, brow: 0.3,
    },
  },
];
