// The listening page for voices: pick a voice for each rider, then judge the recorded lines.

import rows from '../assets/voice/audition/list.json';

interface Recorded { file: string; text: string; other?: string }
const scripts = Object.values(import.meta.glob<Record<string, Record<string, Recorded[]>>>('../assets/voice/lines/manifest.json', { eager: true, import: 'default' }))[0] ?? {};
const files = import.meta.glob<string>('../assets/voice/{audition,lines}/*.ogg', { eager: true, query: '?url', import: 'default' });
const clip = (folder: string, file: string): string => files[`../assets/voice/${folder}/${file}.ogg`];

let now: { audio: HTMLAudioElement; button: HTMLButtonElement } | null = null;
let mark: HTMLElement | undefined;
function stop(): void {
  now?.audio.pause();
  now?.button.classList.remove('on');
  mark?.classList.remove('now');
  now = null;
}

/** A button that plays clips one after another. Pressing it again stops. */
function player(label: string, urls: string[], rowsToMark: HTMLElement[] = []): HTMLButtonElement {
  const button = document.createElement('button');
  button.textContent = label;
  const play = (i: number): void => {
    stop();
    if (i >= urls.length) return;
    const audio = new Audio(urls[i]);
    now = { audio, button };
    button.classList.add('on');
    mark = rowsToMark[i];
    mark?.classList.add('now');
    mark?.scrollIntoView({ block: 'nearest' });
    audio.onended = () => { if (now?.audio === audio) play(i + 1); };
    void audio.play();
  };
  button.onclick = () => {
    if (now?.button === button) stop();
    else play(0);
  };
  return button;
}

function add<K extends keyof HTMLElementTagNameMap>(to: HTMLElement, tag: K, text = '', className = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.textContent = text;
  e.className = className;
  to.append(e);
  return e;
}

const byHeading = new Map<string, typeof rows>();
for (const r of rows) byHeading.set(r.heading, [...(byHeading.get(r.heading) ?? []), r]);

const picks = document.querySelector<HTMLDivElement>('#picks')!;
const check = document.querySelector<HTMLDivElement>('#check')!;
for (const [heading, mine] of byHeading) {
  const voices = [...new Set(mine.map((r) => r.rider))];
  if (voices.length > 1) {
    const row = add(picks, 'div', '', 'row pick');
    const words = add(row, 'div');
    add(words, 'b', heading);
    for (const r of mine.filter((m) => m.rider === voices[0])) add(words, 'p', r.text);
    voices.forEach((v, i) => {
      const button = player('', mine.filter((m) => m.rider === v).map((m) => clip('audition', `${m.rider}-${m.mood}`)));
      add(button, 'strong', 'ABC'[i]);
      add(button, 'small', mine.find((m) => m.rider === v)!.voice);
      row.append(button);
    });
  } else {
    for (const r of mine) {
      const row = add(check, 'div', '', 'row');
      const words = add(row, 'div');
      add(words, 'b', `${heading}. ${r.label}`);
      add(words, 'p', r.text);
      row.append(player('Play', [clip('audition', `${r.rider}-${r.mood}`)]));
    }
  }
}

const lines = document.querySelector<HTMLDivElement>('#lines')!;
for (const [rider, events] of Object.entries(scripts)) {
  const name = rider[0].toUpperCase() + rider.slice(1);
  const box = add(lines, 'details');
  const all = Object.entries(events).flatMap(([event, list]) => list.map((l) => ({ event, ...l })));
  add(box, 'summary', `${name}, ${all.length} lines`);
  const made: HTMLElement[] = [];
  const urls = all.map((l) => clip('lines', l.file));
  box.append(player('Play all', urls, made));
  all.forEach((l, i) => {
    const row = add(box, 'div', '', 'row');
    const words = add(row, 'div');
    add(words, 'b', `${name} ${i + 1}, ${l.event}`);
    add(words, 'p', l.text);
    row.append(player('Play', [urls[i]]));
    if (l.other) row.append(player('Other take', [clip('lines', l.other)]));
    made.push(row);
  });
}
