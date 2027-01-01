# Prompt log

Builds a public page that shows every prompt Hazmad typed to Claude Code while making Knuckle Dragger, each with the time it was sent.

## Run it

```
node tools/prompt-log/build.mjs
```

It needs Node 24 and nothing else. It reads the Claude Code transcripts listed in `SOURCES` at the top of `build.mjs` and writes two files:

* `docs/prompt-log/index.html`, the page
* `docs/prompt-log/prompts.json`, the same prompts as data

It never publishes anything. Read the page before you commit it.

## What counts as a prompt

Only text that Claude Code marks as coming from a person. Tool results, summaries, scheduled tasks, accepted suggestions and messages from other agents are left out. Screenshots show as `[screenshot]` and pasted blocks show as `[pasted text]`. The script prints how many records it skipped and why.

## Hide something inside a prompt

Email addresses, the home folder path and anything that looks like a key or password are replaced every time. To hide more, add it to `redactions.json` in this folder:

```
{
  "literals": ["exact words to hide"],
  "patterns": ["a regular expression"]
}
```

Both ignore upper and lower case. Git ignores this file, because the list itself would give away what you are hiding. Create it again if you move to a new machine.

## Drop a whole prompt

Copy its `id` from `prompts.json` into `exclude.json`, then run the script again:

```
["0123456789ab"]
```

The id comes from the time and the text. If a new redaction changes the text, the id changes too. The script stops and writes nothing when an id in `exclude.json` matches no prompt, so a dropped prompt cannot quietly come back.
