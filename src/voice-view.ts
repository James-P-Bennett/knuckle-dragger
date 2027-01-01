// The listening page for voices. Every line has two buttons: finished and raw.

import rows from '../assets/voice/audition/list.json';
import { CAST } from './art/cast';

const files = import.meta.glob<string>('../assets/voice/audition/*.ogg', { eager: true, query: '?url', import: 'default' });
const list = document.querySelector<HTMLDivElement>('#list')!;

let now: { audio: HTMLAudioElement; button: HTMLButtonElement } | null = null;
function stop(): void {
  now?.audio.pause();
  now?.button.classList.remove('on');
  now = null;
}

function player(label: string, file: string, raw: boolean): HTMLButtonElement {
  const button = document.createElement('button');
  button.textContent = label;
  if (raw) button.className = 'raw';
  const url = files[`../assets/voice/audition/${file}.ogg`];
  button.onclick = () => {
    const again = now?.button === button;
    stop();
    if (again) return;
    const audio = new Audio(url);
    now = { audio, button };
    button.classList.add('on');
    audio.onended = () => { if (now?.audio === audio) stop(); };
    void audio.play();
  };
  return button;
}

let rider = '';
for (const r of rows) {
  if (r.rider !== rider) {
    rider = r.rider;
    const c = CAST.find((m) => m.id === rider);
    const h = document.createElement('h2');
    h.textContent = c ? `${c.name}, ${c.nick}` : rider;
    list.append(h);
  }
  const row = document.createElement('div');
  row.className = 'row';
  const words = document.createElement('div');
  const mood = document.createElement('b');
  mood.textContent = r.label;
  words.append(mood, r.text);
  row.append(words, player('Finished', `${r.rider}-${r.mood}`, false), player('Raw', `${r.rider}-${r.mood}-raw`, true));
  list.append(row);
}
