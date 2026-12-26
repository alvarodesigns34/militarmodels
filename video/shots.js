// Guion de planos. Cada plano es una función del tiempo: aviones, aire, luz y cámara. Composición pensada para 9:16.
import { clamp, lerp } from '../src/geo.js';
import { Trails, salvo } from './fx.js';
import { CUT } from './beats.js';

const D = Math.PI / 180,
  sm = (a, b, x) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  },
  out = (u, k = 3) => 1 - Math.pow(1 - clamp(u), k),
  inn = (u, k = 3) => Math.pow(clamp(u), k),
  mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k)),
  sin = Math.sin;
/** Tiempo deformado: integra una velocidad definida por claves [t, velocidad] unidas con curva suave. */
const ramp = keys => t => {
  let o = 0;
  const N = 60;
  for (let i = 0; i < N; i++) {
    const x = ((i + 0.5) / N) * t;
    let v = keys[keys.length - 1][1];
    for (let k = 0; k < keys.length - 1; k++)
      if (x < keys[k + 1][0]) {
        v = lerp(keys[k][1], keys[k + 1][1], sm(keys[k][0], keys[k + 1][0], x));
        break;
      }
    o += (v * t) / N;
  }
  return o;
};
/** Cámara en órbita: az 0 = delante del morro, 90 = babor, 180 = detrás. */
const orb = (T, az, el, R) => [T[0] - R * Math.cos(el * D) * Math.cos(az * D), T[1] + R * Math.sin(el * D), T[2] + R * Math.cos(el * D) * Math.sin(az * D)];
/** Vibración de cámara en mano o de montura aérea, en metros. */
const hand = (t, k, f = 1) => [
  k * (sin(t * 7.1 * f) + 0.5 * sin(t * 17.3 * f + 1)),
  k * (sin(t * 8.3 * f + 2) + 0.5 * sin(t * 19.7 * f)),
  k * (sin(t * 6.7 * f + 4) + 0.5 * sin(t * 21.1 * f + 3)),
];
const add = (a, b) => a.map((v, i) => v + b[i]);
const fx = r => (r.fx ||= new Trails(r.a.scene));
const air = (r, t, v, alt = 0, z = 0, x0 = 0) => r.air.u.uO.value.set(x0 - v * t, alt, z);
const bolt = (r, k, p = [900, 60, 200]) =>
  r.air.u.uBo.value.set(...p, k * 0.12).add({ x: r.air.u.uO.value.x, y: r.air.u.uO.value.y, z: r.air.u.uO.value.z, w: 0 });
/** Relámpago: dos descargas y cola. */
const zap = s => (s < 0 ? 0 : Math.exp(-s * 22) + 0.7 * (s > 0.07 ? Math.exp(-(s - 0.07) * 9) : 0));
const lights = (r, o, ids = ['f22', 'f35', 'su57']) => ids.forEach(i => r.J[i].aero.set(o));
const strobe = (t, p = 1.1, o = 0) => {
  const x = (((t + o) % p) + p) % p;
  return x < 0.05 || (x > 0.12 && x < 0.17) ? 5 : 0;
};
/** Barrido de las tiras de luz del estudio alrededor del avión. */
const sweep = (r, a, k = 1, rim = 0) => {
  r.a.scene.environmentRotation.set(a, 0, 0);
  r.a.scene.environmentIntensity = r.a.look.env * k * 1.25;
  r.a.sun.intensity = 0.05;
  r.a.rim.intensity = rim;
};
const dark = {
  subs: 0.8,
  set: 'studio',
  night: true,
  look: { ex: 1.25, con: 0.45, vig: 0.4, sat: 0.55, bl: 0.24, rimCol: [1, 0.06, 0.04], rimDir: [30, 8, 14] },
};
const abOn = [1, 1, 'ab'];
const NIGHT = { city: 0.8, ch: 2700, look: { ex: 1.7, rim: 0.7, rimCol: [1, 0.55, 0.28], rimDir: [6, -20, 8] }, key: 'city' };

export const SHOTS = {
  /* ───────────── PHANTOM: la oscuridad ───────────── */
  p01: {
    ...dark,
    jets: ['f22'],
    run(r, t, u) {
      sweep(r, lerp(-1.5, 0.35, out(u, 2)), 1.5);
      const e = r.at('f22', mix([-1.6, 3.2, 2.5], [-0.4, 3.0, 2.0], out(u, 2)));
      r.cam(e, r.at('f22', [4.6, 2.55, 0.1]), 38, -8);
    },
  },
  p02: {
    ...dark,
    jets: ['f35'],
    run(r, t, u) {
      sweep(r, lerp(1.3, -0.5, out(u, 2)), 1.5);
      r.cam(r.at('f35', mix([-4.6, 0.75, -1.4], [-3.6, 0.85, -0.7], out(u, 2))), r.at('f35', [3, 1.95, 0]), 50, 5);
    },
  },
  p03: {
    ...dark,
    jets: ['su57'],
    run(r, t, u) {
      sweep(r, lerp(-0.9, 1.1, out(u, 2)), 1.5, 0.5);
      r.cam(r.at('su57', mix([27, 3.1, 6.5], [25.5, 3.5, 5.0], out(u, 2))), r.at('su57', [15.2, 2.75, 0.4]), 44, 7);
    },
  },
  p04: {
    set: 'cielo',
    air: ['tormenta', 'dentro', { d: [60, 700, 0.56, 0.02], c: [2600, 560, 110, 0.5], look: { env: 0.2, sun: 0.0, ex: 1.5 }, key: 'v' }],
    run(r, t, u) {
      air(r, t, 60, 0, 900);
      const x = lerp(13, -6, u);
      r.put('f22', [x - 8, 40, 0], 0, 3, 0);
      r.put('f35', [x + 12, 39, 7.8], 0, 3, 0);
      r.put('su57', [x + 12, 41, -8], 0, 3, 0);
      bolt(r, 2.2 * zap(t - 0.08) + 4 * zap(t - 0.43), [x + 60, 380, 40]);
      lights(r, { nav: 1.2, bea: strobe(t, 0.43, 0.1) });
      r.cam([4, 0, 0.5], [3, 40, 0], 56, 90);
    },
  },
  p05: {
    set: 'cielo',
    air: ['tormenta', 'dentro', { d: [-700, -30, 0.62, 0.02], look: { env: 0.35, sun: 0.25, ex: 1.5 }, key: 'lo' }],
    gear: 1,
    run(r, t, u) {
      air(r, t, 90);
      const k = inn(u, 1.4),
        d = lerp(150, 58, k);
      r.put('f22', [d, 0, 0], 0, 5, 0);
      r.put('f35', [d + 15, 2.2, 13.5], 0, 5, 0);
      r.put('su57', [d + 15, 2.6, -14.5], 0, 5, 0);
      const L = i => sm(i * 0.36, i * 0.36 + 0.05, t - 0.05);
      [
        ['f22', 0],
        ['f35', 1],
        ['su57', 2],
      ].forEach(([id, i]) => r.J[id].aero.set({ land: 0.85 * L(i), nav: 0.35 * L(i) }));
      r.cam(add([0, -3, 0.5], hand(t, 0.03, 0.4)), [60, 0.2, 0], 34, 0);
    },
  },
  p06: {
    // «like a phantom»: revientan la nube de frente; luego, cámara lenta
    set: 'cielo',
    air: ['tormenta', 'dentro', { d: [-620, -14, 0.66, 0.03], c: [3600, 720, 105, 0.48], look: { env: 1.5, sun: 6, ex: 1.35 }, key: 'hero' }],
    eng: abOn,
    run(r, t, u) {
      const q = ramp([
          [0, 3.2],
          [0.3, 2.2],
          [0.55, 0.2],
          [1.7, 0.18],
          [2.14, 2.8],
        ])(t),
        k = out(q / 1.25, 2.4),
        x = lerp(130, 0, k) - 60 * inn((q - 1.3) / 1.2, 2);
      air(r, q, 120, lerp(-60, 10, k), 0, 340);
      r.put('f22', [x - 3, 0.6, 0], 0, 3, -5 + sin(q * 2) * 4, { pitch: 0.4 });
      r.put('f35', [x + 14, -8.4, -3.6], 3, 3, -14 + sin(q * 2.4) * 4, { pitch: 0.4 });
      r.put('su57', [x + 17, 11.2, 3.0], -3, 3, 9 + sin(q * 2.2 + 1) * 4, { pitch: 0.4 });
      bolt(r, 9 * zap(t - 0.02) + 6 * zap(t - 1.28) + 9 * zap(t - 1.71), [420, -60, -120]);
      lights(r, { v: 0.5, tr: 0.8, nav: 1.3, land: 0.35 * (1 - k), col: [0.8, 0.9, 1.1] });
      r.air.split = clamp(x + 24, 2, 180);
      r.cam(add([-32 + q * 2.5, -2.6, 6 - q * 1.5], hand(t, 0.05)), [4, 1.2, 0], 50, -7 + q * 4);
    },
  },
  p07: {
    ...dark,
    jets: ['f22'],
    eng: [1, 0.66, 'ab'],
    look: { ...dark.look, sat: 1.0, ex: 1.05, bl: 0.3 },
    run(r, t, u) {
      sweep(r, 0.5, 0.35);
      const e = mix([30.5, 1.0, 2.2], [28, 1.3, 1.2], out(u, 2));
      r.cam(add(r.at('f22', e), hand(t, 0.03, 2)), r.at('f22', [14, 2.35, 0]), 40, 0);
    },
  },
  p08: {
    set: 'cielo',
    air: ['noche', 'mar', { look: { env: 2.4, sun: 3, ex: 1.5, rim: 1.5, rimCol: [1, 0.2, 0.1], rimDir: [2, 1, 12] }, key: 'pil' }],
    jets: ['f35'],
    run(r, t) {
      air(r, t, 80);
      r.put('f35', [0, 0, 0], 0, 0, lerp(-6, 10, t * 2));
      r.cam(r.at('f35', [1.2 + t * 0.6, 3.25, 2.9]), r.at('f35', [3.7, 2.75, 0]), 32, -6);
    },
  },
  p09: {
    subs: 2,
    // noche sobre la ciudad: luces de posición, órbita y alabeo
    set: 'cielo',
    air: ['noche', 'nada', NIGHT],
    jets: ['f22'],
    run(r, t, u, d) {
      const q = ramp([
        [0, 2.2],
        [0.35, 0.5],
        [1.3, 0.45],
        [1.7, 2.6],
        [d, 1.2],
      ])(t);
      air(r, q, 95);
      const roll = lerp(-22, 88, sm(0.75, 2.3, q));
      r.put('f22', [0, 0, 0], 0, 2, roll, { roll: sm(0.7, 1.2, q) * (1 - sm(1.7, 2.3, q)) * 0.9, pitch: 0.25 });
      r.J.f22.aero.set({ nav: 1.5, bea: strobe(q, 0.62), tr: 0.25, col: [0.25, 0.3, 0.42] });
      const e = orb([0, 0, 0], lerp(28, 128, sm(0, 2.6, q)), lerp(30, 40, u), lerp(30, 26, u));
      r.cam(add(e, hand(t, 0.04)), [-0.5, -0.4, 0], 46, lerp(-14, 10, u));
    },
  },
  p10: {
    // «national anthem»: los tres, de frente, contraluz rojo
    ...dark,
    look: { ...dark.look, sat: 0.8, ex: 1.35 },
    run(r, t, u) {
      for (const [id, x, z] of [
        ['f22', 0, 0],
        ['f35', 17, 5.9],
        ['su57', 18, -6.6],
      ])
        r.put(id, [x, r.J[id].ac.cg[1], z]);
      sweep(r, lerp(-0.7, 0.5, out(u, 1.6)), 1.5, 3.2);
      r.cam(mix([-25, 0.7, 1.4], [-20, 1.1, 0.5], out(u, 2)), [4, 3.6, 0], 48, 0);
    },
  },
  p11: {
    // cobra del Su-57 con vapor, entre relámpagos
    set: 'cielo',
    air: ['tormenta', 'dentro', { d: [-420, 180, 0.62, 0.02], c: [2600, 620, 110, 0.5], look: { env: 1.35, sun: 3.0, ex: 1.3 }, key: 'cob' }],
    jets: ['su57'],
    eng: abOn,
    run(r, t, u, d) {
      const q = ramp([
        [0, 1.9],
        [0.3, 1.3],
        [0.55, 0.42],
        [1.35, 0.4],
        [1.7, 1.8],
      ])(t);
      air(r, q, 90 - 40 * sm(0.3, 0.9, q), 0, 0, 100);
      const p = 104 * sm(0.12, 0.85, q) * (1 - sm(1.35, 2.2, q));
      r.put('su57', [lerp(-4, 3, sm(0, 1, q)), p * 0.02, 0], 0, p + 2, sin(q * 3) * 3, { pitch: 1.0 - 1.6 * sm(1.0, 1.7, q) });
      r.J.su57.aero.set({ v: 1.7 * sm(0.15, 0.5, q) * (1 - sm(1.5, 2.3, q)), nav: 1, col: [0.75, 0.84, 1.0] });
      bolt(r, 6 * zap(t - 0.4) + 7 * zap(t - 1.29), [300, 90, -200]);
      r.cam(add(orb([0, 0, 0], lerp(42, 74, u), lerp(-10, 6, u), 27), hand(t, 0.07)), [0, 0.8, 0], 52, lerp(-8, 8, u));
    },
  },
  p12: {
    // bodega abierta: misiles
    set: 'cielo',
    air: [
      'tormenta',
      'dentro',
      { d: [-900, -200, 0.6, 0.02], look: { env: 2.2, sun: 2.0, ex: 1.35, rim: 3, rimCol: [1, 0.12, 0.06], rimDir: [10, -10, 10] }, key: 'bay' },
    ],
    jets: ['f22'],
    run(r, t, u) {
      air(r, t, 110);
      r.put('f22', [0, 0, 0], 0, 0, lerp(26, 40, u));
      for (const k of ['main', 'side']) r.J.f22.doorTo[k] = 1;
      r.J.f22.railTo = 1;
      r.J.f22.aero.set({ nav: 1 });
      r.cam(add(r.at('f22', mix([1.5, -4.2, 2.4], [3.6, -3.4, 1.8], out(u, 2))), hand(t, 0.02)), r.at('f22', [9.0, 1.5, 0.2]), 48, 24);
    },
  },
  p13: {
    set: 'cielo',
    air: ['noche', 'mar', { look: { env: 1.4, sun: 1.5, ex: 1.3 }, key: 'noz' }],
    jets: ['su57'],
    eng: [1, 0.72, 'ab'],
    run(r, t) {
      air(r, t, 110);
      r.put('su57', [0, 0, 0], 0, 0, 14);
      r.cam(add(r.at('su57', [28.5 - t * 4, 3.4, 4.2]), hand(t, 0.05, 2)), r.at('su57', [17.5, 2.2, 0.3]), 38, 12);
    },
  },
  p14: {
    subs: 2,
    // F-35 en persecución sobre la ciudad
    set: 'cielo',
    air: ['noche', 'nada', { ...NIGHT, ch: 1500 }],
    jets: ['f35'],
    eng: abOn,
    run(r, t, u, d) {
      const q = ramp([
        [0, 2.4],
        [0.35, 0.8],
        [1.2, 0.7],
        [1.5, 2.4],
        [d, 1.0],
      ])(t);
      const roll = 46 * sin(q * 2.0 + 0.3);
      air(r, q, 170, 0, -10 * sin(q * 2.0 + 1.6));
      r.put('f35', [0, 1.2 * sin(q * 1.7), 3 * sin(q * 2.0 - 0.9)], roll * 0.14, 3, roll, { roll: 0.9 * Math.cos(q * 2.0 + 0.3), pitch: 0.35 });
      r.J.f35.aero.set({ nav: 1.7, bea: strobe(q, 0.7), v: 0.12, tr: 0.35, col: [0.32, 0.34, 0.45] });
      r.cam(add([25.5 - 2.5 * u, 6.4, 1.6 * sin(q)], hand(t, 0.07)), [-8, -2.6, 0], 54, -roll * 0.28);
    },
  },
  p15: {
    subs: 2,
    // cenital en formación sobre la ciudad
    set: 'cielo',
    air: ['noche', 'nada', { ...NIGHT, ch: 2600 }],
    run(r, t, u) {
      air(r, t, 190);
      r.put('f22', [-10, 0, 0], 0, 2, 0);
      r.put('f35', [10, -1.5, 7.6 + 0.3 * sin(t * 3)], 0, 2, 0);
      r.put('su57', [11, -1.5, -8 + 0.3 * sin(t * 2.6)], 0, 2, 0);
      ['f22', 'f35', 'su57'].forEach((id, i) => r.J[id].aero.set({ nav: 1.8, bea: strobe(t, 0.857, i * 0.12), tr: 0.2, col: [0.3, 0.33, 0.42] }));
      r.cam(add([2 - 2 * u, 58 - 11 * out(u, 2), 0.01], hand(t, 0.03)), [1.9 - 2 * u, 0, 0], 48, lerp(-14, 5, out(u, 2)));
    },
  },
  // ráfaga a negra: detalles
  p16: {
    ...dark,
    jets: ['f22'],
    run: (r, t, u) => (sweep(r, lerp(-0.4, 0.4, u), 1.5), r.cam(r.at('f22', [8.2 - u, 1.0, 5.6]), r.at('f22', [11.6, 1.05, 1.6]), 40, 6)),
  },
  p17: {
    ...dark,
    jets: ['su57'],
    look: { ...dark.look, sat: 0.9 },
    run: (r, t, u) => (sweep(r, lerp(-0.2, 0.4, u), 0.8, 0.8), r.cam(r.at('su57', [-1.5 + u, 2.7, 0.9]), r.at('su57', [5, 2.65, 0]), 34, -5)),
  },
  p18: {
    ...dark,
    jets: ['f35'],
    bays: 1,
    run: (r, t, u) => (sweep(r, lerp(-0.2, 0.5, u), 1.7), r.cam(r.at('f35', [4.9 + u * 0.5, 0.35, 0.9]), r.at('f35', [8.6, 1.75, 0.75]), 56, -10)),
  },
  p19: {
    ...dark,
    jets: ['f22'],
    run: (r, t, u) => (sweep(r, lerp(0.2, 1.0, u), 1.5, 1), r.cam(r.at('f22', [24 - u, 5.4, -4.8]), r.at('f22', [16.2, 3.2, 0]), 40, -8)),
  },
  p20: {
    ...dark,
    jets: ['f35'],
    run: (r, t, u) => (sweep(r, lerp(-0.6, 0.2, u), 1.6, 1.5), r.cam(r.at('f35', [18.6 - u, 2.4, 1.5]), r.at('f35', [13.2, 1.9, 0]), 34, 9)),
  },
  p21: {
    ...dark,
    jets: ['su57'],
    bays: 1,
    run: (r, t, u) => (sweep(r, lerp(0.1, 0.7, u), 1.7, 1), r.cam(r.at('su57', [7.7 + u * 0.4, 0.3, 0.02]), r.at('su57', [11.2, 2.0, 0]), 62, 10)),
  },
  p22: {
    subs: 2,
    // picado: el F-22 cae hacia la ciudad
    set: 'cielo',
    air: ['noche', 'nada', { ...NIGHT, ch: 2300 }],
    jets: ['f22'],
    eng: abOn,
    run(r, t, u) {
      const q = t * lerp(0.8, 1.6, u);
      air(r, q, 160, -q * 90);
      r.put('f22', [0, 0, 0], 0, -52 + 10 * u, lerp(170, 20, sm(0, 0.75, t)), { pitch: 0.5, roll: -0.8 });
      r.J.f22.aero.set({ nav: 1.6, v: 0.25, tr: 0.7, col: [0.35, 0.38, 0.5] });
      r.cam(add([19, 21, 5], hand(t, 0.08)), [-2, -2, 0], 50, 34);
    },
  },
  p23: {
    // «no motion»: pasan rasantes; el montaje congela aquí
    set: 'cielo',
    air: ['tormenta', 'dentro', { d: [-520, -40, 0.62, 0.02], look: { env: 1.5, sun: 6, ex: 1.35 }, key: 'nm' }],
    eng: abOn,
    run(r, t) {
      const x = lerp(90, 0, out(t / 0.66, 1.6));
      air(r, t, 220);
      r.put('su57', [x - 2, 1.0, 0.5], 0, 3, -28, { pitch: 0.5 });
      r.put('f22', [x + 15, 9.5, -3.2], 0, 3, -20, { pitch: 0.5 });
      r.put('f35', [x + 15, -8.2, 3.4], 0, 3, -36, { pitch: 0.5 });
      lights(r, { v: 0.6, tr: 1, nav: 1.2, col: [0.8, 0.88, 1.05] });
      bolt(r, 10 * zap(t - 0.6), [360, -40, 100]);
      r.cam(add([-31, -4.5, -7], hand(t, 0.08)), [4, 1.0, 0], 50, 7);
    },
  },
  p24: {
    // «no action»: ruptura con bengalas y final en cámara lenta
    set: 'cielo',
    air: ['tormenta', 'dentro', { d: [-600, -60, 0.6, 0.02], look: { env: 1.0, sun: 1.6, ex: 1.35, sat: 0.95 }, key: 'end' }],
    eng: abOn,
    init(r) {
      r.mem.f = [
        ...salvo([4, 0, 0], { n: 13, gap: 0.085, side: 21, up: 12, back: 3, seed: 2 }),
        ...salvo([16, -4, 0], { t0: 0.2, n: 8, gap: 0.12, side: 15, up: -3, back: 6, seed: 9 }),
      ];
    },
    run(r, t, u) {
      const q = ramp([
        [0, 2.3],
        [0.45, 1.5],
        [1.0, 0.62],
        [1.25, 0.4],
        [2.7, 0.34],
      ])(t);
      air(r, q, 110);
      const b = sm(0.25, 2.1, q);
      r.put('f22', [-3 - 5 * b, 1 + 13 * b * b, 0], 0, 10 + 26 * b, 0, { pitch: 0.8 });
      r.put('f35', [10 - 5 * b, -5 + 2.5 * b, 6.2 + 15 * b * b], -20 * b, 4 + 8 * b, 74 * b, { pitch: 0.6 });
      r.put('su57', [11 - 5 * b, -5 + 2.5 * b, -6.6 - 15 * b * b], 20 * b, 4 + 8 * b, -74 * b, { pitch: 0.6 });
      lights(r, { v: 0.4 * b, tr: 0.8, nav: 1.2, col: [0.95, 0.8, 0.7] });
      const F = fx(r);
      F.begin(r.h);
      F.flares(q, r.mem.f, 20, [0.035, 0.04, 0.052]);
      F.end();
      const g = sm(0.05, 0.4, q) * (1 - sm(2.2, 3.2, q));
      r.a.rim.color.setRGB(1, 0.5, 0.2);
      r.a.rim.intensity = 5 * g;
      r.a.rim.position.set(30, 6, 0);
      r.a.rim.updateMatrixWorld();
      bolt(r, 1.5 * g, [120, -60, 0]);
      r.cam(add([40 + 4 * u, 1 + 2 * u, 0.5], hand(t, 0.06)), [0, 3.4 + 4.5 * b, 0], 56, 0);
    },
  },

  /* ───────────── 4 RAWS: el calor ───────────── */
  r01: {
    // sobre el mar de nubes, al ras del morro
    set: 'cielo',
    air: ['ocaso', 'mar', { look: { env: 0.75, ex: 0.95 }, sd: [0.72, 0.1, 0.55], key: 'a1' }],
    jets: ['f22'],
    run(r, t, u) {
      air(r, t, 70, 0, 500);
      r.put('f22', [0, 0, 0], 0, 1, lerp(-4, 7, u));
      r.cam(add(r.at('f22', mix([-4.4, 3.3, -4.4], [-3.2, 3.0, -3.4], out(u, 1.6))), hand(t, 0.012)), r.at('f22', [6.2, 2.5, 0.2]), 42, 6);
    },
  },
  r02: {
    // tres puntos en el horizonte
    set: 'cielo',
    air: ['ocaso', 'mar', { d: [-420, -24, 0.62, 0.022], c: [9000, 1100, 170, 0.42], look: { ex: 0.95 }, key: 'hz' }],
    run(r, t, u, d) {
      air(r, t, 60, 0, 1500);
      const x = -lerp(620, 105, inn(u, 1.5));
      r.put('f22', [x, 1, 0], 180, 1, 0);
      r.put('f35', [x - 16, 2, -14], 180, 1, 0);
      r.put('su57', [x - 16, 2, 14], 180, 1, 0);
      lights(r, { land: 0.5, nav: 0.3 });
      r.cam([0, 0.5, 0], [-100, 2.2, 0], lerp(26, 22, u), 0);
    },
  },
  r03: {
    // pasada supersónica: barrido de cámara y toberas alejándose
    set: 'cielo',
    air: ['ocaso', 'mar', { d: [-420, -24, 0.62, 0.022], c: [9000, 1100, 170, 0.42], look: { ex: 1.0 }, key: 'hz' }],
    eng: abOn,
    run(r, t, u, d) {
      const q = ramp([
        [0, 1.6],
        [0.3, 1.3],
        [0.55, 0.16],
        [1.25, 0.14],
        [d, 1.3],
      ])(t);
      air(r, q, 60, 0, 1500);
      const x = -70 + 175 * q;
      r.put('f22', [x, 5.2, 0.6], 180, 2, 0, { pitch: 0.3 });
      r.put('f35', [x - 16, 0.6, -6.6], 180, 2, 10, { pitch: 0.3 });
      r.put('su57', [x - 17, 14.5, 5.6], 180, 2, -10, { pitch: 0.3 });
      lights(r, { v: 0.35, tr: 1, col: [2.6, 1.75, 1.25] });
      const X = x - 7 * (1 - sm(0.5, 0.75, q)),
        w = sm(-26, 26, X);
      r.cam(add([0, 0, 0], hand(t, 0.12 * (1 - u))), [X + (X < 0 ? -1 : 6), lerp(5.6, 8.0, w), lerp(0.2, 0.4, w)], lerp(46, 56, w), 26 * sin(w * Math.PI));
    },
  },
  r04: {
    // persecución pegada entre torres de nube
    set: 'cielo',
    air: ['ocaso', 'torres', { look: { env: 0.8, ex: 0.5 }, d: [-420, 330, 0.5, 0.024], c: [3600, 900, 170, 0.5] }],
    jets: ['f22'],
    eng: abOn,
    run(r, t, u, d) {
      const q = ramp([
        [0, 2.4],
        [0.4, 0.9],
        [1.2, 0.8],
        [d, 2.2],
      ])(t);
      const w = q * 2.1 + 0.5,
        roll = 58 * sin(w);
      air(r, q, 170, 60, 900 - 26 * sin(w + 1.3), 1200);
      r.put('f22', [0, 1.5 * sin(q * 2), 0], roll * 0.12, 4, roll, { roll: 0.9 * Math.cos(w), pitch: 0.55 });
      r.J.f22.aero.set({ v: 0.35, tr: 1, col: [2.6, 1.75, 1.25] });
      r.cam(add([23.5, 4.2, 2.6 * sin(q * 1.3)], hand(t, 0.09)), [-6, -0.8, 0], 52, -roll * 0.25);
    },
  },
  r05: {
    // «warlord»: el Su-57 emerge de la nube en contrapicado
    set: 'cielo',
    air: [
      'ocaso',
      'mar',
      {
        d: [-520, -8, 0.68, 0.03],
        c: [5200, 760, 120, 0.46],
        look: { ex: 1.0, env: 0.7, rim: 0.5, rimCol: [1, 0.7, 0.45], rimDir: [-20, 4, -4] },
        key: 'war',
        sd: [0.8, 0.1, -0.42],
      },
    ],
    jets: ['su57'],
    eng: abOn,
    run(r, t, u, d) {
      const q = ramp([
        [0, 2.6],
        [0.32, 1.6],
        [0.6, 0.35],
        [d, 0.3],
      ])(t);
      air(r, q, 90, lerp(-46, 4, out(q / 1.1, 2)), 700, 600);
      r.put('su57', [lerp(20, 0, out(q / 1.2, 2)), 0, 0], 0, lerp(30, 14, out(q / 1.2, 2)), lerp(-14, 6, out(q / 1.4, 2)), { pitch: 0.7 });
      r.J.su57.aero.set({ v: 0.55, tr: 0.8, nav: 0.6, col: [2.6, 1.75, 1.25] });
      r.air.split = 22;
      r.cam(add([-19, -5.2, 5.5], hand(t, 0.06)), [2, 1.9, 0], 50, -7);
    },
  },
  r06: {
    // F-35 de lado, vientre y dorso al sol, visto desde arriba
    set: 'cielo',
    air: ['ocaso', 'mar', { look: { env: 0.75, ex: 0.9 }, sd: [0.6, 0.16, 0.7], key: 'k6' }],
    jets: ['f35'],
    eng: abOn,
    run(r, t, u, d) {
      const q = ramp([
        [0, 2.4],
        [0.35, 0.6],
        [1.1, 0.55],
        [1.35, 2.6],
        [d, 2.4],
      ])(t);
      air(r, q, 130, 0, 2400);
      r.put('f35', [0, 0, 0], 0, 5, 360 * sm(0.35, 1.95, q) + 18, { roll: 1 * sm(0.3, 0.6, q) * (1 - sm(1.5, 1.95, q)), pitch: 0.7 });
      r.J.f35.aero.set({ v: 0.35, tr: 1, col: [2.6, 1.75, 1.25] });
      r.cam(add(orb([1, 0, 0], lerp(-20, -58, u), lerp(38, 52, u), 21), hand(t, 0.05)), [1, 0, 0], 48, lerp(30, 58, u));
    },
  },
  r07: {
    // pista al ocaso: las tres toberas encendidas
    set: 'pista',
    eng: [1, 0.7, 'ab'],
    look: { ex: 0.92, sat: 1.12 },
    run(r, t, u) {
      for (const [id, x, z] of [
        ['f22', 0, 0],
        ['f35', -16, 8.6],
        ['su57', -17, -9.4],
      ])
        r.put(id, [x, r.J[id].ac.cg[1], z]);
      r.cam(add(mix([27.5, 0.7, 4.6], [23.5, 0.9, 2.4], out(u, 2)), hand(t, 0.035, 2)), [0, 3.9, -0.2], 54, 0);
    },
  },
  r08: {
    // «Mordor»: rojo
    set: 'cielo',
    air: ['mordor', 'dentro', { d: [-420, 330, 0.6, 0.02], c: [3000, 700, 130, 0.52] }],
    run(r, t, u, d) {
      const q = ramp([
        [0, 2.2],
        [0.35, 0.6],
        [d, 0.5],
      ])(t);
      air(r, q, 110, 0, 300);
      const b = 34 + 6 * sin(q);
      r.put('f22', [-4, 0, 0], 0, 5, b);
      r.put('f35', [13, -8.5, 4], 0, 5, b);
      r.put('su57', [14, 9, -4], 0, 5, b);
      lights(r, { nav: 1, tr: 0.5, v: 0.3, col: [0.9, 0.2, 0.12] });
      bolt(r, 7 * zap(t - 0.4) + 9 * zap(t - 0.83) + 5 * zap(t - 1.25), [340, 40, 40]);
      r.cam(add(orb([2, 0, 0], lerp(24, 6, u), -9, 33), hand(t, 0.07)), [2, 1.5, 0], 52, -8);
    },
  },
  r09: {
    // «scoreboard»: lanzamiento
    set: 'cielo',
    air: ['ocaso', 'mar', { look: { ex: 0.98, env: 0.75, rim: 0.5, rimCol: [1, 0.72, 0.5], rimDir: [-14, -8, -10] }, key: 'aim', sd: [0.55, 0.14, 0.72] }],
    jets: ['f22'],
    bays: 1,
    run(r, t, u, d) {
      const q = ramp([
        [0, 1.4],
        [0.3, 0.8],
        [0.62, 0.7],
        [0.8, 1.5],
        [d, 1.7],
      ])(t);
      air(r, q, 90, 0, 3600);
      r.put('f22', [0, 0, 0], 0, 1, -8);
      const j = r.J.f22,
        w = j.weapons.find(o => o.bay === 'main' && o.pos[2] < -0.2) || j.weapons.find(o => o.bay === 'main'),
        T = 0.62,
        a = q - T,
        fall = Math.min(q - 0.12, 4);
      const go = b => (b > 0 ? 3 * b + 24 * b * b : 0),
        dy = f => (f > 0 ? -(5.2 * f) / (1 + 0.4 * f) : 0);
      w.m.position.set(w.home.x - go(a), w.home.y + dy(fall), w.home.z - 0.4 * Math.max(0, fall));
      j.aero.set({ nav: 0.5 });
      const F = fx(r);
      F.begin(r.h);
      if (a > 0) {
        const L = 1.9;
        F.rocket(a, b => r.at('f22', [w.pos[0] + L - go(b), w.pos[1] + dy(b + T - 0.12), w.pos[2] - 0.4 * (b + T - 0.12)]), [0.62, 0.44, 0.38], 1, 46);
      }
      F.end();
      const k = sm(0, 0.75, a);
      r.cam(
        add(mix([-13, -4.6, -5.6], [-19, -5.0, -6.6], k), hand(t, 0.03 + 0.14 * k)),
        mix([0.5, -1.0, -0.6], [-1.5 - 0.3 * Math.min(go(a), 14), -2.5, -1.3], k),
        46,
        9,
      );
    },
    after(r) {
      for (const w of r.J.f22.weapons) w.m.position.copy(w.home);
    },
  },
  r10: {
    // Su-57 con bengalas en viraje
    set: 'cielo',
    air: ['ocaso', 'torres', { d: [-520, 160, 0.5, 0.024], c: [3600, 900, 170, 0.5], look: { env: 0.8, ex: 0.5 }, key: 'fl' }],
    jets: ['su57'],
    eng: abOn,
    init: r => void (r.mem.f = salvo([8, -0.6, 0], { n: 14, gap: 0.075, side: 15, up: 5, back: 4, seed: 5 })),
    run(r, t, u, d) {
      const q = ramp([
        [0, 2.2],
        [0.4, 0.95],
        [d, 0.75],
      ])(t);
      air(r, q, 120, 20, -400);
      r.put('su57', [0, 0, 0], 0, 14 + 14 * sm(0, 1.5, q), lerp(0, -64, sm(0.5, 1.8, q)), { pitch: 0.9, roll: -0.7 });
      r.J.su57.aero.set({ v: 0.45, tr: 0.8, col: [2.6, 1.75, 1.25] });
      const F = fx(r);
      F.begin(r.h);
      F.flares(q, r.mem.f, 60, [0.34, 0.23, 0.22]);
      F.end();
      r.cam(add(orb([4, 0, 0], lerp(158, 132, u), lerp(16, 6, u), 33), hand(t, 0.08)), [4, -0.6, 0], 52, 6);
    },
  },
  // ráfaga a negra
  r11: { set: 'pista', jets: ['f35'], look: { ex: 0.95 }, run: (r, t, u) => r.cam(r.at('f35', [-3.2 + u, 0.9, -1.4]), r.at('f35', [3.4, 2.1, 0]), 44, -8) },
  r12: {
    set: 'pista',
    jets: ['su57'],
    eng: [1, 0.95, 'ab'],
    look: { ex: 0.85 },
    run: (r, t, u) => r.cam(add(r.at('su57', [25.5 - 2 * u, 2.0, 2.0]), hand(t, 0.05, 2)), r.at('su57', [17, 2.4, 0.2]), 40, 8),
  },
  r13: { set: 'pista', jets: ['f22'], look: { ex: 0.95 }, run: (r, t, u) => r.cam(r.at('f22', [7.8 - u, 0.55, 5.2]), r.at('f22', [11.4, 1.2, 1.4]), 40, 5) },
  r14: {
    set: 'cielo',
    air: ['ocaso', 'mar', { sd: [0.5, 0.14, 0.75], key: 'k14' }],
    jets: ['su57'],
    run(r, t, u) {
      air(r, t, 80, 0, 700);
      r.put('su57', [0, 0, 0], 0, 0, -12);
      r.cam(r.at('su57', [0.8 + u * 0.6, 3.7, -2.6]), r.at('su57', [5.0, 3.0, 0]), 32, 8);
    },
  },
  r15: {
    set: 'cielo',
    air: ['ocaso', 'mar', {}],
    jets: ['f35'],
    eng: abOn,
    run(r, t, u) {
      air(r, t, 140, 0, 1300);
      r.put('f35', [0, 0, 0], 0, 0, 20);
      r.J.f35.aero.set({ v: 0.8, tr: 0.6, col: [2.6, 1.75, 1.25] });
      r.cam(add(r.at('f35', [21 - 2 * u, 3.6, 1.6]), hand(t, 0.05, 2)), r.at('f35', [11, 2.3, 0]), 38, -10);
    },
  },
  r16: {
    set: 'cielo',
    air: ['ocaso', 'mar', { sd: [0.3, 0.12, 0.9], key: 'k16' }],
    jets: ['f22'],
    run(r, t, u) {
      air(r, t, 140, 0, 2000);
      r.put('f22', [0, 0, 0], 0, 6, 64, { pitch: 0.9 });
      r.J.f22.aero.set({ v: 0.6, tr: 1, col: [2.6, 1.75, 1.25] });
      r.cam(add([-4 + 3 * u, 13, -14], hand(t, 0.05, 2)), [1, 0, 0], 48, 24);
    },
  },
  r17: {
    set: 'pista',
    jets: ['f35'],
    bays: 1,
    look: { ex: 1.1, env: 1.5 },
    run: (r, t, u) => r.cam(r.at('f35', [4.6 + u * 0.5, 0.35, -0.9]), r.at('f35', [8.6, 1.8, -0.75]), 56, 9),
  },
  r18: {
    set: 'pista',
    look: { ex: 0.92 },
    run(r, t, u) {
      for (const [id, x, z] of [
        ['f22', 0, 0],
        ['f35', 10, 8.6],
        ['su57', 11, -9.6],
      ])
        r.put(id, [x, r.J[id].ac.cg[1], z]);
      r.cam(mix([-23, 0.7, -2.2], [-20, 0.9, -1.4], out(u, 2)), [3, 3.4, 0], 50, 0);
    },
  },
  r19: {
    // «pull up»: despegue a ras de pista
    set: 'pista',
    jets: ['f22'],
    eng: abOn,
    look: { ex: 0.95 },
    fly: 1,
    run(r, t, u, d) {
      const q = ramp([
          [0, 1.0],
          [0.5, 1.4],
          [0.75, 0.55],
          [d, 0.6],
        ])(t),
        x = 50 - 62 * q,
        l = sm(0.35, 1.7, q);
      r.put('f22', [x, r.J.f22.ac.cg[1] + 9 * l * l + 0.35 * sm(0.1, 0.4, q), 0], 0, 14 * sm(0.05, 0.7, q), -5 * l, { pitch: 0.8 * sm(0, 0.3, q) });
      r.J.f22.aero.set({ v: 0.4 * l, tr: 0.6 * l, nav: 0.6, col: [2.6, 1.75, 1.25] });
      r.cam(add([-10, 0.62, 5.2], hand(t, 0.03 + 0.12 * Math.exp(-(((x + 6) / 14) ** 2)), 2)), [x + 1, 2.4 + 9 * l * l + 0.3, 0.3], 52, -4);
    },
  },
  r20: {
    // «just so you can see me»: sale de la sombra de la nube al sol
    set: 'cielo',
    air: ['ocaso', 'mar', { d: [-700, 6, 0.7, 0.03], c: [5200, 820, 120, 0.46], look: { ex: 1.02, env: 0.75 }, key: 'see', sd: [0.62, 0.13, -0.62] }],
    jets: ['f22'],
    run(r, t, u, d) {
      const q = ramp([
        [0, 0.7],
        [0.5, 0.6],
        [d, 0.42],
      ])(t);
      const k = sm(0.12, 0.62, q);
      air(r, q, 70, lerp(-30, 16, k), 3100, 200);
      r.put('f22', [0, 0, 0], lerp(-4, 3, u), 4, lerp(28, -10, sm(0.1, 1.0, q)), { roll: -0.35, pitch: 0.35 });
      r.a.sun.intensity = lerp(0.1, 6.2, k);
      r.a.scene.environmentIntensity = r.a.look.env * lerp(0.22, 1.15, k);
      r.J.f22.aero.set({ v: 0.35 * k, tr: 0.7 * k, col: [2.6, 1.75, 1.25] });
      r.air.split = 14;
      r.cam(add(orb([0, 0, 0], lerp(-14, -34, u), lerp(4, 17, u), lerp(24, 21, u)), hand(t, 0.03)), [-1.2, 0.5, 0], 46, 12);
    },
  },
  r21: {
    // rombo visto desde abajo
    set: 'cielo',
    air: [
      'ocaso',
      'rotas',
      { d: [260, 640, 0.42, 0.02], look: { env: 0.6, ex: 0.9, rim: 0.4, rimCol: [1, 0.62, 0.4], rimDir: [-14, -12, 6] }, key: 'dia', sd: [-0.75, 0.05, 0.5] },
    ],
    eng: abOn,
    run(r, t, u, d) {
      const q = ramp([
        [0, 2.2],
        [0.35, 0.8],
        [d, 0.6],
      ])(t);
      air(r, q, 110, 0, 500);
      const b = 10 * sin(q * 1.5);
      r.put('f22', [-11, 0, 0], 0, 4, b);
      r.put('f35', [9, 1, 7.5], 0, 4, b);
      r.put('su57', [10, 1, -8], 0, 4, b);
      lights(r, { v: 0.55, tr: 1, col: [2.6, 1.75, 1.25] });
      r.cam(add([-1, -48 + 6 * u, 0.01], hand(t, 0.06)), [-0.8, 0, 0], 52, lerp(-14, 3, out(u, 2)));
    },
  },
  r22: {
    // «they wanna be me»: los tres en vertical hacia la noche
    set: 'cielo',
    air: ['ocaso', 'mar', { look: { env: 0.55, ex: 0.95, rim: 0.35, rimCol: [1, 0.55, 0.3], rimDir: [6, -20, 6] }, key: 'up', sd: [-0.9, 0.06, 0.3] }],
    eng: abOn,
    run(r, t, u, d) {
      const q = ramp([
        [0, 2.0],
        [0.4, 1.0],
        [d, 0.7],
      ])(t);
      air(r, 0, 0, 120 + q * 130, 900);
      const y = 5 + q * 3.5;
      r.put('f22', [0, y + 9, 0], 0, 84, 0, { pitch: 0.3 });
      r.put('f35', [0, y - 9, 6.6], 0, 84, 0, { pitch: 0.3 });
      r.put('su57', [0, y - 10, -7.2], 0, 84, 0, { pitch: 0.3 });
      lights(r, { tr: 1, v: 0.16, nav: 0.7, col: [2.6, 1.75, 1.25] });
      r.cam(add([33 - 5 * u, -24 + q * 3, 6 - 4 * u], hand(t, 0.08)), [-1, y - 2, 0], 56, 3);
    },
  },
};
for (const L of Object.values(CUT)) for (const [k, a, b] of L) if (k) SHOTS[k].d = b - a;
