// The nine riders: five on boards, four on skis. All original characters.
// Every one of them is a little full of themselves, so knocking them down feels good.

export type Ride = 'board' | 'skis';

export type OutfitId = 'moss' | 'serenity' | 'vadim' | 'bex' | 'duke' | 'mabel' | 'tori' | 'joe' | 'brayden';

// Overall size and colors. Shape, clothes, hair and face live in outfits.ts.
export interface Look {
  outfit: OutfitId;
  height: number; // overall scale, 1 is average
  head: number; // head size
  skin: number;
  jacket: number;
  pants: number;
  accent: number;
  boots: number;
  gear: number; // board or ski color
  hairColor: number;
}

export interface CastMember {
  id: string;
  name: string;
  nick: string;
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
    id: 'moss',
    name: 'Moss Delaney',
    nick: 'The Lookout',
    ride: 'board',
    line: 'Dude. Do not look now, but that tree has been following us.',
    bio: 'Talks slow, rides loose and is deeply chill for about nine seconds at a time. Then he remembers the lift cameras, the helicopters and whatever lives in the trees. The foil under the beanie is for safety.',
    perk: 'Light and quick off the line, and his cheap shots sting.',
    flaw: 'Paranoid. Backs down from a fight before it even starts.',
    speed: 4,
    tricks: 3,
    fight: 2,
    look: {
      outfit: 'moss', height: 1.03, head: 0.71,
      skin: 0xe9b48c, jacket: 0xe9dcbd, pants: 0x66694a, accent: 0xb5482f, boots: 0x8a6a48, gear: 0x27505a,
      hairColor: 0xb98d4f,
    },
  },
  {
    id: 'serenity',
    name: 'Serenity Vale',
    nick: 'Namaste',
    ride: 'skis',
    line: 'I forgive you for what I am about to do.',
    bio: 'Lectures the whole chairlift about chakras, crystals and inner peace. Calm right up until something sets her off. Then she turns red and screams things the broadcast has to bleep.',
    perk: 'When she snaps she goes red and gets a burst of speed.',
    flaw: 'Anyone can set her off, and she rides sloppy while raging.',
    speed: 5,
    tricks: 2,
    fight: 3,
    look: {
      outfit: 'serenity', height: 1.05, head: 0.72,
      skin: 0xf6d3b8, jacket: 0xbfa6f2, pants: 0xf4efe6, accent: 0x7fd8c4, boots: 0x8e6fc9, gear: 0x7fd8c4,
      hairColor: 0xf0d264,
    },
  },
  {
    id: 'vadim',
    name: 'Vadim Sokolov',
    nick: 'The Boss',
    ride: 'board',
    line: 'We race. After, we discuss what you owe me.',
    bio: 'Rides in a tailored suit and a fur hat. Thick accent, very quiet, very large. Slow to anger. When he finally says something, it is the scariest thing you have ever heard.',
    perk: 'Knock down someone who swung first and he gets a speed boost and shrugs off grapples for a while.',
    flaw: 'Slow to get going and cannot do a trick to save his life.',
    speed: 3,
    tricks: 1,
    fight: 5,
    look: {
      outfit: 'vadim', height: 1.14, head: 0.84,
      skin: 0xe8b08a, jacket: 0x2a2d3a, pants: 0x2a2d3a, accent: 0x2a2d3a, boots: 0x15151d, gear: 0x7a1420,
      hairColor: 0x3a3a42,
    },
  },
  {
    id: 'bex',
    name: 'Bex Quinn',
    nick: 'The Streamer',
    ride: 'skis',
    line: 'Chat, should we ruin this guy? Chat says yes.',
    bio: 'Live from the mountain with a camera on her head and one on each pole. Everything is content. "Chat, did you see that?" "Chat, clip that!" Nobody has ever seen her chat.',
    perk: 'Tricks give her speed, and her meter fills faster than anyone.',
    flaw: 'Folds in a fight. Too busy checking the camera.',
    speed: 3,
    tricks: 5,
    fight: 2,
    look: {
      outfit: 'bex', height: 0.92, head: 0.78,
      skin: 0xf4c9a8, jacket: 0xff3fa4, pants: 0x3a2a5c, accent: 0xb8ff2e, boots: 0xb8ff2e, gear: 0xff3fa4,
      hairColor: 0xff8fd0,
    },
  },
  {
    id: 'duke',
    name: 'Duke Castellano',
    nick: 'The Champ',
    ride: 'skis',
    line: 'Duke does not lose. Duke has equipment problems.',
    bio: 'Trust fund champion, three seasons undefeated, his own face printed on his skis. Talks about himself by name. Every loss was the gear.',
    perk: 'Fastest rider on the mountain while he is in first place.',
    flaw: 'Vain. Once his face takes damage he panics and slows down.',
    speed: 4,
    tricks: 4,
    fight: 4,
    look: {
      outfit: 'duke', height: 1.08, head: 0.74,
      skin: 0xe0a878, jacket: 0xf2b705, pants: 0x14141c, accent: 0xffffff, boots: 0x14141c, gear: 0xf2b705,
      hairColor: 0x1b1b22,
    },
  },
  {
    id: 'mabel',
    name: 'Mabel Pruitt',
    nick: 'Gran',
    ride: 'board',
    line: 'Yes dear, I am at bingo. Have to go!',
    bio: 'Her family thinks she is at bingo. She is the most reckless rider on the mountain and has been for fifty years. Everything was harder in her day and she will tell you while passing you.',
    perk: 'Biggest air and best tricks in the cast.',
    flaw: 'Lowest top speed.',
    speed: 2,
    tricks: 5,
    fight: 4,
    look: {
      outfit: 'mabel', height: 0.85, head: 0.84,
      skin: 0xf0cdb4, jacket: 0xa98fe0, pants: 0x5a5470, accent: 0xfff1c9, boots: 0x4b3a4f, gear: 0xe85d9a,
      hairColor: 0xd9dbe2,
    },
  },
  {
    id: 'tori',
    name: 'Tori Maddox',
    nick: 'Protein',
    ride: 'board',
    line: 'Do not worry, sweetie. I will spot you.',
    bio: 'Gym influencer built like a refrigerator with a spray tan. Counts reps while she punches. Everything is content for her fitness brand, and she has a discount code for you.',
    perk: 'Pump: every punch in a row hits harder, and she has the strongest throw in the game.',
    flaw: 'Top heavy on landings, and she stops to flex after a knockout.',
    speed: 3,
    tricks: 1,
    fight: 5,
    look: {
      outfit: 'tori', height: 1.12, head: 0.74,
      skin: 0xc9854f, jacket: 0x23232d, pants: 0x3b3f4a, accent: 0xff5a1f, boots: 0x15151d, gear: 0xff5a1f,
      hairColor: 0xf2e2a0,
    },
  },
  {
    id: 'joe',
    name: 'Joe Kowalski',
    nick: 'The Enforcer',
    ride: 'skis',
    line: 'Drop the puck!',
    bio: 'Something broke in Joe a while ago. He sincerely believes this is a hockey game and nobody has been able to tell him otherwise. Knock him down and he yells for the ref.',
    perk: 'Power Play: a burst of speed after every knockout. "HE SCORES!"',
    flaw: 'Start three fights in one race and he serves time in the penalty box.',
    speed: 4,
    tricks: 2,
    fight: 4,
    look: {
      outfit: 'joe', height: 1.1, head: 0.79,
      skin: 0xf4cfb6, jacket: 0x1c3f94, pants: 0x1a1d2b, accent: 0xf4f4f6, boots: 0xf28c1a, gear: 0x1c3f94,
      hairColor: 0xb5402a,
    },
  },
  {
    id: 'brayden',
    name: 'Brayden Pike',
    nick: 'The Ankle Biter',
    ride: 'board',
    line: 'Take a good look at my face. After this you only get the back.',
    bio: 'A small, loud, egotistical brat with an ego three times his size. Gave himself a crown and wears it on his back. Throws a cheap shot, calls it skill, then acts shocked when somebody throws him.',
    perk: 'Light and quick off the line, and his cheap shots sting.',
    flaw: 'Can be thrown like a rag doll.',
    speed: 4,
    tricks: 3,
    fight: 2,
    look: {
      outfit: 'brayden', height: 0.82, head: 0.77,
      skin: 0xeebb94, jacket: 0xc8202f, pants: 0x33363f, accent: 0xf2c230, boots: 0xe9e6df, gear: 0xc8202f,
      hairColor: 0xf0dc8c,
    },
  },
];
