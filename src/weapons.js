// Armamento: cuerpo torneado con pintura propia (bandas, estarcidos, juntas, tornillería), aletas de perfil en doble cuña y herrajes.
import * as THREE from 'three';
import { Soup, rbox, cyl, rod, lerp } from './geo.js';

const N = 40, ROW = 256, AW = 2048, AH = 2048, PADV = 12, TAU = Math.PI * 2;
const lath = (S, prof, tag, n = N, tint = null) => { S.grid(prof.map(p => Array.from({ length: n }, (_, i) => { const a = i / n * TAU; return [p[0], Math.cos(a) * p[1], Math.sin(a) * p[1]]; })), { center: i => [(prof[i][0] + prof[i + 1][0]) / 2, 0, 0], tag, closed: true, tint }); };
/** Ojiva tangente real: radio r, longitud L, punta redondeada r0. */
const ogive = (x0, L, r, k = 16, r0 = .004) => { const R = (r * r + L * L) / (2 * r), o = [[x0, .0005]]; for (let i = 0; i <= k; i++) { const t = (i / k) ** 1.6, d = L * (1 - t); o.push([x0 + L * t + r0 * .4 * (1 - t), Math.max(r0 * .8, Math.sqrt(R * R - d * d) + r - R)]); } return o; };
const dome = (x0, r, L, k = 9) => Array.from({ length: k + 1 }, (_, i) => { const a = i / k * Math.PI / 2; return [x0 + L * (1 - Math.cos(a)), Math.max(.0005, r * Math.sin(a))]; });
/** Tobera de motor cohete: aro, garganta y divergente con fondo ennegrecido. */
const nozzle = (S, x, r) => { lath(S, [[x, r], [x + .004, r * .93], [x - .012, r * .86]], 'steel', 32, .7); const p = [[x - .012, r * .86], [x - .07, r * .58], [x - .12, r * .34], [x - .14, r * .30], [x - .19, r * .42]]; S.grid(p.map(q => Array.from({ length: 32 }, (_, i) => { const a = i / 32 * TAU; return [q[0], Math.cos(a) * q[1], Math.sin(a) * q[1]]; })), { center: i => [(p[i][0] + p[i + 1][0]) / 2, 0, 0], tag: 'burnt', closed: true, inv: true, tint: .55 }); S.geom(cyl(r * .45, r * .45, .004, 20), 'black', { pos: [x - .19, 0, 0], rot: [0, 0, Math.PI / 2] }); };

/** Aleta trapezoidal en doble cuña: q = [xLE0, xTE0, xLE1, xTE1], de r0 a r1; th = espesor en raíz. */
function fins(F, q, r0, r1, th, tag, { n = 4, rot = Math.PI / 4, hub = 0, tint = null, S = null, m0 = .3, m1 = .72 } = {}) {
  const sec = (a, b, y, h) => { const c = b - a, e = .0007; return [[a, y, e], [a + c * m0, y, h / 2], [a + c * m1, y, h / 2], [b, y, e], [b, y, -e], [a + c * m1, y, -h / 2], [a + c * m0, y, -h / 2], [a, y, -e]]; };
  const A = sec(q[0], q[1], r0, th), B = sec(q[2], q[3], r1, th * .5);
  for (let i = 0; i < n; i++) {
    const a = rot + i * TAU / n, c = Math.cos(a), s = Math.sin(a), f = p => [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c], ce = f([(q[0] + q[1]) / 2, (r0 + r1) / 2, 0]);
    F.grid([A.map(f), B.map(f)], { center: ce, tag, closed: true, tint }); F.fan(B.map(f), tag, [0, c, s], tint);
    if (hub && S) { const x = lerp(q[0], q[1], .52); rod(S, f([x, r0 - .012, 0]), f([x, r0 + .010, 0]), hub, 'steel', 14, .7); }
  }
}
const lug = (S, x, r, w = .1) => { S.geom(rbox(w, .012, .036, .004), 'steel', { pos: [x, r + .004, 0], tint: .8 }); S.geom(rbox(w * .3, .020, .046, .004), 'steel', { pos: [x - w * .2, r + .010, 0] }); };
const conduit = (S, x0, x1, r, a, w, tag, t = .012) => { const c = [0, Math.cos(a), Math.sin(a)]; S.geom(rbox(x1 - x0, t, w, .004), tag, { pos: [(x0 + x1) / 2, c[1] * (r + t * .32), c[2] * (r + t * .32)], rot: [a, 0, 0] }); };

/* ---------- pintura (unidades mm en el desarrollo del cilindro) ---------- */
const FT = '"Helvetica Neue", Helvetica, Arial, sans-serif';
class Paint {
  constructor(g, row, spec) { this.g = g; this.row = row; this.L = spec.L * 1000; this.C = Math.PI * spec.d * 1000; this.sx = AW / this.L; this.sy = (ROW - 2 * PADV) / this.C; this.r = (row * 71 + 13) % 97; }
  rnd() { this.r = (this.r * 16807 + 11) % 2147483647; return this.r / 2147483647; }
  each(f) { const g = this.g; g.save(); g.beginPath(); g.rect(0, this.row * ROW, AW, ROW); g.clip(); for (const k of [-1, 0, 1]) { g.save(); g.setTransform(this.sx, 0, 0, this.sy, 0, (this.row + 1) * ROW - PADV - (ROW - 2 * PADV)); g.translate(0, k * this.C); f(g); g.restore(); } g.restore(); }
  rect(x, w, c, a0 = 0, a1 = 1) { this.each(g => { g.fillStyle = c; g.fillRect(x, (1 - a1) * this.C, w, (a1 - a0) * this.C); }); }
  seam(x, w = 2.4) { this.rect(x, w, 'rgba(12,13,15,.85)'); this.rect(x + w, w * .6, 'rgba(255,255,255,.20)'); }
  screws(x, n, d = 7) { this.each(g => { for (let i = 0; i < n; i++) { const y = (i + .5) / n * this.C; g.fillStyle = 'rgba(20,22,25,.75)'; g.beginPath(); g.arc(x, y, d / 2, 0, TAU); g.fill(); g.fillStyle = 'rgba(170,172,176,.9)'; g.beginPath(); g.arc(x, y, d * .34, 0, TAU); g.fill(); g.fillStyle = 'rgba(30,32,35,.9)'; g.fillRect(x - d * .22, y - d * .05, d * .44, d * .1); } }); }
  /** Texto legible desde cada costado: ang .25 babor, .75 estribor. */
  text(x, ang, t, h, c = 'rgba(18,20,24,.88)', o = {}) { for (const s of o.one ? [ang] : [ang, ang + .5]) this.each(g => { const fl = s % 1 > .5; g.translate(x, (1 - s % 1) * this.C); if (fl) g.rotate(Math.PI); g.font = `${o.w || 600} ${h * 1.38}px ${FT}`; g.textAlign = fl ? 'right' : 'left'; g.textBaseline = 'middle'; g.fillStyle = c; (Array.isArray(t) ? t : [t]).forEach((q, i) => g.fillText(q, 0, i * h * 1.55)); }); }
  box(x, ang, w, h, c, lw = 2) { for (const s of [ang, ang + .5]) this.each(g => { g.strokeStyle = c; g.lineWidth = lw; g.strokeRect(x, (1 - s % 1) * this.C - h / 2, w, h); }); }
  arrows(x, ang, c = 'rgba(18,20,24,.85)', s = 26) { for (const a of [ang, ang + .5]) this.each(g => { g.fillStyle = c; const y = (1 - a % 1) * this.C; g.beginPath(); g.moveTo(x, y - s * .6); g.lineTo(x + s * .5, y + s * .4); g.lineTo(x - s * .5, y + s * .4); g.fill(); }); }
  wear(x0, x1, k = 1, dark = '30,30,32') { this.each(g => { const q = this.r; for (let i = 0; i < 150 * k; i++) { const x = lerp(x0, x1, this.rnd()), y = this.rnd() * this.C, l = 8 + this.rnd() ** 3 * 220, w = .8 + this.rnd() * 3; g.fillStyle = this.rnd() < .7 ? `rgba(${dark},${.03 + .10 * this.rnd()})` : `rgba(235,236,238,${.04 + .10 * this.rnd()})`; g.fillRect(x, y, l, w); } for (let i = 0; i < 26 * k; i++) { const x = lerp(x0, x1, this.rnd()), y = this.rnd() * this.C, r = 20 + this.rnd() * 60, G = g.createRadialGradient(x, y, 0, x, y, r); G.addColorStop(0, `rgba(${dark},${.05 + .09 * this.rnd()})`); G.addColorStop(1, `rgba(${dark},0)`); g.fillStyle = G; g.fillRect(x - r, y - r, r * 2, r * 2); } this.r = q; }); this.rnd(); }
  soot(x0, x1, a = .55) { this.each(g => { const G = g.createLinearGradient(x0, 0, x1, 0); G.addColorStop(0, 'rgba(18,16,15,0)'); G.addColorStop(1, `rgba(18,16,15,${a})`); g.fillStyle = G; g.fillRect(x0, 0, x1 - x0, this.C); }); }
}
const Y = 'rgb(222,168,18)', B = 'rgb(98,58,26)', K = 'rgba(16,18,22,.95)';

export const WPN = {
  AIM120D: { name: 'AIM-120D AMRAAM', L: 3.66, d: .178, mass: 161, build() {
    const S = new Soup(), Bd = new Soup(), F = new Soup(), h = -1.83, r = .089;
    lath(Bd, ogive(h, .53, r, 18, .005), 'mwhite', N, .92); lath(Bd, [[h + .53, r], [h + .56, r], [h + 1.2, r], [h + 1.7, r], [h + 2.6, r], [h + 3.18, r], [h + 3.648, r]], 'mgrey'); nozzle(S, h + 3.648, r);
    fins(F, [h + 1.60, h + 2.02, h + 1.96, h + 2.03], r - .004, .222, .013, 'mgrey'); fins(F, [h + 3.215, h + 3.56, h + 3.44, h + 3.565], r + .004, .222, .014, 'mgrey', { hub: .034, S });
    for (const x of [1.36, 2.42]) lug(S, h + x, r, .11); S.geom(rbox(.09, .010, .05, .004), 'dark', { pos: [h + 1.88, r + .002, 0] }); for (let i = 0; i < 3; i++) S.geom(cyl(.006, .006, .014, 8), 'copper', { pos: [h + 1.86 + i * .02, r + .008, 0] });
    conduit(S, h + 1.18, h + 3.16, r, Math.PI, .034, 'mgrey', .011); for (let i = 0; i < 9; i++) conduit(S, h + 1.25 + i * .22, h + 1.268 + i * .22, r, Math.PI, .05, 'steel', .013);
    return [S, Bd, F]; }, paint(p) {
    p.wear(560, 3640); p.rect(528, 34, 'rgb(118,122,126)'); p.seam(526); p.seam(562); p.screws(546, 12);
    for (const a of [.06, .31, .56, .81]) { p.rect(585, 92, 'rgb(158,150,132)', a, a + .11); p.rect(585, 92, 'rgba(20,20,20,.0)', a, a + .11); }
    for (const x of [735, 1180, 1590, 2085, 3185]) { p.seam(x); p.screws(x + 14, 16, 6); } p.rect(1010, 52, Y); p.rect(2150, 52, B); p.rect(3185, 5, K);
    p.text(760, .27, ['GUIDED MISSILE, INTERCEPT-AERIAL', 'AIM-120D-3      S/N CD-20417'], 13); p.text(1090, .20, 'WARHEAD  WDU-41/B', 11); p.text(1230, .29, ['AMRAAM'], 34); p.text(2240, .28, ['ROCKET MOTOR  WPU-16/B', 'HANDLE WITH CARE'], 13); p.text(2720, .22, 'NO LIFT', 16, 'rgba(150,20,16,.9)'); p.arrows(1460, .20); p.text(1485, .20, 'LIFT', 12); p.box(2222, .27, 330, 62, K, 1.6);
    p.each(g => { g.strokeStyle = 'rgba(20,22,25,.55)'; g.lineWidth = 1.8; for (const [x, a, w, q] of [[860, .5, 120, 70], [1290, .0, 90, 60], [3290, .125, 70, 50], [3290, .625, 70, 50]]) { g.strokeRect(x, a * p.C, w, q); } }); p.soot(3420, 3660, .4); } },
  AIM9X: { name: 'AIM-9X Sidewinder', L: 3.02, d: .127, mass: 85, build() {
    const S = new Soup(), Bd = new Soup(), F = new Soup(), h = -1.51, r = .0635;
    lath(S, dome(h, .044, .040, 12), 'glassk', 32); lath(S, [[h + .040, .046], [h + .048, .0475], [h + .058, .0475], [h + .062, .046]], 'steel', 32); lath(Bd, [[h + .060, .046], [h + .16, .0515], [h + .30, r - .002], [h + .315, r], [h + .8, r], [h + 1.5, r], [h + 2.3, r], [h + 3.0, r]], 'mgrey'); nozzle(S, h + 3.0, r);
    S.geom(new THREE.SphereGeometry(.024, 20, 14), 'copper', { pos: [h + .03, 0, 0] });
    fins(F, [h + .56, h + .76, h + .67, h + .765], r - .003, .140, .008, 'mgrey'); fins(F, [h + 2.66, h + 2.955, h + 2.86, h + 2.96], r + .003, .2225, .011, 'mgrey', { hub: .024, S });
    for (const x of [.86, 1.62, 2.44]) lug(S, h + x, r, .07); conduit(S, h + .82, h + 2.6, r, Math.PI, .026, 'mgrey', .009); for (let i = 0; i < 7; i++) conduit(S, h + .9 + i * .26, h + .914 + i * .26, r, Math.PI, .036, 'steel', .011);
    for (let i = 0; i < 4; i++) { const a = i * TAU / 4; S.geom(rbox(.05, .010, .022, .003), 'burnt', { pos: [h + 2.985, Math.cos(a) * r * .55, Math.sin(a) * r * .55], rot: [a, 0, 0], tint: 1.6 }); }
    return [S, Bd, F]; }, paint(p) {
    p.wear(60, 3000, .8); for (const x of [312, 535, 800, 1130, 2600]) { p.seam(x, 2); p.screws(x + 11, 10, 5); } p.rect(960, 42, Y); p.rect(1240, 42, B);
    for (const a of [.02, .27, .52, .77]) p.rect(828, 54, 'rgb(60,62,66)', a, a + .16);
    p.text(345, .27, ['GUIDANCE SECTION', 'WGU-51/B'], 9); p.text(1020, .27, ['WDU-17/B'], 11); p.text(1330, .29, ['GUIDED MISSILE  AIM-9X-2', 'S/N 90-20833'], 12); p.text(1800, .27, ['ROCKET MOTOR  MK 139 MOD 1'], 12); p.text(2280, .24, 'NO STEP', 14, 'rgba(150,20,16,.9)'); p.soot(2700, 3020, .45); } },
  R77M: { name: 'R-77M', L: 3.71, d: .2, mass: 190, build() {
    const S = new Soup(), Bd = new Soup(), F = new Soup(), h = -1.855, r = .1;
    lath(Bd, ogive(h, .5, r, 18, .006), 'mwhite', N, .96); lath(Bd, [[h + .5, r], [h + .55, r], [h + 1.3, r], [h + 2.1, r], [h + 3.0, r], [h + 3.695, r]], 'mwhite', N, .80); nozzle(S, h + 3.695, r);
    fins(F, [h + 1.50, h + 2.42, h + 1.74, h + 2.425], r - .004, .205, .012, 'mwhite', { tint: .78, m0: .12, m1: .9 }); fins(F, [h + 3.10, h + 3.56, h + 3.35, h + 3.565], r + .004, .262, .016, 'mwhite', { hub: .036, S, tint: .78 });
    for (const x of [1.38, 2.62]) lug(S, h + x, r, .13); conduit(S, h + .62, h + 3.02, r, Math.PI, .04, 'mwhite', .013); for (let i = 0; i < 10; i++) conduit(S, h + .7 + i * .24, h + .72 + i * .24, r, Math.PI, .056, 'steel', .015);
    return [S, Bd, F]; }, paint(p) {
    p.wear(500, 3690); p.rect(497, 14, K); for (const x of [512, 905, 1290, 1470, 2090, 3040]) { p.seam(x); p.screws(x + 15, 14, 7); } p.rect(1160, 34, 'rgb(205,92,28)'); p.rect(2140, 34, B); p.rect(3040, 6, K);
    for (const a of [.08, .33, .58, .83]) p.rect(930, 120, 'rgb(120,112,96)', a, a + .10);
    p.text(600, .28, ['Р-77М', 'ЗАВ. № 0317042'], 22); p.text(1230, .21, 'БЧ', 18, 'rgba(150,24,18,.9)'); p.text(2230, .27, ['РДТТ', 'НЕ УДАРЯТЬ'], 15); p.text(2700, .22, 'НЕ БРАТЬСЯ', 15, 'rgba(150,24,18,.9)'); p.arrows(1420, .2); p.soot(3420, 3710, .45); } },
  KH59: { name: 'Kh-59MK2', L: 4.2, d: .4, mass: 770, ground: true, build() {
    const S = new Soup(), F = new Soup(), h = -2.1, n = .82, q = (x, w, t, b, e = n) => { const o = []; for (let i = 0; i < 44; i++) { const a = i / 44 * TAU, c = Math.cos(a), s = Math.sin(a); o.push([x, (s > 0 ? t : b) * Math.sign(s) * Math.abs(s) ** (1 - e * .55), w * Math.sign(c) * Math.abs(c) ** (1 - e * .55)]); } return o; };
    const R = [[h + .055, .045, .04, .06], [h + .09, .07, .062, .088], [h + .16, .118, .104, .14], [h + .25, .16, .15, .18], [h + .4, .186, .178, .194], [h + .6, .2, .195, .2], [h + 1.4, .2, .195, .2], [h + 2.6, .2, .195, .2], [h + 3.3, .2, .195, .2], [h + 3.6, .192, .18, .19], [h + 3.9, .17, .15, .17], [h + 4.15, .13, .11, .12]].map(a => q(...a)); S.grid(R, { center: i => [(R[i][0][0] + R[i + 1][0][0]) / 2, 0, 0], tag: 'lgrey', closed: true });
    S.fan(q(h + 4.15, .13, .11, .12), 'burnt', [1, 0, 0], .5); S.geom(cyl(.085, .075, .09, 28, true), 'steel', { pos: [h + 4.17, 0, 0], rot: [0, 0, Math.PI / 2], tint: .5 }); lath(S, dome(h, .05, .06, 10), 'glassk', 28); lath(S, [[h + .056, .052], [h + .07, .056], [h + .085, .054]], 'steel', 28);
    S.geom(rbox(1.42, .018, .36, .004), 'grey', { pos: [h + 2.2, .205, 0], tint: .9 }); for (const s of [-1, 1]) { S.geom(rbox(1.3, .012, .012, .002), 'dark', { pos: [h + 2.2, .216, s * .012] }); S.geom(cyl(.03, .03, .03, 16), 'steel', { pos: [h + 1.62, .218, s * .08] }); }
    fins(F, [h + 3.45, h + 4.0, h + 3.72, h + 4.0], .13, .36, .022, 'lgrey', { hub: .04, S });
    S.geom(rbox(.62, .10, .22, .03, 2), 'lgrey', { pos: [h + 3.15, -.225, 0], tint: .85 }); S.geom(rbox(.02, .075, .17, .012), 'black', { pos: [h + 2.835, -.228, 0] }); for (const x of [1.6, 2.42]) lug(S, h + x, .2, .14);
    for (const x of [.62, 1.45, 2.95, 3.45]) { const a = q(h + x, .2012, .1962, .2012), b = q(h + x + .006, .2012, .1962, .2012); S.grid([a, b], { center: [h + x, 0, 0], tag: 'dark', closed: true }); for (let i = 0; i < 44; i += 2) { const c = a[i]; S.geom(cyl(.005, .005, .004, 6), 'steel', { pos: [c[0] + .022, c[1], c[2]], rot: [Math.atan2(c[2], c[1]), 0, 0], tint: .6 }); } }
    return [S, new Soup(), F]; }, paint() {} },
  R74: { name: 'R-74M2', L: 2.92, d: .17, mass: 106, build() {
    const S = new Soup(), Bd = new Soup(), F = new Soup(), h = -1.46, r = .085;
    lath(S, dome(h, .046, .044, 12), 'glassk', 32); lath(S, [[h + .044, .048], [h + .052, .050], [h + .066, .050], [h + .070, .049]], 'steel', 32); lath(Bd, [[h + .068, .049], [h + .28, .064], [h + .52, .080], [h + .62, r], [h + 1.3, r], [h + 2.2, r], [h + 2.91, r]], 'mwhite', N, .84); nozzle(S, h + 2.91, r);
    for (const a of [.4, 1.97, 3.54, 5.11]) { const p = [h + .22, Math.cos(a) * .062, Math.sin(a) * .062]; S.geom(new THREE.ConeGeometry(.004, .05, 8), 'steel', { pos: [p[0] - .02, p[1] * 1.15, p[2] * 1.15], rot: [0, 0, Math.PI / 2] }); rod(S, p, [p[0], p[1] * 1.15, p[2] * 1.15], .003, 'steel', 6); }
    fins(F, [h + .255, h + .335, h + .30, h + .338], .060, .112, .006, 'mwhite', { tint: .8 }); fins(F, [h + .47, h + .70, h + .615, h + .705], .080, .172, .010, 'mwhite', { hub: .022, S, tint: .8 }); fins(F, [h + 2.12, h + 2.66, h + 2.42, h + 2.665], r - .003, .255, .012, 'mwhite', { tint: .8 });
    for (let i = 0; i < 4; i++) { const a = i * TAU / 4; S.geom(rbox(.09, .012, .05, .003), 'burnt', { pos: [h + 2.90, Math.cos(a) * r * .62, Math.sin(a) * r * .62], rot: [a, 0, 0], tint: 1.5 }); S.geom(rbox(.12, .016, .04, .004), 'mwhite', { pos: [h + 2.78, Math.cos(a) * (r + .004), Math.sin(a) * (r + .004)], rot: [a, 0, 0], tint: .75 }); }
    for (const x of [.95, 1.72, 2.36]) lug(S, h + x, r, .09); return [S, Bd, F]; }, paint(p) {
    p.wear(70, 2900); for (const x of [395, 760, 1180, 1420, 2700]) { p.seam(x); p.screws(x + 13, 12, 6); } p.rect(1010, 30, 'rgb(205,92,28)'); p.rect(1480, 30, B); p.rect(410, 5, K);
    for (const a of [.05, .30, .55, .80]) p.rect(800, 88, 'rgb(74,76,80)', a, a + .14); p.text(1090, .29, ['Р-74М2'], 26); p.text(1240, .20, ['ЗАВ. № 41-0862'], 13); p.text(1580, .27, ['РДТТ', 'НЕ УДАРЯТЬ'], 14); p.text(2020, .22, 'НЕ БРАТЬСЯ', 13, 'rgba(150,24,18,.9)'); p.soot(2650, 2920, .5); } },
  GBU31: { name: 'GBU-31 JDAM', L: 3.88, d: .457, mass: 925, ground: true, bomb: true, build() {
    const S = new Soup(), Bd = new Soup(), F = new Soup(), h = -1.94, r = .2285;
    lath(S, [[h, .0005], [h, .034], [h + .012, .042], [h + .09, .046], [h + .1, .062]], 'steel', 28, .7); const P = [[h + .1, .064]]; for (let i = 1; i <= 16; i++) { const t = i / 16, d = 1.28 * (1 - t), R = (.1665 * .1665 + 1.28 * 1.28) / (2 * .1665); P.push([h + .1 + 1.28 * t, Math.sqrt(R * R - d * d) + r - R]); } P.push([h + 1.8, r], [h + 2.2, r], [h + 2.45, .219], [h + 2.7, .196], [h + 2.94, .170]); lath(Bd, P, 'olive', 48, 1.35);
    lath(Bd, [[h + 2.93, .182], [h + 2.96, .188], [h + 3.2, .188], [h + 3.6, .178], [h + 3.86, .158], [h + 3.875, .148]], 'lgrey', 48, .8); S.geom(cyl(.148, .148, .006, 36), 'dark', { pos: [h + 3.874, 0, 0], rot: [0, 0, Math.PI / 2] }); S.geom(cyl(.05, .05, .03, 20), 'steel', { pos: [h + 3.88, 0, 0], rot: [0, 0, Math.PI / 2], tint: .6 });
    fins(F, [h + 3.10, h + 3.78, h + 3.48, h + 3.80], .165, .318, .020, 'lgrey', { hub: .036, S, tint: .8 }); fins(F, [h + 1.02, h + 2.10, h + 1.20, h + 2.10], .222, .282, .016, 'lgrey', { rot: 0, tint: .62, m0: .06, m1: .95 });
    for (const x of [1.16, 1.98]) { const a = [], b = []; for (let i = 0; i < 48; i++) { const t = i / 48 * TAU, R = r + .003; a.push([h + x, Math.cos(t) * R, Math.sin(t) * R]); b.push([h + x + .045, Math.cos(t) * R, Math.sin(t) * R]); } S.grid([a, b], { center: [h + x, 0, 0], tag: 'steel', closed: true, tint: .55 }); for (let i = 0; i < 4; i++) { const t = (i + .5) * TAU / 4; S.geom(rbox(.055, .02, .05, .004), 'steel', { pos: [h + x + .022, Math.cos(t) * (r + .008), Math.sin(t) * (r + .008)], rot: [t, 0, 0] }); } }
    for (const x of [1.35, 2.112]) { const T = new THREE.TorusGeometry(.034, .012, 10, 20); S.geom(T, 'steel', { pos: [h + x, r + .02, 0], tint: .8 }); S.geom(cyl(.04, .044, .012, 18), 'steel', { pos: [h + x, r + .002, 0], tint: .6 }); } S.geom(cyl(.036, .036, .014, 24), 'dark', { pos: [h + 3.3, .188, 0] }); S.geom(cyl(.026, .026, .006, 24), 'mwhite', { pos: [h + 3.3, .197, 0] });
    return [S, Bd, F]; }, paint(p) {
    p.wear(100, 2900, 1.5, '18,18,14'); p.rect(620, 76, Y); p.rect(760, 76, Y); p.seam(2925, 5); p.seam(3100); p.seam(3560); p.screws(3120, 16, 11); p.screws(3580, 16, 9);
    p.text(1430, .28, ['BOMB  2000 LB  MK 84', 'TRITONAL    LOT  MHR-07'], 26, 'rgba(218,172,40,.92)'); p.text(3170, .29, ['KMU-556/B', 'GUIDANCE KIT'], 22); p.text(3170, .16, 'NO STEP', 20, 'rgba(150,20,16,.9)'); p.each(g => { for (let i = 0; i < 700; i++) { g.fillStyle = p.rnd() < .5 ? 'rgba(10,12,6,.14)' : 'rgba(140,146,110,.09)'; g.fillRect(100 + p.rnd() * 2800, p.rnd() * p.C, 5 + p.rnd() * 14, 4 + p.rnd() * 9); } }); } },
  GBU39: { name: 'GBU-39 SDB', L: 1.8, d: .19, mass: 129, ground: true, bomb: true, build() {
    const S = new Soup(), Bd = new Soup(), F = new Soup(), h = -.9; lath(Bd, [...ogive(h, .5, .088, 14, .004), [h + .9, .088], [h + 1.55, .086], [h + 1.72, .074], [h + 1.79, .058]], 'mgrey', N); S.geom(cyl(.058, .058, .006, 28), 'dark', { pos: [h + 1.79, 0, 0], rot: [0, 0, Math.PI / 2] });
    S.geom(rbox(1.08, .034, .15, .008), 'grey', { pos: [h + .95, .094, 0] }); for (const s of [-1, 1]) { S.geom(rbox(1.0, .011, .056, .003), 'lgrey', { pos: [h + .96, .117, s * .036], rot: [0, s * .008, 0] }); S.geom(cyl(.018, .018, .02, 14), 'steel', { pos: [h + .47, .118, s * .036] }); } for (const x of [.72, 1.12]) lug(S, h + x, .118, .07);
    fins(F, [h + 1.56, h + 1.72, h + 1.65, h + 1.76], .070, .155, .009, 'lgrey', { hub: .016, S }); return [S, Bd, F]; }, paint(p) {
    p.wear(60, 1780, .5); for (const x of [500, 1240, 1540]) { p.seam(x, 2); p.screws(x + 11, 10, 6); } p.rect(560, 34, Y); p.text(640, .22, ['GBU-39/B   SDB', '250 LB CLASS'], 14); p.text(1270, .21, 'NO LIFT', 13, 'rgba(150,20,16,.9)'); } }
};
const KEYS = Object.keys(WPN);
let tex = null;
export function weaponPaint() {
  if (tex) return tex; const c = document.createElement('canvas'); c.width = AW; c.height = AH; const g = c.getContext('2d'); KEYS.forEach((k, i) => { const p = new Paint(g, i, WPN[k]); WPN[k].paint(p); });
  tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.premultiplyAlpha = true; tex.anisotropy = 8; tex.onUpdate = () => { c.width = c.height = 1; tex.onUpdate = null; }; return tex;
}
/** Geometría final: une herrajes, cuerpo (con uv de pintura) y aletas (aristas vivas). */
export function buildWeapon(k, matOf) {
  const [S, Bd, F] = WPN[k].build(), row = KEYS.indexOf(k), sp = WPN[k], blank = [.5, 1 - (KEYS.indexOf('KH59') + .5) * ROW / AH, 0];
  const uvB = (t, X, Yy, Z, n0, n1, n2) => { if (Math.abs(n0) > .985) return blank; const a0 = Math.atan2(n2, -n1) / TAU; let a = Yy * Yy + Z * Z < 1e-5 ? a0 : Math.atan2(Z, -Yy) / TAU; const b = ((a0 % 1) + 1) % 1; a = ((a % 1) + 1) % 1; if (a - b > .5) a -= 1; if (b - a > .5) a += 1; const py = (row + 1) * ROW - PADV - a * (ROW - 2 * PADV); return [X / sp.L + .5, 1 - py / AH, Math.round(a * 1000)]; };
  const G = [S.build({ mat: matOf, crease: 40, uvf: () => blank }), Bd.build({ mat: matOf, crease: 40, uvf: uvB }), F.build({ mat: matOf, crease: 2.2, uvf: () => blank })].filter(g => g.attributes.position.count);
  const o = new THREE.BufferGeometry(), I = []; let off = 0; for (const g of G) { const ix = g.index.array; for (let i = 0; i < ix.length; i++) I.push(ix[i] + off); off += g.attributes.position.count; }
  for (const n of ['position', 'normal', 'uv', 'color', 'aRM']) { const s = G[0].attributes[n].itemSize, a = new Float32Array(off * s); let q = 0; for (const g of G) { a.set(g.attributes[n].array, q); q += g.attributes[n].array.length; } o.setAttribute(n, new THREE.BufferAttribute(a, s)); }
  o.setIndex(I); o.setAttribute('aAO', new THREE.BufferAttribute(new Float32Array(off).fill(1), 1)); return o;
}
