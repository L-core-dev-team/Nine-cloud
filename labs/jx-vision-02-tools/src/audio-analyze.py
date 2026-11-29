import os, wave, numpy as np, sys
from PIL import Image

BASE = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
src = os.path.join(BASE, 'out', 'audio', 'jx-soundscape-24s.wav')
w = wave.open(src, 'rb')
n = w.getnframes(); sr = w.getframerate(); ch = w.getnchannels()
raw = np.frombuffer(w.readframes(n), dtype=np.int16).astype(np.float32) / 32768.0
x = raw.reshape(-1, ch).mean(axis=1)

# ---- STFT ----
nfft, hop = 2048, 512
win = np.hanning(nfft).astype(np.float32)
frames = 1 + (len(x) - nfft) // hop
S = np.empty((nfft // 2 + 1, frames), dtype=np.float32)
for i in range(frames):
    seg = x[i*hop:i*hop+nfft] * win
    S[:, i] = np.abs(np.fft.rfft(seg))
S = 20 * np.log10(S + 1e-7)
S = np.clip((S - S.max() + 72) / 72, 0, 1) ** 0.85

# log-frequency remap 40 Hz .. 12 kHz -> 360 px
H, W = 360, 1200
freqs = np.fft.rfftfreq(nfft, 1/sr)
flog = np.geomspace(40, 12000, H)[::-1]
idx = np.searchsorted(freqs, flog)
img = S[np.clip(idx, 0, len(freqs)-1), :]
img = np.array(Image.fromarray((img*255).astype(np.uint8)).resize((W, H), Image.BILINEAR)) / 255.0

# simple ember colormap
r = np.clip(img*1.35, 0, 1)
g = np.clip(img*0.85 - 0.06, 0, 1)
b = np.clip(img*0.45 + 0.10*(1-img), 0, 1)
rgb = (np.stack([r, g, b], axis=-1) * 255).astype(np.uint8)
Image.fromarray(rgb).save(os.path.join(BASE, 'out', 'audio', 'spectrogram.png'))

# ---- envelope ----
env = np.abs(x).reshape(-1)[:frames*hop].reshape(frames, hop).max(axis=1)
bars = np.interp(np.linspace(0, len(env)-1, W), np.arange(len(env)), env)
h = 120
canvas = np.zeros((h, W), dtype=np.uint8)
for i, v in enumerate(bars):
    ht = int(min(1.0, v*2.2) * (h-4))
    canvas[h-2-ht:h-2, i] = 190
Image.fromarray(canvas).save(os.path.join(BASE, 'out', 'audio', 'envelope.png'))

# ---- measurements ----
def band_energy(f0, t, dur=0.25):
    a = int(t*sr); b = int((t+dur)*sr)
    seg = x[a:b] * np.hanning(b-a)
    sp = np.abs(np.fft.rfft(seg, 16384))
    f = np.fft.rfftfreq(16384, 1/sr)
    m = (f > f0*0.7) & (f < f0*1.4)
    return float(sp[m].max())

print('duration', len(x)/sr, 'peak', float(np.abs(x).max()), 'rms', float(np.sqrt((x**2).mean())))
for t in [4.6, 5.4, 6.2, 6.8]:
    print('t=%.1f  band300=%.5f band600=%.5f band900=%.5f' % (t, band_energy(300,t), band_energy(600,t), band_energy(900,t)))
# spectral centroid over time
cent = []
for i in range(0, frames, 20):
    p = S[:, i]**2
    cent.append((i*hop/sr, float((freqs*p).sum()/max(p.sum(),1e-9))))
print('centroid samples', [(round(t,1), round(c)) for t,c in cent[::6]])


