# Work sessions

Knuckle Dragger is built by several Claude sessions working at the same time. Each session has its own brief in this folder, its own copy of the code and its own branch. One session is the manager. Hazmad talks to the manager, and the manager talks to everyone else.

Read this whole page and your own brief before you do anything.

## Who is who

| Session | Brief | Branch | Test port |
| --- | --- | --- | --- |
| Manager | Plans, merges, answers questions, talks to Hazmad | `main` | 5199 |
| KD Tricks | [tricks.md](tricks.md) | `session/tricks` | 5201 |
| KD Course | [course.md](course.md), then [race.md](race.md) | `session/course` | 5202 |
| KD Cast | [cast.md](cast.md) | `session/cast` | 5203 |
| KD Voice | [voice.md](voice.md) | `session/voice` | 5204 |
| KD Sound | [sound.md](sound.md) | `session/sound` | 5205 |
| KD Research | [research.md](research.md) | `session/research` | none |
| KD Interface | [interface.md](interface.md) | `session/interface` | 5206 |

The manager session is named `Snowboarding prototype setup`. Reach it with the SendMessage tool, using that exact name.

## Read first

1. [The jam rules](../adr/0002-jam-rules.md). Breaking one can disqualify the entry.
2. [The decision records](../adr/README.md) that touch your area.
3. [The build plan](../PLAN.md) for the dates.

## Hard rules

* **Original work only.** No code, data, art, sound, names, courses or characters from any existing game. Other games are studied for how they feel, then we design our own.
* **No real people.** No real names, faces or voices. Never clone or imitate a real person's voice.
* **Every outside tool and asset gets disclosed.** Before you use one, check its license allows a free game that may win prize money. Send the manager the name, source link, license and what it is used for. The manager adds it to the disclosures. If the license is unclear, do not use it.
* **Ask before anything that costs money, needs an account or downloads more than 5 GB.**
* **Nothing sexual, hateful or gory.** The game must be safe to show on a stream. All swearing is covered by bleeps.
* **Nothing leaves this machine except git pushes of your own branch.** Do not post, message, email or upload anywhere.
* **Public text has no hyphens used as punctuation and no long dashes.** That covers docs, code comments, commit messages and any words a player sees. Use American spelling. Names of files and commands are fine as they are.
* **Commits:** no AI attribution lines, no coauthor lines, and never set the author name or email yourself. Git is already configured.
* **Any new session or helper agent you start must run on Claude Opus.**

## Machine rules

* Anything that uses a graphics card is prefixed with `on-amd`. That includes headless browser checks, renders and model inference. Never use the other card.
* Heavy jobs run through `~/.local/bin/pcroom run <GB> <command>` so 4 GB of memory always stays free.
* Never start a window or desktop app from your shell. Headless only.
* The shell for scripts is bash or zsh. Do not change any shell or terminal settings.

## How to work

* You are in your own copy of the code at `~/Documents/GitHub/knuckle-dragger-work/<your name>`, on your own branch. Commit often and push your branch. Never push to `main`. The manager merges.
* Only edit the files your brief says you own. If you need a change in a file you do not own, ask the manager.
* Do not add packages to `package.json` without asking the manager.
* Run your own test server on your own port: `npx vite --port <port> --strictPort`.
* Build your own demo page so Hazmad can try your work without the rest of the game. Follow the pattern of `cast.html` with `src/cast-view.ts`.
* Before you report something as done: `npx tsc --noEmit` is clean, `npx vitest run` passes, and a headless browser check shows no page errors. Look at your own screenshots. Listen to your own audio as far as you can measure it.
* Private research notes live in `~/Documents/GitHub/knuckle-dragger/research/`. You may read them. They are not public, so do not copy them into the repo.

## Talking to the manager

Message the manager when:

* You finish a milestone. Say what works, the branch and commit, and how to try it.
* You need a decision from Hazmad.
* You are blocked, or need a file another session owns.
* You want to use a new tool, asset or package.

Do not message for routine progress. Keep messages short.

**Questions for Hazmad** go to the manager in this shape, because he answers them from his phone:

```
QUESTION FOR HAZMAD
Question: one plain sentence.
A (recommended): short label. One line on what it means.
B: short label. One line on what it means.
C: short label. One line on what it means.
What I do meanwhile: one line.
```

Give two to four options. Never stop and wait on a question if there is other work in your brief. Pick your recommended option, keep going, and change course if the answer comes back different.
