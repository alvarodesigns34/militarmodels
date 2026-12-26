# Montaje y posproducción: python video/comp.py phantom|raws <planos> <salida.mp4> --fonts <dir> [--audio a.wav] [--still t1,t2 hoja.png] [--fast]
# Lee los planos y las máscaras de render.mjs y añade golpes de cámara, destellos, aura, tipografía detrás de los aviones y grano.
import sys, os, json, subprocess, functools, numpy as np, cv2
from multiprocessing import Pool
from PIL import Image, ImageDraw, ImageFont

cv2.setNumThreads(1)
W, H, FPS = 1080, 1920, 60
A = sys.argv
opt = lambda k, d=None: A[A.index('--' + k) + 1] if '--' + k in A else d
NAME, SRC, OUT = A[1:4]
FONTS = opt('fonts', 'video/fonts')
B = 60 / 140 if NAME == 'phantom' else 60 / 144
CUT = json.loads(subprocess.run(['node', '--input-type=module', '-e', f"import {{CUT}} from './video/beats.js';console.log(JSON.stringify(CUT.{NAME}))"], capture_output=True, check=True, text=True).stdout)
CUT = [(k, round(a * FPS), round(b * FPS)) for k, a, b in CUT]
N = CUT[-1][2]
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, (x - a) / (b - a))))
blur = lambda x, s: cv2.resize(cv2.GaussianBlur(cv2.resize(x, None, fx=1 / s, fy=1 / s, interpolation=cv2.INTER_AREA), (0, 0), 4), (x.shape[1], x.shape[0]), interpolation=cv2.INTER_LINEAR)
RED = np.float32([1.0, 0.07, 0.04])
WHT = np.float32([1.0, 1.0, 1.0])
BON = np.float32([1.0, 0.93, 0.80])
ORG = np.float32([1.0, 0.27, 0.03])
INK = np.float32([0.015, 0, 0])
AMB = np.float32([1.0, 0.55, 0.16])

# ── guion de efectos ──────────────────────────────────────────────────────────
b = lambda x: x * B
F = dict(goth='unifrakturcook-latin-700-normal.ttf', big='anton-latin-400-normal.ttf')


def tx(t0, t1, s, y, w, font='big', col=WHT, behind=0, x=0.5, glow=0.35, drift=0.05, ls=0, kind='punch', skew=0.0, alpha=1.0):
    """Rótulo: entra en t0 y sale en t1; y = centro (0–1), w = anchura (0–1); behind = lo tapan los aviones."""
    return dict(t0=t0, t1=t1, s=s, y=y, w=w, font=font, col=col, behind=behind, x=x, glow=glow, drift=drift, ls=ls, kind=kind, skew=skew, alpha=alpha)


if NAME == 'phantom':
    D, FZ, FE = b(12), 22.93, 23.83
    TEXT = [
        tx(0, b(2), "YOU WON'T", 0.17, 0.80, behind=1),
        tx(b(2), b(4), 'SEE THEM', 0.17, 0.80),
        tx(b(4), b(6), 'COMING', 0.16, 0.86, behind=1, col=RED, glow=0.9),
        tx(4.97, D, 'blacked out', 0.5, 0.52, 'goth', col=WHT, glow=0.5, kind='cut'),
        tx(5.79, b(17), 'Phantom', 0.225, 0.89, 'goth', behind=1, glow=0.9, drift=0.05, x=0.505, kind='slam'),
        tx(b(25), b(28), 'NATIONAL', 0.19, 0.88, behind=1, col=WHT, drift=0.05),
        tx(b(25) + 0.2, b(28), 'ANTHEM', 0.332, 0.88, behind=1, col=RED, glow=0.8, drift=0.05),
        tx(FZ, FE, 'NO', 0.16, 0.55, behind=1, col=INK, glow=0, kind='slam'),
        tx(FZ + 0.06, FE, 'MOTION', 0.82, 0.83, behind=1, col=INK, glow=0, kind='slam'),
        tx(24.63, 25.95, 'NO ACTION', 0.185, 0.80, behind=1, col=WHT, glow=0.8, kind='slam', drift=0.08),
    ]
    HIT = [(0, 0.5), (b(2), 0.4), (b(4), 0.5), (4.03, 0.25), (D, 1.6), (5.79, 0.6), (b(17), 0.7), (b(19), 0.4), (b(20), 0.6), (b(25), 0.9), (b(28), 0.8), (b(33), 0.5), (b(35), 0.6), (b(36), 0.6), (b(41), 0.6)]
    HIT += [(b(k), 0.45) for k in range(44, 50)] + [(b(50), 0.7), (b(52), 0.5), (FZ, 1.0), (FE, 1.4), (24.63, 0.6), (25.02, 0.8)]
    FLASH = [(b(6), 0.5), (D, 1.0), (b(17), 0.35), (b(19), 0.8), (b(28), 0.6), (b(35), 0.5)] + [(b(k), 0.4) for k in (44, 46, 48)] + [(FE, 1.0)]
    IMPACT = [D, b(28), FE]  # dos fotogramas de alto contraste
    WHIP = {b(20): (1, 0), b(36): (-1, 0.2), b(41): (0, 1), b(50): (0, -1), b(52): (1, 0)}
    AURA = {'p06': (0.75, RED, 5.75), 'p10': (0.55, RED, b(25)), 'p11': (0.4, RED, b(28) + 0.55), 'p23': (0.6, RED, b(52)), 'p24': (0.8, RED, 24.6)}
    PULSE = [b(k) for k in range(12, 58, 2)]
    GR = dict(sat=0.86, con=0.16, lift=0.0, tint=(0.985, 1.0, 1.03), hal=RED, halk=0.16, streak=0.16, grain=0.032, vig=0.32)
    END = 25.95
else:
    D, FZ, FE, END = b(8), -9, -9, 26.05
    TEXT = [
        tx(0, b(2), "YOU'LL", 0.16, 0.62, skew=0.16),
        tx(b(2), b(4), 'HEAR IT', 0.16, 0.74, skew=0.16),
        tx(b(4), b(5.5), 'TOO', 0.20, 0.55, skew=0.16),
        tx(b(5.5), b(7), 'LATE', 0.20, 0.72, skew=0.16, col=ORG, glow=0.55),
        tx(7.35, b(20), 'WARLORD', 0.18, 0.90, 'big', behind=1, col=BON, glow=0.5, skew=0.12, kind='slam', drift=0.05),
        tx(12.19, b(32), 'Mordor', 0.19, 0.90, 'goth', behind=1, col=np.float32([0.02, 0.0, 0.0]), glow=0.0, kind='slam', drift=0.1),
        tx(13.99, 14.95, 'SCOREBOARD', 0.13, 0.94, behind=1, col=BON, skew=0.12, kind='slam', glow=0.6),
        tx(b(45), b(46), 'FOUR', 0.5, 0.92, behind=0, col=BON, skew=0.12),
        tx(b(46), b(47), 'RAWS', 0.5, 0.92, behind=0, col=ORG, skew=0.12, glow=0.5),
        tx(b(48), b(50), 'PULL', 0.15, 0.64, behind=1, col=BON, skew=0.12),
        tx(b(48) + 0.21, b(50), 'UP', 0.345, 0.36, behind=1, col=ORG, skew=0.12),
        tx(21.85, b(56), 'SO YOU CAN', 0.095, 0.74, behind=1, col=BON, skew=0.12, glow=0.6, kind='fade', drift=0.04),
        tx(22.23, b(56), 'SEE ME', 0.225, 0.84, behind=1, col=BON, skew=0.12, glow=0.9, kind='slam', drift=0.06),
        tx(25.25, 25.61, 'THEY WANNA', 0.13, 0.82, behind=1, col=BON, skew=0.12),
        tx(25.61, END, 'BE ME', 0.14, 0.76, behind=1, col=ORG, skew=0.12, glow=0.9, kind='slam', drift=0.05),
    ]
    HIT = [(0, 0.4), (b(2), 0.35), (b(4), 0.4), (b(5.5), 0.4), (D, 1.8), (b(12), 0.7), (b(16), 0.8), (7.35, 0.9), (b(20), 0.6), (b(24), 0.8), (b(28), 0.8), (12.19, 0.8), (b(32), 0.5), (b(32) + 0.62, 0.9), (b(36), 0.6)]
    HIT += [(b(k), 0.45) for k in range(40, 48)] + [(b(48), 0.7), (b(48) + 0.7, 0.9), (b(51.5), 0.3), (22.23, 0.4), (b(56), 0.6), (b(60), 1.0), (25.61, 0.8)]
    FLASH = [(D, 1.0), (b(16), 0.6), (b(24), 0.4), (b(28), 0.5), (b(60), 0.7)] + [(b(k), 0.4) for k in (40, 42, 44, 46)]
    IMPACT = [D, b(28), b(60)]
    WHIP = {b(12): (1, 0), b(16): (0, 1), b(20): (-1, 0.2), b(36): (1, 0), b(56): (0, -1)}
    AURA = {'r05': (0.55, AMB, 7.35), 'r08': (0.5, RED, 12.19), 'r20': (0.4, AMB, 22.2), 'r22': (0.7, AMB, 25.2)}
    PULSE = [b(k) for k in range(8, 62, 2)]
    GR = dict(sat=1.0, con=0.12, lift=0.0, tint=(1.02, 1.0, 0.97), hal=np.float32([1.0, 0.35, 0.10]), halk=0.12, streak=0.10, grain=0.03, vig=0.30)


# exponente de revelado por plano («4 Raws»)
GAM = {'r20': 2.1, 'r05': 1.6, 'r08': 1.1, 'r15': 1.45, 'r07': 1.5, 'r21': 1.55, 'r22': 1.5}

# ── tipografía ────────────────────────────────────────────────────────────────
@functools.lru_cache(64)
def glyph(s, font, w, skew):
    f0 = ImageFont.truetype(f'{FONTS}/{F[font]}', 400)
    x0, y0, x1, y1 = f0.getbbox(s)
    z = int(400 * w * W / (x1 - x0))
    f1 = ImageFont.truetype(f'{FONTS}/{F[font]}', z)
    x0, y0, x1, y1 = f1.getbbox(s)
    p = 60
    im = Image.new('L', (x1 - x0 + 2 * p, y1 - y0 + 2 * p))
    ImageDraw.Draw(im).text((p - x0, p - y0), s, 255, font=f1)
    a = np.asarray(im, np.float32) / 255
    if skew:
        h, w_ = a.shape
        e = int(h * skew)
        a = cv2.warpAffine(a, np.float32([[1, -skew, e], [0, 1, 0]]), (w_ + e, h))
    return a


def text(img, t, matte, rnd):
    for c in TEXT:
        if not c['t0'] - 1e-3 <= t < c['t1'] - 1e-3:
            continue
        a = t - c['t0']
        z = c['t1'] - t
        g = glyph(c['s'], c['font'], c['w'], c['skew'])
        k = np.exp(-a * 26)
        sc = {'punch': 1 + 0.32 * k, 'slam': 1 + 1.1 * np.exp(-a * 24), 'cut': 1, 'fade': 1}[c['kind']] + c['drift'] * a
        al = c['alpha'] * (sm(0, 0.25, a) if c['kind'] == 'fade' else min(1, 0.55 + a * 20))
        if a < 0.14 and int(a * 60) % 3 == 1:
            al *= 0.35  # parpadeo de entrada
        jx = 0
        if not c['t0']:  # el primer fotograma es la miniatura: rótulo pleno
            al = 1
        M = np.float32([[sc, 0, c['x'] * W - sc * g.shape[1] / 2 + jx], [0, sc, c['y'] * H - sc * g.shape[0] / 2]])
        m = cv2.warpAffine(g, M, (W, H), flags=cv2.INTER_AREA if sc < 1 else cv2.INTER_LINEAR)
        if c['kind'] == 'slam' and a < 0.10:
            m = cv2.blur(m, (1, int(1 + 90 * (1 - a / 0.10)) | 1))
        if z < 0.07:  # salida en lonchas
            o = m.copy()
            for i in range(0, H, 48):
                o[i : i + 48] = np.roll(m[i : i + 48], int(rnd.normal(0, 60 * (1 - z / 0.07) + 10)), 1)
            m = o
        halo = blur(m, 12) * 0.9 + blur(m, 4) * 0.35 if c['glow'] else 0 * m
        if c['behind']:
            v = 1 - matte
            m = m * v
            halo = halo * (0.18 + 0.82 * v)
        sh = 7 * np.exp(-a * 9) + 1.2
        col = c['col']
        out = np.empty_like(img)
        for i, d in enumerate((-sh, 0, sh)):
            mi = cv2.warpAffine(m, np.float32([[1, 0, d], [0, 1, 0]]), (W, H)) if abs(d) > 0.3 else m
            out[..., i] = img[..., i] * (1 - mi * al) + mi * al * col[i]
        hc = RED if NAME == 'phantom' else AMB
        img = out + (halo * al * c['glow'])[..., None] * (hc if c['col'] is WHT or c['col'] is BON else col) * 0.55
    return img


# ── fotograma ─────────────────────────────────────────────────────────────────
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
RR = np.hypot((xx - W / 2) / W, (yy - H / 2) / H * 1.1)
NOISE = [cv2.GaussianBlur(np.random.default_rng(i).standard_normal((H + 64, W + 64)).astype(np.float32), (0, 0), 0.75) * 1.7 for i in range(3)]


def soft(k):
    r = np.random.default_rng(k)
    return cv2.resize(cv2.GaussianBlur(r.random((60, 34)).astype(np.float32), (0, 0), 1.2), (W, H), interpolation=cv2.INTER_CUBIC)


def shot_at(n):
    for i, (k, a, e) in enumerate(CUT):
        if a <= n < e:
            return i, k, a, e


def render(n, img, mat, k, a, e):
    """img: float32 RGB 0–1 del plano; mat: máscara 0–1."""
    if NAME == 'raws':  # negativo subexpuesto: naranja quemado y sombras densas
        l = (img @ np.float32([0.25, 0.63, 0.12]))[..., None]
        g = GAM.get(k, 1.75) - 1
        m = cv2.GaussianBlur(mat, (0, 0), 1.5)[..., None]
        d = 0.95 * l ** (g * (1 - 0.6 * m)) * (1 + 0.25 * m)
        img = np.clip((l + (img - l) * 1.25) * d, 0, 1)
        if k != 'r08':
            w = np.clip(l * 1.6, 0, 1) * (1 - 0.45 * m)  # luces a ámbar, sombras intactas
            img = img * (1 + w * (np.float32([1.06, 0.80, 0.50]) - 1))
    t = n / FPS
    rnd = np.random.default_rng(n * 7 + 1)
    frz = k == 'p23' and t >= FZ - 1e-3
    # golpes: escala, sacudida y separación de color
    z, sx, sy, rot, ca = 1.0, 0.0, 0.0, 0.0, 0.8
    for h, p in HIT:
        d = t - h
        if -1e-3 <= d < 0.9:
            q = p * np.exp(-d * 9)
            z += 0.085 * p * np.exp(-d * 11)
            sx += 26 * q * np.sin(d * 71 + h * 9)
            sy += 30 * q * np.sin(d * 83 + h * 5 + 1)
            rot += 1.1 * q * np.sin(d * 61 + h)
            ca += 13 * q
    for h in PULSE:
        d = t - h
        if 0 <= d < 0.4:
            z += 0.012 * np.exp(-d * 12)
    if frz:
        z += 0.05 + 0.10 * (t - FZ) / (FE - FZ)
    z += 0.02
    blurv = None
    for h, (vx, vy) in WHIP.items():
        d = t - h
        if -0.085 <= d < 0.1:
            q = (1 + d / 0.085) ** 2 if d < 0 else (1 - d / 0.1) ** 2
            s = 520 * q * (1 if d < 0 else -1)
            sx += vx * s
            sy += vy * s
            blurv = (vx * 340 * q, vy * 340 * q)
            z += 0.14 * q
    M = cv2.getRotationMatrix2D((W / 2, H / 2), rot, z)
    M[0, 2] += sx
    M[1, 2] += sy
    warp = lambda x: cv2.warpAffine(x, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT_101)
    img, mat = warp(img), warp(mat)
    if blurv:
        L = int(max(abs(blurv[0]), abs(blurv[1])))
        if L > 4:
            K = np.zeros((L | 1, L | 1), np.float32)
            c = L // 2
            cv2.line(K, (int(c - blurv[0] / 2), int(c - blurv[1] / 2)), (int(c + blurv[0] / 2), int(c + blurv[1] / 2)), 1.0, 1)
            K /= K.sum()
            q = cv2.resize(img, None, fx=0.5, fy=0.5)
            K = cv2.resize(K, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA)
            img = cv2.resize(cv2.filter2D(q, -1, K / K.sum()), (W, H))
            mat = cv2.resize(cv2.filter2D(cv2.resize(mat, None, fx=0.5, fy=0.5), -1, K / K.sum()), (W, H))
    # aura: halo que respira y se deshilacha hacia arriba desde la silueta
    if k in AURA and t >= AURA[k][2] and not frz:
        s, col, t0 = AURA[k]
        kick = max([np.exp(-(t - h) * 5) for h in PULSE if 0 <= t - h < 1] + [0])
        s = s * sm(0, 0.18, t - t0) * (0.55 + 0.75 * kick) * (1 - sm(e / FPS - 0.12, e / FPS, t) * 0.5)
        up = np.float32([[1, 0, 0], [0, 1, -26]])
        near = blur(mat, 5)
        far = blur(cv2.warpAffine(mat, up, (W, H)), 22)
        f = int(t * 14)
        w = t * 14 - f
        nz = np.roll(soft(f % 97), -int(t * 420) % H, 0) * (1 - w) + np.roll(soft((f + 1) % 97), -int(t * 420) % H, 0) * w
        nz = np.clip((nz - 0.33) * 3.0, 0, 1.6)
        g = (near * 0.75 + far * 0.9 * nz) * (1 - mat * 0.93)
        img = 1 - (1 - np.clip(img, 0, 1)) * (1 - np.clip(g * s, 0, 1)[..., None] * col)
        edge = np.clip(blur(mat, 2) * (1 - mat) * 2.2, 0, 1) * s
        img += edge[..., None] * (col * 0.5 + 0.5) * 0.5
    lum = img @ np.float32([0.25, 0.63, 0.12])
    # congelado y fotogramas de impacto: tinta sobre papel
    imp = next((round((t - h) * FPS) for h in IMPACT if 0 <= round((t - h) * FPS) < 3), None)
    if frz:
        c = np.clip((lum - 0.16) * 3.2, 0, 1)[..., None]
        line = np.clip(blur(mat, 2) * (1 - mat) * 6, 0, 1)[..., None]
        bg = (0.62 + 0.5 * np.clip(lum - 0.05, 0, 0.5) + 0.05 * ((yy + xx) % 14 < 4))[..., None] * RED
        img = bg * (1 - mat[..., None]) + c * mat[..., None]
        img = img * (1 - line) + line
    elif imp is not None and imp < 2:
        inv = imp == 0
        paper = np.clip((lum * (1 - mat) - 0.10) * 5, 0, 1) if not inv else 1 - np.clip((lum - 0.22) * 6, 0, 1) * (1 - mat)
        jet = np.clip((lum - 0.30) * 6, 0, 1)
        g = paper * (1 - mat) + (jet if inv else 1 - jet) * mat * (0 if inv else 1)
        # líneas de velocidad radiales
        an = np.arctan2(yy - H / 2, xx - W / 2)
        sp = (np.sin(an * 57 + n) + np.sin(an * 131 + n * 3) > 1.05) & (RR > 0.33)
        g = np.where(sp, 0 if inv else 1, g)
        img = np.repeat(g[..., None], 3, 2).astype(np.float32)
        if not inv:
            img = img * (RED if NAME == 'phantom' else AMB)
    pre = np.clip(img.max(2) - 0.88, 0, 1)  # luces del plano, sin letras, para el destello anamórfico
    img = text(img, t, mat, rnd)
    # separación radial de color
    if ca > 1.2 and imp is None:
        f = ca / W
        for i, d in ((0, 1 + f), (2, 1 - f)):
            img[..., i] = cv2.warpAffine(img[..., i], cv2.getRotationMatrix2D((W / 2, H / 2), 0, d), (W, H), borderMode=cv2.BORDER_REFLECT_101)
    # halo de película y destello anamórfico
    if imp is None and not frz:
        hi = np.clip(img.max(2) - 0.78, 0, 1)
        img += blur(hi, 6)[..., None] * GR['hal'] * GR['halk'] * 5
        q = cv2.resize(pre, (W // 4, H // 4), interpolation=cv2.INTER_AREA)
        q = cv2.GaussianBlur(q - cv2.blur(q, (1, 41)) * 0.9, (0, 0), 0.8).clip(0)
        q = cv2.blur(cv2.blur(q, (91, 1)), (61, 1))
        img += cv2.resize(q, (W, H))[..., None] * np.float32([0.55, 0.75, 1.0] if NAME == 'phantom' else [1.0, 0.75, 0.5]) * GR['streak'] * 9
        l = (img @ np.float32([0.25, 0.63, 0.12]))[..., None]
        img = l + (img - l) * GR['sat']
        img = np.clip(img * np.float32(GR['tint']), 0, 1)
        img = img + GR['con'] * (img * img * (3 - 2 * img) - img) * 1.6
    for h, p in FLASH:
        d = t - h
        if (2 / FPS if h in IMPACT else 0) - 1e-3 <= d < 0.35:
            img = img + p * np.exp(-(d - (2 / FPS if h in IMPACT else 0)) * 22)
    img *= (1 - GR['vig'] * np.clip(RR - 0.28, 0, 1) ** 1.4 * 1.7)[..., None]
    l = img.mean(2)
    ox, oy = rnd.integers(0, 64, 2)
    img = img + (NOISE[n % 3][oy : oy + H, ox : ox + W] * GR['grain'] * (0.35 + 1.1 * np.clip(1 - abs(l - 0.35) * 1.6, 0, 1)))[..., None]
    if t >= END:
        img = img * 0
    return (np.clip(img, 0, 1) * 255 + rnd.random((H, W, 1), np.float32) * 0.9).astype(np.uint8)


class Reader:
    def __init__(s, k):
        s.c, s.m, s.i = cv2.VideoCapture(f'{SRC}/{k}.mkv'), cv2.VideoCapture(f'{SRC}/{k}.m.mkv'), -1
        if not s.c.isOpened():
            raise SystemExit('falta el plano ' + k)

    def get(s, i):
        while s.i < i:
            o, f = s.c.read()
            o2, m = s.m.read()
            if not o:
                break
            s.i += 1
            s.f, s.g = f, m
        up = lambda x: cv2.resize(x, (W, H), interpolation=cv2.INTER_CUBIC) if x.shape[0] != H else x
        return up(s.f)[..., ::-1].astype(np.float32) / 255, up(s.g[..., 0]).astype(np.float32) / 255


def seg(job):
    """Un tramo de un plano, con su propio codificador."""
    j, k, a, e, n0, n1 = job
    out = f'{SRC}/tmp-{NAME}-{j:03d}.mkv'
    p = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', '60', '-i', '-', '-c:v', 'libx264rgb', '-preset', 'ultrafast', '-qp', '6', out], stdin=subprocess.PIPE)
    r = Reader(k) if k else None
    for n in range(n0, n1):
        img, mat = r.get(n - a) if r else (np.zeros((H, W, 3), np.float32), np.zeros((H, W), np.float32))
        p.stdin.write(render(n, img, mat, k, a, e).tobytes())
    p.stdin.close()
    p.wait()
    return out


if __name__ == '__main__':
    if opt('still'):
        ts = [float(x) for x in opt('still').split(',')]
        ims = []
        for t in ts:
            n = round(t * FPS)
            _, k, a, e = shot_at(n)
            img, mat = Reader(k).get(n - a) if k else (np.zeros((H, W, 3), np.float32), np.zeros((H, W), np.float32))
            o = render(n, img, mat, k, a, e)
            ims.append(o)
        if len(ims) == 1:
            Image.fromarray(ims[0]).save(OUT)
        else:
            c = min(7, len(ims))
            w = 1960 // c
            h = w * 16 // 9
            S = Image.new('RGB', (w * c, h * -(-len(ims) // c)))
            for i, o in enumerate(ims):
                q = Image.fromarray(o).resize((w, h), Image.LANCZOS)
                ImageDraw.Draw(q).text((4, 4), f'{ts[i]:.2f}', (255, 255, 0))
                S.paste(q, (i % c * w, i // c * h))
            S.save(OUT)
        sys.exit()
    jobs = []
    for k, a, e in CUT:
        for n0 in range(a, e, 60):
            jobs.append((len(jobs), k, a, e, n0, min(e, n0 + 60)))
    with Pool(int(opt('jobs', 4))) as p:
        parts = []
        for i, o in enumerate(p.imap(seg, jobs)):
            parts.append(o)
            print(f'\r{i + 1}/{len(jobs)}', end='', flush=True)
    lst = f'{SRC}/tmp-{NAME}.txt'
    open(lst, 'w').write(''.join(f"file '{os.path.abspath(x)}'\n" for x in parts))
    aud = opt('audio')
    q = ['-preset', 'veryfast', '-crf', '23'] if '--fast' in A else ['-preset', 'slow', '-crf', '17', '-maxrate', '28M', '-bufsize', '40M']
    vf = 'scale=540:960:flags=area,' if '--fast' in A else ''
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', lst, *(['-i', aud] if aud else []), '-vf', vf + 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', *q, '-profile:v', 'high', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:a', 'aac', '-b:a', '320k', '-movflags', '+faststart', OUT], check=True)
    for x in parts:
        os.remove(x)
    os.remove(lst)
    print('\n' + OUT)
