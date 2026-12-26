// Equipo de tierra y obra del hangar: tractor de remolque, grupo de energía, escalera, carro de misiles, puente grúa, tuberías, conductos y calzos.
import { Soup, rbox, cyl, rod, hose, plate, lathe } from './geo.js';
import { wheel } from './common.js';

const at = (S, D, x, z, a = 0) => {
  const c = Math.cos(a),
    s = Math.sin(a);
  D.map((X, Y, Z) => [x + X * c + Z * s, Y, z - X * s + Z * c]);
  S.add(D);
};
const flat = (S, pts, w, tag, z = 0, tint = null, b = 0.012) => S.geom(plate(pts, w, b), tag, { pos: [0, 0, z], tint });
const tyre = (S, x, y, z, r, w, tag = 'lgrey') => {
  const o = z > 0 ? 1 : -1,
    W = new Soup();
  wheel(W, [0, 0, 0], r, w, tag);
  if (o < 0) W.map((a, b, c) => [a, b, -c]).flip();
  W.map((a, b, c) => [a + x, b + y, c + z]);
  S.add(W);
};

function tractor(S, x, z, a) {
  // tractor de baja altura tipo MB-2/A/S32
  const D = new Soup(),
    y = 'yellow';
  flat(
    D,
    [
      [-1.75, 0.3],
      [1.7, 0.3],
      [1.78, 0.42],
      [1.78, 0.8],
      [1.62, 0.92],
      [0.35, 0.95],
      [0.25, 0.62],
      [-0.55, 0.62],
      [-0.62, 0.98],
      [-1.62, 0.94],
      [-1.78, 0.8],
      [-1.78, 0.42],
    ],
    1.36,
    y,
    0,
    0.8,
    0.03,
  );
  for (const s of [-1, 1]) {
    for (const q of [-1.12, 1.12]) {
      D.geom(cyl(0.44, 0.44, 0.02, 40), 'black', { pos: [q, 0.42, s * 0.684], rot: [Math.PI / 2, 0, 0] });
      tyre(D, q, 0.36, s * 0.6, 0.36, 0.24);
    }
    D.geom(rbox(3.2, 0.05, 0.06, 0.012), 'dark', { pos: [0, 0.3, s * 0.7] });
    rod(D, [0.3, 0.95, s * 0.55], [0.3, 1.35, s * 0.55], 0.018, 'dark', 8);
    for (let i = 0; i < 12; i++)
      D.geom(
        plate(
          [
            [0, 0],
            [0.07, 0],
            [0.13, 0.1],
            [0.06, 0.1],
          ],
          0.004,
        ),
        i % 2 ? 'black' : y,
        { pos: [-1.6 + i * 0.27, 0.815, s * 0.682] },
      );
  }
  rod(D, [0.3, 1.35, -0.55], [0.3, 1.35, 0.55], 0.018, 'dark', 8);
  D.geom(rbox(0.5, 0.14, 0.46, 0.04, 2), 'leather', { pos: [-0.18, 0.72, 0.3] });
  D.geom(rbox(0.1, 0.5, 0.46, 0.04, 2), 'leather', { pos: [-0.45, 1.0, 0.3], rot: [0, 0, 0.12] });
  D.geom(rbox(0.5, 0.14, 0.46, 0.04, 2), 'leather', { pos: [-0.18, 0.72, -0.3] });
  D.geom(rbox(0.1, 0.5, 0.46, 0.04, 2), 'leather', { pos: [-0.45, 1.0, -0.3], rot: [0, 0, 0.12] });
  D.geom(rbox(0.16, 0.3, 1.2, 0.03, 2), 'dark', { pos: [0.36, 0.98, 0], rot: [0, 0, 0.25] });
  rod(D, [0.3, 1.02, 0.3], [0.14, 1.14, 0.3], 0.018, 'dark', 8);
  {
    const T = lathe(
      [
        [0.15, -0.012],
        [0.165, 0],
        [0.15, 0.012],
      ],
      32,
    );
    D.geom(T, 'black', { pos: [0.13, 1.15, 0.3], rot: [0, 0, 0.95] });
  }
  for (const s of [-1, 1]) {
    D.geom(cyl(0.075, 0.085, 0.05, 24), 'alu', { pos: [1.8, 0.68, s * 0.48], rot: [0, 0, Math.PI / 2] });
    D.geom(cyl(0.066, 0.066, 0.012, 24), 'lamp', { pos: [1.83, 0.68, s * 0.48], rot: [0, 0, Math.PI / 2], tint: 0.35 });
    D.geom(rbox(0.02, 0.06, 0.14, 0.006), 'red', { pos: [-1.79, 0.7, s * 0.52] });
  }
  for (let i = 0; i < 9; i++) D.geom(rbox(0.012, 0.022, 0.74, 0.004), 'black', { pos: [1.785, 0.5 + i * 0.036, 0] });
  for (let i = 0; i < 8; i++) D.geom(rbox(0.6, 0.004, 0.018, 0.002), 'black', { pos: [1.05, 0.952, -0.35 + i * 0.1] });
  rod(D, [-1.78, 0.46, 0], [-1.98, 0.46, 0], 0.04, 'steel', 14, 0.5);
  D.geom(rbox(0.09, 0.16, 0.12, 0.012), 'steel', { pos: [-1.98, 0.46, 0], tint: 0.45 });
  D.geom(cyl(0.05, 0.06, 0.09, 18), 'orange', { pos: [-0.85, 1.03, 0] });
  D.geom(cyl(0.02, 0.02, 0.1, 8), 'dark', { pos: [-0.85, 0.97, 0] });
  at(S, D, x, z, a);
}
function towbar(S, x, z, a) {
  const D = new Soup();
  rod(D, [-2.1, 0.3, 0], [2.0, 0.3, 0], 0.045, 'yellow', 16, 0.85);
  for (const s of [-1, 1]) {
    rod(D, [1.6, 0.3, 0], [2.35, 0.31, s * 0.2], 0.028, 'yellow', 10, 0.85);
    D.geom(rbox(0.13, 0.07, 0.035, 0.01), 'steel', { pos: [2.38, 0.31, s * 0.2], tint: 0.6 });
    tyre(D, 0.3, 0.13, s * 0.27, 0.13, 0.07, 'dark');
  }
  rod(D, [0.3, 0.13, -0.27], [0.3, 0.13, 0.27], 0.018, 'steel', 8);
  rod(D, [0.3, 0.13, 0], [0.3, 0.28, 0], 0.02, 'steel', 8);
  {
    const T = lathe(
      [
        [0.045, -0.014],
        [0.075, 0],
        [0.045, 0.014],
      ],
      20,
    );
    D.geom(T, 'steel', { pos: [-2.16, 0.3, 0], tint: 0.7 });
  }
  for (let i = 0; i < 4; i++) D.geom(cyl(0.047, 0.047, 0.1, 16), 'red', { pos: [-1.5 + i * 0.8, 0.3, 0], rot: [0, 0, Math.PI / 2] });
  at(S, D, x, z, a);
}
function gpu(S, x, z, a) {
  // grupo de energía 115 V/400 Hz con mangueras
  const D = new Soup();
  D.geom(rbox(2.1, 0.95, 1.14, 0.05, 2), 'olive', { pos: [0, 0.88, 0], tint: 1.25 });
  D.geom(rbox(2.2, 0.09, 1.2, 0.02), 'dark', { pos: [0, 0.37, 0] });
  D.geom(rbox(2.06, 0.03, 1.1, 0.01), 'olive', { pos: [0, 1.37, 0], tint: 1.05 });
  for (const s of [-1, 1]) for (const q of [-0.72, 0.72]) tyre(D, q, 0.25, s * 0.5, 0.25, 0.15, 'grey');
  for (const s of [-1, 1]) {
    for (let i = 0; i < 12; i++) D.geom(rbox(0.62, 0.014, 0.012, 0.003), 'black', { pos: [0.55, 0.58 + i * 0.047, s * 0.574], rot: [s * 0.5, 0, 0] });
    D.geom(rbox(0.74, 0.62, 0.006, 0.003), 'olive', { pos: [-0.45, 0.87, s * 0.572], tint: 1.12 });
    for (const q of [-0.16, -0.74]) D.geom(rbox(0.03, 0.08, 0.02, 0.004), 'steel', { pos: [q, 0.87, s * 0.58], tint: 0.7 });
    D.geom(rbox(0.3, 0.11, 0.004, 0.002), 'yellow', { pos: [-0.45, 1.1, s * 0.577] });
  }
  D.geom(rbox(0.03, 0.46, 0.62, 0.01), 'dark', { pos: [-1.055, 0.98, -0.1] });
  for (let i = 0; i < 3; i++) {
    D.geom(cyl(0.052, 0.052, 0.02, 24), 'steel', { pos: [-1.075, 1.1, -0.28 + i * 0.15], rot: [0, 0, Math.PI / 2], tint: 0.8 });
    D.geom(cyl(0.044, 0.044, 0.022, 24), 'mwhite', { pos: [-1.077, 1.1, -0.28 + i * 0.15], rot: [0, 0, Math.PI / 2] });
    D.geom(cyl(0.014, 0.014, 0.02, 12), ['green', 'red', 'yellow'][i], { pos: [-1.08, 0.96, -0.28 + i * 0.1], rot: [0, 0, Math.PI / 2] });
  }
  rod(D, [0.75, 1.38, 0.3], [0.75, 1.62, 0.3], 0.035, 'burnt', 14);
  rod(D, [0.75, 1.62, 0.3], [0.86, 1.7, 0.3], 0.035, 'burnt', 14);
  for (const q of [-0.8, 0.8]) {
    const T = lathe(
      [
        [0.022, -0.006],
        [0.036, 0],
        [0.022, 0.006],
      ],
      16,
    );
    D.geom(T, 'steel', { pos: [q, 1.42, 0], rot: [Math.PI / 2, 0, 0] });
  }
  rod(D, [-1.1, 0.38, 0], [-1.85, 0.2, 0], 0.022, 'yellow', 10);
  hose(
    D,
    [
      [-1.06, 0.7, 0.3],
      [-1.4, 0.4, 0.42],
      [-1.75, 0.04, 0.8],
      [-2.1, 0.032, 1.5],
      [-1.5, 0.032, 2.1],
      [-0.6, 0.032, 1.8],
      [-0.2, 0.032, 2.5],
      [0.6, 0.032, 3.0],
    ],
    0.032,
    'black',
    90,
    10,
  );
  hose(
    D,
    [
      [-1.06, 0.7, 0.2],
      [-1.35, 0.4, 0.3],
      [-1.6, 0.04, 0.9],
      [-1.7, 0.028, 1.7],
      [-1.0, 0.028, 1.75],
      [-0.1, 0.028, 1.4],
    ],
    0.02,
    'yellow',
    70,
    8,
    0.6,
  );
  D.geom(rbox(0.24, 0.1, 0.12, 0.02), 'dark', { pos: [0.72, 0.05, 3.05], rot: [0, -0.4, 0] });
  at(S, D, x, z, a);
}
function ladder(S, x, z, a, k = 1) {
  const D = new Soup(),
    t = 'yellow';
  const f = u => [-0.9 + 1.25 * u, 0.12 + 2.05 * u];
  for (const s of [-1, 1]) {
    const Z = s * 0.3;
    rod(D, [...f(0), Z], [...f(1), Z], 0.026, t, 12, 0.85);
    rod(D, [f(1)[0], f(1)[1], Z], [1.15, 2.17, Z], 0.026, t, 12, 0.85);
    rod(D, [1.1, 2.17, Z], [1.1, 0.12, Z], 0.024, t, 12, 0.85);
    rod(D, [-0.9, 0.12, Z], [1.2, 0.12, Z], 0.024, t, 12, 0.85);
    rod(D, [0.1, 1.76, Z], [1.1, 0.3, Z], 0.014, 'steel', 8);
    rod(D, [f(0.1)[0] - 0.22, f(0.1)[1] + 0.75, Z], [f(1)[0] - 0.05, 3.05, Z], 0.017, t, 10, 0.85);
    rod(D, [f(1)[0] - 0.05, 3.05, Z], [1.12, 3.05, Z], 0.017, t, 10, 0.85);
    rod(D, [1.12, 3.05, Z], [1.12, 2.17, Z], 0.017, t, 10, 0.85);
    rod(D, [f(1)[0] - 0.05, 3.05, Z], [f(1)[0], 2.17, Z], 0.017, t, 10, 0.85);
    for (const q of [-0.85, 1.12]) tyre(D, q, 0.08, s * 0.34, 0.08, 0.04, 'dark');
  }
  for (let i = 1; i < 8; i++) {
    const p = f(i / 8);
    D.geom(rbox(0.17, 0.022, 0.58, 0.004), 'alu', { pos: [p[0], p[1], 0], tint: 0.7 });
    for (let k = 0; k < 4; k++) D.geom(rbox(0.008, 0.004, 0.56, 0.001), 'dark', { pos: [p[0] - 0.06 + k * 0.04, p[1] + 0.013, 0] });
  }
  D.geom(rbox(0.8, 0.03, 0.6, 0.006), 'alu', { pos: [0.75, 2.17, 0], tint: 0.7 });
  for (const s of [-1, 1])
    hose(
      D,
      [
        [1.16, 2.02, s * 0.3],
        [1.2, 2.1, s * 0.3],
        [1.2, 2.18, s * 0.3],
      ],
      0.03,
      'black',
      8,
      10,
    );
  if (k !== 1) D.map((a, b, c) => [a, b > 0.16 ? 0.16 + (b - 0.16) * k : b, c]);
  at(S, D, x, z, a);
}
function crane(S) {
  // puente grúa birraíl
  const x = 24;
  for (const o of [-0.55, 0.55]) {
    S.geom(rbox(0.34, 0.72, 62, 0.02), 'yellow', { pos: [x + o, 10.6, 0], tint: 0.7 });
    for (const d of [-0.37, 0.37]) S.geom(rbox(0.46, 0.03, 62, 0.01), 'yellow', { pos: [x + o, 10.6 + d, 0], tint: 0.62 });
  }
  for (const s of [-1, 1]) {
    S.geom(rbox(3.4, 0.5, 0.4, 0.03), 'yellow', { pos: [x, 10.15, s * 30.9], tint: 0.6 });
    S.geom(rbox(84, 0.42, 0.24, 0.02), 'steel', { pos: [0, 9.7, s * 31.0], tint: 0.32 });
    for (let i = 0; i < 7; i++) S.geom(rbox(0.5, 0.5, 0.7, 0.04), 'steel', { pos: [i * 13 - 39, 9.35, s * 31.2], tint: 0.3 });
  }
  S.geom(rbox(1.7, 0.42, 1.3, 0.05, 2), 'grey', { pos: [x, 11.2, -9] });
  rod(S, [x, 11.05, -9.45], [x, 11.05, -8.55], 0.24, 'dark', 24, 3);
  for (const s of [-1, 1]) rod(S, [x + s * 0.07, 11, -9], [x + s * 0.07, 7.2, -9], 0.009, 'steel', 6);
  S.geom(rbox(0.24, 0.42, 0.14, 0.03, 2), 'yellow', { pos: [x, 7.05, -9], tint: 0.8 });
  hose(
    S,
    [
      [x, 6.85, -9],
      [x, 6.72, -9],
      [x + 0.1, 6.6, -9],
      [x + 0.02, 6.48, -9],
      [x - 0.1, 6.56, -9],
    ],
    0.026,
    'steel',
    24,
    10,
  );
  hose(
    S,
    [
      [x + 0.8, 10.9, -8.6],
      [x + 0.9, 6, -8.4],
      [x + 0.9, 1.6, -8.4],
    ],
    0.014,
    'black',
    40,
    6,
  );
  S.geom(rbox(0.09, 0.34, 0.07, 0.015), 'orange', { pos: [x + 0.9, 1.45, -8.4] });
}
function services(S) {
  // conductos, tuberías, bandejas, cuadros
  for (const s of [-1, 1]) {
    const z = s * 29.6;
    rod(S, [-41, 11.9, z], [41, 11.9, z], 0.42, 'alu', 28, 0.55);
    for (let i = 0; i < 28; i++) S.geom(cyl(0.44, 0.44, 0.03, 28), 'alu', { pos: [-40 + i * 3, 11.9, z], rot: [0, 0, Math.PI / 2], tint: 0.42 });
    for (let i = 0; i < 9; i++) {
      rod(S, [-36 + i * 9, 11.55, z], [-36 + i * 9, 11.2, z - s * 0.3], 0.19, 'alu', 18, 0.5);
    }
    for (const [k, c] of [
      [0, 'red'],
      [1, 'grey'],
      [2, 'steel'],
    ])
      rod(S, [-41, 3.15 + k * 0.19, s * 31.62], [41, 3.15 + k * 0.19, s * 31.62], 0.05 - k * 0.008, c, 10, k ? 0.7 : 0.8);
    for (let i = 0; i < 28; i++) S.geom(rbox(0.05, 0.62, 0.12, 0.01), 'steel', { pos: [-40.5 + i * 3, 3.34, s * 31.72], tint: 0.4 });
    for (const [x, w] of [
      [-20, 1.6],
      [-7, 0.8],
      [6, 1.2],
      [21, 1.6],
    ]) {
      S.geom(rbox(w, 1.9, 0.38, 0.02), 'lgrey', { pos: [x, 1.15, s * 31.6], tint: 0.8 });
      S.geom(rbox(0.012, 1.8, 0.39, 0.002), 'black', { pos: [x, 1.15, s * 31.605] });
      S.geom(rbox(0.24, 0.2, 0.39, 0.004), 'yellow', { pos: [x - w * 0.25, 1.75, s * 31.605] });
      rod(S, [x, 2.1, s * 31.62], [x, 3.1, s * 31.62], 0.035, 'steel', 10, 0.6);
      for (let i = 0; i < 4; i++)
        S.geom(cyl(0.018, 0.018, 0.4, 12), ['green', 'red', 'yellow', 'lgrey'][i], { pos: [x + 0.1 + i * 0.07, 1.5, s * 31.6], rot: [Math.PI / 2, 0, 0] });
    }
  }
}
function cone(S, x, z) {
  S.geom(rbox(0.3, 0.03, 0.3, 0.01), 'black', { pos: [x, 0.016, z] });
  S.geom(
    lathe(
      [
        [0.112, 0.03],
        [0.075, 0.3],
        [0.06, 0.42],
        [0.03, 0.62],
        [0.001, 0.63],
      ],
      28,
    ),
    'orange',
    { pos: [x, 0, z], tint: 0.9 },
  );
  S.geom(
    lathe(
      [
        [0.0885, 0.215],
        [0.0745, 0.315],
      ],
      28,
    ),
    'mwhite',
    { pos: [x, 0, z] },
  );
  S.geom(
    lathe(
      [
        [0.0575, 0.445],
        [0.0465, 0.515],
      ],
      28,
    ),
    'mwhite',
    { pos: [x, 0, z] },
  );
}
/** Carro de armamento: devuelve posiciones de cuna para apoyar misiles reales. */
export const RACK = {
  x: -13.0,
  z: 19.0,
  a: 0.3,
  cradles: [
    [-0.3, 0.92],
    [0.0, 0.92],
    [0.3, 0.92],
  ],
};
function trolley(S) {
  const D = new Soup();
  for (const s of [-1, 1]) {
    rod(D, [-1.9, 0.52, s * 0.4], [1.9, 0.52, s * 0.4], 0.045, 'yellow', 12, 0.85);
    for (const q of [-1.45, 1.45]) {
      tyre(D, q, 0.22, s * 0.52, 0.22, 0.13, 'grey');
      rod(D, [q, 0.22, s * 0.45], [q, 0.5, s * 0.4], 0.03, 'yellow', 10, 0.85);
    }
  }
  for (const q of [-1.9, -0.7, 0.7, 1.9]) rod(D, [q, 0.52, -0.4], [q, 0.52, 0.4], 0.035, 'yellow', 10, 0.85);
  for (const q of [-0.95, 0.75]) {
    D.geom(rbox(0.1, 0.06, 0.96, 0.012), 'grey', { pos: [q, 0.66, 0] });
    for (const s of [-1, 1]) rod(D, [q, 0.52, s * 0.38], [q, 0.66, s * 0.38], 0.025, 'steel', 8);
    for (const [z] of RACK.cradles)
      for (const s of [-1, 1]) D.geom(rbox(0.09, 0.15, 0.022, 0.006), 'black', { pos: [q, 0.755, z + s * 0.062], rot: [s * 0.62, 0, 0] });
  }
  rod(D, [-1.9, 0.52, 0], [-2.8, 0.34, 0], 0.028, 'yellow', 10, 0.85);
  {
    const T = lathe(
      [
        [0.04, -0.012],
        [0.065, 0],
        [0.04, 0.012],
      ],
      18,
    );
    D.geom(T, 'steel', { pos: [-2.86, 0.33, 0] });
  }
  at(S, D, RACK.x, RACK.z, RACK.a);
}
export function chocks(S, x, z, r, w) {
  for (const s of [-1, 1]) {
    const D = new Soup();
    flat(
      D,
      [
        [0, 0],
        [0.2, 0],
        [0.2, 0.035],
        [0.055, 0.15],
        [0, 0.15],
      ],
      w * 1.25,
      'yellow',
      0,
      0.85,
      0.008,
    );
    if (s < 0) D.map((a, b, c) => [-a, b, -c]);
    D.map((a, b, c) => [a + x + s * (Math.sqrt(r * r - (r - 0.15) ** 2) + 0.012), b, c + z]);
    if (s < 0) D.map((a, b, c) => [a, b, c]);
    S.add(D);
  }
  hose(
    S,
    [
      [x - r * 0.72, 0.06, z + w * 0.66],
      [x - r * 0.2, 0.012, z + w * 0.95],
      [x + r * 0.4, 0.012, z + w * 0.85],
      [x + r * 0.72, 0.06, z + w * 0.66],
    ],
    0.009,
    'tan',
    24,
    6,
  );
}

function engine(S, x, z, a) {
  // motor de repuesto en bancada de transporte: fan, cárter, accesorios, poscombustor y tobera
  const D = new Soup(),
    y = 1.42;
  const L = (pts, tag, tint, n = 56) => {
    const g = lathe(
      pts.map(([u, r]) => [r, u]),
      n,
    );
    D.geom(g, tag, { pos: [0, y, 0], rot: [0, 0, -Math.PI / 2], tint });
  };
  L(
    [
      [-2.62, 0.545],
      [-2.6, 0.575],
      [-2.5, 0.58],
      [-2.48, 0.6],
      [-2.44, 0.6],
      [-2.42, 0.575],
      [-1.95, 0.565],
      [-1.93, 0.6],
      [-1.88, 0.6],
      [-1.86, 0.56],
      [-1.45, 0.5],
      [-1.43, 0.535],
      [-1.38, 0.535],
      [-1.36, 0.49],
      [-0.7, 0.475],
      [-0.68, 0.52],
      [-0.62, 0.52],
      [-0.6, 0.485],
      [-0.05, 0.53],
      [-0.02, 0.565],
      [0.04, 0.565],
      [0.06, 0.53],
    ],
    'alu',
    0.62,
  );
  L(
    [
      [0.06, 0.53],
      [0.62, 0.555],
      [0.64, 0.585],
      [0.69, 0.585],
      [0.71, 0.555],
      [1.28, 0.555],
      [1.3, 0.59],
      [1.36, 0.59],
      [1.38, 0.555],
      [1.72, 0.55],
    ],
    'steel',
    0.62,
  );
  L(
    [
      [1.72, 0.55],
      [1.95, 0.535],
      [2.25, 0.47],
      [2.5, 0.4],
      [2.5, 0.385],
      [2.2, 0.44],
      [1.8, 0.5],
    ],
    'burnt',
    1,
  );
  L(
    [
      [-2.6, 0.55],
      [-2.45, 0.53],
      [-2.2, 0.52],
    ],
    'dark',
    0.8,
  );
  L(
    [
      [-2.42, 0.001],
      [-2.36, 0.07],
      [-2.22, 0.13],
      [-2.1, 0.15],
    ],
    'grey',
    0.9,
    32,
  );
  for (let i = 0; i < 24; i++) {
    const t = (i / 24) * Math.PI * 2,
      c = Math.cos(t),
      s = Math.sin(t);
    D.geom(
      plate(
        [
          [0, 0.14],
          [0.1, 0.13],
          [0.17, 0.52],
          [0.02, 0.53],
        ],
        0.006,
        0,
      ),
      'steel',
      { pos: [-2.28, y, 0], rot: [t, 0, 0], tint: 0.7 },
    );
    if (i < 18) {
      const q = (i / 18) * Math.PI * 2,
        C = Math.cos(q),
        Q = Math.sin(q);
      rod(D, [1.76, y + C * 0.552, Q * 0.552], [2.46, y + C * 0.41, Q * 0.41], 0.012, 'burnt', 6, 0.7);
      rod(D, [1.42, y + C * 0.6, Q * 0.6], [1.8, y + C * 0.57, Q * 0.57], 0.016, 'steel', 8, 0.8);
    }
  }
  // tuberías, mazos y caja de accesorios
  for (let i = 0; i < 11; i++) {
    const t = -2.5 + i * 0.47,
      r = 0.5 + (i % 3) * 0.035,
      p = [];
    const e = t + 0.5 + (i % 4) * 0.45;
    for (let k = 0; k <= 5; k++) {
      const u = k / 5,
        an = t + (e - t) * u * 0.55,
        X = -2.0 + (i % 5) * 0.32 + u * 1.9;
      const R = r + 0.055 + 0.03 * Math.sin(u * 5 + i);
      p.push([X, y + Math.sin(an) * R, Math.cos(an) * R]);
    }
    hose(D, p, 0.011 + (i % 3) * 0.005, ['steel', 'alu', 'orange', 'dark'][i % 4], 44, 8, 0.8);
  }
  D.geom(rbox(1.25, 0.3, 0.56, 0.05, 3), 'grey', { pos: [-1.0, y - 0.62, 0], tint: 0.7 });
  for (let i = 0; i < 5; i++) {
    D.geom(cyl(0.085 + (i % 2) * 0.025, 0.09 + (i % 2) * 0.025, 0.26, 24), i % 2 ? 'dark' : 'alu', {
      pos: [-1.48 + i * 0.24, y - 0.62, (i % 2 ? 1 : -1) * 0.38],
      rot: [Math.PI / 2, 0, 0],
      tint: i % 2 ? 1.6 : 0.7,
    });
  }
  D.geom(rbox(0.46, 0.22, 0.1, 0.012, 2), 'lgrey', { pos: [-0.1, y + 0.1, 0.58], tint: 0.7 });
  D.geom(rbox(0.16, 0.08, 0.004, 0.002), 'yellow', { pos: [-0.1, y + 0.13, 0.634] });
  // bancada
  for (const s of [-1, 1]) {
    rod(D, [-2.3, 0.42, s * 0.62], [2.0, 0.42, s * 0.62], 0.055, 'yellow', 14, 0.8);
    for (const q of [-1.9, 0.67]) {
      rod(D, [q, 0.42, s * 0.62], [q, y - 0.05, s * 0.64], 0.045, 'yellow', 12, 0.8);
      rod(D, [q, 0.42, s * 0.62], [q + 0.6, y - 0.35, s * 0.62], 0.028, 'yellow', 10, 0.8);
      D.geom(rbox(0.16, 0.12, 0.14, 0.02), 'steel', { pos: [q, y, s * 0.62], tint: 0.6 });
    }
    for (const q of [-2.0, 1.7]) {
      tyre(D, q, 0.19, s * 0.74, 0.19, 0.1, 'grey');
      rod(D, [q, 0.19, s * 0.68], [q, 0.42, s * 0.62], 0.03, 'steel', 8, 0.6);
    }
  }
  for (const q of [-2.3, -0.6, 0.67, 2.0]) rod(D, [q, 0.42, -0.62], [q, 0.42, 0.62], 0.045, 'yellow', 12, 0.8);
  at(S, D, x, z, a);
}
function stand(S, x, z, a, h = 2.6) {
  // andamio de mantenimiento con peldaños y barandilla
  const D = new Soup(),
    t = 'yellow',
    w = 0.62;
  for (const s of [-1, 1]) {
    for (const q of [-0.8, 1.0]) rod(D, [q, 0.16, s * w], [q, h + 1.05, s * w], 0.028, t, 10, 0.8);
    for (const y of [0.16, h * 0.5]) rod(D, [-0.8, y, s * w], [1.0, y, s * w], 0.022, t, 8, 0.8);
    rod(D, [-0.8, 0.16, s * w], [1.0, h * 0.5, s * w], 0.016, t, 8, 0.8);
    rod(D, [-0.8, h, s * w], [1.0, h * 0.5, s * w], 0.016, t, 8, 0.8);
    for (const y of [h + 0.52, h + 1.05]) rod(D, [-0.8, y, s * w], [1.0, y, s * w], 0.022, t, 8, 0.8);
    rod(D, [-2.45, 0.16, s * 0.36], [-0.8, h, s * 0.36], 0.028, t, 10, 0.8);
    rod(D, [-2.45, 1.0, s * 0.36], [-0.8, h + 0.85, s * 0.36], 0.017, t, 8, 0.8);
    rod(D, [-2.45, 0.16, s * 0.36], [-2.45, 1.0, s * 0.36], 0.017, t, 8, 0.8);
    for (const q of [-0.8, 1.0]) tyre(D, q, 0.09, s * w, 0.09, 0.045, 'dark');
  }
  for (const y of [h + 0.52, h + 1.05]) rod(D, [1.0, y, -w], [1.0, y, w], 0.022, t, 8, 0.8);
  D.geom(rbox(1.84, 0.05, w * 2.04, 0.008), 'alu', { pos: [0.1, h, 0], tint: 0.55 });
  const n = Math.round(h / 0.24);
  for (let i = 1; i < n; i++) {
    const u = i / n;
    D.geom(rbox(0.22, 0.025, 0.7, 0.004), 'alu', { pos: [-2.45 + 1.65 * u, 0.16 + (h - 0.16) * u, 0], tint: 0.6 });
  }
  at(S, D, x, z, a);
}
function shelf(S, x, z, a, seed = 1) {
  // estantería industrial con cajas, bidones y repuestos
  const D = new Soup();
  let k = seed * 97;
  const rn = () => (k = (k * 16807) % 2147483647) / 2147483647;
  for (const q of [-1.8, 0, 1.8]) for (const s of [-0.42, 0.42]) D.geom(rbox(0.07, 3.1, 0.06, 0.008), 'blue2', { pos: [q, 1.55, s] });
  for (const y of [0.22, 1.12, 2.02, 2.92]) {
    for (const s of [-0.42, 0.42]) D.geom(rbox(3.66, 0.1, 0.045, 0.006), 'orange', { pos: [0, y, s], tint: 0.7 });
    D.geom(rbox(3.6, 0.02, 0.84, 0.004), 'steel', { pos: [0, y + 0.05, 0], tint: 0.5 });
    let u = -1.68;
    while (u < 1.45) {
      const w = 0.28 + rn() * 0.42,
        h = 0.2 + rn() * 0.48,
        d = 0.5 + rn() * 0.22,
        c = ['tan', 'grey', 'olive', 'dark', 'tan', 'lgrey'][(rn() * 6) | 0];
      if (Math.abs(u + w / 2) > 0.08 || 1) {
        if (rn() > 0.22) {
          D.geom(rbox(w * 0.92, h, d, 0.012), c, { pos: [u + w / 2, y + 0.065 + h / 2, (rn() - 0.5) * 0.1], tint: 0.55 + rn() * 0.5 });
          D.geom(rbox(w * 0.4, h * 0.28, 0.004, 0.001), 'mwhite', { pos: [u + w / 2, y + 0.065 + h * 0.55, d / 2 + 0.055], tint: 0.8 });
        } else {
          D.geom(cyl(w * 0.36, w * 0.36, 0.5, 24), rn() > 0.75 ? 'red' : 'blue2', { pos: [u + w / 2, y + 0.315, 0], tint: 0.7 });
        }
      }
      u += w + 0.04;
    }
  }
  at(S, D, x, z, a);
}
function bench(S, x, z, a) {
  const D = new Soup();
  D.geom(rbox(2.4, 0.06, 0.8, 0.008), 'tan', { pos: [0, 0.92, 0], tint: 0.6 });
  for (const q of [-1.12, 1.12]) for (const s of [-0.34, 0.34]) D.geom(rbox(0.06, 0.9, 0.06, 0.006), 'grey', { pos: [q, 0.45, s], tint: 0.6 });
  D.geom(rbox(0.6, 0.62, 0.68, 0.012), 'blue2', { pos: [0.72, 0.58, 0] });
  for (let i = 0; i < 4; i++) D.geom(rbox(0.5, 0.015, 0.02, 0.004), 'alu', { pos: [0.72, 0.36 + i * 0.15, 0.35] });
  D.geom(rbox(2.4, 1.0, 0.03, 0.006), 'grey', { pos: [0, 1.52, -0.39], tint: 0.75 });
  for (let i = 0; i < 14; i++) {
    const h = 0.16 + ((i * 37) % 11) * 0.022;
    D.geom(rbox(0.022, h, 0.018, 0.004), i % 3 ? 'steel' : 'red', { pos: [-1.05 + i * 0.155, 1.72 - h / 2 + 0.1, -0.365], tint: 0.8 });
  }
  D.geom(rbox(0.2, 0.14, 0.16, 0.02, 2), 'blue2', { pos: [-0.85, 1.02, 0.22] });
  D.geom(rbox(0.1, 0.07, 0.24, 0.01), 'steel', { pos: [-0.85, 1.1, 0.24], tint: 0.6 });
  D.geom(rbox(0.34, 0.22, 0.24, 0.015, 2), 'red', { pos: [-0.2, 1.06, -0.1], tint: 0.8 });
  D.geom(rbox(0.36, 0.24, 0.02, 0.008), 'dark', { pos: [0.35, 1.13, -0.15], rot: [-0.2, 0, 0], tint: 1.5 });
  at(S, D, x, z, a);
}
function fireCart(S, x, z, a) {
  const D = new Soup();
  D.geom(cyl(0.2, 0.2, 0.95, 32), 'red', { pos: [0, 0.78, 0], rot: [0, 0, 0.22] });
  D.geom(new_dome(0.2), 'red', { pos: [-0.103, 1.243, 0], rot: [0, 0, 0.22] });
  D.geom(cyl(0.04, 0.05, 0.12, 16), 'alu', { pos: [-0.14, 1.42, 0], rot: [0, 0, 0.22], tint: 0.8 });
  D.geom(rbox(0.24, 0.16, 0.004, 0.002), 'mwhite', { pos: [0, 0.85, 0.201] });
  for (const s of [-1, 1]) {
    tyre(D, 0.18, 0.24, s * 0.28, 0.24, 0.07, 'grey');
    rod(D, [0.12, 0.3, s * 0.22], [-0.24, 1.55, s * 0.18], 0.016, 'dark', 8, 1.6);
  }
  rod(D, [-0.24, 1.55, -0.18], [-0.24, 1.55, 0.18], 0.016, 'dark', 8, 1.6);
  hose(
    D,
    [
      [-0.14, 1.4, 0.06],
      [0.0, 1.5, 0.24],
      [0.2, 1.1, 0.3],
      [0.12, 0.7, 0.26],
      [0.24, 1.0, 0.2],
      [0.2, 1.35, 0.1],
    ],
    0.018,
    'black',
    50,
    8,
  );
  at(S, D, x, z, a);
}
const new_dome = r =>
  lathe(
    [
      [r, 0],
      [r * 0.97, r * 0.24],
      [r * 0.8, r * 0.55],
      [r * 0.5, r * 0.8],
      [0.001, r * 0.92],
    ],
    32,
  );
function drums(S, x, z) {
  for (const [a, b, c] of [
    [0, 0, 'blue2'],
    [0.64, 0.05, 'blue2'],
    [0.3, 0.58, 'olive'],
    [0.95, 0.62, 'red'],
  ]) {
    S.geom(
      lathe(
        [
          [0.001, 0.88],
          [0.27, 0.88],
          [0.285, 0.895],
          [0.293, 0.88],
          [0.285, 0.86],
          [0.285, 0.6],
          [0.297, 0.585],
          [0.285, 0.57],
          [0.285, 0.31],
          [0.297, 0.295],
          [0.285, 0.28],
          [0.285, 0.02],
          [0.293, 0.005],
          [0.001, 0.001],
        ],
        36,
      ),
      c,
      { pos: [x + a, 0.14, z + b], tint: 0.8 },
    );
    S.geom(cyl(0.03, 0.03, 0.012, 12), 'steel', { pos: [x + a + 0.17, 1.027, z + b] });
  }
  for (let i = 0; i < 6; i++) S.geom(rbox(1.7, 0.022, 0.16, 0.004), 'tan', { pos: [x + 0.46, 0.128, z - 0.25 + i * 0.22], tint: 0.5 });
  for (const q of [-0.3, 0.46, 1.22]) S.geom(rbox(0.1, 0.1, 1.3, 0.006), 'tan', { pos: [x + q, 0.06, z + 0.3], tint: 0.42 });
}

/** Grupo de arranque: va junto al F-35 en la comparativa. */
export function startCart() {
  const S = new Soup();
  gpu(S, 1.4, 9.4, -0.1);
  return S;
}
/** Material de línea de vuelo en la plataforma exterior, detrás y a los lados de los puestos. */
export function flightline() {
  const S = new Soup();
  tractor(S, 27, -31, 0.35);
  towbar(S, 32.3, -32.6, Math.PI + 0.35);
  gpu(S, 11, -31.5, 0.1);
  gpu(S, 46, 27, 1.9);
  fireCart(S, -12.5, -41.5, 0.4);
  fireCart(S, 17.5, -30.6, 1.2);
  fireCart(S, 41.5, 29, 2.2);
  stand(S, 1.5, -32.5, 0.15, 2.6);
  stand(S, 40, -31, 2.9, 3.2);
  drums(S, 61, -38.5);
  for (const [x, z] of [
    [6.5, -29.2],
    [20.8, -29],
    [35.4, -28.8],
    [45, -28.6],
    [38.5, 25.4],
    [50, 24.6],
    [-8.5, -39.6],
  ])
    cone(S, x, z);
  return S.weld(0.016); // siempre a más de veinte metros de los aviones: sobra el detalle menor de un centímetro
}
export function groundEquipment() {
  const S = new Soup();
  tractor(S, 20.5, 7.3, 0.12); // fuera de la línea de los tres chorros
  towbar(S, 25.1, 7.5, Math.PI + 0.05);
  trolley(S);
  for (const [x, z] of [
    [-12.4, -4.2],
    [-12.4, 4.4],
    [11.5, 7.0],
    [11.5, -7.4],
  ])
    cone(S, x, z);
  engine(S, 21.5, -19.5, 0.5);
  engine(S, 27.5, 21, -0.3);
  stand(S, 14.5, -25.5, 0.15, 2.6);
  stand(S, 25, -11.5, 2.7, 3.2);
  stand(S, -8, -26.5, 1.4, 2.6);
  for (const [x, z, a, q] of [
    [27, -30.4, 0, 1],
    [31, -30.4, 0, 2],
    [35, -30.4, 0, 3],
    [4, -30.4, 0, 4],
    [-16, -30.4, 0, 5],
    [-33, 30.4, Math.PI, 6],
    [-28, 30.4, Math.PI, 7],
    [30, 30.4, Math.PI, 8],
  ])
    shelf(S, x, z, a, q);
  bench(S, 12, -30.2, 0);
  bench(S, 9, -30.2, 0);
  bench(S, 0, 30.2, Math.PI);
  fireCart(S, 17.5, -9.5, 0.4);
  fireCart(S, -21, 28.5, 1.2);
  fireCart(S, 17, 24, 2.2);
  drums(S, 38.5, -21);
  drums(S, 37.5, 22.5);
  drums(S, -36, -22);
  return S;
}
function doors(S) {
  // vida de los portones: numeración de hoja, avisos, topes golpeados, mangueras y tomas junto a cada testero
  const seg = { 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc' },
    B = { a: [0, 0.5, 1], b: [0.25, 0.25, 0], c: [0.25, -0.25, 0], d: [0, -0.5, 1], e: [-0.25, -0.25, 0], f: [-0.25, 0.25, 0], g: [0, 0, 1] };
  for (const s of [-1, 1])
    for (let k = 0; k < 7; k++) {
      const z = -18 + k * 6,
        X = s * 41.8,
        n = s > 0 ? k + 1 : 7 - k;
      for (const q of seg[n]) {
        const [u, v, hz] = B[q];
        S.geom(rbox(0.012, hz ? 0.11 : 0.56, hz ? 0.6 : 0.11, 0.003), 'mwhite', { pos: [X, 7.05 + v * 1.0, z + s * u * 1.0], tint: 0.62 });
      }
      if (k % 3 === 1) {
        S.geom(rbox(0.02, 0.5, 0.74, 0.004), 'yellow', { pos: [X, 3.6, z + 1.0], tint: 0.75 });
        S.geom(rbox(0.024, 0.08, 0.6, 0.002), 'black', { pos: [X, 3.7, z + 1.0] });
        S.geom(rbox(0.024, 0.05, 0.46, 0.002), 'black', { pos: [X, 3.52, z + 1.0] });
      }
      if (k % 3 === 2) {
        S.geom(rbox(0.02, 0.42, 0.42, 0.004), 'red', { pos: [X, 3.6, z - 1.1], tint: 0.7 });
        S.geom(rbox(0.024, 0.07, 0.3, 0.002), 'mwhite', { pos: [X, 3.6, z - 1.1], tint: 0.8 });
      }
      if (k === 0 || k === 6) {
        const zz = z + (k ? 2.2 : -2.2);
        S.geom(rbox(0.16, 0.7, 0.5, 0.02), 'grey', { pos: [X - s * 0.05, 1.5, zz], tint: 0.7 });
        for (let i = 0; i < 3; i++)
          S.geom(cyl(0.045, 0.045, 0.05, 14), i ? 'red' : 'green', { pos: [X - s * 0.14, 1.68 - i * 0.16, zz], rot: [0, 0, Math.PI / 2] });
        rod(S, [X - s * 0.05, 1.85, zz], [X - s * 0.05, 11.4, zz], 0.025, 'steel', 8, 0.6);
      }
    }
}
export function building() {
  const S = new Soup();
  crane(S);
  services(S);
  doors(S);
  return S;
}
