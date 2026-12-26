// Sukhoi Su-57 — estaciones digitalizadas de perfil/planta/panza (55 px/m) y alzados frontal/trasero (136 px/m).
import { radome, Soup, C, lerp, clamp, stations, loft, section, rbox, cyl, rod, hose } from './geo.js';
import { wing, fin, door, saw, bay, ejector, wheel, rbf, strut, seat, pilot, tub, sillSeal, domePatch, lathed } from './common.js';
import { newAircraft, samplers, duct } from './f22.js';
import { roundNozzle, abCan } from './f35.js';
import * as THREE from 'three';

export function buildSu57() {
  const ac = newAircraft({ id: 'su57', name: 'Su-57 (Felon)', maker: 'Sukhoi', L: 20.1, span: 14.1, H: 4.6, cg: [11.4, 2.1], doorTag: 'bot' });
  const ty = C([
    [0, 1.76],
    [0.5, 1.93],
    [1, 2.075],
    [1.5, 2.215],
    [2, 2.33],
    [2.5, 2.41],
    [3, 2.47],
    [4, 2.6],
    [4.8, 2.74],
    [5.3, 2.92],
    [5.75, 3.035],
    [6, 3.02],
    [7, 2.95],
    [8, 2.87],
    [9, 2.79],
    [10, 2.71],
    [11, 2.63],
    [12, 2.6],
    [14, 2.585],
    [16.6, 2.54],
  ]);
  const s1z = C([
      [0, 0],
      [0.5, 0.09],
      [1, 0.17],
      [2, 0.3],
      [3, 0.42],
      [4, 0.5],
      [5, 0.46],
      [5.75, 0.33],
      [7, 0.36],
      [9, 0.42],
      [12, 0.5],
      [16.6, 0.5],
    ]),
    s1y = C([
      [0, 1.76],
      [0.5, 1.905],
      [1, 2.03],
      [2, 2.27],
      [3, 2.42],
      [4, 2.57],
      [5, 2.8],
      [5.75, 2.95],
      [7, 2.87],
      [9, 2.72],
      [10, 2.66],
      [12, 2.57],
      [16.6, 2.5],
    ]);
  const s2z = C([
      [0, 0],
      [0.5, 0.16],
      [1, 0.3],
      [2, 0.49],
      [3, 0.62],
      [4, 0.71],
      [5, 0.74],
      [5.95, 0.72],
      [7, 0.74],
      [9, 0.82],
      [12, 0.8],
      [16.6, 0.8],
    ]),
    s2y = C([
      [0, 1.76],
      [0.5, 1.84],
      [1, 1.93],
      [2, 2.1],
      [3, 2.21],
      [4, 2.34],
      [5, 2.48],
      [5.95, 2.56],
      [7, 2.55],
      [9, 2.5],
      [11, 2.45],
      [12, 2.46],
      [14, 2.47],
      [16.6, 2.4],
    ]);
  const s3z = C([
      [0, 0],
      [0.5, 0.185],
      [1, 0.35],
      [2, 0.56],
      [3, 0.69],
      [5, 0.84],
      [5.95, 0.86],
      [7, 0.93],
      [8, 1.1],
      [10, 1.28],
      [12, 1.34],
      [16.6, 1.36],
    ]),
    s3y = C([
      [0, 1.76],
      [0.5, 1.8],
      [1, 1.87],
      [2, 2.0],
      [3, 2.09],
      [5, 2.24],
      [5.95, 2.27],
      [7, 2.28],
      [8, 2.33],
      [10, 2.42],
      [11, 2.5],
      [12, 2.6],
      [13, 2.68],
      [14.5, 2.755],
      [16.6, 2.75],
    ]);
  const s4z = C([
      [0, 0],
      [0.5, 0.197],
      [1, 0.37],
      [2, 0.588],
      [3, 0.72],
      [5, 0.88],
      [5.95, 0.915],
      [7, 1.0],
      [7.5, 1.12],
      [8.2, 1.7],
      [9, 1.95],
      [10, 2.02],
      [12, 1.95],
      [16.6, 1.92],
    ]),
    s4y = C([
      [0, 1.76],
      [0.5, 1.785],
      [1, 1.835],
      [2, 1.93],
      [3, 2.0],
      [5, 2.12],
      [5.95, 2.14],
      [7, 2.13],
      [8.2, 2.18],
      [10, 2.27],
      [12, 2.33],
      [14, 2.42],
      [16.6, 2.36],
    ]);
  const ez = x =>
    x < 5.95
      ? C([
          [0, 0],
          [0.25, 0.1],
          [0.5, 0.205],
          [1, 0.385],
          [1.5, 0.51],
          [2, 0.605],
          [3, 0.745],
          [4, 0.84],
          [5, 0.9],
          [5.95, 0.945],
        ])(x)
      : C(
          [
            [5.95, 0.945],
            [7.35, 1.06],
            [8.2, 2.6],
            [9.9, 3.1],
            [10.6, 3.05],
            [15.2, 2.98],
            [16.93, 2.95],
          ],
          true,
        )(x);
  const ey = C([
      [0, 1.76],
      [1, 1.81],
      [3, 1.94],
      [5.95, 2.04],
      [7.35, 2.05],
      [8.2, 2.07],
      [9.9, 2.08],
      [13, 2.12],
      [16.93, 2.13],
    ]),
    under = C([
      [5.95, 2.0],
      [8.2, 1.97],
      [10, 1.94],
      [13, 1.98],
      [16.93, 2.06],
    ]);
  const K = [5.95, 7.35, 8.2, 9.9],
    xs = stations(0, 16.62, 0.16, [0.05, 0.12, ...K, 5.75]);
  loft(
    ac.skin,
    xs,
    radome(
      x => [
        [0, ty(x)],
        [s1z(x), s1y(x)],
        [s2z(x), s2y(x)],
        [s3z(x), s3y(x)],
        [s4z(x), s4y(x)],
        [ez(x), ey(x)],
      ],
      0.8,
      1.76,
    ),
    { crease: [5], seg: [3, 4, 4, 4, 5], sym0: true, tag: (j, i) => (j >= 7 && xs[i] < 5.9 ? 'side' : 'top') },
  );
  ac.detail.geom(cyl(0.004, 0.016, 0.12, 16), 'steel', { pos: [-0.02, 1.76, 0], rot: [0, 0, Math.PI / 2] }); // remate metálico del radomo
  // ---- morro inferior + quilla central (bodegas en tándem)
  const iz = C([
      [5.95, 0.945],
      [7.7, 0.86],
      [8.6, 0.65],
      [10, 0.64],
      [12, 0.64],
      [16.7, 0.74],
    ]),
    iy = C([
      [5.95, 2.04],
      [7.7, 1.96],
      [9, 1.84],
      [10, 1.8],
      [16.7, 1.92],
    ]);
  const by = C([
      [0, 1.76],
      [0.25, 1.65],
      [0.5, 1.57],
      [1, 1.46],
      [1.5, 1.39],
      [2, 1.36],
      [3, 1.355],
      [4, 1.39],
      [5, 1.415],
      [6, 1.44],
      [7.4, 1.48],
      [9, 1.51],
      [12, 1.54],
      [15, 1.58],
      [16.7, 1.61],
    ]),
    bz = C([
      [0, 0],
      [1, 0.08],
      [2, 0.16],
      [3, 0.24],
      [4.5, 0.36],
      [7, 0.53],
      [9, 0.57],
      [12, 0.575],
      [16.7, 0.64],
    ]);
  loft(
    ac.skin,
    stations(0, 16.7, 0.16, [0.05, 0.12, 5.95, 7.7]),
    radome(
      x => {
        const e = x > 5.95 ? [iz(x), iy(x)] : [ez(x), ey(x)],
          b = by(x),
          z = bz(x),
          k = clamp((x - 3) / 4);
        return [
          e,
          [lerp(lerp(z, e[0], 0.78), lerp(z, e[0], 0.7), k), lerp(b, e[1], 0.45)],
          [lerp(z, e[0], 0.35), lerp(b, e[1], 0.1)],
          [z * 0.9, b + 0.004],
          [0, b],
        ];
      },
      0.8,
      1.76,
    ),
    { crease: [0], seg: [5, 4, 2, 2], symN: true, tag: 'auto' },
  );
  // ---- góndolas
  const TI = [7.7, 1.955, 0.87],
    TO = [8.3, 1.94, 1.97],
    BO = [9.3, 1.27, 1.64],
    BM = [9.05, 1.33, 1.2],
    BI = [8.8, 1.4, 0.73];
  const noz = C([
      [8.3, 1.97],
      [10, 2.05],
      [13, 2.02],
      [16.62, 1.97],
    ]),
    noy = C([
      [8.3, 1.94],
      [10, 1.93],
      [13, 1.98],
      [16.62, 2.12],
    ]),
    qz = C([
      [9.3, 1.64],
      [10.5, 1.72],
      [13, 1.74],
      [15, 1.77],
      [16.62, 1.79],
    ]),
    qy = C([
      [9.3, 1.27],
      [10, 1.17],
      [11, 1.135],
      [13, 1.32],
      [15, 1.49],
      [16.62, 1.71],
    ]);
  const mz = C([
      [9.05, 1.2],
      [10.5, 1.3],
      [16.62, 1.36],
    ]),
    my = C([
      [9.05, 1.33],
      [9.5, 1.19],
      [10, 1.11],
      [10.6, 1.09],
      [11.5, 1.12],
      [13, 1.255],
      [15, 1.41],
      [16.62, 1.53],
    ]),
    pz = C([
      [8.8, 0.73],
      [10.5, 0.87],
      [13, 0.92],
      [16.62, 0.93],
    ]),
    py = C([
      [8.8, 1.4],
      [9.4, 1.24],
      [10, 1.15],
      [11, 1.12],
      [13, 1.29],
      [15, 1.47],
      [16.62, 1.71],
    ]),
    tz = C([
      [7.7, 0.87],
      [9, 0.69],
      [10, 0.67],
      [13, 0.69],
      [16.62, 0.75],
    ]),
    tY = C([
      [7.7, 1.955],
      [9, 1.9],
      [12, 1.92],
      [16.62, 2.14],
    ]);
  const W = stations(0, 1, 0.09),
    T0 = 10.4,
    aft = stations(T0, 16.62, 0.16).slice(1),
    nac = (X, w) => {
      const f = l => lerp(l, X, w),
        a = f(8.3),
        b = f(9.3),
        c = f(9.05),
        d = f(8.8),
        e = f(7.7);
      return section(
        [
          [noz(a), noy(a), a],
          [qz(b), qy(b), b],
          [mz(c), my(c), c],
          [pz(d), py(d), d],
          [tz(e), tY(e), e],
        ],
        w < 0.3 ? [1, 3] : [],
        [7, 5, 5, 7],
      ).map(q => [q[2], q[1], q[0]]);
    };
  const rn = [...W.map(w => nac(T0, w)), ...aft.map(x => nac(x, 1))];
  ac.skin.grid(rn, { center: i => [rn[i][8][0], 2.1, 1.3], tag: 'auto' });
  ac.skin.grid(
    stations(7.6, 16.62, 0.3).map(x => [
      [x, Math.min(iy(x), tY(x)) + 0.035, iz(x) - 0.06],
      [x, Math.min(iy(x), tY(x)) + 0.035, tz(x) + 0.1],
    ]),
    { center: [12, 4, 0.7], tag: 'bot' },
  ); // cierre de la ranura quilla-góndola
  // extradós inferior del LERX / raíz alar
  const uz = C(
    [
      [5.95, 0.945],
      [7.7, 0.87],
      [8.3, 1.97],
      [10, 2.05],
      [16.93, 1.96],
    ],
    true,
  );
  const xu = stations(5.95, 16.62, 0.2, [7.35, 7.7, 8.2, 8.3, 9.9]);
  ac.skin.grid(
    xu.map(x => {
      const e = ez(x),
        u = Math.min(uz(x), e - 0.001),
        y = under(x);
      return [
        [x, ey(x), e],
        [x, lerp(y, ey(x), 0.45), lerp(u, e, 0.93)],
        [x, y, lerp(u, e, 0.75)],
        [x, y, lerp(u, e, 0.4)],
        [x, x < 8.3 ? 1.95 : lerp(y, noy(x), 0.8), u],
      ];
    }),
    { center: i => [xu[i], 2.6, 1.5], tag: 'bot' },
  );
  // repisa trasera (soporte de estabilizadores)
  {
    const B = new Soup();
    loft(
      B,
      stations(16.4, 16.93, 0.13),
      x => [
        [2.0, 2.3],
        [2.4, 2.28],
        [2.8, 2.2],
        [2.95, 2.13],
        [2.8, 2.06],
        [2.4, 2.02],
        [2.0, 2.02],
      ],
      { crease: [0, 3, 6], seg: 2, cz: 2.4, tag: 'auto' },
    );
    const q = [
      [2.0, 2.3],
      [2.4, 2.28],
      [2.8, 2.2],
      [2.95, 2.13],
      [2.8, 2.06],
      [2.4, 2.02],
      [2.0, 2.02],
    ].map(p => [16.93, p[1], p[0]]);
    B.fan(q, 'dark', [1, 0, 0]);
    ac.skin.add(B);
  }
  duct(ac, [TI, TO, BO, BM, BI], {
    path: [
      [8.6, 1.68, 1.3],
      [10, 1.72, 1.32],
      [11.6, 1.95, 1.34],
      [12.8, 2.0, 1.35],
    ],
    r: 0.5,
    lipTag: 'auto',
    fanBlades: 28,
  });
  // ---- carenados subalares (bodegas laterales de R-74M2)
  const pw = C([
      [8.1, 0.02],
      [8.8, 0.2],
      [9.8, 0.27],
      [11.6, 0.27],
      [12.6, 0.16],
      [13.25, 0.02],
    ]),
    pc = C([
      [8.1, 2.34],
      [9.3, 2.62],
      [11, 2.75],
      [13.25, 2.87],
    ]),
    pb = C([
      [8.1, 1.96],
      [8.9, 1.8],
      [9.8, 1.72],
      [11.6, 1.74],
      [12.6, 1.86],
      [13.25, 1.99],
    ]),
    P = new Soup(),
    xp = stations(8.1, 13.25, 0.14);
  loft(
    P,
    xp,
    x => {
      const c = pc(x),
        w = pw(x),
        b = pb(x);
      return [
        [c - w, 2.02],
        [c - w * 0.82, lerp(b, 2, 0.4)],
        [c - w * 0.45, b],
        [c + w * 0.4, b + 0.01],
        [c + w * 0.8, lerp(b, 2, 0.45)],
        [c + w, 2.04],
      ];
    },
    { crease: [0, 2, 3, 5], seg: 3, cz: 2.7, tag: 'bot' },
  );
  ac.skin.add(P);
  ac.skin.both();
  // ---- aguijón de cola
  const gz = C(
      [
        [15.8, 0.66],
        [16.8, 0.72],
        [17.42, 0.73],
        [17.47, 0.66],
        [18.4, 0.6],
        [19, 0.49],
        [19.6, 0.28],
        [20.1, 0.005],
      ],
      false,
    ),
    gt = C([
      [15.8, 2.54],
      [17.4, 2.5],
      [18.4, 2.45],
      [19.3, 2.34],
      [20.1, 2.225],
    ]),
    gb = C([
      [15.8, 1.6],
      [17, 1.62],
      [17.6, 1.67],
      [18.4, 1.79],
      [19.3, 2.02],
      [20.1, 2.215],
    ]);
  loft(
    ac.skin,
    stations(15.8, 20.1, 0.13, [17.42, 17.47, 20.04]),
    x => {
      const z = gz(x),
        a = gt(x),
        b = gb(x),
        m = lerp(a, b, 0.42);
      return [
        [0, a],
        [z * 0.6, a - (a - m) * 0.1],
        [z * 0.92, lerp(a, m, 0.5)],
        [z, m],
        [z * 0.93, lerp(b, m, 0.4)],
        [z * 0.7, b + (m - b) * 0.03],
        [0, b],
      ];
    },
    { crease: [3], seg: 4, sym0: true, symN: true, tag: j => (j < 12 ? 'top' : 'bot') },
  );
  ac.skin.add(
    (() => {
      const q = new Soup();
      loft(
        q,
        stations(15.8, 20.1, 0.13, [17.42, 17.47, 20.04]),
        x => {
          const z = gz(x),
            a = gt(x),
            b = gb(x),
            m = lerp(a, b, 0.42);
          return [
            [0, a],
            [z * 0.6, a - (a - m) * 0.1],
            [z * 0.92, lerp(a, m, 0.5)],
            [z, m],
            [z * 0.93, lerp(b, m, 0.4)],
            [z * 0.7, b + (m - b) * 0.03],
            [0, b],
          ];
        },
        { crease: [3], seg: 4, sym0: true, symN: true, tag: j => (j < 12 ? 'top' : 'bot') },
      );
      return q.mirrored();
    })(),
  );
  // ---- LEVCON móviles, alas y colas
  {
    const LEl = z => 5.95 + ((z - 0.945) * (7.65 - 5.95)) / 1.5,
      H = z => (z < 1.06 ? 7.35 : 7.35 + (z - 1.06) * 0.55),
      S = new Soup(),
      T = (x, s, h) => [x, 2.045 + (s - 1) * 0.015 + h, s];
    const lE = z => (z < 2.45 ? LEl(z) : 7.65 + (z - 2.45) * 3.4);
    const ss = stations(0.96, 2.57, 0.12, [1.06, 2.45]);
    S.grid(
      ss.map(z => {
        const a = lE(z),
          b = Math.max(a + 0.02, H(z) - 0.012),
          o = [];
        for (let i = 0; i <= 10; i++) {
          const u = (1 - i / 10) ** 1.4;
          o.push(T(lerp(a, b, u), z, 0.075 * Math.pow(u, 0.7) * Math.min(1, (b - a) / 0.8) + 0.003));
        }
        for (let i = 0; i <= 10; i++) {
          const u = (i / 10) ** 1.4;
          o.push(T(lerp(a, b, u), z, -0.055 * Math.pow(u, 0.7) * Math.min(1, (b - a) / 0.8) - 0.003));
        }
        return o;
      }),
      { center: i => T(H(ss[i]) - 0.3, ss[i], 0), tag: 'auto', closed: true },
    );
    const p = T(7.35, 1.06, 0),
      q = T(8.18, 2.57, 0),
      d = q.map((v, k) => v - p[k]),
      l = Math.hypot(...d),
      ax = d.map(v => v / l);
    ac.parts.push(
      { name: 'levL', kind: 'skin', soup: S, pivot: p, axis: ax, side: 1 },
      { name: 'levR', kind: 'skin', soup: S.mirrored(), pivot: [p[0], p[1], -p[2]], axis: [-ax[0], -ax[1], ax[2]], side: -1 },
    );
  }
  const LE = z => 9.9 + ((z - 3.1) * (14.35 - 9.9)) / 3.95,
    TE = z => (z > 6.57 ? 15.72 - (z - 6.57) * 0.77 : 15.72 + (6.57 - z) * 0.1702),
    wy = z => 2.12 + (z - 3) * 0.012;
  wing(ac, {
    z0: 2.7,
    z1: 7.05,
    LE,
    TE,
    y: wy,
    tc: z => lerp(0.05, 0.042, (z - 2.7) / 4.3) * lerp(0.12, 1, clamp((z - 2.7) / 0.4)),
    keys: [2.8, 2.95, 3.1, 3.75, 6.57],
    slat: { z0: 3.12, z1: 6.32, line: z => LE(z) + lerp(0.68, 0.6, (z - 3.1) / 3.2) },
    surfs: [
      { name: 'flap', z0: 3.76, z1: 4.95, line: z => 15.47 - (z - 3) * 0.165 },
      { name: 'ail', z0: 4.95, z1: 6.32, line: z => 15.15 + (z - 4.95) * 0.185 },
    ],
  });
  const cant = (25 * Math.PI) / 180,
    dv = [0, Math.cos(cant), Math.sin(cant)],
    nv = [0, -Math.sin(cant), Math.cos(cant)],
    F1 = 2.05;
  fin(ac, 'fin', {
    base: [0, 2.74, 2.44],
    dir: dv,
    nrm: nv,
    s0: 0,
    s1: F1,
    LE: s => 14.62 + (s * (16.2 - 14.62)) / F1,
    TE: s => 17.42 - (s * (17.42 - 16.84)) / F1,
    tc: () => 0.05,
    pivot: [16.2, 2.74, 2.44],
    axis: dv,
  });
  {
    const Q = new Soup(),
      X = stations(13.62, 18.75, 0.16),
      w = C([
        [13.62, 0.03],
        [14.2, 0.15],
        [15.5, 0.2],
        [17, 0.19],
        [18, 0.1],
        [18.75, 0.01],
      ]),
      t = C([
        [13.62, 2.32],
        [14.3, 2.5],
        [14.9, 2.72],
        [16.5, 2.74],
        [17.4, 2.72],
        [18.75, 2.13],
      ]),
      b = C([
        [13.62, 2.2],
        [16, 2.1],
        [17.4, 2.08],
        [18.75, 2.09],
      ]),
      z = C([
        [13.62, 2.52],
        [16, 2.43],
        [18.75, 2.47],
      ]);
    loft(
      Q,
      X,
      x => [
        [z(x) - w(x), lerp(b(x), t(x), 0.35)],
        [z(x) - w(x) * 0.62, lerp(b(x), t(x), 0.8)],
        [z(x), t(x)],
        [z(x) + w(x) * 0.62, lerp(b(x), t(x), 0.8)],
        [z(x) + w(x), lerp(b(x), t(x), 0.35)],
        [z(x), b(x)],
        [z(x) - w(x), lerp(b(x), t(x), 0.35)],
      ],
      { crease: [0, 4, 6], seg: 3, cz: 2.45, tag: 'auto' },
    );
    ac.skin.add(Q.both());
  }
  const hL = z => 15.36 + ((z - 2.95) * (17.7 - 15.36)) / 2.05,
    hT = z => (z > 4.75 ? 18.5 - (z - 4.75) * 3.2 : z > 2.45 ? 18.5 + (4.75 - z) * 0.1435 : 18.83 - (2.45 - z) * 3.5);
  fin(ac, 'stab', {
    base: [0, 2.13, 0],
    dir: [0, 0, 1],
    nrm: [0, 1, 0],
    s0: 2.03,
    s1: 5.0,
    LE: z => (z < 2.955 ? 16.95 : hL(z)),
    TE: hT,
    tc: z => 0.045 + 0.025 * Math.max(0, Math.min(1, (3.35 - z) / 0.8)),
    keys: [2.45, 2.9549, 2.9551, 4.75],
    pivot: [16.94, 2.13, 2.9],
    axis: [0, 0, 1],
  });
  samplers(ac);
  // ---- bodegas en tándem
  const mkBay = (nm, a, b, w, g, sd) => {
    door(ac, {
      name: nm,
      v0: 0.012,
      v1: w,
      x0: v => saw(a, 0, w, 3, 0.09)(v),
      x1: v => saw(b - 0.09, 0, w, 3, 0.09)(v),
      hinge: 'v1',
      side: 2,
      teeth: 3,
      nu: 30,
      group: g,
      open: 94,
    });
    bay(ac.well(g), { ac, shell: ac.detail, x0: a + 0.03, x1: b, z0: 0.02, z1: w + 0.01, yt: a > 12 ? 2.0 : 2.2, yb: 1.57, ribs: 10, seed: sd, mirror: true });
  };
  mkBay('bf', 7.52, 12.2, 0.53, 'main', 4);
  mkBay('br', 12.72, 17.3, 0.56, 'main2', 6);
  for (const s of [1, -1]) {
    ejector(ac.well('main'), 9.9, 1.98, 0.27 * s, 1.7, 'lgrey', 0.12);
    ac.bays.push({ bay: 'main', type: 'R77M', pos: [9.85, 1.81, 0.27 * s], drop: 1, side: s });
    ejector(ac.well('main2'), 15, 2.06, 0.285 * s, 1.8, 'lgrey', 0.06);
    ac.bays.push({ bay: 'main2', type: 'KH59', pos: [15.0, 1.83, 0.285 * s], drop: 1, side: s, roll: 0 });
  }
  const lim = -0;
  door(ac, {
    name: 'sb',
    v0: 2.56,
    v1: 2.86,
    x0: v => 9.35 + 0.1 * Math.abs(v - 2.7),
    x1: v => 12.45,
    hinge: 'v1',
    side: 2,
    teeth: 2,
    group: 'side',
    open: 88,
    th: 0.02,
  });
  bay(ac.well('side'), { ac, shell: ac.detail, x0: 9.37, x1: 12.47, z0: 2.53, z1: 2.88, yt: 2.06, yb: 1.8, ribs: 6, seed: 9, mirror: true, cables: false });
  for (const s of [1, -1]) {
    const S = new Soup();
    S.geom(rbox(1.6, 0.05, 0.05, 0.01), 'lgrey', { pos: [10.9, 1.99, 2.71 * s] });
    for (const x of [10.3, 11.5]) rod(S, [x, 2.0, 2.71 * s], [x - 0.1, 2.05, 2.62 * s], 0.014, 'steel', 7);
    ac.parts.push({
      name: 'trap' + (s > 0 ? 'L' : 'R'),
      kind: 'detail',
      soup: S,
      pivot: [10.9, 2.15, 2.7 * s],
      axis: [1, 0, 0],
      slide: [0, -0.36, 0.02 * s],
      side: s,
    });
    ac.bays.push({ bay: 'side', type: 'R74', pos: [10.88, 1.88, 2.71 * s], rail: 'trap' + (s > 0 ? 'L' : 'R'), drop: 0, side: s });
  }
  // ---- tren
  door(ac, {
    name: 'ng',
    v0: 0.012,
    v1: 0.3,
    x0: v => 4.45 + v * 0.3,
    x1: v => 6.45 - v * 0.3,
    hinge: 'v1',
    side: 2,
    teeth: 1,
    group: 'gear',
    open: 92,
    th: 0.025,
  });
  bay(ac.detail, { ac, x0: 4.43, x1: 6.47, z0: -0.29, z1: 0.29, yt: 1.66, yb: 1.46, ribs: 4, seed: 5 });
  door(ac, { name: 'mg', v0: 2.08, v1: 2.5, x0: () => 11.95, x1: () => 13.1, hinge: 'v1', side: 2, teeth: 1, group: 'gear', open: 80, th: 0.025 });
  bay(ac.detail, { ac, x0: 11.95, x1: 13.1, z0: 2.07, z1: 2.52, yt: 2.13, yb: 1.99, ribs: 3, seed: 8, mirror: true, cables: false });
  const ng = new Soup();
  strut(ng, [6.18, 1.85, 0], [6.5, 0.3, 0], 0.065);
  for (const s of [-1, 1]) {
    wheel(ng, [6.5, 0.3, s * 0.16], 0.3, 0.17);
  }
  rbf(ng, [6.44, 1.18, 0.12], 0.44, 0.4);
  rod(ng, [6.5, 0.3, -0.24], [6.5, 0.3, 0.24], 0.035, 'steel', 10);
  rod(ng, [6.22, 1.35, 0], [5.6, 1.8, 0], 0.03, 'white', 8);
  ng.geom(rbox(0.46, 0.014, 0.46, 0.005), 'grey', { pos: [6.74, 0.7, 0], rot: [0, 0, -0.6], tint: 0.8 });
  for (const s of [-1, 1]) {
    rod(ng, [6.5, 0.32, s * 0.245], [6.66, 0.745, s * 0.215], 0.012, 'steel', 8);
    rod(ng, [6.38, 0.95, s * 0.05], [6.64, 0.765, s * 0.16], 0.011, 'steel', 8);
  }
  ng.geom(cyl(0.06, 0.05, 0.06, 14), 'navw', { pos: [6.2, 1.15, 0], rot: [0, 0, Math.PI / 2], tint: 0.4 });
  ac.parts.push({ name: 'gearN', kind: 'detail', soup: ng, pivot: [6.18, 1.85, 0], axis: [0, 0, 1], gear: -100 });
  const mg = new Soup();
  strut(mg, [12.5, 2.05, 2.28], [12.63, 0.5, 2.38], 0.088);
  rod(mg, [12.63, 0.5, 2.36], [12.63, 0.5, 2.74], 0.06, 'steel', 12);
  wheel(mg, [12.63, 0.5, 2.63], 0.5, 0.33);
  rbf(mg, [12.46, 1.42, 2.46], 0.46, 0.3);
  rod(mg, [12.55, 1.35, 2.32], [12.1, 2.05, 2.25], 0.038, 'white', 10);
  rod(mg, [12.55, 1.35, 2.32], [12.55, 1.98, 1.85], 0.034, 'white', 10);
  ac.parts.push(
    { name: 'gearL', kind: 'detail', soup: mg, pivot: [12.5, 2.05, 2.28], axis: [0, 0, 1], gear: 84 },
    { name: 'gearR', kind: 'detail', soup: mg.mirrored(), pivot: [12.5, 2.05, -2.28], axis: [0, 0, 1], gear: 84 },
  );
  // ---- cúpula de dos piezas con arco
  const cw = C([
      [2.72, 0],
      [2.8, 0.13],
      [3.05, 0.3],
      [3.5, 0.43],
      [4, 0.51],
      [4.5, 0.52],
      [5, 0.47],
      [5.3, 0.39],
      [5.6, 0.23],
      [5.72, 0.1],
      [5.76, 0],
    ]),
    ct = C([
      [2.72, 2.44],
      [2.9, 2.585],
      [3.3, 2.83],
      [3.85, 3.14],
      [4.1, 3.225],
      [4.5, 3.265],
      [5, 3.22],
      [5.4, 3.12],
      [5.76, 3.035],
    ]),
    bs = x => (ac.sy(x, Math.max(0.004, cw(x)), 1) ?? 2.6) - 0.006;
  const D = { w: cw, base: bs, top: ct, a: 0.82, b: 0.92 },
    xa = 3.93,
    gw = new Soup(),
    gl = new Soup(),
    fr = new Soup(),
    fw = new Soup(),
    skew = t => 0.24 * (1 - Math.sin(t));
  domePatch(gw, D, { xs: stations(2.72, xa, 0.1, [2.74, 2.78]), tag: 'glass', n: 36, dx: null });
  domePatch(gl, D, { xs: stations(xa, 5.03, 0.1), tag: 'glass', n: 36 });
  for (const s of [0, 1]) {
    const o = { t0: s ? Math.PI - 0.17 : 0, t1: s ? Math.PI : 0.17, n: 3, off: 0.008, th: 0.03, tag: 'grey', tint: 0.7 };
    domePatch(fw, D, { xs: stations(2.72, xa, 0.1), ...o });
    domePatch(fr, D, { xs: stations(xa, 5.05, 0.1), ...o });
  }
  domePatch(fw, D, { xs: [xa - 0.035, xa - 0.008, xa + 0.018], n: 40, off: 0.012, th: 0.03, tag: 'grey', tint: 0.7 });
  domePatch(fr, D, { xs: [xa + 0.024, xa + 0.055], n: 40, off: 0.01, th: 0.028, tag: 'grey', tint: 0.7 });
  domePatch(fr, D, { xs: stations(4.98, 5.76, 0.08, [5.74]), n: 30, off: 0.006, th: 0, tag: 'dark', tint: 1.5 });
  domePatch(fw, D, { xs: [2.722, 2.735, 2.765], n: 16, off: 0.008, tag: 'grey', tint: 0.7 });
  ac.canopy = { glass: gl, frame: fr, fixedGlass: gw, fixedFrame: fw, pivot: [4.5, 2.7, 0], axis: [0, 0, 1], open: 0, slide: [1.15, 0.12, 0], tint: 'amber' };
  const hx = stations(2.95, 5.42, 0.1);
  ac.holes.push({ seal: true, region: 'top', poly: [...hx.map(x => [x, Math.max(0.02, cw(x) - 0.045)]), [5.42, -0.1], [2.95, -0.1]] });
  sillSeal(ac, hx, x => Math.max(0.02, cw(x) - 0.045));
  ac.panels = tub(ac.detail, {
    x0: 2.96,
    x1: 5.4,
    w: x => Math.max(0.05, cw(x) - 0.05),
    top: ct,
    yf: 1.68,
    sill: x => bs(x) - 0.012,
    xp: 3.42,
    yp: 2.66,
    kind: 'su57',
  });
  seat(ac.detail, 4.45, 1.9, 0.5, { type: 'K36', top: 3.04 });
  ac.eye = [4.34, 2.945];
  pilot((ac.pilot = new Soup()), 4.3, 2.13, 2.91, { head: (ac.pilotHead = new Soup()), suit: 'grey', helmet: 'lgrey' });
  ac.hud = { pos: [3.36, 2.912, 0], w: 0.3, h: 0.235, tilt: 0.45, kind: 'ru' };
  ac.screens = [
    { pos: [3.455, 2.44, 0.15], w: 0.27, h: 0.2, k: 5 },
    { pos: [3.455, 2.44, -0.15], w: 0.27, h: 0.2, k: 7 },
    { pos: [3.5, 2.215, 0], w: 0.17, h: 0.17, k: 6 },
  ];
  // ---- IRST OLS-50M a estribor
  {
    const c = [2.44, (ac.sy(2.44, 0.13, 1) ?? 2.42) + 0.022, -0.13];
    ac.detail.geom(new THREE.SphereGeometry(0.088, 24, 16), 'glassk', { pos: c, tint: 1.6 });
    ac.detail.geom(new THREE.TorusGeometry(0.088, 0.012, 8, 24), 'dark', { pos: [c[0] + 0.035, c[1], c[2]], rot: [0, Math.PI / 2, 0] });
    const F = new Soup();
    lathed(
      F,
      [
        [0.012, 0.0955],
        [0.05, 0.0965],
        [0.12, 0.093],
        [0.22, 0.076],
        [0.32, 0.046],
        [0.4, 0.012],
      ],
      'irst',
      30,
    );
    F.map((x, y, z) => {
      const X = x + c[0],
        g = (ac.sy(X, 0.13, 1) ?? c[1]) + 0.022 - x * 0.1;
      return [X, y + lerp(c[1], g, Math.min(1, x / 0.2)), z + c[2]];
    });
    ac.detail.add(F);
  }
  // ---- toberas 3D AL-41F1
  const nz = roundNozzle({ n: 18, r0: 0.575, r1: 0.415, L: 0.98, serr: 0.05, rin0: 0.5, rin1: 0.375, outer: 'ti', inner: 'soot' });
  for (const s of [1, -1])
    ac.nozzles.push({
      pos: [18.42, 2.02, 1.4 * s],
      base: [17.42, 2.1, 1.385 * s],
      toe: [-0.075, 0.02 * s],
      r: 0.375,
      petals: nz,
      type: 'round',
      len: 9.5,
      side: s,
      vec: true,
    });
  {
    const S = new Soup(),
      rg = [
        [16.55, 0.6],
        [16.62, 0.612],
        [17.0, 0.612],
        [17.02, 0.6],
        [17.1, 0.6],
        [17.12, 0.612],
        [17.36, 0.605],
        [17.42, 0.59],
        [17.5, 0.56],
      ];
    lathed(S, rg, 'ti', 44, 0.75);
    lathed(
      S,
      [
        [17.5, 0.54],
        [16.7, 0.53],
        [16.6, 0.52],
      ],
      'burnt',
      40,
    );
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * 2 * Math.PI;
      S.geom(rbox(0.4, 0.012, 0.022, 0.004), 'ti', { pos: [16.82, Math.sin(a) * 0.614, Math.cos(a) * 0.614], rot: [-a + Math.PI / 2, 0, 0], tint: 0.6 });
    }
    S.map((x, y, z) => [x, y + 2.14 - (x - 16.6) * 0.045, z + 1.365 + (x - 16.6) * 0.02]);
    ac.detail.add(S.both());
  }
  abCan(ac, { x0: 15.4, x1: 17.45, y: 2.12, z: 1.38, ra: 0.52, rb: 0.5, both: true });
  // ---- cañón GSh-30-1 en raíz del LEVCON derecho
  ac.gun = { name: 'GSh-30-1 (9A1-4071K) 30 mm', rpm: 1500, ammo: 150, v: 860, barrels: 1, pos: [6.12, 2.3, -0.87], flash: 0.95, cal: 0.03, n: 1, tr: 1 };
  ac.gunDoor = { x0: 6.08, x1: 6.7, z0: -0.915, z1: -0.82, up: 1, open: 55 };
  ac.spec = [
    ['Longitud', '20,10 m'],
    ['Envergadura', '14,10 m'],
    ['Altura', '4,60 m'],
    ['Motores', '2 × AL-41F1 (izd. 117)'],
    ['Empuje máx.', '2 × 142 kN aprox.'],
    ['Velocidad', 'Mach 2 aprox.'],
    ['Cañón', 'GSh-30-1 · 30 mm · 150 disp.'],
    ['Bodegas', '2 × R-77M + 2 × Kh-59MK2 + 2 × R-74M2'],
  ];
  ac.tips = [
    [15.2, wy(7.05), 7.05],
    [18.0, 2.13, 5.0],
  ];
  ac.lights = [
    { p: [14.9, wy(7.05), 7.055], c: 'r' },
    { p: [14.9, wy(7.05), -7.055], c: 'g' },
    { p: [20.05, 2.22, 0], c: 'w' },
  ];
  for (const s of [-1, 1]) {
    rod(ac.detail, [2.1, 2.0, s * 0.6], [1.85, 1.98, s * 0.69], 0.012, 'steel', 8, null, 0.004);
    ac.detail.geom(rbox(0.2, 0.06, 0.02, 0.01), 'dark', { pos: [3.3, 2.12, s * 0.725] });
  }
  for (const l of ac.lights)
    ac.detail.geom(
      rbox(...(l.c === 'r' || l.c === 'g' ? [0.16, 0.035, 0.02] : [0.05, 0.022, 0.016]), 0.006, 2),
      l.c === 'r' ? 'navr' : l.c === 'g' ? 'navg' : 'navw',
      { pos: l.p },
    );
  ac.detail.geom(new THREE.SphereGeometry(0.13, 20, 12), 'grey', { pos: [6.02, 3.0, 0], scl: [1.15, 0.34, 1], tint: 0.55 });
  ac.detail.geom(new THREE.SphereGeometry(0.075, 16, 10), 'grey', { pos: [6.32, 3.0, 0], scl: [1.15, 0.34, 1], tint: 0.55 });
  ac.chaff = [
    [17.3, 1.75, 0.35],
    [17.3, 1.75, -0.35],
  ];
  return ac;
}
