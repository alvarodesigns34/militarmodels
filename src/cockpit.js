// Cabina: asiento eyectable, bañera con consolas rotuladas, cuadro y piloto.
import * as THREE from 'three';
import { Soup, rbox, cyl, rod, hose, plate, lathe, lerp, stations } from './geo.js';

const strap = (S, pts, w, tag = 'strap', t = 0.004, tint = null) => {
  // cinta plana que sigue una curva; el ancho va en z
  const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))),
    n = 18,
    A = [[], [], [], []];
  for (let i = 0; i <= n; i++) {
    const p = c.getPoint(i / n),
      d = c.getTangent(i / n),
      k = Math.hypot(d.x, d.y) || 1,
      nx = (-d.y / k) * t,
      ny = (d.x / k) * t;
    A[0].push([p.x + nx, p.y + ny, p.z - w / 2]);
    A[1].push([p.x + nx, p.y + ny, p.z + w / 2]);
    A[2].push([p.x - nx, p.y - ny, p.z + w / 2]);
    A[3].push([p.x - nx, p.y - ny, p.z - w / 2]);
  }
  S.grid(A, {
    center: i => {
      const q = A[0][n >> 1],
        r = A[2][n >> 1];
      return q.map((v, k) => (v + r[k]) / 2);
    },
    tag,
    closed: true,
    tint,
  });
};
const pad = (S, w, h, d, r, tag, o) => S.geom(rbox(w, h, d, r, 5), tag, o);
const buckle = (S, x, y, z, a = 0) => {
  S.geom(rbox(0.012, 0.046, 0.056, 0.004, 2), 'steel', { pos: [x, y, z], rot: [0, 0, a], tint: 0.8 });
  S.geom(rbox(0.016, 0.016, 0.036, 0.003), 'dark', { pos: [x - 0.003, y, z], rot: [0, 0, a] });
};

export function seat(S, x, y, w, { type = 'ACES', top = 3.15 } = {}) {
  const H = top - y,
    tl = -0.3,
    us = type !== 'K36',
    c = us ? 'dark' : 'grey',
    ct = us ? 1.5 : 0.42,
    cu = type === 'ACES' ? 'olive' : type === 'US16E' ? 'leather' : 'strap',
    D = new Soup(),
    B = new Soup();
  // --- cubeta
  for (const s of [-1, 1]) {
    B.geom(
      plate(
        [
          [-0.42, 0.02],
          [0.14, 0.0],
          [0.2, 0.3],
          [0.05, 0.33],
          [-0.2, 0.27],
          [-0.36, 0.27],
          [-0.44, 0.2],
        ],
        0.026,
        0.006,
      ),
      c,
      { pos: [0, 0, s * 0.222], tint: ct },
    );
    B.geom(
      plate(
        [
          [-0.36, 0.06],
          [0.08, 0.05],
          [0.12, 0.24],
          [-0.18, 0.21],
          [-0.37, 0.2],
        ],
        0.006,
        0.002,
      ),
      c,
      { pos: [0, 0, s * 0.238], tint: ct * 1.35 },
    );
    for (const [a, b] of [
      [-0.34, 0.08],
      [0.06, 0.07],
      [0.09, 0.22],
      [-0.35, 0.18],
      [-0.14, 0.07],
    ])
      B.geom(cyl(0.006, 0.006, 0.006, 8), 'steel', { pos: [a, b, s * 0.243], rot: [Math.PI / 2, 0, 0], tint: 0.7 });
  }
  B.geom(rbox(0.54, 0.05, 0.42, 0.012), c, { pos: [-0.14, 0.03, 0], tint: ct * 0.8 });
  pad(B, 0.46, 0.075, 0.195, 0.03, cu, { pos: [-0.17, 0.115, 0.1], rot: [0, 0, -0.09] });
  pad(B, 0.46, 0.075, 0.195, 0.03, cu, { pos: [-0.17, 0.115, -0.1], rot: [0, 0, -0.09] });
  pad(B, 0.1, 0.085, 0.4, 0.036, cu, { pos: [-0.385, 0.135, 0], rot: [0, 0, -0.2], tint: 1.1 });
  for (let i = 0; i < 4; i++) B.geom(rbox(0.006, 0.005, 0.39, 0.002), 'black', { pos: [-0.3 + i * 0.095, 0.158 - i * 0.008, 0] });
  if (type === 'ACES')
    for (const s of [-1, 1]) {
      const g = [
        [-0.36, 0.27],
        [-0.36, 0.34],
        [-0.3, 0.385],
        [-0.2, 0.385],
        [-0.17, 0.33],
        [-0.17, 0.26],
      ];
      hose(
        B,
        g.map(p => [p[0], p[1], s * 0.228]),
        0.013,
        'yellow',
        30,
        10,
      );
      for (let i = 0; i < 5; i++) {
        const t = i / 4;
        B.geom(cyl(0.0142, 0.0142, 0.012, 12), 'black', { pos: [lerp(-0.31, -0.21, t), 0.385, s * 0.228], rot: [0, 0, Math.PI / 2] });
      }
    }
  else {
    const T = new THREE.TorusGeometry(0.058, 0.0115, 10, 28);
    if (type === 'K36') for (const s of [-1, 1]) B.geom(T, 'red', { pos: [-0.4, 0.23, s * 0.075], rot: [0.25, Math.PI / 2, 0], scl: [0.8, 1.1, 1] });
    else {
      B.geom(T, 'yellow', { pos: [-0.43, 0.22, 0], rot: [0.2, Math.PI / 2, 0], scl: [1.1, 1, 1] });
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * 6.283;
        B.geom(new THREE.SphereGeometry(0.0128, 8, 6), 'black', { pos: [-0.43, 0.22 + Math.sin(a) * 0.058, Math.cos(a) * 0.064] });
      }
    }
  }
  // --- respaldo (coordenadas propias: Y a lo largo del respaldo, −X hacia el piloto)
  const L = H * 0.99,
    hb = L * 0.7;
  D.geom(rbox(0.07, L * 0.92, 0.4, 0.014), c, { pos: [0.05, L * 0.46, 0], tint: ct * 0.7 });
  for (const s of [-1, 1]) {
    D.geom(rbox(0.11, L * 0.95, 0.022, 0.006), c, { pos: [0.06, L * 0.48, s * 0.205], tint: ct });
    D.geom(rbox(0.045, L * 1.02, 0.034, 0.006), 'steel', { pos: [0.125, L * 0.5, s * 0.155], tint: 0.5 });
    for (let i = 0; i < 9; i++)
      D.geom(cyl(0.007, 0.007, 0.006, 8), 'steel', { pos: [0.02 + (i % 2) * 0.07, L * (0.08 + i * 0.1), s * 0.2175], rot: [Math.PI / 2, 0, 0], tint: 0.75 });
  }
  for (let i = 0; i < 4; i++)
    pad(D, 0.062, hb * 0.215, 0.33, 0.028, cu, {
      pos: [-0.012 - 0.012 * Math.sin(((i + 0.5) / 4) * Math.PI), hb * (0.16 + i * 0.228), 0],
      tint: 0.92 + 0.06 * (i % 2),
    });
  pad(D, 0.075, hb * 0.16, 0.3, 0.03, cu, { pos: [-0.022, hb * 0.1, 0], tint: 1.08 });
  // reposacabezas y contenedor de paracaídas
  const hy = L * 0.86;
  D.geom(rbox(0.17, 0.24, 0.36, 0.035, 4), c, { pos: [0.055, hy, 0], tint: ct });
  D.geom(rbox(0.012, 0.19, 0.3, 0.005), 'black', { pos: [-0.033, hy, 0] });
  pad(D, 0.055, 0.165, 0.235, 0.024, 'leather', { pos: [-0.045, hy + 0.005, 0], tint: 1.3 });
  D.geom(rbox(0.004, 0.006, 0.22, 0.001), 'black', { pos: [-0.074, hy + 0.03, 0] });
  D.geom(rbox(0.004, 0.006, 0.22, 0.001), 'black', { pos: [-0.074, hy - 0.03, 0] });
  for (const s of [-1, 1]) {
    D.geom(rbox(0.13, 0.1, 0.006, 0.002), 'yellow', { pos: [0.055, hy + 0.05, s * 0.182], tint: 0.8 });
    D.geom(rbox(0.09, 0.012, 0.008, 0.001), 'black', { pos: [0.055, hy + 0.065, s * 0.183] });
    D.geom(rbox(0.09, 0.012, 0.008, 0.001), 'black', { pos: [0.055, hy + 0.038, s * 0.183] });
  }
  if (us) {
    for (const s of [-1, 1]) {
      D.geom(rbox(0.085, 0.055, 0.085, 0.014, 3), type === 'ACES' ? 'dark' : 'grey', { pos: [0.07, L * 1.005, s * 0.115], tint: 1.5 });
      rod(D, [0.05, L * 1.02, s * 0.155], [0.05, L * 1.09, s * 0.155], 0.008, 'steel', 10);
      rod(D, [0.05, L * 1.09, s * 0.155], [-0.03, L * 1.1, s * 0.155], 0.0065, 'steel', 10);
      D.geom(cyl(0.01, 0.01, 0.02, 10), 'steel', { pos: [-0.035, L * 1.1, s * 0.155], rot: [0, 0, Math.PI / 2] });
    }
    D.geom(cyl(0.045, 0.045, 0.15, 24), 'lgrey', { pos: [0.13, L * 0.93, 0], rot: [Math.PI / 2, 0, 0], tint: 0.7 });
  } else
    for (const s of [-1, 1]) {
      D.geom(cyl(0.04, 0.04, 0.34, 26), 'lgrey', { pos: [0.075, L * 0.9, s * 0.215] });
      D.geom(cyl(0.032, 0.04, 0.02, 26), 'steel', { pos: [0.075, L * 0.9 + 0.18, s * 0.215], tint: 0.7 });
      D.geom(cyl(0.041, 0.041, 0.018, 26), 'red', { pos: [0.075, L * 0.9 + 0.11, s * 0.215] });
      D.geom(cyl(0.041, 0.041, 0.008, 26), 'dark', { pos: [0.075, L * 0.9 - 0.11, s * 0.215] });
      D.geom(rbox(0.05, 0.03, 0.06, 0.006), 'steel', { pos: [0.075, L * 0.84, s * 0.185], tint: 0.6 });
    }
  // trasera: catapulta, mangueras, mazos, botella de oxígeno
  rod(D, [0.155, 0.04, 0], [0.155, L * 0.8, 0], 0.034, 'steel', 20, 0.55);
  rod(D, [0.155, 0.3, 0], [0.155, 0.34, 0], 0.041, 'dark', 20);
  rod(D, [0.155, L * 0.72, 0], [0.155, L * 0.76, 0], 0.041, 'dark', 20);
  D.geom(cyl(0.032, 0.032, 0.2, 20), 'green', { pos: [0.15, L * 0.4, 0.095] });
  D.geom(cyl(0.012, 0.02, 0.03, 14), 'steel', { pos: [0.15, L * 0.4 + 0.115, 0.095] });
  for (const [z, t, r] of [
    [-0.06, 'black', 0.007],
    [-0.085, 'orange', 0.005],
    [-0.1, 'dark', 0.006],
    [0.05, 'copper', 0.004],
  ])
    hose(
      D,
      [
        [0.13, 0.06, z],
        [0.145, L * 0.3, z * 1.1],
        [0.135, L * 0.55, z * 0.8],
        [0.13, L * 0.84, z * 1.4],
      ],
      r,
      t,
      30,
      7,
    );
  for (let i = 0; i < 4; i++) D.geom(rbox(0.012, 0.03, 0.09, 0.003), 'alu', { pos: [0.145, L * (0.18 + i * 0.18), -0.08], tint: 0.6 });
  // arnés
  for (const s of [-1, 1]) {
    strap(
      D,
      [
        [0.03, hy - 0.1, s * 0.055],
        [-0.04, hy - 0.14, s * 0.07],
        [-0.06, hb * 0.72, s * 0.088],
        [-0.062, hb * 0.42, s * 0.1],
      ],
      0.044,
      'strap',
      0.0022,
      1.5,
    );
    buckle(D, -0.068, hb * 0.62, s * 0.092);
    buckle(D, -0.07, hb * 0.42, s * 0.1);
    strap(
      B,
      [
        [0.06, 0.2, s * 0.2],
        [-0.03, 0.19, s * 0.185],
        [-0.13, 0.176, s * 0.13],
        [-0.2, 0.168, s * 0.05],
      ],
      0.044,
      'strap',
      0.0022,
      1.5,
    );
  }
  B.geom(cyl(0.03, 0.03, 0.012, 20), 'steel', { pos: [-0.205, 0.178, 0], tint: 0.8 });
  B.geom(cyl(0.016, 0.016, 0.018, 16), 'dark', { pos: [-0.205, 0.181, 0] });
  hose(
    B,
    [
      [0.05, 0.3, 0.235],
      [-0.05, 0.36, 0.25],
      [-0.12, 0.3, 0.2],
      [-0.1, 0.22, 0.12],
    ],
    0.014,
    'dark',
    34,
    10,
  );
  for (let i = 0; i < 1; i++) B.geom(cyl(0.018, 0.018, 0.05, 14), 'steel', { pos: [0.05, 0.3, 0.235], rot: [0, 0, 0.8], tint: 0.6 });
  const co = Math.cos(tl),
    si = Math.sin(tl),
    px = 0.13,
    py = 0.07;
  D.map((a, b, z) => [px + a * co - b * si, py + a * si + b * co, z]);
  B.add(D);
  B.map((a, b, z) => [a + x, b + y, z]);
  S.add(B);
}

/** Piloto: traje anti-G, chaleco, casco con visera y máscara. x: cadera, y: asiento. */
/** Volumen barrido por una curva con sección elíptica variable y arrugas de tela. rad: [[t, rn, rb], …]; ref: dirección aproximada del semieje rn. */
export function sweep(S, pts, rad, tag, { ref = [1, 0, 0], n = 40, m = 30, fold = 0, fq = 34, seed = 1, tint = null, a0 = 0, a1 = Math.PI * 2 } = {}) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))),
    P = [],
    ix = [],
    R = new THREE.Vector3(...ref),
    N = new THREE.Vector3(),
    B = new THREE.Vector3();
  const rd = t => {
    let i = 1;
    while (i < rad.length - 1 && t > rad[i][0]) i++;
    const a = rad[i - 1],
      b = rad[i],
      k = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))),
      q = k * k * (3 - 2 * k);
    return [lerp(a[1], b[1], q), lerp(a[2], b[2], q)];
  };
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      p = c.getPoint(t),
      T = c.getTangent(t);
    N.copy(R).addScaledVector(T, -R.dot(T)).normalize();
    B.crossVectors(T, N);
    const [ra, rb] = rd(t);
    for (let j = 0; j <= m; j++) {
      const a = lerp(a0, a1, j / m),
        f =
          1 +
          fold *
            (Math.sin(t * fq + seed * 3 + Math.cos(a + seed) * 2.6) * 0.55 +
              Math.sin(t * fq * 1.9 + a * 2 + seed * 5) * 0.3 +
              Math.sin(a * 5 + t * 9 + seed) * 0.25),
        u = Math.cos(a) * ra * f,
        v = Math.sin(a) * rb * f;
      P.push(p.x + N.x * u + B.x * v, p.y + N.y * u + B.y * v, p.z + N.z * u + B.z * v);
    }
  }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const a = i * (m + 1) + j,
        b = a + m + 1;
      ix.push(a, a + 1, b + 1, a, b + 1, b);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(ix);
  g.computeVertexNormals();
  return S.geom(g, tag, { tint });
}
export function pilot(S, x, y, eye, { suit = 'olive', helmet = 'grey', hmd = false, head = null } = {}) {
  const hy = eye,
    sh = hy - 0.27,
    lx = x + 0.02,
    e = new THREE.SphereGeometry(1, 32, 22),
    mid = (y + sh) / 2,
    GL = suit === 'olive' ? 'glove' : 'dark',
    vest = hmd ? 'olive' : 'strap';
  // tronco, chaleco, arnés
  const spine = [
    [lx - 0.02, y - 0.02, 0],
    [lx + 0.005, y + 0.16, 0],
    [lx + 0.035, sh - 0.12, 0],
    [lx + 0.05, sh + 0.0, 0],
    [lx + 0.042, sh + 0.075, 0],
    [lx + 0.03, sh + 0.15, 0],
  ];
  sweep(
    S,
    spine,
    [
      [0, 0.13, 0.165],
      [0.22, 0.118, 0.15],
      [0.5, 0.128, 0.17],
      [0.68, 0.122, 0.19],
      [0.8, 0.092, 0.15],
      [0.9, 0.066, 0.078],
      [1, 0.06, 0.064],
    ],
    suit,
    { fold: 0.035, n: 56, m: 44, seed: 2 },
  );
  sweep(
    S,
    spine.slice(0, 5),
    [
      [0, 0.135, 0.165],
      [0.16, 0.134, 0.166],
      [0.3, 0.134, 0.166],
      [0.6, 0.145, 0.186],
      [0.86, 0.134, 0.15],
      [0.95, 0.1, 0.112],
      [1, 0.094, 0.104],
    ],
    vest,
    { fold: 0.022, n: 46, m: 44, seed: 5, fq: 22, tint: hmd ? 0.78 : 0.92 },
  );
  sweep(
    S,
    [
      [lx + 0.036, sh + 0.05, 0],
      [lx + 0.03, sh + 0.1, 0],
    ],
    [
      [0, 0.088, 0.096],
      [0.5, 0.082, 0.088],
      [1, 0.072, 0.076],
    ],
    suit,
    { fold: 0.02, n: 8, tint: 0.85 },
  );
  for (const s of [-1, 1]) {
    S.geom(rbox(0.045, 0.12, 0.085, 0.016, 3), 'tan', { pos: [lx - 0.125, mid - 0.035, s * 0.085], rot: [0, s * 0.22, -0.16], tint: 0.42 });
    S.geom(rbox(0.014, 0.036, 0.088, 0.006, 2), 'tan', { pos: [lx - 0.15, mid + 0.01, s * 0.085], rot: [0, s * 0.22, -0.16], tint: 0.55 });
    S.geom(rbox(0.03, 0.075, 0.05, 0.01, 2), 'tan', { pos: [lx - 0.115, mid + 0.1, s * 0.105], rot: [0, s * 0.3, -0.12], tint: 0.42 });
    strap(
      S,
      [
        [lx + 0.1, sh + 0.052, s * 0.082],
        [lx + 0.035, sh + 0.068, s * 0.088],
        [lx - 0.055, sh + 0.01, s * 0.09],
        [lx - 0.105, sh - 0.11, s * 0.088],
        [lx - 0.125, mid - 0.06, s * 0.075],
      ],
      0.04,
      'strap',
      0.003,
      1.7,
    );
    buckle(S, lx - 0.112, sh - 0.1, s * 0.088, -0.2);
    // brazo: hombro integrado, codo, puño y guante
    const el = [lx - 0.075, y + 0.235, s * 0.262],
      hd = [lx - 0.36, y + 0.3, s * 0.24];
    sweep(
      S,
      [
        [lx + 0.052, sh - 0.055, s * 0.1],
        [lx + 0.048, sh - 0.035, s * 0.175],
        [lx + 0.02, sh - 0.135, s * 0.238],
        el,
        [lx - 0.17, y + 0.245, s * 0.258],
        [lx - 0.325, y + 0.294, s * 0.243],
      ],
      [
        [0, 0.072, 0.06],
        [0.22, 0.078, 0.07],
        [0.45, 0.062, 0.058],
        [0.62, 0.056, 0.054],
        [0.8, 0.05, 0.047],
        [1, 0.036, 0.036],
      ],
      suit,
      { fold: 0.075, fq: 46, n: 64, m: 26, seed: 1 + s, ref: [0.6, 0.8, 0] },
    );
    sweep(
      S,
      [[lx - 0.295, y + 0.287, s * 0.245], [lx - 0.335, y + 0.297, s * 0.242], hd],
      [
        [0, 0.041, 0.041],
        [0.35, 0.044, 0.043],
        [0.6, 0.034, 0.034],
        [1, 0.034, 0.04],
      ],
      GL,
      { fold: 0.06, n: 24, seed: 3, ref: [0, 1, 0] },
    );
    S.geom(e, GL, { pos: [hd[0] - 0.014, hd[1] - 0.002, hd[2]], scl: [0.052, 0.027, 0.04] });
    hose(
      S,
      [
        [lx - 0.327, y + 0.334, s * 0.272],
        [lx - 0.33, y + 0.34, s * 0.242],
        [lx - 0.327, y + 0.334, s * 0.212],
      ],
      0.004,
      'black',
      14,
      6,
    );
    for (let f = 0; f < 4; f++) S.geom(e, GL, { pos: [hd[0] - 0.038, hd[1] + 0.017, hd[2] + (f - 1.5) * 0.0185], scl: [0.013, 0.008, 0.0085], tint: 0.82 });
    for (let f = 0; f < 4; f++) {
      const q = hd[2] + (f - 1.5) * 0.018;
      const ex = [0.004, 0, 0.003, 0.01][f],
        dz = (f - 1.5) * 0.0016;
      sweep(
        S,
        [
          [hd[0] - 0.034, hd[1] + 0.01, q],
          [hd[0] - 0.06 + ex, hd[1] + 0.011, q + dz],
          [hd[0] - 0.08 + ex, hd[1] - 0.004, q + dz * 1.5],
          [hd[0] - 0.083 + ex, hd[1] - 0.022, q + dz],
          [hd[0] - 0.068 + ex, hd[1] - 0.036, q],
        ],
        [
          [0, 0.0088, 0.0092],
          [0.32, 0.0098, 0.0096],
          [0.42, 0.0086, 0.0088],
          [0.62, 0.0092, 0.009],
          [0.74, 0.008, 0.0084],
          [0.93, 0.0078, 0.008],
          [1, 0.002, 0.002],
        ],
        GL,
        { ref: [0, 0, 1], n: 26, m: 14, fold: 0.05, fq: 60, seed: f, tint: 0.96 },
      );
    }
    hose(
      S,
      [
        [hd[0], hd[1] + 0.01, hd[2] - s * 0.03],
        [hd[0] - 0.035, hd[1] + 0.004, hd[2] - s * 0.045],
        [hd[0] - 0.055, hd[1] - 0.016, hd[2] - s * 0.032],
      ],
      0.0105,
      GL,
      16,
      12,
      0.96,
    );
    // pierna con pantalón anti-g, portatablillas y bota
    sweep(
      S,
      [
        [lx - 0.0, y + 0.07, s * 0.085],
        [lx - 0.22, y + 0.135, s * 0.105],
        [lx - 0.42, y + 0.165, s * 0.12],
        [lx - 0.515, y + 0.1, s * 0.122],
        [lx - 0.6, y - 0.03, s * 0.127],
        [lx - 0.72, y - 0.21, s * 0.13],
      ],
      [
        [0, 0.092, 0.092],
        [0.3, 0.09, 0.088],
        [0.55, 0.074, 0.074],
        [0.66, 0.072, 0.072],
        [0.8, 0.066, 0.064],
        [1, 0.048, 0.048],
      ],
      suit,
      { fold: 0.06, fq: 50, n: 64, m: 26, seed: 4 + s, ref: [0, 1, 0] },
    );
    S.geom(rbox(0.15, 0.016, 0.105, 0.006, 2), 'lgrey', { pos: [lx - 0.27, y + 0.236, s * 0.11], rot: [0, 0, -0.12], tint: 0.7 });
    S.geom(rbox(0.13, 0.003, 0.085, 0.001), 'mwhite', { pos: [lx - 0.27, y + 0.246, s * 0.11], rot: [0, 0, -0.12], tint: 0.9 });
    hose(
      S,
      [
        [lx - 0.27, y + 0.24, s * 0.055],
        [lx - 0.27, y + 0.13, s * 0.02],
        [lx - 0.27, y + 0.06, s * 0.11],
        [lx - 0.27, y + 0.13, s * 0.195],
        [lx - 0.27, y + 0.24, s * 0.165],
      ],
      0.008,
      'black',
      24,
      6,
    );
    sweep(
      S,
      [
        [lx - 0.7, y - 0.17, s * 0.13],
        [lx - 0.735, y - 0.235, s * 0.13],
        [lx - 0.8, y - 0.262, s * 0.13],
        [lx - 0.9, y - 0.268, s * 0.13],
      ],
      [
        [0, 0.054, 0.052],
        [0.35, 0.058, 0.05],
        [0.7, 0.044, 0.05],
        [0.92, 0.034, 0.044],
        [1, 0.008, 0.014],
      ],
      'black',
      { ref: [0, 1, 0], n: 20, tint: 1.3 },
    );
  }
  S.geom(rbox(0.014, 0.02, 0.19, 0.004), 'steel', { pos: [lx - 0.118, mid + 0.105, 0], rot: [0, 0, -0.16], tint: 0.7 });
  // manguera anti-g y conector pectoral
  hose(
    S,
    [
      [lx - 0.1, y + 0.06, 0.14],
      [lx - 0.06, y + 0.09, 0.22],
      [lx + 0.03, y + 0.02, 0.27],
    ],
    0.013,
    'dark',
    18,
    9,
    1.6,
  );
  const hx = lx + 0.02;
  S = head || S;
  S.geom(e, helmet, { pos: [hx, hy + 0.02, 0], scl: [0.155, 0.15, 0.128] });
  S.geom(rbox(0.12, 0.13, 0.24, 0.045, 4), helmet, { pos: [hx + 0.025, hy - 0.055, 0], tint: 0.92 });
  for (const s of [-1, 1]) {
    S.geom(cyl(0.036, 0.04, 0.016, 22), 'dark', { pos: [hx + 0.015, hy - 0.05, s * 0.122], rot: [Math.PI / 2, 0, 0], tint: 1.5 });
    S.geom(rbox(0.06, 0.012, 0.006, 0.002), 'steel', { pos: [hx - 0.055, hy - 0.075, s * 0.108], rot: [0, s * 0.5, 0.25], tint: 0.7 });
  }
  S.geom(new THREE.SphereGeometry(1, 40, 14, -1.32, 2.64, 0.92, 0.8), 'glassk', { pos: [hx - 0.004, hy + 0.016, 0], scl: [0.164, 0.155, 0.136] });
  S.geom(new THREE.SphereGeometry(1, 40, 3, -1.36, 2.72, 0.87, 0.07), 'dark', { pos: [hx - 0.004, hy + 0.016, 0], scl: [0.166, 0.157, 0.138], tint: 1.6 });
  S.geom(rbox(0.05, 0.02, 0.03, 0.006, 2), 'dark', { pos: [hx - 0.105, hy + 0.13, 0], rot: [0, 0, 0.75], tint: 1.6 });
  {
    // burlete, costura central y barboquejo
    const rim = Array.from({ length: 21 }, (_, i) => {
      const a = -1.25 + (2.5 * i) / 20;
      return [hx - 0.112 * Math.cos(a) - 0.012, hy - 0.055 - 0.055 * Math.cos(a * 1.15), 0.125 * Math.sin(a)];
    });
    hose(S, rim, 0.0075, 'black', 50, 8);
    hose(
      S,
      Array.from({ length: 19 }, (_, i) => {
        const a = 0.62 + (i / 18) * 2.35;
        return [hx - 0.1562 * Math.cos(a), hy + 0.02 + 0.1512 * Math.sin(a), 0];
      }),
      0.0032,
      'dark',
      40,
      6,
      1.8,
    );
    for (const s of [-1, 1]) {
      hose(
        S,
        [
          [hx + 0.015, hy - 0.085, s * 0.118],
          [hx - 0.02, hy - 0.125, s * 0.085],
          [hx - 0.055, hy - 0.138, s * 0.04],
        ],
        0.006,
        'strap',
        14,
        6,
        1.4,
      );
      hose(
        S,
        [
          [hx - 0.045, hy - 0.066, s * 0.115],
          [hx - 0.085, hy - 0.07, s * 0.085],
          [hx - 0.11, hy - 0.07, s * 0.044],
        ],
        0.006,
        'black',
        12,
        6,
      );
      S.geom(cyl(0.01, 0.01, 0.006, 14), 'steel', { pos: [hx - 0.02, hy + 0.035, s * 0.137], rot: [Math.PI / 2, 0, 0], tint: 0.7 });
    }
  }
  if (hmd) {
    S.geom(rbox(0.06, 0.07, 0.215, 0.024, 3), 'dark', { pos: [hx - 0.095, hy + 0.105, 0], rot: [0, 0, 0.62], tint: 1.7 });
    for (const s of [-1, 1]) S.geom(cyl(0.013, 0.013, 0.02, 14), 'glassk', { pos: [hx - 0.135, hy + 0.09, s * 0.07], rot: [0, 0, Math.PI / 2] });
  }
  S.geom(rbox(0.1, 0.1, 0.085, 0.035, 4), 'dark', { pos: [hx - 0.125, hy - 0.075, 0], rot: [0, 0, 0.25], tint: 1.5 });
  S.geom(cyl(0.022, 0.026, 0.03, 18), 'black', { pos: [hx - 0.175, hy - 0.095, 0], rot: [0, 0, 1.2] });
  const hp = [
      [hx - 0.18, hy - 0.105, 0],
      [hx - 0.2, hy - 0.22, 0.03],
      [hx - 0.12, hy - 0.36, 0.09],
      [hx + 0.04, hy - 0.47, 0.15],
    ],
    hc = new THREE.CatmullRomCurve3(hp.map(p => new THREE.Vector3(...p)));
  hose(S, hp, 0.0155, 'dark', 40, 10);
  for (let i = 1; i < 24; i++) {
    const p = hc.getPoint(i / 24),
      q = hc.getPoint(i / 24 + 0.008);
    rod(S, [p.x, p.y, p.z], [q.x, q.y, q.z], 0.0185, 'dark', 10, 1.7);
  }
}

/** Personal de línea, 1,80 m, mirando hacia −X: botas, uniforme con pliegues, chaleco, cascos antirruido. */
export function person(O, x, z, a, { pose = 0, vest = 'yellow', suit = 'olive', seed = 1, lean = 0 } = {}) {
  const S = new Soup(),
    e = new THREE.SphereGeometry(1, 24, 16),
    sw = pose === 2 ? 0.1 : 0.02;
  for (const s of [-1, 1]) {
    const f = s * sw,
      Z = s * 0.105;
    sweep(
      S,
      [
        [0, 0.96, s * 0.085],
        [-0.02 - f * 0.5, 0.74, Z],
        [-0.035 - f, 0.5, Z * 1.1],
        [0.0 - f * 0.8, 0.28, Z * 1.15],
        [0.02 - f, 0.1, Z * 1.2],
      ],
      [
        [0, 0.1, 0.105],
        [0.3, 0.088, 0.085],
        [0.52, 0.066, 0.066],
        [0.75, 0.068, 0.066],
        [0.93, 0.06, 0.058],
        [1, 0.064, 0.062],
      ],
      suit,
      { fold: 0.085, fq: 44, n: 46, m: 22, seed: seed + s, tint: 0.9 },
    );
    sweep(
      S,
      [
        [0.055 - f, 0.055, Z * 1.2],
        [-0.02 - f, 0.06, Z * 1.2],
        [-0.1 - f, 0.045, Z * 1.25],
        [-0.185 - f, 0.035, Z * 1.3],
      ],
      [
        [0, 0.045, 0.04],
        [0.4, 0.058, 0.048],
        [0.8, 0.04, 0.05],
        [1, 0.012, 0.024],
      ],
      'black',
      { ref: [0, 1, 0], n: 14, m: 16, tint: 1.8 },
    );
    S.geom(cyl(0.052, 0.05, 0.13, 18), 'black', { pos: [0.02 - f, 0.12, Z * 1.2], tint: 1.8 });
    const A =
      pose === 1
        ? [
            [0, 1.44, s * 0.19],
            [0.02, 1.22, s * 0.275],
            [0.0, 1.14, s * 0.27],
            [-0.15, 1.13, s * 0.19],
            [-0.27, 1.17, s * 0.1],
          ]
        : pose === 2 && s > 0
          ? [
              [0, 1.44, 0.19],
              [-0.1, 1.5, 0.32],
              [-0.17, 1.56, 0.4],
              [-0.26, 1.74, 0.43],
              [-0.3, 1.9, 0.42],
            ]
          : [
              [0, 1.44, s * 0.19],
              [0.02, 1.22, s * 0.255],
              [0.015, 1.13, s * 0.265],
              [-0.03, 0.97, s * 0.27],
              [-0.06, 0.86, s * 0.262],
            ];
    sweep(
      S,
      A,
      [
        [0, 0.07, 0.062],
        [0.28, 0.06, 0.056],
        [0.5, 0.05, 0.048],
        [0.85, 0.042, 0.04],
        [1, 0.036, 0.036],
      ],
      suit,
      { fold: 0.08, fq: 40, n: 40, m: 18, seed: seed + 3 + s, tint: 0.9, ref: [0.7, 0.1, 0.7] },
    );
    const h = A[4],
      g = A[3],
      d = [h[0] - g[0], h[1] - g[1], h[2] - g[2]],
      l = Math.hypot(...d);
    S.geom(e, 'dark', { pos: h.map((v, i) => v + (d[i] / l) * 0.05), scl: [0.045, 0.058, 0.038], tint: 2.4 });
  }
  sweep(
    S,
    [
      [0.0, 0.9, 0],
      [0.01, 1.08, 0],
      [-0.005, 1.28, 0],
      [0.01, 1.44, 0],
      [0.012, 1.52, 0],
    ],
    [
      [0, 0.115, 0.155],
      [0.3, 0.108, 0.145],
      [0.62, 0.125, 0.18],
      [0.86, 0.105, 0.185],
      [0.95, 0.075, 0.1],
      [1, 0.06, 0.064],
    ],
    suit,
    { fold: 0.05, n: 40, m: 32, seed },
  );
  sweep(
    S,
    [
      [0.0, 1.02, 0],
      [-0.004, 1.28, 0],
      [0.01, 1.455, 0],
    ],
    [
      [0, 0.13, 0.172],
      [0.4, 0.134, 0.18],
      [0.75, 0.13, 0.186],
      [0.95, 0.1, 0.15],
      [1, 0.085, 0.125],
    ],
    vest,
    { fold: 0.035, n: 30, m: 32, seed: seed + 9 },
  );
  for (const y of [1.1, 1.24]) {
    const R = 0.137 / 1,
      P = Array.from({ length: 25 }, (_, i) => {
        const q = (i / 24) * Math.PI * 2;
        return [Math.cos(q) * R - 0.002, y, Math.sin(q) * 0.186];
      });
    for (let i = 0; i < 24; i++) rod(S, P[i], P[i + 1], 0.013, 'mwhite', 5, 0.9);
  }
  S.geom(rbox(0.05, 0.07, 0.12, 0.012, 2), 'black', { pos: [0.13, 0.98, 0.1], tint: 2 });
  S.geom(cyl(0.052, 0.058, 0.1, 16), 'skinf', { pos: [0.0, 1.555, 0] });
  S.geom(e, 'skinf', { pos: [-0.012, 1.665, 0], scl: [0.092, 0.118, 0.076] });
  S.geom(rbox(0.03, 0.03, 0.02, 0.008, 2), 'skinf', { pos: [-0.103, 1.655, 0] });
  S.geom(e, seed % 2 ? 'dark' : 'olive', { pos: [0.006, 1.7, 0], scl: [0.106, 0.098, 0.09], tint: seed % 2 ? 2 : 0.8 });
  S.geom(rbox(0.09, 0.008, 0.13, 0.003), seed % 2 ? 'dark' : 'olive', { pos: [-0.125, 1.712, 0], rot: [0, 0, 0.14], tint: seed % 2 ? 2 : 0.8 });
  S.geom(rbox(0.012, 0.034, 0.118, 0.005, 2), 'glassk', { pos: [-0.093, 1.683, 0] });
  for (const s of [-1, 1]) S.geom(cyl(0.04, 0.04, 0.036, 20), 'red', { pos: [0, 1.66, s * 0.092], rot: [Math.PI / 2, 0, 0], tint: 0.8 });
  hose(
    S,
    Array.from({ length: 13 }, (_, i) => {
      const q = (i / 12) * Math.PI;
      return [0, 1.67 + Math.sin(q) * 0.135, Math.cos(q) * 0.1];
    }),
    0.008,
    'black',
    24,
    7,
  );
  if (pose === 1) {
    S.geom(rbox(0.02, 0.2, 0.28, 0.006, 2), 'dark', { pos: [-0.335, 1.21, 0], rot: [0, 0, -0.75], tint: 1.6 });
    S.geom(rbox(0.004, 0.17, 0.25, 0.001), 'cyanc', { pos: [-0.325, 1.22, 0], rot: [0, 0, -0.75] });
  }
  const c = Math.cos(a),
    q = Math.sin(a);
  S.map((X, Y, Z) => {
    X += lean * Math.max(0, Y - 0.9) * -1;
    return [x + X * c + Z * q, Y, z - X * q + Z * c];
  });
  O.add(S);
}

/** Bañera, consolas rotuladas, cuadro y visera antirreflejos. Devuelve los paneles serigrafiados. */
export function tub(S, { x0, x1, w, yf, sill, xp, yp, top, kind = 'f22' }) {
  const xs = stations(x0, x1, 0.12),
    c = [(x0 + x1) / 2, yf + 0.3, 0],
    P = [],
    CK = { f22: 'ck22', f35: 'ck35', su57: 'ck57' }[kind],
    f35 = kind === 'f35',
    ru = kind === 'su57',
    PIPE = { f22: 'black', f35: 'dark', su57: 'lgrey' }[kind];
  for (const s of [-1, 1])
    S.grid(
      xs.map(x => {
        const W = w(x) * s,
          k = sill(x);
        return [
          [x, k + 0.075, W * 1.0 + s * 0.012],
          [x, k, W],
          [x, k - 0.1, W],
          [x, yf + 0.3, W * 0.95],
          [x, yf + 0.06, W * 0.85],
          [x, yf, W * 0.7],
          [x, yf, 0],
        ];
      }),
      { center: c, tag: CK, tint: 1, inv: true },
    );
  for (const x of [x0, x1]) {
    const W = w(x),
      s = sill(x);
    S.grid(
      [
        [
          [x, s, -W],
          [x, s, W],
        ],
        [
          [x, yf, -W],
          [x, yf, W],
        ],
      ],
      { center: c, tag: 'grey', tint: 0.55, inv: true },
    );
  }
  {
    // repisa de aviónica tras el asiento: cajas con conectores y mazos
    const xr = lerp(xp, x1, 0.8),
      W = w(xr) * 0.9,
      yr = lerp(yf, sill(xr), 0.7),
      l = (x1 - xr) * 0.9;
    S.geom(rbox(l, 0.03, W * 1.6, 0.008), 'grey', { pos: [xr + l / 2, yr, 0], tint: 0.8 });
    for (let i = 0; i < 3; i++) {
      const X = xr + l * (0.2 + i * 0.28),
        bw = W * (1.1 - i * 0.2),
        bl = l * 0.23,
        h = 0.1 - i * 0.012;
      S.geom(rbox(bl, h, bw, 0.01, 2), i % 2 ? 'dark' : 'lgrey', { pos: [X, yr + 0.015 + h / 2, 0], tint: i % 2 ? 2 : 0.55 });
      for (let k = 0; k < 9; k++) S.geom(rbox(bl * 0.8, 0.004, 0.006, 0.001), 'black', { pos: [X, yr + 0.017 + h, bw * (k / 8 - 0.5) * 0.84] });
      for (const s of [-1, 1]) {
        S.geom(cyl(0.013, 0.013, 0.016, 14), 'steel', { pos: [X, yr + 0.06, s * (bw / 2 + 0.006)], rot: [Math.PI / 2, 0, 0], tint: 0.7 });
        hose(
          S,
          [
            [X, yr + 0.06, s * (bw / 2 + 0.012)],
            [X + 0.02, yr + 0.05, s * (bw / 2 + 0.05)],
            [X + 0.08, yr + 0.03, s * (bw / 2 + 0.06)],
            [x1 - 0.02, yr + 0.03, s * (W * 0.72)],
          ],
          0.006,
          ['black', 'orange', 'dark'][i],
          20,
          7,
        );
      }
      S.geom(rbox(bl * 0.5, 0.002, 0.03, 0.001), 'yellow', { pos: [X, yr + 0.019 + h, 0], tint: 0.8 });
    }
    for (const s of [-1, 1]) rod(S, [xr, yr + 0.02, s * W * 0.78], [xr, sill(xr) - 0.03, s * W * 0.8], 0.012, 'grey', 10);
  }
  // paredes: larguero, cuadernillos, mazos, manecilla de cúpula, luz de mapas
  for (const s of [-1, 1]) {
    const q = Array.from({ length: 14 }, (_, i) => {
      const x = lerp(xp - 0.1, x1 - 0.06, i / 13);
      return [x, sill(x) - 0.115, s * (w(x) - 0.006)];
    });
    for (let i = 0; i < 13; i++) rod(S, q[i], q[i + 1], f35 ? 0.006 : 0.009, CK, 7, 1.3);
    hose(
      S,
      q.map(p => [p[0], p[1] - 0.03, p[2] - s * 0.004]),
      0.006,
      'black',
      40,
      6,
    );
    hose(
      S,
      q.map(p => [p[0], p[1] - 0.046, p[2] - s * 0.004]),
      0.0045,
      PIPE,
      40,
      6,
    );
    for (let i = 1; i < 13; i += 2) {
      const p = q[i];
      if (f35 && i % 4 !== 1) continue;
      S.geom(rbox(f35 ? 0.3 : 0.022, f35 ? 0.17 : 0.3, 0.012, f35 ? 0.02 : 0.003, f35 ? 3 : 1), CK, { pos: [p[0], p[1] - 0.16, p[2] * 0.985], tint: 1.2 });
      if (ru && i % 4 === 1)
        for (let k = 0; k < 6; k++) {
          const bx = p[0] + 0.05 + (k % 3) * 0.034,
            by = p[1] - 0.1 - ((k / 3) | 0) * 0.04;
          S.geom(cyl(0.0085, 0.0095, 0.014, 12), 'black', { pos: [bx, by, p[2] - s * 0.008], rot: [Math.PI / 2, 0, 0] });
          S.geom(rbox(0.022, 0.005, 0.002, 0.0005), 'mwhite', { pos: [bx, by - 0.016, p[2] - s * 0.004], tint: 0.7 });
        }
      S.geom(rbox(0.016, 0.034, 0.016, 0.003), 'alu', { pos: [p[0], p[1] - 0.038, p[2] - s * 0.008], tint: 0.5 });
    }
  }
  for (const s of [-1, 1]) {
    // guarnecido superior: junquillo, tornillería, foco de lectura, asidero y placa
    const at = (x, d) => [x, sill(x) + d, s * (w(x) - 0.004)];
    for (let i = 0; i < 34; i++) {
      const x = lerp(xp - 0.05, x1 - 0.1, i / 33);
      for (const d of f35 ? [] : [0.045, -0.075]) S.geom(cyl(0.0042, 0.0042, 0.004, 8), 'steel', { pos: at(x, d), rot: [Math.PI / 2, 0, 0], tint: 0.55 });
    }
    for (let i = 0; i < 12; i++) rod(S, at(lerp(xp - 0.05, x1 - 0.1, i / 12), -0.012), at(lerp(xp - 0.05, x1 - 0.1, (i + 1) / 12), -0.012), 0.006, 'black', 7);
    const hx = xp + 0.34;
    if (!f35)
      hose(
        S,
        [at(hx, 0.005), [hx + 0.01, sill(hx) + 0.012, s * (w(hx) - 0.035)], [hx + 0.12, sill(hx) + 0.012, s * (w(hx) - 0.035)], at(hx + 0.13, 0.005)],
        0.008,
        'dark',
        20,
        8,
        1.8,
      );
    const lx = xp + 0.2;
    if (!f35) S.geom(cyl(0.013, 0.016, 0.045, 16), 'dark', { pos: [lx, sill(lx) - 0.05, s * (w(lx) - 0.03)], rot: [0, 0, 1.2], tint: 1.8 });
    S.geom(rbox(0.075, 0.036, 0.003, 0.001), 'lgrey', { pos: [xp + 0.1, sill(xp + 0.1) - 0.045, s * (w(xp + 0.1) - 0.008)], tint: 0.45 });
    for (let i = 0; i < 4; i++)
      S.geom(rbox(0.058, 0.0022, 0.001, 0.0003), 'mwhite', { pos: [xp + 0.1, sill(xp + 0.1) - 0.033 - i * 0.008, s * (w(xp + 0.1) - 0.0102)] });
  }
  for (const s of [-1, 1]) {
    // ganchos de cierre de la cúpula, manguera de oxígeno y mazo con abrazaderas
    for (const t of [0.22, 0.5, 0.78]) {
      const x = lerp(xp, x1, t),
        y = sill(x) + 0.012,
        z = s * (w(x) - 0.02);
      S.geom(
        plate(
          [
            [-0.03, 0],
            [0.03, 0],
            [0.026, 0.034],
            [0.004, 0.05],
            [-0.02, 0.046],
            [-0.006, 0.032],
            [0.004, 0.02],
            [-0.026, 0.016],
          ],
          0.012,
          0.002,
        ),
        'steel',
        { pos: [x, y, z], tint: 0.7 },
      );
      S.geom(rbox(0.09, 0.01, 0.032, 0.003), 'dark', { pos: [x, y, z], tint: 1.6 });
    }
    const m = (x, d, o) => [x, sill(x) - d, s * (w(x) - o)],
      a = xp + 0.62,
      b = x1 - 0.22;
    hose(
      S,
      [m(a, 0.3, 0.03), m(lerp(a, b, 0.3), 0.235, 0.03), m(lerp(a, b, 0.65), 0.25, 0.034), m(b, 0.17, 0.03)],
      s > 0 ? 0.0135 : 0.01,
      s > 0 ? 'olive' : 'black',
      60,
      12,
      s > 0 ? 1.5 : 1.6,
    );
    for (const t of [0.12, 0.38, 0.62, 0.88]) {
      const p = m(lerp(a, b, t), t < 0.3 ? 0.272 : 0.238, 0.026);
      S.geom(rbox(0.014, 0.042, 0.018, 0.003), 'alu', { pos: p, tint: 0.55 });
    }
  }
  {
    const x = xp + 0.55,
      z = w(x);
    S.geom(rbox(0.15, 0.028, 0.022, 0.008, 2), 'yellow', { pos: [x, sill(x) - 0.075, z - 0.026], tint: 0.9 });
    S.geom(rbox(0.03, 0.04, 0.02, 0.004), 'steel', { pos: [x + 0.08, sill(x) - 0.075, z - 0.012], tint: 0.6 });
    hose(
      S,
      [
        [x + 0.4, sill(x) - 0.12, -z + 0.02],
        [x + 0.36, sill(x) - 0.04, -z + 0.05],
        [x + 0.28, sill(x) - 0.06, -z + 0.08],
      ],
      0.005,
      'black',
      18,
      7,
    );
    S.geom(cyl(0.01, 0.016, 0.035, 14), 'dark', { pos: [x + 0.27, sill(x) - 0.07, -z + 0.085], rot: [0, 0, 1.1], tint: 1.6 });
  }
  // consolas
  const Lc = x1 - xp - 0.25,
    cy = yf + 0.43;
  const kn = (x, z, r, h) => {
      S.geom(cyl(r * 0.86, r, h, 16), 'black', { pos: [x, cy + h / 2 + 0.004, z] });
      S.geom(rbox(r * 1.2, 0.002, 0.003, 0.0005), 'mwhite', { pos: [x - r * 0.2, cy + h + 0.005, z] });
    },
    tg = (x, z, col) => {
      S.geom(cyl(0.0065, 0.0065, 0.006, 6), 'steel', { pos: [x, cy + 0.006, z], tint: 0.7 });
      rod(S, [x, cy + 0.006, z], [x + 0.006, cy + 0.028, z], 0.0026, 'steel', 7);
      S.geom(new THREE.SphereGeometry(0.0042, 8, 6), col, { pos: [x + 0.006, cy + 0.029, z] });
    };
  for (const s of [-1, 1]) {
    const W = w(xp + 0.5) - 0.015,
      z = (s * (W + 0.235)) / 2,
      wd = W - 0.235;
    S.geom(rbox(Lc, 0.32, wd, 0.012), 'grey', { pos: [xp + 0.1 + Lc / 2, cy - 0.16, z], tint: 0.42 });
    const n = 3,
      l = (Lc - 0.04) / n;
    for (let i = 0; i < n; i++)
      P.push({ k: (s > 0 ? 0 : 3) + i, c: [xp + 0.12 + l * (i + 0.5), cy + 0.0025, z], u: [0, 0, -wd * 0.94], v: [-l * 0.965, 0, 0] });
    for (let i = 0; i < n; i++) {
      const X = xp + 0.12 + l * i;
      for (const [a, b, r] of [
        [0.2, -0.22, 0.013],
        [0.2, 0.22, 0.011],
        [0.62, 0.0, 0.017],
        [0.86, -0.26, 0.01],
      ])
        kn(X + l * a, z + wd * b, r, 0.016);
      for (const [a, b, t] of [
        [0.4, -0.28, 'lgrey'],
        [0.4, -0.1, 'lgrey'],
        [0.4, 0.1, 'red'],
        [0.4, 0.28, 'lgrey'],
        [0.8, 0.1, 'yellow'],
        [0.8, 0.28, 'lgrey'],
        [0.94, 0.1, 'lgrey'],
      ])
        tg(X + l * a, z + wd * b, t);
    }
  }
  {
    // palanca lateral y mando de gases con interruptores
    const W = w(xp + 0.5),
      g = (x, z) => {
        S.geom(cyl(0.032, 0.04, 0.03, 20), 'dark', { pos: [x, cy + 0.015, z], tint: 1.5 });
        for (let i = 0; i < 4; i++) S.geom(cyl(0.024 - i * 0.002, 0.026 - i * 0.002, 0.008, 18), 'black', { pos: [x - 0.002 * i, cy + 0.034 + i * 0.009, z] });
        const D = new Soup();
        D.geom(rbox(0.04, 0.1, 0.034, 0.015, 5), 'black', { pos: [0, 0.1, 0] });
        D.geom(rbox(0.05, 0.034, 0.04, 0.013, 4), 'black', { pos: [-0.004, 0.155, 0] });
        D.geom(cyl(0.007, 0.008, 0.01, 12), 'lgrey', { pos: [-0.008, 0.176, 0.008] });
        D.geom(cyl(0.005, 0.005, 0.01, 10), 'red', { pos: [0.01, 0.176, -0.009] });
        D.geom(rbox(0.014, 0.024, 0.014, 0.004, 2), 'red', { pos: [-0.028, 0.128, 0], tint: 0.7 });
        D.geom(rbox(0.012, 0.016, 0.016, 0.004, 2), 'dark', { pos: [-0.024, 0.098, 0], tint: 2 });
        D.geom(cyl(0.006, 0.006, 0.008, 10), 'dark', { pos: [-0.004, 0.15, 0.022], rot: [Math.PI / 2, 0, 0], tint: 3 });
        D.map((a, b, z2) => [x + a * 0.98 + b * 0.16, cy + 0.0 + b * 0.98 - a * 0.16, z + z2]);
        S.add(D);
      };
    if (kind === 'su57') {
      const xs = xp + 0.36;
      S.geom(cyl(0.075, 0.1, 0.1, 24), 'black', { pos: [xs, yf + 0.07, 0] });
      for (let i = 0; i < 6; i++) S.geom(cyl(0.06 - i * 0.006, 0.066 - i * 0.006, 0.016, 22), 'dark', { pos: [xs, yf + 0.13 + i * 0.018, 0], tint: 1.6 });
      hose(
        S,
        [
          [xs, yf + 0.2, 0],
          [xs + 0.01, yf + 0.34, 0],
          [xs - 0.01, cy - 0.02, 0],
        ],
        0.02,
        'dark',
        20,
        12,
        2,
      );
      g(xs - 0.01, 0);
    } else g(xp + 0.42, -(W - 0.095));
    const z = W - 0.09;
    S.geom(rbox(0.3, 0.008, 0.02, 0.002), 'black', { pos: [xp + 0.42, cy + 0.005, z] });
    S.geom(rbox(0.022, 0.07, 0.014, 0.004), 'steel', { pos: [xp + 0.4, cy + 0.035, z], tint: 0.5 });
    S.geom(rbox(0.11, 0.058, 0.064, 0.022, 5), 'black', { pos: [xp + 0.395, cy + 0.085, z], rot: [0, 0, 0.12] });
    for (const [a, b, t] of [
      [-0.03, 0.02, 'lgrey'],
      [0, 0.022, 'red'],
      [0.025, -0.018, 'lgrey'],
    ])
      S.geom(cyl(0.006, 0.007, 0.01, 12), t, { pos: [xp + 0.395 + a, cy + 0.117, z + b * 0.8] });
    S.geom(cyl(0.01, 0.01, 0.012, 14), 'dark', { pos: [xp + 0.345, cy + 0.088, z - 0.008], rot: [0, 0, Math.PI / 2], tint: 2.4 });
  }
  // cuadro, pedestal y visera
  const W = w(xp) - 0.03,
    h = yp - yf - 0.18,
    ph = 0.16;
  S.geom(rbox(0.05, h, 2 * W, 0.012), 'dark', { pos: [xp, yp - h / 2 + 0.01, 0], rot: [0, 0, ph], tint: 1.6 });
  {
    const cx = xp + 0.0268 * Math.cos(ph),
      cyy = yp - h / 2 + 0.01 + 0.0268 * Math.sin(ph);
    P.push({ k: 6, c: [cx, cyy, 0], u: [0, 0, -2 * W * 0.985], v: [-Math.sin(ph) * h * 0.985, Math.cos(ph) * h * 0.985, 0] });
    // mandos con volumen sobre la serigrafía: palanquitas, giratorios, palanca del tren y testigos
    const PX = 1024,
      D = new Soup(),
      at = (a, b) => [(0.5 - b / PX) * h * 0.985, (0.5 - a / PX) * 2 * W * 0.985];
    const put = (g, t, a, b, o, q = {}) => {
      const [y, z] = at(a, b);
      D.geom(g, t, { pos: [o, y + (q.dy || 0), z + (q.dz || 0)], rot: q.rot || [0, 0, Math.PI / 2], tint: q.tint });
    };
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < 9; i++) {
        if (i === 4) continue;
        const a = 74 + i * 109,
          b = 810 + j * 118,
          up = i % 3 ? 1 : -1,
          [y, z] = at(a, b);
        put(cyl(0.0075, 0.0075, 0.004, 6), 'steel', a, b, 0.002, { tint: 0.55 });
        rod(D, [0.003, y, z], [0.022, y + up * 0.01, z], 0.0024, 'steel', 8, 0.8);
        D.geom(new THREE.SphereGeometry(0.004, 10, 8), 'steel', { pos: [0.023, y + up * 0.0105, z], tint: 0.9 });
        if (i === 2 || i === 7) for (const s of [-1, 1]) D.geom(rbox(0.022, 0.026, 0.0018, 0.0008), 'red', { pos: [0.011, y, z + s * 0.0085], tint: 0.7 });
      }
    for (const [a, b] of SIDEK[kind]) {
      put(cyl(0.0125, 0.0135, 0.004, 28), 'dark', a, b, 0.002, { tint: 1.4 });
      put(cyl(0.0095, 0.0108, 0.016, 28), 'dark', a, b, 0.011, { tint: 2 });
      for (let k = 0; k < 16; k++) {
        const t = (k / 16) * 6.283;
        put(rbox(0.0145, 0.0014, 0.0014, 0.0004), 'black', a, b, 0.011, { dy: Math.cos(t) * 0.0104, dz: Math.sin(t) * 0.0104, rot: [0, 0, 0] });
      }
      put(rbox(0.001, 0.009, 0.0018, 0.0003), 'mwhite', a, b, 0.0195, { dy: 0.004, rot: [0, 0, 0] });
    }
    {
      const [y0, z0] = at(ru ? 779 : 75, 612),
        [y1, z1] = at(ru ? 779 : 75, 690);
      rod(D, [0.004, y0, z0], [0.03, y1, z1], 0.0045, 'steel', 12, 0.7);
      D.geom(cyl(0.014, 0.014, 0.012, 28), 'glassk', { pos: [0.034, y1 - 0.004, z1], rot: [Math.PI / 2, 0, 0], tint: 6 });
      D.geom(cyl(0.0145, 0.0145, 0.004, 28), 'mwhite', { pos: [0.034, y1 - 0.004, z1], rot: [Math.PI / 2, 0, 0], tint: 0.8 });
    }
    for (const a of ru ? [86, 234] : []) {
      const [y, z] = at(a, 652);
      D.geom(
        lathe(
          [
            [(0.0265 * W) / 0.34, 0],
            [(0.03 * W) / 0.34, 0],
            [(0.03 * W) / 0.34, 0.006],
            [(0.0275 * W) / 0.34, 0.008],
            [(0.0265 * W) / 0.34, 0.002],
          ],
          40,
        ),
        'dark',
        { pos: [0, y, z], rot: [0, 0, -Math.PI / 2], tint: 2 },
      );
    }
    D.map((x, y, z) => [cx + x * Math.cos(ph) - y * Math.sin(ph), cyy + x * Math.sin(ph) + y * Math.cos(ph), z]);
    S.add(D);
  }
  // cuadros de mando en las paredes laterales, delante del piloto
  for (const s of [-1, 1])
    for (const [i, X] of [xp + 0.285, xp + 0.575].entries()) {
      const bw = 0.255,
        y1 = sill(X) - 0.175,
        y0 = cy + 0.015,
        bh = Math.min(0.205, y1 - y0);
      if (bh < 0.1) continue;
      const Y = (y0 + y1) / 2,
        zw = w(X) * 0.955 - 0.012,
        k = (s > 0 ? 1 : 4) + i,
        q = Math.min(1, bh / ((bw * 260) / 340)),
        pyt = 237,
        ph2 = 260 * q;
      S.geom(rbox(bw + 0.012, bh + 0.012, 0.03, 0.004, 2), 'grey', { pos: [X, Y, s * zw], tint: 0.42 });
      const cX = (k % 3) * 340,
        cY = ((k / 3) | 0) * 512,
        zi = s * (zw - 0.0165);
      P.push({ k, c: [X, Y, zi], u: [-s * bw, 0, 0], v: [0, bh, 0], rc: [cX / 2048, 1 - (cY + pyt + ph2) / 1024, (cX + 340) / 2048, 1 - (cY + pyt) / 1024] });
      const pt = (a, b) => [X - s * (a / 340 - 0.5) * bw, Y + (0.5 - (b - pyt) / ph2) * bh];
      for (const a of [95, 245]) {
        const [x, y] = pt(a, pyt + 77);
        S.geom(cyl(0.0085, 0.01, 0.016, 22), 'dark', { pos: [x, y, zi - s * 0.008], rot: [Math.PI / 2, 0, 0], tint: 2 });
        S.geom(rbox(0.0016, 0.009, 0.001, 0.0003), 'mwhite', { pos: [x, y + 0.003, zi - s * 0.0166] });
      }
      if (ph2 > 230)
        for (let j = 0; j < 5; j++) {
          const [x, y] = pt(48 + j * 61, 385 + 68),
            up = j % 2 ? 1 : -1;
          S.geom(cyl(0.006, 0.006, 0.004, 6), 'steel', { pos: [x, y, zi - s * 0.002], rot: [Math.PI / 2, 0, 0], tint: 0.6 });
          rod(S, [x, y, zi], [x, y + up * 0.008, zi - s * 0.018], 0.0021, 'steel', 8, 0.8);
          S.geom(new THREE.SphereGeometry(0.0036, 10, 8), j === 3 ? 'red' : 'steel', { pos: [x, y + up * 0.0085, zi - s * 0.019], tint: 0.9 });
        }
    }
  S.geom(rbox(0.2, 0.4, 0.2, 0.015), 'grey', { pos: [xp - 0.02, yf + 0.2, 0], tint: 0.3 });
  for (let i = 0; i < 6; i++) S.geom(rbox(0.004, 0.02, 0.15, 0.001), 'black', { pos: [xp + 0.081, yf + 0.08 + i * 0.045, 0] });
  const hood = [],
    xh = Math.max(x0 + 0.03, xp - 1.5),
    nf = 9; // el salpicadero cae con curva continua hasta el parabrisas y muere contra los largueros
  for (let i = 0; i <= 32; i++) {
    const a = (i / 32) * Math.PI,
      co = Math.cos(a),
      sn = Math.sin(a) ** 0.6,
      r = [
        [xp + 0.075, yp + 0.008 + sn * 0.055, co * W],
        [xp + 0.082, yp + 0.016 + sn * 0.056, co * W * 1.005],
        [xp + 0.07, yp + 0.024 + sn * 0.055, co * W],
      ];
    for (let k = 1; k <= nf; k++) {
      const t = k / nf,
        x = lerp(xp + 0.02, xh, t),
        e = t * t * (3 - 2 * t),
        ws = w(x) * 0.985,
        yb = Math.min(yp + 0.03, sill(x) - 0.02),
        yc = lerp(yp + 0.03, Math.min(lerp(sill(x), top(x), 0.16), yp + 0.03), e);
      r.push([x, lerp(yb, yc, 1) + sn * lerp(0.05, 0.012, e) - (1 - sn) * Math.max(0, yc - yb) * e, co * lerp(W, ws, Math.min(1, t * 2.2))]);
    }
    hood.push(r);
  }
  S.grid(hood, { center: [xp - 0.1, yp - 0.4, 0], tag: 'leather', tint: 0.7 });
  S.grid(hood, { center: [xp - 0.1, yp - 0.4, 0], tag: 'black', inv: true });
  for (const f of [0.5])
    hose(
      S,
      hood.map(r => [r[2][0] - 0.012, r[2][1] + 0.0025, r[2][2]]),
      0.0016,
      'strap',
      60,
      4,
      2,
    );
  for (const s of [-1, 1]) {
    // mejillas del salpicadero: bajan desde la visera hasta morir en el larguero
    const L = f35 ? 0.34 : ru ? 0.3 : 0.44,
      G = [],
      n = 16;
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        x = xp + 0.055 + t * L,
        e = t * t * (3 - 2 * t),
        Wx = w(x),
        yk = sill(x),
        yT = lerp(yp + 0.016, yk + 0.03, e),
        zT = lerp(W * 1.0, Wx * 0.985, e),
        r = [];
      const zi = lerp(W * 0.93, Wx * 0.978, e);
      r.push([x - 0.01, yk + 0.02, s * (Wx + 0.01)]);
      for (let k = 0; k <= 6; k++) {
        const a = Math.PI * (k / 6),
          m = (zT + zi) / 2,
          h = Math.max(0.004, (zT - zi) / 2 + 0.01);
        r.push([x, yT - 0.01 + Math.sin(a) * 0.012, s * (m + Math.cos(a) * h)]);
      }
      r.push([x, yT - lerp(0.045, 0.02, e), s * (zi + 0.004)], [x, Math.min(yT - 0.03, yk - 0.02), s * (Wx - 0.003)]);
      G.push(r);
    }
    S.grid(G, { center: [xp + 0.2, yp - 0.6, 0], tag: f35 ? 'ck35' : ru ? 'ck57' : 'ck22', tint: f35 ? 0.8 : 0.55 });
    S.grid(G, { center: [xp + 0.2, yp - 0.6, 0], tag: 'black', inv: true, tint: 1.6 });
    hose(
      S,
      G.map(r => [r[5][0], r[5][1] + 0.003, r[5][2]]),
      0.0014,
      'strap',
      40,
      4,
      1.6,
    );
  }
  for (const s of [-1, 1]) {
    S.geom(rbox(0.2, 0.02, 0.09, 0.006), 'steel', { pos: [xp - 0.28, yf + 0.06, s * 0.12], rot: [0, 0, 0.7], tint: 0.6 });
    for (let i = 0; i < 4; i++)
      S.geom(rbox(0.008, 0.006, 0.085, 0.002), 'black', { pos: [xp - 0.22 - i * 0.035, yf + 0.025 + i * 0.03, s * 0.12], rot: [0, 0, 0.7] });
  }
  return P;
}

/* ---------- serigrafía de paneles ---------- */
const RU = {
  EW: 'РЭБ',
  CMDS: 'АПП',
  ECM: 'ПОМЕХИ',
  ECS: 'СКВ',
  ILS: 'ПОСАД',
  DATALINK: 'ОБМЕН',
  'EXT LT': 'АНО',
  BIT: 'ВСК',
  'INT LT': 'СВЕТ',
  DEFOG: 'ОБДУВ',
  'GND TEST': 'НАЗ КОНТР',
  CB: 'АЗС',
  HI: 'БОЛ',
  BOTH: 'ОБА',
  STBY: 'РЕЗ',
  L: 'Л',
  R: 'П',
  MASTER: 'ГЛАВН',
  ARM: 'ВЫКЛ',
  FIRE: 'ПОЖАР',
  'L ENG': 'ЛЕВ ДВ',
  'R ENG': 'ПР ДВ',
  APU: 'ВСУ',
  'A/A': 'В-В',
  'A/G': 'В-П',
  MODE: 'РЕЖИМ',
  EMIS: 'ИЗЛУЧ',
  LIM: 'ОГР',
  CANOPY: 'ФОНАРЬ',
  UNLKD: 'ОТКРЫТ',
  CAUTION: 'ОТКАЗ',
  'LDG GEAR': 'ШАССИ',
  UP: 'УБР',
  DN: 'ВЫП',
  NOSE: 'НОС',
  LEFT: 'ЛЕВ',
  RIGHT: 'ПРАВ',
  EMER: 'АВАР',
  JETT: 'СБРОС',
  'CABIN ALT': 'ВЫС КАБ',
  'HYD PSI': 'ГИДРО',
  'L GEN': 'ГЕН Л',
  'R GEN': 'ГЕН П',
  BATT: 'АККУМ',
  INS: 'ИНС',
  ANTISKID: 'АВТ ТОРМ',
  HOOK: 'ПАРАШЮТ',
  'PARK BRK': 'СТ ТОРМ',
  'LDG LT': 'ФАРЫ',
  'PROBE HT': 'ОБОГРЕВ',
  'ANTI ICE': 'ПОС',
  EPU: 'АЭС',
  OBOGS: 'КИСЛ',
  FLAPS: 'ЗАКР',
  'FUEL DUMP': 'СЛИВ',
  STROBE: 'МАЯК',
  ON: 'ВКЛ',
  NORM: 'НОРМ',
  AUTO: 'АВТ',
  OFF: 'ОТКЛ',
  MAN: 'РУЧН',
  RESET: 'СБРОС',
  TEST: 'КОНТР',
  ENGINE: 'ДВИГ',
  FUEL: 'ТОПЛ',
  COMM: 'СВЯЗЬ',
  IFF: 'ГОСОП',
  OXYGEN: 'КИСЛ',
  'ANTI-G': 'ППК',
  ELEC: 'ЭЛ',
  HYD: 'ГИДРО',
  SEAT: 'КРЕСЛО',
  TEMP: 'ТЕМП',
  MAX: 'МАКС',
  SAFE: 'ПРЕД',
  READY: 'ГОТОВ',
  CAUT: 'ВНИМ',
  FAULT: 'ОТКАЗ',
  AVAIL: 'ГОТОВ',
};
const texs = {};
/** Mandos giratorios del cuadro frontal a los lados de las pantallas: [x, y (px del cuadro), rótulo, divisiones]. */
const SIDEK = {
  f22: [
    [56, 230, 'BRT', 8],
    [56, 350, 'HUD', 6],
    [56, 470, 'VOL', 8],
    [968, 230, 'CON', 8],
    [968, 350, 'FLD', 6],
    [968, 470, 'TMP', 8],
  ],
  f35: [],
  su57: [],
};
export function panelTexture(kind = 'f22') {
  if (texs[kind]) return texs[kind];
  let tex;
  const ru = kind === 'su57';
  const N = 1024,
    c = document.createElement('canvas');
  c.width = 2 * N;
  c.height = N;
  const g = c.getContext('2d');
  if (ru) {
    const ft = g.fillText.bind(g);
    g.fillText = (t, a, b, m) => ft(RU[t] || t, a, b, m);
  }
  let r = 9;
  const R = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const F = (s, w = 600) => {
    g.font = `${w} ${s}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
  };
  const scr = (x, y, d = 9) => {
    g.fillStyle = '#0b0c0d';
    g.beginPath();
    g.arc(x, y, d, 0, 7);
    g.fill();
    g.fillStyle = '#7d8082';
    g.beginPath();
    g.arc(x, y, d * 0.68, 0, 7);
    g.fill();
    g.strokeStyle = '#1a1b1c';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x - d * 0.4, y - d * 0.4);
    g.lineTo(x + d * 0.4, y + d * 0.4);
    g.moveTo(x + d * 0.4, y - d * 0.4);
    g.lineTo(x - d * 0.4, y + d * 0.4);
    g.stroke();
  };
  const box = (x, y, w, h, t) => {
    const G = g.createLinearGradient(x, y, x, y + h);
    G.addColorStop(0, '#484c4f');
    G.addColorStop(1, '#383c3f');
    g.fillStyle = '#090a0a';
    g.fillRect(x - 3, y - 3, w + 6, h + 6);
    g.fillStyle = G;
    g.fillRect(x, y, w, h);
    g.strokeStyle = 'rgba(255,255,255,.12)';
    g.lineWidth = 2;
    g.strokeRect(x + 2, y + 2, w - 4, h - 4);
    for (const [a, b] of [
      [14, 14],
      [w - 14, 14],
      [14, h - 14],
      [w - 14, h - 14],
    ])
      scr(x + a, y + b, 7);
    if (t) {
      g.fillStyle = '#d9ded6';
      F(13.5, 700);
      g.textAlign = 'center';
      g.fillText(t, x + w / 2, y + 22);
    }
  };
  const L = [
    ['ENGINE', 'FUEL', 'APU', 'ECS'],
    ['COMM', 'IFF', 'ILS', 'DATALINK'],
    ['EXT LT', 'OXYGEN', 'ANTI-G', 'BIT'],
    ['EW', 'CMDS', 'JETT', 'ECM'],
    ['INT LT', 'DEFOG', 'TEMP', 'SEAT'],
    ['ELEC', 'HYD', 'GND TEST', 'CB'],
  ];
  const dial = (x, y, rr, n) => {
    g.strokeStyle = '#cfd4cc';
    g.lineWidth = 2.5;
    for (let i = 0; i <= n; i++) {
      const a = 2.4 + (i / n) * 4.6;
      g.beginPath();
      g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      g.lineTo(x + Math.cos(a) * rr * 1.18, y + Math.sin(a) * rr * 1.18);
      g.stroke();
    }
    g.fillStyle = '#cfd4cc';
    F(10);
    g.textAlign = 'center';
    for (const [i, t] of [
      [0, 'OFF'],
      [n, 'MAX'],
    ]) {
      const a = 2.4 + (i / n) * 4.6;
      g.fillText(t, x + Math.cos(a) * rr * 1.75, y + Math.sin(a) * rr * 1.45 + 4);
    }
  };
  for (let k = 0; k < 6; k++) {
    const X = (k % 3) * 340,
      Y = ((k / 3) | 0) * 512;
    g.fillStyle = '#25282a';
    g.fillRect(X, Y, 340, 512);
    const h = [128, 104, 148, 112];
    let y = Y + 5;
    h.forEach((q, i) => {
      box(X + 8, y, 324, q - 8, L[k][i]);
      g.fillStyle = '#cfd4cc';
      F(12);
      g.textAlign = 'center';
      for (let j = 0; j < 5; j++) {
        const xx = X + 48 + j * 61;
        g.fillText(['ON', 'NORM', 'ARM', 'AUTO', 'RESET', 'MAN', 'EMER', 'TEST', 'HI', 'BOTH'][(i * 3 + j + k * 2) % 10], xx, y + q - 18);
        if (i === 3) g.fillText(['OFF', 'L', 'SAFE', 'R', 'STBY'][(i + j) % 5], xx, y + 46);
      }
      if (i === 0 || i === 2) {
        dial(X + 95, y + q * 0.52, 24, 6);
        dial(X + 245, y + q * 0.52, 24, 8);
      }
      if (i === 1)
        for (let j = 0; j < 4; j++) {
          g.fillStyle = ['#1d6b3a', '#7a5a12', '#1d6b3a', '#30343a'][(j + k) % 4];
          g.fillRect(X + 40 + j * 66, y + 27, 52, 17);
          g.fillStyle = '#e9efe6';
          F(11, 700);
          g.fillText(['AVAIL', 'CAUT', 'READY', 'FAULT'][(j + k) % 4], X + 66 + j * 66, y + 40);
        }
      y += q;
    });
  }
  // cuadro frontal 1024×1024 (u: derecha del piloto)
  {
    const X = N;
    g.fillStyle = '#292c2f';
    g.fillRect(X, 0, N, N);
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = `rgba(255,255,255,${R() * 0.03})`;
      g.fillRect(X + R() * N, R() * N, 2, 2);
    }
    g.textAlign = 'center';
    const seam = (x, y, w, h) => {
      g.strokeStyle = '#08090a';
      g.lineWidth = 3;
      g.strokeRect(X + x, y, w, h);
      g.strokeStyle = 'rgba(255,255,255,.07)';
      g.lineWidth = 1.5;
      g.strokeRect(X + x + 3, y + 3, w - 6, h - 6);
      for (const [a, b] of [
        [13, 13],
        [w - 13, 13],
        [13, h - 13],
        [w - 13, h - 13],
      ])
        scr(X + x + a, y + b, 5);
    };
    const ann = (x, y, a, b, on) => {
      g.fillStyle = '#060707';
      g.fillRect(X + x - 40, y, 80, 44);
      g.fillStyle = on || '#141618';
      g.fillRect(X + x - 36, y + 4, 72, 36);
      g.fillStyle = on ? '#f3ead2' : '#5d6266';
      F(12.5, 700);
      g.fillText(a, X + x, y + 19);
      g.fillText(b, X + x, y + 34);
    };
    if (ru) {
      seam(10, 14, 1004, 92);
      [
        ['MASTER', 'ARM', '#7a1d12'],
        ['FIRE', 'L ENG'],
        ['FIRE', 'R ENG'],
        ['APU', 'FIRE'],
        ['A/A', 'MODE', '#1f6a3a'],
        ['A/G', 'MODE'],
        ['EMIS', 'LIM'],
        ['CANOPY', 'UNLKD'],
        ['MASTER', 'CAUTION', '#8a6410'],
      ].forEach((q, i) => ann(76 + i * 109, 38, ...q));
    } else if (kind === 'f22') {
      // panel integrado de control: dos pantallas de cabecera y teclado central
      seam(10, 14, 1004, 118);
      const ufd = (x, L) => {
        g.fillStyle = '#050606';
        g.fillRect(X + x, 24, 236, 98);
        g.fillStyle = '#02120a';
        g.fillRect(X + x + 6, 30, 224, 86);
        g.textAlign = 'left';
        F(17, 700);
        L.forEach((t, i) => {
          g.fillStyle = i === 3 ? '#ffd34d' : '#52ff9a';
          g.fillText(t, X + x + 14, 50 + i * 20);
        });
        g.textAlign = 'center';
      };
      ufd(96, ['COM1  305.00  AM', 'COM2  124.35  FM', 'TCN 067X   ILS 109.5', 'IFF  M4  NORM']);
      ufd(692, ['ICAWS        0', 'FUEL TOT   11.8', 'BINGO       4.5', 'STBY  APU READY']);
      ann(52, 34, 'MASTER', 'CAUT', '#8a6410');
      ann(52, 84, 'FIRE', 'APU');
      ann(972, 34, 'A/A', 'MODE', '#1f6a3a');
      ann(972, 84, 'FIRE', 'ENG');
      for (let r = 0; r < 3; r++)
        for (let i = 0; i < 6; i++) {
          const x = 368 + i * 58,
            y = 26 + r * 33;
          g.fillStyle = '#060707';
          g.fillRect(X + x - 25, y, 50, 29);
          g.fillStyle = '#34383b';
          g.fillRect(X + x - 22, y + 2, 44, 24);
          g.fillStyle = '#e6ebe3';
          F(i > 0 && i < 4 ? 17 : 11, 700);
          g.fillText(
            [
              ['COM', '1', '2', '3', 'NAV', 'STPT'],
              ['IFF', '4', '5', '6', 'ALT', 'HUD'],
              ['A/P', '7', '8', '9', '0', 'ENT'],
            ][r][i],
            X + x,
            y + 20,
          );
        }
    } else {
      seam(10, 14, 1004, 60);
      g.fillStyle = '#5d6266';
      ann(70, 22, 'MASTER', 'CAUT', '#8a6410');
      ann(954, 22, 'FIRE', 'ENG');
    }
    if (kind === 'f22') seam(10, 140, 1004, 416);
    else seam(10, 116, 1004, 440);
    for (const q of SIDEK[kind]) {
      const [a, b, t, n] = q;
      g.strokeStyle = '#cfd4cc';
      dial(X + a, b, 23, n);
      g.fillStyle = '#d9ded6';
      F(13, 700);
      g.textAlign = 'center';
      g.fillText(t, X + a, b - 44);
    }
    // tren de aterrizaje y armamento a la izquierda; relojes de reserva a la derecha
    g.save();
    g.translate(ru ? 704 : 0, 0);
    seam(10, 566, 300, 168);
    g.fillStyle = '#0b0c0d';
    g.fillRect(X + 48, 600, 54, 112);
    g.fillStyle = '#8e9294';
    g.fillRect(X + 69, 612, 12, 70);
    g.fillStyle = '#c9cdca';
    g.beginPath();
    g.arc(X + 75, 690, 19, 0, 7);
    g.fill();
    g.fillStyle = '#d9ded6';
    F(14, 700);
    g.fillText('LDG GEAR', X + 75, 592);
    F(12);
    g.fillText('UP', X + 124, 622);
    g.fillText('DN', X + 124, 704);
    for (const [a, b, t] of [
      [190, 622, 'NOSE'],
      [160, 676, 'LEFT'],
      [220, 676, 'RIGHT'],
    ]) {
      g.fillStyle = '#0b0c0d';
      g.beginPath();
      g.arc(X + a, b, 14, 0, 7);
      g.fill();
      g.fillStyle = '#17402a';
      g.beginPath();
      g.arc(X + a, b, 10, 0, 7);
      g.fill();
      g.fillStyle = '#aeb4ae';
      F(10);
      g.fillText(t, X + a, b + 28);
    }
    g.fillStyle = '#c0a21a';
    g.fillRect(X + 252, 600, 40, 112);
    g.fillStyle = '#111';
    for (let i = 0; i < 5; i++) {
      g.save();
      g.beginPath();
      g.rect(X + 252, 600, 40, 112);
      g.clip();
      g.translate(X + 252, 600 + i * 28);
      g.rotate(-0.7);
      g.fillRect(-20, 0, 90, 9);
      g.restore();
    }
    g.fillStyle = '#5e1510';
    g.fillRect(X + 259, 632, 26, 48);
    g.fillStyle = '#eadfce';
    F(9, 700);
    g.fillText('EMER', X + 272, 653);
    g.fillText('JETT', X + 272, 665);
    g.restore();
    g.save();
    g.translate(ru ? -704 : 0, 0);
    seam(714, 566, 300, 168);
    if (kind !== 'su57') {
      const cx = X + 864,
        cy = 650;
      g.fillStyle = '#050606';
      g.fillRect(cx - 74, cy - 74, 148, 148);
      g.save();
      g.beginPath();
      g.rect(cx - 62, cy - 62, 124, 124);
      g.clip();
      g.fillStyle = '#2f7fc4';
      g.fillRect(cx - 62, cy - 62, 124, 66);
      g.fillStyle = '#7a4a1c';
      g.fillRect(cx - 62, cy + 4, 124, 62);
      g.strokeStyle = '#fff';
      g.lineWidth = 2;
      for (const [y, w] of [
        [4, 62],
        [-14, 14],
        [-32, 24],
        [22, 14],
        [40, 24],
      ]) {
        g.beginPath();
        g.moveTo(cx - w, cy + y);
        g.lineTo(cx + w, cy + y);
        g.stroke();
      }
      g.fillStyle = '#0a0b0c';
      g.fillRect(cx - 62, cy - 10, 34, 20);
      g.fillRect(cx + 26, cy - 10, 36, 20);
      g.fillStyle = '#7dffb0';
      F(12, 700);
      g.fillText('0', cx - 45, cy + 5);
      g.fillText('0.1', cx + 44, cy + 5);
      g.restore();
      g.fillStyle = '#d9ded6';
      F(11, 700);
      g.fillText('STBY', X + 756, 596);
    } else
      for (const [x, t, a] of [
        [790, 'CABIN ALT', 1.1],
        [938, 'HYD PSI', -0.6],
      ]) {
        g.fillStyle = '#050606';
        g.beginPath();
        g.arc(X + x, 652, 56, 0, 7);
        g.fill();
        g.strokeStyle = '#6f7477';
        g.lineWidth = 5;
        g.stroke();
        g.strokeStyle = '#dfe4dc';
        g.lineWidth = 2;
        g.fillStyle = '#dfe4dc';
        F(11, 600);
        for (let i = 0; i <= 20; i++) {
          const q = 2.36 + (i / 20) * 4.71,
            r0 = i % 4 ? 45 : 40;
          g.beginPath();
          g.moveTo(X + x + Math.cos(q) * r0, 652 + Math.sin(q) * r0);
          g.lineTo(X + x + Math.cos(q) * 50, 652 + Math.sin(q) * 50);
          g.stroke();
          if (!(i % 4)) g.fillText(i / 4, X + x + Math.cos(q) * 30, 656 + Math.sin(q) * 30);
        }
        F(8.5);
        g.fillText(t, X + x, 636);
        g.lineWidth = 4;
        g.strokeStyle = '#f2f4ee';
        g.beginPath();
        g.moveTo(X + x - Math.cos(a) * 8, 652 + Math.sin(a) * 8);
        g.lineTo(X + x + Math.cos(a) * 38, 652 - Math.sin(a) * 38);
        g.stroke();
        g.fillStyle = '#222';
        g.beginPath();
        g.arc(X + x, 652, 6, 0, 7);
        g.fill();
      }
    g.restore();
    seam(320, 566, 384, 168);
    g.fillStyle = '#0a0b0c';
    for (let i = 0; i < 8; i++) g.fillRect(X + 356, 594 + i * 15, 312, 6);
    seam(10, 744, 1004, 270);
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < 9; i++) {
        const x = X + 74 + i * 109,
          y = 790 + j * 118;
        if (i === 4) continue;
        g.fillStyle = '#0c0d0e';
        g.beginPath();
        g.arc(x, y + 20, 11, 0, 7);
        g.fill();
        g.strokeStyle = '#85898b';
        g.lineWidth = 3;
        g.stroke();
        g.strokeStyle = '#c7cbcd';
        g.lineWidth = 6;
        g.beginPath();
        g.moveTo(x, y + 20);
        g.lineTo(x + 3, y + (i % 3 ? 2 : 38));
        g.stroke();
        g.fillStyle = '#c4cac2';
        F(12.5);
        g.fillText(
          [
            ['L GEN', 'R GEN', 'BATT', 'INS', '', 'ANTISKID', 'HOOK', 'PARK BRK', 'LDG LT'],
            ['PROBE HT', 'ANTI ICE', 'EPU', 'OBOGS', '', 'CANOPY', 'FLAPS', 'FUEL DUMP', 'STROBE'],
          ][j][i],
          x,
          y - 12,
        );
        g.fillStyle = '#8c928c';
        F(10.5);
        g.fillText(['ON', 'NORM', 'AUTO'][(i + j) % 3], x, y + 52);
      }
  }
  tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.onUpdate = () => {
    c.width = c.height = 1;
    tex.onUpdate = null;
  };
  return (texs[kind] = tex);
}
export function panelGeometry(list) {
  const P = [],
    U = [],
    N = [],
    I = [];
  for (const q of list) {
    const b = P.length / 3,
      u = q.u,
      v = q.v,
      n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
      l = Math.hypot(...n),
      rc = q.rc ? q.rc : q.k === 6 ? [0.5, 0, 1, 1] : [((q.k % 3) * 340) / 2048, q.k < 3 ? 0.5 : 0, ((q.k % 3) * 340 + 340) / 2048, q.k < 3 ? 1 : 0.5];
    for (const [a, e] of [
      [-0.5, -0.5],
      [0.5, -0.5],
      [0.5, 0.5],
      [-0.5, 0.5],
    ]) {
      P.push(...q.c.map((c, k) => c + u[k] * a + v[k] * e));
      N.push(...n.map(t => t / l));
      U.push(lerp(rc[0], rc[2], a + 0.5), lerp(rc[1], rc[3], e + 0.5));
    }
    I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  return g;
}
/** Marcos de pantalla con teclas de función. */
export function bezels(screens) {
  const S = new Soup();
  for (const s of screens) {
    const D = new Soup(),
      w = s.w,
      h = s.h,
      b = s.k === 4 ? 0.012 : 0.02;
    for (const k of [-1, 1]) {
      D.geom(rbox(0.022, b, w + b * 2, 0.004, 2), 'dark', { pos: [0, k * (h / 2 + b / 2), 0], tint: 1.7 });
      D.geom(rbox(0.022, h, b, 0.004, 2), 'dark', { pos: [0, 0, k * (w / 2 + b / 2)], tint: 1.7 });
    }
    if (s.k !== 4) {
      const nw = Math.max(4, Math.round(w / 0.038)),
        nh = Math.max(4, Math.round(h / 0.038));
      for (const k of [-1, 1]) {
        for (let i = 0; i < nw; i++)
          D.geom(rbox(0.008, 0.0105, 0.0135, 0.002), 'lgrey', { pos: [0.012, k * (h / 2 + b / 2), ((i + 0.5) / nw - 0.5) * w], tint: 0.35 });
        for (let i = 0; i < nh; i++)
          D.geom(rbox(0.008, 0.0135, 0.0105, 0.002), 'lgrey', { pos: [0.012, ((i + 0.5) / nh - 0.5) * h, k * (w / 2 + b / 2)], tint: 0.35 });
      }
    }
    const a = 0.16,
      c = Math.cos(a),
      q = Math.sin(a);
    D.map((x, y, z) => [s.pos[0] + x * c - y * q, s.pos[1] + x * q + y * c, s.pos[2] + z]);
    S.add(D);
  }
  return S;
}
