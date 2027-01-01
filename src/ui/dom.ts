// Small helpers for building the interface out of plain page elements.

export const SVG = 'http://www.w3.org/2000/svg';

export function make(tag: string, cls = '', text = ''): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

/** An element that holds children, built in one go. */
export function box(cls: string, ...children: (Node | string)[]): HTMLElement {
  const e = make('div', cls);
  e.append(...children);
  return e;
}

/** A drawing from markup written in this code base. Never pass it text from anywhere else. */
export function drawing(viewBox: string, inner: string, cls = ''): SVGSVGElement {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', viewBox);
  if (cls) s.setAttribute('class', cls);
  s.innerHTML = inner;
  return s;
}

/**
 * Remembers the last value and only calls through when it changes. The screen is redrawn many
 * times a second, and a page element that is left alone costs nothing.
 */
export function onChange<T extends string | number | boolean | null>(apply: (v: T) => void): (v: T) => void {
  let last: T | undefined;
  return (v) => {
    if (v === last) return;
    last = v;
    apply(v);
  };
}

export const textOf = (e: HTMLElement): ((v: string) => void) => onChange<string>((v) => void (e.textContent = v));
export const shown = (e: HTMLElement): ((v: boolean) => void) => onChange<boolean>((v) => void (e.hidden = !v));
