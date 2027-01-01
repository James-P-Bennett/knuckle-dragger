"""The voice engineering chain: raw take in, finished clip out.

Steps, in order: trim, pitch, clean low end, equalize, tame hiss, compress, drive, bleep, outdoors, level.
The game adds distance, direction and the mountain echo live, so `outdoors` is only for listening tests.
"""
import json
import subprocess
import tempfile
from pathlib import Path

import numpy as np
import pyloudnorm
import soundfile as sf

RATE = 48000
RIDERS = json.loads((Path(__file__).parent / "riders.json").read_text())


def _ffmpeg(x: np.ndarray, filters: str) -> np.ndarray:
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-", "-af", filters, "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-"],
        input=x.astype(np.float32).tobytes(), capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).copy()


def trim(x: np.ndarray, floor_db: float = -42, keep: float = 0.04) -> np.ndarray:
    """Cut silence off both ends, leaving a breath of room, with short fades so nothing clicks."""
    hop = 240
    e = np.array([np.sqrt(np.mean(x[i:i + hop] ** 2)) for i in range(0, len(x) - hop, hop)])
    loud = np.where(e > e.max() * 10 ** (floor_db / 20))[0]
    a = max(0, loud[0] * hop - int(keep * RATE))
    b = min(len(x), (loud[-1] + 1) * hop + int(keep * 3 * RATE))
    y = x[a:b].copy()
    n = int(0.008 * RATE)
    m = min(len(y) // 2, int(0.05 * RATE))
    y[:n] *= np.linspace(0, 1, n)
    y[-m:] *= np.linspace(1, 0, m)
    return y


def pitch(x: np.ndarray, semitones: float, formants: bool) -> np.ndarray:
    """Shift pitch. Moving the formants too makes the whole body bigger, not just the note lower."""
    if not semitones:
        return x
    with tempfile.TemporaryDirectory() as d:
        sf.write(f"{d}/a.wav", x, RATE, subtype="FLOAT")
        cmd = ["rubberband", "-q", "-3", "-p", str(semitones)] + ([] if formants else ["-F"]) + [f"{d}/a.wav", f"{d}/b.wav"]
        subprocess.run(cmd, check=True, capture_output=True)
        return sf.read(f"{d}/b.wav", dtype="float32")[0]


def bleep(x: np.ndarray, spans: list[tuple[float, float]], level: float = 0.16) -> np.ndarray:
    """A long broadcast tone over each span, in seconds. The voice is fully gone under it."""
    y = x.copy()
    f = int(0.004 * RATE)
    for a, b in spans:
        i, j = int(a * RATE), min(len(y), int(b * RATE))
        n = j - i
        env = np.ones(n)
        env[:f] = np.linspace(0, 1, f)
        env[-f:] = np.linspace(1, 0, f)
        y[i:j] = y[i:j] * (1 - env) + level * np.sin(2 * np.pi * 1000 * np.arange(n) / RATE) * env
    return y


def outdoors(x: np.ndarray, amount: float) -> np.ndarray:
    """Open air: no room, only a few dull slaps coming back off the slopes."""
    if amount <= 0:
        return x
    y = np.concatenate([x, np.zeros(int(1.2 * RATE), np.float32)])
    wet = np.zeros_like(y)
    for t, g in ((0.021, 0.30), (0.29, 0.34), (0.47, 0.20), (0.83, 0.10)):
        n = int(t * RATE)
        wet[n:] += g * y[:-n]
    return y + amount * _ffmpeg(wet, "highpass=f=250,lowpass=f=1800,lowpass=f=2600")[:len(y)]


def level(x: np.ndarray, lufs: float, peak_db: float = -1.5) -> np.ndarray:
    pad = np.concatenate([x, np.zeros(max(0, RATE // 2 - len(x)), np.float32)])
    y = x * 10 ** ((lufs - pyloudnorm.Meter(RATE).integrated_loudness(pad)) / 20)
    top = 10 ** (peak_db / 20)
    return _ffmpeg(y, f"alimiter=limit={top}:attack=2:release=60:level=0:latency=1")


def finish(x: np.ndarray, rate: int, rider: str, effort: float, spans=(), air: float = 0.0) -> np.ndarray:
    """effort: 0 is a mutter, 1 is a full scream. Louder lines get less low end and more squeeze."""
    c = RIDERS[rider]["chain"]
    if rate != RATE:
        import soxr
        x = soxr.resample(x, rate, RATE)
    x = pitch(x.astype(np.float32), c.get("semitones", 0), c.get("formants", False))
    eq = ",".join([
        f"highpass=f={c['highpass'] + 50 * effort:.0f}",
        f"equalizer=f={c['mud']}:t=q:w=1.1:g=-3",
        f"equalizer=f={c['presence']}:t=q:w=0.9:g={2.5 - 2.0 * effort:.1f}",
        f"equalizer=f=3200:t=q:w=1.4:g={-2.5 * effort:.1f}",  # the harsh part of a scream
        "deesser=i=0.25:m=0.4:f=0.5",
        # Slow squeeze for an even performance, then a quick one for the peaks.
        f"acompressor=threshold=-24dB:ratio={2 + effort:.1f}:attack=12:release=140:knee=6:makeup=1",
        "acompressor=threshold=-12dB:ratio=4:attack=2:release=60:knee=3:makeup=1",
    ])
    x = x / (np.abs(x).max() + 1e-9) * 0.5
    x = _ffmpeg(x, eq)
    drive = 1 + c.get("drive", 0.5) * (0.5 + effort)
    top = np.abs(x).max() + 1e-9
    x = np.tanh(x / top * drive) / np.tanh(drive) * 0.5
    if scarf := c.get("scarf", 0):  # cloth over the mouth, blended so the words stay clear
        x = (1 - scarf) * x + scarf * _ffmpeg(x, "lowpass=f=2400,equalizer=f=700:t=q:w=1:g=3")[:len(x)]
    x = bleep(x, list(spans))
    x = trim(x)
    x = outdoors(x, air)
    return level(x, -20 + 5 * effort)


def save(x: np.ndarray, path, kbps: int = 64) -> None:
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-",
                    "-c:a", "libopus", "-b:a", f"{kbps}k", str(path)], input=x.astype(np.float32).tobytes(), check=True)
