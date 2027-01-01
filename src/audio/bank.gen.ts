// Written by tools/sound/build.mjs. Do not edit by hand.
// gains bring each file to its designed loudness. loop is the start and end of the seamless part, in seconds.

export const BANK = {
  'packed-glide': { gains: [0.7118], loop: [0.1, 4.6] },
  'packed-carve': { gains: [0.4137], loop: [0.1, 4.6] },
  'packed-skid': { gains: [0.4222], loop: [0.1, 4.6] },
  'powder-glide': { gains: [0.6607], loop: [0.1, 4.6] },
  'powder-carve': { gains: [0.9688], loop: [0.1, 4.6] },
  'powder-skid': { gains: [0.7856], loop: [0.1, 4.6] },
  'ice-glide': { gains: [0.7386], loop: [0.1, 4.6] },
  'ice-carve': { gains: [0.459], loop: [0.1, 4.6] },
  'ice-skid': { gains: [0.4117], loop: [0.1, 4.6] },
  'body-board': { gains: [1.3277], loop: [0.1, 4.6] },
  'body-ski': { gains: [1.344], loop: [0.1, 4.6] },
  'wind-low': { gains: [0.7555], loop: [0.1, 4.6] },
  'wind-high': { gains: [0.6669], loop: [0.1, 4.6] },
  'air-rush': { gains: [0.7029], loop: [0.1, 4.6] },
  'knock-board': { gains: [0.4462, 0.3543, 0.2993, 0.3071] },
  'knock-ski': { gains: [0.2899, 0.3291, 0.2827, 0.3127] },
  'bite': { gains: [0.6734, 0.6333, 0.7378, 0.8649] },
} satisfies Record<string, { gains: number[]; loop?: [number, number] }>;

export type SoundName = keyof typeof BANK;
