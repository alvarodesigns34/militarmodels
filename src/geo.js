// Núcleo geométrico: curvas, lofts, normales con aristas vivas y proyección a atlas.
// Ejes locales del avión: X = estación hacia popa (morro = 0), Y = arriba (suelo = 0), Z = babor (+) / estribor (-). 1 u = 1 m.
import * as THREE from 'three';

export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Curva 1D por tabla. lin=true: lineal a tramos; si no, cúbica monótona (PCHIP, sin sobreoscilación). */
export function C(tab, lin = false) {
  const n = tab.length,
    X = tab.map(p => p[0]),
    Y = tab.map(p => p[1]);
  const d = [],
    m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((Y[i + 1] - Y[i]) / (X[i + 1] - X[i]));
  if (!lin && n > 2) {
    for (let i = 1; i < n - 1; i++) {
      if (d[i - 1] * d[i] <= 0) continue;
      const h0 = X[i] - X[i - 1],
        h1 = X[i + 1] - X[i],
        w1 = 2 * h1 + h0,
        w2 = h1 + 2 * h0;
      m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
    }
    m[0] = d[0];
    m[n - 1] = d[n - 2];
  }
  return x => {
    if (x <= X[0]) return Y[0];
    if (x >= X[n - 1]) return Y[n - 1];
    let i = 0;
    while (x > X[i + 1]) i++;
    const h = X[i + 1] - X[i],
      t = (x - X[i]) / h;
    if (lin || n < 3) return Y[i] + (Y[i + 1] - Y[i]) * t;
    const t2 = t * t,
      t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * Y[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * Y[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

/** Estaciones: tramos uniformes más los puntos singulares (quiebros) exactos. */
export function stations(a, b, step, keys = []) {
  const s = new Set([a, b, ...keys.filter(k => k > a && k < b)]);
  const n = Math.max(1, Math.round((b - a) / step));
  const base = [...s].sort((p, q) => p - q),
    out = [];
  for (let i = 0; i < base.length - 1; i++) {
    const L = base[i + 1] - base[i],
      k = Math.max(1, Math.round(L / step));
    for (let j = 0; j < k; j++) out.push(base[i] + (L * j) / k);
  }
  out.push(b);
  return out;
}

/** Catmull-Rom centrípeta por puntos [z,y,x?] con aristas vivas en los índices `cr`. sym0/symN: simetría respecto a z=0. */
export function section(P, cr = [], seg = 5, sym0 = false, symN = false) {
  const n = P.length,
    D = P[0].length,
    out = [];
  const isC = i => cr.includes(i);
  const ph = (a, b) => a.map((v, k) => 2 * v - b[k]);
  for (let i = 0; i < n - 1; i++) {
    const p1 = P[i],
      p2 = P[i + 1];
    let p0 = i === 0 ? (sym0 ? [-P[1][0], ...P[1].slice(1)] : ph(p1, p2)) : isC(i) ? ph(p1, p2) : P[i - 1];
    let p3 = i === n - 2 ? (symN ? [-P[n - 2][0], ...P[n - 2].slice(1)] : ph(p2, p1)) : isC(i + 1) ? ph(p2, p1) : P[i + 2];
    const q = (a, b) => Math.max(1e-4, Math.pow(Math.hypot(...a.map((v, k) => v - b[k])), 0.5));
    const t1 = q(p0, p1),
      t2 = t1 + q(p1, p2),
      t3 = t2 + q(p2, p3);
    const S = Array.isArray(seg) ? seg[i] : seg;
    for (let j = 0; j < S; j++) {
      const t = t1 + ((t2 - t1) * j) / S,
        r = [];
      for (let k = 0; k < D; k++) {
        const A1 = ((t1 - t) * p0[k] + t * p1[k]) / t1;
        const A2 = ((t2 - t) * p1[k] + (t - t1) * p2[k]) / (t2 - t1);
        const A3 = ((t3 - t) * p2[k] + (t - t2) * p3[k]) / (t3 - t2);
        const B1 = ((t2 - t) * A1 + t * A2) / t2,
          B2 = ((t3 - t) * A2 + (t - t1) * A3) / (t3 - t1);
        r.push(((t2 - t) * B1 + (t - t1) * B2) / (t2 - t1));
      }
      out.push(r);
    }
  }
  out.push(P[n - 1].slice());
  return out;
}

/** Sopa de triángulos con etiquetas de material/región. */
/** Numera cuaternas de enteros por orden de aparición: tabla de dispersión abierta sobre arreglos tipados. */
class Dict {
  constructor(n) {
    let c = 64;
    while (c < n) c *= 2;
    this.alloc(c);
    this.k = new Float64Array(c * 2);
    this.n = 0;
  }
  alloc(c) {
    this.mask = c - 1;
    this.t = new Int32Array(c);
  }
  hash(a, b, c, d) {
    let h = Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791) ^ Math.imul(d, 50331653);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    return (h ^ (h >>> 13)) & this.mask;
  }
  id(a, b, c, d) {
    const k = this.k;
    let i = this.hash(a, b, c, d);
    for (; this.t[i]; i = (i + 1) & this.mask) {
      const q = (this.t[i] - 1) * 4;
      if (k[q] === a && k[q + 1] === b && k[q + 2] === c && k[q + 3] === d) return this.t[i] - 1;
    }
    const q = this.n * 4;
    k[q] = a;
    k[q + 1] = b;
    k[q + 2] = c;
    k[q + 3] = d;
    this.t[i] = ++this.n;
    if (this.n * 2 > this.mask) this.grow();
    return this.n - 1;
  }
  grow() {
    this.alloc((this.mask + 1) * 2);
    const k = new Float64Array((this.mask + 1) * 2);
    k.set(this.k);
    this.k = k;
    for (let j = 0; j < this.n; j++) {
      let i = this.hash(k[j * 4], k[j * 4 + 1], k[j * 4 + 2], k[j * 4 + 3]);
      while (this.t[i]) i = (i + 1) & this.mask;
      this.t[i] = j + 1;
    }
  }
}

export class Soup {
  constructor() {
    this.p = [];
    this.t = [];
    this.c = [];
  }
  tri(a, b, c, tag = 'auto', tint = null) {
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    this.t.push(tag);
    this.c.push(tint);
  }
  quad(a, b, c, d, tag, tint) {
    this.tri(a, b, c, tag, tint);
    this.tri(a, c, d, tag, tint);
  }
  /** Malla estructurada. rows[i][j]=[x,y,z]. `center`: punto(s) interior(es) para autoorientar hacia fuera. inv: hacia dentro. */
  grid(rows, { center = null, tag = 'auto', inv = false, tint = null, closed = false } = {}) {
    const st = this.t.length;
    let s = 0;
    const m = rows[0].length;
    for (let i = 0; i < rows.length - 1; i++) {
      const A = rows[i],
        B = rows[i + 1],
        tn = typeof tint === 'function' ? tint(i / (rows.length - 1), A[0][0]) : tint,
        tj = typeof tag === 'function' ? tag : () => tag;
      for (let j = 0; j < (closed ? m : m - 1); j++) {
        const k = (j + 1) % m,
          a = A[j],
          b = A[k],
          c = B[k],
          d = B[j];
        const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
          v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
        const N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        if (Math.hypot(...N) < 1e-9) continue;
        if (center) {
          const o = typeof center === 'function' ? center(i, j) : center;
          s += N[0] * ((a[0] + c[0]) / 2 - o[0]) + N[1] * ((a[1] + c[1]) / 2 - o[1]) + N[2] * ((a[2] + c[2]) / 2 - o[2]);
        } else s += 1;
        // evita triángulos degenerados y reparte la diagonal corta
        const d1 = (a[0] - c[0]) ** 2 + (a[1] - c[1]) ** 2 + (a[2] - c[2]) ** 2,
          d2 = (b[0] - d[0]) ** 2 + (b[1] - d[1]) ** 2 + (b[2] - d[2]) ** 2;
        if (d1 <= d2) {
          this.triD(a, b, c, tj(j, i), tn);
          this.triD(a, c, d, tj(j, i), tn);
        } else {
          this.triD(a, b, d, tj(j, i), tn);
          this.triD(b, c, d, tj(j, i), tn);
        }
      }
    }
    if (s < 0 !== inv) this.flip(st);
    return this;
  }
  triD(a, b, c, tag, tn) {
    const ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2],
      vx = c[0] - a[0],
      vy = c[1] - a[1],
      vz = c[2] - a[2];
    if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) > 1e-9) this.tri(a, b, c, tag, tn);
  }
  flip(from = 0) {
    const p = this.p;
    for (let i = from; i < this.t.length; i++)
      for (let k = 0; k < 3; k++) {
        const q = i * 9;
        const s = p[q + 3 + k];
        p[q + 3 + k] = p[q + 6 + k];
        p[q + 6 + k] = s;
      }
    return this;
  }
  fan(loop, tag, dir, tint) {
    // tapa plana aproximada, orientada según dir
    const c = [0, 0, 0];
    loop.forEach(p => p.forEach((v, k) => (c[k] += v / loop.length)));
    const st = this.t.length;
    let s = 0;
    for (let i = 0; i < loop.length; i++) {
      const a = loop[i],
        b = loop[(i + 1) % loop.length];
      const u = [a[0] - c[0], a[1] - c[1], a[2] - c[2]],
        v = [b[0] - c[0], b[1] - c[1], b[2] - c[2]];
      s += (u[1] * v[2] - u[2] * v[1]) * dir[0] + (u[2] * v[0] - u[0] * v[2]) * dir[1] + (u[0] * v[1] - u[1] * v[0]) * dir[2];
      this.triD(c, a, b, tag, tint);
    }
    if (s < 0) this.flip(st);
    return this;
  }
  add(o) {
    for (let i = 0; i < o.p.length; i++) this.p.push(o.p[i]);
    for (let i = 0; i < o.t.length; i++) {
      this.t.push(o.t[i]);
      this.c.push(o.c[i]);
    }
    return this;
  }
  map(f) {
    const p = this.p;
    for (let i = 0; i < p.length; i += 3) {
      const r = f(p[i], p[i + 1], p[i + 2]);
      p[i] = r[0];
      p[i + 1] = r[1];
      p[i + 2] = r[2];
    }
    return this;
  }
  clone() {
    const s = new Soup();
    s.p = this.p.slice();
    s.t = this.t.slice();
    s.c = this.c.slice();
    return s;
  }
  /** Funde los vértices en una rejilla de paso g y quita los triángulos que se anulan o se repiten. */
  weld(g) {
    const o = new Soup(),
      K = new Dict(this.t.length * 2),
      seen = new Set(),
      q = this.p.map(v => Math.round(v / g));
    for (let i = 0; i < this.t.length; i++) {
      const k = i * 9,
        [a, b, c] = [0, 3, 6].map(j => K.id(q[k + j], q[k + j + 1], q[k + j + 2], 0));
      if (a === b || b === c || a === c) continue;
      const lo = Math.min(a, b, c),
        hi = Math.max(a, b, c),
        id = lo + ',' + (a + b + c - lo - hi) + ',' + hi;
      if (seen.has(id)) continue;
      seen.add(id);
      for (let j = 0; j < 9; j++) o.p.push(q[k + j] * g);
      o.t.push(this.t[i]);
      o.c.push(this.c[i]);
    }
    return o;
  }
  mirrored() {
    return this.clone()
      .map((x, y, z) => [x, y, -z])
      .flip();
  }
  both() {
    return this.add(this.mirrored());
  }
  /** Añade una BufferGeometry de three con transformación. */
  geom(g, tag, { pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1], tint = null } = {}) {
    const M = new THREE.Matrix4().compose(
      new THREE.Vector3(...pos),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
      new THREE.Vector3(...(Array.isArray(scl) ? scl : [scl, scl, scl])),
    );
    const a = (g.index ? g.toNonIndexed() : g).attributes.position,
      v = new THREE.Vector3(),
      q = [];
    for (let i = 0; i < a.count; i++) {
      v.fromBufferAttribute(a, i).applyMatrix4(M);
      q.push([v.x, v.y, v.z]);
    }
    for (let i = 0; i < q.length; i += 3) this.triD(q[i], q[i + 1], q[i + 2], tag, tint);
    return this;
  }
  /** Construye BufferGeometry indexada con normales por ángulo de arista. uvf(tag,x,y,z,nx,ny,nz)->[u,v]; mat(tag)->[r,g,b,rough,metal] */
  build({ soft = null, crease = 38, uvf = null, mat = null } = {}) {
    const nT = this.t.length,
      p = this.p,
      cosD = Math.cos((crease * Math.PI) / 180),
      cosS = soft ? Math.cos((soft[1] * Math.PI) / 180) : 1;
    const vid = new Int32Array(nT * 3),
      K0 = new Dict(nT * 2);
    for (let i = 0; i < nT * 3; i++) vid[i] = K0.id(Math.round(p[i * 3] * 4000), Math.round(p[i * 3 + 1] * 4000), Math.round(p[i * 3 + 2] * 4000), 0);
    const nv = K0.n;
    const fn = new Float32Array(nT * 4),
      cnt = new Int32Array(nv + 1);
    for (let t = 0; t < nT; t++) {
      const q = t * 9,
        ux = p[q + 3] - p[q],
        uy = p[q + 4] - p[q + 1],
        uz = p[q + 5] - p[q + 2],
        vx = p[q + 6] - p[q],
        vy = p[q + 7] - p[q + 1],
        vz = p[q + 8] - p[q + 2];
      const nx = uy * vz - uz * vy,
        ny = uz * vx - ux * vz,
        nz = ux * vy - uy * vx,
        l = Math.hypot(nx, ny, nz) || 1;
      fn[t * 4] = nx / l;
      fn[t * 4 + 1] = ny / l;
      fn[t * 4 + 2] = nz / l;
      fn[t * 4 + 3] = Math.min(l, 0.08);
      for (let k = 0; k < 3; k++) cnt[vid[t * 3 + k] + 1]++;
    }
    for (let i = 0; i < nv; i++) cnt[i + 1] += cnt[i];
    const adj = new Int32Array(nT * 3),
      fill = cnt.slice();
    for (let i = 0; i < nT * 3; i++) adj[fill[vid[i]]++] = (i / 3) | 0;
    const P = new Float32Array(nT * 9),
      N = new Float32Array(nT * 9),
      U = uvf ? new Float32Array(nT * 6) : null,
      CO = mat ? new Float32Array(nT * 9) : null,
      RM = mat ? new Float32Array(nT * 9) : null,
      I = new Uint32Array(nT * 3),
      K1 = new Dict(nT * 2),
      names = new Map(), // región y tinte de cada vértice, como número
      name = k => {
        let v = names.get(k);
        if (v === undefined) names.set(k, (v = names.size));
        return v;
      };
    for (let t = 0; t < nT; t++) {
      const n0 = fn[t * 4],
        n1 = fn[t * 4 + 1],
        n2 = fn[t * 4 + 2],
        tag = this.t[t],
        tn = this.c[t];
      const M = mat ? mat(tag) : null,
        cosC = soft && p[t * 9] < soft[0] ? cosS : cosD; // morro: umbral de arista propio
      for (let k = 0; k < 3; k++) {
        const i = t * 3 + k,
          v = vid[i];
        let x = 0,
          y = 0,
          z = 0;
        for (let a = cnt[v]; a < cnt[v + 1]; a++) {
          const f = adj[a] * 4;
          if (fn[f] * n0 + fn[f + 1] * n1 + fn[f + 2] * n2 >= cosC) {
            const w = fn[f + 3];
            x += fn[f] * w;
            y += fn[f + 1] * w;
            z += fn[f + 2] * w;
          }
        }
        const l = Math.hypot(x, y, z) || 1;
        x /= l;
        y /= l;
        z /= l;
        const X = p[i * 3],
          Y = p[i * 3 + 1],
          Z = p[i * 3 + 2];
        let uv = null,
          reg = tag;
        if (uvf) {
          const r = uvf(tag, X, Y, Z, n0, n1, n2);
          uv = r;
          reg = r[2];
        }
        const id0 = K1.n,
          id = K1.id(v, (Math.round(x * 200) + 200) * 160801 + (Math.round(y * 200) + 200) * 401 + Math.round(z * 200) + 200, name(reg), tn ? name(tn) : -1);
        if (id === id0) {
          const o = id * 3;
          P[o] = X;
          P[o + 1] = Y;
          P[o + 2] = Z;
          N[o] = x;
          N[o + 1] = y;
          N[o + 2] = z;
          if (uv) {
            U[id * 2] = uv[0];
            U[id * 2 + 1] = uv[1];
          }
          if (M) {
            const q = (tn === null ? 1 : tn) * (this.vtint && this.vtint[tag] ? this.vtint[tag](X) : 1);
            CO[o] = M[0] * q;
            CO[o + 1] = M[1] * q;
            CO[o + 2] = M[2] * q;
            RM[o] = M[3];
            RM[o + 1] = M[4];
            RM[o + 2] = M[5] || 0;
          }
        }
        I[i] = id;
      }
    }
    const n = K1.n,
      g = new THREE.BufferGeometry(),
      set = (k, a, c) => g.setAttribute(k, new THREE.BufferAttribute(a.slice(0, n * c), c));
    set('position', P, 3);
    set('normal', N, 3);
    if (uvf) set('uv', U, 2);
    if (mat) {
      set('color', CO, 3);
      set('aRM', RM, 3);
    }
    g.setAttribute('aAO', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1));
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? I : new Uint16Array(I), 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
  /** Consulta de superficie: rayo paralelo a un eje (0=x,1=y,2=z); devuelve la intersección extrema (sgn=+1 máxima, -1 mínima). */
  sampler(axis, filter = null) {
    const p = this.p,
      a = (axis + 1) % 3,
      b = (axis + 2) % 3,
      bins = new Map(),
      T = [];
    const bx = 0,
      sz = 0.25; // binning por X (siempre transversal a los ejes usados: y,z)
    for (let t = 0; t < this.t.length; t++) {
      if (filter && !filter(this.t[t])) continue;
      const q = t * 9,
        lo = Math.min(p[q], p[q + 3], p[q + 6]),
        hi = Math.max(p[q], p[q + 3], p[q + 6]);
      for (let i = Math.floor(lo / sz); i <= Math.floor(hi / sz); i++) {
        if (!bins.has(i)) bins.set(i, []);
        bins.get(i).push(q);
      }
    }
    return (x, w, sgn = 1, lim = Infinity) => {
      const pt = [0, 0, 0];
      pt[bx] = x;
      pt[axis === 1 ? 2 : 1] = w;
      const A = pt[a],
        B = pt[b];
      let best = null;
      for (const q of bins.get(Math.floor(x / sz)) || []) {
        const x0 = p[q + a] - A,
          y0 = p[q + b] - B,
          x1 = p[q + 3 + a] - A,
          y1 = p[q + 3 + b] - B,
          x2 = p[q + 6 + a] - A,
          y2 = p[q + 6 + b] - B;
        const d = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
        if (Math.abs(d) < 1e-12) continue;
        const w0 = (x1 * y2 - x2 * y1) / d,
          w1 = (x2 * y0 - x0 * y2) / d,
          w2 = 1 - w0 - w1;
        if (w0 < -1e-5 || w1 < -1e-5 || w2 < -1e-5) continue;
        const v = w0 * p[q + axis] + w1 * p[q + 3 + axis] + w2 * p[q + 6 + axis];
        if (v * sgn > lim) continue;
        if (best === null || v * sgn > best * sgn) best = v;
      }
      return best;
    };
  }
}

/** Loft de fuselaje: xs estaciones, sec(x)->puntos de control [z,y] o [z,y,x]. */
export function loft(
  S,
  xs,
  sec,
  { crease = [], seg = 5, sym0 = false, symN = false, tag = 'auto', cz = 0, inv = false, tint = null, cap0 = false, capN = false } = {},
) {
  const rows = xs.map(x => section(sec(x), crease, seg, sym0, symN).map(q => [q.length > 2 ? q[2] : x, q[1], q[0]]));
  const cs = rows.map(r => {
    let y0 = 1e9,
      y1 = -1e9;
    r.forEach(p => {
      y0 = Math.min(y0, p[1]);
      y1 = Math.max(y1, p[1]);
    });
    return [r[0][0], (y0 + y1) / 2, cz];
  });
  S.grid(rows, { center: i => cs[i], tag, inv, tint });
  return rows;
}

// Espesor de perfil laminar tipo NACA 64A / biconvexo modificado (normalizado a semiespesor 0.5 en 0.42c)
export const foil = c =>
  c <= 0 ? 0 : c < 0.42 ? 0.5 * Math.pow(1 - (1 - c / 0.42) ** 2, 0.62) : 0.5 * (1 - Math.pow((c - 0.42) / 0.58, 1.75)) + 0.012 * (c - 0.42);

/**
 * Panel aerodinámico sólido entre dos fronteras de cuerda. xa/xb(s): límites; LE/TE(s): cuerda total; tc(s): espesor relativo.
 * T(x,s,h)->[x,y,z]. nose: borde de ataque redondeado de una superficie móvil.
 */
export function panel(S, { ss, xa, xb, LE, TE, tc, T, n = 10, nose = false, tag = 'auto', capTag = null, minH = 0.004, tongue = null }) {
  const e0 = ss[0],
    e1 = ss[ss.length - 1],
    ends = [...(tongue?.[0] ? [[e0 - 0.012, 0.975]] : []), ...ss.map(s => [s, 1]), ...(tongue?.[1] ? [[e1 + 0.012, 0.975]] : [])];
  const loops = ends.map(([s, kH]) => {
    const le = LE(s),
      ch = Math.max(0.01, TE(s) - le),
      a = xa(s),
      b = xb(s),
      k = tc(s) * ch;
    const h = x => Math.max(minH, foil((x - le) / ch) * k);
    const up = [],
      lo = [];
    const atLE = a - le < 0.002;
    for (let i = 0; i <= n; i++) {
      let u = i / n;
      u = atLE ? u * u * (1.6 - 0.6 * u) : u;
      const x = lerp(a, b, u);
      const H = atLE && i === 0 ? 0.0015 : h(x);
      up.push([x, H * kH]);
      lo.push([x, -H * kH]);
    }
    if (nose) {
      const r = up[0][1];
      const N = [];
      for (let i = 1; i < 6; i++) {
        const f = (Math.PI * i) / 6;
        N.push([a - r * Math.sin(f) * 0.9, -r * Math.cos(f)]);
      }
      return [...up.slice().reverse(), ...N.reverse(), ...lo].map(q => T(q[0], s, q[1]));
    }
    return [...up.slice().reverse(), ...lo].map(q => T(q[0], s, q[1]));
  });
  const cs = loops.map(l => {
    const c = [0, 0, 0];
    l.forEach(p => p.forEach((v, k) => (c[k] += v / l.length)));
    return c;
  });
  if (nose) S.grid(loops, { center: i => cs[i], tag, closed: true });
  else {
    // caras de corte (junto a superficies móviles) en primer oscuro; borde de ataque/fuga reales con la piel
    const m = ss[ss.length >> 1],
      cutA = xa(m) - LE(m) > 0.01,
      cutB = TE(m) - xb(m) > 0.01,
      e = 2 * n + 1;
    S.grid(
      loops.map(l => l.slice(0, n + 1)),
      { center: i => cs[i], tag },
    );
    S.grid(
      loops.map(l => l.slice(n + 1)),
      { center: i => cs[i], tag },
    );
    S.grid(
      loops.map(l => [l[n], l[n + 1]]),
      { center: i => cs[i], tag: cutA ? 'dark' : tag },
    );
    S.grid(
      loops.map(l => [l[e], l[0]]),
      { center: i => cs[i], tag: cutB ? 'dark' : tag },
    );
  }
  const d = [0, 1, 2].map(k => cs[cs.length - 1][k] - cs[0][k]);
  if (!tongue?.[0])
    S.fan(
      loops[0],
      capTag || (tag === 'auto' ? 'top' : tag),
      d.map(v => -v),
    );
  /* la costilla de raíz toma la pintura del plano, no la del costado */ if (!tongue?.[1]) S.fan(loops[loops.length - 1], capTag || tag, d);
  return S;
}

/**
 * Trocea una malla en bloques compactos de unos `max` triángulos (mitades sucesivas por el eje más largo).
 * El dibujo es el mismo, pero los bloques fuera de cuadro se descartan enteros.
 */
export function tiles(g, max = 14000) {
  const ix = g.index.array,
    p = g.attributes.position.array,
    nT = ix.length / 3;
  if (nT <= max * 1.4) return [g];
  const C = new Float32Array(nT * 3);
  for (let t = 0; t < nT; t++) for (let k = 0; k < 3; k++) C[t * 3 + k] = p[ix[t * 3] * 3 + k] + p[ix[t * 3 + 1] * 3 + k] + p[ix[t * 3 + 2] * 3 + k];
  const out = [],
    remap = new Int32Array(p.length / 3).fill(-1);
  const emit = T => {
    T.sort(); // conserva el orden original de los triángulos
    const I = new Uint32Array(T.length * 3),
      V = [];
    for (let i = 0; i < T.length; i++)
      for (let k = 0; k < 3; k++) {
        const v = ix[T[i] * 3 + k];
        if (remap[v] < 0) {
          remap[v] = V.length;
          V.push(v);
        }
        I[i * 3 + k] = remap[v];
      }
    const o = new THREE.BufferGeometry();
    for (const n in g.attributes) {
      const a = g.attributes[n],
        s = a.itemSize,
        A = new a.array.constructor(V.length * s);
      for (let i = 0; i < V.length; i++) for (let k = 0; k < s; k++) A[i * s + k] = a.array[V[i] * s + k];
      o.setAttribute(n, new THREE.BufferAttribute(A, s, a.normalized));
    }
    for (const v of V) remap[v] = -1;
    o.setIndex(new THREE.BufferAttribute(V.length > 65535 ? I : new Uint16Array(I), 1));
    o.computeBoundingSphere();
    o.computeBoundingBox();
    out.push(o);
  };
  const cut = T => {
    if (T.length <= max) return emit(T);
    const lo = [1e9, 1e9, 1e9],
      hi = [-1e9, -1e9, -1e9];
    for (const t of T)
      for (let k = 0; k < 3; k++) {
        const v = C[t * 3 + k];
        if (v < lo[k]) lo[k] = v;
        if (v > hi[k]) hi[k] = v;
      }
    const e = [0, 1, 2].reduce((a, b) => (hi[b] - lo[b] > hi[a] - lo[a] ? b : a)),
      m = (lo[e] + hi[e]) / 2;
    let a = 0;
    for (const t of T) if (C[t * 3 + e] < m) a++;
    // si el corte por el centro queda descompensado, se corta por la mediana
    let q = m;
    if (Math.min(a, T.length - a) < T.length * 0.2) q = Float32Array.from(T, t => C[t * 3 + e]).sort()[T.length >> 1];
    const A = T.filter(t => C[t * 3 + e] < q),
      B = T.filter(t => !(C[t * 3 + e] < q));
    if (!A.length || !B.length) return emit(T);
    cut(A);
    cut(B);
  };
  cut(Uint32Array.from({ length: nT }, (_, i) => i));
  return out;
}
const drop = function () {
  this.array = new this.array.constructor(0);
};
/**
 * Deja una geometría terminada lista para la GPU: normales en 16 bits, rugosidad, metal, emisión y oclusión en un solo atributo,
 * y sin copia en memoria de JavaScript una vez subida. No se puede modificar después.
 * rm: el material lee esos canales · live: la posición se seguirá actualizando.
 */
export function pack(g, { rm = false, live = false } = {}) {
  if (g.userData.packed) return g;
  g.userData.packed = true;
  const A = g.attributes,
    n = A.position.count,
    U = Math.round,
    clip = v => Math.max(0, Math.min(65535, U(v)));
  if (A.normal) {
    const N = new Int16Array(n * 4),
      s = A.normal.array;
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) N[i * 4 + k] = U(s[i * 3 + k] * 32767);
    g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true));
  }
  if (!rm) g.deleteAttribute('aRM');
  else {
    const R = new Uint16Array(n * 4),
      s = A.aRM.array,
      o = A.aAO.array;
    for (let i = 0; i < n; i++) {
      R[i * 4] = clip(s[i * 3] * 65535);
      R[i * 4 + 1] = clip(s[i * 3 + 1] * 65535);
      R[i * 4 + 2] = clip((s[i * 3 + 2] / EMIT) * 65535);
      R[i * 4 + 3] = clip(o[i] * 65535);
    }
    g.setAttribute('aRM', new THREE.BufferAttribute(R, 4, true));
    g.deleteAttribute('aAO');
  }
  for (const a of [...Object.values(g.attributes), g.index]) if (a && !(live && a === g.attributes.position)) a.onUpload(drop);
  return g;
}
/** Escala de la emisión dentro del atributo empaquetado. */
export const EMIT = 4;

// --- primitivas de detalle -------------------------------------------------
const cache = {};
export function rbox(w, h, d, r = 0.01, s = 1) {
  // prisma con cantos biselados (ExtrudeGeometry)
  const k = [w, h, d, r].map(v => v.toFixed(4)).join();
  if (cache[k]) return cache[k];
  r = Math.min(r, w * 0.45, h * 0.45, d * 0.45);
  const a = w / 2 - r,
    b = h / 2 - r,
    sh = new THREE.Shape();
  sh.moveTo(-a, -b);
  sh.lineTo(a, -b);
  sh.lineTo(a, b);
  sh.lineTo(-a, b);
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: d - 2 * r, bevelEnabled: true, bevelSize: r, bevelThickness: r, bevelSegments: s, curveSegments: 1 });
  g.translate(0, 0, -(d - 2 * r) / 2);
  return (cache[k] = g);
}
export const cyl = (r0, r1, h, n = 14, open = false) => new THREE.CylinderGeometry(r0, r1, h, n, 1, open);
export const lathe = (pts, n = 20) =>
  new THREE.LatheGeometry(
    pts.map(p => new THREE.Vector2(p[0], p[1])),
    n,
  );
/** Tubo/cilindro entre dos puntos. */
export function rod(S, a, b, r, tag, n = 10, tint = null, r2 = r) {
  const A = new THREE.Vector3(...a),
    B = new THREE.Vector3(...b),
    d = B.clone().sub(A),
    L = d.length();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()),
    e = new THREE.Euler().setFromQuaternion(q);
  return S.geom(cyl(r2, r, L, n), tag, { pos: A.add(B).multiplyScalar(0.5).toArray(), rot: [e.x, e.y, e.z], tint });
}
export function hose(S, pts, r, tag, seg = 16, n = 6, tint = null) {
  // cable por CatmullRomCurve3
  const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)));
  return S.geom(new THREE.TubeGeometry(c, seg, r, n), tag, { tint });
}
/** Extrusión de un polígono plano (perfil 2D) con bisel. */
export function plate(pts, depth, bevel = 0) {
  const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
  const g = new THREE.ExtrudeGeometry(s, {
    depth: Math.max(0.0005, depth - 2 * bevel),
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 1,
    curveSegments: 6,
  });
  g.translate(0, 0, -(depth - 2 * bevel) / 2);
  return g;
}

/** Punta de radomo autosemejante: por delante de X toda sección es la de X escalada hacia el vértice, de modo que solo la arista del chine llega a la punta. */
export const radome =
  (f, X, y0, p = 0.88) =>
  x => {
    if (x >= X) return f(x);
    const k = Math.pow(Math.max(0, x) / X, p);
    return f(X).map(q => [q[0] * k, y0 + (q[1] - y0) * k]);
  };
