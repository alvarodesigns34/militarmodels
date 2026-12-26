// Subensamblajes compartidos: materiales de detalle, alas, puertas, bodegas, tren, asientos, cabina y armamento.
import * as THREE from 'three';
import { Soup, C, lerp, clamp, section, panel, rbox, cyl, lathe, rod, hose, plate, stations } from './geo.js';

// [r,g,b (lineal), rugosidad, metalicidad, emisión]
export const MAT = {
  white: [.52, .535, .515, .46, .0, 0], cream: [.50, .49, .40, .5, 0, 0], bay: [.37, .385, .375, .44, .03, .115],
  dark: [.018, .019, .021, .62, .1, 0], black: [.006, .006, .007, .5, 0, 0], rubber: [.030, .030, .031, .88, 0, 0],
  grey: [.16, .17, .18, .5, .2, 0], lgrey: [.33, .35, .36, .45, .1, 0], duct: [.27, .285, .295, .601, 0, 0], steel: [.46, .47, .48, .3, 1, 0], chrome: [.70, .71, .72, .17, 1, 0],
  alu: [.55, .56, .57, .38, .95, 0], ti: [.235, .213, .192, .43, 1, 0], liner: [.36, .335, .30, .74, .05, 0], soot: [.085, .072, .062, .62, .45, 0], burnt: [.10, .085, .075, .45, .9, 0], ceramic: [.42, .40, .36, .75, .05, 0],
  olive: [.085, .10, .06, .8, 0, 0], strap: [.12, .13, .11, .85, 0, 0], leather: [.03, .03, .032, .7, 0, 0], tan: [.24, .20, .13, .8, 0, 0],
  yellow: [.58, .37, .045, .52, 0, 0], brown: [.16, .07, .02, .5, 0, 0], red: [.36, .032, .024, .5, 0, 0], orange: [.8, .22, .02, .5, 0, 0],
  mgrey: [.40, .42, .43, .48, 0, 0], mwhite: [.72, .73, .72, .4, 0, 0], glassk: [.01, .015, .02, .06, .4, 0], green: [.055, .10, .06, .55, 0, 0],
  ck22: [.135, .142, .145, .66, .05, 0], ck35: [.075, .080, .086, .74, .05, 0], ck57: [.175, .225, .255, .62, .05, 0], glove: [.155, .175, .115, .82, 0, 0],
  skinf: [.36, .20, .13, .55, 0, 0], lamp: [1, .93, .8, .5, 0, 1], lampG: [.05, .45, .12, .5, 0, 3], cyanc: [.085, .17, .20, .5, .1, 0], copper: [.6, .28, .12, .35, 1, 0], navr: [1, .05, .03, .3, 0, 3], navg: [.03, 1, .25, .3, 0, 3], navw: [.34, .325, .29, .3, 0, 3], strip: [.55, .85, .35, .5, 0, .35],
  hgu: [.40, .41, .40, .52, 0, 0], irst: [.36, .42, .47, .46, .1, 0], blue2: [.045, .11, .22, .45, 0, 0], bluek: [.06, .10, .16, .55, .1, 0]
};

/** Ala con slat y superficies de borde de salida reales (huecos incluidos). Devuelve partes móviles. */
export function wing(ac, { z0, z1, LE, TE, y, tc, keys = [], slat, surfs = [], step = .28, prefix = 'w' }) {
  const G = .010, zs = [...new Set([z0, z1, ...keys, ...(slat ? [slat.z0, slat.z1] : []), ...surfs.flatMap(s => [s.z0, s.z1])])].filter(z => z >= z0 && z <= z1).sort((a, b) => a - b);
  const T = (x, s, h) => [x, y(s) + h, s], W = new Soup();
  for (let i = 0; i < zs.length - 1; i++) {
    const a = zs[i], b = zs[i + 1], m = (a + b) / 2;
    const sl = slat && m > slat.z0 && m < slat.z1, sf = surfs.find(s => m > s.z0 && m < s.z1);
    panel(W, { tongue: [i > 0, i < zs.length - 2], ss: stations(a, b, step), xa: z => sl ? slat.line(z) + G : LE(z), xb: z => sf ? sf.line(z) - G - .006 : TE(z), LE, TE, tc, T, n: 40 });
  }
  ac.skin.add(W.both());
  // juntas de estanqueidad: tapan la holgura por el plano medio para que no pase luz
  const seal = (za, zb, f, a, b) => { const R = stations(za, zb, step).map(z => [T(f(z) - a, z, 0), T(f(z) + b, z, 0)]), c = R[R.length >> 1][0], Q = new Soup(); Q.grid(R, { center: [c[0], c[1] - 9, c[2]], tag: 'dark' }); Q.grid(R, { center: [c[0], c[1] + 9, c[2]], tag: 'dark' }); ac.detail.add(Q.both()); };
  if (slat) seal(slat.z0, slat.z1, slat.line, .05, .05); for (const f of surfs) seal(f.z0, f.z1, f.line, .06, .06);
  const mk = (name, S, p, q, dirDown) => {
    const pv = [p[0], p[1], p[2]], ax = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const l = Math.hypot(...ax); const A = ax.map(v => v / l);
    ac.parts.push({ name: name + 'L', kind: 'skin', soup: S, pivot: pv, axis: A, side: 1 });
    ac.parts.push({ name: name + 'R', kind: 'skin', soup: S.mirrored(), pivot: [pv[0], pv[1], -pv[2]], axis: [-A[0], -A[1], A[2]], side: -1 });
  };
  if (slat) {
    const S = new Soup();
    panel(S, { ss: stations(slat.z0 + G, slat.z1 - G, step), xa: LE, xb: slat.line, LE, TE, tc, T, n: 8 });
    mk('slat', S, T(slat.line(slat.z0), slat.z0, 0), T(slat.line(slat.z1), slat.z1, 0));
  }
  for (const f of surfs) {
    const S = new Soup(), h = .022;
    panel(S, { ss: stations(f.z0 + G, f.z1 - G, step), xa: z => f.line(z) + h, xb: TE, LE, TE, tc, T, n: 8, nose: true });
    mk(f.name, S, T(f.line(f.z0) + h, f.z0, 0), T(f.line(f.z1) + h, f.z1, 0));
  }
}

/** Superficie plana genérica (derivas, estabilizadores) definida en (x, s) con base y vector de envergadura. */
export function fin(ac, name, { base, dir, nrm, s0, s1, LE, TE, tc, keys = [], rudder = null, pivot, axis, step = .22, mirror = true }) {
  const T = (x, s, h) => [x, base[1] + dir[1] * s + nrm[1] * h, base[2] + dir[2] * s + nrm[2] * h];
  const S = new Soup(), G = .008, zs = [...new Set([s0, s1, ...keys, ...(rudder ? [rudder.s0, rudder.s1] : [])])].sort((a, b) => a - b);
  for (let i = 0; i < zs.length - 1; i++) {
    const a = zs[i], b = zs[i + 1], m = (a + b) / 2, r = rudder && m > rudder.s0 && m < rudder.s1;
    panel(S, { tongue: [i > 0, i < zs.length - 2], ss: stations(a, b, step), xa: LE, xb: s => r ? rudder.line(s) - G - .003 : TE(s), LE, TE, tc, T, n: 32, tag: 'auto' });
  }
  const put = (nm, Q, pv, ax) => {
    ac.parts.push({ name: nm + 'L', kind: 'skin', soup: Q, pivot: pv, axis: ax, side: 1 });
    if (mirror) ac.parts.push({ name: nm + 'R', kind: 'skin', soup: Q.mirrored(), pivot: [pv[0], pv[1], -pv[2]], axis: [-ax[0], -ax[1], ax[2]], side: -1 });
  };
  if (rudder) { const R = stations(rudder.s0, rudder.s1, step).map(q => [T(rudder.line(q) - .06, q, 0), T(rudder.line(q) + .05, q, 0)]), c = R[R.length >> 1][0], Q = new Soup(); for (const k of [9, -9]) Q.grid(R, { center: c.map((v, i) => v + nrm[i] * k), tag: 'dark' }); ac.detail.add(mirror ? Q.both() : Q); }
  if (pivot) put(name, S, pivot, axis); else ac.skin.add(mirror ? S.both() : S);
  if (rudder) {
    const R = new Soup(), h = .016;
    panel(R, { ss: stations(rudder.s0 + G, rudder.s1 - G, step), xa: s => rudder.line(s) + h, xb: TE, LE, TE, tc, T, n: 7, nose: true });
    const p = T(rudder.line(rudder.s0) + h, rudder.s0, 0), q = T(rudder.line(rudder.s1) + h, rudder.s1, 0), a = q.map((v, k) => v - p[k]), l = Math.hypot(...a);
    put('rudder', R, p, a.map(v => v / l));
  }
  return T;
}

/** Borde en diente de sierra: x(v) = x0 + zigzag de amplitud a y paso p. */
export const saw = (x0, v0, v1, n, a, skew = 0) => v => { const t = clamp((v - v0) / (v1 - v0)) * n, f = t - Math.floor(t); return x0 + skew * (v - v0) + a * (1 - Math.abs(2 * f - 1)); };
/** Puntos de quiebro de los perfiles delantero y trasero: el muestreo debe caer exactamente en los vértices de la sierra. */
const kinks = (fs, v0, v1) => { const r = [], n = 480, h = (v1 - v0) / n; for (const f of fs) { let last = -9; for (let i = 2; i < n - 1; i++) { const v = v0 + i * h, a = (f(v - h) - f(v - 2 * h)) / h, b = (f(v + 2 * h) - f(v + h)) / h; if (Math.abs(a - b) > .04 && i - last > 4) { const x = Math.abs(a - b) < 1e-6 ? v : (f(v + h) - b * (v + h) - f(v - h) + a * (v - h)) / (a - b); r.push(clamp(x, v - 2 * h, v + 2 * h)); last = i; } } } return r; };
const vsOf = (v0, v1, n, m = 2) => { const r = [], N = n * 2 * m; for (let i = 0; i <= N; i++) r.push(lerp(v0, v1, i / N)); return r; };

/**
 * Puerta que copia exactamente la piel. dir 'y': panza (v=z) · dir 'z': costado (v=y).
 * Devuelve {soup,pivot,axis,sign,poly} y añade el polígono a la máscara de huecos.
 */
export function door(ac, { name, dir = 'y', v0, v1, x0, x1, hinge = 'v1', th = .035, teeth = 3, nu = 26, side = 1, sgn, lim = Infinity, group, parent, open = 95, seq = 0, mask = true, off = 0 }) {
  const F = typeof x0 === 'function' ? x0 : () => x0, R = typeof x1 === 'function' ? x1 : () => x1;
  const q = dir === 'y' ? ac.sy : ac.sz, vs = (() => { const K = kinks([F, R], v0, v1), e = (v1 - v0) * .035; return [...vsOf(v0, v1, teeth).filter((v, i, a) => i === 0 || i === a.length - 1 || !K.some(k => Math.abs(k - v) < e)), ...K].sort((a, b) => a - b).filter((v, i, a) => !i || v - a[i - 1] > 1e-4); })(), s = sgn ?? (dir === 'y' ? -1 : 1);
  const inn = dir === 'y' ? [0, 1, 0] : [0, 0, -1], g = .004;
  let last = null;
  const at = (x, v) => { let r = q(x, v, s, lim); if (r === null) r = q(x, v + (v < (v0 + v1) / 2 ? .012 : -.012), s, lim); if (r === null) r = last; last = r; r += off * (dir === 'y' ? -1 : 1); return dir === 'y' ? [x, r, v] : [x, v, r]; };
  const O = vs.map(v => { const vv = clamp(v, v0 + g, v1 - g), a = F(v) + g, b = R(v) - g, r = []; for (let i = 0; i <= nu; i++) r.push(at(lerp(a, b, i / nu), vv)); return r; });
  const I = O.map(r => r.map(p => p.map((c, k) => c + inn[k] * th)));
  const S = new Soup(), mid = O[vs.length >> 1][nu >> 1], tagO = dir === 'y' ? 'bot' : 'side';
  const cIn = mid.map((c, k) => c + inn[k] * 3);
  S.grid(O, { center: cIn, tag: ac.doorTag || tagO });
  const st = ac.id, WT = st === 'su57' ? 'bay' : 'white', TT = { f22: .68, f35: .64, su57: .74 }[st] || 1;
  S.grid(I, { center: mid.map((c, k) => c - inn[k] * 3), tag: WT, tint: TT });
  // canto perimetral y refuerzos interiores
  const per = [...O[0], ...O.slice(1).map(r => r[nu]), ...O[vs.length - 1].slice(0, nu).reverse(), ...O.slice(1, -1).reverse().map(r => r[0])];
  S.grid([per, per.map(p => p.map((c, k) => c + inn[k] * th))], { center: mid.map((c, k) => c + inn[k] * th / 2), tag: WT, tint: TT, closed: true }); S.grid([per, per.map(p => p.map((c, k) => c + inn[k] * th))], { center: mid.map((c, k) => c + inn[k] * th / 2), tag: WT, tint: TT, closed: true, inv: true }); // canto a dos caras: en compuertas curvas el centro no basta para orientarlo
  { // bastidor interior: cuadernas y larguerillos continuos en omega, junta de estanqueidad, remaches y registros
    const nv = vs.length - 1, up = (p, h) => p.map((c, k) => c + inn[k] * h), sx = (p, d) => [p[0] + d, p[1], p[2]];
    // muestreo suave de la cara interior (sin el zigzag de los bordes)
    const smp = (x, v) => { const vv = clamp(v, v0 + g, v1 - g), q0 = at(x, vv); return q0.map((c, k) => c + inn[k] * th); };
    const X0 = Math.max(F(v0), F(v1), F((v0 + v1) / 2), F(lerp(v0, v1, .17)), F(lerp(v0, v1, .83))) + .03, X1 = Math.min(R(v0), R(v1), R((v0 + v1) / 2), R(lerp(v0, v1, .17)), R(lerp(v0, v1, .83))) - .03, W = v1 - v0, hR = Math.min(.03, W * .1);
    const omega = (pts, dir, w, h, tint) => { const rows = [[-w, .001], [-w * .55, .002], [-w * .42, h], [w * .42, h], [w * .55, .002], [w, .001]].map(([o, e]) => pts.map(p => { const c = dir ? sx(p, o) : [p[0], p[1] + (dir2[1] * o), p[2] + (dir2[2] * o)]; return up(c, e); })); S.grid(rows, { center: up(pts[pts.length >> 1], -1), tag: WT, tint: tint * TT }); };
    const pA = smp((X0 + X1) / 2, v0), pB = smp((X0 + X1) / 2, v1), dl = Math.hypot(pB[1] - pA[1], pB[2] - pA[2]) || 1, dir2 = [0, (pB[1] - pA[1]) / dl, (pB[2] - pA[2]) / dl];
    const m = 14, along = x => Array.from({ length: m + 1 }, (_, i) => smp(x, lerp(v0 + W * .07, v1 - W * .07, i / m))), span = v => Array.from({ length: 25 }, (_, i) => smp(lerp(X0 + .02, X1 - .02, i / 24), v));
    const nf = Math.max(3, Math.round((X1 - X0) / ({ f22: .36, f35: .46, su57: .62 }[st] || .36))), riv = (p, r = .0045) => S.geom(cyl(r * .8, r, .003, 6), 'steel', { pos: up(p, .0025), rot: dir === 'y' ? [0, 0, 0] : [Math.PI / 2, 0, 0], tint: .75 });
    for (let i = 0; i <= nf; i++) { const x = lerp(X0 + .03, X1 - .03, i / nf), L = along(x); omega(L, true, .030, hR, .84); for (let k = 1; k < m; k += 2) for (const o of [-1, 1]) riv(sx(L[k], o * .024)); }
    if (st === 'su57' && W > .2) { const q = Math.max(4, Math.round(W / .075)); for (let k = 1; k < q; k++) omega(span(lerp(v0, v1, k / q)), false, .015, .010, .95); } else if (st === 'f35' && W > .3 && group !== 'gear') { const D = (a, b, c, d) => Array.from({ length: 13 }, (_, i) => smp(lerp(a, b, i / 12), lerp(c, d, i / 12))); for (let i = 0; i < nf; i++) { const a = lerp(X0 + .03, X1 - .03, i / nf), b = lerp(X0 + .03, X1 - .03, (i + 1) / nf), lo = lerp(v0, v1, .10), hi = lerp(v0, v1, .90), md = (lo + hi) / 2; omega(D(a, b, i % 2 ? lo : hi, i % 2 ? hi : lo), true, .020, hR * .6, .90); } } else if (W > .24) for (const f of W > .7 ? [.10, .37, .64, .90] : [.12, .5, .88]) { const L = span(lerp(v0, v1, f)); omega(L, false, .024, hR * .62, .88); }
    if (W > .3 && st === 'f22') for (let i = 0; i < nf; i++) { const x = lerp(X0 + .03, X1 - .03, (i + .5) / nf); for (const f of W > .7 ? [.235, .505, .77] : [.31, .69]) { const c = smp(x, lerp(v0, v1, f)); S.geom(rbox(.17, .004, Math.min(.13, W * .16), .002), WT, { pos: up(c, .002), rot: dir === 'y' ? [0, 0, 0] : [Math.PI / 2, 0, 0], tint: (i % 3 ? .72 : .80) * TT }); } }
    // junta perimetral de goma
    const e = [...Array.from({ length: 25 }, (_, i) => smp(lerp(X0 - .012, X1 + .012, i / 24), v0 + .022)), ...Array.from({ length: 11 }, (_, i) => smp(X1 + .012, lerp(v0 + .022, v1 - .022, (i + 1) / 12))), ...Array.from({ length: 25 }, (_, i) => smp(lerp(X1 + .012, X0 - .012, i / 24), v1 - .022)), ...Array.from({ length: 11 }, (_, i) => smp(X0 - .012, lerp(v1 - .022, v0 + .022, (i + 1) / 12)))]; for (let i = 0; i < e.length; i++) rod(S, up(e[i], .004), up(e[(i + 1) % e.length], .004), .0055, 'black', 5);
    if (X1 - X0 > 1.4 && W > .3) { const c = smp(lerp(X0, X1, .5 + .5 / nf), lerp(v0, v1, .5)); S.geom(rbox(.13, .003, .05, .001), 'yellow', { pos: up(c, .006), rot: dir === 'y' ? [0, 0, 0] : [Math.PI / 2, 0, 0], tint: .8 }); const L = span(lerp(v0, v1, .93)).map(p => up(p, .012)); hose(S, L, .005, 'dark', 40, 5); for (let i = 1; i < 24; i += 4) S.geom(rbox(.014, .014, .018, .003), 'steel', { pos: L[i], tint: .7 }); }
  }
  if (group !== 'gear' && R((v0 + v1) / 2) - F((v0 + v1) / 2) > 1.2 && v1 - v0 > .2) { // placas de aviso, franja de no pisar y tomas de tierra
    const a = F((v0 + v1) / 2), b = R((v0 + v1) / 2), rt = dir === 'y' ? [0, 0, 0] : [Math.PI / 2, 0, 0], pt = (t, f, h) => at(lerp(a, b, t), lerp(v0, v1, f)).map((c, k) => c + inn[k] * (th + h)); for (const [t, f, w, d, c, k] of [[.18, .62, .16, .055, 'red', .75], [.18, .62, .13, .008, 'mwhite', .8], [.41, .30, .10, .05, 'yellow', .75], [.41, .30, .08, .007, 'black', 1], [.66, .60, .16, .055, 'red', .75], [.66, .60, .13, .008, 'mwhite', .8], [.86, .34, .09, .06, 'alu', .7]]) S.geom(rbox(w, .002, d, .0008), c, { pos: pt(t, f, c === 'mwhite' || c === 'black' ? .0085 : .0070), rot: rt, tint: k });
  }
  const nr = Math.max(2, Math.round((R(v0) - F(v0)) / .55));
  const hv = hinge === 'v0' ? 0 : vs.length - 1, fv = hinge === 'v0' ? vs.length - 1 : 0;
  const p = O[hv][0].map((c, k) => c + inn[k] * th * .5), e = O[hv][nu].map((c, k) => c + inn[k] * th * .5), far = O[fv][nu >> 1];
  const l = Math.hypot(...e.map((c, k) => c - p[k])), ax = e.map((c, k) => (c - p[k]) / l), r = far.map((c, k) => c - p[k]);
  const cr = [ax[1] * r[2] - ax[2] * r[1], ax[2] * r[0] - ax[0] * r[2], ax[0] * r[1] - ax[1] * r[0]];
  const sign = (cr[0] * inn[0] + cr[1] * inn[1] + cr[2] * inn[2]) < 0 ? 1 : -1;
  // cilindros de bisagra
  for (let i = 1; i < nr * 2; i += 2) { const c = p.map((v, k) => lerp(v, e[k], i / (nr * 2))); rod(S, c.map((v, k) => v - ax[k] * .05), c.map((v, k) => v + ax[k] * .05), .014, 'metal', 6); }
  const mk = (sd) => ({ name: name + (sd > 0 ? 'L' : 'R'), kind: 'skinDoor', soup: sd > 0 ? S : S.mirrored(), pivot: [p[0], p[1], sd * p[2]], axis: sd > 0 ? ax : [-ax[0], -ax[1], ax[2]], sign, group, inn: [inn[0], inn[1], inn[2] * sd], parent: parent ? parent + (sd > 0 ? 'L' : 'R') : null, open, seq, side: sd });
  if (side === 0 || side === 2) { ac.parts.push(mk(1), mk(-1)); } else ac.parts.push(side > 0 ? mk(1) : mk(-1));
  if (mask) { const poly = []; for (const v of vs) poly.push([F(v), v]); for (const v of vs.slice().reverse()) poly.push([R(v), v]); ac.holes.push({ region: ac.doorTag || tagO, poly }); }
}

/** Interior de bodega: paredes, cuadernas, larguerillos, mazos de cable, tuberías y luces. */
export function bay(S, { x0, x1, z0, z1, yt, yb, col = 'bay', ribs = 8, seed = 1, cables = true, mirror = false, ac = null }) {
  const B = new Soup(), xs = stations(x0, x1, .2), inC = [(x0 + x1) / 2, yt - .25, (z0 + z1) / 2];
  const yB = (x, z) => { if (!ac) return typeof yb === 'function' ? yb(x) : yb; const r = ac.sy(x, Math.max(.01, Math.abs(z)), -1); return Math.min(yt - .06, (r ?? yb) + .012); };
  B.grid(xs.map(x => [[x, yB(x, z0), z0], [x, yt, z0], [x, yt, z1], [x, yB(x, z1), z1]]), { center: inC, tag: col, inv: true });
  const zs = [0, .25, .5, .75, 1].map(t => lerp(z0, z1, t));
  for (const x of [x0, x1]) B.grid([zs.map(z => [x, yB(x, z), z]), zs.map(z => [x, yt, z])], { center: inC, tag: col, inv: true });
  const H = yt - yB(lerp(x0, x1, .5), lerp(z0, z1, .5)), D = .045, wl = z => z === z0 || z === z0 + D / 2;
  for (let i = 0; i <= ribs; i++) { // cuadernas
    const x = lerp(x0 + .03, x1 - .03, i / ribs);
    let za = z0, zb = z1; while (za < zb && yB(x, za) > yt - D - .03) za += .02; while (zb > za && yB(x, zb) > yt - D - .03) zb -= .02; // recorte donde la piel sube por encima de la cuaderna
    if (zb - za > .05) B.geom(rbox(.028, D, zb - za, .004), col, { pos: [x, yt - D / 2, (za + zb) / 2], tint: .92 }); else continue;
    for (const [z, zz] of [[z0, z0 + D / 2], [z1, z1 - D / 2]]) { const h = yt - Math.max(yB(x, z), yB(x, zz), yB(x, 2 * zz - z)) - .04; if (h > .08) B.geom(rbox(.028, h, D, .004), col, { pos: [x, yt - h / 2, zz], tint: .92 }); }
    B.geom(rbox(.06, .01, .06, .002), 'alu', { pos: [x, yt - D - .004, lerp(z0, z1, .5)] });
    for (let k = 0, n = Math.min(12, Math.round((zb - za) / .075)); k < n; k++) for (const o of [-1, 1]) B.geom(cyl(.0045, .0045, .003, 6), 'alu', { pos: [x + o * .026, yt - .004, lerp(za + .05, zb - .05, k / Math.max(1, n - 1))], tint: .7 });
    for (const [z, sg] of [[z0, 1], [z1, -1]]) { const h = yt - yB(x, z) - .08; for (let k = 0, n = Math.min(9, Math.floor(h / .07)); k < n; k++) for (const o of [-1, 1]) B.geom(cyl(.0045, .0045, .003, 6), 'alu', { pos: [x + o * .026, yt - .07 - k * .07, z + sg * .003], rot: [Math.PI / 2, 0, 0], tint: .7 }); if (h > .3) { B.geom(rbox(.05, .05, .004, .002), 'dark', { pos: [x + .13, yt - h * .55, z + sg * .004], tint: 2 }); } }
  }
  const free = (z, d) => [x0, x1, (x0 + x1) / 2].every(x => yB(x, z) < yt - d - .02);
  for (const f of [.2, .5, .8]) if (free(lerp(z0, z1, f), .03)) B.geom(rbox(x1 - x0 - .04, .02, .022, .003), col, { pos: [(x0 + x1) / 2, yt - .012, lerp(z0, z1, f)], tint: .85 });
  const hz = Math.min(...[x0, inC[0], x1].map(x => yt - yB(x, z1))), h0 = Math.min(...[x0, inC[0], x1].map(x => yt - yB(x, z0)));
  for (const f of [.35, .7]) for (const [z, h] of [[z0 + .008, h0], [z1 - .008, hz]]) if (h > .1) B.geom(rbox(x1 - x0 - .04, .018, .014, .003), col, { pos: [(x0 + x1) / 2, yt - h * f, z], tint: .85 });
  if (cables) {
    let r = seed * 7.13; const rn = () => (r = (r * 16.807 + .371) % 1), tg = ['dark', 'black', 'orange', 'copper', 'cyanc', 'white'];
    for (let k = 0; k < 6; k++) {
      const hh = k < 3 ? h0 : hz; if (hh < .16) continue;
      const z = k < 3 ? z0 + .03 + k * .018 : z1 - .03 - (k - 3) * .018, pts = [];
      for (let i = 0; i <= 9; i++) pts.push([lerp(x0 + .05, x1 - .05, i / 9), yt - .07 - .02 * (k % 3) - rn() * .02, z + (k < 3 ? 1 : -1) * rn() * .012]);
      hose(B, pts, .006 + .004 * rn(), tg[k], 40, 7); if (k % 3 === 1) for (let i = 1; i < 9; i++) { const c = pts[i], sg = k < 3 ? 1 : -1; B.geom(rbox(.018, .014, .066, .003), 'alu', { pos: [c[0], c[1] + .006, c[2]], tint: .75 }); B.geom(cyl(.006, .006, .02, 6), 'steel', { pos: [c[0], c[1] - .006, c[2] + sg * .03] }); }
    }
    if (hz > .3) { rod(B, [x0 + .04, yt - hz * .55, z1 - .035], [x1 - .04, yt - hz * .55, z1 - .035], .011, 'steel', 8); rod(B, [x0 + .04, yt - hz * .62, z1 - .03], [x1 - .04, yt - hz * .62, z1 - .03], .008, 'copper', 8); for (let i = 1; i < ribs; i++) { const x = lerp(x0, x1, i / ribs); for (const [f, r, zz] of [[.55, .011, .035], [.62, .008, .03]]) { B.geom(cyl(r * 1.7, r * 1.7, .022, 6), 'steel', { pos: [x + .06, yt - hz * f, z1 - zz], rot: [0, 0, Math.PI / 2], tint: .7 }); B.geom(rbox(.014, .03, .05, .003), 'alu', { pos: [x - .05, yt - hz * f, z1 - .022], tint: .7 }); } } }
    if (h0 > .25) for (let i = 0; i < 4; i++) { const x = lerp(x0, x1, .14 + .24 * i); B.geom(rbox(.2, .1, .05, .008), i % 2 ? 'dark' : 'lgrey', { pos: [x, yt - h0 * .4, z0 + .035] }); B.geom(rbox(.05, .024, .003, .001), 'yellow', { pos: [x - .05, yt - h0 * .4 + .02, z0 + .061] }); B.geom(rbox(.185, .003, .052, .001), 'black', { pos: [x, yt - h0 * .4 + .036, z0 + .036] }); for (const [dx, dy] of [[-.09, .04], [.09, .04], [-.09, -.04], [.09, -.04]]) B.geom(cyl(.005, .005, .004, 6), 'steel', { pos: [x + dx, yt - h0 * .4 + dy, z0 + .061], rot: [Math.PI / 2, 0, 0] }); for (let q = 0; q < 3; q++) { const X = x + .0 + q * .03; B.geom(cyl(.011, .011, .014, 14), 'steel', { pos: [X, yt - h0 * .4 - .012, z0 + .066], rot: [Math.PI / 2, 0, 0], tint: .8 }); hose(B, [[X, yt - h0 * .4 - .012, z0 + .072], [X, yt - h0 * .4 - .012, z0 + .092], [X + .02, yt - h0 * .25, z0 + .08], [X + .06, yt - .09, z0 + .04]], .005, ['black', 'dark', 'orange'][q], 18, 6); } }
  }
  for (let i = 0; i < 4; i++) for (const z of [z0 + .06, z1 - .06]) if (free(z, .065)) B.geom(rbox(.24, .012, .02, .003), 'lamp', { pos: [lerp(x0, x1, .125 + .25 * i), yt - .055, z] });
  if (ac) { // ninguna pieza del pozo puede asomar por el extradós
    const M = new Map(); B.map((x, y, z) => { const i = Math.round(x / .06), j = Math.round(Math.abs(z) / .06), q = i * 4096 + j; let t = M.get(q); if (t === undefined) { t = Infinity; for (const [a, b] of [[0, 0], [.03, .03], [-.03, .03], [.03, -.03], [-.03, -.03]]) t = Math.min(t, ac.sy(i * .06 + a, Math.max(.01, j * .06 + b), 1) ?? Infinity); M.set(q, t -= .03); } return [x, Math.min(y, t), z]; });
  }
  S.add(mirror ? B.both() : B);
}

/** Lanzador con eyectores neumáticos (tipo LAU-142/A · AVEL). */
export function ejector(S, x, y, z, L = 1.5, tag = 'lgrey', up = 0) {
  S.geom(rbox(L, .055, .075, .01), tag, { pos: [x, y + .028, z] });
  for (const s of [-.3, .3]) { rod(S, [x + s * L, y + .05 + up, z], [x + s * L, y - .03, z], .017, 'chrome', 8); S.geom(rbox(.09, .02, .06, .004), 'dark', { pos: [x + s * L, y - .028, z] }); for (const k of [-1, 1]) rod(S, [x + s * L + .1, y + .05 + up, z + k * .02], [x + s * L - .06, y, z + k * .02], .008, 'steel', 6); }
  S.geom(rbox(.16, .06, .05, .008), 'dark', { pos: [x - L * .1, y + .075, z] }); for (const s of [-1, 1]) { S.geom(rbox(L * .96, .004, .003, .001), 'black', { pos: [x, y + .03, z + s * .0385] }); for (let i = 0; i < 12; i++) S.geom(cyl(.005, .005, .004, 6), 'steel', { pos: [x + (i / 11 - .5) * L * .94, y + .044, z + s * .039], rot: [Math.PI / 2, 0, 0], tint: .7 }); S.geom(rbox(.11, .032, .003, .001), 'yellow', { pos: [x + L * .12, y + .018, z + s * .0385], tint: .85 }); for (const q of [-.3, .3]) { rod(S, [x + q * L, y - .008, z + s * .03], [x + q * L, y - .045, z + s * .062], .008, 'steel', 8); S.geom(cyl(.013, .013, .008, 10), 'dark', { pos: [x + q * L, y - .047, z + s * .063] }); } } hose(S, [[x - L * .1, y + .09, z + .02], [x - L * .1 + .1, y + .13, z + .05], [x + L * .1, y + .07, z + .045], [x + L * .25, y + .06, z + .04]], .006, 'orange', 24, 6);
  for (const q of [-.24, .24]) for (const s of [-1, 1]) { // brazos estabilizadores que abrazan el arma y umbilical
    hose(S, [[x + q * L, y + .035, z + s * .03], [x + q * L, y + .025, z + s * .105], [x + q * L, y - .045, z + s * .132], [x + q * L, y - .075, z + s * .108]], .012, 'steel', 14, 9, .7); S.geom(rbox(.075, .030, .014, .005, 2), 'black', { pos: [x + q * L, y - .072, z + s * .102], rot: [s * .7, 0, 0] }); S.geom(rbox(.10, .030, .05, .008, 2), 'dark', { pos: [x + q * L, y + .035, z + s * .075], tint: 1.8 }); }
  S.geom(cyl(.016, .016, .05, 12), 'alu', { pos: [x + L * .06, y + .02, z + .085], tint: .8 }); hose(S, [[x + L * .06, y + .0, z + .085], [x + L * .055, y - .02, z + .108], [x + L * .035, y - .03, z + .100], [x + L * .02, y - .035, z + .085]], .008, 'black', 18, 8);
}

// ----------------------------------------------------------------- Armamento
const ring = (S, x0, x1, r, tag, n = 20) => S.geom(cyl(r, r, x1 - x0, n, true), tag, { pos: [(x0 + x1) / 2, 0, 0], rot: [0, 0, Math.PI / 2] });
const ogive = (x0, L, r, k = 7, r0 = 0) => { const o = []; for (let i = 0; i <= k; i++) { const t = i / k; o.push([x0 + L * t, r0 + (r - r0) * Math.pow(Math.sin(t * Math.PI / 2), .85)]); } return o; };
function cruciform(S, pts, th, tag, rot0 = Math.PI / 4, n = 4, tint = null) { // pts [x, radio]
  for (let i = 0; i < n; i++) { const a = rot0 + i * 2 * Math.PI / n; S.geom(plate(pts, th, th * .3), tag, { rot: [a, 0, 0], tint }); }
}
export function lathed(S, prof, tag, n = 20, tint = null) { // perfil [x,r] sobre eje X, orientado hacia fuera
  const rows = prof.map(p => { const r = []; for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI; r.push([p[0], Math.cos(a) * p[1], Math.sin(a) * p[1]]); } return r; });
  S.grid(rows, { center: i => [(prof[i][0] + prof[i + 1][0]) / 2, 0, 0], tag, closed: true, tint }); return S;
}
const bore = (S, x, r) => { lathed(S, [[x, r], [x, r * .74], [x - .1, r * .4]], 'burnt', 16); };

export { WPN } from './weapons.js';

// ----------------------------------------------------------------- Tren
export function wheel(OUT, c, r0, w, tag = 'white') { // eje Z, cara exterior +z
  const S = new Soup(), r = r0 * 1.022; // cubierta sin carga; más abajo se aplasta contra el suelo
  const k = r * .56, h = w / 2, N = 72, put = (pr, t, tint = null) => S.geom(lathe(pr, N), t, { pos: c, rot: [Math.PI / 2, 0, 0], tint });
  const at = (rr, z, a) => [c[0] + rr * Math.cos(a), c[1] + rr * Math.sin(a), c[2] + z];
  const T = [[k, -h * .72], [k * 1.06, -h * .80], [r * .72, -h * .96], [r * .82, -h], [r * .90, -h * .97], [r * .955, -h * .86], [r * .985, -h * .74]], g = r * .022, half = [];
  for (const z of [-.50, -.17, .17, .50]) half.push([r * (.998 - .012 * z * z), h * (z - .035)], [r - g, h * (z - .028)], [r - g, h * (z + .028)], [r * (.998 - .012 * z * z), h * (z + .035)]);
  put([...T, ...half, ...T.map(([a, b]) => [a, -b]).reverse()], 'rubber'); for (const s of [-1, 1]) { const q = [[r * .74, s * h * .985], [r * .752, s * h * 1.005], [r * .765, s * h * .995]]; put(s > 0 ? q.reverse() : q, 'rubber', 1.8); }
  { // flanco: marcado en relieve (talla y fabricante simulados por bloques), aro de desgaste y testigos
    for (const s of [-1, 1]) for (const [a0, n, sz] of [[.5, 9, 1], [2.6, 7, 1], [4.7, 11, .7]]) for (let i = 0; i < n; i++) { if ((i * 7 + n) % 5 === 3) continue; const a = a0 + i * .085 * sz, b = .30 + .7 * ((i * 37 + n * 11) % 10) / 10; S.geom(rbox(r * .052 * sz, r * .040 * b * sz, .005, .0012), 'rubber', { pos: at(r * .835, s * h * .992, a), rot: [0, 0, a + Math.PI / 2], tint: 2.3 }); }
  }
  // llanta exterior: labio, garganta, disco con ventanas y tapa de cubo
  put([[k * 1.03, h * .70], [k * 1.03, h * .84], [k * .97, h * .86], [k * .93, h * .80], [k * .90, h * .50], [k * .82, h * .40], [k * .52, h * .46], [k * .46, h * .62], [k * .36, h * .66], [k * .34, h * .80], [k * .24, h * .86], [.001, h * .87]], tag);
  put([[.001, -h * .30], [k * .90, -h * .30], [k * .93, -h * .80], [k * .97, -h * .86], [k * 1.03, -h * .84], [k * 1.03, -h * .70]], tag, .8);
  for (let i = 0; i < 9; i++) { const a = i / 9 * 2 * Math.PI, b = a + .35; S.geom(cyl(k * .105, k * .105, .006, 18), 'black', { pos: at(k * .69, h * .435, a), rot: [Math.PI / 2, 0, 0] }); S.geom(cyl(.009, .009, .016, 6), 'steel', { pos: at(k * .86, h * .47, b), rot: [Math.PI / 2, 0, 0] }); if (i % 3) S.geom(cyl(.006, .006, .012, 6), 'steel', { pos: at(k * .29, h * .84, a), rot: [Math.PI / 2, 0, 0] }); }
  S.geom(cyl(.006, .008, .05, 8), 'black', { pos: at(k * .75, h * .56, .9), rot: [Math.PI / 2, 0, 0] });
  // paquete de frenos de carbono, pistones y latiguillo en la cara interior
  for (let i = 0; i < 5; i++) S.geom(cyl(k * .84, k * .84, h * .055, 40), i % 2 ? 'burnt' : 'dark', { pos: [c[0], c[1], c[2] - h * (.36 + .085 * i)], rot: [Math.PI / 2, 0, 0], tint: i % 2 ? 1.3 : 2.2 });
  S.geom(cyl(k * .70, k * .70, h * .12, 32), 'steel', { pos: [c[0], c[1], c[2] - h * .82], rot: [Math.PI / 2, 0, 0], tint: .55 }); for (let i = 0; i < 7; i++) S.geom(cyl(k * .085, k * .085, h * .1, 12), 'alu', { pos: at(k * .54, -h * .92, i / 7 * 2 * Math.PI), rot: [Math.PI / 2, 0, 0] });
  const g0 = c[1] - r0; S.map((x, y, z) => { const R = Math.hypot(x - c[0], y - c[1]); if (R < k * 1.05) return [x, y, z]; const u = clamp((c[1] - y) / r0 - .55, 0, .45) / .45, q = u * u * (3 - 2 * u); return [x, Math.max(y, g0 + .0015), c[2] + (z - c[2]) * (1 + .075 * q * (1 - Math.abs(R / r - .82) * 2.4))]; }); OUT.add(S); // huella plana y flanco abombado por el peso
}
/** Cinta roja de seguridad «remove before flight» colgada de un pasador. */
export function rbf(S, [x, y, z], len = .42, a = 0) {
  const D = new Soup(), n = 14, w = .032, R = Array.from({ length: n + 1 }, (_, i) => { const t = i / n, b = Math.sin(t * 5.2) * .022 * t, tw = a + Math.sin(t * 3.1) * .55, c = Math.cos(tw) * w, d = Math.sin(tw) * w; return [[x + b - c, y - .05 - t * len, z + d + b * .6], [x + b + c, y - .05 - t * len, z - d + b * .6]]; });
  const seg = (i0, i1, tag) => D.grid(R.slice(i0, i1 + 1), { center: [x, y - len / 2, z - 9], tag }); seg(0, 4, 'red'); seg(4, 5, 'mwhite'); seg(5, 11, 'red'); seg(11, 12, 'mwhite'); seg(12, n, 'red'); S.add(D.both());
  S.geom(cyl(.011, .011, .07, 10), 'steel', { pos: [x, y - .01, z], rot: [Math.PI / 2, 0, 0] }); rod(S, [x, y, z], [x, y - .055, z], .003, 'steel', 6);
}
/** Pata oleoneumática: de a (anclaje) a b (eje de rueda). */
export function strut(S, a, b, r, { col = 'white', side = 1, links = true, k = .56 } = {}) {
  const m = a.map((v, i) => lerp(v, b[i], k)), n = a.map((v, i) => lerp(v, b[i], k + .03));
  rod(S, a, m, r, col, 16); rod(S, m, b, r * .66, 'chrome', 14); rod(S, a.map((v, i) => lerp(v, b[i], k - .05)), n, r * 1.18, 'steel', 16); rod(S, a, a.map((v, i) => lerp(v, b[i], .08)), r * 1.25, col, 14);
  if (links) { const e = a.map((v, i) => lerp(v, b[i], .72)), d = r * 2.9, x = e[0] + d; for (const z of [-1, 1]) { rod(S, [n[0] + r, n[1], n[2] + z * r * .5], [x, e[1], e[2] + z * r * .25], r * .2, col, 6); rod(S, [x, e[1], e[2] + z * r * .25], [lerp(a[0], b[0], .93) + r * .6, lerp(a[1], b[1], .93), lerp(a[2], b[2], .93) + z * r * .5], r * .2, col, 6); } S.geom(cyl(r * .3, r * .3, r * 1.4, 8), 'steel', { pos: [x, e[1], e[2]], rot: [Math.PI / 2, 0, 0] }); }
  hose(S, [a.map((v, i) => v + (i === 0 ? r * 1.2 : 0)), m.map((v, i) => v + (i === 0 ? r * 1.5 : 0)), [lerp(a[0], b[0], .8) + r * 2.2, lerp(a[1], b[1], .8), lerp(a[2], b[2], .8) + side * r], b.map((v, i) => v + (i === 0 ? r : 0))], .009, 'black', 20, 5);
  { // orejetas, abrazaderas de latiguillos, placa de datos, cáncamo de remolque y pinza de freno
    const P = u => a.map((v, i) => lerp(v, b[i], u)); for (const u of [.16, .30, .44]) rod(S, P(u - .008), P(u + .008), r * 1.12, 'steel', 16, .8);
    for (const u of [.20, .36]) S.geom(rbox(r * .5, r * .5, r * .9, .004), 'dark', { pos: [P(u)[0] + r * 1.15, P(u)[1], P(u)[2]] });
    S.geom(rbox(.006, r * 1.4, r * .9, .002), 'alu', { pos: [P(.26)[0] - r * 1.02, P(.26)[1], P(.26)[2]], tint: .9 }); S.geom(rbox(r * 1.1, r * 1.8, r * 1.5, .012, 2), 'white', { pos: [P(.955)[0], P(.955)[1] + r * .5, P(.955)[2]], tint: .9 });
    hose(S, [[P(.10)[0] - r * 1.1, P(.10)[1], P(.10)[2]], [P(.45)[0] - r * 1.5, P(.45)[1], P(.45)[2] + side * r * .4], [P(.72)[0] - r * 3.0, P(.72)[1], P(.72)[2] + side * r * .8], [P(.95)[0] - r * 1.0, P(.95)[1] + r, P(.95)[2] + side * r]], .010, 'black', 26, 6); for (const u of [.14, .42]) S.geom(cyl(.014, .014, .03, 10), 'alu', { pos: [P(u)[0] - r * 1.2, P(u)[1], P(u)[2]] });
  }
  hose(S, [a.map((v, i) => v + (i === 2 ? r * 1.1 : 0)), m.map((v, i) => v + (i === 2 ? r * 1.3 : 0)), b.map((v, i) => v + (i === 2 ? r : 0))], .006, 'steel', 12, 5);
}

export { seat, pilot, tub } from './cockpit.js';

/** Rejilla de cristal/cúpula: x en [x0,x1], semiancho w(x), base b(x), altura top(x). Exponentes de superelipse a,b. */
export function dome(x, th, { w, base, top, a = .82, b = .95 }, off = 0) {
  const W = Math.max(0, w(x)), yb = base(x), H = Math.max(0, top(x) - yb), c = Math.cos(th), s = Math.sin(th);
  return [x, yb + (H + off) * Math.sign(s) * Math.abs(s) ** b, (W + off) * Math.sign(c) * Math.abs(c) ** a];
}
/** Parche de cúpula entre estaciones y ángulos (para vidrio y marcos). */
export function domePatch(S, D, { xs, t0 = 0, t1 = Math.PI, n = 36, off = 0, tag, th = 0, dx = null, tint = null }) {
  const row = (x, o) => { const r = []; for (let i = 0; i <= n; i++) { const t = lerp(typeof t0 === 'function' ? t0(x) : t0, typeof t1 === 'function' ? t1(x) : t1, i / n); r.push(dome(dx ? x + dx(t) : x, t, D, o)); } return r; };
  const cx = i => [xs[i], D.base(xs[i]) - .15, 0], R = xs.map(x => row(x, off));
  S.grid(R, { center: cx, tag, tint });
  if (th) { const Q = xs.map(x => row(x, off - th)); S.grid(Q, { center: cx, tag, inv: true, tint: .6 }); S.grid([R[0], Q[0]], { tag, tint }); S.grid([Q[0], R[0]], { tag, tint }); const e = R.length - 1; S.grid([R[e], Q[e]], { tag, tint }); S.grid([Q[e], R[e]], { tag, tint }); for (const j of [0, n]) { S.grid([R.map(r => r[j]), Q.map(r => r[j])], { tag, tint }); S.grid([Q.map(r => r[j]), R.map(r => r[j])], { tag, tint }); } }
}

/** Junta de goma y marco del borde de cabina: remata el recorte del revestimiento. */
export function sillSeal(ac, hx, w) {
  const y = (x, z) => (ac.sy(x, Math.max(.004, Math.abs(z)), 1) ?? 2.5) + .003, side = s => hx.map(x => [x, y(x, w(x)), s * w(x)]), bar = x => Array.from({ length: 13 }, (_, i) => { const z = lerp(-w(x), w(x), i / 12); return [x, y(x, z), z]; });
  for (const p of [side(1), side(-1), bar(hx[0]), bar(hx[hx.length - 1])]) { hose(ac.detail, p, .013, 'dark', 90, 9, 1.3); }
}

/** Labio estructural de cada hueco de la piel: marco enrasado con espesor real y junta de goma, en vez del canto del recorte. */
export function rims(ac) {
  const inP = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [a, b] = P[i], [d, e] = P[j]; if ((b > y) !== (e > y) && x < (d - a) * (y - b) / (e - b) + a) c = !c; } return c; };
  for (const h of ac.holes) { if (h.seal) continue; const s = h.region === 'top' ? 1 : -1; if (h.region === 'side') continue;
    let ar = 0; const P = h.poly; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; ar += p[0] * q[1] - q[0] * p[1]; }); const sg = Math.sign(ar), n = P.length;
    const nor = P.map((p, i) => { const a = P[(i + n - 1) % n], b = P[(i + 1) % n], f = (u, v) => { const l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1; return [sg * (v[1] - u[1]) / l, -sg * (v[0] - u[0]) / l]; }, A = f(a, p), B = f(p, b), m = [A[0] + B[0], A[1] + B[1]], l = Math.hypot(...m) || 1, k = 1 / Math.max(.45, (m[0] * A[0] + m[1] * A[1]) / l); return [m[0] / l * k, m[1] / l * k]; });
    const S = new Soup(), Y = (x, z) => ac.sy(x, Math.max(.004, z), s), W = .024, dp = .05;
    for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], na = nor[i], nb = nor[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-3) continue; const mx = (a[0] + b[0]) / 2 + (na[0] + nb[0]) * .02, mz = (a[1] + b[1]) / 2 + (na[1] + nb[1]) * .02; if (mz < .02 || (h.xm && mx > h.xm) || ac.holes.some(o => o !== h && o.region === h.region && inP(o.poly, mx, mz))) continue;
      const m = Math.max(1, Math.ceil(L / .12)), R = [[], [], [], []]; let ok = true; for (let j = 0; j <= m; j++) { const t = j / m, x = lerp(a[0], b[0], t), z = lerp(a[1], b[1], t), nx = lerp(na[0], nb[0], t), nz = lerp(na[1], nb[1], t), at = d => { const X = x + nx * d, Z = z + nz * d, y = Y(X, Z); if (y === null) ok = false; return [X, y ?? 0, Math.max(.001, Z)]; }; const o = at(W), i0 = at(-.003); if (!ok || Math.abs(o[1] - i0[1]) > .08) { ok = false; break; } R[0].push([o[0], o[1] + s * .0006, o[2]]); R[1].push([lerp(o[0], i0[0], .25), lerp(o[1], i0[1], .25) + s * .004, lerp(o[2], i0[2], .25)]); R[2].push([i0[0], i0[1] + s * .0035, i0[2]]); R[3].push([i0[0], i0[1] - s * dp, i0[2]]); }
      if (!ok) continue; const c = [R[2][0][0] + na[0], R[2][0][1] - s * 2, R[2][0][2] + na[1]]; S.grid([R[0], R[1], R[2]], { center: c, tag: s > 0 ? 'grey' : 'grey', tint: 1.15 }); for (const f of [0, 1]) S.grid([R[2], R[3]], { center: [R[2][0][0] + na[0] * 3, R[2][0][1], R[2][0][2] + na[1] * 3], tag: h.xm ? 'ti' : 'bay', tint: h.xm ? .5 : .62, inv: !!f }); }
    ac.detail.add(S.both()); }
}
