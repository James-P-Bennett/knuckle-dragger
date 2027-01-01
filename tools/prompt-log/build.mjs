#!/usr/bin/env node
// Builds the public prompt log from Claude Code transcripts.
// Run: node tools/prompt-log/build.mjs
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

// ---- Config ----------------------------------------------------------------
const HERE = dirname(fileURLToPath(import.meta.url));
const HOME = homedir();
const REPO = join(HERE, '..', '..');
const PROJECTS = join(HOME, '.claude', 'projects');
const slug = (path) => path.replace(/[^a-zA-Z0-9]/g, '-'); // how Claude Code names project folders

const SOURCES = {
  files: [join(PROJECTS, slug(HOME), '3d1f9bf7-9a59-4298-90aa-e3ab5f7472d0.jsonl')],
  dirs: [join(PROJECTS, slug(join(HOME, 'Documents/GitHub/knuckle-dragger')))], // top level *.jsonl only
};
const OUT = join(REPO, 'docs', 'prompt-log');
const JAM_START = '2027-01-01T06:00:00.000Z';
const ZONE = 'America/Chicago';

// ---- Reading ---------------------------------------------------------------
const skipped = {};
const skip = (reason) => { skipped[reason] = (skipped[reason] ?? 0) + 1; return null; };

// Claude Code marks who wrote a prompt in origin.kind. A prompt sent while Claude is idle is a
// "user" record. One typed while Claude is working is a "queued_command" attachment instead.
function readRecord(d) {
  let content, origin, source, time;
  if (d.type === 'user') {
    ({ origin, promptSource: source } = d);
    content = d.message?.content;
    time = d.sentAtMs ? new Date(d.sentAtMs).toISOString() : d.timestamp;
  } else if (d.type === 'attachment' && d.attachment?.type === 'queued_command') {
    ({ origin, prompt: content } = d.attachment);
    time = d.attachment.timestamp ?? d.timestamp;
  } else return null;

  const blocks = typeof content === 'string' ? [{ type: 'text', text: content }] : (content ?? []);
  if (blocks.some((b) => b.type === 'tool_result')) return null;
  let text = blocks.filter((b) => b.type === 'text').map((b) => b.text).join('\n');

  if (d.isMeta || d.isSidechain || d.isCompactSummary) return skip('meta, subagent or summary');
  // Machine text is judged on the record as written, before any rewriting.
  const MACHINE = /<agent-message|<cross-session-message|<task-notification|<local-command-|<bash-(input|stdout)|Another Claude session sent a message/;
  if (MACHINE.test(text)) return skip('machine text');
  if (origin?.kind && origin.kind !== 'human') return skip(`origin: ${origin.kind}`);
  const command = text.match(/^\s*(?:<command-message>[^<]*<\/command-message>\s*)?<command-name>\s*([^<]+?)\s*<\/command-name>/);
  if (command) {
    const args = text.match(/<command-args>([\s\S]*?)<\/command-args>/)?.[1].trim();
    text = args ? `${command[1]} ${args}` : command[1];
  } else if (origin?.kind !== 'human') {
    return skip(`origin: ${origin?.kind ?? 'not marked'}`);
  }
  if (source === 'sdk' || source === 'suggestion_accepted') return skip(`not typed: ${source}`);

  text = text
    .replace(/<system-reminder\b[^>]*>[\s\S]*?<\/system-reminder\b[^>]*>/g, '')
    .replace(/<pasted_content\b[^>]*>[\s\S]*?<\/pasted_content\b[^>]*>/g, '[pasted text]')
    .replace(/\[Image #\d+\]/g, '[screenshot]')
    .trim();
  if (!text && blocks.some((b) => b.type === 'image')) text = '[screenshot]';
  if (!text) return skip('empty');
  // Second net, in case a future version of Claude Code marks one of these as human.
  if (/<agent-message|<cross-session-message|<task-notification|<local-command-|<bash-(input|stdout)|Another Claude session sent a message/.test(text)
    || /^(Scheduled by \w+ on |This session is being continued from a previous conversation)/.test(text)) {
    return skip('machine text marked human');
  }
  return { time, session: (d.sessionId ?? '').slice(0, 8), text };
}

async function readSources() {
  const files = [...SOURCES.files];
  for (const dir of SOURCES.dirs) {
    if (!existsSync(dir)) { console.log(`Folder not there yet, skipped: ${dir}`); continue; }
    files.push(...readdirSync(dir).filter((f) => f.endsWith('.jsonl')).map((f) => join(dir, f)));
  }
  const seen = new Map();
  for (const file of new Set(files)) {
    if (!existsSync(file)) throw new Error(`Transcript is missing: ${file}. Stopped so its prompts do not vanish from the log.`);
    for await (const line of createInterface({ input: createReadStream(file), crlfDelay: Infinity })) {
      if (!line.trim()) continue;
      let record;
      try { record = JSON.parse(line); } catch { skip('line that is not valid JSON'); continue; }
      const prompt = readRecord(record);
      if (!prompt) continue;
      const key = `${prompt.time}\n${prompt.text}`;
      if (seen.has(key)) skip('duplicate'); else seen.set(key, prompt);
    }
  }
  return [...seen.values()].sort((a, b) => a.time.localeCompare(b.time));
}

// ---- Redaction -------------------------------------------------------------
const readJson = (name, fallback) => {
  const path = join(HERE, name);
  if (!existsSync(path)) return fallback;
  try { return JSON.parse(readFileSync(path, 'utf8')); } catch (e) { throw new Error(`${name}: ${e.message}`); }
};
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const R = '[redacted]';
// Fails closed: with no list of private strings, nothing is exported.
const customRaw = readJson('redactions.json', null);
if (customRaw === null) throw new Error('redactions.json is missing. Create it with {"literals": [], "patterns": []} so the export never runs without it.');
for (const k of Object.keys(customRaw)) if (!['literals', 'patterns'].includes(k)) throw new Error(`redactions.json: unknown key ${k}`);
const custom = { literals: [], patterns: [], ...customRaw };
if (!Array.isArray(custom.literals) || !Array.isArray(custom.patterns)) throw new Error('redactions.json: literals and patterns must be lists');
console.log(`Private strings loaded: ${custom.literals.length} literal, ${custom.patterns.length} pattern.`);

const RULES = [
  // His own list runs first, so a literal still matches text the built in rules would change.
  ...custom.literals.filter(Boolean).map((s) => [new RegExp(escapeRegex(s), 'gi'), R]),
  ...custom.patterns.filter(Boolean).map((s) => [new RegExp(s, 'gi'), R]),
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g, R],
  [/(\b[a-z][a-z0-9+.-]*:\/\/)[^\s]*@/gi, `$1${R}@`],
  [/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email]'],
  [new RegExp(`${escapeRegex(HOME)}(?![\\w-])`, 'g'), '~'],
  [new RegExp(`${escapeRegex(slug(HOME))}(?![a-z0-9])`, 'g'), '~'],
  [/\b(Bearer|Basic)\s+[\w.~+\/=-]{12,}/g, `$1 ${R}`],
  [/\b(sk|pk|rk|ghp|gho|ghu|ghs|ghr|github_pat|glpat|xox[a-z]|npm|hf|whsec)[-_][\w-]{10,}/g, R],
  [/\b(AKIA|ASIA)[A-Z0-9]{16}\b|\bAIza[\w-]{30,}|\beyJ[\w-]+\.[\w-]+(\.[\w-]+)?/g, R],
  // "password: x", "password is x", "API_KEY=x", "?token=x"
  [/((?:password|passwd|passcode|passphrase|pwd)["']?\s*(?:is|=|:)\s*)(?!\[redacted\]).+/gi, `$1${R}`],
  [/((?:api[ _-]?key|secret|token|access[ _-]?key|private[ _-]?key)["']?\s*[=:]\s*)(?!\[redacted\])[^\s&]+/gi, `$1${R}`],
  [/((?:api[ _-]?key|secret|token|access[ _-]?key|private[ _-]?key)\s+is\s+)\S+/gi, `$1${R}`],
  [/\b[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\b|\b[0-9a-f]{32,}\b/gi, R],
  // Any other long run that mixes upper case, lower case and digits
  [/(?<![\w-])(?=[\w-]*[a-z])(?=[\w-]*[A-Z])(?=[\w-]*\d)[\w-]{24,}/g, R],
];

function redact(text) {
  return RULES.reduce((t, [pattern, replacement]) => t.replace(pattern, replacement), text);
}

// ---- Page ------------------------------------------------------------------
const escapeHtml = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const format = (options) => {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: ZONE, ...options });
  return (iso) => f.format(new Date(iso));
};
const dayLabel = format({ weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
const timeLabel = format({ hour: 'numeric', minute: '2-digit', second: '2-digit' });
const plural = (n) => `${n.toLocaleString('en-US')} ${n === 1 ? 'prompt' : 'prompts'}`;

function renderList(prompts) {
  const marker = '<p class="start" id="jam-start">Jam start: January 1, 2027 at midnight Central</p>';
  const days = Map.groupBy(prompts, (p) => dayLabel(p.time));
  let marked = false;
  let html = '';
  for (const [day, items] of days) {
    if (!marked && items[0].time >= JAM_START) { html += marker; marked = true; }
    html += `<section><h2>${day} <small>${plural(items.length)}</small></h2><ol>`;
    for (const p of items) {
      html += `<li id="p${p.id}"><a href="#p${p.id}"><time datetime="${p.time}">${timeLabel(p.time)}</time></a>`
        + `<div class="text" dir="auto">${escapeHtml(p.text)}</div></li>\n`;
    }
    html += '</ol></section>\n';
  }
  return marked ? html : `${html}${marker}<p class="none">No prompts logged since the start yet.</p>`;
}

// ---- Main ------------------------------------------------------------------
const raw = await readSources();
let redactedCount = 0;
const all = raw.map(({ time, session, text }) => {
  const clean = redact(text);
  if (clean !== text) redactedCount++;
  // The id comes from the cleaned text, so a published id can never be used to check a guess at a secret.
  const id = createHash('sha256').update(`${time}\n${clean}`).digest('hex').slice(0, 12);
  return { id, time, session, text: clean };
});

const exclude = new Set(readJson('exclude.json', []));
const unknown = [...exclude].filter((id) => !all.some((p) => p.id === id));
if (unknown.length) {
  throw new Error(`exclude.json lists ids that match no prompt: ${unknown.join(', ')}. Nothing was written. `
    + 'A new redaction changes the id of any prompt it touches. Find the new id, or remove the old one.');
}
const prompts = all.filter((p) => !exclude.has(p.id));
if (!prompts.length) throw new Error('No prompts found. Nothing was written.');

const since = prompts.filter((p) => p.time >= JAM_START).length;
const values = {
  WHICH: exclude.size ? 'These are the prompts' : 'This is every prompt', // stays true once any are dropped
  TOTAL: prompts.length.toLocaleString('en-US'),
  SINCE: since.toLocaleString('en-US'),
  BEFORE: (prompts.length - since).toLocaleString('en-US'),
  LIST: renderList(prompts),
  DATA: JSON.stringify({ jamStart: JAM_START, zone: ZONE, prompts: prompts.map((p) => [p.id, p.time]) }),
};
const html = readFileSync(join(HERE, 'template.html'), 'utf8').replace(/\{\{([A-Z]+)\}\}/g, (_, k) => values[k]);

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'prompts.json'), `${JSON.stringify(prompts, null, 2)}\n`);
writeFileSync(join(OUT, 'index.html'), html);

console.log(`Prompts: ${prompts.length} (${prompts.length - since} before the jam start, ${since} since)`);
console.log(`First: ${prompts[0].time}  Last: ${prompts.at(-1).time}`);
console.log(`Changed by redaction: ${redactedCount}. Dropped by exclude.json: ${exclude.size}.`);
console.log('Skipped records:', skipped);
console.log(`Wrote ${basename(OUT)}/prompts.json and ${basename(OUT)}/index.html`);
