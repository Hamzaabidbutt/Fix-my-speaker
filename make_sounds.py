"""Render the site's speaker cleaning sounds to MP3 files in static/audio/.

The patterns match the dust cleaner in static/js/app.js (sched "dust"):
low sweep 100-300-100 Hz over 6 s, then an exponential rise 2-10 kHz over 6 s.
Needs: numpy, lameenc (pip install lameenc).
"""
import os, wave, numpy as np, lameenc

SR = 44100
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "static", "audio")

def low_sweep(n):            # 6 s: 100 -> 300 -> 100 Hz, linear
    t = np.arange(n) / SR
    return np.where(t < 3, 100 + 200 * t / 3, 300 - 200 * (t - 3) / 3)

def high_sweep(n):           # 6 s: 2 kHz -> 10 kHz, exponential over 5.9 s
    t = np.minimum(np.arange(n) / SR, 5.9)
    return 2000 * (5.0 ** (t / 5.9))

def render(freq, gain, fade=0.03):
    phase = 2 * np.pi * np.cumsum(freq) / SR
    y = np.sin(phase) * gain
    k = int(fade * SR)
    ramp = np.linspace(0, 1, k)
    y[:k] *= ramp; y[-k:] *= ramp[::-1]
    return y

def seq(parts, cycles):
    n6 = 6 * SR
    one = np.concatenate([p(n6) for p in parts])
    return np.tile(one, cycles)

def tone(hz, secs, sr, gain=0.35, fade=0.1):
    t = np.arange(int(secs * sr)) / sr
    y = np.sin(2 * np.pi * hz * t) * gain
    k = int(fade * sr); r = np.linspace(0, 1, k)
    y[:k] *= r; y[-k:] *= r[::-1]
    return y

def wav(name, y, sr):
    os.makedirs(OUT, exist_ok=True)
    with wave.open(os.path.join(OUT, name), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes((np.clip(y, -1, 1) * 32767).astype("<i2").tobytes())
    print(name, round(len(y) / sr, 1), "s", sr, "Hz", os.path.getsize(os.path.join(OUT, name)) // 1024, "KB")

def mp3(name, y, kbps=128):
    enc = lameenc.Encoder()
    enc.set_bit_rate(kbps); enc.set_in_sample_rate(SR); enc.set_channels(1); enc.set_quality(2)
    pcm = (np.clip(y, -1, 1) * 32767).astype("<i2").tobytes()
    data = enc.encode(pcm) + enc.flush()
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, name), "wb") as f:
        f.write(data)
    print(name, round(len(y) / SR, 1), "s", len(data) // 1024, "KB")

if __name__ == "__main__":
    mp3("fix-my-speaker-dust-cleaning-sound.mp3", render(seq([low_sweep, high_sweep], 5), 0.89))   # 60 s
    mp3("speaker-dust-low-sweep.mp3", render(seq([low_sweep], 5), 0.89))                          # 30 s
    mp3("speaker-dust-high-sweep.mp3", render(seq([high_sweep], 5), 0.7))                         # 30 s
    mp3("call-speaker-cleaning-sound.mp3", render(seq([low_sweep, high_sweep], 3), 0.3))          # 36 s, gentle level
    # single high tones (moderate level, 0.1 s fades)
    mp3("5000-hz-tone.mp3", tone(5000, 30, SR))
    mp3("10000-hz-tone.mp3", tone(10000, 30, SR))
    wav("20000-hz-tone.wav", tone(20000, 15, 48000), 48000)   # WAV: lossy formats cut 20 kHz
    wav("30000-hz-tone.wav", tone(30000, 10, 96000), 96000)   # needs 96 kHz; above human hearing
