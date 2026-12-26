// Generador PBR procedural: atlas albedo+máscara / normal / (AO, rugosidad, metal) dibujado en metros.
import * as THREE from 'three';
import { lerp, clamp, smooth } from './geo.js';

export const LHW = 0.0036; // semiancho de junta (m)
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Ruido de valor fbm teselable, normalizado a 0..1 */
export function tileNoise(N, oct = 5, base = 4, seed = 1) {
  const o = new Float32Array(N * N);
  let amp = 1,
    tot = 0;
  for (let k = 0; k < oct; k++) {
    const F = base << k,
      R = rng(seed * 97 + k),
      g = Float32Array.from({ length: F * F }, R);
    for (let y = 0; y < N; y++) {
      const v = (y * F) / N,
        y0 = v | 0,
        fy = v - y0,
        sy = fy * fy * (3 - 2 * fy),
        a = (y0 % F) * F,
        b = ((y0 + 1) % F) * F;
      for (let x = 0; x < N; x++) {
        const u = (x * F) / N,
          x0 = u | 0,
          fx = u - x0,
          sx = fx * fx * (3 - 2 * fx),
          p = x0 % F,
          q = (x0 + 1) % F;
        o[y * N + x] += amp * ((g[a + p] * (1 - sx) + g[a + q] * sx) * (1 - sy) + (g[b + p] * (1 - sx) + g[b + q] * sx) * sy);
      }
    }
    tot += amp;
    amp *= 0.5;
  }
  let lo = 9,
    hi = -9;
  for (const v of o) {
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  for (let i = 0; i < o.length; i++) o[i] = (o[i] - lo) / (hi - lo);
  return o;
}
let NA = null,
  NB = null;
const noises = () => {
  NA ||= tileNoise(512, 6, 4, 3);
  NB ||= tileNoise(512, 4, 32, 9);
};

/** Microdetalle teselable: rg = normal de piel de naranja + arañazos, b = rugosidad, a = suciedad. */
export function detailTexture(N = 512) {
  const h = tileNoise(N, 3, 64, 21),
    r = tileNoise(N, 5, 16, 22),
    a = tileNoise(N, 6, 4, 23),
    R = rng(77),
    H = new Float32Array(N * N);
  for (let i = 0; i < H.length; i++) H[i] = h[i];
  for (let k = 0; k < 150; k++) {
    let x = R() * N,
      y = R() * N;
    const t = (R() - 0.5) * 1.1 + (R() < 0.25 ? 1.57 : 0),
      l = 14 + R() * 90,
      c = Math.cos(t),
      s = Math.sin(t),
      d = 0.1 + R() * 0.25;
    for (let i = 0; i < l; i++) {
      const q = ((y | 0) & (N - 1)) * N + ((x | 0) & (N - 1));
      H[q] -= d;
      r[q] = Math.min(1, r[q] + d * 0.8);
      x += c;
      y += s;
    }
  }
  const o = new Uint8Array(N * N * 4),
    G = (x, y) => H[(y & (N - 1)) * N + (x & (N - 1))],
    c8 = v => Math.max(0, Math.min(255, v * 255));
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      o[i * 4] = c8(0.5 + (G(x - 1, y) - G(x + 1, y)) * 1.1);
      o[i * 4 + 1] = c8(0.5 + (G(x, y - 1) - G(x, y + 1)) * 1.1);
      o[i * 4 + 2] = c8(0.5 + (r[i] - 0.5) * 1.5);
      o[i * 4 + 3] = c8(0.5 + (a[i] - 0.5) * 1.6);
    }
  const t = new THREE.DataTexture(o, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

const SDR = 4; // alcance del campo de distancia, en téxeles
export class Atlas {
  constructor(ac, N) {
    this.ac = ac;
    this.N = N;
    this.S = 1 / (ac.L + 0.3);
    this.k = N * this.S;
    this.y0 = 0.8;
    const Z = ac.span / 2 + 0.1;
    this.off = { top: 0, bot: Z * this.S, side: 2 * Z * this.S };
    this.hgt = { top: Z, bot: Z, side: ac.H - this.y0 + 0.1 };
    this.sw = { white: 0.02, metal: 0.06, dark: 0.1, red: 0.14, yellow: 0.18 };
    Object.assign(this.sw, { mwhite: this.sw.white, steel: this.sw.metal, alu: this.sw.metal, black: this.sw.dark });
    this.swV = 0.996;
  }
  uv = (tag, x, y, z, nx, ny, nz) => {
    let r = tag;
    if (this.sw[tag] !== undefined) return [this.sw[tag] + x * 0.0004, this.swV + (z * 0.25 + y * 0.11) * 0.0008, tag]; // pequeño gradiente: evita tangentes degeneradas
    if (r === 'auto') r = ny > 0.52 ? 'top' : ny < -0.52 ? 'bot' : 'side';
    else if (r !== 'side' && r !== 'bot' && r !== 'top') r = 'side';
    return [
      (x + 0.15 + (r === 'side' ? Math.abs(z) : y) * 0.004) * this.S,
      /* gradiente mínimo: sin él las tapas planas tienen tangentes nulas y salen negras */ this.off[r] +
        (r === 'side' ? Math.max(0, y - this.y0) : Math.abs(z) + 0.04) * this.S,
      r,
    ];
  };
  begin(shared) {
    const N = this.N;
    if (!shared.sd || shared.sd.length !== N * N) {
      shared.sd = new Float32Array(N * N);
      shared.st = new Float32Array(N * N);
    }
    this.sd = shared.sd.fill(9);
    this.st = shared.st.fill(0);
    for (const k of ['c', 'a']) {
      const cv = (shared[k] ||= document.createElement('canvas'));
      if (cv.width !== N) {
        cv.width = N;
        cv.height = N;
      }
      this[k] = cv.getContext('2d', { willReadFrequently: true });
      this[k].setTransform(1, 0, 0, 1, 0, 0);
      this[k].globalAlpha = 1;
      this[k].fillStyle = '#808080';
      this[k].fillRect(0, 0, N, N);
      this[k].lineJoin = 'miter';
      this[k].lineCap = 'butt';
    }
  }
  region(name, fn) {
    this.r = name;
    this.oy = this.off[name] * this.N + (name === 'side' ? -this.y0 * this.k : 0.04 * this.k);
    for (const x of [this.c, this.a]) {
      x.save();
      x.beginPath();
      x.rect(0, this.off[name] * this.N, this.N, this.hgt[name] * this.k);
      x.clip();
      x.transform(this.k, 0, 0, this.k, 0.15 * this.k, this.off[name] * this.N + (name === 'side' ? -this.y0 * this.k : 0.04 * this.k));
    }
    fn(this);
    this.c.restore();
    this.a.restore();
  }
  path(x, p, close) {
    x.beginPath();
    p.forEach((q, i) => (i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1])));
    if (close) x.closePath();
  }
  /** Relleno: color sRGB, rugosidad/metal 0..1 */
  fill(p, col, { a = 1, rough = null, metal = 0, h = 128, aa = null, blur = 0 } = {}) {
    if (col) {
      const c = this.c;
      c.save();
      c.globalAlpha = a;
      c.fillStyle = col;
      this.path(c, p, true);
      if (!blur) c.fill();
      else {
        // borde difuminado sin ctx.filter (Safari no lo implementa): trazos concéntricos de alfa acumulado + núcleo recortado
        c.globalAlpha = 1;
        c.strokeStyle = c.fillStyle;
        c.lineJoin = 'round';
        const n = 9;
        c.globalAlpha = 1 - Math.pow(1 - a, 1 / n);
        for (let i = 0; i < n; i++) {
          c.lineWidth = (blur * 2 * (i + 0.5)) / n;
          c.fill();
          c.stroke();
        }
      }
      c.restore();
    }
    if (rough !== null) {
      const x = this.a;
      x.save();
      x.globalAlpha = aa ?? a;
      x.fillStyle = `rgb(${h},${(rough * 255) | 0},${(metal * 255) | 0})`;
      this.path(x, p, true);
      x.fill();
      x.restore();
    }
  }
  /** Mancha orgánica: contorno suavizado con ondulación irregular y borde difuminado */
  blob(p, col, { a = 0.92, blur = 0.035, wob = 0.16, seed = 1, rough = null, metal = 0 } = {}) {
    const c = new THREE.CatmullRomCurve3(
        p.map(q => new THREE.Vector3(q[0], q[1], 0)),
        true,
        'catmullrom',
        0.5,
      ),
      n = 160,
      o = [];
    for (let i = 0; i < n; i++) {
      const t = i / n,
        q = c.getPoint(t),
        d = c.getTangent(t),
        k = wob * (Math.sin(t * 25.13 + seed) * 0.5 + Math.sin(t * 43.98 + seed * 2.3) * 0.32 + Math.sin(t * 81.68 + seed * 4.1) * 0.14);
      o.push([q.x - d.y * k, q.y + d.x * k]);
    }
    this.fill(o, col, { a, blur, rough, metal, aa: Math.min(0.9, a * a) });
  }
  rect(x0, z0, x1, z1, col, o) {
    this.fill(
      [
        [x0, z0],
        [x1, z0],
        [x1, z1],
        [x0, z1],
      ],
      col,
      o,
    );
  }
  /** Junta de panel */
  line(p, { d = 0.34, close = false, riv = this.autoRiv } = {}) {
    if (riv && d >= 0.22) {
      const P = close ? [...p, p[0]] : p;
      for (let i = 0; i < P.length - 1; i++) {
        const a = P[i],
          b = P[i + 1],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (l < 0.32) continue;
        const ux = (b[0] - a[0]) / l,
          uz = (b[1] - a[1]) / l;
        for (const s of l > 0.9 ? [1, -1] : [1])
          this.rivets(
            [
              [a[0] + ux * 0.05 - uz * 0.03 * s, a[1] + uz * 0.05 + ux * 0.03 * s],
              [b[0] - ux * 0.05 - uz * 0.03 * s, b[1] - uz * 0.05 + ux * 0.03 * s],
            ],
            0.058,
            0.0045,
            0.2,
          );
      }
    } // campo de distancia con signo (en téxeles): la junta se traza en el sombreador, nítida a cualquier distancia
    const N = this.N,
      k = this.k,
      D = this.sd,
      T = this.st,
      R = SDR,
      y0 = Math.ceil(this.off[this.r] * N),
      y1 = Math.min(N, Math.floor(this.off[this.r] * N + this.hgt[this.r] * k)),
      q = p.map(v => [(v[0] + 0.15) * k - 0.5, v[1] * k + this.oy - 0.5]),
      n = q.length - (close ? 0 : 1);
    const L = new Map(); // distancias de esta polilínea: el signo ha de ser coherente en los vértices
    for (let s = 0; s < n; s++) {
      const [ax, ay] = q[s],
        [bx, by] = q[(s + 1) % q.length],
        ux = bx - ax,
        uy = by - ay,
        l = Math.hypot(ux, uy);
      if (l < 1e-4) continue;
      const ex = ux / l,
        ey = uy / l,
        Y1 = Math.min(y1 - 1, Math.ceil(Math.max(ay, by) + R));
      for (let y = Math.max(y0, Math.floor(Math.min(ay, by) - R)); y <= Y1; y++) {
        // tramo de la fila dentro de la banda
        let xa = Math.min(ax, bx) - R,
          xb = Math.max(ax, bx) + R;
        if (Math.abs(ey) > 0.05) {
          const c = ax + ((y - ay) * ex) / ey,
            w = R / Math.abs(ey) + 1;
          xa = Math.max(xa, c - w - R);
          xb = Math.min(xb, c + w + R);
        }
        for (let x = Math.max(0, Math.floor(xa)), X1 = Math.min(N - 1, Math.ceil(xb)); x <= X1; x++) {
          const px = x - ax,
            py = y - ay,
            t = clamp(px * ex + py * ey, 0, l),
            dd = Math.hypot(px - ex * t, py - ey * t);
          if (dd > R) continue;
          const pr = px * ey - py * ex,
            i = y * N + x,
            o = L.get(i);
          if (!o) L.set(i, [dd, pr]);
          else if (dd < o[0] - 1e-4 || (dd < o[0] + 1e-4 && Math.abs(pr) > Math.abs(o[1]))) {
            o[0] = dd;
            o[1] = pr;
          }
        }
      }
    }
    for (const [i, [dd, pr]] of L)
      if (dd < Math.abs(D[i])) {
        D[i] = pr < 0 ? -dd : dd;
        T[i] = d;
      }
  }
  saw(x0, z0, x1, z1, n, amp) {
    const o = [],
      L = Math.hypot(x1 - x0, z1 - z0),
      nx = -(z1 - z0) / L,
      nz = (x1 - x0) / L;
    for (let i = 0; i <= n * 2; i++) {
      const t = i / (n * 2),
        s = i % 2 ? amp : 0;
      o.push([lerp(x0, x1, t) + nx * s, lerp(z0, z1, t) + nz * s]);
    }
    return o;
  }
  /** Panel con extremos en diente de sierra */
  panel(x0, z0, x1, z1, { n = 3, amp = 0.07, tone = 0, o = {}, tape = null, tw = 0.05, riv = false } = {}) {
    const a = this.saw(x0, z0, x0, z1, n, amp),
      b = this.saw(x1, z0, x1, z1, n, amp).reverse(),
      p = [...a, ...b];
    if (tone) this.fill(p, tone > 0 ? '#fff' : '#000', { a: Math.abs(tone) });
    if (tape) this.tape(p, tw, tape, true);
    this.line(p, { close: true, ...o });
    if (riv)
      (this.rivets(
        [
          [x0, z0 + 0.03],
          [x1, z0 + 0.03],
        ],
        0.07,
      ),
        this.rivets(
          [
            [x0, z1 - 0.03],
            [x1, z1 - 0.03],
          ],
          0.07,
        ));
    return p;
  }
  tape(p, w, col, close = false, a = 0.85) {
    const c = this.c,
      tk = this.tapeK || [1, 0.9, 1];
    w *= tk[0];
    a *= tk[2];
    c.save();
    c.globalAlpha = a;
    c.strokeStyle = col;
    c.lineWidth = w;
    this.path(c, p, close);
    c.stroke();
    c.restore();
    const x = this.a;
    x.save();
    x.globalAlpha = tk[1];
    x.strokeStyle = 'rgb(140,150,20)';
    x.lineWidth = w;
    this.path(x, p, close);
    x.stroke();
    x.restore();
  }
  rivets(p, s = 0.06, r = 0.006, d = 0.22) {
    const R = Math.max(r, 0.55 / this.k);
    for (let i = 0; i < p.length - 1; i++) {
      const [a, b] = [p[i], p[i + 1]],
        L = Math.hypot(b[0] - a[0], b[1] - a[1]),
        n = (L / s) | 0;
      for (let j = 0; j <= n; j++) {
        const x = lerp(a[0], b[0], j / n || 0),
          z = lerp(a[1], b[1], j / n || 0);
        this.c.fillStyle = `rgba(0,0,0,${d})`;
        this.c.beginPath();
        this.c.arc(x, z, R, 0, 7);
        this.c.fill();
        this.a.fillStyle = 'rgba(116,130,90,.6)';
        this.a.beginPath();
        this.a.arc(x, z, R, 0, 7);
        this.a.fill();
      }
    }
  }
  hex(x, z, w, h, o = {}) {
    const q = [
      [x - w / 2, z],
      [x - w / 4, z - h / 2],
      [x + w / 4, z - h / 2],
      [x + w / 2, z],
      [x + w / 4, z + h / 2],
      [x - w / 4, z + h / 2],
    ];
    if (o.col) this.fill(q, o.col, { rough: o.rough ?? 0.5, metal: o.metal ?? 0.2, a: o.a ?? 1, h: o.h ?? 128 });
    this.line(q, { close: true, ...o });
    return q;
  }
  dia(x, z, w, h, o = {}) {
    const q = [
      [x - w / 2, z],
      [x, z - h / 2],
      [x + w / 2, z],
      [x, z + h / 2],
    ];
    if (o.col) this.fill(q, o.col, { rough: o.rough ?? 0.5, metal: o.metal ?? 0.2, h: o.h ?? 128 });
    this.line(q, { close: true, ...o });
  }
  mesh(p, s = 0.028) {
    this.fill(p, '#25282c', { rough: 0.75, metal: 0.3, h: 90 });
    const xs = p.map(q => q[0]),
      zs = p.map(q => q[1]);
    for (const x of [this.c, this.a]) {
      x.save();
      this.path(x, p, true);
      x.clip();
      x.fillStyle = x === this.c ? 'rgba(104,110,114,.55)' : 'rgb(160,110,120)';
      for (let a = Math.min(...xs), i = 0; a < Math.max(...xs); a += s, i++)
        for (let b = Math.min(...zs) - ((i % 2) * s) / 2; b < Math.max(...zs); b += s) (x.fillRect(a, b, s * 0.22, s), x.fillRect(a, b, s, s * 0.22));
      x.restore();
    }
    this.line(p, { close: true });
  }
  finish(style) {
    noises();
    const N = this.N,
      C = this.c.getImageData(0, 0, N, N).data,
      A = this.a.getImageData(0, 0, N, N).data;
    const alb = new Uint8Array(N * N * 4),
      nrm = new Uint8Array(N * N * 4),
      orm = new Uint8Array(N * N * 4),
      q = 2048 / N,
      { mott = 0.05, streak = 0.06, grain = 0.03, bump = 1, rn = 0.1 } = style;
    // máscara de huecos
    const mc = this.a;
    mc.save();
    mc.setTransform(1, 0, 0, 1, 0, 0);
    mc.globalAlpha = 1;
    mc.fillStyle = '#fff';
    mc.fillRect(0, 0, N, N);
    mc.restore();
    for (const h of this.ac.holes)
      this.region(h.region, () => {
        this.a.fillStyle = '#000';
        this.path(this.a, h.poly, true);
        this.a.fill();
      });
    const K = this.a.getImageData(0, 0, N, N).data,
      H = new Float32Array(N * N);
    for (let y = 0, i = 0; y < N; y++)
      for (let x = 0; x < N; x++, i++)
        H[i] =
          A[i * 4] / 128 +
          (NB[(((y * q * 1.7) & 511) << 9) + ((x * q * 1.7) & 511)] - 0.5) * 0.018 * bump +
          (NA[(((y * q * 0.33) & 511) << 9) + ((x * q * 0.33) & 511)] - 0.5) * 0.07 * bump;
    {
      // filtro binomial 3×3: evita que las juntas diagonales de un píxel salgan "trenzadas" en el relieve
      const T = new Float32Array(N * N);
      for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) T[i] = H[i] * 0.5 + (H[x ? i - 1 : i] + H[x < N - 1 ? i + 1 : i]) * 0.25;
      for (let y = 0, i = 0; y < N; y++) {
        const u = y ? -N : 0,
          d = y < N - 1 ? N : 0;
        for (let x = 0; x < N; x++, i++) H[i] = T[i] * 0.5 + (T[i + u] + T[i + d]) * 0.25;
      }
    }
    const kn = 0.56 / q;
    for (let y = 0, i = 0; y < N; y++) {
      const yu = y ? -N : 0,
        yd = y < N - 1 ? N : 0;
      let wk = 0;
      for (let x = 0; x < N; x++, i++) {
        const j = i * 4,
          X = x * q,
          Y = y * q,
          m = NA[((Y & 511) << 9) + (X & 511)],
          m2 = NA[(((((Y * 0.23) | 0) + 77) & 511) << 9) + (((X * 0.23) | 0) & 511)],
          st = NA[(((Y * 3) & 511) << 9) + ((((X * 0.22) | 0) + 200) & 511)],
          g = NB[(((Y * 2.3) & 511) << 9) + ((X * 2.3) & 511)];
        {
          const s0 = this.st[i] * (Math.abs(this.sd[i]) < 1 ? 1 : 0);
          wk = Math.max(wk * (1 - 0.012 / q), s0);
        }
        const f =
          1 - wk * smooth(0.42, 0.85, st) * 0.17 * (style.weep ?? 1) + (m - 0.5) * mott + (m2 - 0.5) * mott * 1.6 + (st - 0.5) * streak + (g - 0.5) * grain;
        alb[j] = clamp(C[j] * f, 0, 255);
        alb[j + 1] = clamp(C[j + 1] * f, 0, 255);
        alb[j + 2] = clamp(C[j + 2] * f, 0, 255);
        alb[j + 3] = K[j];
        const dx = (H[i + (x < N - 1 ? 1 : 0)] - H[i - (x ? 1 : 0)]) * kn,
          dy = (H[i + yd] - H[i + yu]) * kn,
          l = 1 / Math.sqrt(dx * dx + dy * dy + 1);
        nrm[j] = (-dx * l * 0.5 + 0.5) * 255;
        nrm[j + 1] = (-dy * l * 0.5 + 0.5) * 255;
        const sd = this.sd[i],
          sT = this.st[i],
          cov = clamp(LHW * this.k * 2, 0, 1) * clamp(1 - Math.abs(sd), 0, 1);
        nrm[j + 2] = sT * 255;
        nrm[j + 3] = sT * cov * 255;
        orm[j] = clamp(255 - Math.max(0, 128 - A[j]) * 1.1, 0, 255);
        orm[j + 1] = clamp(A[j + 1] + (m2 - 0.5) * 255 * rn * 0.55 + (st - 0.5) * 255 * rn * 0.12 + (g - 0.5) * 255 * rn * 0.3, 20, 255);
        orm[j + 2] = A[j + 2];
        orm[j + 3] = clamp((sd / SDR) * 0.5 + 0.5, 0, 1) * 255;
      }
    }
    for (let y = Math.floor(N * 0.992); y < N; y++)
      for (let x = 0; x < N * 0.2; x++) {
        const j = (y * N + x) * 4,
          k = x / N,
          v =
            k < 0.04
              ? [182, 185, 184, 120, 8]
              : k < 0.08
                ? [150, 152, 154, 85, 240]
                : k < 0.12
                  ? [34, 36, 38, 150, 30]
                  : k < 0.16
                    ? [150, 28, 24, 130, 0]
                    : [196, 150, 34, 130, 0];
        alb[j] = v[0];
        alb[j + 1] = v[1];
        alb[j + 2] = v[2];
        alb[j + 3] = 255;
        nrm[j] = nrm[j + 1] = 128;
        nrm[j + 2] = nrm[j + 3] = 0;
        orm[j + 3] = 255;
        orm[j] = 255;
        orm[j + 1] = v[3];
        orm[j + 2] = v[4];
      }
    const mk = (d, srgb) => {
      const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.generateMipmaps = true;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.anisotropy = N > 1024 ? 8 : 4;
      t.needsUpdate = true;
      t.onUpdate = () => {
        t.image.data = null; // ya está en la GPU: libera unos 16 MB por textura
      };
      return t;
    };
    return { map: mk(alb, true), normalMap: mk(nrm), orm: mk(orm) };
  }
}

const TAU = Math.PI * 2;
/* ------------------------------------------------------------------ F-22 */
function paintF22(A) {
  A.autoRiv = true;
  const R = rng(22),
    base = '#828486',
    dk = '#5d6063',
    lt = '#8f9294',
    opt = { rough: 0.41, metal: 0.66 };
  const wl = z => 8.53 + (z - 2.12) * 0.895,
    sl = z => wl(z) + lerp(0.72, 0.42, (z - 2.42) / 4);
  const surf = up => {
    A.rect(-1, -0.2, 21, 8, base, opt);
    // parches oscuros "Mod Eagle" con borde difuminado
    if (up)
      A.blob(
        [
          [9.75, 2.75],
          [10.7, 2.45],
          [12.0, 2.75],
          [13.3, 2.5],
          [14.35, 2.75],
          [14.0, 3.7],
          [13.95, 4.7],
          [13.8, 5.7],
          [13.35, 6.2],
          [12.75, 5.95],
          [11.9, 5.1],
          [11.35, 4.2],
          [10.6, 3.55],
        ],
        dk,
        { seed: up ? 1 : 4, wob: 0.1, blur: 0.018 },
      );
    if (up)
      A.blob(
        [
          [15.75, 2.55],
          [16.8, 2.3],
          [17.9, 2.45],
          [18.3, 3.1],
          [18.0, 3.85],
          [17.35, 3.95],
          [16.8, 3.5],
          [16.2, 3.15],
        ],
        dk,
        { seed: 7, wob: 0.08, blur: 0.018 },
      );
    if (up) {
      A.blob(
        [
          [5.9, 0.0],
          [7.2, 0.35],
          [8.6, 0.9],
          [9.3, 1.55],
          [8.4, 1.95],
          [7.1, 1.75],
          [6.2, 1.2],
          [5.4, 0.5],
        ],
        '#666869',
        { a: 0.7, seed: 3, wob: 0.14, blur: 0.025 },
      );
      A.blob(
        [
          [12.1, 0.1],
          [13.4, 0.3],
          [14.6, 0.2],
          [14.5, 1.1],
          [13.2, 1.3],
          [12.2, 0.9],
        ],
        '#666869',
        { a: 0.7, seed: 6, wob: 0.14, blur: 0.025 },
      );
    }
    // bordes de ataque y fuga más claros (material absorbente)
    A.tape(
      [
        [8.53, 2.12],
        [12.7, 6.78],
        [13.86, 6.78],
        [14.62, 5.92],
        [15.8, 1.9],
      ],
      0.34,
      lt,
      false,
      0.8,
    );
    A.tape(
      [
        [15.02, 2],
        [17.2, 4.42],
        [18.43, 4.42],
        [18.92, 2.78],
        [18.15, 1.8],
      ],
      0.2,
      lt,
      false,
      0.8,
    );
    A.tape(
      [
        [4.87, 0.875],
        [5.73, 1.87],
        [8.53, 2.12],
      ],
      0.16,
      lt,
      false,
      0.75,
    );
    // retoques del recubrimiento: registros repintados en tonos ligeramente distintos, más abundantes en el morro y el vientre
    for (let k = 0; k < (up ? 22 : 34); k++) {
      const nose = R() < 0.55,
        x = nose ? lerp(1.6, 7.6, R()) : lerp(7.6, 16, R()),
        z = R() * (nose ? 0.12 * x : 2.3),
        w = lerp(0.12, 0.62, R() * R()),
        d = lerp(0.08, 0.34, R());
      A.rect(x, z, x + w, z + d, R() < 0.5 ? lt : dk, { a: lerp(0.14, 0.38, R()), rough: lerp(0.36, 0.52, R()), metal: 0.5 });
    }
    // superficies móviles y largueros
    A.line([
      [9.28, 2.42],
      [13.0, 6.42],
      [12.4, 6.42],
    ]);
    A.line([
      [9.24, 2.42],
      [8.8, 2.42],
    ]);
    A.line([
      [14.31, 2.92],
      [13.88, 4.52],
      [14.31, 4.52],
      [13.9, 5.92],
      [14.6, 5.92],
    ]);
    A.line(
      [
        [9.5, 2.72],
        [12.95, 6.42],
        [13.6, 6.42],
        [14.05, 5.95],
        [13.35, 5.9],
        [12.9, 6.3],
      ],
      { d: 0.22 },
    );
    A.rivets(
      [
        [9.7, 2.8],
        [12.8, 6.1],
      ],
      0.09,
    );
    A.rivets(
      [
        [14.2, 2.95],
        [13.45, 5.85],
      ],
      0.09,
    );
    A.line(
      [
        [14.1, 2.95],
        [13.3, 5.9],
      ],
      { d: 0.22 },
    );
    for (let i = 0; i < 6; i++) {
      const z = 2.7 + i * 0.62;
      A.line(
        [
          [sl(z) + 0.1, z],
          [14.1 - (z - 2.9) * 0.27, z],
        ],
        { d: 0.1, h: 100 },
      );
    }
    for (const [x, z] of [
      [11.8, 3.8],
      [13.25, 2.2],
      [11.2, 3.2],
      [12.6, 5],
      [16.8, 2.9],
      [17.5, 3.6],
    ])
      A.dia(x, z, 0.17, 0.24, { d: 0.25 });
    A.line(
      [
        [14.9, 2.25],
        [15.8, 2.25],
      ],
      { d: 0.2 },
    );
    A.line(
      [
        [17.0, 1.95],
        [17.35, 2.3],
        [16.65, 2.5],
      ],
      { d: 0.22 },
    );
  };
  A.region('top', () => {
    surf(true);
    A.fill(
      A.saw(1.5, 0, 1.5, 0.6, 2, 0.13).concat([
        [-0.2, 0.6],
        [-0.2, 0],
      ]),
      '#7b7e81',
      { rough: 0.44, metal: 0.3 },
    );
    A.line(A.saw(1.5, 0, 1.5, 0.6, 2, 0.13)); // radomo
    A.tape(
      [
        [2.42, 0],
        [2.7, 0.33],
        [3.4, 0.52],
        [4.5, 0.64],
        [5.3, 0.56],
        [5.85, 0.22],
        [6.08, 0],
      ],
      0.07,
      lt,
      false,
      0.9,
    );
    A.line(
      [
        [2.38, 0],
        [2.67, 0.36],
        [3.4, 0.56],
        [4.5, 0.68],
        [5.35, 0.6],
        [5.95, 0.2],
        [6.14, 0],
      ],
      { d: 0.16, h: 112 },
    );
    A.line(
      [
        [2.7, 0.42],
        [3.5, 0.68],
        [4.87, 0.8],
        [6.6, 0.8],
        [15.2, 0.8],
      ],
      { d: 0.24 },
    );
    A.line(
      [
        [6.6, 0.3],
        [15.2, 0.27],
      ],
      { d: 0.24 },
    );
    A.line(
      [
        [8.6, 1.33],
        [9.9, 1.33],
        [15, 1.27],
      ],
      { d: 0.26 },
    );
    A.panel(4.95, 0.82, 5.6, 1.35, { n: 1, amp: 0.12 });
    A.mesh([
      [5.5, 0.86],
      [5.95, 0.86],
      [5.75, 1.0],
      [5.42, 1.0],
    ]);
    A.mesh([
      [6.15, 1.5],
      [6.42, 1.5],
      [6.15, 1.12],
      [5.95, 1.2],
    ]);
    A.mesh([...A.saw(6.6, 0.31, 6.6, 0.79, 3, 0.06), ...A.saw(7.35, 0.31, 7.35, 0.79, 3, 0.06).reverse()]);
    for (const [a, b] of [
      [7.5, 8.3],
      [8.3, 9.42],
      [9.42, 10.5],
      [10.5, 11.85],
      [11.85, 13.4],
    ]) {
      A.panel(a, 0.3, b, 1.26, { n: 5, amp: 0.055, tone: (R() - 0.5) * 0.1 });
      A.panel(a + 0.08, 0.02, b - 0.02, 0.26, { n: 1, amp: 0.08, tone: (R() - 0.5) * 0.1 });
    }
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++) A.panel(9.62 + i * 0.22, 0.34 + j * 0.24, 9.82 + i * 0.22, 0.55 + j * 0.24, { n: 1, amp: 0.05, o: { d: 0.42 } }); // compuertas de sangrado
    A.fill(
      [
        [11.95, 0],
        [12.1, 0.16],
        [12.5, 0.16],
        [12.66, 0],
      ],
      '#1b1d20',
      { rough: 0.8, metal: 0.2 },
    );
    A.line(
      [
        [10.15, 0],
        [10.3, 0.14],
        [10.62, 0.14],
        [10.76, 0],
      ],
      { d: 0.5 },
    );
    A.line(
      [
        [9.55, 0],
        [9.65, 0.2],
        [10.2, 0.2],
        [10.32, 0],
      ],
      { d: 0.45, w: 0.016 },
    );
    A.tape(
      [
        [9.36, 0],
        [9.36, 0.27],
        [10.62, 0.19],
        [10.62, 0],
      ],
      0.035,
      '#8d9194',
      false,
      0.8,
    );
    for (let i = 0; i < 3; i++) {
      A.rect(9.42 + i * 0.13, 0.205 - i * 0.0, 9.48 + i * 0.13, 0.255, '#17191b', opt);
      A.rect(10.34 + i * 0.09, 0, 10.38 + i * 0.09, 0.165, i % 2 ? '#17191b' : '#8d9194', opt);
    } // receptáculo de repostaje y sus marcas
    A.dia(10.82, 1.56, 0.3, 0.26, { col: '#2a2d31' });
    A.dia(10.82, 1.56, 0.5, 0.36, { d: 0.3 });
    A.panel(12.3, 1.33, 13.2, 1.8, { n: 2, amp: 0.06, tone: 0.03 });
    A.panel(8.05, 1.5, 9.0, 1.74, { n: 1, amp: 0.05, tone: -0.04, o: { d: 0.5 } });
    A.line(
      [
        [9.95, 1.33],
        [9.65, 1.88],
        [9.3, 1.88],
      ],
      { d: 0.25 },
    );
    A.line(
      [
        [9.4, 1.88],
        [10.1, 2.3],
        [12, 2.3],
        [12.25, 2.02],
        [13.4, 2.02],
      ],
      { d: 0.25 },
    );
    A.line(
      [
        [14.9, 0.3],
        [15.1, 0.64],
        [14.8, 0.95],
        [15.05, 1.25],
      ],
      { d: 0.35 },
    );
    A.panel(16.8, 1.28, 17.4, 1.7, { n: 1, amp: 0.1, tone: 0.04 });
    A.line(
      [
        [13.0, 1.42],
        [17.0, 1.42],
      ],
      { d: 0.3 },
    );
    for (const [x, z] of [
      [4.25, 0.75],
      [7.8, 1.0],
      [9.0, 0.1],
      [13.8, 1.0],
      [14.4, 0.12],
    ])
      A.hex(x, z, 0.17, 0.1, { d: 0.3 });
  });
  A.region('bot', () => {
    surf(false);
    A.fill(
      A.saw(1.42, 0, 1.55, 0.6, 2, 0.13).concat([
        [-0.2, 0.6],
        [-0.2, 0],
      ]),
      '#7d8083',
      { rough: 0.44, metal: 0.3 },
    );
    A.line(A.saw(1.42, 0, 1.55, 0.6, 2, 0.13));
    A.line(
      [
        [1.55, 0.2],
        [4.8, 0.2],
        [6.25, 0.2],
      ],
      { d: 0.3 },
    );
    A.line(
      [
        [1.5, 0.45],
        [3, 0.62],
        [5.1, 0.74],
      ],
      { d: 0.25 },
    );
    for (const x of [2.2, 2.85, 3.6])
      A.line(
        [
          [x, 0.22],
          [x + 0.12, 0.42],
          [x - 0.1, 0.68],
        ],
        { d: 0.3 },
      );
    A.panel(1.6, 0.24, 2.2, 0.44, { n: 1, amp: 0.06, o: { d: 0.4 } });
    A.hex(1.98, 0.33, 0.22, 0.1, { col: '#22252a' });
    A.hex(3.75, 0.06, 0.16, 0.07, { d: 0.35 });
    A.line(
      [
        [6.1, 1.12],
        [6.42, 1.22],
        [5.9, 1.86],
      ],
      { d: 0.32 },
    );
    A.line(
      [
        [6.42, 1.22],
        [5.95, 0.42],
      ],
      { d: 0.32 },
    );
    A.dia(6.52, 0.56, 0.28, 0.34, { d: 0.4 });
    for (const [z0, z1] of [
      [0.012, 0.4],
      [0.4, 1.05],
    ]) {
      A.panel(6.92, z0, 10.98, z1, { n: 2, amp: 0.09, tone: (R() - 0.5) * 0.06, o: { d: 0.5, w: 0.014 } });
    }
    for (let i = 0; i < 9; i++) {
      A.rivets(
        [
          [7.1 + i * 0.43, 0.06],
          [7.1 + i * 0.43, 0.36],
        ],
        0.1,
        0.005,
        0.15,
      );
      A.rivets(
        [
          [7.1 + i * 0.43, 0.45],
          [7.1 + i * 0.43, 1.0],
        ],
        0.1,
        0.005,
        0.15,
      );
    }
    A.panel(7.12, 1.31, 10.36, 1.54, { n: 1, amp: 0.08, o: { d: 0.5 } });
    A.panel(7.12, 1.54, 10.36, 1.77, { n: 1, amp: 0.08, o: { d: 0.5 } });
    A.panel(10.48, 1.3, 10.98, 1.62, { n: 1, amp: -0.1, tone: 0.03 });
    A.panel(11.12, 1.42, 12.42, 2.36, { n: 2, amp: 0.09, o: { d: 0.5 } });
    A.line(
      [
        [11.2, 1.0],
        [12.25, 1.0],
        [12.4, 1.42],
      ],
      { d: 0.5 },
    );
    for (const [x, z, w, h] of [
      [11.55, 0.55, 0.42, 0.46],
      [12.15, 0.5, 0.56, 0.58],
      [12.7, 0.62, 0.36, 0.36],
    ]) {
      A.mesh([
        [x - w / 2, z],
        [x, z - h / 2],
        [x + w / 2, z],
        [x, z + h / 2],
      ]);
    }
    A.hex(12.72, 0.16, 0.4, 0.18, { d: 0.35 });
    A.line(
      [
        [11.2, 0.02],
        [11.4, 0.3],
        [12, 0.02],
      ],
      { d: 0.3 },
    );
    A.line(
      [
        [13, 0.95],
        [13.8, 0],
      ],
      { d: 0.3 },
    );
    A.hex(12.85, 1.5, 0.34, 0.22, { d: 0.35 });
    A.panel(13.75, 1.2, 15.35, 1.74, { n: 3, amp: 0.06, tone: 0.03 });
    A.hex(15.6, 1.45, 0.4, 0.3, { d: 0.3 });
    A.line(
      [
        [12.5, 1.18],
        [17, 1.18],
      ],
      { d: 0.25 },
    );
    A.line(
      [
        [12.5, 1.78],
        [18, 1.72],
      ],
      { d: 0.25 },
    );
    for (const [x, z] of [
      [10.55, 3.25],
      [12.0, 3.3],
      [12.75, 3.3],
    ])
      A.dia(x, z, 0.26, 0.13, { d: 0.3 });
    for (const z of [2.5, 5.45])
      A.fill(
        Array.from({ length: 20 }, (_, i) => [14.7 + Math.cos((i / 20) * TAU) * (z > 3 ? 0.5 : 0.62), z + Math.sin((i / 20) * TAU) * 0.17]),
        '#646c74',
        { rough: 0.45, metal: 0.4, a: 0.8 },
      );
  });
  A.region('side', () => {
    A.rect(-1, 0, 21, 6, base, opt);
    const up = z => z;
    A.blob(
      [
        [14.05, 2.55],
        [15.2, 2.45],
        [16.45, 2.6],
        [16.3, 3.3],
        [15.95, 3.9],
        [15.75, 4.55],
        [15.2, 4.7],
        [14.95, 4.1],
        [14.6, 3.5],
      ],
      '#5b5d61',
      { seed: 5, wob: 0.09, blur: 0.018 },
    );
    A.blob(
      [
        [5.2, 2.1],
        [6.6, 1.95],
        [7.9, 2.0],
        [7.6, 1.6],
        [6.2, 1.5],
      ],
      '#74777a',
      { a: 0.7, seed: 8, wob: 0.1 },
    );
    const P = (s, x) => [x, 2.32 + s * 0.883],
      LE = s => 13 + s * 0.4057,
      TE = s => 17.02 - s * 0.447; // deriva proyectada
    A.tape([P(0, LE(0)), P(3.13, LE(3.13)), P(3.13, TE(3.13)), P(0, TE(0))], 0.34, lt, false, 0.85);
    A.line([P(0.02, 13.3), P(2.86, 14.48), P(2.86, TE(2.86))]);
    A.line([P(0.32, 15.98), P(2.86, 14.95)], { d: 0.4 });
    A.line([P(0.32, 15.98), P(0.32, 16.85)], { d: 0.4 });
    A.line([P(0.3, 13.5), P(0.3, 15.9)], { d: 0.22 });
    A.rivets([P(0.4, 15.85), P(2.8, 14.85)], 0.08);
    A.rivets([P(0.4, 13.55), P(2.8, 14.55)], 0.08);
    for (const s of [0.95, 1.6, 2.2]) A.line([P(s, LE(s) + 0.3), P(s, 15.75 - (s - 0.5) * 0.4)], { d: 0.1, h: 100 });
  });
  return { mott: 0.0025, streak: 0.012, grain: 0.004, bump: 1.7, rn: 0.16 };
}
/* ------------------------------------------------------------------ F-35 */
function paintF35(A) {
  const R = rng(35),
    base = '#54575a',
    dk = '#4b4e51',
    tp = '#65696c',
    opt = { rough: 0.56, metal: 0.3 };
  A.tapeK = [0.42, 0.28, 0.7];
  const W = up => {
    A.rect(-1, -0.2, 17, 6, base, opt);
    const t = (p, w = 0.07, c = false) => {
      A.tape(p, w, tp, c, 0.8);
    };
    t(
      [
        [8.05, 2.35],
        [10.03, 5.335],
        [11.57, 5.335],
        [12.45, 1.85],
      ],
      0.16,
    );
    t(
      [
        [12.87, 1.72],
        [14.12, 3.65],
        [15.03, 3.65],
        [15.68, 1.0],
      ],
      0.13,
    );
    t(
      [
        [4.65, 1.66],
        [7.1, 1.77],
        [7.85, 2.14],
        [8.05, 2.35],
      ],
      0.1,
    );
    t(
      [
        [8.42, 2.4],
        [10.34, 5.24],
      ],
      0.06,
    );
    A.line(
      [
        [8.42, 2.4],
        [10.34, 5.24],
        [9.95, 5.24],
      ],
      { d: 0.4 },
    );
    A.line(
      [
        [11.72, 1.9],
        [11.0, 4.73],
        [11.72, 4.73],
      ],
      { d: 0.4 },
    );
    t(
      [
        [11.6, 1.9],
        [10.88, 4.75],
        [11.7, 4.78],
      ],
      0.06,
    );
    t(
      [
        [8.6, 2.35],
        [11.55, 2.35],
      ],
      0.05,
    );
    t(
      [
        [9.1, 3.2],
        [11.35, 3.2],
      ],
      0.045,
    );
    t(
      [
        [9.75, 4.15],
        [11.1, 4.15],
      ],
      0.045,
    );
    t(
      [
        [10.6, 5.0],
        [11.45, 5.0],
      ],
      0.045,
    );
    A.rivets(
      [
        [8.7, 2.5],
        [10.3, 4.95],
      ],
      0.08,
    );
    A.rivets(
      [
        [11.45, 2],
        [10.8, 4.6],
      ],
      0.08,
    );
    t(
      [
        [13.6, 1.75],
        [14.75, 3.4],
      ],
      0.045,
    );
    A.line(
      [
        [14.1, 1.72],
        [14.32, 0.84],
      ],
      { d: 0.4 },
    );
  };
  const box = (x0, z0, x1, z1, n = 2, amp = 0.08, tone = 0) => A.panel(x0, z0, x1, z1, { n, amp, tone, tape: tp, tw: 0.055, o: { d: 0.12 } });
  A.region('top', () => {
    W(true);
    A.fill(
      [
        [-0.2, 0],
        [1.42, 0],
        [1.6, 0.22],
        [1.45, 0.6],
        [-0.2, 0.6],
      ],
      '#5a5f63',
      { rough: 0.47, metal: 0.24 },
    );
    A.tape(
      [
        [1.42, 0],
        [1.6, 0.22],
        [1.45, 0.6],
      ],
      0.06,
      tp,
    );
    A.line([
      [1.45, 0],
      [1.63, 0.22],
      [1.48, 0.6],
    ]);
    A.tape(
      [
        [1.66, 0],
        [1.98, 0.36],
        [2.6, 0.57],
        [3.5, 0.71],
        [3.92, 0.69],
        [4.3, 0.34],
        [4.38, 0],
      ],
      0.07,
      tp,
      false,
      0.9,
    );
    A.line(
      [
        [1.62, 0],
        [1.95, 0.4],
        [2.6, 0.61],
        [3.5, 0.75],
        [3.95, 0.73],
        [4.35, 0.36],
        [4.43, 0],
      ],
      { d: 0.18, h: 112 },
    );
    box(4.45, 0.02, 5.95, 0.55, 2, 0.07, 0.02);
    box(6.05, 0.02, 7.5, 0.5, 2, 0.07, -0.03);
    box(7.6, 0.02, 9.2, 0.52, 2, 0.08, 0.02);
    box(9.3, 0.02, 11.2, 0.52, 2, 0.08, -0.02);
    box(11.3, 0.02, 12.9, 0.48, 2, 0.08, 0.02);
    box(5.0, 0.62, 6.6, 1.05, 2, 0.07);
    box(6.7, 0.62, 8.4, 1.02, 2, 0.07, -0.03);
    box(10.6, 0.6, 12.2, 1.1, 2, 0.08);
    box(5.1, 1.12, 7.0, 1.6, 2, 0.08);
    box(9.3, 1.45, 11.0, 2.1, 3, 0.07, 0.02);
    box(7.6, 1.5, 9.1, 2.0, 2, 0.08);
    A.line(
      [
        [6.35, 0],
        [6.47, 0.17],
        [7.0, 0.17],
        [7.12, 0],
      ],
      { d: 0.5, w: 0.016 },
    );
    A.hex(9.97, 0.77, 0.48, 0.32, { d: 0.4 });
    A.hex(5.9, 0.3, 0.22, 0.14, { d: 0.3 });
    A.mesh([
      [9.72, 1.18],
      [9.85, 1.06],
      [10.05, 1.06],
      [10.18, 1.18],
      [10.05, 1.3],
      [9.85, 1.3],
    ]);
    A.tape(A.saw(13.2, 0, 13.2, 0.66, 5, 0.1), 0.05, tp);
    A.line(A.saw(13.25, 0, 13.25, 0.66, 5, 0.1), { d: 0.4 });
  });
  A.region('bot', () => {
    W(false);
    A.fill(
      [
        [-0.2, 0],
        [1.2, 0],
        [1.4, 0.2],
        [1.3, 0.6],
        [-0.2, 0.6],
      ],
      '#5a5f63',
      { rough: 0.47, metal: 0.24 },
    );
    A.tape(
      [
        [1.2, 0],
        [1.4, 0.2],
        [1.3, 0.6],
      ],
      0.06,
      tp,
    );
    box(2.45, 0.012, 3.95, 0.25, 1, 0.07);
    box(4.1, 0.02, 5.6, 0.3, 1, 0.08, 0.02);
    A.tape(
      [
        [4.0, 0.32],
        [6.1, 0.4],
      ],
      0.05,
      tp,
    );
    box(5.4, 0.5, 6.2, 1.15, 2, 0.08);
    A.panel(6.3, 0.62, 10.4, 1.2, { n: 2, amp: 0.1, tape: tp, tw: 0.06, o: { d: 0.5, w: 0.014 } });
    A.panel(6.3, 0.2, 10.4, 0.62, { n: 2, amp: 0.1, tape: tp, tw: 0.06, o: { d: 0.5, w: 0.014 } });
    for (let i = 1; i < 8; i++)
      A.rivets(
        [
          [6.4 + i * 0.5, 0.25],
          [6.4 + i * 0.5, 1.15],
        ],
        0.1,
        0.005,
        0.14,
      );
    A.panel(9.35, 1.42, 10.75, 2.3, { n: 2, amp: 0.09, tape: tp, tw: 0.055, o: { d: 0.5 } });
    box(10.6, 0.1, 12.1, 0.62, 2, 0.08, 0.02);
    box(10.55, 0.75, 12, 1.3, 2, 0.08);
    A.hex(11.2, 0.35, 0.32, 0.2, { col: '#24272b' });
    A.hex(12.5, 0.3, 0.36, 0.22, { d: 0.4 });
    box(12.3, 1.1, 13.7, 1.6, 2, 0.06);
    A.tape(A.saw(13.05, 0, 13.05, 0.66, 5, 0.1), 0.05, tp);
  });
  A.region('side', () => {
    A.rect(-1, 0, 17, 5, base, opt);
    A.tape(
      [
        [1.2, 0.9],
        [1.42, 1.6],
        [1.25, 2.3],
      ],
      0.06,
      tp,
    );
    for (const [x, y, w, h] of [
      [3.5, 1.72, 0.56, 0.42],
      [3.5, 1.32, 0.5, 0.36],
      [5.85, 1.45, 0.6, 0.34],
      [2.55, 1.55, 0.5, 0.34],
    ]) {
      const c = 0.07,
        q = [
          [x - w / 2 + c, y - h / 2],
          [x + w / 2 - c, y - h / 2],
          [x + w / 2, y - h / 2 + c],
          [x + w / 2, y + h / 2 - c],
          [x + w / 2 - c, y + h / 2],
          [x - w / 2 + c, y + h / 2],
          [x - w / 2, y + h / 2 - c],
          [x - w / 2, y - h / 2 + c],
        ];
      A.line(q, { close: true, d: 0.22 });
    }
    A.panel(6.45, 1.25, 7.95, 1.62, { n: 2, amp: 0.07, tape: tp, tw: 0.035, o: { d: 0.16 } });
    A.panel(8.1, 1.2, 9.2, 1.7, { n: 2, amp: 0.07, tape: tp, tw: 0.035, o: { d: 0.16 } });
    A.panel(11.4, 1.6, 13, 1.95, { n: 2, amp: 0.06, tape: tp, tw: 0.035, o: { d: 0.16 } });
    A.tape(
      [
        [1.4, 2.02],
        [4.1, 2.12],
      ],
      0.04,
      tp,
    );
    const P = (s, x) => [x, 2.18 + s * 0.9367],
      LE = s => 11.62 + s * 0.8255,
      TE = s => 13.98 + s * 0.417;
    A.tape([P(0, LE(0)), P(2.35, LE(2.35)), P(2.35, TE(2.35)), P(0, TE(0))], 0.17, tp, false, 0.85);
    A.tape([P(0.2, 13.4), P(2.16, 14.36), P(2.16, 14.8)], 0.055, tp);
    A.line([P(0.22, 13.52), P(2.16, 14.46), P(2.16, 14.88)], { d: 0.4 });
    A.line([P(0.22, 13.52), P(0.22, 14.05)], { d: 0.4 });
    A.tape([P(0.25, 12.1), P(0.25, 13.4)], 0.05, tp);
    A.tape([P(1.2, 12.9), P(1.2, 13.9)], 0.045, tp);
    A.rivets([P(0.3, 13.4), P(2.1, 14.3)], 0.08);
  });
  return { mott: 0.0025, streak: 0.012, grain: 0.004, bump: 1.6, rn: 0.16, weep: 0.6 };
}
/* ------------------------------------------------------------------ Su-57 */
function paintSu57(A) {
  A.autoRiv = true;
  const R = rng(57),
    dk = '#2e343c',
    md = '#59626c',
    lt = '#949ea6',
    sky = '#8a99a7',
    diel = '#8d969c',
    opt = { rough: 0.52, metal: 0.16 };
  const n1 = tileNoise(128, 4, 8, 5),
    nz = (x, z) => n1[(((z * 7.3 + 400) | 0) & 127) * 128 + (((x * 3.1 + 400) | 0) & 127)];
  const pix = (edge, x0, x1, z0, z1, c, m, cw = 0.19, ch = 0.082) => {
    // camuflaje digital multiescala: masas grandes y racimos de celdas pequeñas en la frontera
    const big = (x, z) => nz(x * 0.9 + 7, z * 1.1 + 3) - 0.5,
      put = (x, z, w, h, col) => A.rect(x - 0.008, z - 0.008, x + w + 0.008, z + h + 0.008, col, opt);
    for (let z = z0; z < z1; z += ch) {
      const s = ((Math.floor(z / ch) * 0.37) % 1) * cw;
      for (let x = x0 - s; x < x1; x += cw) {
        const e = edge(x + cw / 2, z + ch / 2) + big(x, z) * 0.75,
          d = e + (nz(x, z) - 0.5) * 1.15;
        if (d > 0.3) {
          put(x, z, cw, ch, c);
          if (nz(x + 11, z + 53) > 0.8) put(x + cw * 0.3, z, cw * 0.45, ch * 0.5, m);
        } else if (d > -0.62) {
          const n = 2;
          for (let a = 0; a < n; a++)
            for (let b = 0; b < 2; b++) {
              const X = x + (cw * a) / n,
                Z = z + (ch * b) / 2,
                q = e + (nz(X * 2.3 + 19, Z * 3.1 + 5) - 0.5) * 1.35;
              if (q > 0) put(X, Z, cw / n, ch / 2, c);
              else if (q > -0.3) put(X, Z, cw / n, ch / 2, m);
            }
        }
      }
    }
  };
  const lin = (t, x) => {
    if (x <= t[0][0]) return t[0][1];
    for (let i = 0; i < t.length - 1; i++) if (x <= t[i + 1][0]) return lerp(t[i][1], t[i + 1][1], (x - t[i][0]) / (t[i + 1][0] - t[i][0]));
    return t[t.length - 1][1];
  };
  const wingL = up => {
    A.line(
      [
        [10.6, 3.12],
        [14.26, 6.32],
        [13.55, 6.32],
      ],
      { d: 0.45 },
    );
    A.line(
      [
        [15.44, 3.0],
        [15.13, 4.95],
        [15.95, 4.95],
      ],
      { d: 0.45 },
    );
    A.line(
      [
        [15.13, 4.95],
        [15.4, 6.32],
        [15.75, 6.32],
      ],
      { d: 0.45 },
    );
    A.line(
      [
        [9.9, 3.1],
        [15.2, 3.05],
      ],
      { d: 0.3 },
    );
    for (const z of [3.7, 4.4, 5.1, 5.8])
      A.line(
        [
          [9.9 + (z - 3.1) * 1.13 + 0.75, z],
          [15.1, z],
        ],
        { d: 0.13, h: 95 },
      );
    A.line(
      [
        [13.4, 3.1],
        [14.6, 6.3],
      ],
      { d: 0.18 },
    );
    A.line(
      [
        [12.1, 3.1],
        [14.4, 6.2],
      ],
      { d: 0.16 },
    );
    A.rivets(
      [
        [10.8, 3.2],
        [14.2, 6.2],
      ],
      0.1,
    );
    A.rivets(
      [
        [15.3, 3.1],
        [15.0, 4.9],
        [15.25, 6.2],
      ],
      0.1,
    );
    A.rivets(
      [
        [13.32, 3.2],
        [14.5, 6.2],
      ],
      0.1,
    );
    A.line(
      [
        [16.93, 2.02],
        [16.93, 2.95],
        [15.36, 2.95],
      ],
      { d: 0.4 },
    );
    for (let i = 0; i < 5; i++)
      A.line(
        [
          [16.4 + i * 0.28, 3 + i * 0.3],
          [18.72 - i * 0.03, 2.7 + i * 0.45],
        ],
        { d: 0.14, h: 95 },
      );
    A.line(
      [
        [7.35, 1.06],
        [8.2, 2.6],
      ],
      { d: 0.5, w: 0.016 },
    );
  };
  A.region('top', () => {
    A.rect(-1, -0.2, 21, 8, lt, opt);
    const E = [
      [1.9, 0.12],
      [2.6, 0.42],
      [4, 0.62],
      [5.5, 0.72],
      [7, 0.82],
      [8.5, 1.1],
      [9.6, 1.55],
      [10.6, 2.15],
      [11.6, 2.75],
      [12.3, 3.5],
      [13, 4.35],
      [13.8, 5.0],
      [14.5, 5.55],
      [15.1, 5.45],
      [15.6, 4.7],
      [16.4, 4.2],
      [16.8, 3.3],
      [17.2, 2.9],
      [17.6, 0.75],
      [18.3, 0.45],
      [18.9, 0.2],
      [19.3, -0.6],
    ];
    {
      // lóbulo central + islas y cortes angulosos (rombos girados) que rompen la simetría, como en las células de serie
      const D = [
          [8.9, 1.95, 1.0, 0.34, 0.5],
          [11.0, 3.35, 0.9, 0.36, 0.9],
          [12.9, 5.35, 0.75, 0.34, 0.8],
          [15.1, 6.05, 0.5, 0.3, 0],
          [17.9, 3.3, 0.8, 0.55, 0.5],
          [17.4, 4.3, 0.5, 0.3, 0.2],
        ],
        Lt = [
          [13.2, 3.35, 1.15, 0.34, 0.75],
          [14.6, 4.35, 0.8, 0.3, 0.6],
          [10.4, 1.35, 0.9, 0.22, 0.4],
          [15.0, 3.0, 0.7, 0.22, 0],
          [8.2, 0.72, 0.7, 0.14, 0],
          [16.5, 2.55, 0.55, 0.26, 0.5],
        ];
      const rh = (L, x, z) => {
        let m = -9;
        for (const [a, b, u, v, r] of L) {
          const c = Math.cos(r),
            s = Math.sin(r),
            p = (x - a) * c + (z - b) * s,
            q = -(x - a) * s + (z - b) * c;
          m = Math.max(m, 1 - Math.abs(p) / u - Math.abs(q) / v);
        }
        return m;
      };
      pix(
        (x, z) => {
          const e = lin(E, x) - z;
          return Math.min(Math.max(e, rh(D, x, z) * 0.8), -rh(Lt, x, z) * 0.8 + 0.02 + Math.max(0, 0.0));
        },
        1.95,
        19.6,
        -0.1,
        6.4,
        dk,
        md,
      );
    }
    {
      // hombro del fuselaje delantero: la proyección en planta estira las celdas; se avanza por longitud de arco
      const W0 = [
          [1.9, 0.585],
          [3, 0.745],
          [4, 0.84],
          [5, 0.9],
          [5.95, 0.945],
          [7.35, 1.06],
        ],
        cw = 0.19,
        ch = 0.082,
        H = 0.62;
      for (let x = 1.95; x < 7.3; x += cw) {
        const w = lin(W0, x + cw / 2);
        let z = 0;
        const th0 = 0.75;
        for (let t = th0; t < 1.53;) {
          const ds = Math.hypot(w * Math.cos(t), H * Math.sin(t)),
            dt = ch / ds,
            za = w * Math.sin(t),
            zb = w * Math.sin(Math.min(1.57, t + dt)),
            arc = t * 0.8,
            e = lin(E, x) - za + (nz(x * 0.9 + 7, arc * 1.1 + 3) - 0.5) * 0.75 + (nz(x, arc * 3) - 0.5) * 1.0,
            sh = (((t * 97) | 0) % 3) * 0.03;
          A.rect(x + sh - 0.002, za - 0.001, x + sh + cw + 0.002, zb + 0.002, e > 0.02 ? dk : e > -0.1 ? md : lt, opt);
          t += dt;
        }
      }
    }
    A.rect(-0.3, -0.1, 1.9, 1, diel, { rough: 0.5, metal: 0 });
    A.line(
      [
        [1.9, 0],
        [1.9, 1],
      ],
      { d: 0.4 },
    );
    for (const k of [0.12, 0.38, 0.64, 0.88])
      A.line(
        [
          [0.85, 0.33 * k],
          [1.2, 0.44 * k],
          [1.6, 0.53 * k],
        ],
        { d: 0.2, riv: false },
      ); // radomo dieléctrico con tiras desviadoras de rayos
    A.tape(
      [
        [5.95, 0.945],
        [7.65, 2.45],
        [9.9, 3.1],
        [14.35, 7.05],
        [15.35, 7.05],
        [15.72, 6.57],
      ],
      0.2,
      '#b0b9bf',
      false,
      0.9,
    );
    A.tape(
      [
        [16.35, 3.82],
        [17.7, 5],
        [18.5, 4.75],
        [18.83, 2.45],
      ],
      0.16,
      '#b0b9bf',
      false,
      0.9,
    );
    A.rect(13.9, 6.5, 15.8, 7.2, '#aab3b9', opt);
    A.line(
      [
        [13.75, 6.5],
        [15.7, 6.5],
      ],
      { d: 0.35 },
    );
    wingL(true);
    for (const x of [2.7, 5.95, 6.8, 7.9, 9.1, 10.3, 11.5, 12.7, 13.9, 15.1, 16.3])
      A.line(
        [
          [x, 0],
          [x, x < 7 ? 0.9 : lerp(1, 2, clamp((x - 7) / 2))],
        ],
        { d: 0.26 },
      );
    A.line(
      [
        [5.95, 0.5],
        [9, 0.62],
        [16.5, 0.72],
      ],
      { d: 0.3 },
    );
    A.line(
      [
        [8.2, 1.05],
        [11, 1.95],
        [16.6, 1.95],
      ],
      { d: 0.28 },
    );
    A.line(
      [
        [8.3, 1.9],
        [9.9, 2.5],
        [13.5, 2.6],
      ],
      { d: 0.22 },
    );
    for (const x of [8.3, 9.3, 10.4, 11.5, 12.7])
      A.line(
        [
          [x, 1.2],
          [x, 2.6],
        ],
        { d: 0.18 },
      );
    for (const [x, z] of [
      [13.05, 1.3],
      [14.0, 1.0],
      [15.4, 1.7],
      [14.4, 1.75],
    ])
      A.rect(x, z, x + 0.34, z + 0.22, '#2b3440', { rough: 0.6, metal: 0.3 });
    A.panel(12.9, 0.9, 14.7, 1.75, { n: 1, amp: 0, tone: 0.02 });
    A.rect(13.8, 1.95, 14.1, 2.2, '#454e57', opt);
    for (const x of [7.0, 9.0, 11.3, 16.6]) A.rect(x, 0, x + 0.06, 0.13, '#66707a', opt);
    A.mesh([
      [14.75, 0],
      [14.75, 0.13],
      [15.02, 0.13],
      [15.02, 0],
    ]);
    A.rivets(
      [
        [6, 0.55],
        [16.4, 0.76],
      ],
      0.08,
    );
    A.rect(16.2, 0.82, 16.7, 1.9, '#5a564f', { rough: 0.4, metal: 0.85, a: 0.8 });
    A.line(
      [
        [16.2, 0.82],
        [16.2, 1.9],
      ],
      { d: 0.4 },
    );
    A.tape(
      [
        [2.6, 0],
        [2.95, 0.36],
        [3.6, 0.53],
        [4.6, 0.61],
        [5.3, 0.5],
        [5.85, 0.1],
      ],
      0.05,
      '#8fa0ae',
      false,
      0.7,
    );
  });
  A.region('bot', () => {
    A.rect(-1, -0.2, 21, 8, sky, opt);
    for (let z = 0; z < 6.9; z += 0.092) {
      const s2 = ((Math.floor(z / 0.092) * 0.37) % 1) * 0.21;
      for (let x = 1.95 - s2; x < 18.9; x += 0.21) {
        const u = n1[(((z * 5.1 + 90) | 0) & 127) * 128 + (((x * 2.3 + 60) | 0) & 127)],
          v = n1[(((z * 19 + 30) | 0) & 127) * 128 + (((x * 11 + 20) | 0) & 127)];
        if (u * 0.72 + v * 0.28 > 0.585) A.rect(x, z, x + 0.213, z + 0.095, '#a5afb6', opt);
        else if (u * 0.72 + v * 0.28 < 0.37) A.rect(x, z, x + 0.213, z + 0.095, '#74818d', opt);
      }
    }
    A.rect(-0.3, -0.1, 1.9, 1, diel, { rough: 0.5, metal: 0 });
    A.line(
      [
        [1.9, 0],
        [1.9, 1],
      ],
      { d: 0.4 },
    );
    A.tape(
      [
        [5.95, 0.945],
        [7.65, 2.45],
        [9.9, 3.1],
        [14.35, 7.05],
        [15.35, 7.05],
        [15.72, 6.57],
      ],
      0.18,
      '#aab4bb',
      false,
      0.85,
    );
    wingL(false);
    A.panel(7.52, 0.012, 12.11, 0.53, { n: 3, amp: 0.08, o: { d: 0.55, w: 0.015 } });
    A.panel(12.72, 0.012, 17.21, 0.56, { n: 3, amp: 0.08, o: { d: 0.55, w: 0.015 } });
    A.line(
      [
        [4.5, 0.3],
        [6.4, 0.3],
        [6.5, 0.15],
        [6.4, 0],
      ],
      { d: 0.5 },
    );
    A.line(
      [
        [4.45, 0],
        [4.55, 0.3],
      ],
      { d: 0.5 },
    );
    A.line(
      [
        [7.4, 0.56],
        [17.4, 0.66],
      ],
      { d: 0.3 },
    );
    for (let i = 0; i < 10; i++) {
      A.rivets(
        [
          [7.7 + i * 0.47, 0.05],
          [7.7 + i * 0.47, 0.5],
        ],
        0.09,
        0.005,
        0.16,
      );
      A.rivets(
        [
          [12.9 + i * 0.46, 0.05],
          [12.9 + i * 0.46, 0.52],
        ],
        0.09,
        0.005,
        0.16,
      );
    }
    A.rect(11.02, 0.2, 11.45, 0.3, '#1c2025', { rough: 0.7, metal: 0.2 });
    for (const x of [9.6, 10.5, 11.6, 12.9, 14.2, 15.4])
      A.line(
        [
          [x, 0.7],
          [x, 2.0],
        ],
        { d: 0.28 },
      );
    A.mesh(
      [
        [9.75, 1.0],
        [10.27, 1.0],
        [10.27, 1.52],
        [9.75, 1.52],
      ],
      0.06,
    );
    A.line(
      [
        [10.3, 1.0],
        [16.5, 1.0],
      ],
      { d: 0.2 },
    );
    A.line(
      [
        [10.3, 1.65],
        [16.5, 1.65],
      ],
      { d: 0.2 },
    );
    A.line(
      [
        [11.95, 2.08],
        [13.1, 2.08],
        [13.1, 2.5],
        [11.95, 2.5],
      ],
      { d: 0.5, close: true },
    );
    A.line(
      [
        [9.38, 2.56],
        [12.45, 2.56],
        [12.45, 2.86],
        [9.38, 2.86],
      ],
      { d: 0.5, close: true },
    );
    A.rect(16.2, 0.82, 16.7, 1.9, '#5a564f', { rough: 0.4, metal: 0.85, a: 0.8 });
    A.rect(3.55, 0, 3.85, 0.09, '#66707a', opt);
    for (const [x, z] of [
      [2.35, 0],
      [18.9, 0],
    ])
      A.rect(x - 0.12, 0, x + 0.14, 0.1, '#66707a', opt);
    for (const [x, z] of [
      [14.4, 3.65],
      [14.9, 5.1],
    ])
      A.fill(
        Array.from({ length: 22 }, (_, i) => [x + Math.cos((i / 22) * TAU) * 0.62, z + Math.sin((i / 22) * TAU) * 0.12]),
        '#7f8f9d',
        { rough: 0.45, metal: 0.16 },
      );
  });
  A.region('side', () => {
    A.rect(-1, 0, 21, 6, sky, opt);
    A.rect(-1, 2.02, 21, 6, lt, opt);
    const E = [
      [1.95, 2.35],
      [2.6, 2.28],
      [4, 2.22],
      [5, 2.3],
      [6.5, 2.22],
      [8, 2.25],
      [10, 2.15],
      [14, 2.1],
      [19, 2.3],
      [20, 2.6],
    ];
    pix((x, z) => (z - lin(E, x)) * 1.8, 1.95, 14, 1.9, 3.4, dk, md, 0.26, 0.1);
    A.rect(-0.3, 0.8, 1.9, 2.6, diel, { rough: 0.5, metal: 0 });
    A.line(
      [
        [1.9, 0.8],
        [1.9, 2.6],
      ],
      { d: 0.4 },
    );
    for (const [a, b] of [
      [1.6, 1.46],
      [1.67, 1.62],
      [1.86, 2.02],
      [1.92, 2.16],
    ])
      A.line(
        [
          [0.85, lerp(a, 1.77, 0.12)],
          [1.6, b],
        ],
        { d: 0.2, riv: false },
      );
    for (const x of [2.7, 3.3, 4.6, 5.95, 7.2])
      A.line(
        [
          [x, 1.3],
          [x, 2.5],
        ],
        { d: 0.28 },
      );
    A.panel(2.9, 1.5, 3.9, 1.85, { n: 1, amp: 0.05 });
    A.panel(4.05, 1.5, 5.2, 1.85, { n: 1, amp: 0.05 });
    A.rivets(
      [
        [2.7, 1.45],
        [7.2, 1.52],
      ],
      0.08,
    );
    for (const x of [10.6, 12, 13.4, 14.8])
      A.line(
        [
          [x, 1],
          [x, 2.05],
        ],
        { d: 0.26 },
      );
    // deriva: silueta oscura escalonada
    A.rect(13.4, 2.45, 18.9, 5, lt, opt);
    pix(
      (x, y) => 0.5 - Math.abs(x - 16.15 - (3.4 - y) * 0.05) * (y < 3.0 ? 0.55 : 0.95) - Math.max(0, y - 3.75) * 1.5,
      14.6,
      17.6,
      2.5,
      4.2,
      dk,
      md,
      0.26,
      0.1,
    );
    A.tape(
      [
        [14.62, 2.74],
        [16.2, 4.6],
        [16.84, 4.6],
        [17.42, 2.74],
      ],
      0.16,
      '#b0b9bf',
      false,
      0.9,
    );
    A.line(
      [
        [15.0, 2.78],
        [17.3, 2.78],
      ],
      { d: 0.4 },
    );
    A.line(
      [
        [15.9, 4.28],
        [16.95, 4.28],
      ],
      { d: 0.3 },
    );
    A.rivets(
      [
        [15.2, 2.9],
        [16.3, 4.2],
      ],
      0.09,
    );
    A.rivets(
      [
        [16.3, 4.2],
        [17.1, 2.9],
      ],
      0.09,
    );
    A.line(
      [
        [15.6, 2.8],
        [16.5, 4.25],
      ],
      { d: 0.16 },
    );
  });
  return { mott: 0.008, streak: 0.024, grain: 0.008, bump: 1.5, rn: 0.28, weep: 0.9 };
}
export const PAINT = { f22: paintF22, f35: paintF35, su57: paintSu57 };

/* ----------------------------------------------------------- Calcas y pantallas */
const star5 = (x, cx, cy, r, rot = -Math.PI / 2) => {
  x.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = rot + (i * Math.PI) / 5,
      q = i % 2 ? r * 0.382 : r;
    x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * q, cy + Math.sin(a) * q);
  }
  x.closePath();
};
export function decalTexture(id) {
  // 4×2 celdas de 256
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const x = c.getContext('2d'),
    T = (t, cx, cy, s, f, col, w = 900, mw = 236) => {
      x.font = `${w} ${s}px "Arial Narrow","Helvetica Neue",Arial,sans-serif`;
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillStyle = col;
      x.fillText(t, cx, cy, mw);
    }; // ancho máximo: la fuente de reserva puede ser más ancha
  if (id === 'su57') {
    for (const [cx, cy] of [[128, 128]]) {
      x.lineJoin = 'miter';
      star5(x, cx, cy + 6, 118);
      x.strokeStyle = '#1d3f8f';
      x.lineWidth = 9;
      x.stroke();
      star5(x, cx, cy + 6, 110);
      x.fillStyle = '#f2f2ee';
      x.fill();
      star5(x, cx, cy + 6, 88);
      x.fillStyle = '#c3171c';
      x.fill();
    }
    x.font = '900 190px "Arial Narrow",Arial';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.lineWidth = 14;
    x.strokeStyle = '#eef0f1';
    x.strokeText('57', 384, 134);
    x.fillStyle = '#25374f';
    x.fillText('57', 384, 134);
    T('RF-81057', 640, 128, 58, 0, '#25374f');
    T('ВКС РОССИИ', 896, 128, 42, 0, '#25374f');
  } else {
    const g = id === 'f22' ? '#8b8f91' : '#777b7f',
      cx = 128,
      cy = 128;
    x.strokeStyle = g;
    x.fillStyle = g;
    x.lineWidth = 7;
    x.beginPath();
    x.arc(cx, cy, 62, 0, TAU);
    x.stroke();
    x.save();
    star5(x, cx, cy, 60);
    x.fill();
    x.restore();
    for (const s of [-1, 1]) {
      x.strokeRect(s > 0 ? cx + 64 : cx - 122, cy - 28, 58, 40);
      x.fillRect(s > 0 ? cx + 64 : cx - 122, cy - 13, 58, 10);
    }
    T(id === 'f22' ? 'FF' : 'HL', 384, 128, 200, 0, g);
    T('AF', 548, 94, 66, 0, g, 900, 74);
    T(id === 'f22' ? '05' : '17', 548, 162, 66, 0, g, 900, 74);
    T(id === 'f22' ? '085' : '262', 674, 128, 122, 0, g, 900, 168);
    x.save();
    x.fillStyle = g;
    x.beginPath();
    x.moveTo(800, 60);
    x.lineTo(992, 60);
    x.lineTo(960, 196);
    x.lineTo(832, 196);
    x.closePath();
    x.globalAlpha = 0.75;
    x.fill();
    x.restore();
    T('U.S. AIR FORCE', 896, 236, 30, 0, g);
  }
  // rótulos de servicio
  const S = id === 'su57' ? ['НЕ СТАНОВИТЬСЯ', 'ОПАСНО', 'ЗАЗЕМЛЕНИЕ'] : ['NO STEP', 'DANGER · INTAKE', 'RESCUE ▶'];
  const k = id === 'su57' ? '#5b2a2c' : id === 'f22' ? '#4a4d50' : '#8a8e91';
  T(S[0], 128, 320, 34, 0, k, 700);
  T(S[1], 384, 320, 30, 0, id === 'su57' ? '#a02626' : k, 700);
  x.strokeStyle = id === 'su57' ? '#a02626' : k;
  x.lineWidth = 5;
  x.strokeRect(262, 290, 244, 60);
  T(S[2], 640, 320, 34, 0, k, 700);
  x.beginPath();
  x.moveTo(896, 270);
  x.lineTo(946, 360);
  x.lineTo(846, 360);
  x.closePath();
  x.lineWidth = 8;
  x.stroke();
  T('EJECT', 896, 338, 22, 0, k, 700);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
/** Atlas de pantallas de aviónica (6 celdas) y HUD */
export function screenTexture() {
  const c = document.createElement('canvas');
  c.width = 1536;
  c.height = 2192;
  const x = c.getContext('2d'),
    G = '#38ff8a',
    Cc = '#5ad8ff',
    Y = '#ffd34d',
    M = '#ff5ad0';
  x.scale(2, 2);
  x.fillStyle = '#020507';
  x.fillRect(0, 0, 768, 1096);
  const FF = '"Helvetica Neue",Helvetica,Arial,sans-serif';
  x.font = `700 15px ${FF}`;
  const sm = (t, a, b, col = Cc, z = 9) => {
      x.save();
      x.font = `700 ${z * 1.12}px ${FF}`;
      x.fillStyle = col;
      const q = t.split(/ {2,}/);
      let p = 0;
      for (const w of q) {
        p = t.indexOf(w, p);
        x.fillText(w, a + p * z * 0.6, b);
        p += w.length;
      }
      x.restore();
    },
    soft = (n, y) => {
      for (let i = 0; i < 5; i++) sm(n[i] || '', 22 + i * 46, y, '#cfe6ff', 9);
    };
  const cell = (i, f) => {
      x.save();
      x.translate(i === 7 ? 0 : (i % 3) * 256, i === 7 ? 840 : ((i / 3) | 0) * 256);
      x.beginPath();
      x.rect(0, 0, 256, 256);
      x.clip();
      f();
      x.restore();
    },
    ln = (...p) => {
      x.beginPath();
      p.forEach((q, i) => (i ? x.lineTo(...q) : x.moveTo(...q)));
      x.stroke();
    },
    arc = (a, b, r, s = 0, e = TAU) => {
      x.beginPath();
      x.arc(a, b, r, s, e);
      x.stroke();
    };
  cell(0, () => {
    x.strokeStyle = Cc;
    x.lineWidth = 2;
    for (const r of [40, 80, 120]) arc(128, 190, r);
    ln([128, 60], [128, 190]);
    x.fillStyle = M;
    for (const [a, b] of [
      [90, 70],
      [150, 52],
      [190, 96],
    ]) {
      x.beginPath();
      x.moveTo(a, b);
      x.lineTo(a + 9, b + 16);
      x.lineTo(a - 9, b + 16);
      x.fill();
    }
    x.fillStyle = G;
    for (const [a, b] of [
      [108, 176],
      [150, 180],
    ]) {
      x.beginPath();
      x.arc(a, b, 7, 0, 7);
      x.fill();
    }
    x.fillStyle = Cc;
    x.fillText('NAV 040', 12, 40);
    x.fillText('M0.00', 196, 40);
    sm('SIM', 118, 54, Y, 10);
    soft(['TSD', 'SMS', 'FCR', 'DAS', 'DCL'], 21);
    x.strokeStyle = '#1c5a6c';
    x.lineWidth = 1;
    for (let a = 0; a < 12; a++) ln([128, 190], [128 + Math.sin(a * 0.5236) * 120, 190 - Math.cos(a * 0.5236) * 120]);
    x.strokeStyle = '#7a4a92';
    x.setLineDash([4, 3]);
    arc(172, 78, 34);
    arc(80, 96, 26);
    x.setLineDash([]);
    x.strokeStyle = G;
    ln([128, 190], [112, 130], [140, 84], [168, 60]);
    for (const [a, b, n] of [
      [112, 130, '3'],
      [140, 84, '4'],
      [168, 60, '5'],
    ]) {
      x.strokeRect(a - 4, b - 4, 8, 8);
      sm(n, a + 7, b + 3, G);
    }
    sm('BE 214/38', 12, 54);
    sm('FUEL 11.8', 194, 54, G);
    sm('SA 32', 204, 109, M);
    sm('BGY 2', 46, 84, M, 8);
    x.fillStyle = '#020504';
    x.fillRect(0, 226, 256, 30);
    soft(['RNG', 'MRK', 'WPT', 'DL', 'SWAP'], 243);
  });
  const pfd = ru => () => {
    const g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#1f5fae');
    g.addColorStop(0.52, '#5d9fe0');
    g.addColorStop(0.52, '#6b4a26');
    g.addColorStop(1, '#33210f');
    x.fillStyle = g;
    x.fillRect(0, 0, 256, 256);
    x.strokeStyle = '#fff';
    x.lineWidth = 2;
    for (let i = -3; i < 4; i++) if (i) ln([98, 133 + i * 30], [158, 133 + i * 30]);
    x.strokeStyle = Y;
    x.lineWidth = 4;
    ln([60, 133], [108, 133], [118, 146]);
    ln([196, 133], [148, 133], [138, 146]);
    x.fillStyle = 'rgba(0,0,0,.55)';
    x.fillRect(8, 40, 38, 180);
    x.fillRect(210, 40, 38, 180);
    x.fillStyle = '#fff';
    for (let i = 0; i < 9; i++) {
      if (i === 4) continue;
      if (i > 4) continue;
      sm(String(ru ? 200 - i * 50 : 80 - i * 20), 14, 52 + i * 20, '#fff');
      sm(ru ? (0.8 - i * 0.2).toFixed(1) : (1.7 - i * 0.4).toFixed(1), 216, 52 + i * 20, '#fff');
    }
    x.fillStyle = '#000';
    x.fillRect(6, 124, 44, 18);
    x.fillRect(206, 124, 46, 18);
    x.strokeStyle = '#fff';
    x.lineWidth = 1.5;
    x.strokeRect(6, 124, 44, 18);
    x.strokeRect(206, 124, 46, 18);
    sm('0', 23, 138, G, 13);
    sm(ru ? '40' : '130', 218, 138, G, 12);
    x.strokeStyle = '#fff';
    arc(128, 133, 92, 3.75, 5.67);
    for (let i = -3; i < 4; i++) {
      const a = -1.571 + i * 0.3;
      ln([128 + Math.cos(a) * 92, 133 + Math.sin(a) * 92], [128 + Math.cos(a) * 100, 133 + Math.sin(a) * 100]);
    }
    x.fillStyle = 'rgba(0,0,0,.6)';
    x.fillRect(60, 232, 136, 18);
    sm('02 · 03 · 040 · 05 · 06', 70, 245, '#fff');
  };
  cell(1, pfd(false));
  cell(7, pfd(true));
  cell(2, () => {
    x.strokeStyle = G;
    x.lineWidth = 3;
    for (const a of [70, 186]) {
      ln([a, 186], [a - 20, 204]);
      arc(a, 80, 44, 2.4, 6.6);
      ln([a, 80], [a - 28, 106]);
      arc(a, 186, 32, 2.4, 6.6);
    }
    x.fillStyle = G;
    sm('RPM', 118, 50, G, 9);
    sm('EGT', 118, 160, G, 9);
    x.fillText('0.0', 60, 116);
    x.fillText('0.0', 176, 116);
    soft(['ENG', 'FUEL', 'HYD', 'ELEC', 'ECS'], 21);
    sm('OIL   0    0 PSI', 78, 232, G);
    sm('GND PWR  28 V', 78, 244, Y);
    for (const a of [70, 186])
      for (let i = 0; i < 11; i++) {
        const t = 2.4 + i * 0.42;
        ln([a + Math.cos(t) * 44, 80 + Math.sin(t) * 44], [a + Math.cos(t) * 50, 80 + Math.sin(t) * 50]);
      }
  });
  cell(3, () => {
    x.strokeStyle = G;
    x.lineWidth = 2;
    ln([128, 34], [138, 90], [220, 160], [140, 160], [138, 210], [118, 210], [116, 160], [36, 160], [118, 90], [128, 34]);
    x.fillStyle = Y;
    for (const z of [84, 100, 116, 140, 156, 172]) x.fillRect(z - 3, 128, 6, 26);
    x.fillStyle = G;
    x.fillText('STORES', 96, 244);
    soft(['ARM', 'A/A', 'A/G', 'JETT', 'GUN'], 21);
    sm('MRM RDY', 20, 120, G);
    sm('MRM RDY', 194, 120, G);
    sm('SRM RDY', 12, 176, Y);
    sm('SRM RDY', 200, 176, Y);
    sm('GUN 480', 194, 214, G);
    sm('CHAFF 60', 12, 214);
    sm('FLARE 60', 12, 226);
    for (const z of [84, 100, 116, 140, 156, 172]) {
      x.strokeStyle = '#8a6d14';
      x.lineWidth = 1;
      x.strokeRect(z - 5, 124, 10, 34);
    }
  });
  cell(4, () => {
    x.strokeStyle = G;
    x.lineWidth = 2;
    const O = [
      [128, 30],
      [133, 62],
      [150, 92],
      [214, 168],
      [214, 178],
      [168, 184],
      [186, 214],
      [182, 220],
      [146, 206],
      [134, 226],
    ];
    ln(
      ...O,
      ...O.slice()
        .reverse()
        .map(([a, b]) => [256 - a, b]),
      O[0],
    );
    x.lineWidth = 1;
    for (const a of [110, 146]) ln([a, 104], [a, 200]);
    const wp = (a, b, l, c) => {
      x.fillStyle = c;
      x.fillRect(a - 2.5, b, 5, l);
      ln([a, b - 7], [a - 2.5, b], [a + 2.5, b], [a, b - 7]);
    };
    for (const a of [121, 135]) {
      wp(a, 100, 34, Y);
      wp(a, 152, 34, Y);
    }
    for (const a of [84, 172]) wp(a, 132, 24, Cc);
    x.fillStyle = G;
    x.fillText('ОРУЖИЕ', 12, 26);
    x.fillText('ГОТОВ', 190, 26);
    sm('Р-77М', 14, 96, Y, 13);
    sm('4', 14, 114, Y, 13);
    sm('Р-74М2', 192, 96, Cc, 13);
    sm('2', 192, 114, Cc, 13);
    sm('ГШ-30', 14, 232, G, 13);
    sm('150', 14, 248, G, 13);
    sm('ЛТЦ 48', 196, 248, G, 13);
  });
  {
    // pantalla panorámica del F-35 (768×328): situación táctica, motor, armamento y sensores
    x.save();
    x.translate(0, 512);
    x.beginPath();
    x.rect(0, 0, 768, 328);
    x.clip();
    x.fillStyle = '#04121a';
    x.fillRect(0, 0, 768, 328);
    x.fillStyle = '#0a2732';
    x.fillRect(0, 0, 768, 20);
    ['TSD', 'ASR', 'DAS', 'EOTS', 'SMS', 'CNI', 'FUEL', 'ENG', 'FCS', 'ICAWS', 'TFLIR', 'HMD'].forEach((t, i) => {
      sm(t, 10 + i * 64, 14, i % 5 ? '#cfe6ff' : G, 11);
      x.strokeStyle = '#174a5a';
      x.lineWidth = 1;
      ln([62 + i * 64, 0], [62 + i * 64, 20]);
    });
    x.save();
    x.beginPath();
    x.rect(0, 20, 392, 308);
    x.clip();
    const cx = 196,
      cy = 236;
    x.fillStyle = '#0c2a22';
    x.beginPath();
    [
      [0, 60],
      [70, 84],
      [110, 62],
      [160, 90],
      [150, 140],
      [90, 168],
      [60, 220],
      [0, 240],
    ].forEach(q => x.lineTo(...q));
    x.fill();
    x.beginPath();
    [
      [392, 200],
      [330, 214],
      [300, 250],
      [320, 328],
      [392, 328],
    ].forEach(q => x.lineTo(...q));
    x.fill();
    x.strokeStyle = '#1b5f70';
    x.lineWidth = 1;
    for (let a = 0; a < 12; a++) ln([cx, cy], [cx + Math.sin(a * 0.5236) * 260, cy - Math.cos(a * 0.5236) * 260]);
    x.strokeStyle = Cc;
    x.lineWidth = 1.6;
    for (const r of [62, 124, 186]) {
      arc(cx, cy, r);
      sm(String((r / 3.1) | 0), cx + r * 0.64 + 4, cy - r * 0.77 - 3, Cc, 9);
    }
    x.fillStyle = 'rgba(90,216,255,.10)';
    x.beginPath();
    x.moveTo(cx, cy);
    x.arc(cx, cy, 200, -2.36, -0.785);
    x.fill();
    x.strokeStyle = G;
    x.lineWidth = 2;
    ln([cx, cy], [cx - 18, 176], [cx + 34, 112], [cx + 110, 62]);
    for (const [a, b, n] of [
      [cx - 18, 176, '2'],
      [cx + 34, 112, '3'],
      [cx + 110, 62, '4'],
    ]) {
      x.fillStyle = '#04121a';
      x.fillRect(a - 5, b - 5, 10, 10);
      x.strokeRect(a - 5, b - 5, 10, 10);
      sm(n, a + 9, b + 4, G, 10);
    }
    const jet = (a, b, r, col) => {
      x.save();
      x.translate(a, b);
      x.rotate(r);
      x.fillStyle = col;
      x.beginPath();
      [
        [0, -11],
        [3, -2],
        [11, 5],
        [3, 5],
        [5, 10],
        [-5, 10],
        [-3, 5],
        [-11, 5],
        [-3, -2],
      ].forEach(q => x.lineTo(...q));
      x.fill();
      x.restore();
    };
    jet(cx, cy, 0, '#fff');
    jet(cx - 52, cy + 26, 0, G);
    jet(cx + 58, cy + 34, 0, G);
    x.strokeStyle = M;
    for (const [a, b, t] of [
      [96, 74, 'SU-35  M1.1  38K'],
      [172, 44, 'SU-35  M1.0  36K'],
      [292, 118, 'A-50  M.62  30K'],
    ]) {
      x.lineWidth = 2;
      ln([a - 8, b + 7], [a, b - 8], [a + 8, b + 7], [a - 8, b + 7]);
      ln([a, b - 8], [a - 5, b - 22]);
      sm(t, a + 13, b + 4, M, 9);
    }
    x.strokeStyle = '#ff4b3e';
    x.setLineDash([5, 4]);
    arc(60, 150, 42);
    arc(330, 268, 34);
    x.setLineDash([]);
    sm('SA-21', 44, 153, '#ff8a7e', 10);
    sm('SA-15', 314, 271, '#ff8a7e', 10);
    sm('HDG 040', 8, 36, G, 12);
    sm('GS  0', 8, 51, G, 12);
    sm('ALT 0.1', 324, 36, G, 12);
    sm('SIM', 184, 36, Y, 12);
    sm('BE 214/38', 316, 51, Cc, 11);
    x.restore();
    const win = (a, b, w, h, t) => {
      x.fillStyle = '#030b10';
      x.fillRect(a, b, w, h);
      x.strokeStyle = '#2d7c93';
      x.lineWidth = 1.5;
      x.strokeRect(a, b, w, h);
      x.fillStyle = '#0a2732';
      x.fillRect(a + 1, b + 1, w - 2, 16);
      sm(t, a + 7, b + 13, '#cfe6ff', 11);
    };
    win(398, 26, 180, 144, 'ENG  F135-PW-100');
    x.strokeStyle = G;
    x.lineWidth = 3;
    arc(448, 100, 36, 2.4, 6.7);
    ln([448, 100], [425, 121]);
    x.lineWidth = 1.2;
    for (let i = 0; i < 11; i++) {
      const t = 2.4 + i * 0.43;
      ln([448 + Math.cos(t) * 36, 100 + Math.sin(t) * 36], [448 + Math.cos(t) * 42, 100 + Math.sin(t) * 42]);
    }
    sm('0.0', 436, 128, G, 13);
    ['EGT   24', 'FF   0.0', 'NOZ  100', 'OIL    0', 'FUEL 14.2'].forEach((t, i) => sm(t, 500, 64 + i * 20, i === 4 ? Y : G, 12));
    win(398, 176, 180, 146, 'SMS  A/A');
    x.strokeStyle = G;
    x.lineWidth = 1.6;
    ln([488, 200], [494, 232], [548, 268], [548, 280], [497, 278], [500, 300], [476, 300], [479, 278], [428, 280], [428, 268], [482, 232], [488, 200]);
    x.fillStyle = Y;
    for (const a of [470, 506]) x.fillRect(a - 3, 240, 6, 26);
    x.fillStyle = '#c98a2a';
    for (const a of [458, 518]) x.fillRect(a - 5, 246, 10, 24);
    sm('AIM-120', 404, 214, G, 10);
    sm('GBU-31', 530, 214, G, 10);
    sm('GAU-22  181', 404, 314, G, 10);
    sm('RDY', 548, 314, Y, 11);
    win(584, 26, 178, 176, 'DAS / EOTS  WHT');
    {
      const g = x.createLinearGradient(0, 44, 0, 200);
      g.addColorStop(0, '#2a2f31');
      g.addColorStop(0.45, '#7c8486');
      g.addColorStop(0.5, '#4d5557');
      g.addColorStop(1, '#23292b');
      x.fillStyle = g;
      x.fillRect(586, 44, 174, 156);
      {
        const tn = tileNoise(128, 5, 4, 91);
        for (let v = 0; v < 82; v++) {
          const d = 1 / (1 - (v / 82) * 0.86 + 0.02),
            yy = 199 - v;
          for (let u = 0; u < 174; u += 1) {
            const k = tn[(((v * d * 1.2) | 0) & 127) * 128 + ((((u - 87) * d * 0.32 + 640) | 0) & 127)],
              g0 = (38 + k * 92 + v * 0.5) | 0;
            x.fillStyle = `rgb(${g0},${g0 + 3},${g0 + 3})`;
            x.fillRect(586 + u, yy, 1.2, 1.2);
          }
        }
      }
      /* terreno en infrarrojo: ruido fractal en perspectiva */ x.fillStyle = '#fff';
      x.beginPath();
      x.ellipse(676, 104, 9, 2.4, 0, 0, 7);
      x.fill();
      x.fillRect(673, 98, 3, 6);
      x.strokeStyle = G;
      x.lineWidth = 1.5;
      x.strokeRect(656, 90, 40, 28);
      ln([673, 60], [673, 84]);
      ln([673, 124], [673, 148]);
      ln([600, 104], [650, 104]);
      ln([702, 104], [748, 104]);
      sm('TRK  31.4 NM', 594, 190, G, 11);
      sm('FOV 0.8', 706, 60, G, 10);
    }
    win(584, 208, 178, 114, 'ICAWS');
    ['FCS        OK', 'HYD A/B    OK', 'ELEC       OK', 'LINK 16    4/4', 'MADL       3', 'EW   PASSIVE'].forEach((t, i) =>
      sm(t, 592, 240 + i * 14.5, i === 5 ? Y : G, 11.5),
    );
    x.restore();
  }
  cell(5, () => {
    x.strokeStyle = G;
    x.lineWidth = 2;
    arc(128, 150, 90, Math.PI, TAU);
    arc(128, 150, 50, Math.PI, TAU);
    ln([128, 150], [60, 90]);
    ln([128, 150], [196, 90]);
    x.fillStyle = Y;
    x.fillRect(120, 80, 14, 14);
    x.fillStyle = G;
    x.fillText('БРЛС Н036', 14, 26);
    x.fillText('М 0,0', 196, 26);
    x.fillText('Р-77М ×2', 14, 240);
    soft(['НАВ', 'РЛС', 'ОЛС', 'СВ', 'РЭБ'], 40);
    x.lineWidth = 1;
    x.strokeStyle = '#1b7a45';
    for (let i = 1; i < 8; i++) ln([128, 150], [128 - Math.cos(i * 0.3927) * 90, 150 - Math.sin(i * 0.3927) * 90]);
    x.strokeStyle = M;
    x.strokeRect(96, 82, 12, 12);
    x.strokeRect(150, 104, 12, 12);
    sm('Ц1 42 КМ', 36, 78, M);
    sm('Ц2 61 КМ', 164, 100, M);
    sm('Н 0,04', 14, 206, G);
    sm('ТОПЛ 8,4 Т', 172, 206, G);
    sm('ОСТ. 150', 180, 240, Y);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export function hudTexture(kind) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d');
  x.strokeStyle = x.fillStyle = '#3dff7e';
  x.lineWidth = 2.7;
  x.shadowColor = '#3dff7e';
  x.shadowBlur = 2;
  x.font = '500 27px "Helvetica Neue",Helvetica,Arial,sans-serif';
  const ln = (...p) => {
    x.beginPath();
    p.forEach((q, i) => (i ? x.lineTo(...q) : x.moveTo(...q)));
    x.stroke();
  };
  x.beginPath();
  x.arc(256, 268, 13, 0, 7);
  x.stroke();
  ln([269, 268], [300, 268]);
  ln([243, 268], [212, 268]);
  ln([256, 255], [256, 236]); // vector de trayectoria
  for (const i of [-2, -1, 1, 2]) {
    const y = 256 - i * 66;
    x.setLineDash(i < 0 ? [12, 8] : []);
    ln([140, y + 10 * Math.sign(i)], [140, y], [220, y]);
    ln([372, y + 10 * Math.sign(i)], [372, y], [292, y]);
    x.setLineDash([]);
    x.fillText(Math.abs(i * 5), 104, y + 8);
    x.fillText(Math.abs(i * 5), 380, y + 8);
  }
  ln([114, 256], [205, 256]);
  ln([307, 256], [398, 256]);
  x.strokeRect(20, 238, 82, 38);
  x.fillText('0', 53, 267);
  x.strokeRect(410, 238, 92, 38);
  x.fillText(kind === 'ru' ? '40' : '130', kind === 'ru' ? 440 : 432, 267);
  for (let i = 0; i < 9; i++) ln([136 + i * 30, 84], [136 + i * 30, i % 2 ? 93 : 100]);
  x.fillText('040', 232, 76);
  x.font = '500 23px "Helvetica Neue",Helvetica,Arial,sans-serif';
  x.fillText(kind === 'ru' ? 'М 0,00' : 'M 0.00', 20, 306);
  x.fillText(kind === 'ru' ? '1,0 g' : '1.0 G', 20, 354);
  x.fillText(kind === 'ru' ? 'РВВ' : 'MRM 6', 414, 306);
  x.strokeRect(236, 158, 38, 38);
  x.beginPath();
  x.arc(256, 256, 188, 1.05, 2.09);
  x.stroke();
  for (let i = -2; i < 3; i++) {
    const a = 1.571 + i * 0.26;
    ln([256 + Math.cos(a) * 188, 256 + Math.sin(a) * 188], [256 + Math.cos(a) * (i ? 197 : 203), 256 + Math.sin(a) * (i ? 197 : 203)]);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
