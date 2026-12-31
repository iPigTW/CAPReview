"""Generate the app's original Duolingo-style answer sound effects.

The three short WAV files are synthesized procedurally (no third-party audio)
so the APK stays small and the project remains self-contained:
  * correct.wav - bright ascending C6-E6-G6 mallet/bell arpeggio ("ta-da-ding")
  * wrong.wav   - soft descending two-note muted blip with a gentle low thump
  * tap.wav     - tiny rounded pop for simulated-mode option taps

Run from the repository root:
    python tools/make_answer_sounds.py
"""
from __future__ import annotations

import math
import random
import struct
import wave
from pathlib import Path

SAMPLE_RATE = 44100
OUT_DIR = Path(__file__).resolve().parent.parent / "mobile" / "assets" / "sounds"
TAU = math.pi * 2


def add_mallet_note(
    buf: list[float],
    start: float,
    freq: float,
    duration: float,
    amp: float,
    *,
    decay: float = 8.0,
    shimmer: float = 0.5,
    click: float = 0.03,
    rng: random.Random | None = None,
) -> None:
    """Add a bright bell/marimba-like pluck with a soft mallet transient."""
    n0 = int(round(start * SAMPLE_RATE))
    count = min(len(buf) - n0, int(round(duration * SAMPLE_RATE)))
    if count <= 0:
        return
    local_rng = rng or random.Random(1234)
    partials = (
        (1.0, 1.0, 1.0),          # fundamental
        (2.0, 0.32, 1.55),        # octave
        (3.0, 0.15, 2.25),        # fifth above octave
        (4.02, 0.07, 3.1),        # bright shimmer
        (6.03, 0.035, 4.2),       # sparkle
    )
    attack = 0.0025
    for i in range(count):
        t = i / SAMPLE_RATE
        if t < attack:
            env_attack = t / attack
        else:
            env_attack = 1.0
        body = 0.72 * math.exp(-t * decay) + 0.28 * math.exp(-t * decay * 0.42)
        env = env_attack * body
        # Fade the last few milliseconds so no note ever ends with a click.
        remaining = (count - i) / SAMPLE_RATE
        if remaining < 0.006:
            env *= remaining / 0.006
        phase = TAU * freq * t
        value = 0.0
        for ratio, level, faster in partials:
            # Slight detune between the two sides creates a gentle shimmer.
            value += level * math.sin(phase * ratio) * math.exp(-t * decay * (faster - 1.0))
        if shimmer:
            value += (
                shimmer
                * 0.16
                * math.sin(phase * 1.003 + 0.4)
                * math.exp(-t * decay * 0.8)
            )
        sample = amp * env * value
        if click and t < 0.008:
            sample += amp * click * local_rng.uniform(-1.0, 1.0) * math.exp(-t * 850.0)
        buf[n0 + i] += sample


def add_soft_blip(
    buf: list[float],
    start: float,
    freq: float,
    duration: float,
    amp: float,
    *,
    bend_to: float | None = None,
    decay: float = 11.0,
) -> None:
    """Add a mellow rounded tone (sine + soft triangle harmonics)."""
    n0 = int(round(start * SAMPLE_RATE))
    count = min(len(buf) - n0, int(round(duration * SAMPLE_RATE)))
    if count <= 0:
        return
    attack = 0.006
    phase = 0.0
    for i in range(count):
        t = i / SAMPLE_RATE
        f = freq
        if bend_to is not None:
            progress = min(1.0, t / duration)
            # Ease into the lower pitch so it feels like a soft "bwomp".
            f = freq + (bend_to - freq) * (1.0 - (1.0 - progress) ** 2)
        phase += TAU * f / SAMPLE_RATE
        env_attack = min(1.0, t / attack)
        env = env_attack * (0.78 * math.exp(-t * decay) + 0.22 * math.exp(-t * decay * 0.45))
        remaining = (count - i) / SAMPLE_RATE
        if remaining < 0.012:
            env *= remaining / 0.012
        # Soft triangle-like odd harmonics, rolled off quickly.
        value = (
            math.sin(phase)
            + 0.22 * math.sin(phase * 3.0)
            + 0.07 * math.sin(phase * 5.0)
            + 0.12 * math.sin(phase * 2.0)
        )
        buf[n0 + i] += amp * env * value


def add_thump(buf: list[float], start: float, amp: float) -> None:
    """Add a short low-frequency body under the wrong-answer sound."""
    n0 = int(round(start * SAMPLE_RATE))
    count = min(len(buf) - n0, int(round(0.16 * SAMPLE_RATE)))
    phase = 0.0
    for i in range(count):
        t = i / SAMPLE_RATE
        f = 92.0 * math.exp(-t * 7.0) + 58.0
        phase += TAU * f / SAMPLE_RATE
        env = math.exp(-t * 26.0)
        remaining = (count - i) / SAMPLE_RATE
        if remaining < 0.01:
            env *= remaining / 0.01
        buf[n0 + i] += amp * env * math.sin(phase)


def add_tap_pop(buf: list[float]) -> None:
    duration = 0.085
    count = int(round(duration * SAMPLE_RATE))
    rng = random.Random(2026)
    phase = 0.0
    for i in range(count):
        t = i / SAMPLE_RATE
        progress = t / duration
        freq = 760.0 * (1.0 - progress) ** 1.7 + 330.0
        phase += TAU * freq / SAMPLE_RATE
        attack = min(1.0, t / 0.0025)
        env = attack * math.exp(-t * 46.0)
        remaining = duration - t
        if remaining < 0.008:
            env *= max(0.0, remaining / 0.008)
        value = math.sin(phase) + 0.18 * math.sin(phase * 2.0)
        if t < 0.004:
            value += 0.35 * rng.uniform(-1.0, 1.0) * math.exp(-t * 900.0)
        buf[i] += env * value


def write_wav(path: Path, samples: list[float], peak: float) -> None:
    max_abs = max(abs(v) for v in samples) or 1.0
    scale = peak / max_abs
    frames = bytearray()
    for value in samples:
        # Soft clip just in case of transient overshoot, then quantize.
        v = max(-1.0, min(1.0, value * scale))
        frames += struct.pack("<h", int(round(v * 32767)))
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SAMPLE_RATE)
        w.writeframes(bytes(frames))


def rms(samples: list[float]) -> float:
    if not samples:
        return 0.0
    return math.sqrt(sum(v * v for v in samples) / len(samples))


def make_correct() -> list[float]:
    samples = [0.0] * int(round(0.58 * SAMPLE_RATE))
    rng = random.Random(7)
    # Bright ascending C-major arpeggio: C6 -> E6 -> G6, quick and cheerful.
    notes = (
        (0.000, 1046.50, 0.38, 0.70, 8.8, 0.055),
        (0.060, 1318.51, 0.40, 0.78, 8.4, 0.050),
        (0.120, 1567.98, 0.46, 0.96, 7.4, 0.060),
    )
    for start, freq, duration, amp, decay, click in notes:
        add_mallet_note(
            samples,
            start,
            freq,
            duration,
            amp,
            decay=decay,
            shimmer=0.6,
            click=click,
            rng=rng,
        )
    # Tiny high sparkle to give the final note a Duolingo-like glossy finish.
    add_mallet_note(
        samples,
        0.185,
        2093.00,
        0.28,
        0.16,
        decay=13.5,
        shimmer=0.35,
        click=0.0,
        rng=rng,
    )
    return samples


def make_wrong() -> list[float]:
    samples = [0.0] * int(round(0.46 * SAMPLE_RATE))
    # Soft descending major third with a muted “bwomp” bend and low thump.
    add_soft_blip(samples, 0.000, 207.65, 0.25, 0.72, bend_to=185.0, decay=12.5)
    add_soft_blip(samples, 0.105, 164.81, 0.32, 0.86, bend_to=138.0, decay=10.2)
    add_thump(samples, 0.000, 0.22)
    add_thump(samples, 0.105, 0.18)
    return samples


def make_tap() -> list[float]:
    samples = [0.0] * int(round(0.09 * SAMPLE_RATE))
    add_tap_pop(samples)
    return samples


def main() -> None:
    outputs = (
        ("correct.wav", make_correct(), 0.88),
        ("wrong.wav", make_wrong(), 0.64),
        ("tap.wav", make_tap(), 0.42),
    )
    for name, samples, peak in outputs:
        path = OUT_DIR / name
        write_wav(path, samples, peak)
        duration = len(samples) / SAMPLE_RATE
        print(
            f"{path.name}: {path.stat().st_size} bytes, {duration:.3f}s, "
            f"peak={peak:.2f}, rms={rms(samples) / max(abs(v) for v in samples):.3f}"
        )


if __name__ == "__main__":
    main()
