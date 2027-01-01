// What the player chose, kept between visits. Storage can be switched off in a browser, and then
// the choices simply last until the page closes.

const KEY = 'kd.ui';
interface Saved {
  calm?: boolean;
  learned?: string[];
}

function read(): Saved {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? '{}') as Saved | null) ?? {};
  } catch {
    return {};
  }
}
let saved: Saved | null = null;
const now = (): Saved => (saved ??= read());

export function save(change: Saved): void {
  saved = { ...now(), ...change };
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    // Nothing to do, the choice still holds for this visit.
  }
}

/** Less motion: nothing slams, tears or slides. Follows the computer's own setting until changed. */
export const calm = (): boolean => now().calm ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
export function setCalm(on: boolean): void {
  save({ calm: on });
  document.documentElement.classList.toggle('kd-calm', on);
}

export const learned = (): string[] => {
  const list = now().learned;
  return Array.isArray(list) ? list : [];
};
