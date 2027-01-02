// Two switches for filming. F2 goes through them, and the address can start with one:
// ?film=nohelp takes only the help strip away, ?film=clean takes the whole run screen away and
// the names over the riders. Nothing is stored, so a player can never be left without a screen.

export type Film = 'off' | 'nohelp' | 'clean';
const ORDER: Film[] = ['off', 'nohelp', 'clean'];

const asked = (): Film => {
  const q = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('film');
  return ORDER.find((f) => f === q) ?? 'off';
};
let now = asked();

/** What is switched off right now. Names over riders are hidden when this is 'clean'. */
export const film = (): Film => now;

export function setFilm(f: Film): void {
  now = f;
  const c = document.documentElement.classList;
  c.toggle('film-nohelp', f === 'nohelp');
  c.toggle('film-clean', f === 'clean');
}

/** Called once, when the run screen is built. */
export function watchFilm(): void {
  setFilm(now);
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'F2' || e.repeat) return;
    e.preventDefault();
    setFilm(ORDER[(ORDER.indexOf(now) + 1) % ORDER.length]);
  });
}
