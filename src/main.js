import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildF22 } from './f22.js';
import { buildF35 } from './f35.js';
import { buildSu57 } from './su57.js';
import { Jet, bakeAO, setDetail } from './jet.js';
import { tileNoise, detailTexture } from './skin.js';
import { makeTextures } from './textures.js';
import { Hangar, makeStudio } from './env.js';
import { Post } from './post.js';
import { Engines, Sound, FLAME_LAYER } from './engine.js';
import { clamp, lerp } from './geo.js';
import { UI } from './ui.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  TEST = location.hash.includes('test'),
  CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const Q = {
  ultra: { tex: 2048, aniso: true, msaa: 4, shadow: 4096, refl: true, bloom: 6, acc: 40 },
  eq: { tex: 2048, aniso: true, msaa: 2, shadow: 2048, refl: true, bloom: 5, acc: 20 },
};
const IDS = ['f22', 'f35', 'su57'],
  SLOT = { f22: [-3, 0], f35: [4, 13], su57: [4, -15] }; // [x, z] en comparativa
const S = { mode: 'all', scene: 'hangar', cam: 'comp', q: 'ultra', can: false, bays: false, eng: 'off', snd: true };
/** Ambiente por escenario: luz principal (dirección, color, intensidad, radio aparente), contra y revelado. */
const LOOK = {
  hangar: {
    env: 1.28,
    sun: 2.2,
    col: [1, 0.97, 0.92],
    dir: [-0.18, 1, 0.3],
    soft: 0.16,
    rim: 0.5,
    ex: 1.08,
    bl: 0.14,
    con: 0.26,
    vig: 0.38,
    gl: 0,
    rough: 0.3,
  },
  studio: {
    env: 0.84,
    sun: 2.0,
    col: [1, 0.98, 0.95],
    dir: [-0.1, 1, 0.17],
    soft: 0.15,
    rim: 0.8,
    ex: 1.1,
    bl: 0.1,
    con: 0.27,
    vig: 0.3,
    gl: 0.6,
    rough: 0.04,
  },
};
const halton = (i, b) => {
  let f = 1,
    r = 0;
  while (i > 0) {
    f /= b;
    r += f * (i % b);
    i = Math.floor(i / b);
  }
  return r;
};
const tick = () => new Promise(r => setTimeout(r, 0));

class App {
  async init() {
    const ui = (this.ui = new UI(this, S));
    const cv = document.getElementById('gl');
    let r;
    try {
      r = this.r = new THREE.WebGLRenderer({ canvas: cv, antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    } catch (e) {
      ui.fatal('Este dispositivo no ha podido iniciar WebGL 2. Actualiza el sistema y vuelve a abrir la página.');
      throw e;
    }
    r.setPixelRatio(1);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.shadowMap.autoUpdate = false;
    r.info.autoReset = false;
    r.toneMapping = THREE.NoToneMapping;
    r.outputColorSpace = THREE.LinearSRGBColorSpace;
    cv.addEventListener('webglcontextlost', e => {
      e.preventDefault();
      const again = () => location.reload();
      if (document.hidden) {
        document.addEventListener('visibilitychange', again, { once: true });
        return;
      }
      ui.fatal('El dispositivo ha liberado la memoria gráfica. Toca la pantalla para continuar.');
      addEventListener('pointerdown', again, { once: true });
    }); // iPadOS libera WebGL en segundo plano: al volver se recarga sola
    const mem = navigator.deviceMemory;
    if (mem && mem < 4) S.q = 'eq';
    const q = Q[S.q];
    const sc = (this.scene = new THREE.Scene());
    this.cam = new THREE.PerspectiveCamera(34, 1, 0.12, 900);
    sc.add(this.cam);
    ui.progress(0.06, 'Hangar técnico y estudio');
    await tick();
    const T = makeTextures(r);
    setDetail(detailTexture(), T.floor);
    this.hangar = new Hangar(r, tileNoise(512, 6, 4, 5), T);
    this.studio = makeStudio(this.hangar, r, T);
    sc.add(this.hangar.group, this.studio.group);
    const shared = {},
      B = { f22: buildF22, f35: buildF35, su57: buildSu57 },
      N = { f22: 'F-22A Raptor', f35: 'F-35A Lightning II', su57: 'Su-57 Felon' };
    this.jets = [];
    for (const [i, id] of IDS.entries()) {
      ui.progress(0.2 + i * 0.25, `${N[id]}: célula, materiales y oclusión`);
      await tick();
      const j = new Jet(B[id](), { quality: q, shared });
      j.running = false;
      j.gearTo = j.gearT = 1;
      j.doorT.gear = 1;
      j.cur.thr = j.ctl.thr = 0;
      bakeAO(r, j, 56);
      sc.add(j.root);
      this.jets.push(j);
      await tick();
    }
    shared.c = shared.a = null;
    this.eng = new Engines(this.jets);
    this.snd = new Sound();
    this.hangar.vc.layers.enable(FLAME_LAYER);
    ui.progress(0.95, 'Compilando sombreadores');
    await tick();
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.sun.castShadow = true;
    sc.add(this.sun, this.sun.target);
    this.rim = new THREE.DirectionalLight(new THREE.Color(0.84, 0.92, 1), 0);
    this.rim.position.set(-9, 7, 26);
    sc.add(this.rim, this.rim.target);
    this.post = new Post(r);
    const oc = (this.oc = new OrbitControls(this.cam, cv));
    oc.enableDamping = true;
    oc.dampingFactor = 0.055;
    oc.rotateSpeed = 0.62;
    oc.zoomSpeed = 0.9;
    oc.panSpeed = 0.7;
    oc.minDistance = 1.2;
    oc.addEventListener('start', () => {
      this.idle = false;
      this.tw = null;
    });
    this.idle = !TEST && !CALM;
    this.scale = 1;
    this.ft = 16;
    this.time = 0;
    this.busy = 0;
    this.n = 0;
    this.lastP = V3();
    this.lastQ = new THREE.Quaternion();
    ui.build();
    this.setScene('hangar', true);
    this.setMode('all', true);
    this.resize();
    addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => {
      this.last = 0;
      this.wake();
    });
    this.view('comp', true);
    this.step(1 / 60);
    if (r.compileAsync) await r.compileAsync(sc, this.cam).catch(() => {});
    ui.ready();
    this.ok = true;
    if (!TEST) r.setAnimationLoop(t => this.loop(t));
  }
  get vis() {
    return S.mode === 'all' ? this.jets : this.jets.filter(j => j.id === S.mode);
  }
  get lead() {
    return this.vis[0];
  }
  get set() {
    return S.scene === 'studio' ? this.studio : this.hangar;
  }
  /** Algo se mueve: durante t segundos se recalculan sombras y contacto y se reinicia el refinado. */
  wake(t = 0.3) {
    this.busy = Math.max(this.busy, t);
    this.n = 0;
  }
  /* ---------- estado ---------- */
  setMode(m, first) {
    if (m === 'all' && S.scene === 'studio') {
      S.mode = 'all';
      this.setScene('hangar');
      return;
    }
    S.mode = m;
    const one = m !== 'all';
    for (const j of this.jets) {
      j.root.visible = !one || j.id === m;
      const s = SLOT[j.id];
      j.root.position.x = one ? 0 : s[0];
      j.root.position.z = one ? 0 : s[1];
    }
    this.place();
    if (!first) this.view(one ? (/comp|back/.test(S.cam) ? 'insp' : S.cam) : S.cam === 'back' ? 'back' : 'comp', true);
    this.ui.sync();
  }
  setScene(k, first) {
    S.scene = k;
    const st = k === 'studio',
      L = LOOK[k],
      sc = this.scene,
      c = this.post.cp.u;
    if (st && S.mode === 'all') {
      S.mode = 'f22';
      if (/comp|back/.test(S.cam)) S.cam = 'insp';
    }
    this.hangar.group.visible = !st;
    this.studio.group.visible = st;
    sc.environment = this.set.env;
    sc.environmentIntensity = L.env;
    c.ex.value = L.ex;
    c.bl.value = L.bl;
    c.con.value = L.con;
    c.vig.value = L.vig;
    this.sun.color.setRGB(...L.col);
    this.sun.intensity = L.sun;
    this.rim.intensity = L.rim;
    for (const j of this.jets) {
      j.U.uGl.value = L.gl;
      j.glass.roughness = L.rough;
      const k = st ? 1 : j.id === 'f22' ? 0.7 : j.id === 'f35' ? 0.8 : 0.92;
      for (const m of [j.skin, j.skin2]) m.color.setRGB(k, k * 0.985, k * 0.955);
    }
    /* bajo las luminarias frías del hangar la pintura metalizada se lavaba */ this.oc.maxDistance = st ? 34 : 60;
    if (!first) this.setMode(S.mode);
    this.ui.sync();
  }
  place() {
    for (const j of this.jets) {
      j.root.position.y = j.ac.cg[1];
      j.att.position.y = 0;
      j.root.updateMatrixWorld(true);
    }
    this.set.setDims(this.vis);
    this.light();
    this.wake(0.6);
  }
  light(a = 0, b = 0) {
    const L = this.sun,
      K = LOOK[S.scene],
      one = S.mode !== 'all',
      R = one ? 12.5 : 27;
    L.target.position.set(0, 2, 0);
    const tp = S.scene === 'studio' && S.cam === 'top' ? 0.34 : 0;
    L.position
      .set(K.dir[0] - tp * 0.6 + a * K.soft, K.dir[1], K.dir[2] - tp + b * K.soft)
      .normalize()
      .multiplyScalar(60)
      .add(L.target.position);
    const c = L.shadow.camera;
    if (c.right !== R) {
      c.left = -R;
      c.right = R;
      c.top = R;
      c.bottom = -R;
      c.near = 20;
      c.far = 100;
      c.updateProjectionMatrix();
    }
    const z = Q[S.q].shadow;
    if (L.shadow.mapSize.x !== z) {
      L.shadow.mapSize.set(z, z);
      L.shadow.map?.dispose();
      L.shadow.map = null;
    }
    L.shadow.bias = -0.0004;
    L.shadow.normalBias = one ? 0.014 : 0.03;
    L.shadow.radius = 4;
    this.r.shadowMap.needsUpdate = true;
  }
  systems() {
    for (const j of this.jets) {
      j.canTo = S.can ? 1 : 0;
      for (const k of new Set(j.weapons.map(w => w.bay))) j.doorTo[k] = S.bays ? 1 : 0;
      j.railTo = S.bays ? 1 : 0;
    }
    this.wake(3.2);
    this.ui.sync();
  }
  toggle(k) {
    this.idle = false;
    S[k] = !S[k];
    this.systems();
  }
  /** Régimen de los motores: off, idle, mil o ab. */
  engine(l) {
    this.idle = false;
    const wide = (S.eng === 'ab') !== (l === 'ab'),
      start = S.eng === 'off' && l !== 'off';
    S.eng = l;
    if (wide && S.cam === 'side') this.view('side');
    else if (start && S.cam === 'comp' && S.mode === 'all') this.view('back');
    else if (start && /insp|front/.test(S.cam)) this.view('noz');
    if (l !== 'off') this.snd.start();
    this.eng.set(l);
    this.wake(0.2);
    this.ui.sync();
  }
  sound(v) {
    S.snd = this.snd.on = v;
    this.ui.sync();
  }
  setQuality(q) {
    S.q = q;
    this.light();
    this.scale = 1;
    this.resize();
    this.ui.sync();
  }
  /* ---------- cámaras ---------- */
  preset(k) {
    const st = S.scene === 'studio',
      j = this.lead,
      c = j.ac.cg,
      a = j.ac,
      W = (x, y, z) => V3(x - c[0], y - c[1], z).add(j.root.position),
      m = a.L / 18.9;
    const far = (e, t, fov, fit) => {
      const T = W(...t);
      return {
        e: W(...e)
          .sub(T)
          .multiplyScalar(m)
          .add(T),
        t: T,
        fov,
        fit,
      };
    };
    if (k === 'comp')
      return S.mode === 'all' ? { e: V3(-33, 6.9, 9), t: V3(3, 1.75, -0.5), fov: 40, fit: 1.5 } : far([-9, 7.4, 16], [a.L * 0.5, 1.7, 0], 34, 1.45);
    if (k === 'back') return { e: V3(31, 6.6, 7), t: V3(4.5, 1.6, -0.6), fov: 50, fit: 1.5 };
    if (k === 'insp')
      return st
        ? far([-13.5, 4.6, 16.5], [a.L * 0.49, 1.75, 0], 22.8, 1.5)
        : far(a.id === 'su57' ? [-4.6, 5.6, 12.9] : [-7.4, 5.4, 11.6], [a.L * 0.47, 1.9, 0], 36, 1.5);
    if (k === 'front') return far([-14.2, 2.5, 1.3], [a.L * 0.4, 1.85, 0], st ? 23.5 : 28, 1.3);
    if (k === 'side') {
      const x = a.L * (S.eng === 'ab' ? 0.7 : 0.52);
      return far([x, 2.5, 25], [x, 1.75, 0], S.eng === 'ab' ? 43 : 32.5, 1.45);
    } // en poscombustión, encuadre abierto: cabe el penacho
    if (k === 'top') return far([a.L * 0.5 - 0.5, st ? 26 : 11.8, st ? 7 : 9], [a.L * 0.5, 1.4, 0], st ? 37 : 66, 1.4);
    if (k === 'bay') {
      const B = {
        f22: [
          [6.5, 0.36, 0.4],
          [9.4, 2.0, 0.28],
        ],
        f35: [
          [5.75, 0.3, 0.72],
          [8.7, 1.72, 0.72],
        ],
        su57: [
          [7.75, 0.3, 0.02],
          [11.0, 2.0, 0],
        ],
      }[a.id];
      return { e: W(...B[0]), t: W(...B[1]), fov: 64, fit: 1.2 };
    }
    if (k === 'gear') {
      const g = { f22: [11.67, 1.62], f35: [10.05, 1.96], su57: [12.63, 2.63] }[a.id];
      return { e: a.id === 'f35' ? W(g[0] - 4.1, 0.62, g[1] + 1.75) : W(g[0] - 3.5, 0.85, g[1] + 3.0), t: W(g[0] + 0.1, 1.02, g[1] - 0.25), fov: 34, fit: 1.1 };
    }
    if (k === 'noz') return { e: W(a.L + 4.6, 3.15, 3.5), t: W(a.L - 1.9, 2.32, 0.15), fov: 43, fit: 1.35 };
    if (k === 'can')
      return {
        e: W(a.canopy.pivot[0] - { f22: 7.0, f35: 3.6, su57: 6.6 }[a.id], 4.9, 4.7),
        t: W({ f22: 4.3, f35: 3, su57: 4.2 }[a.id], { f22: 3.15, f35: 3.0, su57: 3.0 }[a.id], 0),
        fov: 34,
        fit: 1.2,
      };
    {
      const y = j.geo.localToWorld(V3(a.eye[0], a.eye[1], 0));
      return { e: y, t: y.clone().add(V3(-0.0186, { f22: -0.0108, f35: -0.0112, su57: -0.0106 }[a.id], 0)), fov: 74, fit: 0 };
    }
  }
  view(k, snap) {
    const pov = (this.pov = k === 'cab');
    this.scene.environmentIntensity = LOOK[S.scene].env * (pov ? 1.9 : 1);
    this.oc.minDistance = pov ? 0.012 : 1.2;
    this.oc.enableZoom = this.oc.enablePan = !pov;
    const bays = k === 'bay' ? true : S.cam === 'bay' ? false : S.bays,
      can = k === 'can' ? true : k === 'cab' || S.cam === 'can' ? false : S.can;
    if (bays !== S.bays || can !== S.can) {
      S.bays = bays;
      S.can = can;
      this.systems();
    }
    const tp0 = S.cam === 'top';
    S.cam = k;
    if (tp0 !== (k === 'top')) this.light();
    const p = this.preset(k),
      fit = Math.max(1, p.fit / this.asp || 1),
      e = p.t.clone().add(p.e.clone().sub(p.t).multiplyScalar(Math.pow(fit, 0.92)));
    this.inside(e);
    if (snap) {
      this.cam.position.copy(e);
      this.oc.target.copy(p.t);
      this.cam.fov = p.fov;
      this.cam.updateProjectionMatrix();
      this.oc.update();
      this.tw = null;
    } else {
      const s = new THREE.Spherical().setFromVector3(this.cam.position.clone().sub(this.oc.target)),
        d = new THREE.Spherical().setFromVector3(e.clone().sub(p.t));
      let th = d.theta - s.theta;
      th -= Math.round(th / (2 * Math.PI)) * 2 * Math.PI;
      this.tw = { k: 0, s, d, th, t0: this.oc.target.clone(), t1: p.t, f0: this.cam.fov, f1: p.fov };
    }
    this.wake(0.1);
    this.ui.sync();
  }
  inside(v) {
    if (S.scene === 'studio') {
      v.y = Math.max(v.y, 0.22);
      return;
    }
    v.x = clamp(v.x, -40, 40);
    v.z = clamp(v.z, -30, 30);
    v.y = clamp(v.y, 0.32, 11.4);
  }
  resize() {
    const w = innerWidth,
      h = innerHeight,
      pr = Math.min(devicePixelRatio || 1, 2) * this.scale,
      W = Math.round(w * pr),
      H = Math.round(h * pr),
      q = Q[S.q];
    const old = this.asp;
    this.asp = w / h;
    this.r.setSize(W, H, false);
    this.cam.aspect = this.asp;
    this.cam.updateProjectionMatrix();
    this.post.resize(W, H, q.msaa, q.bloom);
    this.hangar.resize(W, H, q.refl);
    this.studio.resize(W, H, q.refl);
    this.wake(0.1);
    if (old && Math.abs(old - this.asp) > 0.05 && this.ok) this.view(S.cam, true);
  }
  /* ---------- bucle ---------- */
  loop(now) {
    const dt = this.last ? Math.min((now - this.last) / 1000, 0.1) : 1 / 60;
    this.last = now;
    if (this.n > 0) {
      this.adapt = 0;
    } else {
      this.ft = lerp(this.ft, dt * 1000, 0.04);
      this.adapt = (this.adapt || 0) + dt;
    } // la resolución solo se adapta mientras hay movimiento
    if (this.adapt > 1.6 && now > 6000) {
      this.adapt = 0;
      if (this.ft > 19.5 && this.scale > 0.6) {
        this.scale = Math.max(0.6, this.scale * 0.88);
        this.calm = 0;
        this.resize();
      } else if (this.ft < 17.2 && this.scale < 1 && (this.calm = (this.calm || 0) + 1) > 8) {
        this.scale = Math.min(1, this.scale * 1.08);
        this.calm = 0;
        this.resize();
      }
    }
    this.step(Math.min(dt, 0.05));
  }
  /** Ejecuta f con la cámara en su postura de dibujo (en la vista de piloto, dentro del marco del avión). */
  pose(f) {
    const c = this.cam,
      p = c.position.clone(),
      q = c.quaternion.clone();
    if (this.pov && !this.tw) {
      const j = this.lead;
      j.geo.localToWorld(c.position.set(j.ac.eye[0], j.ac.eye[1], 0));
      c.quaternion.premultiply(j.att.getWorldQuaternion(new THREE.Quaternion()));
    }
    c.updateMatrixWorld();
    f();
    c.position.copy(p);
    c.quaternion.copy(q);
    c.updateMatrixWorld();
  }
  step(dt) {
    const r = this.r,
      cam = this.cam,
      oc = this.oc,
      set = this.set;
    this.time += dt;
    r.info.reset();
    const T = this.tw;
    if (T) {
      T.k = Math.min(1, T.k + dt / 1.5);
      const e = T.k * T.k * T.k * (T.k * (T.k * 6 - 15) + 10);
      const s = new THREE.Spherical(lerp(T.s.radius, T.d.radius, e) * (1 + 0.1 * Math.sin(Math.PI * e)), lerp(T.s.phi, T.d.phi, e), T.s.theta + T.th * e);
      oc.target.lerpVectors(T.t0, T.t1, e);
      cam.position.setFromSpherical(s).add(oc.target);
      cam.fov = lerp(T.f0, T.f1, e);
      cam.updateProjectionMatrix();
      if (T.k >= 1) this.tw = null;
    }
    oc.autoRotate = this.idle;
    oc.autoRotateSpeed = 0.28;
    oc.enabled = !T;
    if (!this.tw) oc.update(dt);
    this.busy = Math.max(0, this.busy - dt);
    const vis = this.vis,
      env = { flight: false, t: this.time };
    if (!this.pov) {
      this.inside(cam.position);
      cam.lookAt(oc.target);
    }
    if (this.eng.update(dt)) this.busy = Math.max(this.busy, 0.12);
    this.snd.update(this.eng.state(), cam.position.distanceTo(oc.target), !document.hidden);
    const live = this.eng.live,
      hot = live && this.eng.state().ab > 0.004;
    if (hot) this.eng.sides(cam);
    const moved = this.busy > 0 || !!this.tw || cam.position.distanceToSquared(this.lastP) > 1e-9 || Math.abs(this.lastQ.dot(cam.quaternion)) < 0.99999995;
    this.lastP.copy(cam.position);
    this.lastQ.copy(cam.quaternion);
    this.n = moved ? 0 : this.n + 1;
    const n = this.n,
      N = Q[S.q].acc;
    const glass = this.ui.glass(this.post.cp.u, innerWidth / this.post.w);
    if (n > N) {
      // imagen ya convergida: solo se redibuja lo que vive (penacho, calima, cristal de la interfaz)
      if (live) {
        this.pose(() => {
          if (hot) this.post.live(this.scene, cam, FLAME_LAYER);
          this.eng.haze(cam, this.post.cp.u, this.asp);
        });
        if (hot) this.post.glow(2);
        this.post.compose(this.time, hot ? 2 : 1);
      } else if (glass) this.post.compose(this.time, 0);
      return;
    }
    for (const j of vis) {
      j.innerMat.uniforms.uSun.value.copy(this.sun.position).sub(this.sun.target.position).normalize();
      j.innerMat.uniforms.uF.value = 0;
      j.pov = this.pov && j === this.lead && cam.position.distanceTo(oc.target) < 0.4;
      j.update(this.busy > 0 ? dt : 0, env);
    }
    this.scene.updateMatrixWorld();
    this.eng.floor(set.fu);
    for (const j of vis) j.burnUniforms(cam, 0);
    if (set.fu.uOf) set.fu.uOf.value.set(S.cam === 'top' ? 0.85 : 0, S.cam === 'top' ? 1.25 : 0);
    if (n > 0) {
      const a = halton(n, 2) * 2 * Math.PI,
        q = Math.sqrt(halton(n, 3));
      this.light(Math.cos(a) * q, Math.sin(a) * q);
      cam.setViewOffset(this.post.w, this.post.h, halton(n, 2) - 0.5, halton(n, 5) - 0.5, this.post.w, this.post.h);
    } else if (this.busy > 0 || this.jit) {
      this.light();
    }
    this.jit = n > 0;
    set.fu.uJ.value = n > 0 ? halton(n, 7) : 0;
    const keep = cam.position.clone(),
      kq = cam.quaternion.clone();
    if (this.pov && !this.tw) {
      const j = this.lead;
      j.geo.localToWorld(cam.position.set(j.ac.eye[0], j.ac.eye[1], 0));
      cam.quaternion.premultiply(j.att.getWorldQuaternion(new THREE.Quaternion()));
    }
    cam.updateMatrixWorld();
    if (this.studio.group.visible) {
      this.studio.skl.position.copy(cam.position);
      this.studio.skl.updateMatrixWorld();
    }
    r.setRenderTarget(null);
    if (n > 0) cam.layers.set(0);
    else cam.layers.enable(FLAME_LAYER);
    set.prerender(this.scene, cam, this.busy > 0);
    r.setRenderTarget(this.post.main);
    r.setClearColor(0, 1);
    r.clear();
    r.render(this.scene, cam);
    if (n > 0) cam.clearViewOffset();
    if (n < 1) this.post.fd = false;
    const lay = hot && n > 0;
    if (lay) this.post.live(this.scene, cam, FLAME_LAYER);
    if (live) this.eng.haze(cam, this.post.cp.u, this.asp);
    this.post.finish(this.time, n, lay ? 2 : live ? 1 : 0);
    cam.position.copy(keep);
    cam.quaternion.copy(kq);
    cam.updateMatrixWorld();
  }
}
const app = new App();
window.__sim = app;
app.S = S;
app.init().catch(e => {
  console.error(e);
  app.ui?.fatal('No se ha podido iniciar la visualización: ' + e.message);
});
