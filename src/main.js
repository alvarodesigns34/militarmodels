// Aplicación: arranque, estado, cámara, bucle de dibujo y refinado progresivo en reposo.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildF22 } from './f22.js';
import { buildF35 } from './f35.js';
import { buildSu57 } from './su57.js';
import { Jet, bakeAO, setDetail } from './jet.js';
import { detailTexture } from './skin.js';
import { makeTextures } from './textures.js';
import { Hangar } from './env.js';
import { makeStudio } from './studio.js';
import { makeApron } from './apron.js';
import { Post } from './post.js';
import { Engines, FLAME_LAYER } from './engine.js';
import { Sound } from './sound.js';
import { clamp } from './geo.js';
import { halton } from './pass.js';
import { IDS, NAMES, SLOT, QUALITY, LOOK, BOUNDS, DEFAULTS, restore, persist } from './config.js';
import { preset, Tween } from './cameras.js';
import { Governor } from './governor.js';
import { Film, FILMS } from './film.js';
import { score } from './score.js';
import { UI } from './ui.js';
import { recall, remember } from './cache.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  TEST = location.hash.includes('test'),
  FAST = location.hash.includes('rapido'), // pruebas: oclusión con pocas direcciones
  CALM = matchMedia('(prefers-reduced-motion: reduce)').matches,
  UP = V3(0, 1, 0);
let store = null;
try {
  store = window.localStorage;
} catch {
  /* bloqueado por el navegador */
}
const S = { ...DEFAULTS, ...(TEST ? {} : restore(store)) };
const tick = () => new Promise(r => setTimeout(r, 0));
const _p = V3(),
  _c = V3(),
  _q = new THREE.Quaternion(),
  _qa = new THREE.Quaternion(),
  _x = V3(),
  _y = V3();

class App {
  async init() {
    const ui = (this.ui = new UI(this, S));
    const cv = (this.cv = document.getElementById('gl'));
    let r;
    try {
      r = this.r = new THREE.WebGLRenderer({ canvas: cv, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' });
    } catch (e) {
      ui.fatal('Este dispositivo no ha podido iniciar WebGL 2. Actualiza el sistema y vuelve a abrir la página.');
      throw e;
    }
    r.setPixelRatio(1);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.shadowMap.autoUpdate = false;
    r.info.autoReset = false;
    r.toneMapping = THREE.NoToneMapping;
    r.outputColorSpace = THREE.LinearSRGBColorSpace;
    cv.addEventListener('webglcontextlost', e => {
      e.preventDefault();
      this.lost = true;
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
    const q = QUALITY[S.q];
    const sc = (this.scene = new THREE.Scene());
    sc.matrixWorldAutoUpdate = false; // las matrices se recalculan una vez por fotograma, y solo si algo se ha movido (advance)
    this.cam = new THREE.PerspectiveCamera(34, 1, 0.12, 900);
    sc.add(this.cam);
    ui.progress(0.06, 'Hangar, estudio y pista');
    await tick();
    const T = makeTextures(r);
    setDetail(detailTexture(), T.floor);
    this.hangar = new Hangar(r, T);
    this.sets = { hangar: this.hangar, studio: makeStudio(this.hangar, r, T), pista: makeApron(this.hangar, r, T) };
    for (const s of Object.values(this.sets)) sc.add(s.group);
    const shared = {},
      B = { f22: buildF22, f35: buildF35, su57: buildSu57 };
    this.jets = [];
    for (const [i, id] of IDS.entries()) {
      ui.progress(0.2 + i * 0.25, `${NAMES[id]}: célula, materiales y oclusión`);
      await tick();
      const j = new Jet(B[id](), { quality: q, shared });
      j.gearTo = j.gearT = 1;
      j.doorT.gear = 1;
      j.cur.thr = j.ctl.thr = 0;
      const dirs = FAST ? 8 : 56,
        ver = `${import.meta.url} ${dirs}`;
      if (!j.setAO(await recall('ao-' + id, ver))) {
        bakeAO(r, j, dirs);
        remember('ao-' + id, ver, j.getAO());
      }
      j.seal();
      sc.add(j.root);
      this.jets.push(j);
      await tick();
    }
    shared.c = shared.a = null;
    this.eng = new Engines(this.jets);
    this.snd = new Sound();
    this.snd.on = S.snd;
    this.hangar.vc.layers.enable(FLAME_LAYER);
    ui.progress(0.95, 'Compilando sombreadores');
    await tick();
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.sun.castShadow = true;
    sc.add(this.sun, this.sun.target);
    this.rim = new THREE.DirectionalLight(0xffffff, 0);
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
    this.gov = new Governor();
    this.time = 0;
    this.busy = 0;
    this.n = 0;
    this.ap = 0;
    this.lastP = V3();
    this.lastQ = new THREE.Quaternion();
    ui.build();
    this.setScene(S.scene, S.night, true);
    this.setMode(S.mode, true);
    this.resize();
    addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => {
      this.last = 0;
      this.snd.visible(!document.hidden);
      this.wake();
    });
    this.view(S.mode === 'all' ? 'comp' : 'insp', true);
    // compila en paralelo antes del primer fotograma: evita el bloqueo del primer dibujo
    await r.compileAsync(sc, this.cam).catch(() => {});
    this.step(1 / 60);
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
    return this.sets[S.scene];
  }
  /** Algo se mueve: durante t segundos se recalculan sombras y contacto y se reinicia el refinado. */
  wake(t = 0.3) {
    this.busy = Math.max(this.busy, t);
    this.n = 0;
  }
  save() {
    if (this.film) return;
    if (!TEST) persist(store, S);
    this.ui.sync();
  }
  /* ---------- estado ---------- */
  setMode(m, first) {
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
    this.save();
  }
  setScene(k, night = S.night, first) {
    S.scene = k;
    S.night = night;
    const set = this.set;
    for (const s of Object.values(this.sets)) s.group.visible = s === set;
    set.setNight(night);
    this.dress();
    this.oc.maxDistance = BOUNDS[k].max;
    if (!first) this.setMode(S.mode);
    this.save();
  }
  setNight(n) {
    S.night = n;
    this.set.setNight(n);
    this.dress();
    this.light();
    this.wake(0.4);
    this.save();
  }
  /** Aplica el ambiente del escenario a luces, materiales y revelado. */
  dress(over) {
    const set = this.set,
      L = (this.look = { ...LOOK[S.scene][+S.night], ...set.look, ...over }),
      sc = this.scene,
      c = this.post.cp.u;
    sc.environment = set.env;
    sc.environmentIntensity = L.env * (this.pov ? 1.9 : 1);
    c.ex.value = L.ex;
    c.bl.value = L.bl;
    c.con.value = L.con;
    c.vig.value = L.vig;
    c.sat.value = L.sat;
    this.sun.color.setRGB(...L.col);
    this.sun.intensity = L.sun;
    this.rim.color.setRGB(...L.rimCol);
    this.rim.intensity = L.rim;
    this.rim.position.set(...L.rimDir);
    this.rim.updateMatrixWorld();
    for (const j of this.jets) {
      j.U.uGl.value = L.gl;
      j.glass.roughness = j.glassB.roughness = L.rough;
      const k = L.tint[j.id];
      for (const m of [j.skin, j.skin2]) m.color.setRGB(k, k * 0.985, k * 0.955);
    }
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
  /** Coloca la luz principal; (a, b) desplazan su posición dentro del tamaño aparente para ablandar la penumbra al acumular. */
  light(a = 0, b = 0) {
    const L = this.sun,
      K = this.look,
      one = S.mode !== 'all',
      R = one ? 12.5 : 27;
    L.target.position.set(0, 2, 0);
    const tp = S.scene === 'studio' && S.cam === 'top' ? 0.34 : 0;
    L.position.set(K.dir[0] - tp * 0.6, K.dir[1], K.dir[2] - tp).normalize();
    _x.crossVectors(UP, L.position);
    if (_x.lengthSq() < 1e-4) _x.set(1, 0, 0);
    _x.normalize();
    _y.crossVectors(L.position, _x);
    L.position
      .addScaledVector(_x, a * K.soft)
      .addScaledVector(_y, b * K.soft)
      .normalize()
      .multiplyScalar(60)
      .add(L.target.position);
    L.updateMatrixWorld();
    L.target.updateMatrixWorld();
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
    const z = QUALITY[S.q].shadow;
    if (L.shadow.mapSize.x !== z) {
      L.shadow.mapSize.set(z, z);
      L.shadow.map?.dispose();
      // Three.js reserva junto a la profundidad un color RGBA que nadie lee: aquí ocupa la cuarta parte
      const d = new THREE.DepthTexture(z, z, THREE.UnsignedIntType),
        m = (L.shadow.map = new THREE.WebGLRenderTarget(z, z, { format: THREE.RedFormat, depthTexture: d }));
      m.texture.name = d.name = '.shadowMap';
      d.compareFunction = THREE.LessEqualCompare;
      d.minFilter = d.magFilter = THREE.LinearFilter;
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
    if (l !== 'off' && S.snd) this.snd.start();
    this.eng.set(l);
    this.wake(0.2);
    this.ui.sync();
  }
  sound(v) {
    S.snd = v;
    this.snd.mute(!v);
    if (v) this.snd.start();
    this.save();
  }
  setQuality(q) {
    S.q = q;
    this.light();
    this.gov.reset();
    this.resize();
    this.save();
  }
  /* ---------- cámaras ---------- */
  preset(k) {
    return preset(k, this.lead, { all: S.mode === 'all', scene: S.scene, ab: S.eng === 'ab' });
  }
  view(k, snap) {
    const pov = (this.pov = k === 'cab');
    this.scene.environmentIntensity = this.look.env * (pov ? 1.9 : 1);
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
    const far = e.distanceTo(p.t);
    this.inside(e);
    // si las paredes no dejan alejarse lo que pide una pantalla vertical, se abre el campo
    const near = far / Math.max(1, e.distanceTo(p.t));
    if (fit > 1 && near > 1.02) p.fov = Math.min(74, (Math.atan(Math.tan((p.fov * Math.PI) / 360) * near) * 360) / Math.PI);
    this.ap = p.ap || 0;
    if (snap) {
      this.cam.position.copy(e);
      this.oc.target.copy(p.t);
      this.cam.fov = p.fov;
      this.cam.updateProjectionMatrix();
      this.oc.update();
      this.tw = null;
    } else this.tw = new Tween(this.cam.position, this.oc.target, this.cam.fov, p, e);
    this.wake(0.1);
    this.ui.sync();
  }
  inside(v) {
    const b = BOUNDS[S.scene];
    v.x = clamp(v.x, -b.x, b.x);
    v.z = clamp(v.z, -b.z, b.z);
    v.y = clamp(v.y, b.y0, b.y1);
  }
  resize() {
    const w = innerWidth,
      h = innerHeight,
      pr = Math.min(devicePixelRatio || 1, 2),
      old = this.asp;
    // el lienzo conserva siempre la resolución nativa: solo cambian los búferes de la escena
    const W = Math.round(w * pr),
      H = Math.round(h * pr);
    if (this.cv.width !== W || this.cv.height !== H) this.r.setSize(W, H, false);
    this.asp = w / h;
    this.cam.aspect = this.asp;
    this.cam.updateProjectionMatrix();
    this.targets();
    if (old && Math.abs(old - this.asp) > 0.05 && this.ok) this.view(S.cam, true);
  }
  /** Búferes de la escena a la escala que decide el regulador. */
  targets() {
    const q = QUALITY[S.q],
      k = this.gov.scale,
      W = Math.round(this.cv.width * k),
      H = Math.round(this.cv.height * k);
    this.post.resize(W, H, q.msaa, q.bloom, this.cv.width, this.cv.height);
    for (const s of Object.values(this.sets)) s.resize(W, H, q.refl);
    this.wake(0.1);
  }
  /* ---------- bucle ---------- */
  loop(now) {
    if (this.lost) return;
    const dt = this.last ? Math.min((now - this.last) / 1000, 0.1) : 1 / 60;
    this.last = now;
    if (this.film) return this.film.play(dt);
    if (this.n > 0) this.gov.pause();
    else if (now > 6000 && this.gov.push(dt * 1000) !== null) this.targets(); // la resolución solo se adapta mientras hay movimiento
    this.step(Math.min(dt, 0.05));
  }
  /** Ejecuta f con la cámara en su postura de dibujo (en la vista de piloto, dentro del marco del avión). */
  pose(f) {
    const c = this.cam;
    _p.copy(c.position);
    _q.copy(c.quaternion);
    if (this.pov && !this.tw) {
      const j = this.lead;
      j.geo.localToWorld(c.position.set(j.ac.eye[0], j.ac.eye[1], 0));
      c.quaternion.premultiply(j.att.getWorldQuaternion(_qa));
    }
    c.updateMatrixWorld();
    f();
    c.position.copy(_p);
    c.quaternion.copy(_q);
    c.updateMatrixWorld();
  }
  step(dt) {
    const cam = this.cam,
      oc = this.oc;
    this.time += dt;
    this.r.info.reset();
    if (this.tw?.step(dt, cam, oc.target)) this.tw = null;
    oc.autoRotate = this.idle;
    oc.autoRotateSpeed = 0.28;
    oc.enabled = !this.tw;
    if (!this.tw) oc.update(dt);
    this.busy = Math.max(0, this.busy - dt);
    if (!this.pov) {
      this.inside(cam.position);
      cam.lookAt(oc.target);
    }
    if (this.eng.update(dt)) this.busy = Math.max(this.busy, 0.12);
    const st = this.eng.state();
    this.snd.update(st, cam.position.distanceTo(oc.target), S.scene, this.motion());
    const live = this.eng.live,
      hot = live && st.ab > 0.004;
    if (hot) this.eng.sides(cam);
    const moved = this.busy > 0 || !!this.tw || cam.position.distanceToSquared(this.lastP) > 1e-9 || Math.abs(this.lastQ.dot(cam.quaternion)) < 0.99999995;
    this.lastP.copy(cam.position);
    this.lastQ.copy(cam.quaternion);
    this.n = moved ? 0 : this.n + 1;
    const n = this.n,
      glass = this.ui.glass(this.post.cp.u, innerWidth / this.cv.width);
    if (n > QUALITY[S.q].acc) {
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
    this.advance(this.busy > 0 ? dt : 0, this.busy > 0 || !!this.tw);
    const jit = n > 0 ? { x: halton(n, 2) - 0.5, y: halton(n, 5) - 0.5, a: halton(n, 2) * 2 * Math.PI, r: Math.sqrt(halton(n, 3)), j: halton(n, 7) } : null;
    if (jit) this.light(Math.cos(jit.a) * jit.r, Math.sin(jit.a) * jit.r);
    else if (this.busy > 0 || this.jit) this.light();
    this.jit = !!jit;
    const lay = hot && n > 0;
    this.pose(() => {
      this.draw(jit, { flames: n < 1, dirty: this.busy > 0, ap: this.ap, focus: cam.position.distanceTo(oc.target) });
      if (n < 1) this.post.fd = false;
      if (lay) this.post.live(this.scene, cam, FLAME_LAYER);
      if (live) this.eng.haze(cam, this.post.cp.u, this.asp);
    });
    this.post.accumulate(n);
    this.post.finish(this.time, n, lay ? 2 : live ? 1 : 0);
  }
  /** Dibuja y revela un fotograma sin refinado (reproducción de los cortos). */
  present() {
    const live = this.eng.live;
    if (live) this.eng.sides(this.cam);
    this.draw(null, { flames: true, dirty: true });
    if (live) this.eng.haze(this.cam, this.post.cp.u, this.asp);
    this.post.accumulate(0);
    this.post.finish(this.time, 0, live ? 1 : 0);
  }
  /** Fundido a negro (0-1). */
  set fade(v) {
    this.post.cp.u.uFd.value = v;
  }
  /** Cartela final del corto con opacidad v. */
  card(v) {
    this.post.cp.u.uTa.value = v;
  }
  /** Reproduce un corto, o vuelve al visor con null. */
  cine(id) {
    const was = this.film;
    if (was) {
      this.film = null;
      was.stop?.();
      was.end();
      Object.assign(S, was.keep);
      this.eng.set('off');
      this.eng.force(0, 0);
      for (const s of Object.values(this.sets)) if (s.filmEnv) s.filmEnv = null;
      this.setScene(S.scene, S.night, true);
      this.setMode(S.mode, true);
      this.view(S.cam, true);
      this.systems();
    }
    document.body.classList.toggle('film', !!id);
    if (!id) return this.ui.sync();
    const f = (this.film = new Film(this, id));
    f.keep = { ...S, eng: 'off' };
    this.post.title(f.F.title, f.F.sub, this.cv.width, this.cv.height);
    if (S.snd) {
      this.snd.start();
      if (this.snd.c) f.stop = score(id, this.snd.c, this.snd.bus, this.snd.c.currentTime + 0.1);
    }
  }
  /** Guion técnico para la exportación (tools/render-video.mjs). */
  films() {
    return Object.fromEntries(
      Object.entries(FILMS).map(([id, f]) => [id, { title: f.title, file: f.file, d: f.d, x: f.x || 0, shots: f.shots.map(({ t0, d }) => ({ t0, d })) }]),
    );
  }
  /** Mezcla la banda sonora completa de un corto fuera de tiempo real. Devuelve muestras float32 entrelazadas a 48 kHz. */
  async bounce(id) {
    const f = new Film(this, id),
      c = new OfflineAudioContext(2, Math.ceil(f.F.d * 48000), 48000),
      s = new Sound();
    s.build(c, c.destination);
    for (const e of f.trace()) s.update(e, e.dist, e.room, e.servo, e.t, e.vol);
    score(id, c, s.bus, 0);
    const b = await c.startRendering(),
      [l, r] = [b.getChannelData(0), b.getChannelData(1)],
      o = new Float32Array(l.length * 2);
    for (let i = 0; i < l.length; i++) {
      o[i * 2] = l[i];
      o[i * 2 + 1] = r[i];
    }
    return o;
  }
  /** Mecánica en marcha (0-1), para el sonido de los accionadores. */
  motion() {
    let k = 0;
    for (const j of this.vis) k = Math.max(k, Math.abs(j.canTo - j.canT) > 0.004 ? 0.8 : 0, ...Object.values(j.doorV).map(v => Math.min(1, Math.abs(v) * 0.6)));
    return k;
  }
  /** Avanza la cinemática de los aviones visibles y sincroniza lo que depende de ella. */
  advance(dt, moving = true) {
    const env = { flight: false, t: this.time },
      pov = this.pov && this.cam.position.distanceTo(this.oc.target) < 0.4;
    for (const j of this.vis) {
      j.innerMat.uniforms.uSun.value.copy(this.sun.position).sub(this.sun.target.position).normalize();
      j.hotMat.uniforms.uTime.value = this.time;
    }
    if (!moving && pov === this.pov0) return;
    this.pov0 = pov;
    for (const j of this.vis) {
      j.innerMat.uniforms.uF.value = 0;
      j.pov = pov && j === this.lead;
      j.update(dt, env);
    }
    this.scene.updateMatrixWorld();
    this.eng.floor(this.set.fu);
  }
  /**
   * Dibuja la escena en el búfer HDR con la cámara ya colocada.
   * jit: desplazamiento subpíxel (x, y), punto de la lente (a, r) y ruido (j) de esta muestra; ap/focus: apertura y distancia de enfoque.
   */
  draw(jit, { flames, dirty, ap = 0, focus = 10 }) {
    const r = this.r,
      cam = this.cam,
      set = this.set,
      { w, h } = this.post;
    set.fu.uJ.value = jit ? jit.j : 0;
    if (S.scene === 'studio') set.fu.uOf.value.set(S.cam === 'top' ? 0.85 : 0, S.cam === 'top' ? 1.25 : 0);
    if (jit) {
      let ox = jit.x,
        oy = jit.y;
      if (ap) {
        // lente delgada: la cámara recorre la pupila y el encuadre se corrige para que el plano de enfoque no se mueva
        const lx = Math.cos(jit.a * 1.618 + 1) * jit.r * ap,
          ly = Math.sin(jit.a * 1.618 + 1) * jit.r * ap,
          f = h / (2 * Math.tan((cam.fov * Math.PI) / 360) * focus);
        cam.position.addScaledVector(_c.set(1, 0, 0).applyQuaternion(cam.quaternion), lx).addScaledVector(_c.set(0, 1, 0).applyQuaternion(cam.quaternion), ly);
        cam.updateMatrixWorld();
        ox -= lx * f;
        oy += ly * f;
      }
      cam.setViewOffset(w, h, ox, oy, w, h);
    }
    for (const j of this.vis) j.burnUniforms(cam, 0);
    if (set.skl.isMesh && set !== this.hangar) {
      set.skl.position.copy(cam.position);
      set.skl.updateMatrixWorld();
    }
    if (flames) cam.layers.enable(FLAME_LAYER);
    else cam.layers.set(0);
    set.prerender(this.scene, cam, dirty);
    set.follow?.(this.sun);
    r.setRenderTarget(this.post.main);
    r.setClearColor(0, 1);
    r.clear();
    r.render(this.scene, cam);
    if (jit) cam.clearViewOffset();
  }
}
const app = new App();
window.__sim = app;
app.S = S;
app.init().catch(e => {
  console.error(e);
  app.ui?.fatal('No se ha podido iniciar la visualización: ' + e.message);
});
