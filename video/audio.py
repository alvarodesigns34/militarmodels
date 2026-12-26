# Mezcla: la canción manda; encima, gestos de DJ (filtro, corte de graves, frenazo de cinta, eco) y efectos sintetizados.
# python video/audio.py phantom|raws <canción> <salida.wav> [--fx]   (--fx: solo efectos, sin canción)
import sys, subprocess, numpy as np
from scipy.signal import butter, sosfilt, sosfiltfilt, resample_poly
from pedalboard import Pedalboard, Reverb, Compressor

SR = 48000
rng = np.random.default_rng(7)
T = lambda d: np.arange(int(d * SR)) / SR
db = lambda x: 10 ** (x / 20)
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def bp(x, lo, hi, o=2):
    if lo and hi:
        s = butter(o, [lo, hi], 'band', fs=SR, output='sos')
    elif hi:
        s = butter(o, hi, 'low', fs=SR, output='sos')
    else:
        s = butter(o, lo, 'high', fs=SR, output='sos')
    return sosfilt(s, x, axis=0)


def sweep(x, fc, kind='low', q=0.75):
    """Filtro de estado variable con corte fc(t) muestra a muestra (gesto de DJ)."""
    from numpy import tan, pi
    out = np.empty_like(x)
    B = 64
    ic1 = np.zeros(x.shape[1])
    ic2 = np.zeros(x.shape[1])
    k = 1 / q
    for i in range(0, len(x), 1):
        if i % B == 0:
            g = tan(pi * min(float(fc[i]), SR * 0.45) / SR)
            a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2
        v3 = x[i] - ic2
        v1 = a1 * ic1 + a2 * v3
        v2 = ic2 + a2 * ic1 + a3 * v3
        ic1 = 2 * v1 - ic1
        ic2 = 2 * v2 - ic2
        out[i] = v2 if kind == 'low' else x[i] - k * v1 - v2
    return out


def st(x, pan=0.0):
    """Mono a estéreo con posición −1..1 (constante o por muestra)."""
    a = (np.clip(pan, -1, 1) + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], 1) * 1.2


def wide(n, lo, hi):
    return np.stack([bp(rng.standard_normal(n), lo, hi) for _ in range(2)], 1)


def verb(x, room=0.8, wet=0.5, tail=2.0):
    x = np.concatenate([x, np.zeros((int(tail * SR), 2))])
    return Pedalboard([Reverb(room_size=room, damping=0.45, wet_level=wet, dry_level=1 - wet * 0.5, width=1)])(x.T.astype(np.float32), SR).T


def boom(d=1.8, f0=110, f1=31, drive=2.2):
    t = T(d)
    ph = 2 * np.pi * np.cumsum(f1 + (f0 - f1) * np.exp(-t * 16)) / SR
    x = np.tanh(np.sin(ph) * drive * np.exp(-t * 2.6)) * np.minimum(1, t * 900)
    return st(x * np.minimum(1, (d - t) * 6))


def hit(d=1.4, bright=5000):
    """Impacto de cine: golpe grave, crujido metálico y cola."""
    t = T(d)
    n = wide(len(t), 60, bright) * (np.exp(-t * 26) + 0.12 * np.exp(-t * 4))[:, None]
    m = sum(np.sin(2 * np.pi * f * t + k) * np.exp(-t * (5 + k)) for k, f in enumerate([183, 311, 467, 742, 1130]))
    return verb(boom(d) * 0.9 + n * 0.8 + st(m) * 0.05, 0.85, 0.35)


def whoosh(d=0.5, peak=0.7, lo=250, hi=5200, p0=-0.7, p1=0.7):
    t = T(d)
    u = t / d
    e = np.where(u < peak, (u / peak) ** 2.6, np.maximum(0, 1 - (u - peak) / (1 - peak)) ** 1.8)
    n = rng.standard_normal(len(t))
    x = 0
    for k in range(5):  # el centro de la banda sube y baja
        f = lo * (hi / lo) ** (k / 4)
        x = x + bp(n, f * 0.7, min(f * 1.5, 20000)) * np.exp(-((np.interp(u, [0, peak, 1], [0, 4, 1.4]) - k) ** 2) / 1.2)
    return st(x * e * 1.6, p0 + (p1 - p0) * u)


def jet(d, tp, w=0.35, near=1.0, p0=-0.8, p1=0.8):
    """Pasada de reactor: aullido que cae de tono al cruzar y rugido con crepitación detrás."""
    t = T(d)
    v = (t - tp) / w
    dist = np.sqrt(1 + v * v)
    dop = 1 - 0.23 * v / dist
    amp = 1 / dist**1.5
    front = 1 / (1 + np.exp(v * 3))
    n = rng.standard_normal((len(t), 2))
    roar = bp(n, 45, 900) * 1.4
    cr = np.maximum(0, bp(rng.standard_normal(len(t)), 80, 700) * 3 - 1.1) ** 2  # crepitación
    ph = 2 * np.pi * np.cumsum(2350 * dop) / SR
    wh = (np.sin(ph) + 0.6 * np.sin(ph * 1.503) + 0.4 * np.sin(ph * 2.01)) * bp(rng.standard_normal(len(t)), None, 60) * 9
    hiss = bp(n, 1800, 9000) * 0.5
    b = np.clip(1.2 - front, 0, 1)
    x = (roar * (0.35 + b)[:, None] + st(cr) * b[:, None] * 0.9 + hiss * (0.3 + front)[:, None]) * amp[:, None]
    x += st(wh * front * amp * 0.10)
    pan = p0 + (p1 - p0) * (0.5 + 0.5 * v / dist)
    g = np.stack([np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)], 1) * 1.3
    return np.tanh(x * g * near) * np.minimum(1, np.minimum(t, d - t) * 25)[:, None]


def burner(d=1.6):
    """Encendido de poscombustión: soplido, golpe y rugido sostenido."""
    t = T(d)
    e = sm(0, 0.05, t) * np.exp(-t * 1.1)
    r = wide(len(t), 40, 700) * 1.5 + wide(len(t), 700, 6000) * 0.28
    c = np.maximum(0, bp(rng.standard_normal(len(t)), 60, 500) * 3.2 - 1.2) ** 2
    x = (r + st(c)) * (e * np.minimum(1, (d - t) * 8))[:, None]
    b = boom(d, 85, 38, 1.8)
    return np.tanh(x + b * 0.7)


def thunder(d=2.4):
    t = T(d)
    e = np.exp(-t * 30) * 1.2 + 0.8 * sm(0, 0.05, t) * np.exp(-t * 2.2) * (0.6 + 0.4 * np.sin(t * 23) * np.sin(t * 11 + 1))
    x = wide(len(t), 35, 420) * 1.6 + wide(len(t), 800, 7000) * 0.5 * np.exp(-t * 18)[:, None]
    return verb(np.tanh(x * e[:, None]), 0.9, 0.4) * 0.9


def riser(d=2.0):
    t = T(d)
    u = t / d
    n = rng.standard_normal(len(t))
    x = sum(bp(n, f * 0.8, f * 1.3) * np.exp(-((u * 5 - k) ** 2) / 1.6) for k, f in enumerate([220, 480, 1000, 2100, 4300, 8200]))
    ph = 2 * np.pi * np.cumsum(70 * 2 ** (u * 2.2)) / SR
    return st((x * 1.3 + 0.25 * np.tanh(3 * np.sin(ph))) * u**2.4, 0.5 * np.sin(u * u * 40))


def suck(d=0.6):
    return verb(hit(0.5), 0.9, 0.7, 0.6)[: int(d * SR)][::-1] * sm(0, d, T(d))[:, None]


def tick(f=2600):
    """Chasquido metálico corto para los cortes a negra."""
    t = T(0.22)
    m = sum(np.sin(2 * np.pi * f * r * t) * np.exp(-t * (38 + 20 * k)) for k, r in enumerate([1, 1.47, 2.09, 2.56]))
    return verb(st(m * 0.22 + bp(rng.standard_normal(len(t)), 1500, 9000) * np.exp(-t * 90) * 0.7), 0.5, 0.25, 0.4)


def servo(d=0.5):
    t = T(d)
    ph = 2 * np.pi * np.cumsum(240 + 260 * sm(0, d, t)) / SR
    x = np.sign(np.sin(ph)) * 0.12 + 0.15 * np.sin(ph * 6.02)
    return st(bp(x, 300, 5000) * np.sin(np.pi * t / d) ** 0.5)


def flares(n=12, gap=0.05):
    o = np.zeros((int((n * gap + 1.6) * SR), 2))
    for k in range(n):
        t = T(1.3)
        x = bp(rng.standard_normal(len(t)), 700, 9000) * np.exp(-t * 4.5) * 0.35 + bp(rng.standard_normal(len(t)), 90, 700) * np.exp(-t * 40) * 1.6
        i = int(k * gap * SR)
        o[i : i + len(t)] += st(x, (-1) ** k * 0.7)
    return np.tanh(o)


def beep(n=2):
    t = T(0.05)
    b = np.sin(2 * np.pi * 1650 * t) * np.sin(np.pi * t / 0.05) ** 0.4
    return st(np.concatenate([np.r_[b, np.zeros(int(0.045 * SR))] for _ in range(n)]) * 0.35)


class Mix:
    def __init__(s, d):
        s.d = d
        s.n = int(d * SR)
        s.song = np.zeros((s.n, 2))
        s.fx = np.zeros((s.n + SR * 6, 2))

    def add(s, t, x, g=0.0):
        """Efecto x en el segundo t con ganancia en dB."""
        i = int(t * SR)
        if i < 0:
            x, i = x[-i:], 0
        x = x[: len(s.fx) - i]
        s.fx[i : i + len(x)] += x * db(g)

    def before(s, t, x, g=0.0):
        s.add(t - len(x) / SR, x, g)

    def put(s, t, x, fade=0.006):
        i = int(round(t * SR))
        x = x[: s.n - i].copy()
        k = int(fade * SR)
        r = np.linspace(0, 1, k)[:, None]
        x[:k] *= r
        x[-k:] *= r[::-1]
        s.song[i : i + len(x)] += x

    def duck(s, t, g, rel):
        """Hunde la canción g dB en el golpe t y la suelta en rel segundos."""
        x = np.arange(s.n) / SR - t
        s.song *= db(np.where(x < -0.004, 0, g * np.exp(-np.maximum(x, 0) / rel)))[:, None]


def tape(x, d, k=1.6):
    """Frenazo de cinta: la velocidad cae a cero en d segundos."""
    t = np.arange(int(d * SR)) / SR
    pos = np.cumsum(np.maximum(0, 1 - t / d) ** k)
    pos = pos[pos < len(x) - 2]
    i = pos.astype(int)
    f = (pos - i)[:, None]
    y = x[i] * (1 - f) + x[i + 1] * f
    return y * np.linspace(1, 0.0, len(y))[:, None] ** 0.4


def echo(x, gap, n, fb=0.58):
    """Cola de eco con filtrado progresivo."""
    o = np.zeros((len(x) + int(gap * n * SR) + SR, 2))
    y = x
    for k in range(1, n + 1):
        y = bp(bp(y, None, 5200 - 450 * k), 180, None) * fb
        i = int(gap * k * SR)
        o[i : i + len(y)] += y[:, ::-1] if k % 2 else y
    return o


def load(f):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(r, np.float32).reshape(-1, 2).astype(np.float64)


def phantom(song):
    B = 60 / 140
    m = Mix(62 * B)
    O = 9.13  # segundo de la canción donde empieza el vídeo
    end = 25.0
    s = song[int(O * SR) : int((O + end) * SR)].copy()
    t = np.arange(len(s)) / SR
    # 0–4,5 s: la canción llega de lejos y se abre; 4,5–5,14: sin graves para que «blacked out» caiga desnudo
    k = int(5.143 * SR)
    a = s[:k]
    a = sweep(a, 420 * (18000 / 420) ** (sm(0.2, 4.2, t[:k]) ** 1.5))
    b = sweep(s[:k], np.full(k, 420.0), 'high')
    w = sm(4.45, 4.62, t[:k])[:, None]
    s[:k] = a * (1 - w) + b * w * 1.15
    # «motion»: la imagen se congela y la canción se hunde bajo el agua hasta el siguiente golpe
    i0, i1 = int(22.95 * SR), int(23.83 * SR)
    seg = s[i0 - 4000 : i1 + 400]
    u = np.arange(len(seg)) / SR
    y = sweep(seg, 20000 * (750 / 20000) ** (sm(0.09, 0.2, u) * (1 - sm(0.72, 0.92, u))))
    h = np.minimum(1, np.minimum(np.arange(len(seg)), np.arange(len(seg))[::-1]) / 380)[:, None]
    s[i0 - 4000 : i1 + 400] = seg * (1 - h) + y * h
    m.put(0, s)
    q = s[int(24.62 * SR) :]
    m.song[int(24.62 * SR) :] += echo(q * np.minimum(1, np.arange(len(q)) / 900)[:, None], B * 0.75, 5)[: m.n - int(24.62 * SR)]
    for i in (0, 2, 4):  # barridos de luz
        m.add(i * B - 0.04, hit(0.9, 2600), -9 if i else -5)
        m.add(i * B, whoosh(0.8, 0.15, 200, 2600, -0.6 + i * 0.3, 0.6 - i * 0.3), -17)
    m.add(6 * B + 0.08, thunder(), -4)
    m.add(6 * B + 0.43, thunder(), -1)
    for i in range(3):
        m.add(8 * B + 0.05 + 0.36 * i, tick(900), -6)
        m.add(8 * B + 0.05 + 0.36 * i, boom(0.6, 90, 45), -9)
    m.before(4.95, riser(2.2), -9)
    m.before(4.95, suck(0.5), -8)
    D = 12 * B
    m.add(D, hit(2.0), 0)
    m.add(D, boom(2.4, 140, 29, 2.6), -1)
    m.add(D, thunder(), -4)
    m.add(D - 0.1, jet(2.2, 0.42, 0.3, 1.2, 0.1, -0.5), -7)
    m.add(D + 1.28, thunder(), -8)
    m.before(17 * B, whoosh(0.35, 0.9), -9)
    m.add(17 * B, burner(1.3), -3)
    m.add(19 * B, tick(1500), -5)
    m.before(20 * B, whoosh(0.4, 0.9, p0=0.6, p1=-0.6), -8)
    m.add(20 * B, jet(2.6, 0.2, 0.5, 0.8, -0.5, 0.8), -11)
    for i in range(3):
        m.add(20 * B + 0.5 + i * 0.62, beep(1), -22)
    m.add(25 * B, hit(1.6, 3000), -4)
    m.add(26 * B, servo(0.5), -26)
    m.add(28 * B, thunder(), -4)
    m.add(28 * B, jet(3, 0.5, 0.45, 1.1, 0.5, -0.6), -9)
    m.add(28 * B + 0.4, thunder(), -9)
    m.add(33 * B, servo(0.7), -13)
    m.add(33 * B, tick(700), -4)
    m.add(35 * B, burner(0.7), -4)
    m.before(36 * B, whoosh(0.3, 0.9), -9)
    m.add(36 * B, jet(2.4, 0.15, 0.6, 1, -0.7, 0.4), -10)
    m.before(41 * B, whoosh(0.4, 0.9, p0=0.7, p1=-0.7), -8)
    m.add(41 * B, jet(1.8, 0.7, 0.5, 0.8), -12)
    for i in range(6):
        m.add((44 + i) * B, tick(1300 + 350 * i), -5)
        m.add((44 + i) * B, boom(0.35, 120, 50), -11)
        m.before((44 + i) * B, whoosh(0.16, 0.9, 600, 7000, 0.6 * (-1) ** i, -0.6 * (-1) ** i), -13)
    m.before(50 * B, riser(1.7), -13)
    m.add(50 * B, jet(1.3, 0.55, 0.3, 1.2, -0.6, 0.6), -7)
    m.add(52 * B, jet(1.0, 0.52, 0.16, 1.4, 0.8, -0.8), -5)
    F = 52 * B + 0.65
    m.add(F, hit(1.4, 7000), -2)
    m.before(23.83, suck(0.45), -7)
    m.add(23.83, hit(1.8), -2)
    m.add(23.83, flares(14, 0.05), -7)
    m.add(23.83, burner(2.2), -8)
    m.add(25.02, boom(2.4, 120, 27, 2.4), 0)
    m.add(25.02, thunder(1.6), -7)
    for x, g, r in ((D, -5, 0.12), (F, -5, 0.15), (23.83, -4, 0.12), (17 * B, -2.5, 0.12), (28 * B, -2.5, 0.12)):
        m.duck(x, g, r)
    return m


def raws(song):
    B = 60 / 144
    m = Mix(64 * B)
    a = song[int(10.02 * SR) : int(16.70 * SR)].copy()
    t = np.arange(len(a)) / SR
    D = 8 * B
    # entrada con la canción en la lejanía, frenazo de cinta y silencio antes del golpe
    k0 = int(2.70 * SR)
    pre = sweep(a[:k0], 600 * (18000 / 600) ** sm(0.1, 2.0, t[:k0]))
    m.put(0, pre, 0.002)
    m.put(2.70, tape(a[k0 - 300 :], 0.36), 0.002)
    m.put(D, a[int(D * SR) :], 0.004)
    J = 16 * B
    end = 26.05
    b = song[int(40.02 * SR) : int((40.02 + end - J) * SR)].copy()
    m.put(J, b, 0.006)
    q0 = int((25.70 - J) * SR)
    q = b[q0:] * np.minimum(1, np.arange(len(b) - q0) / 900)[:, None]
    i = int(25.70 * SR)
    m.song[i:] += echo(q, B * 0.75, 4)[: m.n - i]
    m.add(0, whoosh(2.0, 0.3, 120, 900, -0.5, 0.5), -16)
    m.add(0, boom(1.6, 70, 34), -7)
    # los tres puntos: retumbar que crece
    n = T(1.35)
    r = wide(len(n), 28, 170) * (sm(0, 1.3, n) ** 2 * np.minimum(1, (1.35 - n) * 30))[:, None]
    m.add(4 * B, np.tanh(r * 2), -7)
    m.before(7 * B, suck(0.5), -8)
    # doble estampido sónico
    m.add(D, hit(2.2, 9000), 1)
    m.add(D, boom(2.4, 150, 28, 3), 0)
    m.add(D + 0.085, hit(1.2, 6000), -5)
    m.add(D, jet(2.4, 0.24, 0.13, 1.8, 0.1, -0.1), -3)
    m.before(12 * B, whoosh(0.35, 0.9), -8)
    m.add(12 * B, jet(2.2, 0.2, 0.6, 1.1, -0.5, 0.5), -9)
    m.before(J, whoosh(0.4, 0.9, p0=0.7, p1=-0.7), -8)
    m.add(J, hit(1.6), -3)
    m.add(J + 0.1, jet(1.8, 0.25, 0.3, 1.2, 0.6, -0.6), -8)
    m.before(20 * B, whoosh(0.3, 0.9), -9)
    m.add(20 * B, jet(1.9, 0.9, 0.35, 1, -0.6, 0.6), -11)
    m.add(24 * B, burner(1.8), -3)
    m.add(28 * B, hit(1.6, 3000), -4)
    m.add(28 * B + 0.40, thunder(), -5)
    m.add(28 * B + 0.83, thunder(), -4)
    m.add(32 * B, servo(0.4), -14)
    m.add(32 * B + 0.14, tick(500), -3)
    L = 32 * B + 0.62  # se enciende el misil
    m.add(L, burner(1.4), -2)
    m.add(L, jet(1.6, 0.25, 0.2, 1.4, -0.2, 0.9), -6)
    m.before(36 * B, whoosh(0.3, 0.9), -10)
    m.add(36 * B, flares(14, 0.085), -8)
    m.add(36 * B, jet(1.8, 0.4, 0.5, 1, 0.5, -0.5), -11)
    for i in range(8):
        m.add((40 + i) * B, tick(1200 + 260 * i), -5)
        m.add((40 + i) * B, boom(0.35, 120, 50), -11)
        m.before((40 + i) * B, whoosh(0.16, 0.9, 600, 7000, 0.6 * (-1) ** i, -0.6 * (-1) ** i), -13)
    m.add(41 * B, burner(0.45), -7)
    m.add(44 * B, burner(0.45), -7)
    m.before(48 * B, riser(1.6), -13)
    m.add(48 * B, jet(1.6, 0.72, 0.16, 1.7, 0.1, -0.1), -4)
    m.add(48 * B, hit(1.2), -6)
    m.before(51.5 * B, suck(0.5), -9)
    m.add(51.5 * B, whoosh(1.4, 0.25, 160, 2200, -0.5, 0.5), -13)
    m.before(56 * B, whoosh(0.35, 0.9), -9)
    m.add(56 * B, jet(1.8, 0.4, 0.45, 1, -0.6, 0.6), -10)
    m.before(60 * B, riser(1.5), -14)
    m.add(60 * B, hit(1.6), -3)
    m.add(60 * B, burner(1.9), -5)
    m.add(26.05, boom(1.8, 120, 27, 2.4), 0)
    for x, g, r in ((D, -5, 0.14), (J, -3, 0.12), (24 * B, -2.5, 0.12), (L, -3, 0.12), (60 * B, -3, 0.12)):
        m.duck(x, g, r)
    return m


if __name__ == '__main__':
    name, f, out = sys.argv[1:4]
    m = {'phantom': phantom, 'raws': raws}[name](load(f))
    song = 0 if '--fx' in sys.argv else m.song * db(0.5 if name == 'phantom' else -1.5)
    fx = Pedalboard([Compressor(-14, 3, 2, 120)])(m.fx[: m.n].T.astype(np.float32), SR).T * db(-5)
    x = song + fx
    e = np.minimum(1, (m.d - np.arange(m.n) / SR) / 0.25)[:, None]
    k = 0.72  # recorte suave a 4×: la canción ya viene masterizada muy arriba y un limitador lento la hundiría en cada golpe
    y = resample_poly(x * e, 4, 1, axis=0)
    a = np.abs(y)
    y = np.where(a > k, np.sign(y) * (k + (0.89 - k) * np.tanh((a - k) / (0.89 - k))), y)
    x = resample_poly(y, 1, 4, axis=0)
    # tope de pico real: comprobación a 4×
    p = max(np.abs(resample_poly(x[:, c], 4, 1)).max() for c in (0, 1))
    x = x * min(1, db(-1) / p)
    import soundfile as sf
    sf.write(out, x, SR, subtype='PCM_24')
    print(name, f'{m.d:.2f}s pico real {20 * np.log10(np.abs(x).max()):.1f} dB  rms {20 * np.log10(np.sqrt((x**2).mean())):.1f}')
