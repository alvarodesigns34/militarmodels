// Lockheed Martin F-35A — estaciones digitalizadas de vistas ortográficas (71 px/m planta, 38,4 px/m perfil).
import { smooth, radome, Soup, C, lerp, clamp, stations, loft, section, rbox, cyl, rod, hose, plate } from './geo.js';
import { wing, fin, door, saw, bay, ejector, wheel, rbf, strut, seat, pilot, tub, sillSeal, domePatch, lathed } from './common.js';
import { newAircraft, samplers, duct } from './f22.js';

/** Tobera axisimétrica convergente-divergente: pétalos individuales articulados. */
export function roundNozzle({ n, r0, r1, L, serr = 0.06, rin0, rin1, th = 0.02, outer = 'ti', inner = 'ceramic', ridge = true }) {
  const one = (ra, rb, wide, tag, tt, s) => {
    // pétalo centrado en ángulo 0 (radio según +Y), bisagra en x=0
    const S = new Soup(),
      nv = 6,
      nu = 8,
      half = (Math.PI / n) * wide,
      P = [],
      Q = [];
    for (let j = 0; j <= nv; j++) {
      const v = (j / nv) * 2 - 1,
        p = [],
        q = [];
      for (let i = 0; i <= nu; i++) {
        const u = i / nu,
          xe = L - (s ? serr * Math.abs(v) * 2.0 : 0),
          x = xe * u,
          a = v * half,
          R = lerp(ra, rb, u * u * 0.35 + u * 0.65);
        p.push([x, Math.cos(a) * R - ra, Math.sin(a) * R]);
        q.push([x, Math.cos(a) * (R - tt) - ra, Math.sin(a) * (R - tt)]);
      }
      P.push(p);
      Q.push(q);
    }
    S.grid(P, { center: [L / 2, -ra, 0], tag, inv: false });
    S.grid(Q, { center: [L / 2, -ra, 0], tag, inv: true, tint: s ? 0.7 : 0.42 });
    if (!s) {
      const d = (1 / wide) * 0.8,
        I = Q.map((_, j) => {
          const v = (j / nv) * 2 - 1,
            a = v * half * d;
          return Array.from({ length: nu + 1 }, (_, i) => {
            const u = lerp(0.02, 0.975, i / nu),
              R = lerp(ra, rb, u * u * 0.35 + u * 0.65) - tt - 0.008;
            return [L * u, Math.cos(a) * R - ra, Math.sin(a) * R];
          });
        });
      S.grid(I, { center: [L / 2, -ra, 0], tag, inv: true, tint: 1.05 });
      for (const [j, w] of [
        [0, -1],
        [nv, 1],
      ])
        S.grid(
          [
            I[j],
            I[j].map(p => {
              const R = Math.hypot(p[1] + ra, p[2]) + 0.012,
                a = w * half * d;
              return [p[0], Math.cos(a) * R - ra, Math.sin(a) * R];
            }),
          ],
          { center: [L / 2, -ra - 0.1, 0], tag, tint: 0.35 },
        );
    }
    S.grid([P.map(r => r[nu]), Q.map(r => r[nu])], { center: [0, -tt / 2, 0], tag, tint: 0.8 });
    for (const j of [0, nv]) S.grid([P[j], Q[j]], { center: [L / 2, -tt / 2, 0], tag, tint: 0.5 });
    return { S, half };
  };
  const o = one(r0, r1, 0.97, outer, th, true),
    i = one(rin0, rin1, 1.04, inner, th * 0.7, false);
  i.S.vtint = { ...i.S.vtint, [inner]: x => (inner === 'soot' ? 0.8 : 1) * lerp(0.1, 0.42, clamp(x / L)) }; // la luz cae hacia la garganta
  if (ridge) {
    for (const f of [-0.55, 0.55]) {
      const a = f * o.half;
      o.S.geom(rbox(L * 0.82, 0.009, 0.014, 0.003), outer, {
        pos: [L * 0.45, Math.cos(a) * lerp(r0, r1, 0.42) - r0 + 0.004, Math.sin(a) * lerp(r0, r1, 0.42)],
        rot: [a, 0, Math.atan2(r1 - r0, L)],
        tint: 0.75,
      });
    }
    o.S.geom(rbox(0.08, 0.012, 0.055, 0.004), 'steel', { pos: [0.05, 0.004, 0], tint: 0.6 });
  }
  return { outer: o.S, inner: i.S, n, r0, r1, L, rin0, rin1 };
}
/** Cámara de poscombustión con estabilizadores de llama. */
export function abCan(ac, { x0, x1, y, z, ra, rb, both }) {
  const D = new Soup(),
    H = new Soup();
  lathed(
    D,
    [
      [x0, ra],
      [x0 + (x1 - x0) * 0.4, ra * 1.02],
      [x1, rb],
    ],
    'liner',
    48,
    1,
  );
  for (let i = 1; i < 4; i++) {
    const x = x0 + ((x1 - x0) * i) / 4,
      r = lerp(ra * 1.01, rb, i / 4) - 0.002;
    lathed(
      D,
      [
        [x - 0.012, r],
        [x - 0.006, r - 0.006],
        [x + 0.006, r - 0.006],
        [x + 0.012, r],
      ],
      'liner',
      48,
      0.7,
    );
  }
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * 2 * Math.PI,
      c = Math.cos(a),
      s = Math.sin(a),
      q = (x, r) => [x, r * s, r * c];
    const P = [0.012, -0.006, -0.012, -0.006, 0.012].map((o, j) =>
      [x0 + 0.3, lerp(x0, x1, 0.4), x1].map((x, k) => {
        const R = [ra * 1.005, ra * 1.02, rb][k] - [0.001, 0.007, 0.01, 0.007, 0.001][j],
          b = a + [-0.03, -0.016, 0, 0.016, 0.03][j];
        return [x, R * Math.sin(b), R * Math.cos(b)];
      }),
    );
    D.grid(P, { center: [lerp(x0, x1, 0.5), s * 9, c * 9], tag: 'liner', tint: i % 2 ? 0.74 : 0.92 });
    for (const u of [0.3, 0.55, 0.8]) {
      const x = lerp(x0, x1, u),
        R = lerp(ra * 1.012, rb, Math.max(0, (u - 0.4) / 0.6)) - 0.012;
      D.geom(cyl(0.009, 0.009, 0.003, 8), 'black', { pos: q(x, R), rot: [Math.PI / 2 - a, 0, 0] });
    }
  }
  D.flip();
  lathed(
    D,
    [
      [x0 - 0.01, 0.01],
      [x0 - 0.01, ra + 0.015],
      [x0 + (x1 - x0) * 0.4, ra * 1.02 + 0.015],
      [x1 + 0.01, rb + 0.015],
    ],
    'black',
    48,
    1,
  );
  /* cara exterior: el núcleo no se ve desde fuera de la camisa */ ac.detail.vtint = {
    ...ac.detail.vtint,
    liner: x => 0.04 + 0.3 * Math.pow(clamp((x - x0) / (x1 - x0)), 1.7),
  };
  for (const r of [0.25, 0.5, 0.75])
    lathed(
      H,
      [
        [x0 + 0.12, ra * r - 0.02],
        [x0 + 0.03, ra * r],
        [x0 + 0.12, ra * r + 0.02],
      ],
      'hot',
      36,
    );
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 2 * Math.PI;
    rod(H, [x0 + 0.1, Math.sin(a) * ra * 0.16, Math.cos(a) * ra * 0.16], [x0 + 0.1, Math.sin(a) * ra * 0.95, Math.cos(a) * ra * 0.95], 0.012, 'hot', 5);
  }
  H.fan(
    Array.from({ length: 30 }, (_, i) => [x0 + 0.01, Math.sin((i / 15) * Math.PI) * ra, Math.cos((i / 15) * Math.PI) * ra]),
    'hotcore',
    [1, 0, 0],
  );
  lathed(
    D,
    [
      [x0 + 0.45, 0.004],
      [x0 + 0.25, ra * 0.1],
      [x0, ra * 0.18],
    ],
    'burnt',
    20,
  );
  const T = (a, b, c) => [a, b + y, c + z];
  D.map(T);
  H.map(T);
  ac.detail.add(both ? D.both() : D);
  ac.hot.add(both ? H.both() : H);
}

export function buildF35() {
  const ac = newAircraft({ id: 'f35', name: 'F-35A Lightning II', maker: 'Lockheed Martin', L: 15.67, span: 10.67, H: 4.38, cg: [9.1, 1.9], doorTag: 'bot' });
  const ty = C([
    [0, 1.76],
    [0.25, 1.87],
    [0.5, 1.97],
    [1, 2.13],
    [1.5, 2.25],
    [1.72, 2.32],
    [2.2, 2.39],
    [3, 2.46],
    [3.5, 2.52],
    [3.85, 2.63],
    [4.27, 3.05],
    [4.6, 3.055],
    [5, 3.03],
    [6, 2.98],
    [8, 2.88],
    [10, 2.81],
    [12, 2.72],
    [13, 2.58],
    [13.45, 2.5],
  ]);
  const s1z = C([
    [0, 0],
    [0.5, 0.1],
    [1, 0.2],
    [1.7, 0.3],
    [2.5, 0.43],
    [3.5, 0.52],
    [3.9, 0.54],
    [4.3, 0.47],
    [5, 0.52],
    [7, 0.55],
    [10, 0.54],
    [12, 0.45],
    [13.45, 0.34],
  ]);
  const s1y = C([
    [0, 1.76],
    [0.5, 1.94],
    [1, 2.09],
    [1.7, 2.25],
    [2.5, 2.36],
    [3.5, 2.46],
    [3.85, 2.56],
    [4.3, 2.96],
    [5, 2.965],
    [6, 2.92],
    [8, 2.83],
    [10, 2.75],
    [12, 2.65],
    [13, 2.51],
    [13.45, 2.43],
  ]);
  const s2z = C([
    [0, 0],
    [0.5, 0.19],
    [1, 0.37],
    [1.7, 0.46],
    [2.5, 0.56],
    [3.5, 0.69],
    [4, 0.74],
    [4.7, 0.84],
    [5.5, 0.85],
    [8, 0.86],
    [12, 0.72],
    [13.45, 0.52],
  ]);
  const s2y = C([
    [0, 1.76],
    [0.5, 1.87],
    [1, 1.99],
    [1.7, 2.09],
    [2.5, 2.17],
    [3.5, 2.28],
    [4, 2.37],
    [4.7, 2.62],
    [5.5, 2.69],
    [8, 2.64],
    [10, 2.58],
    [12, 2.47],
    [13.45, 2.29],
  ]);
  const vz = C([
    [0, 0],
    [0.25, 0.12],
    [0.5, 0.25],
    [0.8, 0.39],
    [1, 0.46],
    [1.5, 0.52],
    [2, 0.57],
    [3, 0.69],
    [4, 0.81],
    [4.35, 0.89],
    [4.7, 1.03],
    [5.5, 1.05],
    [8, 1.06],
    [10, 1.0],
    [12, 0.86],
    [13.45, 0.63],
  ]);
  const vy = C([
    [0, 1.76],
    [0.5, 1.78],
    [1, 1.83],
    [2, 1.93],
    [3, 2.0],
    [4, 2.06],
    [4.35, 2.1],
    [4.7, 2.17],
    [5.2, 2.36],
    [5.7, 2.44],
    [8, 2.43],
    [10, 2.38],
    [12, 2.27],
    [13.45, 2.05],
  ]);
  // el radomo es una ojiva de sección casi elíptica con una única arista viva (la quilla): se aproxima cada sección a una superelipse
  const oval = (P, k, T, c, h) =>
    P.map((p, i) => {
      const a = (T[i] * Math.PI) / 180,
        z = c[0] * Math.cos(a) ** 1.16,
        y = c[1] + (h - c[1]) * Math.sin(a) ** 1.16;
      return [lerp(p[0], z, k), lerp(p[1], y, k)];
    });
  const xs = stations(0, 13.45, 0.13, [0.05, 0.12, 1.72, 4.27, 4.7, 6.2]);
  loft(
    ac.skin,
    xs,
    radome(
      x =>
        oval(
          [
            [0, ty(x)],
            [s1z(x), s1y(x)],
            [s2z(x), s2y(x)],
            [vz(x), vy(x)],
          ],
          0.85 * (1 - smooth(1.76, 2.5, x)),
          [90, 58, 29, 0],
          [vz(x), vy(x)],
          ty(x),
        ),
      0.8,
      1.76,
    ),
    { seg: [4, 5, 5], sym0: true, tag: j => (j < 9 ? 'top' : 'side'), crease: [] },
  );
  // ---- morro inferior con protuberancia DSI
  const by = C([
    [0, 1.76],
    [0.25, 1.63],
    [0.5, 1.53],
    [1, 1.37],
    [1.5, 1.28],
    [2, 1.235],
    [3, 1.18],
    [4, 1.13],
    [5, 1.09],
    [5.5, 1.07],
    [6.2, 1.0],
  ]);
  const bz = C([
    [0, 0],
    [0.5, 0.08],
    [1, 0.14],
    [2, 0.22],
    [4, 0.3],
    [5, 0.36],
    [6.2, 0.4],
  ]);
  const hz = C([
      [4.7, 1.03],
      [5.3, 0.92],
      [6.2, 0.72],
    ]),
    hy = C([
      [4.7, 2.17],
      [5.3, 2.16],
      [6.2, 2.1],
    ]);
  const bump = x => Math.exp(-(((x - 4.95) / 0.62) ** 2)) * 0.2;
  loft(
    ac.skin,
    xs.filter(x => x <= 6.2) /* mismas estaciones que el lomo: sin rendija en la quilla lateral */,
    radome(
      x => {
        const e = x > 4.7 ? [hz(x), hy(x)] : [vz(x), vy(x)],
          b = by(x),
          z = bz(x),
          k = bump(x);
        return oval(
          [
            e,
            [lerp(z, e[0], 0.8) + k * 0.75 + 0.02 * Math.min(1, x), lerp(b, e[1], 0.7)],
            [lerp(z, e[0], 0.5) + k + 0.03 * Math.min(1, x), lerp(b, e[1], 0.4)],
            [z + 0.02 + k * 0.35, lerp(b, e[1], 0.07)],
            [0, b],
          ],
          0.85 * (1 - smooth(1.9, 3.6, x)),
          [0, 24, 46, 68, 90],
          e,
          b,
        );
      },
      0.8,
      1.76,
    ),
    { crease: [0], seg: [5, 5, 5, 4], symN: true, tag: j => (j < 12 ? 'side' : 'bot') },
  );
  // ---- capós de toma: labio adelantado en punta (DSI)
  const TI = [4.7, 2.17, 1.03],
    TT = [4.27, 1.95, 1.47],
    VN = [5.28, 1.61, 1.46],
    BO = [4.87, 1.33, 1.24],
    BI = [5.1, 1.24, 0.68];
  const ez = C(
      [
        [4.27, 1.47],
        [4.65, 1.665],
        [7.1, 1.77],
        [7.85, 2.13],
        [8.05, 2.3],
        [8.7, 2.12],
        [12.4, 1.86],
        [13.45, 0.8],
      ],
      true,
    ),
    ey = C([
      [4.27, 1.95],
      [4.65, 1.93],
      [7.1, 1.96],
      [8, 2.0],
      [12, 2.02],
      [13.45, 1.95],
    ]);
  const s3z = C([
      [4.5, 1.26],
      [5.5, 1.38],
      [7, 1.44],
      [8.5, 1.62],
      [12, 1.42],
      [13.45, 0.72],
    ]),
    s3y = C([
      [4.5, 2.07],
      [5, 2.21],
      [5.6, 2.27],
      [7, 2.28],
      [8.5, 2.26],
      [12, 2.17],
      [13.45, 2.0],
    ]);
  const W = stations(0, 1, 0.1),
    T0 = 6.4,
    aft = stations(T0, 13.45, 0.15, [7.1, 7.85, 8.05, 8.7, 12.4]).slice(1);
  const top = (X, w) => {
    const a = lerp(4.7, X, w),
      b = lerp(4.5, X, w),
      c = lerp(4.27, X, w);
    return section(
      [
        [vz(a), vy(a), a],
        [s3z(b), s3y(b), b],
        [ez(c), ey(c), c],
      ],
      [],
      [5, 5],
    ).map(q => [q[2], q[1], q[0]]);
  };
  const rt = [...W.map(w => top(T0, w)), ...aft.map(x => top(x, 1))];
  ac.skin.grid(rt, { center: i => [rt[i][0][0], 1.5, 1.1], tag: 'auto' });
  const m1z = C([
      [5.28, 1.46],
      [6.4, 1.58],
      [8, 1.74],
      [10, 1.82],
      [12, 1.45],
      [13.45, 0.64],
    ]),
    m1y = C([
      [5.28, 1.61],
      [6.4, 1.55],
      [8, 1.62],
      [10, 1.62],
      [12, 1.72],
      [13.45, 1.87],
    ]);
  const boz = C([
      [4.87, 1.24],
      [6, 1.32],
      [8, 1.36],
      [10, 1.33],
      [12, 1.0],
      [13.45, 0.53],
    ]),
    boy = C([
      [4.87, 1.33],
      [5.5, 1.17],
      [6.3, 1.04],
      [8, 1.0],
      [10, 1.0],
      [11.5, 1.05],
      [12, 1.12],
      [13, 1.35],
      [13.45, 1.5],
    ]);
  const biz = C([
      [5.1, 0.68],
      [6, 0.66],
      [8, 0.66],
      [12, 0.55],
      [13.45, 0.3],
    ]),
    biy = C([
      [5.1, 1.24],
      [5.6, 1.09],
      [6.3, 0.945],
      [8, 0.925],
      [10, 0.915],
      [11.5, 0.925],
      [12, 0.975],
      [13, 1.17],
      [13.45, 1.3],
    ]);
  const cy = C([
    [5.1, 1.08],
    [6.3, 0.93],
    [8, 0.915],
    [11.5, 0.915],
    [12, 0.955],
    [13, 1.12],
    [13.45, 1.23],
  ]);
  const low = (X, w) => {
    const f = l => lerp(l, X, w),
      a = f(4.27),
      b = f(5.28),
      c = f(4.87),
      d = f(5.1);
    return section(
      [
        [ez(a), ey(a), a],
        [m1z(b), m1y(b), b],
        [boz(c), boy(c), c],
        [biz(d), biy(d), d],
        [0, cy(d) + (w < 1 ? 0.12 * (1 - w) : 0), d],
      ],
      w === 0 ? [0, 1, 2, 3] : [0],
      [6, 6, 5, 4],
    ).map(q => [q[2], q[1], q[0]]);
  };
  const rl = [...W.map(w => low(T0, w)), ...aft.map(x => low(x, 1))];
  ac.skin.grid(rl, { center: i => [rl[i][0][0], 1.9, 0.6], tag: 'auto' });
  duct(ac, [TI, TT, VN, BO, BI], {
    light: 0.3,
    path: [
      [5.4, 1.72, 1.05],
      [6.4, 2.05, 0.9],
      [7.6, 2.14, 0.62],
      [8.8, 2.1, 0.4],
    ],
    r: 0.35,
    lipTag: 'auto',
  });
  // ---- vigas de cola
  const bt = C([
      [10.2, 2.24],
      [12, 2.2],
      [13.5, 2.1],
      [14.3, 2.0],
    ]),
    bb = C([
      [10.2, 1.62],
      [11.5, 1.5],
      [12.5, 1.55],
      [13.5, 1.72],
      [14.3, 1.83],
    ]),
    bi = C([
      [10.2, 0.7],
      [13.3, 0.64],
      [14.3, 0.84],
    ]),
    bo = C([
      [10.2, 1.8],
      [12.4, 1.86],
      [14.12, 1.72],
    ]),
    B = new Soup();
  const bx = stations(10.2, 14.08, 0.16);
  const sec = x => {
    const xi = x + 0.22 * clamp((x - 12.5) / 1.5),
      zi = bi(xi),
      zo = bo(x),
      a = bt(x),
      b = bb(x),
      m = (a + b) / 2;
    return [
      [zi, bt(xi) - 0.02, xi],
      [lerp(zi, zo, 0.45), a + 0.015, lerp(xi, x, 0.45)],
      [zo - 0.1, a - 0.06, x],
      [zo, m, x],
      [zo - 0.14, b + 0.07, x],
      [lerp(zi, zo, 0.4), b, lerp(xi, x, 0.4)],
      [zi, bb(xi) + 0.02, xi],
    ];
  };
  loft(B, bx, sec, { crease: [0, 3, 6], seg: 3, cz: 1.3, tag: 'auto' });
  B.grid(
    bx.map(x => {
      const s = sec(x);
      return [
        [s[0][2], s[0][1], s[0][0]],
        [s[6][2], s[6][1], s[6][0]],
      ];
    }),
    { center: [13, 1.9, 1.4], tag: 'bot' },
  );
  {
    const s = sec(14.08);
    B.grid(
      [
        [s[0], s[1], s[2], s[3]].map(q => [q[2], q[1], q[0]]),
        [s[0], s[1], s[2], s[3]].map((q, i) => {
          const w = [s[6], s[5], s[4], s[3]][i];
          return [q[2] + 0.17, (q[1] + w[1]) / 2, (q[0] + w[0]) / 2];
        }),
        [s[6], s[5], s[4], s[3]].map(q => [q[2], q[1], q[0]]),
      ],
      { center: [13, 1.9, 1.3], tag: 'auto' },
    );
  }
  ac.skin.add(B); // babor; se refleja con el conjunto
  // carenados dorsales y base de deriva
  const blister = (S, x0, x1, z, w, h, tag = 'top', skew = 0, pk = 0.3) => {
    const xs = stations(x0, x1, 0.1);
    S.grid(
      xs.map(x => {
        const t = (x - x0) / (x1 - x0),
          e = t < pk ? Math.sin(((t / pk) * Math.PI) / 2) ** 0.8 : Math.cos((((t - pk) / (1 - pk)) * Math.PI) / 2) ** 1.2,
          r = [];
        for (let i = 0; i <= 18; i++) {
          const a = (i / 18) * Math.PI,
            zz = z + skew * (x - x0) + Math.cos(a) * w * 1.45 * (0.55 + 0.45 * e);
          r.push([x, (tmp(x, zz) ?? 2.2) - 0.006 + Math.sin(a) ** 2 * h * e, zz]);
        }
        return r;
      }),
      { center: i => [xs[i], 1.8, z], tag },
    );
  };
  let tmp = ac.skin.sampler(1);
  const tq = tmp;
  tmp = (x, z) => tq(x, z, 1);
  const add = new Soup();
  blister(add, 8.3, 11.0, 1.18, 0.16, 0.11, 'auto', -0.02, 0.3);
  blister(add, 11.2, 14.05, 1.44, 0.13, 0.11, 'auto', 0, 0.55);
  ac.skin.add(add);
  ac.skin.both();
  blister(ac.skin, 4.9, 9.6, 1.36, 0.24, 0.11, 'auto', 0, 0.32); // carenado asimétrico del GAU-22/A (babor)
  // ---- alas y colas
  const LE = z => (z < 2.35 ? 8.05 - (2.35 - z) * 0.66 : 8.05 + ((z - 2.35) * (10.03 - 8.05)) / 2.985),
    TE = z => 12.45 - ((z - 1.85) * (12.45 - 11.57)) / 3.485,
    wy = z => 2.03 - (z - 2.1) * 0.006;
  wing(ac, {
    z0: 1.6,
    z1: 5.335,
    LE,
    TE,
    y: wy,
    tc: z => lerp(0.056, 0.048, (z - 1.6) / 3.7),
    keys: [2.35],
    slat: { z0: 2.4, z1: 5.24, line: z => LE(z) + lerp(0.37, 0.31, (z - 2.4) / 2.84) },
    surfs: [{ name: 'flap', z0: 1.9, z1: 4.73, line: z => 11.72 - (z - 1.85) * 0.253 }],
  });
  const cant = (20.5 * Math.PI) / 180,
    dv = [0, Math.cos(cant), Math.sin(cant)],
    nv = [0, -Math.sin(cant), Math.cos(cant)],
    F1 = 2.35;
  fin(ac, 'fin', {
    base: [0, 2.18, 1.45],
    dir: dv,
    nrm: nv,
    s0: -0.08,
    s1: F1,
    LE: s => 11.62 + (s * (13.56 - 11.62)) / F1,
    TE: s => 13.98 + (s * (14.96 - 13.98)) / F1,
    tc: () => 0.045,
    rudder: { s0: 0.22, s1: 2.16, line: s => 13.42 + (s * (14.56 - 13.42)) / F1 },
  });
  const hL = z => (z < 1.72 ? 14.32 - (z - 0.84) * 0.25 : 12.87 + (z - 1.72) * 0.648),
    hT = z => (z < 1 ? 14.45 + (z - 0.84) * 7.7 : 15.68 - (z - 1) * 0.245);
  fin(ac, 'stab', {
    base: [0, 1.93, 0],
    dir: [0, 0, 1],
    nrm: [0, 1, 0],
    s0: 0.87,
    s1: 3.65,
    LE: hL,
    TE: hT,
    tc: z => 0.045 + 0.01 * Math.max(0, Math.min(1, (2.1 - z) / 0.6)),
    keys: [1, 1.7199, 1.7201],
    pivot: [14.1, 1.93, 1.72],
    axis: [0, 0, 1],
  });
  samplers(ac);
  ac.holes.push({
    region: 'side',
    poly: [
      [9.44, 1.2],
      [10.66, 1.2],
      [10.66, 1.6],
      [9.44, 1.6],
    ],
  }); // el pozo del tren invade el costado bajo de la góndola
  // ---- bodegas gemelas
  const d0 = v => saw(6.3, 0.2, 1.2, 3, 0.1)(v),
    d1 = v => saw(10.4, 0.2, 1.2, 3, 0.1)(v);
  door(ac, { name: 'main_o', v0: 0.62, v1: 1.2, x0: d0, x1: d1, hinge: 'v1', side: 2, teeth: 2, group: 'main', open: 98 });
  door(ac, { name: 'main_i', v0: 0.2, v1: 0.62, x0: d0, x1: d1, hinge: 'v0', side: 2, teeth: 2, group: 'main', open: 84 });
  bay(ac.well('main'), { ac, shell: ac.detail, x0: 6.34, x1: 10.44, z0: 0.21, z1: 1.21, yt: 1.66, yb: 0.99, ribs: 9, seed: 2, mirror: true });
  for (const s of [1, -1]) {
    ejector(ac.well('main'), 8.3, 1.36, 0.42 * s, 1.5, 'lgrey', 0.24);
    ac.bays.push({ bay: 'main', type: 'AIM120D', pos: [8.25, 1.22, 0.42 * s], drop: 1, side: s });
    if (s > 0) {
      ejector(ac.well('main'), 8.5, 1.56, 0.85, 1.4, 'lgrey', 0.05);
      ac.bays.push({ bay: 'main', type: 'GBU31', pos: [8.45, 1.3, 0.86], drop: 1, side: s });
    } else {
      ejector(ac.well('main'), 8.4, 1.56, -0.87, 2.6, 'lgrey', 0.05);
      ac.well('main').geom(rbox(3.0, 0.09, 0.12, 0.012), 'grey', { pos: [8.4, 1.5, -0.87] });
      for (const [x, z] of [
        [7.45, -0.99],
        [7.45, -0.75],
        [9.33, -0.99],
        [9.33, -0.75],
      ])
        ac.bays.push({ bay: 'main', type: 'GBU39', pos: [x, 1.32, z], drop: 1, side: s });
    }
  }
  door(ac, {
    name: 'ng',
    v0: 0.012,
    v1: 0.25,
    x0: v => 2.5 + v * 0.6,
    x1: v => 3.95 - v * 0.5,
    hinge: 'v1',
    side: 2,
    teeth: 1,
    group: 'gear',
    open: 92,
    th: 0.025,
  });
  bay(ac.detail, { ac, x0: 2.48, x1: 3.97, z0: -0.24, z1: 0.24, yt: 1.56, yb: 1.22, ribs: 3, seed: 5 });
  door(ac, {
    name: 'mgo',
    v0: 1.36,
    v1: 1.8,
    x0: v => saw(9.35, 1.36, 1.8, 1, 0.09)(v),
    x1: v => saw(10.75, 1.36, 1.8, 1, 0.09)(v),
    hinge: 'v1',
    side: 2,
    teeth: 2,
    group: 'gear',
    open: 74,
    th: 0.04,
  });
  bay(ac.detail, { ac, x0: 9.4, x1: 10.8, z0: 1.34, z1: 1.82, yt: 2.05, yb: x => 1.45, ribs: 5, seed: 8, col: 'white', mirror: true });
  const ng = new Soup();
  strut(ng, [3.62, 1.68, 0], [3.45, 0.29, 0], 0.052);
  wheel(ng, [3.45, 0.29, 0.0], 0.29, 0.2);
  rbf(ng, [3.62, 1.1, 0.1], 0.42, 0.4);
  for (const s of [-1, 1]) rod(ng, [3.45, 0.29, s * 0.13], [3.51, 0.64, s * 0.11], 0.02, 'white', 8);
  rod(ng, [3.51, 0.64, -0.11], [3.51, 0.64, 0.11], 0.028, 'white', 8);
  rod(ng, [3.56, 1.15, 0], [3.9, 1.6, 0], 0.026, 'white', 8);
  ng.geom(cyl(0.05, 0.04, 0.05, 14), 'navw', { pos: [3.46, 0.95, 0], rot: [0, 0, Math.PI / 2], tint: 0.4 });
  ac.parts.push({ name: 'gearN', kind: 'detail', soup: ng, pivot: [3.62, 1.68, 0], axis: [0, 0, 1], gear: 95 });
  const mg = new Soup();
  strut(mg, [10.0, 1.95, 1.62], [10.05, 0.45, 1.76], 0.08);
  rod(mg, [10.05, 0.45, 1.74], [10.05, 0.45, 2.05], 0.055, 'steel', 12);
  wheel(mg, [10.05, 0.45, 1.96], 0.45, 0.3);
  {
    const D = ac.detail,
      T = new Soup();
    for (const x of [9.62, 10.02, 10.42]) {
      T.geom(rbox(0.05, 0.05, 0.09, 0.01), 'alu', { pos: [x, 1.97, 1.7], tint: 0.6 });
      rod(T, [x, 1.96, 1.72], [x, 1.8, 1.83], 0.014, 'steel', 10, 0.8);
    }
    T.geom(cyl(0.055, 0.055, 0.34, 22), 'lgrey', { pos: [9.72, 1.9, 1.44], rot: [0, 0, Math.PI / 2], tint: 0.8 });
    for (const x of [9.6, 9.84]) T.geom(cyl(0.058, 0.058, 0.014, 22), 'steel', { pos: [x, 1.9, 1.44], rot: [0, 0, Math.PI / 2], tint: 0.6 });
    T.geom(rbox(0.18, 0.13, 0.1, 0.012), 'dark', { pos: [10.46, 1.86, 1.42], tint: 2.6 });
    T.geom(rbox(0.1, 0.002, 0.05, 0.001), 'alu', { pos: [10.46, 1.795, 1.42] });
    for (const [z, y, c, r] of [
      [1.38, 1.76, 'steel', 0.008],
      [1.385, 1.72, 'steel', 0.006],
      [1.38, 1.68, 'orange', 0.007],
      [1.39, 1.64, 'black', 0.01],
    ])
      hose(
        T,
        [
          [9.46, y, z],
          [9.7, y + 0.012, z + 0.01],
          [10.1, y - 0.01, z],
          [10.45, y + 0.02, z + 0.01],
          [10.68, y + 0.05, z],
        ],
        r,
        c,
        40,
        8,
      );
    for (const x of [9.6, 9.95, 10.3, 10.6]) T.geom(rbox(0.022, 0.17, 0.012, 0.003), 'alu', { pos: [x, 1.7, 1.392], tint: 0.7 });
    hose(
      T,
      [
        [10.45, 1.8, 1.42],
        [10.3, 1.7, 1.52],
        [10.12, 1.72, 1.6],
        [10.06, 1.5, 1.7],
      ],
      0.011,
      'black',
      34,
      8,
    );
    D.add(T.both());
  }
  rbf(mg, [9.92, 1.42, 1.8], 0.46, 0.3);
  rod(mg, [10.02, 1.3, 1.68], [9.6, 2.0, 1.6], 0.035, 'white', 10);
  rod(mg, [10.02, 1.3, 1.68], [10.45, 1.85, 1.66], 0.03, 'white', 10);
  ac.parts.push(
    { name: 'gearL', kind: 'detail', soup: mg, pivot: [10, 1.95, 1.62], axis: [0, 0, 1], gear: 84 },
    { name: 'gearR', kind: 'detail', soup: mg.mirrored(), pivot: [10, 1.95, -1.62], axis: [0, 0, 1], gear: 84 },
  );
  // ---- cúpula de una pieza con arco interior, bisagra delantera
  const cw = C([
      [1.74, 0],
      [1.8, 0.12],
      [2.0, 0.3],
      [2.4, 0.46],
      [3, 0.585],
      [3.5, 0.625],
      [3.8, 0.61],
      [4.0, 0.47],
      [4.15, 0.28],
      [4.24, 0.1],
      [4.28, 0],
    ]),
    ct = C([
      [1.74, 2.325],
      [2, 2.45],
      [2.5, 2.745],
      [2.75, 2.905],
      [3, 3.03],
      [3.3, 3.11],
      [3.6, 3.135],
      [4, 3.11],
      [4.28, 3.06],
    ]),
    bs = x => (ac.sy(x, Math.max(0.004, cw(x)), 1) ?? 2.5) - 0.006;
  const D = { w: cw, base: bs, top: ct, a: 0.84, b: 0.9 },
    cx = stations(1.74, 4.28, 0.1, [1.76, 1.8, 4.2, 4.26]),
    gl = new Soup(),
    fr = new Soup();
  domePatch(gl, D, { xs: cx, tag: 'glass', n: 40 });
  for (const s of [0, 1]) domePatch(fr, D, { xs: cx, t0: s ? Math.PI - 0.15 : 0, t1: s ? Math.PI : 0.15, n: 3, off: 0.007, th: 0.03, tag: 'grey', tint: 0.8 });
  domePatch(fr, D, { xs: [1.742, 1.755, 1.785], n: 56, off: 0.007, tag: 'grey', tint: 0.8 });
  domePatch(fr, D, { xs: [3.98, 4.06, 4.14, 4.22, 4.275], n: 56, off: 0.007, tag: 'grey', tint: 0.8 });
  domePatch(fr, D, { xs: [2.738, 2.744, 2.75], n: 72, off: -0.008, th: 0.011, dx: t => -0.12 * Math.sin(t) + 0.1, tag: 'dark' });
  ac.canopy = { glass: gl, frame: fr, pivot: [1.78, 2.33, 0], axis: [0, 0, 1], open: -34, tint: 'amber' };
  const hx = stations(1.95, 3.98, 0.1);
  ac.holes.push({ seal: true, region: 'top', poly: [...hx.map(x => [x, Math.max(0.02, cw(x) - 0.045)]), [3.98, -0.1], [1.95, -0.1]] });
  sillSeal(ac, hx, x => Math.max(0.02, cw(x) - 0.045));
  ac.panels = tub(ac.detail, {
    x0: 1.96,
    x1: 3.97,
    w: x => Math.max(0.05, cw(x) - 0.05),
    top: ct,
    yf: 1.58,
    sill: x => bs(x) - 0.012,
    xp: 2.42,
    yp: 2.5,
    kind: 'f35',
  });
  seat(ac.detail, 3.3, 1.8, 0.5, { type: 'US16E', top: 2.93 });
  ac.eye = [3.2, 2.82];
  pilot((ac.pilot = new Soup()), 3.14, 2.02, 2.78, { head: (ac.pilotHead = new Soup()), suit: 'olive', helmet: 'dark', hmd: true });
  ac.screens = [{ pos: [2.461, 2.338, 0], w: 0.65, h: 0.278, k: 4 }];
  // ---- EOTS: prisma facetado de zafiro
  {
    const S = new Soup(),
      y0 = 1.3,
      xk = [1.2, 1.4, 1.78, 2.08],
      zt = [0.1, 0.2, 0.21, 0.1],
      zb = [0.04, 0.13, 0.14, 0.05],
      yb = [1.33, 1.225, 1.18, 1.255];
    const G = xk.map((x, i) => {
      const y0 = Math.max(1.3, (ac.sy(x, zt[i], -1) ?? 1.3) + 0.03);
      return [
        [x, y0, zt[i]],
        [x, lerp(y0, yb[i], 0.45), lerp(zt[i], zb[i], 0.15)],
        [x, yb[i], zb[i]],
        [x, yb[i], -zb[i]],
        [x, lerp(y0, yb[i], 0.45), -lerp(zt[i], zb[i], 0.15)],
        [x, y0, -zt[i]],
      ];
    });
    S.grid(G, { center: [1.65, 1.5, 0], tag: 'eots' });
    ac.eots = S;
    for (const g of G) for (let i = 0; i < 5; i++) rod(ac.detail, g[i], g[i + 1], 0.0024, 'burnt', 6);
    for (let i = 0; i < 3; i++) for (let j = 1; j < 5; j++) rod(ac.detail, G[i][j], G[i + 1][j], 0.0024, 'burnt', 6);
  }
  // ---- tobera F135
  const nz = roundNozzle({ n: 15, r0: 0.62, r1: 0.435, L: 0.58, serr: 0.075, rin0: 0.52, rin1: 0.4, outer: 'ti', inner: 'liner' });
  ac.nozzles.push({ pos: [13.95, 1.9, 0], base: [13.36, 1.875, 0], fixed: true, r: 0.4, petals: nz, type: 'round', len: 10, side: 0 });
  abCan(ac, { x0: 11.5, x1: 13.4, y: 1.875, z: 0, ra: 0.55, rb: 0.53 });
  {
    const R = new Soup();
    lathed(
      R,
      [
        [13.3, 0.53],
        [13.42, 0.615],
        [13.44, 0.53],
      ],
      'burnt',
      40,
    );
    R.map((x, y, z) => [x, y + 1.875, z]);
    ac.detail.add(R);
  }
  // ---- cañón GAU-22/A en babor
  ac.gun = { name: 'GAU-22/A 25 mm', rpm: 3300, ammo: 182, v: 1040, barrels: 4, pos: [5.62, 2.44, 1.36], flash: 0.65, cal: 0.025, n: 1, tr: 3 };
  ac.gunDoor = { x0: 5.38, x1: 5.98, z0: 1.29, z1: 1.43, up: 1, open: 70 };
  ac.spec = [
    ['Longitud', '15,67 m'],
    ['Envergadura', '10,67 m'],
    ['Altura', '4,38 m'],
    ['Motor', '1 × P&W F135-PW-100'],
    ['Empuje máx.', '191 kN'],
    ['Velocidad', 'Mach 1,6'],
    ['Cañón', 'GAU-22/A · 25 mm · 182 disp.'],
    ['Bodegas', '2 × AIM-120D + GBU-31 + 4 × GBU-39'],
  ];
  ac.tips = [
    [11.4, 2.01, 5.335],
    [15.0, 1.93, 3.65],
  ];
  ac.lights = [
    { p: [10.35, 2.01, 5.34], c: 'r' },
    { p: [10.35, 2.01, -5.34], c: 'g' },
  ];
  // ventanas DAS (6) y sondas
  const das = (x, y, z, r) => {
    ac.detail.geom(rbox(0.15, 0.01, 0.13, 0.004), 'grey', { pos: [x, y, z], rot: r, tint: 0.62 });
    ac.detail.geom(rbox(0.1, 0.006, 0.085, 0.002), 'glassk', {
      pos: [x + (r[2] ? 0 : 0), y + 0.0045 * Math.cos(r[0]), z + 0.0045 * Math.sin(r[0])],
      rot: r,
      tint: 2,
    });
  };
  das(1.56, 2.27, 0, [0, 0, 0.2]);
  das(4.6, 3.055, 0, [0, 0, 0]);
  das(5.6, 1.055, 0, [Math.PI, 0, 0]);
  for (const s of [-1, 1]) das(1.75, 1.86, s * 0.558, [s * 1.45, 0, 0]);
  for (const s of [-1, 1]) {
    rod(ac.detail, [1.3, 1.62, s * 0.44], [1.12, 1.6, s * 0.5], 0.011, 'steel', 8, null, 0.004);
  }
  for (const l of ac.lights) ac.detail.geom(rbox(0.16, 0.035, 0.02, 0.006, 2), l.c === 'r' ? 'navr' : 'navg', { pos: l.p });
  ac.chaff = [
    [12.2, 1.5, 1.5],
    [12.2, 1.5, -1.5],
  ];
  return ac;
}
