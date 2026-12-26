// Base aérea que rodea la plataforma: refugios de lona, hangares, torre, marquesina, servicios, vehículos, arbolado y sus luces.
// Proporciones tomadas de fotografías de líneas de vuelo reales (docs/REFERENCIAS.md). Los aviones miran hacia −x; el norte es −z.
import * as THREE from 'three';
import { Soup, cyl } from './geo.js';

/** Torres de iluminación de la plataforma: [x, z]. */
export const MASTS = [
  [-52, -40],
  [-17, -44],
  [20, -44],
  [56, -40],
  [-36, 47],
  [24, 49],
];

/** Acabados: [r, g, b, rugosidad, tipo/10, emisión de noche]. Tipos: 1 chapa grecada, 2 lona, 3 hormigón, 4 cubierta engatillada, 5 follaje, 6 vidrio, 7 luminaria. */
const T = (r, g, b, k = 0, e = 0, ro = 0.8) => [r, g, b, ro, k / 10, e];
export const FINISH = {
  paint: T(0.5, 0.5, 0.48),
  steel: T(0.3, 0.31, 0.32),
  galv: T(0.42, 0.43, 0.43),
  dark: T(0.03, 0.032, 0.035),
  rubber: T(0.018, 0.018, 0.019),
  sand: T(0.5, 0.41, 0.29, 1),
  grey: T(0.4, 0.41, 0.41, 1),
  blue: T(0.115, 0.15, 0.19, 1),
  inner: T(0.62, 0.62, 0.59, 1),
  roof: T(0.3, 0.31, 0.32, 4),
  teal: T(0.13, 0.24, 0.24, 4),
  canvas: T(0.62, 0.5, 0.35, 2),
  hem: T(0.6, 0.46, 0.3, 0),
  conc: T(0.36, 0.345, 0.315, 3),
  brick: T(0.36, 0.25, 0.18, 3),
  leaf: T(0.05, 0.062, 0.022, 5),
  pine: T(0.028, 0.045, 0.024, 5),
  turf: T(0.07, 0.074, 0.03, 5),
  bark: T(0.07, 0.052, 0.038),
  glass: T(0.02, 0.026, 0.03, 6),
  win: T(0.03, 0.035, 0.04, 6, 0.9),
  cab: T(0.03, 0.045, 0.05, 6, 0.12),
  lamp: T(0.5, 0.49, 0.46, 7, 4),
  yellow: T(0.62, 0.4, 0.03),
  sign: T(0.7, 0.44, 0.02, 7, 0.32),
  orange: T(0.75, 0.17, 0.02),
  red: T(0.5, 0.035, 0.025),
  white: T(0.68, 0.68, 0.65),
  olive: T(0.1, 0.115, 0.07),
  jetg: T(0.17, 0.18, 0.19),
  navy: T(0.03, 0.05, 0.1),
};

const V = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
/** Barra de sección cuadrada sin tapas: ocho triángulos. */
const bar = (S, a, b, r, tag, tint = null) => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
    l = Math.hypot(...d),
    n = d.map(v => v / l),
    up = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  let u = [n[1] * up[2] - n[2] * up[1], n[2] * up[0] - n[0] * up[2], n[0] * up[1] - n[1] * up[0]];
  const m = Math.hypot(...u);
  u = u.map(v => v / m);
  const w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]],
    c = (p, i, j) => p.map((v, k) => v + (u[k] * i + w[k] * j) * r),
    Q = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];
  for (let i = 0; i < 4; i++) {
    const [p, q] = [Q[i], Q[(i + 1) % 4]];
    S.quad(c(a, ...p), c(a, ...q), c(b, ...q), c(b, ...p), tag, tint);
  }
};
const box = (S, w, h, d, x, y, z, tag, tint = null, rot) => S.geom(new THREE.BoxGeometry(w, h, d), tag, { pos: [x, y, z], tint, rot });
/** Rectángulo vertical en un plano z = cte (cara a +z) o x = cte (cara a ±x). */
const paneZ = (S, x0, x1, y0, y1, z, tag, tint) => S.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], tag, tint);
const rnd = s => {
  let a = s * 7919 + 13;
  return () => {
    a = (a * 16807) % 2147483647;
    return a / 2147483647;
  };
};

export function airbase() {
  const W = new Soup(),
    LAMP = [], // luminarias: [x, y, z, r, g, b, potencia]
    DOTS = []; // puntos de luz visibles: [x, y, z, r, g, b, tamaño]
  const warm = [1, 0.72, 0.42],
    cool = [0.9, 1, 1.08],
    red = [2.6, 0.12, 0.06];
  /** Coloca una pieza con giro a (alrededor de y) y sus luces. */
  const put = (f, x, z, a = 0) => {
    const D = new Soup(),
      c = Math.cos(a),
      s = Math.sin(a),
      w = (X, Y, Z) => [x + X * c + Z * s, Y, z - X * s + Z * c],
      light = (X, Y, Z, col, p, dot = 0) => {
        const q = w(X, Y, Z);
        if (p) LAMP.push([...q, ...col, p]);
        if (dot) DOTS.push([...q, ...col.map(v => v * 2.4), dot]);
      };
    f(D, light);
    D.map(w);
    W.add(D);
  };

  // ---- refugio de lona: arcos de celosía sobre caballetes de tubo, abierto por los dos extremos
  const shelter = seed => (S, light) => {
    const N = 22,
      R = 9.7,
      y0 = 4.3,
      H = 6.1,
      L = 23,
      F = 6,
      arc = (i, o = 0) => {
        const t = (Math.PI * i) / N;
        return [y0 + Math.sin(t) * (H - o), -Math.cos(t) * (R - o)];
      };
    const sag = (x, i) => 0.1 * Math.cos((((x / L + 0.5) * (F - 1)) % 1) * 6.2832) * Math.sin((Math.PI * i) / N); // la lona cede entre arcos
    const rows = o =>
      Array.from({ length: 16 }, (_, k) =>
        Array.from({ length: N + 1 }, (_, i) => {
          const x = -L / 2 + (L * k) / 15,
            [y, z] = arc(i, o);
          return [x, y + sag(x, i), z];
        }),
      );
    const mid = [0, y0, 0];
    S.grid(rows(0), { center: mid, tag: 'canvas' });
    S.grid(rows(0.05), { center: mid, tag: 'canvas', inv: true, tint: 0.92 });
    for (const s of [-1, 1]) {
      // dobladillo del borde y faldón
      S.grid(
        [0, 1].map(k => Array.from({ length: N + 1 }, (_, i) => [(s * L) / 2 + s * 0.05, ...arc(i, k ? 0.5 : -0.12)])),
        { center: [0, y0, 0], tag: 'hem' },
      );
      S.grid(
        [0, 1].map(k => Array.from({ length: N + 1 }, (_, i) => [(s * L) / 2 + s * 0.05 - s * k * 0.5, ...arc(i, -0.12)])),
        { center: mid, tag: 'hem', tint: 1.05 },
      );
      S.quad([-L / 2, y0, s * R], [L / 2, y0, s * R], [L / 2, y0 - 1.1, s * R], [-L / 2, y0 - 1.1, s * R], 'canvas', 0.9);
      S.quad([-L / 2, y0 - 1.1, s * (R - 0.04)], [L / 2, y0 - 1.1, s * (R - 0.04)], [L / 2, y0, s * (R - 0.04)], [-L / 2, y0, s * (R - 0.04)], 'canvas', 0.8);
    }
    for (let f = 0; f < F; f++) {
      const x = -L / 2 + 0.35 + ((L - 0.7) * f) / (F - 1);
      const A = Array.from({ length: N + 1 }, (_, i) => [x, ...arc(i, 0.12)]),
        B = Array.from({ length: N + 1 }, (_, i) => [x, ...arc(i, 0.85)]);
      for (let i = 0; i < N; i++) {
        bar(S, A[i], A[i + 1], 0.045, 'galv', 0.8);
        bar(S, B[i], B[i + 1], 0.045, 'galv', 0.8);
        bar(S, i % 2 ? A[i] : B[i], i % 2 ? B[i + 1] : A[i + 1], 0.028, 'galv', 0.75);
      }
      for (const s of [-1, 1]) {
        const z = [s * (R - 0.12), s * (R - 1.35)];
        for (const q of z) bar(S, [x, 0, q], [x, y0, q], 0.055, 'galv');
        bar(S, [x, y0, z[0]], [x, y0, z[1]], 0.045, 'galv');
        for (let k = 0; k < 4; k++) bar(S, [x, (k * y0) / 4, z[k % 2]], [x, ((k + 1) * y0) / 4, z[(k + 1) % 2]], 0.028, 'galv', 0.9);
        if (f < F - 1) {
          const x2 = x + (L - 0.7) / (F - 1);
          bar(S, [x, 0.15, z[0]], [x2, y0, z[0]], 0.026, 'galv', 0.9);
          bar(S, [x, y0, z[0]], [x2, 0.15, z[0]], 0.026, 'galv', 0.9);
          bar(S, [x, y0, z[1]], [x2, y0, z[1]], 0.04, 'galv');
        }
        box(S, 0.7, 0.35, 2.1, x, 0.17, s * (R - 0.75), 'conc', 0.95);
      }
      if (f % 2 === 0) bar(S, [x, y0 + H - 0.1, 0], [x, y0 + H + 1.5, 0], 0.02, 'dark'); // pararrayos
    }
    for (let i = 3; i < N; i += 4) bar(S, [-L / 2 + 0.35, ...arc(i, 0.5)], [L / 2 - 0.35, ...arc(i, 0.5)], 0.03, 'galv', 0.75);
    for (const x of [-7, 1, 9]) {
      box(S, 0.9, 0.12, 0.34, x, y0 + H - 1.15, 0, 'lamp');
      light(x, y0 + H - 1.4, 0, cool, 34, 0.3);
    }
    // vida bajo el refugio: barreras, extintor, armario y carros
    const q = rnd(seed);
    for (let k = 0; k < 4; k++) jersey(S, -L / 2 + 2 + k * 5.2, R + 0.5);
    for (let k = 0; k < 3; k++) {
      const x = -8 + q() * 17,
        s = q() > 0.5 ? 1 : -1;
      box(S, 1.3 + q(), 0.7 + q() * 0.6, 0.8, x, 0.65, s * (R - 2.6), ['olive', 'yellow', 'navy', 'red'][Math.floor(q() * 4)], 0.8);
    }
    cylinder(S, -L / 2 + 1.4, 0.65, -(R - 2.2), 0.24, 1.1, 'red');
  };
  const cylinder = (S, x, y, z, r, h, tag, tint, n = 12) => S.geom(cyl(r, r, h, n), tag, { pos: [x, y, z], tint });
  const jersey = (S, x, z) => {
    box(S, 3.6, 0.3, 0.62, x, 0.15, z, 'conc');
    box(S, 3.5, 0.6, 0.26, x, 0.56, z, 'conc', 1.05);
  };

  // ---- caza genérico aparcado, visto siempre a más de cien metros
  const fighter =
    (tails = 2, cover = false) =>
    S => {
      const sec = (x, y, w, h) =>
        Array.from({ length: 13 }, (_, i) => {
          const t = (i / 12) * Math.PI * 2;
          return [x, y + Math.sin(t) * h, Math.cos(t) * w * (1 - 0.25 * Math.max(0, Math.sin(t)))];
        });
      const st = [
        [-9.4, 2.0, 0.03, 0.03],
        [-8.2, 2.05, 0.38, 0.36],
        [-6.4, 2.15, 0.62, 0.62],
        [-4, 2.2, 0.85, 0.75],
        [-1.5, 2.15, 1.7, 0.8],
        [3, 2.15, 1.8, 0.78],
        [7, 2.2, 1.55, 0.62],
        [8.6, 2.2, 1.3, 0.5],
      ];
      S.grid(
        st.map(s => sec(...s)),
        { center: i => [(st[i][0] + st[i + 1][0]) / 2, 2.15, 0], tag: 'jetg' },
      );
      S.fan(sec(...st[7]), 'dark', [1, 0, 0]);
      S.geom(new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), cover ? 'red' : 'glass', {
        pos: [-4.7, 2.62, 0],
        scl: [2.0, 0.78, 0.5],
        tint: cover ? 0.6 : null,
      });
      const slab = (P, th) => {
        const n = P.map(p => [p[0], p[1] - th, p[2]]);
        S.fan(P, 'jetg', [0, 1, 0]);
        S.fan(n, 'jetg', [0, -1, 0], 0.8);
        for (let i = 0; i < P.length; i++) S.quad(n[i], n[(i + 1) % P.length], P[(i + 1) % P.length], P[i], 'jetg');
      };
      for (const s of [1, -1]) {
        const m = P => (s > 0 ? P : P.map(([x, y, z]) => [x, y, -z]).reverse());
        slab(
          m(
            [
              [-3.4, 2.45, 1.2],
              [5.0, 2.4, 1.2],
              [4.9, 2.3, 6.2],
              [2.9, 2.3, 6.2],
            ].reverse(),
          ),
          0.14,
        );
        slab(
          m(
            [
              [6.0, 2.2, 1.3],
              [9.6, 2.2, 1.3],
              [10.2, 2.15, 4.1],
              [8.9, 2.15, 4.1],
            ].reverse(),
          ),
          0.1,
        );
        if (tails > 1 || s > 0) {
          const z = tails > 1 ? s * 1.35 : 0,
            o = tails > 1 ? s * 0.45 : 0,
            P = [
              [4.4, 2.7, z],
              [8.6, 2.6, z],
              [9.4, 5.6, z + o],
              [7.6, 5.6, z + o],
            ];
          for (const d of [-0.06, 0.06])
            S.fan(
              P.map(([a, b, c]) => [a, b, c + d]),
              'jetg',
              [0, 0, d],
              0.9,
            );
          S.quad([4.4, 2.7, z - 0.06], [7.6, 5.6, z + o - 0.06], [7.6, 5.6, z + o + 0.06], [4.4, 2.7, z + 0.06], 'jetg');
        }
        bar(S, [2.2, 1.7, s * 1.3], [2.3, 0.4, s * 1.5], 0.09, 'white');
        S.geom(cyl(0.42, 0.42, 0.3, 14), 'rubber', { pos: [2.3, 0.42, s * 1.6], rot: [Math.PI / 2, 0, 0] });
        box(S, 1.6, 0.75, 0.7, -1.9, 1.8, s * 1.35, cover ? 'red' : 'dark', cover ? 0.7 : 1);
      }
      bar(S, [-5.2, 1.7, 0], [-5.1, 0.35, 0], 0.07, 'white');
      S.geom(cyl(0.3, 0.3, 0.2, 14), 'rubber', { pos: [-5.1, 0.3, 0], rot: [Math.PI / 2, 0, 0] });
    };

  // ---- vehículos
  const tyres = (S, xs, w, r = 0.42) => {
    for (const x of xs) for (const s of [-1, 1]) S.geom(cyl(r, r, 0.28, 12), 'rubber', { pos: [x, r, s * w], rot: [Math.PI / 2, 0, 0] });
  };
  const car =
    (col, tint = 1) =>
    S => {
      box(S, 4.4, 0.62, 1.78, 0, 0.7, 0, col, tint);
      box(S, 2.3, 0.56, 1.56, 0.25, 1.28, 0, 'glass');
      box(S, 1.9, 0.06, 1.5, 0.3, 1.58, 0, col, tint);
      tyres(S, [-1.35, 1.4], 0.82, 0.33);
    };
  const pickup =
    (col, tint = 1) =>
    S => {
      box(S, 5.4, 0.5, 1.9, 0, 0.82, 0, col, tint);
      box(S, 1.9, 0.72, 1.74, -0.45, 1.42, 0, 'glass');
      box(S, 1.6, 0.07, 1.68, -0.4, 1.8, 0, col, tint);
      for (const s of [-1, 1]) box(S, 2.2, 0.42, 0.08, 1.55, 1.25, s * 0.9, col, tint);
      box(S, 0.5, 0.12, 1.1, -0.4, 1.9, 0, 'orange');
      tyres(S, [-1.75, 1.7], 0.88, 0.4);
    };
  const tanker = S => {
    // camión cisterna de combustible
    box(S, 2.1, 1.9, 2.3, -4.1, 1.75, 0, 'olive', 1.5);
    box(S, 0.1, 0.75, 2.0, -5.16, 2.15, 0, 'glass');
    for (const s of [-1, 1]) box(S, 1.1, 0.7, 0.06, -4.2, 2.15, s * 1.15, 'glass');
    S.geom(cyl(1.15, 1.15, 6.6, 20), 'olive', { pos: [0.7, 2.15, 0], rot: [0, 0, Math.PI / 2], scl: [0.86, 1, 1.05], tint: 1.6 });
    box(S, 8.6, 0.3, 1.0, -0.2, 0.92, 0, 'dark');
    box(S, 1.2, 1.1, 2.2, 3.4, 1.4, 0, 'olive', 1.3);
    box(S, 0.05, 0.5, 1.4, 4.05, 1.4, 0, 'yellow');
    for (const x of [-1.2, 0.7, 2.6]) box(S, 0.5, 0.14, 0.5, x, 3.16, 0, 'steel');
    bar(S, [-2.4, 3.2, 0.6], [3.7, 3.2, 0.6], 0.03, 'steel');
    tyres(S, [-3.9, 1.6, 2.9], 1.05, 0.52);
  };
  const fire = S => {
    box(S, 9.4, 1.9, 2.8, 0.3, 2.0, 0, 'yellow', 0.95);
    box(S, 1.7, 1.2, 2.6, -4.6, 2.5, 0, 'glass');
    box(S, 1.9, 0.9, 2.8, -4.6, 1.5, 0, 'yellow', 0.95);
    box(S, 1.9, 0.16, 2.8, -4.6, 3.18, 0, 'white');
    for (const s of [-1, 1]) {
      box(S, 6.8, 0.22, 0.04, 0.8, 1.7, s * 1.42, 'white');
      for (let k = 0; k < 4; k++) box(S, 1.3, 1.0, 0.05, -1.7 + k * 1.6, 2.4, s * 1.42, 'galv', 0.8);
    }
    bar(S, [-4.4, 3.5, 0], [-2.2, 3.9, 0], 0.09, 'steel');
    box(S, 0.4, 0.22, 2.0, -4.0, 3.36, 0, 'red');
    tyres(S, [-3.4, 1.7, 3.3], 1.25, 0.64);
  };

  // ---- hangar de mantenimiento: nave a dos aguas con el portón abierto y el interior encendido
  const bigHangar = (S, light) => {
    const w = 31,
      d = 44,
      e = 13,
      k = 17.5,
      o = 21.5,
      oh = 10.6; // semiancho, fondo, alero, cumbrera, semihueco y alto del portón
    const wallX = (s, inn) => {
      const x = s * (w - (inn ? 0.4 : 0)),
        q = [
          [x, 0, 0],
          [x, 0, -d],
          [x, e, -d],
          [x, e, 0],
        ];
      s > 0 !== inn ? S.quad(...q, inn ? 'inner' : 'blue', inn ? 0.9 : 1) : S.quad(...q.reverse(), inn ? 'inner' : 'blue', inn ? 0.9 : 1);
    };
    for (const s of [-1, 1]) {
      wallX(s, false);
      wallX(s, true);
      // frente a los lados del hueco
      const a = s < 0 ? -w : o,
        b = s < 0 ? -o : w;
      paneZ(S, a, b, 0, e, 0, 'blue');
      S.quad([b, 0, -0.4], [a, 0, -0.4], [a, e, -0.4], [b, e, -0.4], 'inner', 0.7);
      S.quad(
        ...(s > 0
          ? [
              [o, 0, 0],
              [o, 0, -0.4],
              [o, oh, -0.4],
              [o, oh, 0],
            ]
          : [
              [-o, 0, -0.4],
              [-o, 0, 0],
              [-o, oh, 0],
              [-o, oh, -0.4],
            ]
        ).reverse(),
        'white',
      );
      // faldones de cubierta, vistos por fuera y por dentro
      const P = [
        [s * (w + 0.7), e - 0.1, 0.8],
        [s * (w + 0.7), e - 0.1, -d - 0.8],
        [0, k, -d - 0.8],
        [0, k, 0.8],
      ];
      S.quad(...(s > 0 ? P : P.slice().reverse()), 'roof');
      const I = P.map(([x, y, z]) => [x, y - 0.35, z]);
      S.quad(...(s > 0 ? I.reverse() : I), 'inner', 0.55);
      box(S, 0.3, 0.5, d + 1.6, s * (w + 0.75), e - 0.1, -d / 2, 'galv', 0.7);
      // hojas del portón recogidas a cada lado
      for (let q = 0; q < 3; q++) {
        const z = 0.3 + q * 0.32,
          x = s * (o + 3.6 + q * 0.8);
        box(S, 7.2, oh, 0.16, x, oh / 2, z, 'inner', 0.85);
        for (let r = 0; r < 3; r++) box(S, 1.7, 1.5, 0.04, x - 2.3 + r * 2.3, 7.4, z + 0.1, 'win', 0.8);
      }
      box(S, 0.5, 1.1, 0.5, s * (o + 0.6), 0.55, 2.6, 'yellow');
    }
    paneZ(S, -o, o, oh, e, 0, 'blue');
    box(S, 2 * w + 0.3, 0.45, 0.9, 0, oh + 0.25, 0.7, 'galv', 0.75);
    S.tri([-w, e, 0], [w, e, 0], [0, k, 0], 'blue');
    S.quad([o, oh, -0.4], [-o, oh, -0.4], [-o, e, -0.4], [o, e, -0.4], 'inner', 0.7);
    S.quad([w, 0, -d], [-w, 0, -d], [-w, e, -d], [w, e, -d], 'blue');
    S.tri([w, e, -d], [-w, e, -d], [0, k, -d], 'blue');
    paneZ(S, -w, w, 0, e, -d + 0.4, 'inner');
    S.tri([-w, e, -d + 0.4], [w, e, -d + 0.4], [0, k - 0.4, -d + 0.4], 'inner', 0.8);
    paneZ(S, -w, w, 0, 2.2, -d + 0.44, 'navy', 2.2);
    for (let i = 0; i < 6; i++) paneZ(S, -26 + i * 9.4, -20 + i * 9.4, 8.2, 10.6, -d + 0.45, 'win', 0.9);
    // cerchas, pilares y luminarias
    for (let i = 0; i < 6; i++) {
      const z = -3 - i * 7.6;
      for (const s of [-1, 1]) {
        bar(S, [0, k - 0.8, z], [s * w, e - 0.8, z], 0.14, 'white', 0.8);
        bar(S, [0, e - 0.9, z], [s * w, e - 0.9, z], 0.12, 'white', 0.8);
        for (let j = 0; j < 6; j++) {
          const x0 = (s * w * j) / 6,
            x1 = (s * w * (j + 1)) / 6,
            y = x => k - 0.8 - (Math.abs(x) / w) * (k - e);
          bar(S, [x0, e - 0.9, z], [x1, y(x1), z], 0.06, 'white', 0.75);
          bar(S, [x1, e - 0.9, z], [x1, y(x1), z], 0.06, 'white', 0.75);
        }
        box(S, 0.5, e, 0.4, s * (w - 0.7), e / 2, z, 'white', 0.8);
      }
      if (i < 5) for (const x of [-22, -11, 0, 11, 22]) box(S, 1.5, 0.14, 0.7, x, e - 1.3, z - 3.8, 'lamp');
    }
    for (const x of [-18, 0, 18]) for (const z of [-7, -21, -35]) light(x, 11, z, cool, 150);
    light(0, 9, 3, cool, 130);
    for (const x of [-26, 26]) {
      box(S, 0.8, 0.3, 0.5, x, 11.6, 0.4, 'lamp');
      light(x, 11.4, 1.6, warm, 90, 0.42);
    }
    // bancos y armarios al fondo
    for (let i = 0; i < 9; i++)
      box(S, 2.6, 1.0 + (i % 3) * 0.7, 0.9, -25 + i * 6, 0.6 + (i % 3) * 0.35, -d + 1.6, ['red', 'navy', 'galv', 'yellow'][i % 4], 0.9);
    // anejo de oficinas
    block(27, 9, 7.6, 2)(offset(S, w + 13.5, -14), (x, y, z, ...r) => light(x + w + 13.5, y, z - 14, ...r));
  };
  /** Vista desplazada de un Soup para reutilizar piezas dentro de otra. */
  const offset = (S, x, z) =>
    new Proxy(S, { get: (o, k) => (k === 'tri' ? (a, b, c, t, n) => o.tri(...[a, b, c].map(p => [p[0] + x, p[1], p[2] + z]), t, n) : o[k]) });

  // ---- edificio de oficinas: forjados, ventanas, peto y maquinaria en cubierta
  const block =
    (w, d, h, floors, wall = 'conc', seed = 1) =>
    (S, light) => {
      const q = rnd(seed + w);
      box(S, w, h, d, 0, h / 2, 0, wall, 0.92);
      box(S, w + 0.5, 0.55, d + 0.5, 0, h + 0.1, 0, 'galv', 0.8);
      const fh = h / floors,
        n = Math.floor((w - 1.5) / 2.6),
        m = Math.floor((d - 1.5) / 2.6);
      for (let f = 0; f < floors; f++) {
        const y0 = f * fh + fh * 0.32,
          y1 = f * fh + fh * 0.82;
        for (let i = 0; i < n; i++) {
          const x = (i - (n - 1) / 2) * 2.6;
          if (f === 0 && i === Math.floor(n / 2)) continue;
          for (const s of [1, -1]) {
            const t = q() > 0.45 ? 0.6 + q() * 0.7 : 0.03;
            s > 0
              ? paneZ(S, x - 0.85, x + 0.85, y0, y1, d / 2 + 0.03, 'win', t)
              : S.quad([x + 0.85, y0, -d / 2 - 0.03], [x - 0.85, y0, -d / 2 - 0.03], [x - 0.85, y1, -d / 2 - 0.03], [x + 0.85, y1, -d / 2 - 0.03], 'win', t);
          }
          box(S, 1.9, 0.1, 0.22, x, y0 - 0.06, d / 2 + 0.1, 'white', 0.8);
        }
        for (let i = 0; i < m; i++) {
          const z = (i - (m - 1) / 2) * 2.6;
          for (const s of [1, -1]) {
            const X = s * (w / 2 + 0.03),
              P = [
                [X, y0, z + s * 0.85],
                [X, y0, z - s * 0.85],
                [X, y1, z - s * 0.85],
                [X, y1, z + s * 0.85],
              ];
            S.quad(...P, 'win', q() > 0.5 ? 0.6 + q() * 0.6 : 0.03);
          }
        }
      }
      const dx = (Math.floor(n / 2) - (n - 1) / 2) * 2.6;
      paneZ(S, dx - 1, dx + 1, 0, 2.3, d / 2 + 0.05, 'win', 1.1);
      box(S, 3.2, 0.18, 1.8, dx, 2.65, d / 2 + 0.9, 'galv', 0.8);
      light(dx, 2.5, d / 2 + 1, warm, 14, 0.22);
      for (let i = 0; i < Math.ceil(w / 9); i++) {
        const x = (q() - 0.5) * (w - 4),
          z = (q() - 0.5) * (d - 3);
        box(S, 1.6 + q(), 1.1 + q() * 0.5, 1.4, x, h + 0.9, z, 'galv', 0.85);
        cylinder(S, x + 1.8, h + 0.8, z, 0.16, 0.9, 'galv', 0.7, 8);
      }
    };

  // ---- hangar de cubierta curva
  const arched = (w, d, h, doorOpen, num) => (S, light) => {
    const n = 18,
      e = h * 0.6,
      R = Array.from({ length: n + 1 }, (_, i) => {
        const t = (Math.PI * i) / n;
        return [(-Math.cos(t) * w) / 2, e + Math.sin(t) * h * 0.4];
      });
    const ring = (z, o = 0) => R.map(([x, y]) => [x * (1 + o), y + o * 8, z]);
    S.grid([ring(0.7, 0.012), ring(-d / 2, 0.012), ring(-d - 0.7, 0.012)], { center: [0, e, -d / 2], tag: 'roof', tint: 1.05 });
    S.grid([ring(0.7, 0.012), ring(0.7, -0.03)], { center: [0, e, -d], tag: 'galv', tint: 0.8 });
    for (const s of [-1, 1]) {
      const x = (s * w) / 2,
        q = [
          [x, 0, 0],
          [x, 0, -d],
          [x, e, -d],
          [x, e, 0],
        ];
      S.quad(...(s > 0 ? q : q.reverse()), 'grey', 0.9);
      for (let i = 0; i < 6; i++) box(S, 0.5, e, 0.5, x + s * 0.25, e / 2, -3 - (i * (d - 6)) / 5, 'conc', 0.9);
      box(S, 7, 4.2, d * 0.7, x + s * 3.5, 2.1, -d * 0.45, 'grey', 0.8);
      for (let i = 0; i < 6; i++) {
        const X = x + s * 7.03,
          z = -d * 0.2 - i * 4,
          P = [
            [X, 1.5, z + s * 0.9],
            [X, 1.5, z - s * 0.9],
            [X, 2.9, z - s * 0.9],
            [X, 2.9, z + s * 0.9],
          ];
        S.quad(...P, 'win', i % 3 ? 0.9 : 0.05);
      }
      paneZ(S, x + s * 2, x + s * 2 + 1.1, 0, 2.2, -d * 0.1 + 0.04, 'navy', 1.4);
    }
    // testero: tímpano, dintel con carril y hojas correderas con ventanas
    const top = e * 0.94,
      hw = w / 2 - 2.2;
    S.fan([[-w / 2, top, 0], [w / 2, top, 0], ...ring(0).slice().reverse()], 'grey', [0, 0, 1], 1.05);
    for (const s of [-1, 1]) paneZ(S, s < 0 ? -w / 2 : hw, s < 0 ? -hw : w / 2, 0, top, 0, 'grey');
    box(S, w + 1, 0.7, 1.1, 0, top + 0.2, 0.55, 'galv', 0.65);
    const N = 8,
      lw = (2 * hw) / N;
    for (let i = 0; i < N; i++) {
      const open = doorOpen && (i === 3 || i === 4);
      if (open) continue;
      const x = -hw + lw * (i + 0.5),
        z = i % 2 ? 0.35 : 0.65;
      box(S, lw + 0.15, top, 0.14, x, top / 2, z, 'sand', 0.86);
      for (let r = 0; r < 3; r++) {
        paneZ(
          S,
          x - lw / 2 + 0.35 + (r * (lw - 0.5)) / 3,
          x - lw / 2 + 0.15 + ((r + 1) * (lw - 0.5)) / 3,
          top * 0.66,
          top * 0.82,
          z + 0.09,
          'win',
          (i * 3 + r) % 4 ? 0.75 : 0.06,
        );
      }
      for (const y of [0.05, 0.36, 0.6, 0.9]) box(S, lw, 0.14, 0.06, x, top * y, z + 0.1, 'galv', 0.6);
      for (let r = 0; r < 4; r++) {
        // franjas de aviso al pie
        const a = x - lw / 2 + (r * lw) / 4;
        S.quad([a, 0.5, z + 0.12], [a + lw / 8, 0.5, z + 0.12], [a + lw / 5, 1.0, z + 0.12], [a + lw / 5 - lw / 8, 1.0, z + 0.12], 'yellow');
      }
    }
    if (doorOpen) {
      // interior visible por el hueco
      paneZ(S, -w / 2 + 1, w / 2 - 1, 0, top, -d + 1, 'inner', 0.8);
      const q = [
        [w / 2 - 0.5, 0, 0],
        [w / 2 - 0.5, top, 0],
        [w / 2 - 0.5, top, -d],
        [w / 2 - 0.5, 0, -d],
      ];
      S.quad(...q, 'inner', 0.7);
      S.quad(...q.map(([x, y, z]) => [-x, y, z]).reverse(), 'inner', 0.7);
      S.quad([-w / 2, top + 0.2, -d], [w / 2, top + 0.2, -d], [w / 2, top + 0.2, 0], [-w / 2, top + 0.2, 0], 'inner', 0.4);
      for (const x of [-8, 0, 8]) for (const z of [-8, -20, -32]) box(S, 1.6, 0.14, 0.7, x, top - 0.6, z, 'lamp');
      light(0, 7, -12, cool, 160);
      light(0, 7, -28, cool, 160);
      light(0, 6.5, 2.5, cool, 60);
    }
    for (const x of [-w * 0.34, 0, w * 0.34]) {
      box(S, 0.7, 0.28, 0.5, x, top + 0.95, 1.1, 'lamp');
      light(x, top + 0.8, 2, warm, 78, 0.42);
    }
    digits(S, String(num), 0, h * 0.82, 0.06, 0.62, 'navy');
    for (let i = 0; i < 4; i++) cylinder(S, 0, h + 0.7, -5 - (i * (d - 10)) / 3, 0.6, 1.0, 'galv', 0.8);
  };
  const GL = {
    0: '757575557',
    1: '262222227',
    2: '711744447',
    3: '711711117',
    4: '555711111',
    5: '744711117',
    6: '744755557',
    7: '711112222',
    8: '755755557',
    9: '755711117',
    A: '755755555',
    B: '655655556',
  };
  /** Rótulo de trazos gruesos, cara a +z; s: tamaño de celda. */
  const digits = (S, txt, x, y, z, s, tag) => {
    [...txt].forEach((ch, i) => {
      const g = GL[ch];
      if (!g) return;
      const ox = x + (i - (txt.length - 1) / 2) * s * 4;
      for (let r = 0; r < 9; r++)
        for (let c = 0; c < 3; c++)
          if ((+g[r] >> (2 - c)) & 1) paneZ(S, ox + (c - 1.5) * s, ox + (c - 0.5) * s, y + (4 - r) * s * 0.6, y + (5 - r) * s * 0.6, z, tag);
    });
  };

  // ---- torre de control
  const tower = (S, light) => {
    const oct = (r0, r1, h, y, tag, tint, n = 8) =>
      S.geom(new THREE.CylinderGeometry(r1, r0, h, n, 1).rotateY(Math.PI / n), tag, { pos: [0, y + h / 2, 0], tint });
    oct(4.0, 3.5, 27, 0, 'conc', 1);
    for (let f = 0; f < 7; f++)
      for (const x of [-0.75, 0.75]) paneZ(S, x - 0.42, x + 0.42, 3.4 + f * 3.3, 4.9 + f * 3.3, 3.75 - f * 0.05, 'win', f % 3 ? 1 : 0.1);
    for (let f = 1; f < 7; f++) oct(4.05 - f * 0.06, 4.05 - f * 0.06, 0.16, f * 3.9, 'galv', 0.7);
    oct(3.6, 6.0, 2.0, 27, 'conc', 0.95);
    oct(6.0, 6.0, 2.6, 29, 'white', 0.8);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      box(S, 2.8, 0.9, 0.08, Math.sin(a) * 5.58, 30.5, Math.cos(a) * 5.58, 'win', i % 3 ? 0.9 : 0.1, [0, a, 0]);
    }
    oct(7.4, 7.4, 0.3, 31.6, 'galv', 0.8); // pasarela
    for (const y of [32.45, 33.0])
      for (let i = 0; i < 16; i++) {
        const p = k => [Math.sin((k / 16) * 6.2832) * 7.2, y, Math.cos((k / 16) * 6.2832) * 7.2];
        bar(S, p(i), p(i + 1), 0.035, 'galv');
        if (y > 32.9) bar(S, [p(i)[0], 31.8, p(i)[2]], p(i), 0.035, 'galv');
      }
    oct(4.7, 5.9, 3.5, 31.9, 'cab', 1);
    for (let i = 0; i < 16; i++) {
      const a = ((i + 0.0) / 16) * 6.2832,
        k = i % 2 ? 0.93 : 1.005;
      bar(S, [Math.sin(a) * 4.7 * k, 31.9, Math.cos(a) * 4.7 * k], [Math.sin(a) * 5.9 * k, 35.4, Math.cos(a) * 5.9 * k], 0.07, 'white', 0.7);
    }
    oct(6.7, 6.7, 0.55, 35.4, 'white', 0.75);
    oct(2.6, 2.2, 1.3, 35.95, 'galv', 0.8);
    S.geom(new THREE.SphereGeometry(1.25, 16, 10), 'white', { pos: [-2.9, 37.2, 1.2] });
    for (const [x, z, h] of [
      [0, 0, 9],
      [2.6, 2.2, 5],
      [3.4, -1.6, 6.5],
      [-1.4, -3.2, 4.4],
    ])
      bar(S, [x, 36, z], [x, 36 + h, z], 0.05, 'steel');
    for (const y of [38.5, 40, 41.5]) bar(S, [-0.8, y, 0], [0.8, y, 0], 0.03, 'steel');
    light(0, 33.5, 0, [0.5, 0.9, 1], 16);
    DOTS.push([146, 45.2, -178, ...red, 0.5]);
    const L = (x, y, z, ...r) => light(x + 14, y, z + 1, ...r);
    block(30, 14, 8, 2, 'conc', 5)(offset(S, 14, 1), L);
  };

  // ---- marquesina plana de línea de vuelo, con luz bajo la cubierta
  const canopy = (S, light) => {
    const L = 96,
      D = 23,
      h = 7.4;
    box(S, D, 0.35, L, 0, h + 0.35, 0, 'grey', 0.9);
    box(S, D + 0.4, 0.8, 0.25, 0, h + 0.2, L / 2, 'white', 0.7);
    box(S, D + 0.4, 0.8, 0.25, 0, h + 0.2, -L / 2, 'white', 0.7);
    for (const s of [-1, 1]) box(S, 0.25, 0.8, L, (s * D) / 2, h + 0.2, 0, 'white', 0.7);
    for (let i = 0; i <= 5; i++) {
      const z = -L / 2 + 1 + (i * (L - 2)) / 5;
      for (const x of [-D / 2 + 1.5, D / 2 - 1.5]) {
        box(S, 0.42, h, 0.42, x, h / 2, z, 'white', 0.8);
        box(S, 0.8, 1.1, 0.8, x, 0.55, z, 'yellow', 0.8);
        if (i < 5) {
          const z2 = z + (L - 2) / 5;
          bar(S, [x, h - 0.1, z], [x, h - 0.1, z2], 0.13, 'white', 0.75);
          bar(S, [x, h - 1.2, z], [x, h - 1.2, z2], 0.09, 'white', 0.75);
          for (let k = 0; k < 6; k++)
            bar(S, [x, h - (k % 2 ? 1.2 : 0.1), z + ((z2 - z) * k) / 6], [x, h - (k % 2 ? 0.1 : 1.2), z + ((z2 - z) * (k + 1)) / 6], 0.045, 'white', 0.75);
        }
      }
      box(S, D - 1, 0.5, 0.3, 0, h - 0.1, z, 'white', 0.7);
      if (i < 5)
        for (const x of [-6, 5]) {
          box(S, 0.5, 0.1, 3.0, x, h, z + (L - 2) / 10, 'lamp');
          light(x, h - 0.4, z + (L - 2) / 10, cool, 40, 0.24);
        }
    }
    for (let i = 0; i < 9; i++) bar(S, [-D / 2 + 2 + i * 2.4, h + 0.12, -L / 2], [-D / 2 + 2 + i * 2.4, h + 0.12, L / 2], 0.07, 'white', 0.55);
  };

  // ---- refugio reforzado cubierto de tierra
  const has = (S, light) => {
    const n = 14,
      R = (w, h, z) =>
        Array.from({ length: n + 1 }, (_, i) => {
          const t = (Math.PI * i) / n;
          return [-Math.cos(t) * w, Math.pow(Math.sin(t), 0.8) * h, z];
        });
    S.grid([R(11.5, 8.6, 0.6), R(17, 9.6, -5), R(18, 9.6, -26), R(13, 5, -36), R(8, 0.2, -42)], { center: [0, 0, -15], tag: 'turf' });
    S.grid([R(11.5, 8.6, 0.6), R(9.6, 7.0, 0.6)], { center: [0, 3, -30], tag: 'conc' });
    S.grid([R(9.6, 7.0, 0.6), R(9.6, 7.0, -1.5)], { center: [0, 0, 0], tag: 'conc', inv: true, tint: 0.6 });
    S.fan(R(9.6, 7.0, -1.5), 'steel', [0, 0, 1], 0.55);
    light(0, 7.6, 1.6, warm, 40, 0.34);
  };

  // ---- depósito de agua, radar, combustible
  const water = S => {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.2832,
        p = (r, y) => [Math.sin(a) * r, y, Math.cos(a) * r],
        b = ((i + 1) / 6) * 6.2832;
      bar(S, p(6.4, 0), p(4.6, 25), 0.24, 'white', 0.8);
      for (const y of [8, 16]) {
        const r = 6.4 - (1.8 * y) / 25;
        bar(S, p(r, y), [Math.sin(b) * r, y, Math.cos(b) * r], 0.09, 'white', 0.8);
      }
    }
    cylinder(S, 0, 13, 0, 0.7, 26, 'white', 0.8);
    const m = 20,
      Y = [
        [4.0, 24],
        [5.7, 26],
        [6.2, 28.4],
        [5.9, 31],
        [4.4, 33.2],
        [2.2, 34.4],
        [0.05, 34.8],
      ];
    for (let r = 0; r < Y.length - 1; r++)
      for (let i = 0; i < m; i++) {
        const p = (k, [R, y]) => [Math.sin((k / m) * 6.2832) * R, y, Math.cos((k / m) * 6.2832) * R];
        S.quad(p(i, Y[r]), p(i + 1, Y[r]), p(i + 1, Y[r + 1]), p(i, Y[r + 1]), ((i >> 1) + r) & 1 ? 'orange' : 'white', 0.95);
      }
    DOTS.push([-196, 35.4, -196, ...red, 0.4]);
  };
  const radar = S => {
    for (const x of [-3, 3])
      for (const z of [-3, 3]) {
        bar(S, [x, 0, z], [x * 0.85, 13, z * 0.85], 0.16, 'galv');
        for (let k = 0; k < 4; k++) {
          bar(S, [x, k * 3.2, z], [-x, k * 3.2 + 3.2, z], 0.06, 'galv');
          bar(S, [x, k * 3.2, z], [x, k * 3.2 + 3.2, -z], 0.06, 'galv');
        }
      }
    box(S, 7.4, 0.4, 7.4, 0, 13.2, 0, 'galv');
    S.geom(new THREE.IcosahedronGeometry(5.0, 3), 'white', { pos: [0, 17.6, 0] });
  };
  const fuel = S => {
    for (const x of [-15, 0, 15]) {
      S.geom(cyl(6, 6, 8, 28), 'white', { pos: [x, 4, 0], tint: 0.85 });
      S.geom(cyl(0.3, 6.05, 0.9, 28), 'white', { pos: [x, 8.45, 0], tint: 0.8 });
      for (let k = 0; k < 9; k++)
        bar(
          S,
          [x + Math.sin(k * 0.17) * 6.2, k * 0.9, Math.cos(k * 0.17) * 6.2],
          [x + Math.sin(k * 0.17 + 0.17) * 6.2, k * 0.9 + 0.9, Math.cos(k * 0.17 + 0.17) * 6.2],
          0.05,
          'steel',
        );
    }
    for (const z of [-9, 9]) box(S, 48, 1.3, 0.4, 0, 0.65, z, 'conc');
    bar(S, [-24, 0.7, 7.4], [24, 0.7, 7.4], 0.16, 'yellow', 0.8);
  };

  // ---- arbolado
  const q = rnd(3);
  const tree = (x, z, h, tag = 'leaf') => {
    const n = tag === 'pine' ? 4 : 5;
    bar(W, [x, 0, z], [x, h * 0.6, z], h * 0.022, 'bark');
    for (let i = 0; i < n; i++) {
      const pine = tag === 'pine',
        k = i / (n - 1),
        g = new THREE.IcosahedronGeometry(1, 1),
        p = g.attributes.position,
        r = pine ? h * (0.2 - 0.14 * k) : h * (0.19 + 0.1 * q()),
        a = q() * 6.28,
        cx = pine ? x : x + Math.cos(a) * h * 0.16,
        cz = pine ? z : z + Math.sin(a) * h * 0.16,
        cy = pine ? h * (0.34 + 0.55 * k) : h * (0.5 + 0.3 * q());
      for (let j = 0; j < p.count; j++) {
        const X = p.getX(j),
          Y = p.getY(j),
          Z = p.getZ(j),
          b = 1 + 0.24 * Math.sin(X * 7.1 + a * 9) * Math.sin(Y * 6.3 + i) + 0.16 * Math.sin(Z * 9.7 + a * 5);
        p.setXYZ(j, X * b, Y * b, Z * b);
      }
      W.geom(g, tag, { pos: [cx, cy, cz], scl: [r, r * (pine ? 1.25 : 0.82), r], tint: 0.75 + 0.5 * q() });
    }
  };
  /** Cortina de árboles: silueta de copas sucesivas, cada una con su altura, anchura y tono. */
  const grove = (a, b, h, seed, tag = 'leaf') => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]),
      Q = rnd(seed),
      pine = tag === 'pine',
      M = pine ? 5 : 8;
    for (let u = 0; u < L;) {
      const wd = pine ? 3 + 2.4 * Q() : 5 + 6 * Q(),
        clump = 0.74 + 0.16 * Math.sin(u * 0.045 + seed) + 0.1 * Math.sin(u * 0.13),
        H = h * clump * (0.74 + 0.42 * Q()),
        [x, z] = V(a, b, u / L),
        dx = (b[0] - a[0]) / L,
        dz = (b[1] - a[1]) / L,
        off = (Q() - 0.5) * 7,
        t = 0.62 + 0.62 * Q();
      let P = null;
      for (let i = 0; i <= M; i++) {
        const k = (i / M) * 2 - 1,
          y = pine
            ? H * (1 - Math.pow(Math.abs(k), 0.8) * 0.8) * (0.93 + 0.14 * Q())
            : H * (0.42 + 0.58 * Math.pow(Math.max(0, 1 - k * k), 0.5)) * (0.9 + 0.2 * Q()),
          e = (k * wd) / 1.3,
          bulge = (1 - k * k) * 1.6,
          X = x + dx * e - dz * (off + bulge),
          Z = z + dz * e + dx * (off + bulge),
          R = [
            [X, 0, Z],
            [X, y * 0.5, Z],
            [X, y, Z],
          ];
        if (P) {
          W.quad(P[0], R[0], R[1], P[1], tag, t * 0.6);
          W.quad(P[1], R[1], R[2], P[2], tag, t);
        }
        P = R;
      }
      u += wd * (pine ? 0.55 : 0.62);
    }
  };

  // ==== implantación ====
  // este: hilera de refugios de lona, boca hacia los aviones
  [-46, -23, 0, 23, 46].forEach((z, i) => {
    put(shelter(i + 2), 122, z);
    if (i !== 3) put(fighter(i % 2 ? 1 : 2, i === 1), 121 + (i % 2), z, 0);
  });
  put(shelter(9), 122, -112);
  put(block(16, 40, 4.6, 1, 'sand', 7), 158, 6);
  put(block(14, 26, 8, 2, 'brick', 8), 162, -44);
  // norte: hangares, oficinas y torre
  put(arched(46, 40, 16, false, 1), -160, -142);
  put(arched(46, 40, 16, true, 2), -98, -142);
  put(arched(46, 40, 16, false, 3), -36, -142);
  put(bigHangar, 44, -138);
  put(fighter(2, true), -98, -158, -Math.PI / 2);
  put(fighter(2), 32, -156, -Math.PI / 2);
  put(fighter(1), 56, -160, -Math.PI / 2 + 0.1);
  put(tower, 146, -178);
  put(block(34, 16, 11, 3, 'brick', 2), 196, -152, -0.08);
  put(block(22, 14, 7.6, 2, 'conc', 3), -212, -146, 0.05);
  put(block(26, 12, 5, 1, 'sand', 4), 214, -96, -0.5);
  put(water, -196, -196);
  put(radar, 236, -196);
  put(fuel, -236, -92, Math.PI / 2 - 0.2);
  // oeste: marquesina con dos cazas
  put(canopy, -136, -4, 0);
  for (const [z, t] of [
    [-32, 2],
    [-13, 1],
    [25, 2],
  ])
    put(fighter(t, z === -13), -135, z, Math.PI);
  put(block(12, 44, 5, 1, 'sand', 6), -168, -6);
  // sur, al otro lado de la pista de vuelo: refugios reforzados
  for (const [x, a] of [
    [-120, 0.12],
    [-58, 0],
    [64, 0],
    [128, -0.12],
  ])
    put(has, x, 186, Math.PI + a);
  // vehículos
  const cars = ['white', 'navy', 'galv', 'red', 'dark', 'olive'];
  for (let i = 0; i < 26; i++) if (q() > 0.22) put(car(cars[Math.floor(q() * 6)], 0.5 + q() * 0.6), 178 + (i % 13) * 2.9, -128 - (i > 12 ? 9 : 0), Math.PI / 2);
  put(tanker, 88, -47, 0.05);
  put(tanker, -112, 52, 1.4);
  put(fire, 104, -127, -0.6);
  put(fire, 111, -124, -0.6);
  put(pickup('white', 0.9), 96, 24, 1.3);
  put(pickup('navy', 2), -20, -128, 0.2);
  put(pickup('olive', 1.3), -108, -30, -1.2);
  put(pickup('white', 0.8), 84, -122, 2.6);
  // señales de rodaje iluminadas, manga de viento, PAPI y antena del localizador
  const sign = (txt, x, z, a) =>
    put(
      S => {
        const w = 0.9 + txt.length * 0.75;
        box(S, w, 1.0, 0.2, 0, 0.85, 0, 'sign');
        for (const s of [-1, 1]) box(S, 0.08, 0.4, 0.1, (s * w) / 3, 0.2, 0, 'dark');
        digits(S, txt, 0, 0.75, 0.12, 0.155, 'dark');
      },
      x,
      z,
      a,
    );
  sign('A', -40, -94.6, 0);
  sign('B2', 80, -94.8, 0);
  sign('A1', -82, 64.6, Math.PI);
  sign('B', 87, 64.8, Math.PI);
  sign('27', -80.5, 101, Math.PI);
  put(
    S => {
      bar(S, [0, 0, 0], [0, 7, 0], 0.06, 'white');
      const n = 5;
      for (let i = 0; i < n; i++)
        S.geom(cyl(0.42 - i * 0.055, 0.42 - (i + 1) * 0.055, 0.75, 12, true).rotateZ(Math.PI / 2), i % 2 ? 'white' : 'orange', {
          pos: [0.45 + i * 0.73, 6.7 - i * 0.12, 0],
          rot: [0, 0, -0.16],
        });
    },
    40,
    92,
  );
  for (let i = 0; i < 4; i++) {
    put(S => box(S, 0.9, 0.5, 0.7, 0, 0.5, 0, 'orange'), -150, 88 + i * 4.5);
    DOTS.push([-149.4, 0.55, 88 + i * 4.5, ...(i < 2 ? [2.4, 2.3, 2.1] : [2.4, 0.2, 0.1]), 0.3]);
  }
  for (let i = 0; i < 12; i++)
    put(
      S => {
        bar(S, [0, 0, 0], [0, 2.4, 0], 0.05, 'orange');
        bar(S, [-0.9, 2.3, 0], [0.9, 2.3, 0], 0.05, 'orange');
      },
      262,
      117 + i * 2.4,
    );
  // casetas y vallado del perímetro
  put(block(6, 4, 3, 1, 'sand', 11), -40, 96, Math.PI);
  for (let i = 0; i < 120; i++) {
    const x = -300 + i * 5;
    bar(W, [x, 0, 222], [x, 2.6, 222], 0.04, 'galv');
    for (const y of [0.9, 1.7, 2.5]) bar(W, [x, y, 222], [x + 5, y, 222], 0.018, 'galv');
  }
  // arbolado: cortinas lejanas en tres planos y ejemplares sueltos
  grove([-370, -232], [-60, -238], 11, 1);
  grove([-60, -244], [370, -226], 12, 2);
  grove([-360, -262], [360, -262], 17, 3, 'pine');
  grove([-360, 246], [360, 240], 12, 4);
  grove([-360, 272], [360, 268], 18, 5, 'pine');
  grove([-290, -230], [-318, 240], 13, 6);
  grove([318, 240], [300, -226], 13, 7);
  grove([345, 240], [335, -226], 18, 8, 'pine');
  for (let i = 0; i < 46; i++) {
    const s = i % 3,
      x = s === 0 ? -300 + q() * 90 : s === 1 ? 180 + q() * 110 : -260 + q() * 520,
      z = s === 2 ? 232 + q() * 8 : -215 + q() * 380;
    if (s !== 2 && z > 80 && z < 175) continue;
    if (s === 1 && x < 240 && z < -70) continue;
    if (s === 0 && x > -255 && z < -60) continue;
    tree(x, z, 8 + q() * 7, i % 4 === 0 ? 'pine' : 'leaf');
  }
  for (const [x, z] of [
    [172, -166],
    [178, -140],
    [224, -138],
    [232, -160],
    [-186, -138],
    [-196, -160],
    [180, 28],
    [184, -20],
    [-184, -34],
    [-188, 20],
    [-182, 34],
  ])
    tree(x, z, 7 + q() * 4);
  // matas de hierba en los bordes que la cámara puede alcanzar
  for (let i = 0; i < 7600; i++) {
    const S = i < 5400,
      x = (q() - 0.5) * 190,
      z = S ? 63.6 + Math.pow(q(), 1.7) * 15 : -95.6 - Math.pow(q(), 1.5) * 12,
      h = 0.07 + 0.2 * q() * q(),
      a = q() * 6.28;
    if (S ? (x > -112 && x < -82) || (x > 88 && x < 118) : (x > -72 && x < -42) || (x > 48 && x < 78)) continue;
    for (let k = 0; k < 2; k++) {
      const c = Math.cos(a + k * 1.9) * 0.05,
        s = Math.sin(a + k * 1.9) * 0.05;
      W.tri([x - c, 0, z - s], [x + c, 0, z + s], [x + s * 2 + (q() - 0.5) * 0.1, h, z + (q() - 0.5) * 0.12], 'turf', 0.85 + 0.75 * q());
    }
  }
  // torres de iluminación
  for (const [x, z] of MASTS) {
    const s = -Math.sign(z);
    W.geom(cyl(0.16, 0.42, 26, 12), 'galv', { pos: [x, 13, z], tint: 0.9 });
    W.geom(cyl(0.95, 1.05, 0.8, 16), 'conc', { pos: [x, 0.4, z] });
    for (let k = 0; k < 4; k++) box(W, 0.08, 1.0, 0.5, x + Math.cos(k * 1.571 + 0.78) * 1.5, 0.5, z + Math.sin(k * 1.571 + 0.78) * 1.5, 'yellow', 0.9);
    box(W, 0.5, 1.2, 0.34, x, 1.7, z + s * 0.5, 'galv', 0.8);
    box(W, 5.4, 0.14, 1.3, x, 26, z, 'galv', 0.7);
    for (const y of [26.5, 27.0]) bar(W, [x - 2.7, y, z - s * 0.6], [x + 2.7, y, z - s * 0.6], 0.025, 'galv');
    for (let i = 0; i < 24; i++) bar(W, [x - 0.2, 1.4 + i, z - s * 0.42], [x + 0.2, 1.4 + i, z - s * 0.42], 0.015, 'galv');
    for (const o of [-0.2, 0.2]) bar(W, [x + o, 1.2, z - s * 0.44], [x + o, 26, z - s * 0.3], 0.018, 'galv');
    for (let i = 0; i < 5; i++) box(W, 0.86, 0.6, 0.3, x - 2.05 + i * 1.02, 26.55, z + s * 0.62, 'dark', 1.4, [s * 0.62, 0, 0]);
    DOTS.push([x, 27.2, z, ...red, 0.22]);
  }
  // balizas de borde: capuchón y vástago reales en las cercanas
  for (let x = -90; x <= 90; x += 15)
    for (const z of [-59.4, -90.6, 62.4]) {
      cylinder(W, x, 0.16, z, 0.03, 0.32, 'yellow', 0.8, 6);
      cylinder(W, x, 0.37, z, 0.065, 0.13, 'navy', 3, 8);
      cylinder(W, x, 0.015, z, 0.14, 0.03, 'galv', 0.8, 8);
    }
  return { soup: W, lamps: LAMP, dots: DOTS };
}

/** Focos de las torres: superficies emisoras. */
export const floodlights = () => {
  const S = new Soup();
  for (const [x, z] of MASTS)
    for (let i = 0; i < 5; i++)
      S.geom(new THREE.PlaneGeometry(0.76, 0.5), 'x', { pos: [x - 2.05 + i * 1.02, 26.46, z - Math.sign(z) * 0.79], rot: [-Math.sign(z) * 0.62, 0, 0] });
  return S;
};

/** Balizamiento: rodaje azul y verde, pista de vuelo, umbral y luces lejanas. [x, y, z, r, g, b, tamaño] */
export function beacons(dots) {
  const L = [...dots],
    add = (x, y, z, c, s) => L.push([x, y, z, ...c, s]),
    blue = [0.1, 0.28, 2.6],
    green = [0.12, 1.7, 0.5],
    white = [2.3, 2.05, 1.6],
    red = [2.6, 0.12, 0.06];
  for (let x = -270; x <= 270; x += 15) {
    if (Math.abs(x + 57) > 14 && Math.abs(x - 63) > 14) add(x, 0.37, -90.6, blue, 0.16);
    if (Math.abs(x) <= 150) add(x, 0.37, 62.4, blue, 0.16);
    add(x, 0.37, -59.4, blue, 0.16);
    if (Math.abs(x) % 30 === 0) add(x, 0.05, -75, green, 0.1);
  }
  for (const x of [-111, -83, 89, 117]) for (let z = 68; z < 105; z += 9) add(x, 0.37, z, blue, 0.16);
  for (const x of [-71, -43, 49, 77]) for (let z = -97; z > -116; z -= 9) add(x, 0.37, z, blue, 0.16);
  for (let x = -280; x <= 280; x += 20) for (const z of [108, 152]) add(x, 0.4, z, white, 0.2);
  for (let i = 0; i < 15; i++) add(-240, 0.1, 110 + i * 2.86, green, 0.2);
  for (let i = 0; i < 6; i++) for (let k = -2; k <= 2; k++) add(-262 - i * 16, 1.4, 130 + k * 1.6, white, 0.24);
  for (let i = 0; i < 44; i++) {
    const a = (i * 0.61803) % 1,
      s = i % 2 ? 1 : -1;
    add(-330 + 660 * a, 3 + 7 * ((i * 0.4142) % 1), s * (285 + 40 * ((i * 0.7321) % 1)), i % 7 ? [2.4, 1.45, 0.6] : [2, 2.1, 2.3], 0.34);
  }
  add(236, 23, -196, red, 0.3);
  const g = new THREE.BufferGeometry(),
    set = (n, f, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(L.flatMap(f), k));
  set('position', v => v.slice(0, 3), 3);
  set('c', v => v.slice(3, 6), 3);
  set('s', v => [v[6]], 1);
  return g;
}
