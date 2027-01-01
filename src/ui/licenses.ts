// The font licenses travel with the game, and a credits page can show them.

const TEXTS = import.meta.glob<string>('/assets/fonts/*-OFL.txt', { query: '?url&no-inline', import: 'default', eager: true });

export const FONT_LICENSES: { font: string; url: string }[] = Object.entries(TEXTS).map(([path, url]) => ({ font: path.split('/').pop()!.replace('-OFL.txt', ''), url }));
