"""Make the listening page's clips: each chosen take raw, then through the chain."""
import json, re, subprocess, sys
from pathlib import Path
import numpy as np
import soundfile as sf
import soxr
sys.path.insert(0, str(Path(__file__).parent))
import chain

TAKES = Path(sys.argv[1])
OUT = Path(__file__).parents[2] / "assets/voice/audition"
PICKS = [  # rider, mood, take, effort, mood label, words, words to bleep
    ("vadim", "gate", 2, 0.15, "Quiet threat", "We race. After... we discuss what you owe me.", []),
    ("vadim", "mutter", 2, 0.05, "Muttering", "Ugh. Snow in my shoes. Italian shoes.", []),
    ("vadim", "rage", 4, 0.9, "Rage", "You hit me? YOU HIT ME?! I will bury you in this mountain!", []),
    ("serenity", "calm", 1, 0.1, "Smug calm", "I forgive you... for what I am about to do.", []),
    ("serenity", "snap", 1, 1.0, "Snaps", "Get OUT of my way, you stupid [BLEEP] WALNUT! I am AT PEACE!", ["freaking"]),
    ("serenity", "panic", 3, 0.95, "Panic", "No no no no no! Breathe! Breathe! AAAAH!", []),
    ("mabel", "phone", 1, 0.25, "Sweet lie", "Yes dear, I am at bingo. Have to go!", []),
    ("mabel", "whoop", 1, 0.8, "Whooping", "Woo hoo! Ha ha ha! Top THAT, sonny!", []),
    ("mabel", "scold", 3, 0.75, "Shouting while passing", "In my day we did this on a barn door! Ha! Move it!", []),
]


def spans(x, words):
    if not words:
        return []
    from faster_whisper import WhisperModel
    segs, _ = WhisperModel("small.en", device="cpu", compute_type="int8").transcribe(soxr.resample(x, chain.RATE, 16000), word_timestamps=True)
    found = [(w.start - 0.03, w.end + 0.05) for s in segs for w in s.words if re.sub(r"\W", "", w.word.lower()) in words]
    assert len(found) == len(words), f"bleep words not found: {found}"
    return found


def save(x, name):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", "48000", "-ac", "1", "-i", "-", "-c:a", "libopus", "-b:a", "96k", str(OUT / name)],
                   input=x.astype(np.float32).tobytes(), check=True)


OUT.mkdir(parents=True, exist_ok=True)
rows = []
for rider, mood, n, effort, label, text, hide in PICKS:
    src = TAKES / f"ref_{rider}_{mood}_{n}.wav"
    x, rate = sf.read(src, dtype="float32")
    assert rate == chain.RATE
    cover = spans(x, hide)
    done = chain.finish(x, rate, rider, effort, cover, air=0.18)
    raw = chain.level(x, -20 + 5 * effort)  # same loudness, so louder does not just sound better
    save(raw, f"{rider}-{mood}-raw.ogg")
    save(done, f"{rider}-{mood}.ogg")
    rows.append(dict(rider=rider, mood=mood, label=label, text=text, rawHasWord=bool(hide)))
    print(f"{rider:9}{mood:8}{len(done) / 48000:5.1f}s peak {20 * np.log10(np.abs(done).max()):.1f} dB  clipped {(np.abs(done) > 0.99).sum()}  bleeped {cover}")
(OUT / "list.json").write_text(json.dumps(rows, indent=1) + "\n")
