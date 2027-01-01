// The small portraits, taken from the cast models by tools/ui/faces.mjs.

const FILES = import.meta.glob<string>('./faces/*.webp', { query: '?url', import: 'default', eager: true });

/** Empty for a rider without a portrait yet, and then the ring stays plain. */
export const faceOf = (id: string): string => FILES[`./faces/${id}.webp`] ?? '';
