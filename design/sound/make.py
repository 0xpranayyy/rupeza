"""Makes Rupeza's sounds from scratch. Usage: python3 make.py <output folder>. Needs numpy."""
import sys, wave
import numpy as np

RATE = 44100


def strike(freq, length, at=0.0, level=1.0, bright=1.0):
    """A soft mallet on glass: a warm body with quick, quiet upper partials."""
    t = np.arange(int(RATE * length)) / RATE
    partials = [(1, 1, 5.5), (2.0, 0.22 * bright, 9), (2.76, 0.16 * bright, 14), (5.4, 0.05 * bright, 26)]
    tone = sum(a * np.sin(2 * np.pi * freq * m * t) * np.exp(-t * d) for m, a, d in partials)
    tone *= 1 - np.exp(-t * 900)
    return at, tone * level


def air(length, level):
    """A breath of filtered noise that rises and leaves."""
    n = int(RATE * length)
    noise = np.random.default_rng(7).standard_normal(n)
    out, low, band = np.zeros(n), 0.0, 0.0
    for i in range(n):
        f = 2 * np.sin(np.pi * (500 + 2600 * i / n) / RATE)
        low += f * band
        band += f * (noise[i] - low - 0.7 * band)
        out[i] = band
    return 0.0, out / np.abs(out).max() * np.sin(np.pi * np.linspace(0, 1, n)) ** 2 * level


def room(x):
    """A little space, so nothing sounds like a computer beep."""
    y = np.concatenate([x, np.zeros(int(RATE * 0.25))])
    for ms, gain in ((23, 0.16), (37, 0.12), (61, 0.08), (97, 0.05)):
        d = int(RATE * ms / 1000)
        y[d:] += gain * y[:-d].copy()
    return y


def save(folder, name, parts, peak):
    size = max(int(at * RATE) + len(x) for at, x in parts)
    mix = np.zeros(size)
    for at, x in parts:
        start = int(at * RATE)
        mix[start : start + len(x)] += x
    mix = room(mix)
    fade = int(RATE * 0.06)
    mix[-fade:] *= np.linspace(1, 0, fade)
    mix = mix / np.abs(mix).max() * peak
    with wave.open(f'{folder}/{name}.wav', 'wb') as f:
        f.setnchannels(1), f.setsampwidth(2), f.setframerate(RATE)
        f.writeframes((mix * 32767).astype('<i2').tobytes())


if __name__ == '__main__':
    out = sys.argv[1]
    save(out, 'paid', [strike(659.26, 0.7, 0, 0.75), strike(987.77, 1.0, 0.11), strike(1975.5, 0.5, 0.11, 0.12)], 0.55)
    save(out, 'sent', [air(0.34, 0.5), strike(220, 0.2, 0, 0.35, 0.3)], 0.28)
    save(out, 'waiting', [strike(493.88, 0.6, 0, 1, 0.5)], 0.32)
    save(out, 'failed', [strike(329.63, 0.4, 0, 0.9, 0.35), strike(246.94, 0.6, 0.15, 1, 0.35)], 0.4)
    save(out, 'scanned', [strike(880, 0.14, 0, 1, 0.6)], 0.3)
