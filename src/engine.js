// Motores: régimen, penacho volumétrico con discos de Mach, calima, luz sobre el suelo y sonido sintetizado.
import * as THREE from 'three';
import { clamp, lerp } from './geo.js';

/** Regímenes: n = giro del compresor (0-1), thr = mando que mueve toberas y sección caliente, ab = poscombustión. */
export const LEVELS = { off: { n: 0, thr: 0, ab: 0 }, idle: { n: 0.62, thr: 0.16, ab: 0 }, mil: { n: 1, thr: 0.66, ab: 0 }, ab: { n: 1, thr: 1, ab: 1 } };
export const FLAME_LAYER = 1;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

const VS =
  'varying vec3 p; varying vec3 c; void main(){ p=position; c=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
const FS = `varying vec3 p; varying vec3 c; uniform float uT,uAB,uJ,uP; uniform vec4 uR; uniform vec3 uB;
float h31(vec3 q){ q=fract(q*.1031); q+=dot(q,q.zyx+31.32); return fract((q.x+q.y)*q.z); }
float ns(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
vec4 fl(vec3 q){ float x=q.x/uB.x; if(x<0.||x>1.) return vec4(0.);
  float ry=mix(uR.x,uR.z,smoothstep(0.,.8,x)),rz=mix(uR.y,uR.w,smoothstep(0.,.8,x));
  float tb=(ns(vec3(q.x*2.2-uT*19.,q.y*5.,q.z*5.))-.5)*.9+(ns(vec3(q.x*5.-uT*31.,q.y*11.,q.z*11.+uT*3.))-.5)*.45;
  float r=length(vec2(q.y/ry,q.z/rz))*(1.+tb*(.10+.75*x)); float r2=r*r;
  float fade=smoothstep(0.,.015,x)*pow(1.-x,1.55)*(1.+tb*.55*smoothstep(.1,.6,x));
  // capa de mezcla anaranjada, núcleo azul-violeta continuo y tren de choques en rombo que se amortigua aguas abajo
  float shell=exp(-pow((r-.72)*3.6,2.))*.46+exp(-r2*2.4)*.16, core=exp(-r2*4.2);
  float u=q.x/uP+.12,k=floor(u),t=fract(u)-.5; float dec=exp(-k*.26)*smoothstep(.72,.34,x);
  float w=1.-(abs(t)*2.1+r*1.75), dia=smoothstep(0.,.85,w)*1.5+exp(-pow(w*7.,2.))*.20*step(abs(t),.5);
  vec3 o=vec3(1.,.27,.045)*shell*fade*1.15+mix(vec3(.34,.40,1.),vec3(1.,.40,.14),smoothstep(.10,.55,x))*core*fade*1.7+vec3(1.,.66,.42)*dia*dec*3.6*smoothstep(0.,.03,x);
  return vec4(o,1.); }
void main(){ vec3 d=normalize(p-c); vec3 iv=1./d; vec3 a=(vec3(0.,-uB.yz)-c)*iv,b=(vec3(uB.x,uB.yz)-c)*iv; vec3 mn=min(a,b),mx=max(a,b); float t0=max(max(mn.x,mn.y),max(mn.z,0.)),t1=min(mx.x,min(mx.y,mx.z)); if(t1<=t0) discard;
  const int N=30; float dt=(t1-t0)/float(N); float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uJ); vec3 s=vec3(0.); for(int i=0;i<N;i++) s+=fl(c+d*(t0+(float(i)+j)*dt)).rgb; s*=dt*uAB*(.93+.07*sin(uT*61.)*sin(uT*37.)); gl_FragColor=vec4(min(s*1.05,vec3(14.)),1.); }`;

export class Engines {
  constructor(jets) {
    this.level = 'off';
    this.t = 0;
    this.jets = jets.map(j => {
      const E = { j, n: 0, thr: 0, ab: 0, fl: [] };
      for (const z of j.noz) {
        const two = z.n.type === '2d',
          L = { f22: 6.6, f35: 8.2, su57: 7.4 }[j.id],
          r = two ? [z.n.rect[1] * 1.02, z.n.rect[0], 0.28, 0.36] : [z.n.r, z.n.r, z.n.r * 0.98, z.n.r * 0.98],
          by = Math.max(r[0], r[2]) * 2.2,
          bz = Math.max(r[1], r[3]) * 1.9,
          g = new THREE.BoxGeometry(L, by * 2, bz * 2);
        g.translate(L / 2, 0, 0);
        const m = new THREE.Mesh(
          g,
          new THREE.ShaderMaterial({
            vertexShader: VS,
            fragmentShader: FS,
            uniforms: {
              uT: { value: 0 },
              uAB: { value: 0 },
              uJ: { value: 0 },
              uP: { value: two ? 0.74 : z.n.r * 2.45 },
              uR: { value: new THREE.Vector4(...r) },
              uB: { value: new THREE.Vector3(L, by, bz) },
            },
            transparent: true,
            depthWrite: false,
            side: THREE.FrontSide,
            blending: THREE.CustomBlending,
            blendSrc: THREE.OneFactor,
            blendDst: THREE.OneFactor,
            blendSrcAlpha: THREE.ZeroFactor,
            blendDstAlpha: THREE.OneFactor,
          }),
        );
        m.position.x = two ? -0.16 : 0.03;
        m.layers.set(FLAME_LAYER);
        m.visible = false;
        m.renderOrder = 20;
        m.userData.flame = true;
        z.exit.add(m);
        E.fl.push({ m, z, L });
      }
      return E;
    });
  }
  set(l) {
    this.level = LEVELS[l] ? l : 'off';
  }
  get on() {
    return this.level !== 'off';
  }
  /** Hay gas caliente que animar. */
  get live() {
    return this.jets.some(e => e.n > 0.05 && e.j.root.visible);
  }
  /** Integra el régimen. Devuelve true mientras algo mecánico (toberas, brillo) sigue cambiando. */
  update(dt) {
    this.t += dt;
    const T = LEVELS[this.level];
    let moving = false;
    for (const e of this.jets) {
      const up = T.n > e.n,
        rate = up ? (e.n < 0.25 ? 0.13 : 0.24) : 0.17;
      const n0 = e.n,
        h0 = e.thr,
        a0 = e.ab;
      e.n += clamp(T.n - e.n, -dt * rate, dt * rate);
      const want =
        up && e.n < T.n - 0.02 && T.n > 0.5
          ? Math.min(T.thr, LEVELS.idle.thr * smooth(0.18, 0.5, e.n) + (LEVELS.mil.thr - LEVELS.idle.thr) * smooth(0.62, 1, e.n))
          : T.thr; // la inyección llega con el compresor ya girando
      const abOn = T.ab && e.n > 0.97;
      e.thr += clamp((abOn ? 1 : Math.min(want, 0.66)) - e.thr, -dt * 0.55, dt * 0.42);
      e.ab = smooth(0.66, 1, e.thr);
      const j = e.j;
      j.cur.thr = j.ctl.thr = e.thr;
      if (Math.abs(e.n - n0) + Math.abs(e.thr - h0) + Math.abs(e.ab - a0) > 1e-5) moving = true;
      for (const f of e.fl) {
        const u = f.m.material.uniforms;
        u.uT.value = this.t % 600;
        u.uAB.value = e.ab;
        u.uJ.value = (this.t * 7.13) % 1;
        f.m.visible = e.ab > 0.004;
      }
    }
    return moving && this.jets.some(e => e.j.root.visible);
  }
  /** Luz de cada penacho sobre el suelo: xyz de la boca, w intensidad. */
  floor(fu) {
    const A = fu.uFi.value,
      v = new THREE.Vector3();
    let i = 0;
    for (const e of this.jets)
      if (e.j.root.visible)
        for (const f of e.fl) {
          if (i >= 5) break;
          f.z.exit.getWorldPosition(v);
          A[i++].set(v.x, v.y, v.z, e.ab);
        }
    while (i < 5) A[i++].set(0, -9, 0, 0);
  }
  /** Se dibuja la cara delantera de la caja (así lo que asoma dentro del penacho no lo recorta); con la cámara dentro, la trasera. */
  sides(cam) {
    const c = new THREE.Vector3();
    for (const e of this.jets)
      for (const f of e.fl)
        if (f.m.visible) {
          const B = f.m.material.uniforms.uB.value;
          f.m.worldToLocal(c.copy(cam.position));
          const s = c.x > -0.2 && c.x < B.x + 0.2 && Math.abs(c.y) < B.y + 0.2 && Math.abs(c.z) < B.z + 0.2 ? THREE.BackSide : THREE.FrontSide;
          if (f.m.material.side !== s) {
            f.m.material.side = s;
            f.m.material.needsUpdate = true;
          }
        }
  }
  /** Segmentos en pantalla para la refracción del aire caliente. */
  haze(cam, U, asp) {
    const a = new THREE.Vector3(),
      b = new THREE.Vector3(),
      q = new THREE.Quaternion(),
      ax = new THREE.Vector3(),
      to = new THREE.Vector3();
    let i = 0;
    for (const e of this.jets)
      if (e.j.root.visible && e.n > 0.05)
        for (const f of e.fl) {
          if (i >= 5) break;
          f.z.exit.getWorldPosition(a);
          f.z.exit.getWorldQuaternion(q);
          ax.set(1, 0, 0).applyQuaternion(q);
          const L = lerp(3, 9, e.thr);
          b.copy(a).addScaledVector(ax, L);
          to.copy(cam.position).sub(a);
          const D = to.length(),
            beh = to.dot(ax) / D;
          const va = a.clone().applyMatrix4(cam.matrixWorldInverse),
            vb = b.clone().applyMatrix4(cam.matrixWorldInverse);
          if (va.z > -0.4 || vb.z > -0.4) continue;
          const s = 1 / Math.tan((cam.fov * Math.PI) / 360) / 2;
          a.project(cam);
          b.project(cam);
          U.uHz.value[i].set((a.x * 0.5 + 0.5) * asp, a.y * 0.5 + 0.5, (b.x * 0.5 + 0.5) * asp, b.y * 0.5 + 0.5);
          U.uHa.value[i].set(
            (0.62 * s) / -va.z,
            (0.95 * s) / -vb.z,
            ((smooth(-0.35, 0.15, beh) * smooth(0.05, 0.62, e.n) * lerp(0.55, 1.25, e.thr)) / Math.max(5, D)) * 0.02,
          );
          i++;
        }
    while (i < 5) U.uHa.value[i++].z = 0;
  }
  /** Régimen medio de lo visible, para el sonido y la interfaz. */
  state() {
    let n = 0,
      a = 0,
      k = 0,
      h = 0;
    for (const e of this.jets)
      if (e.j.root.visible) {
        n = Math.max(n, e.n);
        a = Math.max(a, e.ab);
        h = Math.max(h, e.thr);
        k++;
      }
    return { n, ab: a, thr: h, k };
  }
}

/** Sonido procedural: rugido de chorro (ruido filtrado), silbido de compresor (osciladores) y crepitar de la poscombustión. */
export class Sound {
  constructor() {
    this.on = true;
  }
  start() {
    // debe llamarse dentro de un toque
    if (this.c) {
      this.c.resume?.();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
    } catch {
      /* no disponible */
    }
    const c = (this.c = new AC()),
      sr = c.sampleRate,
      buf = c.createBuffer(2, sr * 5, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let b = 0;
      for (let i = 0; i < d.length; i++) {
        const w = Math.random() * 2 - 1;
        b = (b + 0.035 * w) / 1.035;
        d[i] = b * 2.6 + w * 0.16;
      }
      for (let i = 0; i < 2000; i++) {
        const k = i / 2000;
        d[i] = d[i] * k + d[d.length - 2000 + i] * (1 - k);
      }
    }
    const g = v => {
        const x = c.createGain();
        x.gain.value = v;
        return x;
      },
      f = (t, q, F) => {
        const x = c.createBiquadFilter();
        x.type = t;
        x.Q.value = q;
        x.frequency.value = F;
        return x;
      },
      src = r => {
        const s = c.createBufferSource();
        s.buffer = buf;
        s.loop = true;
        s.loopEnd = 5 - 2000 / sr;
        s.playbackRate.value = r;
        s.start(0, Math.random() * 3);
        return s;
      };
    const out = (this.out = g(0)),
      cp = c.createDynamicsCompressor();
    cp.threshold.value = -16;
    cp.ratio.value = 5;
    out.connect(cp);
    cp.connect(c.destination);
    this.roF = f('lowpass', 0.4, 200);
    this.ro = g(0);
    src(1).connect(this.roF);
    this.roF.connect(this.ro);
    this.ro.connect(out);
    this.hiF = f('bandpass', 0.7, 2400);
    this.hi = g(0);
    src(1.3).connect(this.hiF);
    this.hiF.connect(this.hi);
    this.hi.connect(out);
    const ws = c.createWaveShaper(),
      cv = new Float32Array(512);
    for (let i = 0; i < 512; i++) {
      const x = i / 256 - 1;
      cv[i] = Math.sign(x) * Math.pow(Math.abs(x), 2.4) * 3;
    }
    ws.curve = cv;
    this.ab = g(0);
    const lf = f('lowpass', 0.6, 420);
    src(0.42).connect(ws);
    ws.connect(lf);
    lf.connect(this.ab);
    this.ab.connect(out);
    this.wh = g(0);
    const wf = f('lowpass', 0.5, 6500);
    wf.connect(this.wh);
    this.wh.connect(out);
    this.os = [
      [1, 0.5],
      [1.503, 0.28],
      [2.02, 0.16],
      [0.252, 0.5],
    ].map(([k, a]) => {
      const o = c.createOscillator();
      o.type = k < 1 ? 'triangle' : 'sine';
      o.frequency.value = 100;
      const q = g(a);
      o.connect(q);
      q.connect(wf);
      o.start();
      return [o, k];
    });
  }
  update(s, dist, visible = true) {
    const c = this.c;
    if (!c) return;
    const t = c.currentTime,
      S = (p, v, k = 0.08) => p.setTargetAtTime(v, t, k),
      d = clamp(1.25 - dist / 46, 0.35, 1.1);
    if (s.n < 0.01 && c.state === 'running' && this.quiet++ > 90) {
      c.suspend();
      return;
    }
    if (s.n >= 0.01) {
      this.quiet = 0;
      if (c.state === 'suspended' && visible) c.resume();
    }
    S(this.out.gain, this.on && visible ? d * 0.8 : 0, 0.12);
    S(this.ro.gain, 0.02 * s.n + 0.55 * s.n ** 3 * (0.35 + s.thr));
    S(this.roF.frequency, 90 + 520 * s.n * s.n + 500 * s.thr);
    S(this.hi.gain, 0.1 * s.n ** 2 * (1 + s.thr));
    S(this.hiF.frequency, 900 + 2600 * s.n);
    S(this.ab.gain, 1.5 * s.ab, 0.05);
    S(this.wh.gain, 0.075 * smooth(0.03, 0.3, s.n) * (1 - 0.55 * s.thr));
    for (const [o, k] of this.os) S(o.frequency, (90 + 2650 * s.n ** 1.35) * k);
  }
}
