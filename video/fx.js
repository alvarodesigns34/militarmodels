// Bengalas y misil: trayectorias analíticas, con humo hecho de nubecillas que recorren el camino ya andado.
import * as THREE from 'three';

const h = n => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const PV =
  'attribute vec4 c; attribute float s; varying vec4 q; varying float r; uniform float uH; void main(){ vec4 v=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*v; q=c; r=fract(s*917.3); gl_PointSize=s>0.?clamp(s*projectionMatrix[1][1]*uH*.5/max(-v.z,.5),1.,1400.):0.; }';

export class Trails {
  /** max: nubecillas de humo y núcleos luminosos simultáneos */
  constructor(scene, max = 6000, hot = 200) {
    const mk = (n, fs, blend, ro) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      g.setAttribute('c', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
      g.setAttribute('s', new THREE.BufferAttribute(new Float32Array(n), 1));
      const m = new THREE.Points(
        g,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.CustomBlending,
          blendSrc: THREE.OneFactor,
          blendDst: blend,
          uniforms: { uH: { value: 1920 } },
          vertexShader: PV,
          fragmentShader: fs,
        }),
      );
      m.frustumCulled = false;
      m.renderOrder = ro;
      m.visible = false;
      scene.add(m);
      return m;
    };
    this.smoke = mk(
      max,
      'varying vec4 q; varying float r; float n(vec2 p){ return fract(sin(dot(floor(p),vec2(12.99,78.23))+r*50.)*43758.5); } float vn(vec2 p){ vec2 f=fract(p); f=f*f*(3.-2.*f); return mix(mix(n(p),n(p+vec2(1,0)),f.x),mix(n(p+vec2(0,1)),n(p+vec2(1,1)),f.x),f.y); } void main(){ vec2 u=gl_PointCoord*2.-1.; float d=length(u); float e=vn(u*2.6+r*30.)*.6+vn(u*6.+r*70.)*.4; float a=smoothstep(1.,.15,d+(e-.5)*.9)*q.a; gl_FragColor=vec4(q.rgb*a*(.75+.5*e),a); }',
      THREE.OneMinusSrcAlphaFactor,
      32,
    );
    this.glow = mk(
      hot,
      'varying vec4 q; varying float r; void main(){ vec2 u=gl_PointCoord*2.-1.; float d=dot(u,u); if(d>1.) discard; float a=exp(-d*90.)*30.+exp(-d*12.)*1.3+.12*pow(1.-d,3.); gl_FragColor=vec4(q.rgb*q.a*a+q.a*vec3(12.)*exp(-d*260.),1.); }',
      THREE.OneFactor,
      41,
    );
    this.max = max;
    this.hot = hot;
  }
  begin(H) {
    this.i = this.k = 0;
    this.smoke.material.uniforms.uH.value = this.glow.material.uniforms.uH.value = H;
  }
  puff(x, y, z, s, r, g, b, a) {
    if (this.i >= this.max) return;
    const G = this.smoke.geometry.attributes,
      i = this.i++;
    G.position.setXYZ(i, x, y, z);
    G.c.setXYZW(i, r, g, b, a);
    G.s.setX(i, s);
  }
  light(x, y, z, s, r, g, b, a) {
    if (this.k >= this.hot) return;
    const G = this.glow.geometry.attributes,
      i = this.k++;
    G.position.setXYZ(i, x, y, z);
    G.c.setXYZW(i, r, g, b, a);
    G.s.setX(i, s);
  }
  end() {
    for (const [m, n] of [
      [this.smoke, this.i],
      [this.glow, this.k],
    ]) {
      m.visible = n > 0;
      m.geometry.setDrawRange(0, n);
      for (const a of Object.values(m.geometry.attributes)) a.needsUpdate = true;
    }
  }
  off() {
    this.smoke.visible = this.glow.visible = false;
  }
  /**
   * Salva de bengalas. list: [{t, p:[x,y,z], v:[x,y,z]}] en segundos y metros; wind: velocidad del aire respecto a la cámara (+x hacia atrás).
   */
  flares(t, list, wind = 70, amb = [0.05, 0.055, 0.07], tint = [1, 0.62, 0.3]) {
    list.forEach((f, n) => {
      const a = t - f.t;
      if (a <= 0) return;
      const at = b => {
          const k = (1 - Math.exp(-b * 1.15)) / 1.15;
          return [f.p[0] + wind * (b - k) * 0.55 + f.v[0] * k, f.p[1] + f.v[1] * k - 2.6 * b * b, f.p[2] + f.v[2] * k];
        },
        life = 2.6 + h(n) * 0.8,
        on = a < life ? Math.min(1, a * 14) * (0.85 + 0.3 * h(n + Math.floor(t * 90))) * Math.min(1, (life - a) * 3) : 0,
        P = at(a);
      if (on) this.light(...P, 3.0, ...tint, on * 0.8);
      const N = 46;
      for (let i = 1; i <= N; i++) {
        const b = (i / N) * a,
          age = a - b;
        if (b > life) continue;
        const Q = at(b),
          sw = age * 1.1;
        // el humo se queda en el aire: deriva hacia atrás
        const w = wind * 0.42 * age,
          lit = on * 1.6 * Math.exp(-age * 5.5),
          al = 0.34 * Math.exp(-age * 0.75) * Math.min(1, age * 9);
        this.puff(
          Q[0] + w * 0.25 + (h(n * 50 + i) - 0.5) * sw,
          Q[1] + (h(n * 51 + i) - 0.5) * sw,
          Q[2] + (h(n * 52 + i) - 0.5) * sw,
          0.45 + age * 2.0 + h(i + n) * 0.25,
          amb[0] + tint[0] * lit,
          amb[1] + tint[1] * lit * 0.8,
          amb[2] + tint[2] * lit * 0.7,
          al,
        );
      }
    });
  }
  /** Motor de un misil: pos(b) da la posición del escape en el instante b desde el encendido. */
  rocket(a, pos, amb = [0.5, 0.42, 0.4], hot = 1, wind = 60) {
    if (a <= 0) return;
    const P = pos(a);
    this.light(...P, 5, 1, 0.66, 0.36, 1.7 * hot);
    this.light(P[0] + 0.7, P[1], P[2], 2.4, 1, 0.5, 0.2, 1.2 * hot);
    const N = 420;
    for (let i = 0; i < N; i++) {
      const b = Math.max(0, a - (i / N) * Math.min(a, 1.6)),
        age = a - b,
        Q = pos(b),
        sw = 0.12 + age * 1.0,
        lit = Math.exp(-age * 16) * 3;
      this.puff(
        Q[0] + wind * age + 0.5,
        Q[1] + (h(i * 3.1) - 0.5) * sw,
        Q[2] + (h(i * 5.7) - 0.5) * sw,
        0.3 + age * 2.4,
        amb[0] + lit,
        amb[1] + lit * 0.55,
        amb[2] + lit * 0.22,
        0.42 * Math.exp(-age * 1.0),
      );
    }
  }
}
/** Dos hileras de bengalas en abanico desde la cola. */
export const salvo = (p, { t0 = 0, n = 12, gap = 0.07, side = 14, up = 4, back = 6, seed = 1 } = {}) =>
  Array.from({ length: n * 2 }, (_, i) => {
    const s = i % 2 ? 1 : -1,
      k = i >> 1,
      u = k / Math.max(1, n - 1);
    return {
      t: t0 + k * gap,
      p: [p[0], p[1], p[2] + s * 0.8],
      v: [back + 6 * h(i + seed), up * (1 - 1.7 * u) + 2 * h(i * 2 + seed), s * (side * (0.55 + 0.6 * u) + 3 * h(i * 3 + seed))],
    };
  });
