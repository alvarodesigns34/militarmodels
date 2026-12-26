// Mesa de rodaje: coloca aviones, luz y cámara en cada instante y entrega fotogramas con desenfoque de movimiento real y máscara de los aviones.
import * as THREE from 'three';
import { halton } from '../src/pass.js';
import { clamp, lerp } from '../src/geo.js';
import { LOOK } from '../src/config.js';
import { makeAir, Aero } from './air.js';
import { SHOTS } from './shots.js';

const V3 = (...a) => new THREE.Vector3(...a),
  _t = V3(),
  _e = new THREE.Euler();

export class Rig {
  constructor(app) {
    this.a = app;
    this.air = app.sets.cielo = makeAir(app.hangar, app.r);
    app.scene.add(this.air.group);
    this.air.resize(app.post.w, app.post.h);
    this.J = Object.fromEntries(app.jets.map(j => [j.id, j]));
    for (const j of app.jets) j.aero = new Aero(j);
    app.ui.glass = () => false;
    for (const g of app.post.cp.u.uGa.value) g.y = 0;
    for (const s of document.querySelectorAll('.ui,#hide,#load')) s.style.display = 'none';
    this.mm = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, fog: false });
    this.shot = null;
    this.ap = 0;
  }
  size(w, h) {
    this.a.post.resize(w, h, 0, 6, w, h);
    for (const s of Object.values(this.a.sets)) s.resize(w, h, true);
    this.mt?.dispose();
    this.mt = new THREE.WebGLRenderTarget(w >> 1, h >> 1, { samples: 4 });
    this.w = w;
    this.h = h;
  }
  /** Avión: posición del centro de gravedad y actitud en grados (guiñada, cabeceo, alabeo; morro hacia −x). */
  put(id, p, yaw = 0, pitch = 0, roll = 0, ctl = null) {
    const j = this.J[id],
      D = Math.PI / 180;
    j.root.position.set(...p);
    j.root.quaternion.setFromEuler(_e.set(roll * D, yaw * D, -pitch * D, 'YZX'));
    if (ctl) Object.assign(j.ctl, ctl);
  }
  /** Punto del modelo en coordenadas de mundo. */
  at(id, p) {
    const j = this.J[id];
    j.root.updateMatrixWorld(true);
    return j.geo.localToWorld(V3(...p)).toArray();
  }
  cam(e, t, fov = 40, roll = 0, o = {}) {
    const c = this.a.cam;
    c.position.set(...e);
    c.up.set(0, 1, 0);
    c.lookAt(_t.set(...t));
    if (roll) c.rotateZ((roll * Math.PI) / 180);
    c.fov = fov;
    c.near = o.near || 0.25;
    c.far = 2500;
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    this.ap = o.ap || 0;
    this.focus = o.f ? c.position.distanceTo(V3(...o.f)) : c.position.distanceTo(_t);
  }
  look(o) {
    const a = this.a;
    a.dress(o);
  }
  enter(s) {
    const a = this.a,
      S = a.S;
    this.shot?.after?.(this);
    this.fx?.off();
    this.air.split = 0;
    this.air.u.uO.value.set(0, 0, 0);
    this.shot = s;
    this.t = 0;
    a.pov = false;
    a.tw = null;
    S.cam = 'insp';
    S.mode = s.jets?.length === 1 ? s.jets[0] : 'all';
    const fly = s.set === 'cielo';
    this.fly = fly || !!s.fly;
    if (fly) this.air.weather(...s.air);
    a.setScene(s.set, !!s.night, true);
    a.setMode(S.mode, true);
    if (s.jets) for (const j of a.jets) j.root.visible = s.jets.includes(j.id);
    if (s.set === 'hangar') a.hangar.setMeter(false);
    a.scene.environmentRotation.set(0, 0, 0);
    a.dress(s.look);
    const [n, thr, l] = s.eng || (fly ? [1, 0.66, 'mil'] : [0, 0, 'off']);
    S.eng = l;
    a.eng.set(l);
    a.eng.force(n, thr);
    const gear = s.gear ?? (fly ? 0 : 1),
      bays = s.bays || 0;
    for (const j of a.jets) {
      j.root.quaternion.identity();
      Object.assign(j.ctl, { roll: 0, pitch: 0, yaw: 0 });
      Object.assign(j.cur, { roll: 0, pitch: 0, yaw: 0 });
      j.gearT = j.gearTo = gear;
      j.doorT.gear = j.doorTo.gear = gear ? 1 : 0;
      j.doorV.gear = 0;
      j.canT = j.canTo = s.can || 0;
      j.railT = j.railTo = bays;
      j.fl = 0;
      for (const k of new Set(j.weapons.map(w => w.bay))) {
        j.doorT[k] = j.doorTo[k] = bays;
        j.doorV[k] = 0;
      }
      j.aero.set({});
    }
    a.fade = 0;
    a.busy = 9e9;
    this.mem = {};
    s.init?.(this);
    this.pose(0);
    for (let i = 0; i < 30; i++) for (const j of a.vis) j.update(1 / 30, { flight: this.fly, t: 0 });
  }
  pose(t) {
    const s = this.shot;
    s.run(this, t, clamp(t / s.d), s.d);
  }
  to(t) {
    const a = this.a;
    while (this.t < t - 1e-9) {
      const dt = Math.min(1 / 60, t - this.t);
      this.t += dt;
      a.time += dt;
      this.pose(this.t);
      a.eng.update(dt);
      for (const j of a.jets) {
        if (!j.root.visible) continue;
        j.innerMat.uniforms.uSun.value.copy(a.sun.position).sub(a.sun.target.position).normalize();
        j.innerMat.uniforms.uF.value = 0;
        j.update(dt, { flight: this.fly, t: a.time });
        if (this.fly) j.att.position.y = 0;
      }
    }
    a.scene.updateMatrixWorld();
    a.eng.floor(a.set.fu);
  }
  /** Fotograma i del plano, con `subs` muestras repartidas por el obturador. */
  frame(id, i, { fps = 60, subs = 4, shutter = 0.5 } = {}) {
    const a = this.a,
      s = SHOTS[id];
    if (!s) throw new Error('plano ' + id);
    if (this.shot !== s || i / fps < this.t - shutter / fps - 1e-6) {
      this.enter(s);
      a.time = 40;
    }
    subs = Math.max(1, Math.round(subs * (s.subs || 1)));
    for (let k = 0; k < subs; k++) {
      this.to((i + ((k + 0.5) / subs) * (s.shutter ?? shutter)) / fps);
      const n = i * subs + k + 1,
        jit = { x: halton(k + 1, 2) - 0.5, y: halton(k + 1, 3) - 0.5, a: (k + halton(i + 1, 5)) * 2.39996, r: Math.sqrt((k + 0.5) / subs), j: halton(n, 7) };
      for (const j of a.jets) j.aero.tick(a.time, n, this.h);
      a.light(Math.cos(jit.a) * jit.r, Math.sin(jit.a) * jit.r);
      if (a.eng.live) a.eng.sides(a.cam);
      const p = a.cam.position.clone();
      a.draw(jit, { flames: true, dirty: !k, ap: this.ap, focus: this.focus });
      a.cam.position.copy(p);
      a.cam.updateMatrixWorld();
      a.post.accumulate(k + 1);
    }
    if (a.eng.live) a.eng.haze(a.cam, a.post.cp.u, a.asp);
    else for (const h of a.post.cp.u.uHa.value) h.z = 0;
    a.post.finish(a.time, 2, a.eng.live ? 1 : 0);
  }
  /** Máscara de los aviones del último fotograma, a media resolución. */
  matte() {
    const a = this.a,
      r = a.r,
      hide = (this.hid ||= [
        ...a.jets.flatMap(j => {
          const l = [j.aero.vap, j.aero.tr, j.aero.lp]; // ni vapor ni calcas: solo la silueta
          j.root.traverse(o => o.isMesh && o.material.transparent && !o.material.isMeshPhysicalMaterial && l.push(o));
          return l;
        }),
      ]).concat(a.set.group),
      was = hide.map(o => o.visible);
    hide.forEach(o => (o.visible = false));
    a.cam.layers.set(0);
    a.scene.overrideMaterial = this.mm;
    r.setRenderTarget(this.mt);
    r.setClearColor(0, 1);
    r.clear();
    r.render(a.scene, a.cam);
    a.scene.overrideMaterial = null;
    hide.forEach((o, i) => (o.visible = was[i]));
    const b = new Uint8Array(this.mt.width * this.mt.height * 4);
    r.readRenderTargetPixels(this.mt, 0, 0, this.mt.width, this.mt.height, b);
    r.setRenderTarget(null);
    const o = new Uint8Array(b.length / 4);
    for (let i = 0; i < o.length; i++) o[i] = b[i * 4];
    return o;
  }
  pixels() {
    const gl = this.a.r.getContext(),
      b = new Uint8Array(this.w * this.h * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, this.w, this.h, gl.RGBA, gl.UNSIGNED_BYTE, b);
    return b;
  }
}
export { SHOTS, LOOK, lerp };
