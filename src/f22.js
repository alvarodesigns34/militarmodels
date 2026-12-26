// Lockheed Martin F-22A — estaciones digitalizadas de plano de 3 vistas (39,9 px/m) y ficha del fabricante.
import { smooth, Soup, C, lerp, clamp, stations, loft, section, rbox, cyl, rod, hose, lathe, plate } from './geo.js';
import { wing, fin, door, saw, bay, ejector, wheel, rbf, strut, seat, pilot, tub, sillSeal, domePatch, dome, lathed } from './common.js';

export function newAircraft(o) {
  const wells = {};
  return Object.assign(
    {
      skin: new Soup(),
      detail: new Soup(),
      hot: new Soup(),
      wells,
      well: g => (wells[g] ||= new Soup()), // interior de la bodega que abren las compuertas del grupo g
      parts: [],
      holes: [],
      bays: [],
      nozzles: [],
      decals: [],
      lights: [],
      tips: [],
    },
    o,
  );
}
export function samplers(ac) {
  ac.sy = ac.skin.sampler(1);
  ac.sz = ac.skin.sampler(2);
}

/** Conducto en S desde el labio (bucle [x,y,z]) hasta la cara del motor, con carenado de labio. */
export function duct(ac, loop, { path, r, lip = 0.022, fanBlades = 22, lipTag = 'bot', light = 1 }) {
  // remuestreo uniforme del bucle
  const N = 48,
    L = [0];
  const n = loop.length;
  for (let i = 0; i < n; i++) {
    const a = loop[i],
      b = loop[(i + 1) % n];
    L.push(L[i] + Math.hypot(...a.map((v, k) => v - b[k])));
  }
  const pts = [];
  for (let i = 0; i < N; i++) {
    const s = (L[n] * i) / N;
    let j = 0;
    while (L[j + 1] < s) j++;
    const t = (s - L[j]) / (L[j + 1] - L[j]),
      a = loop[j],
      b = loop[(j + 1) % n];
    pts.push(a.map((v, k) => lerp(v, b[k], t)));
  }
  const c = [0, 0, 0];
  pts.forEach(p => p.forEach((v, k) => (c[k] += v / N)));
  const area = pts.reduce((s, p, i) => {
      const q = pts[(i + 1) % N];
      return s + (p[2] - c[2]) * (q[1] - c[1]) - (q[2] - c[2]) * (p[1] - c[1]);
    }, 0),
    sg = Math.sign(area);
  const ins = (d, dx) =>
    pts.map((p, i) => {
      const a = pts[(i + N - 1) % N],
        b = pts[(i + 1) % N],
        tz = b[2] - a[2],
        ty = b[1] - a[1],
        l = Math.hypot(tz, ty) || 1;
      return [p[0] + dx, p[1] + ((sg * -tz) / l) * -d * -1, p[2] + ((sg * ty) / l) * -d];
    });
  // labio afilado y garganta
  const l1 = ins(lip * 0.45, 0.004),
    l2 = ins(lip, 0.05),
    l3 = ins(lip * 1.25, 0.22);
  const S = ac.detail,
    cc = i => [c[0] + 2, c[1], c[2]];
  const M = new Soup();
  M.grid([pts, l1, l2], { center: c, tag: lipTag, inv: true, closed: true });
  // El labio se orienta hacia el interior del conducto
  const rows = [l2, l3],
    K = 56;
  const base = l3.map(p => [p[1] - c[1], p[2] - c[2]]),
    a0 = Math.atan2(base[0][0], base[0][1]);
  const xs = i => i / K;
  for (let i = 1; i <= K; i++) {
    const t = xs(i),
      x = lerp(c[0] + 0.3, path[path.length - 1][0], t),
      q = Math.min(path.length - 1.001, t * (path.length - 1)),
      j = Math.floor(q),
      f = q - j;
    const P0 = path[Math.max(0, j - 1)],
      P1 = path[j],
      P2 = path[j + 1],
      P3 = path[Math.min(path.length - 1, j + 2)];
    const cr = k =>
      0.5 * (2 * P1[k] + (P2[k] - P0[k]) * f + (2 * P0[k] - 5 * P1[k] + 4 * P2[k] - P3[k]) * f * f + (3 * P1[k] - P0[k] - 3 * P2[k] + P3[k]) * f * f * f);
    const m = clamp(t * 1.35),
      e = m * m * (3 - 2 * m);
    rows.push(
      l3.map((p, k) => {
        const an = Math.atan2(base[k][0], base[k][1]),
          X = lerp(p[0] + 0.02 + (cr(0) - c[0]) * 0.98, cr(0), Math.min(1, t * 2.2));
        return [X, cr(1) + lerp(base[k][0], Math.sin(an) * r, e), cr(2) + lerp(base[k][1], Math.cos(an) * r, e)];
      }),
    );
  }
  const cen = rows.map(R => {
    const o = [0, 0, 0];
    R.forEach(p => p.forEach((v, k) => (o[k] += v / N)));
    return o;
  });
  const run = [0];
  for (let i = 1; i < cen.length; i++) run.push(run[i - 1] + Math.hypot(...cen[i].map((v, k) => v - cen[i - 1][k])));
  const LT = run[run.length - 1],
    shade = d => light * Math.exp(-Math.pow(d / 0.95, 1.7)) + 0.1 * Math.exp(-d / 1.3) + 0.008; // pintura clara en el primer metro y caída a negro con la profundidad (como en las fotos de boca)
  const D = new Soup();
  D.grid(rows, {
    center: i => cen[i],
    tag: 'duct',
    inv: true,
    closed: true,
    tint: t => {
      const q = Math.min(cen.length - 1.001, t * (cen.length - 1)),
        j = q | 0;
      return shade(lerp(run[j], run[j + 1], q - j));
    },
  });
  for (const k of [18, 34]) {
    const m = (R, d, dx) =>
      R.map((p, i) => {
        const C = cen[k],
          q = [p[1] - C[1], p[2] - C[2]],
          l = Math.hypot(...q) || 1;
        return [p[0] + dx, p[1] - (q[0] / l) * d, p[2] - (q[1] / l) * d];
      });
    D.grid([m(rows[k], 0.001, -0.016), m(rows[k], 0.01, -0.012), m(rows[k], 0.01, 0.012), m(rows[k], 0.001, 0.016)], {
      center: cen[k],
      tag: 'duct',
      tint: 0.75 * shade(run[k]),
      inv: true,
      closed: true,
    });
  }
  const E = cen[cen.length - 1],
    F = new Soup();
  for (let i = 0; i < fanBlades; i++) {
    const a = (i / fanBlades) * 2 * Math.PI,
      b = a + 0.22;
    F.quad(
      [E[0] - 0.06, E[1] + Math.sin(a) * r * 0.28, E[2] + Math.cos(a) * r * 0.28],
      [E[0] - 0.06, E[1] + Math.sin(a) * r, E[2] + Math.cos(a) * r],
      [E[0] + 0.02, E[1] + Math.sin(b) * r, E[2] + Math.cos(b) * r],
      [E[0] + 0.02, E[1] + Math.sin(b) * r * 0.28, E[2] + Math.cos(b) * r * 0.28],
      'steel',
      0.12,
    );
  }
  F.geom(cyl(0.001, r * 0.3, 0.3, 20), 'steel', { pos: [E[0] - 0.16, E[1], E[2]], rot: [0, 0, Math.PI / 2], tint: 0.15 });
  F.fan(
    rows[rows.length - 1].map(p => [p[0] + 0.05, p[1], p[2]]),
    'black',
    [-1, 0, 0],
  );
  ac.skin.add(M);
  S.add(D.both());
  S.add(F.both());
}

export function buildF22() {
  const ac = newAircraft({ id: 'f22', name: 'F-22A Raptor', maker: 'Lockheed Martin', L: 18.92, span: 13.56, H: 5.08, cg: [10.6, 2.1], doorTag: 'bot' });
  // ---- curvas longitudinales
  const ty = C([
    [0, 1.95],
    [0.25, 2.1],
    [0.5, 2.2],
    [1, 2.34],
    [1.5, 2.44],
    [2.1, 2.53],
    [2.6, 2.63],
    [3.5, 2.71],
    [5, 2.84],
    [5.5, 2.93],
    [5.95, 3.13],
    [6.3, 3.13],
    [6.6, 3.03],
    [7.1, 2.92],
    [7.5, 2.87],
    [8.5, 2.79],
    [10, 2.76],
    [13, 2.72],
    [14.5, 2.62],
    [15.6, 2.46],
  ]);
  const ez = x =>
    x < 4.87
      ? C([
          [0, 0],
          [0.25, 0.15],
          [0.5, 0.28],
          [1, 0.45],
          [1.5, 0.57],
          [2, 0.66],
          [3, 0.775],
          [4, 0.845],
          [4.87, 0.875],
        ])(x)
      : C(
          [
            [4.87, 0.875],
            [5.73, 1.87],
            [8.53, 2.12],
            [9.4, 2.0],
            [10.2, 1.95],
            [15.1, 1.93],
            [15.6, 1.92],
          ],
          true,
        )(x);
  const ey = C([
    [0, 1.95],
    [1, 2.03],
    [2, 2.08],
    [3, 2.13],
    [4, 2.19],
    [4.87, 2.24],
    [5.73, 2.1],
    [7, 2.14],
    [8.5, 2.19],
    [12, 2.21],
    [15.6, 2.17],
  ]);
  const s1z = C([
    [0, 0],
    [0.5, 0.12],
    [1, 0.2],
    [2.2, 0.32],
    [3, 0.42],
    [4, 0.5],
    [4.87, 0.53],
    [5.5, 0.46],
    [6, 0.36],
    [6.7, 0.44],
    [8, 0.52],
    [10, 0.58],
    [15.6, 0.6],
  ]);
  const s1y = C([
    [0, 1.95],
    [0.5, 2.165],
    [1, 2.3],
    [2.2, 2.49],
    [3, 2.62],
    [4, 2.72],
    [4.87, 2.79],
    [5.5, 2.86],
    [6, 2.96],
    [6.7, 2.88],
    [7.5, 2.8],
    [8.5, 2.75],
    [10, 2.72],
    [13, 2.68],
    [14.5, 2.57],
    [15.6, 2.42],
  ]);
  const s2z = C([
    [0, 0],
    [0.5, 0.22],
    [1, 0.36],
    [2.2, 0.55],
    [3, 0.64],
    [4, 0.72],
    [4.87, 0.76],
    [5.73, 1.0],
    [6.7, 1.2],
    [8, 1.4],
    [10, 1.45],
    [15.6, 1.36],
  ]);
  const s2y = C([
    [0, 1.95],
    [0.5, 2.09],
    [1, 2.19],
    [2.2, 2.33],
    [3, 2.42],
    [4, 2.5],
    [4.87, 2.55],
    [5.73, 2.5],
    [6.7, 2.51],
    [8, 2.53],
    [10, 2.54],
    [13, 2.51],
    [15.6, 2.35],
  ]);
  const keys = [4.87, 5.73, 8.53];
  const xs = stations(0, 15.55, 0.16, [0.05, 0.12, ...keys, 5.5, 5.95, 9.4]);
  loft(
    ac.skin,
    xs,
    x => [
      [0, ty(x)],
      [s1z(x), s1y(x)],
      [s2z(x), s2y(x)],
      [ez(x), ey(x)],
    ],
    { crease: [3], seg: [4, 5, 6], sym0: true, tag: 'top' },
  );
  // ---- vientre del morro, entre tomas
  const by = C([
    [0, 1.95],
    [0.25, 1.83],
    [0.5, 1.75],
    [1, 1.63],
    [1.5, 1.54],
    [2, 1.475],
    [3, 1.36],
    [4, 1.25],
    [4.4, 1.17],
    [5, 1.12],
    [6.9, 1.1],
  ]);
  const bz = C([
    [0, 0],
    [0.5, 0.1],
    [1, 0.15],
    [2, 0.2],
    [4, 0.21],
    [5.5, 0.22],
    [6.1, 0.16],
    [6.75, 0.03],
  ]);
  const hz = C([
      [4.87, 0.875],
      [5.6, 0.74],
      [6.75, 0.45],
    ]),
    ezf = x => (x < 4.87 ? ez(x) : hz(x));
  const xf = stations(0, 6.75, 0.16, [0.05, 0.12, 4.87]);
  loft(
    ac.skin,
    xf,
    x => {
      const e = [ezf(x), x > 4.87 ? 2.24 : ey(x)],
        b = by(x),
        z = bz(x);
      return [e, [lerp(z, e[0], 0.66), lerp(b, e[1], 0.55)], [lerp(z, e[0], 0.28), lerp(b, e[1], 0.17)], [z, b], [0, b]];
    },
    { crease: [0, 3], seg: [5, 5, 4, 2], tag: 'bot' },
  );
  // ---- góndola: labio caret → tobera
  const TI = [4.9, 2.215, 0.93],
    TO = [5.66, 2.105, 1.79],
    BO = [6.1, 1.2, 1.15],
    BI = [5.5, 1.385, 0.44];
  const boz = C([
      [6.1, 1.15],
      [7, 1.16],
      [15.6, 1.13],
    ]),
    boy = C([
      [6.1, 1.2],
      [6.5, 1.13],
      [7, 1.1],
      [11.6, 1.1],
      [12.2, 1.13],
      [13, 1.27],
      [14, 1.42],
      [15.6, 1.61],
    ]);
  const biz = C([
      [5.5, 0.44],
      [6, 0.32],
      [6.7, 0.0],
      [16, 0],
    ]),
    biy = C([
      [5.5, 1.385],
      [6, 1.2],
      [6.7, 1.105],
      [11.6, 1.1],
      [12.2, 1.13],
      [13, 1.27],
      [14, 1.42],
      [15.6, 1.61],
    ]);
  const wx = stations(0, 1.3, 0.13).map(v => v / 1.3),
    tail = stations(7.2, 15.55, 0.16, [8.53]).slice(1);
  const nac = (X, w) => {
    // w<1: transición del labio inclinado a estaciones planas
    const xe = w < 1 ? lerp(TO[0], X, w) : X,
      xo = w < 1 ? lerp(BO[0], X, w) : X,
      xi = w < 1 ? lerp(BI[0], X, w) : X;
    const E = w === 0 ? [TO[2], TO[1], TO[0]] : [ez(xe), ey(xe), xe],
      O = [boz(xo), boy(xo), xo],
      I = [biz(xi), biy(xi), xi];
    const bul = 0.045 * Math.min(1, w * 1.2);
    const M = [(E[0] + O[0]) / 2 + bul, (E[1] + O[1]) / 2 - bul * 0.3, (E[2] + O[2]) / 2];
    return [E, M, O, I];
  };
  const rows = [...wx.map(w => nac(7.2, w)), ...tail.map(x => nac(x, 1))].map(P => section(P, [2], [5, 5, 7]).map(q => [q[2], q[1], q[0]]));
  ac.skin.grid(rows, { center: i => [rows[i][0][0], 2.0, 0.5], tag: 'bot' });
  // pared interior de la toma (canal separador de capa límite) y techo
  ac.skin.grid(
    [0, 0.25, 0.5, 0.75, 1].map(t =>
      [0, 0.25, 0.5, 0.75, 1].map(u => [
        lerp(lerp(TI[0], BI[0], u), 6.9, t),
        lerp(lerp(TI[1], BI[1], u), lerp(2.2, 1.15, u), t),
        lerp(lerp(TI[2], BI[2], u), lerp(0.8, 0.02, u), t),
      ]),
    ),
    { center: [5.8, 1.8, 1.3], tag: 'bot' },
  );
  ac.skin.grid(
    [
      [
        [TI[0] - 0.03, 2.236, 0.88],
        [TI[0], TI[1], TI[2]],
      ],
      [
        [6.8, 2.236, 0.6],
        [6.8, TI[1], 0.75],
      ],
    ],
    { center: [5.5, 3, 0.8], tag: 'bot' },
  );
  duct(
    ac,
    [TI, TO, BO, BI].map(p => p.slice()),
    {
      path: [
        [5.55, 1.72, 1.08],
        [6.4, 2.0, 0.98],
        [7.2, 2.1, 0.8],
        [8.4, 2.12, 0.7],
      ],
      r: 0.28,
    },
  );
  ac.skin.both();
  // ---- vigas de cola y carenado central
  const bt = C([
      [14.4, 2.44],
      [15.5, 2.35],
      [17, 2.2],
      [18.1, 2.11],
    ]),
    bb = C([
      [14.4, 1.5],
      [15.5, 1.63],
      [17, 1.88],
      [18.1, 2.0],
    ]);
  const bx = stations(14.4, 17.45, 0.1),
    B = new Soup(),
    md = x => (bt(x) + bb(x)) / 2,
    tp = x => lerp(1, 0.1, Math.pow(clamp((x - 16.45) / 1.0), 1.25)),
    sq1 = (y, x, xi) => lerp(md(x), y, tp(xi));
  loft(
    B,
    bx,
    x => {
      const t = clamp((x - 15) / 2.45),
        xo = x + 0.67 * t,
        zo = C(
          [
            [14.4, 1.94],
            [15.1, 1.93],
            [18.12, 1.74],
          ],
          true,
        )(xo),
        q = (y, X) => sq1(y, X, x),
        y0 = q(bb(x), x),
        y1 = q(bt(x), x),
        y0o = q(bb(xo), xo),
        y1o = q(bt(xo), xo),
        m = (y0o + y1o) / 2,
        k = tp(x);
      return [
        [1.12, y1, x],
        [1.5, lerp(y1, y1o, 0.5) + 0.012 * k, lerp(x, xo, 0.5)],
        [zo - 0.1 * k, y1o - 0.04 * k, xo],
        [zo, m, xo],
        [zo - 0.12 * k, y0o + 0.05 * k, xo],
        [1.45, lerp(y0, y0o, 0.5) - 0.005 * k, lerp(x, xo, 0.5)],
        [1.12, y0, x],
      ];
    },
    { crease: [0, 3, 6], seg: 3, cz: 1.5, tag: 'auto' },
  );
  B.grid(
    bx.map(x => [
      [x, sq1(bt(x), x, x), 1.12],
      [x, sq1(bb(x), x, x), 1.12],
    ]),
    { center: () => [16, 2, 1.5], tag: 'side' },
  );
  ac.skin.add(B.both());
  const mt = C([
      [14.2, 2.6],
      [15.5, 2.46],
      [17.2, 2.2],
      [17.58, 2.12],
    ]),
    mb = C([
      [14.1, 1.45],
      [14.6, 1.44],
      [15.5, 1.57],
      [17.2, 1.9],
      [17.58, 2.0],
    ]),
    mz = C(
      [
        [14.1, 0.02],
        [14.6, 0.165],
        [17.2, 0.165],
        [17.58, 0.05],
      ],
      true,
    );
  const MT = new Soup();
  loft(
    MT,
    stations(14.1, 17.58, 0.2, [14.6, 17.2]),
    x => [
      [0, mt(x)],
      [mz(x) * 0.8, mt(x)],
      [mz(x), mt(x) - 0.03],
      [mz(x), mb(x) + 0.03],
      [mz(x) * 0.8, mb(x)],
      [0, mb(x)],
    ],
    { crease: [1, 2, 3, 4], seg: 2, tag: 'auto' },
  );
  ac.skin.add(MT.both()).add(
    new Soup().grid(
      [
        [
          [17.58, 2.12, -0.05],
          [17.58, 2.12, 0.05],
        ],
        [
          [17.58, 2.0, -0.05],
          [17.58, 2.0, 0.05],
        ],
      ],
      { center: [17, 2, 0], tag: 'side' },
    ),
  );
  // ---- alas y colas
  const LE = z => (z < 6.78 ? 8.53 + ((z - 2.12) * (12.7 - 8.53)) / 4.66 : 12.7),
    TE = z => (z > 5.92 ? 14.62 - ((z - 5.92) * (14.62 - 13.86)) / 0.86 : 14.62 + (5.92 - z) * 0.293);
  const wy = z => 2.205 - (z - 1.9) * 0.043;
  wing(ac, {
    z0: 1.72,
    z1: 6.78,
    LE,
    TE,
    y: wy,
    tc: z => lerp(0.056, 0.043, (z - 1.9) / 4.9) * lerp(0.12, 1, smooth(1.72, 2.62, z)),
    keys: [1.9, 2.12, 2.27, 5.92, 6.6],
    slat: { z0: 2.42, z1: 6.42, line: z => LE(z) + lerp(0.72, 0.42, (z - 2.42) / 4) },
    surfs: [
      { name: 'flap', z0: 2.92, z1: 4.52, line: z => 14.32 + (2.92 - z) * 0.275 },
      { name: 'ail', z0: 4.52, z1: 5.92, line: z => 14.31 + (4.52 - z) * 0.29 },
    ],
  });
  const cant = (28 * Math.PI) / 180,
    dv = [0, Math.cos(cant), Math.sin(cant)],
    nv = [0, -Math.sin(cant), Math.cos(cant)];
  const F1 = 3.13,
    fL = s => 13.0 + (s * (14.27 - 13.0)) / F1,
    fT = s => 17.02 - (s * (17.02 - 15.62)) / F1;
  fin(ac, 'fin', {
    base: [0, 2.32, 1.5],
    dir: dv,
    nrm: nv,
    s0: -0.12,
    s1: F1,
    LE: fL,
    TE: fT,
    tc: s => 0.042,
    keys: [2.86],
    rudder: { s0: 0.32, s1: 2.86, line: s => 16.1 - s * 0.405 },
  });
  const hL = z => (z < 4.42 ? 15.02 + (z - 2.0) * 0.902 : 17.2),
    hT = z => (z < 2.78 ? 18.22 + (z - 2.0) * 0.9 : 18.92 - (z - 2.78) * 0.3);
  fin(ac, 'stab', {
    base: [0, 2.1, 0],
    dir: [0, 0, 1],
    nrm: [0, 1, 0],
    s0: 1.955,
    s1: 4.42,
    LE: hL,
    TE: hT,
    tc: () => 0.043,
    keys: [2.78],
    pivot: [17.0, 2.1, 1.95],
    axis: [0, 0, 1],
  });
  samplers(ac);
  // ---- puertas: bodega principal (plegado doble), laterales, tren y cañón
  const d0 = v => saw(6.92, 0, 1.06, 3, 0.1)(v),
    d1 = v => saw(10.98, 0, 1.06, 3, 0.1)(v);
  door(ac, { name: 'main_o', v0: 0.4, v1: 1.05, x0: d0, x1: d1, hinge: 'v1', side: 2, teeth: 3, group: 'main', open: 88 });
  door(ac, { name: 'main_i', v0: 0.012, v1: 0.4, x0: d0, x1: d1, hinge: 'v1', side: 2, teeth: 2, group: 'main', open: 100, parent: 'main_o' });
  bay(ac.well('main'), { ac, shell: ac.detail, x0: 6.98, x1: 11.02, z0: 0.02, z1: 1.07, yt: 1.8, yb: 1.14, ribs: 9, mirror: true });
  const s0 = v => saw(7.12, 1.3, 1.78, 2, 0.09)(v),
    s1 = v => saw(10.36, 1.3, 1.78, 2, 0.09)(v);
  door(ac, { name: 'side_l', v0: 1.31, v1: 1.54, x0: s0, x1: s1, hinge: 'v0', side: 2, teeth: 1, group: 'side', open: 80, th: 0.025 });
  door(ac, { name: 'side_u', v0: 1.54, v1: 1.77, x0: s0, x1: s1, hinge: 'v1', side: 2, teeth: 1, group: 'side', open: 105, th: 0.025 });
  bay(ac.well('side'), { ac, shell: ac.detail, x0: 7.14, x1: 10.44, z0: 1.17, z1: 1.79, yt: 2.06, yb: z => 1.3, ribs: 7, seed: 3, mirror: true });
  for (const z of [0.2, 0.54, 0.88])
    for (const s of [-1, 1]) {
      const x = z === 0.54 ? 8.72 : 9.05;
      ejector(ac.well('main'), x, 1.56, z * s, 1.6, 'lgrey', 0.18);
      ac.bays.push({ bay: 'main', type: 'AIM120D', pos: [x, 1.41, z * s], drop: 1, side: s, roll: 0 });
    }
  for (const s of [1, -1]) {
    // trapecio AIM-9X
    const S = new Soup();
    S.geom(rbox(1.9, 0.06, 0.06, 0.01), 'lgrey', { pos: [8.75, 1.905, 1.37] });
    for (const x of [8.0, 9.5]) {
      rod(S, [x, 1.91, 1.36], [x - 0.1, 1.99, 1.2], 0.018, 'steel', 8);
      S.geom(rbox(0.12, 0.05, 0.08, 0.01), 'dark', { pos: [x, 1.87, 1.37] });
    }
    S.geom(rbox(1.2, 0.02, 0.03, 0.004), 'steel', { pos: [8.75, 1.868, 1.37] });
    if (s < 0) {
      const q = S.mirrored();
      S.p = q.p;
    }
    ac.parts.push({
      name: 'trap' + (s > 0 ? 'L' : 'R'),
      kind: 'detail',
      soup: S,
      pivot: [8.75, 1.95, 1.2 * s],
      axis: [1, 0, 0],
      slide: [-0.0, -0.12, 0.52 * s],
      side: s,
    });
    ac.bays.push({ bay: 'side', type: 'AIM9X', pos: [8.75, 1.79, 1.37 * s], rail: 'trap' + (s > 0 ? 'L' : 'R'), drop: 0, side: s });
  }
  door(ac, {
    name: 'ng',
    v0: 0.012,
    v1: 0.2,
    x0: v => 4.66 + v * 0.7,
    x1: v => 6.2 - v * 0.5,
    hinge: 'v1',
    side: 2,
    teeth: 1,
    group: 'gear',
    open: 92,
    th: 0.025,
  });
  bay(ac.detail, { ac, x0: 4.62, x1: 6.24, z0: -0.2, z1: 0.2, yt: 1.84, yb: 1.16, ribs: 4, seed: 5 });
  door(ac, {
    name: 'mgo',
    v0: 1.42,
    v1: 2.36,
    x0: v => saw(11.12, 1.42, 2.36, 2, 0.1)(v),
    x1: v => saw(12.42, 1.42, 2.36, 2, 0.1)(v),
    hinge: 'v1',
    side: 2,
    teeth: 2,
    group: 'gear',
    open: 78,
    th: 0.03,
  });
  door(ac, {
    name: 'mgi',
    v0: 1.0,
    v1: 1.42,
    x0: v => 11.18 + (1.42 - v) * 0.25,
    x1: v => 12.4 - (1.42 - v) * 0.4,
    hinge: 'v0',
    side: 2,
    teeth: 1,
    group: 'gear',
    open: 80,
    th: 0.025,
  });
  bay(ac.detail, { ac, x0: 11.14, x1: 12.46, z0: 0.98, z1: 2.38, yt: 2.2, yb: z => 1.2, ribs: 3, seed: 8, mirror: true });
  // ---- tren
  const ng = new Soup();
  strut(ng, [5.72, 1.78, 0], [5.5, 0.31, 0], 0.058);
  wheel(ng, [5.5, 0.31, 0], 0.31, 0.22);
  for (const [y, r] of [
    [1.02, 0.062],
    [0.86, 0.05],
  ]) {
    ng.geom(cyl(r, r * 0.72, 0.07, 22), 'dark', { pos: [5.49, y, 0], rot: [0, 0, Math.PI / 2], tint: 3 });
    ng.geom(cyl(r * 0.88, r * 0.88, 0.006, 22), 'navw', { pos: [5.452, y, 0], rot: [0, 0, Math.PI / 2], tint: 0.4 });
    rod(ng, [5.52, y, 0], [5.6, y + 0.02, 0], 0.016, 'steel', 8);
  }
  rbf(ng, [5.6, 1.12, 0.1], 0.44, 0.4);
  for (const s of [-1, 1]) {
    rod(ng, [5.5, 0.31, s * 0.14], [5.56, 0.72, s * 0.12], 0.022, 'white', 8);
  }
  rod(ng, [5.56, 0.72, -0.12], [5.56, 0.72, 0.12], 0.03, 'white', 8);
  rod(ng, [5.66, 1.25, 0], [6.12, 1.7, 0], 0.028, 'white', 8);
  ng.geom(rbox(0.06, 0.1, 0.16, 0.01), 'dark', { pos: [5.6, 1.12, 0] });
  ng.geom(cyl(0.05, 0.04, 0.05, 14), 'navw', { pos: [5.54, 1.0, 0.0], rot: [0, 0, Math.PI / 2], tint: 0.4 });
  ac.parts.push({ name: 'gearN', kind: 'detail', soup: ng, pivot: [5.72, 1.78, 0], axis: [0, 0, 1], gear: 98 });
  const mg = new Soup();
  strut(mg, [11.55, 1.9, 1.3], [11.67, 0.485, 1.4], 0.085);
  rod(mg, [11.67, 0.485, 1.38], [11.67, 0.485, 1.72], 0.06, 'steel', 12);
  wheel(mg, [11.67, 0.485, 1.62], 0.485, 0.34);
  rbf(mg, [11.43, 1.42, 1.52], 0.46, 0.3);
  rod(mg, [11.6, 1.25, 1.34], [11.2, 2.0, 1.2], 0.04, 'white', 10);
  rod(mg, [11.6, 1.35, 1.34], [11.75, 2.05, 1.95], 0.035, 'white', 10);
  ac.parts.push(
    { name: 'gearL', kind: 'detail', soup: mg, pivot: [11.55, 1.9, 1.3], axis: [1, 0, 0], gear: -70 },
    { name: 'gearR', kind: 'detail', soup: mg.mirrored(), pivot: [11.55, 1.9, -1.3], axis: [1, 0, 0], gear: 70 },
  );
  // ---- cúpula monocasco
  const cw = C([
      [2.52, 0],
      [2.62, 0.12],
      [2.85, 0.29],
      [3.3, 0.44],
      [3.9, 0.54],
      [4.5, 0.565],
      [5, 0.55],
      [5.4, 0.47],
      [5.7, 0.3],
      [5.92, 0.1],
      [5.97, 0],
    ]),
    ct = C([
      [2.52, 2.61],
      [2.75, 2.79],
      [3, 2.955],
      [3.5, 3.245],
      [3.75, 3.34],
      [4.2, 3.4],
      [4.7, 3.37],
      [5.2, 3.28],
      [5.6, 3.2],
      [5.97, 3.13],
    ]);
  const bs = x => (ac.sy(x, Math.max(0.004, cw(x)), 1) ?? 2.7) - 0.006;
  const D = { w: cw, base: bs, top: ct, a: 0.8, b: 0.92 },
    cx = stations(2.52, 5.97, 0.11, [2.55, 2.6, 5.9, 5.95]);
  const gl = new Soup(),
    fr = new Soup();
  domePatch(gl, D, { xs: cx, tag: 'glass', n: 40 });
  for (const s of [0, 1]) domePatch(fr, D, { xs: cx, t0: s ? Math.PI - 0.16 : 0, t1: s ? Math.PI : 0.16, n: 3, off: 0.008, th: 0.03, tag: 'grey', tint: 0.9 });
  domePatch(fr, D, { xs: [2.522, 2.54, 2.565], n: 20, off: 0.008, tag: 'grey', tint: 0.9 });
  domePatch(fr, D, { xs: [5.62, 5.72, 5.82, 5.92, 5.965], n: 20, off: 0.008, tag: 'grey', tint: 0.9 });
  ac.canopy = { glass: gl, frame: fr, pivot: [5.95, 2.95, 0], axis: [0, 0, 1], open: 32, tint: 'gold' };
  const hole = [];
  const hx = stations(2.75, 5.68, 0.1);
  hx.forEach(x => hole.push([x, 0]));
  ac.holes.push({ seal: true, region: 'top', poly: [...hx.map(x => [x, Math.max(0.02, cw(x) - 0.045)]), [5.68, -0.1], [2.75, -0.1]] });
  sillSeal(ac, hx, x => Math.max(0.02, cw(x) - 0.045));
  ac.panels = tub(ac.detail, {
    x0: 2.76,
    x1: 5.66,
    w: x => Math.max(0.05, cw(x) - 0.05),
    top: ct,
    yf: 1.86,
    sill: x => bs(x) - 0.012,
    xp: 3.55,
    yp: 2.79,
    kind: 'f22',
  });
  seat(ac.detail, 4.55, 2.06, 0.5, { type: 'ACES', top: 3.17 });
  ac.eye = [4.3, 3.08];
  pilot((ac.pilot = new Soup()), 4.4, 2.3, 3.06, { head: (ac.pilotHead = new Soup()), suit: 'olive', helmet: 'hgu' });
  ac.hud = { pos: [3.5, 3.045, 0], w: 0.285, h: 0.235, tilt: 0.42, kind: 'us' };
  ac.screens = [
    { pos: [3.585, 2.56, 0], w: 0.21, h: 0.21, k: 0 },
    { pos: [3.59, 2.6, 0.21], w: 0.16, h: 0.16, k: 1 },
    { pos: [3.59, 2.6, -0.21], w: 0.16, h: 0.16, k: 2 },
    { pos: [3.612, 2.318, 0], w: 0.16, h: 0.16, k: 3 },
  ];
  // ---- toberas 2D F119
  const nz = 0.64,
    hw = 0.458,
    yc = 2.03;
  for (const up of [1, -1]) {
    const S = new Soup(),
      nu = 14,
      nw = 12,
      end = v => 16.42 + 0.46 * (1 - Math.abs(2 * v - 1)),
      out = C(
        up > 0
          ? [
              [0, 0.385],
              [0.5, 0.33],
              [1, 0.185],
            ]
          : [
              [0, 0.405],
              [0.5, 0.335],
              [1, 0.185],
            ],
      ),
      inn = C([
        [0, 0.33],
        [0.35, 0.2],
        [0.6, 0.165],
        [1, 0.172],
      ]);
    const g = (f, d) =>
      Array.from({ length: nw + 1 }, (_, j) =>
        Array.from({ length: nu + 1 }, (_, i) => {
          const v = j / nw,
            u = i / nu;
          return [lerp(15.4, end(v), u) - d, yc + up * f(u), nz + (v * 2 - 1) * hw];
        }),
      );
    const O = g(out, 0),
      I = g(inn, 0);
    S.grid(O, { center: [16, yc, nz], tag: 'ti', tint: null });
    S.grid(I, { center: [16, yc, nz], tag: 'burnt', inv: true, tint: 1.8 });
    const per = [O.map(r => r[nu]), I.map(r => r[nu])];
    S.grid(per, { center: [15.5, yc, nz], tag: 'steel', tint: 0.5 });
    for (const j of [0, nw]) S.grid([O[j], I[j]], { center: [16, yc, nz], tag: 'burnt' });
    for (let k = 1; k < 6; k++) {
      const v = k / 6,
        z = nz + (v * 2 - 1) * hw;
      for (let i = 2; i < nu - 1; i += 1) {
        const u0 = i / nu,
          u1 = (i + 0.92) / nu,
          xa = lerp(15.4, end(v), u0),
          xb = lerp(15.4, end(v), u1);
        S.geom(rbox(xb - xa, 0.006, 0.012, 0.002), 'burnt', { pos: [(xa + xb) / 2, yc + up * (inn((u0 + u1) / 2) - 0.004), z], tint: 0.6 });
      }
    }
    for (const j of [0, nw])
      for (const inv of [false, true])
        S.grid([O[j].slice(0, nu - 1), O[j].slice(0, nu - 1).map(([x, , z], i) => [x, yc + up * Math.max(0.03, inn(i / nu) - 0.17 * (1 - i / nu)), z])], {
          center: [16, yc, nz],
          tag: 'burnt',
          tint: 0.8,
          inv,
        }); // faldón lateral: cierra la rendija al abrir la aleta
    // paneles RAM en chevrón sobre la cara exterior
    const zg = [
      [0.05, 0.335],
      [0.35, 0.652],
      [0.667, 0.982],
    ];
    zg.forEach(([a, b], q) => {
      const P = Array.from({ length: nw + 1 }, (_, j) =>
        [0, 0.2, 0.4, 0.6, 0.8, 1]
          .map(t => lerp(a, b, t))
          .map(u => {
            const v = lerp(0.03, 0.97, j / nw),
              z = Math.abs(2 * v - 1),
              uu = clamp(u + (q < 2 || u < 0.9 ? 0.06 * (1 - Math.abs(((v * 4) % 2) - 1)) - 0.03 : 0), 0.02, 0.975);
            return [lerp(15.4, end(v), uu), yc + up * (out(uu) + 0.005), nz + (v * 2 - 1) * hw];
          }),
      );
      S.grid(P, { center: [16, yc, nz], tag: 'grey', tint: q === 1 ? 0.62 : 0.7 });
    });
    const nm = up > 0 ? 'nzU' : 'nzD';
    ac.parts.push(
      { name: nm + 'L', kind: 'detail', soup: S, pivot: [15.42, yc + up * 0.36, nz], axis: [0, 0, 1] },
      { name: nm + 'R', kind: 'detail', soup: S.mirrored(), pivot: [15.42, yc + up * 0.36, -nz], axis: [0, 0, 1] },
    );
  }
  const can = new Soup(),
    hot = new Soup(),
    sq = (x, r, hwz, hy, k) => {
      const o = [];
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * 2 * Math.PI,
          c = Math.cos(a),
          s = Math.sin(a),
          m = 1 / Math.max(Math.abs(c), Math.abs(s));
        o.push([x, yc + s * lerp(r, hy * m, k), nz + c * lerp(r, hwz * m, k)]);
      }
      return o;
    };
  const cr = [sq(13.4, 0.5, 0, 0, 0), sq(14.2, 0.5, 0.46, 0.4, 0.15), sq(14.8, 0.48, 0.455, 0.37, 0.7), sq(15.45, 0.45, 0.455, 0.335, 1)];
  can.grid(cr, { center: i => [cr[i][0][0], yc, nz], tag: 'ceramic', inv: true, closed: true, tint: t => 0.07 + 0.16 * t * t });
  for (const [z, o] of [
    [nz - hw - 0.014, -1],
    [nz + hw + 0.014, 1],
  ]) {
    // paredes laterales fijas: chapa recortada, nervios y remaches
    can.geom(
      plate(
        [
          [15.3, -0.33],
          [15.95, -0.315],
          [16.3, -0.205],
          [16.47, 0],
          [16.3, 0.205],
          [15.95, 0.315],
          [15.3, 0.33],
        ],
        0.026,
        0.005,
      ),
      'grey',
      { pos: [0, yc, z], tint: 0.95 },
    );
    can.geom(
      plate(
        [
          [15.42, -0.26],
          [15.92, -0.245],
          [16.2, -0.15],
          [16.32, 0],
          [16.2, 0.15],
          [15.92, 0.245],
          [15.42, 0.26],
        ],
        0.006,
        0.002,
      ),
      'burnt',
      { pos: [0, yc, z - o * 0.015], tint: 1 },
    );
    for (const x of [15.5, 15.72, 15.94]) can.geom(rbox(0.016, 0.54 - (x - 15.5) * 0.12, 0.012, 0.003), 'steel', { pos: [x, yc, z + o * 0.016], tint: 0.26 });
    for (const y of [-0.12, 0.12]) can.geom(rbox(0.68, 0.014, 0.012, 0.003), 'steel', { pos: [15.72, yc + y, z + o * 0.016], tint: 0.26 });
    for (let i = 0; i < 9; i++)
      for (const y of [-1, 1])
        can.geom(cyl(0.006, 0.006, 0.006, 6), 'steel', { pos: [15.4 + i * 0.065, yc + y * 0.29, z + o * 0.016], rot: [Math.PI / 2, 0, 0], tint: 0.6 });
  }
  for (const r of [0.12, 0.25, 0.38])
    lathed(
      hot,
      [
        [13.52, r - 0.018],
        [13.44, r],
        [13.52, r + 0.018],
      ],
      'hot',
      32,
    );
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * 2 * Math.PI;
    rod(hot, [13.5, Math.sin(a) * 0.08, Math.cos(a) * 0.08], [13.5, Math.sin(a) * 0.47, Math.cos(a) * 0.47], 0.012, 'hot', 5);
  }
  hot.fan(
    Array.from({ length: 24 }, (_, i) => [13.42, Math.sin((i / 12) * Math.PI) * 0.5, Math.cos((i / 12) * Math.PI) * 0.5]),
    'hotcore',
    [1, 0, 0],
  );
  hot.map((x, y, z) => [x, y + yc, z + nz]);
  ac.detail.add(can.both());
  ac.hot.add(hot.both());
  ac.holes.push(
    {
      region: 'top',
      poly: [
        ...Array.from({ length: 13 }, (_, i) => {
          const z = 0.165 + (i / 12) * 0.895;
          return [15.18 + 0.08 * (1 - Math.abs(((i / 3) % 2) - 1)), z];
        }),
        [15.7, 1.06],
        [15.7, 0.165],
      ],
      xm: 15.6,
    },
    {
      region: 'bot',
      poly: [
        ...Array.from({ length: 13 }, (_, i) => {
          const z = 0.165 + (i / 12) * 0.895;
          return [15.2 + 0.08 * (1 - Math.abs(((i / 3) % 2) - 1)), z];
        }),
        [15.7, 1.06],
        [15.7, 0.165],
      ],
      xm: 15.6,
    },
  );
  for (const s of [1, -1]) ac.nozzles.push({ pos: [16.55, yc, nz * s], pivot: [15.42, yc, nz * s], rect: [hw * 0.92, 0.17], side: s, type: '2d', len: 8 });
  {
    // carenado de transición piel → pétalo (arriba y abajo) en titanio, con cantos en sierra, y paredes laterales de la góndola
    const F = new Soup(),
      zz = Array.from({ length: 25 }, (_, i) => 0.15 + (i / 24) * 0.93),
      sawx = z => 15.17 + 0.08 * (1 - Math.abs(((((((z - 0.165) / 0.895) * 4) % 2) + 2) % 2) - 1));
    for (const s of [1, -1]) {
      const s0 = (x, z) => ac.sy(x, z, s) ?? yc + s * 0.45,
        sk = (x, z) => {
          const v = [-0.12, -0.08, -0.04, 0, 0.04, 0.08, 0.12].map(d => s0(x, clamp(z + d, 0.16, 1.05))).sort((a, b) => a - b);
          return (v[2] + v[3] + v[4]) / 3; /* mediana: ignora la raíz de deriva y otras piezas que cruzan la vertical */
        },
        rows = [0, 1, 2, 3, 4, 5].map(q =>
          zz.map(z => {
            const x0 = sawx(z),
              x = q === 0 ? x0 - 0.06 : q === 5 ? 15.62 : lerp(x0 + 0.015, 15.455, (q - 1) / 3),
              k = q < 2 ? 0 : clamp((x - x0) / (15.455 - x0)),
              zk = Math.min(z, 1.06),
              ys = s * Math.min(s * sk(Math.min(x, q > 1 ? x0 - 0.02 : 15.3), zk), s * sk(15.08, zk)) + s * (q === 0 ? 0.003 : 0.005),
              yp = q === 5 ? yc + s * 0.335 : yc + s * 0.392;
            return [x, lerp(ys, yp, k * k * (3 - 2 * k)), z];
          }),
        );
      F.grid(rows, { center: [15.4, yc, nz], tag: 'grey', tint: 0.8 });
      for (const z of [0.15, 1.135]) {
        const col = [15.02, 15.2, 15.4, 15.6, 15.8, 16.0].map((x, i) => [
          [x, yc, z],
          [x, yc + s * lerp(z > 1 ? 0.35 : 0.44, 0.22, i / 5), z],
        ]);
        for (const o of [-9, 9]) F.grid(col, { center: [15.4, yc, z + o], tag: 'ti', tint: 0.42 });
      }
    }
    ac.detail.add(F.both());
  }
  // ---- cañón M61A2: raíz alar derecha, compuerta dorsal
  ac.gun = { name: 'M61A2 Vulcan 20 mm', rpm: 6000, ammo: 480, v: 1050, barrels: 6, pos: [8.72, 2.52, -1.62], flash: 0.55, cal: 0.02, n: 1, tr: 4 };
  ac.gunDoor = { x0: 8.05, x1: 9.0, z0: -1.74, z1: -1.5, up: 1, open: 62 };
  ac.spec = [
    ['Longitud', '18,92 m'],
    ['Envergadura', '13,56 m'],
    ['Altura', '5,08 m'],
    ['Motores', '2 × P&W F119-PW-100'],
    ['Empuje máx.', '2 × 156 kN'],
    ['Velocidad', 'Mach 2,25 aprox.'],
    ['Cañón', 'M61A2 · 20 mm · 480 disp.'],
    ['Bodegas', '6 × AIM-120D + 2 × AIM-9X'],
  ];
  // luces, sensores y extremos
  ac.tips = [
    [14.0, wy(6.78), 6.78],
    [18.5, 2.1, 4.42],
  ];
  ac.lights = [
    { p: [12.95, wy(6.7), 6.785], c: 'r' },
    { p: [12.95, wy(6.7), -6.785], c: 'g' },
    { p: [17.6, 2.06, 0], c: 'w' },
  ];
  const A = ac.detail;
  for (const s of [-1, 1]) {
    rod(A, [1.62, 2.0, s * 0.585], [1.42, 1.985, s * 0.66], 0.012, 'steel', 8, null, 0.004);
    rod(A, [1.75, 1.72, s * 0.4], [1.55, 1.7, s * 0.47], 0.012, 'steel', 8, null, 0.004);
  }
  for (const l of ac.lights)
    A.geom(rbox(...(l.c === 'r' || l.c === 'g' ? [0.16, 0.035, 0.02] : [0.05, 0.022, 0.016]), 0.006, 2), l.c === 'r' ? 'navr' : l.c === 'g' ? 'navg' : 'navw', {
      pos: l.p,
    });
  ac.chaff = [
    [12.6, 1.35, 1.2],
    [12.6, 1.35, -1.2],
  ];
  return ac;
}
