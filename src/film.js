// Dirección de los tres cortos. Cada plano es independiente y determinista: se puede reproducir en la app o exportar por partes.
import * as THREE from 'three';
import { clamp, lerp } from './geo.js';
import { halton } from './pass.js';
import { LAMPS } from './env.js';
import { LOOK } from './config.js';

const smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  },
  mix3 = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
/** Trayectoria entre dos o tres puntos (Bézier cuadrática si hay tres), a velocidad casi constante para que los cortes no frenen. */
const path = (...p) =>
  p.length === 2
    ? u => mix3(p[0], p[1], u)
    : u =>
        p[0].map((_, i) => {
          const c = 2 * p[1][i] - (p[0][i] + p[2][i]) / 2;
          return (1 - u) ** 2 * p[0][i] + 2 * u * (1 - u) * c + u * u * p[2][i];
        });
const soft = u => lerp(u, u * u * (3 - 2 * u), 0.6);

/** Encendido de una luminaria: destello, duda y régimen. s = segundos desde que recibe tensión. */
const strike = s => (s < 0 ? 0 : s < 0.07 ? 0.9 : s < 0.16 ? 0.12 : s < 0.22 ? 0.7 : s < 0.3 ? 0.25 : smooth(0.26, 0.9, s));
/** Orden de encendido: hileras centrales, del fondo (x > 0) hacia la cámara. */
export const LAMP_CUES = [
  [1.3, [4]],
  [2.2, [3]],
  [3.1, [2]],
  [4.0, [1]],
];
const lampLevels = t => {
  const L = Array(24).fill(0);
  for (const [at, cols] of LAMP_CUES) for (const i of cols) for (const j of [1, 2]) L[j * 6 + i] = strike(t - at - (j - 1) * 0.06);
  return L;
};

/*
 * Coordenadas de cámara en el marco del avión principal: x desde el morro hacia atrás, y sobre el suelo, z a babor. Con `all`, en el del mundo.
 * from: estado al entrar (can, bays: 0-1; eng: [giro, mando, régimen]) · cam(u) → {e, t, fov, ap, f, roll} · run(c): lo que cambia durante el plano
 */
export const FILMS = {
  metro: {
    title: 'Metro a metro',
    file: '1-metro-a-metro.mp4',
    ex: 1.18,
    sub: 'F-22A Raptor',
    about: 'La nave despierta por hileras y la cámara recorre el F-22 a un palmo de la chapa.',
    shots: [
      {
        d: 6.6,
        mode: 'f22',
        scene: 'hangar',
        night: true,
        cam: u => ({ e: path([-13.5, 0.62, 5.4], [-11.2, 0.86, 4.7])(soft(u)), t: [5.5, 2.55, 0], fov: 25, ap: 0.012, f: [2, 2, 0] }),
        run: ({ app, t, u }) => {
          const L = lampLevels(t),
            k = (L[7] + L[8] + L[9] + L[10]) / 4;
          app.hangar.relight('night', L);
          app.scene.environmentIntensity = app.look.env * (0.02 + 0.98 * k);
          app.sun.intensity = app.look.sun * k ** 1.3;
          app.rim.intensity = 0.25 + app.look.rim * k;
          app.fade = 1 - smooth(0, 0.8, t) * 1;
        },
      },
      {
        d: 5.0,
        mode: 'f22',
        scene: 'hangar',
        night: true,
        cam: u => ({
          e: path([0.3, 2.68, 2.0], [1.7, 2.95, 2.35], [3.3, 3.35, 2.6])(u),
          t: path([2.5, 2.6, 0.25], [4.1, 2.95, 0.15], [5.5, 3.0, 0.2])(u),
          fov: 30,
          ap: 0.022,
        }),
      },
      {
        d: 4.4,
        mode: 'f22',
        scene: 'hangar',
        night: true,
        ex: 1.5,
        cam: u => ({
          e: path([2.9, 0.34, 2.95], [4.7, 0.42, 3.2])(u),
          t: path([6.6, 1.45, 0.95], [8.6, 1.38, 1.2])(u),
          fov: 38,
          ap: 0.026,
          f: mix3([4.6, 0.7, 0], [6.6, 1.7, 1.7], soft(u)),
        }),
      },
      {
        d: 5.2,
        mode: 'f22',
        scene: 'hangar',
        night: true,
        ex: 1.25,
        cam: u => ({ e: path([5.2, 0.42, 1.35], [6.4, 0.36, 0.6])(soft(u)), t: path([9.6, 1.75, 0.35], [9.6, 1.95, 0.2])(u), fov: 52, ap: 0.012 }),
        run: ({ jets, t }) => {
          if (t > 0.55) for (const j of jets) for (const k of new Set(j.weapons.map(w => w.bay))) j.doorTo[k] = 1;
          if (t > 0.55) for (const j of jets) j.railTo = 1;
        },
      },
      {
        d: 4.8,
        mode: 'f22',
        scene: 'hangar',
        night: true,
        from: { bays: 1, can: 0 },
        cam: u => ({ e: path([-1.4, 4.05, 4.4], [0.6, 4.7, 5.0], [2.9, 5.0, 4.9])(u), t: [4.35, 3.25, 0], fov: 33, ap: 0.028 }),
        run: ({ jets }) => {
          for (const j of jets) j.canTo = 1;
        },
      },
      {
        d: 3.8,
        mode: 'f22',
        scene: 'hangar',
        night: true,
        from: { bays: 1, can: 1, eng: [0.3, 0.05, 'idle'] },
        cam: u => ({ e: path([22.6, 1.75, 2.9], [21.9, 2.25, 1.1])(u), t: path([17.2, 2.35, 0.7], [17.0, 2.4, 0.5])(u), fov: 40, ap: 0.028 }),
      },
      {
        d: 6.6,
        mode: 'f22',
        scene: 'hangar',
        night: true,
        from: { bays: 1, can: 1, eng: [0.55, 0.12, 'idle'] },
        cam: u => ({ e: path([-5.6, 1.5, 5.2], [-8.4, 2.6, 8.4], [-12.6, 4.6, 11.2])(soft(u)), t: path([4.5, 2.3, 0], [7.4, 2.1, 0])(u), fov: 32, ap: 0.006 }),
        run: ({ app, t, d }) => {
          app.card(smooth(2.0, 3.2, t));
          app.fade = smooth(d - 1.1, d - 0.1, t);
        },
      },
    ],
  },
  linea: {
    title: 'Línea de luz',
    file: '2-linea-de-luz.mp4',
    ex: 1.4,
    sub: 'F-35A · Su-57 · F-22A',
    about: 'Plató negro y una sola idea: tiras de luz que giran y dibujan tres siluetas.',
    shots: [
      {
        d: 5.0,
        mode: 'f35',
        scene: 'studio',
        night: true,
        cam: u => ({ e: path([5.2, 1.6, 19.5], [9.4, 1.8, 19.5])(u), t: path([6.6, 2.05, 0], [8.2, 2.05, 0])(u), fov: 30, ap: 0 }),
        run: ({ sweep, app, t }) => {
          sweep(-1.2, 0.5, 1.5);
          app.fade = 1 - smooth(0, 0.6, t);
        },
      },
      {
        d: 4.3,
        mode: 'f35',
        scene: 'studio',
        night: true,
        cam: u => ({ e: path([-6.4, 2.05, 1.7], [-3.9, 2.5, 2.5])(u), t: path([2.4, 2.35, 0], [3.4, 2.55, 0])(u), fov: 27, ap: 0.018, f: [2.6, 2.6, 0.4] }),
        run: ({ sweep }) => sweep(0.75, -0.45, 1.15),
      },
      {
        d: 4.3,
        mode: 'su57',
        scene: 'studio',
        night: true,
        cam: u => ({ e: path([-5.0, 7.6, 11.5], [0.5, 9.2, 12.5])(u), t: path([8.0, 1.9, 0], [10.0, 1.9, 0])(u), fov: 33, ap: 0 }),
        run: ({ sweep }) => sweep(-0.95, 0.55, 1.2),
      },
      {
        d: 4.3,
        mode: 'su57',
        scene: 'studio',
        night: true,
        cam: u => ({ e: path([25.2, 2.1, 4.4], [24.4, 2.9, 2.2])(u), t: path([17.5, 2.2, 0.6], [17.5, 2.3, 0])(u), fov: 33, ap: 0.016 }),
        run: ({ sweep }) => sweep(0.95, -0.3, 1.25),
      },
      {
        d: 4.3,
        mode: 'f22',
        scene: 'studio',
        night: true,
        cam: u => ({ e: path([9.0, 27, 0.6], [9.8, 24, 0.6])(u), t: path([9.2, 1.5, 0], [9.8, 1.5, 0])(u), fov: 32, ap: 0, roll: lerp(-0.2, 0.12, u) }),
        run: ({ sweep }) => sweep(-0.85, 0.75, 1.2),
      },
      {
        d: 4.3,
        mode: 'f22',
        scene: 'studio',
        night: true,
        cam: u => ({ e: path([-1.2, 3.1, 3.4], [2.2, 3.5, 3.9])(u), t: path([3.2, 2.95, 0], [5.0, 3.0, 0])(u), fov: 31, ap: 0.024 }),
        run: ({ sweep }) => sweep(0.55, -0.6, 1.25),
      },
      {
        d: 7.4,
        mode: 'all',
        scene: 'studio',
        night: true,
        cam: u => ({ e: path([-27, 1.7, 5.5], [-31, 3.4, 4.2], [-37, 6.2, 2.4])(soft(u)), t: path([1, 2.2, -0.5], [2, 1.4, -0.8])(u), fov: 36, ap: 0 }),
        run: ({ sweep, app, t, d }) => {
          sweep(-0.75, 0.1, 2, x => smooth(-0.35, 0.6, x));
          app.sun.intensity = 0.12 + 1.1 * smooth(0.8, 3.6, t);
          app.card(smooth(2.7, 3.9, t));
          app.fade = smooth(d - 1.2, d - 0.1, t);
        },
      },
    ],
  },
  ocaso: {
    title: 'Ocaso',
    x: 0.5, // fundido encadenado entre planos (solo en la exportación)
    file: '3-ocaso.mp4',
    sub: 'F-35A · F-22A · Su-57',
    about: 'Del último sol a la noche cerrada, con los tres cazas en marcha sobre la plataforma mojada.',
    shots: [
      {
        d: 6.2,
        mode: 'all',
        scene: 'pista',
        hour: [0, 0.02],
        wet: 0.035,
        cam: u => ({ e: path([-3.5, 0.55, 38], [1.5, 0.75, 34])(soft(u)), t: path([-8.5, 4.4, 0], [-4.5, 4.0, 0])(u), fov: 30, ap: 0 }),
        run: ({ app, t }) => {
          app.fade = 1 - smooth(0, 1.1, t);
        },
      },
      {
        d: 4.6,
        mode: 'f35',
        scene: 'pista',
        hour: [0.03, 0.05],
        fill: 1.5,
        wet: 0.02,
        cam: u => ({ e: path([-9.5, 1.15, 6.0], [-7.2, 1.35, 7.4])(u), t: path([4.6, 2.35, 0], [5.4, 2.4, 0])(u), fov: 28, ap: 0.014, f: [3, 2.3, 0.6] }),
      },
      {
        d: 4.4,
        mode: 'f22',
        scene: 'pista',
        hour: [0.06, 0.09],
        fill: 1.1,
        from: { can: 1 },
        cam: u => ({ e: path([1.0, 3.25, 4.4], [3.1, 3.6, 4.7])(u), t: path([4.4, 3.35, 0], [5.0, 3.3, 0])(u), fov: 34, ap: 0.026 }),
        run: ({ jets, t }) => {
          if (t > 0.3) for (const j of jets) j.canTo = 0;
        },
      },
      {
        d: 4.8,
        mode: 'f35',
        scene: 'pista',
        hour: [0.12, 0.17],
        fill: 1.4,
        from: { eng: [0.5, 0.1, 'mil'] },
        cam: u => ({ e: path([21.8, 1.35, 3.6], [20.6, 1.75, 2.5])(u), t: path([13.8, 2.1, 0], [14.0, 2.1, 0])(u), fov: 36, ap: 0.02 }),
      },
      {
        d: 5.6,
        mode: 'f22',
        scene: 'pista',
        hour: [0.22, 0.32],
        wet: 0.03,
        from: { eng: [0.97, 0.6, 'mil'] },
        cam: u => ({ e: path([30.5, 1.2, 9.2], [27.5, 1.5, 8.4])(u), t: path([15.5, 2.5, -0.4], [14.0, 2.6, -0.4])(u), fov: 37, ap: 0 }),
        run: ({ app, t }) => app.eng.set(t > 0.7 ? 'ab' : 'mil'),
      },
      {
        d: 4.6,
        mode: 'su57',
        scene: 'pista',
        hour: [0.42, 0.5],
        fill: 0.5,
        wet: 0.05,
        from: { eng: [1, 1, 'ab'] },
        cam: u => ({ e: path([18.5, 0.6, 17.5], [22.0, 0.7, 16.5])(u), t: path([18.0, 2.0, 0], [20.5, 2.0, 0])(u), fov: 40, ap: 0 }),
      },
      {
        d: 8.0,
        mode: 'all',
        scene: 'pista',
        hour: [0.62, 0.92],
        wet: 0.03,
        from: { eng: [1, 1, 'ab'] },
        cam: u => ({ e: path([33, 2.0, 15], [35, 5.5, 16], [39, 11.0, 17.5])(soft(u)), t: path([4, 2.6, -2], [3, 1.4, -2.5])(u), fov: 42, ap: 0 }),
        run: ({ app, t, d }) => {
          app.card(smooth(3.0, 4.3, t));
          app.fade = smooth(d - 1.5, d - 0.1, t);
        },
      },
    ],
  },
};
for (const f of Object.values(FILMS)) {
  let t = 0;
  for (const s of f.shots) {
    s.t0 = t;
    t += s.d;
  }
  f.d = t;
}

const _a = new THREE.Vector3(),
  _b = new THREE.Vector3();

export class Film {
  /** @param q exportación: {w, h, fps, subs, shutter}; sin él, reproducción en directo */
  constructor(app, id) {
    this.app = app;
    this.id = id;
    this.F = FILMS[id];
    this.t = -1;
    this.shot = null;
    this.focus = 10;
    this.ap = 0;
    this.log = null;
  }
  /** Entra en un plano: estado mecánico, escenario y luz de partida. */
  enter(s) {
    const a = this.app,
      S = a.S,
      { can = 0, bays = 0, eng = [0, 0, 'off'] } = s.from || {};
    this.shot = s;
    a.pov = false;
    a.tw = null;
    S.eng = eng[2];
    S.cam = 'insp';
    const setts = S.scene !== s.scene || S.night !== !!s.night || s.hour || this.fresh !== s.scene;
    S.mode = s.mode;
    if (setts) a.setScene(s.scene, !!s.night, true);
    this.fresh = s.scene;
    a.setMode(s.mode, true);
    if (s.scene === 'hangar') a.hangar.relight('night', LAMPS.night);
    if (s.scene === 'hangar') a.hangar.setMeter(false);
    a.dress({ ex: LOOK[s.scene][+!!s.night].ex * (this.F.ex || 1) * (s.ex || 1) });
    a.sets.pista.fu.uWet.value = s.wet ?? 0;
    a.scene.environmentRotation.set(0, 0, 0);
    a.eng.set(eng[2]);
    a.eng.force(eng[0], eng[1]);
    for (const j of a.jets) {
      j.canT = j.canTo = can;
      j.railT = j.railTo = bays;
      for (const k of new Set(j.weapons.map(w => w.bay))) {
        j.doorT[k] = j.doorTo[k] = bays;
        j.doorV[k] = 0;
      }
    }
    a.fade = 0;
    a.card(0);
    this.hourAt = -9;
    for (const g of a.post.cp.u.uGa.value) g.y = 0; // sin los cristales de la interfaz
    a.wake(9e9);
  }
  /** Lleva la película al instante t (s): mecánica, luz y cámara. Solo avanza; para ir atrás se vuelve a entrar en el plano. */
  to(t, s) {
    const F = this.F,
      a = this.app;
    if (!s) t = Math.min(t, F.d - 1e-4);
    s ??= F.shots.find(x => t < x.t0 + x.d) || F.shots[F.shots.length - 1];
    if (s !== this.shot || t < this.t) {
      this.enter(s);
      this.t = s.t0;
      this.pose(0, s);
    }
    while (this.t < t - 1e-9) {
      const dt = Math.min(1 / 48, t - this.t);
      this.t += dt;
      a.time += dt;
      this.pose(this.t - s.t0, s);
      a.eng.update(dt);
      a.advance(dt);
    }
  }
  pose(t, s) {
    const a = this.app,
      u = clamp(t / s.d, 0, 1.15),
      j = a.lead,
      c = s.cam(u),
      all = s.mode === 'all',
      W = (p, v) => v.set(all ? p[0] : p[0] - j.ac.cg[0] + j.root.position.x, p[1], all ? p[2] : p[2] + j.root.position.z),
      cam = a.cam;
    if (s.hour) this.hour(lerp(...s.hour, u), t);
    s.run?.({ app: a, jets: a.vis, t, u, d: s.d, sweep: (r0, r1, k = 1, g = () => 1) => this.sweep(lerp(r0, r1, u), k * g(u)) });
    W(c.e, cam.position);
    W(c.t, _b);
    a.oc.target.copy(_b);
    // en pantallas menos apaisadas que el formato original se abre el campo para conservar la composición
    const k = Math.max(1, Math.min(1.75, 2 / a.asp));
    cam.fov = (Math.atan(Math.tan((c.fov * Math.PI) / 360) * k) * 360) / Math.PI;
    cam.updateProjectionMatrix();
    cam.lookAt(_b);
    if (c.roll) cam.rotateZ(c.roll);
    cam.updateMatrixWorld();
    if (s.fill) {
      // reflector junto a la cámara para los planos a contraluz
      a.rim.intensity = s.fill;
      a.rim.color.setRGB(1, 0.84, 0.8);
      a.rim.position
        .copy(cam.position)
        .sub(_b)
        .setY(cam.position.y + 5);
    }
    this.ap = (c.ap || 0) * 0.42;
    this.focus = cam.position.distanceTo(c.f ? W(c.f, _a) : _b);
  }
  /** Giro de las tiras de luz alrededor del eje longitudinal del avión. */
  sweep(r, k) {
    const a = this.app;
    a.scene.environmentRotation.set(r, 0, 0);
    a.scene.environmentIntensity = a.look.env * k * 1.25;
    a.sun.intensity = 0.12;
    a.rim.intensity = 0;
  }
  /** Hora de la pista: el entorno se recaptura cada 1/6 s. */
  hour(e, t) {
    const a = this.app,
      p = a.sets.pista;
    if (this.muteLight || Math.abs(t - this.hourAt) < 1 / 6) return;
    this.hourAt = t;
    p.look = p.hour(e);
    const old = p.filmEnv;
    p.env = p.filmEnv = p.capture();
    a.dress({ ex: lerp(0.98, 1.3, smooth(0.15, 0.75, e)), env: 1 });
    a.light();
    old?.dispose();
  }
  /** Reproducción en directo. */
  play(dt) {
    const a = this.app;
    if (this.t < 0) this.now = 0;
    this.now += Math.min(dt, 0.05);
    if (this.now >= this.F.d) return a.cine(null);
    a.r.info.reset();
    this.to(this.now);
    a.light();
    a.present();
    a.snd.update(a.eng.state(), this.focus, a.S.scene, a.motion(), undefined, this.vol);
  }
  /** Los motores acompañan a la música, sin taparla, y se apagan con el fundido final. */
  get vol() {
    return (this.app.eng.state().ab > 0.1 ? 0.3 : 0.5) * (1 - this.app.post.cp.u.uFd.value);
  }
  /** Fotograma i de la exportación: `subs` muestras repartidas en el tiempo de obturación, la pupila, el píxel y la lámpara. */
  frame(i, { shot, fps = 24, subs = 8, shutter = 0.4 } = {}) {
    const a = this.app,
      s = this.F.shots[shot] ?? this.F.shots.find(x => i / fps < x.t0 + x.d);
    if (!s.cam(0).ap) subs = Math.ceil(subs * 0.7); // sin desenfoque que resolver basta con menos
    for (let k = 0; k < subs; k++) {
      const n = i * subs + k + 1;
      this.to((i + ((k + 0.5) / subs) * shutter) / fps, s);
      const jit = {
        x: halton(k + 1, 2) - 0.5,
        y: halton(k + 1, 3) - 0.5,
        a: (k + halton(i + 1, 5)) * 2.39996,
        r: Math.sqrt((k + 0.5) / subs),
        j: halton(n, 7),
      };
      a.light(Math.cos(jit.a) * jit.r, Math.sin(jit.a) * jit.r);
      a.draw(jit, { flames: true, dirty: !k, ap: this.ap, focus: this.focus });
      a.post.accumulate(k + 1);
    }
    a.eng.haze(a.cam, a.post.cp.u, a.asp);
    a.post.finish(i / fps, 0, a.eng.live ? 1 : 0);
  }
  /** Recorre la película sin dibujar y anota lo que necesita la banda sonora. */
  trace(step = 1 / 20) {
    const a = this.app,
      out = [],
      R = a.r.render;
    this.muteLight = true;
    a.r.render = () => {};
    for (let t = 0; t < this.F.d; t += step) {
      this.to(t);
      const e = a.eng.state();
      out.push({ t, n: e.n, thr: e.thr, ab: e.ab, servo: a.motion(), dist: this.focus, room: a.S.scene, vol: this.vol });
    }
    a.r.render = R;
    this.muteLight = false;
    this.shot = null;
    return out;
  }
  end() {
    const a = this.app;
    a.scene.environmentRotation.set(0, 0, 0);
    a.sets.pista.fu.uWet.value = 0;
    a.hangar.setMeter(true);
    a.fade = 0;
    a.card(0);
    a.busy = 0;
  }
}
