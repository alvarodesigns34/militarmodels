// Encuadres: posición, objetivo, focal, ajuste a pantallas estrechas (fit) y apertura de la lente en reposo (ap, en metros).
import * as THREE from 'three';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const NEARGEAR = { f22: [11.67, 1.62], f35: [10.05, 1.96], su57: [12.63, 2.63] };

/** @param k nombre de la vista · j avión principal · o {all, scene, ab}: comparativa, escenario y poscombustión */
export function preset(k, j, { all, scene, ab }) {
  const st = scene === 'studio',
    out = scene === 'pista',
    a = j.ac,
    c = a.cg,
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
      ap: 0,
    };
  };
  switch (k) {
    case 'comp':
      if (!all) return far([-9, 7.4, 16], [a.L * 0.5, 1.7, 0], 34, 1.45);
      if (out) return { e: V3(-34, 5.2, 14), t: V3(3, 2.6, -1.5), fov: 38, fit: 1.5, ap: 0 };
      if (st) return { e: V3(-34, 7.5, 13), t: V3(3, 1.6, -0.5), fov: 40, fit: 1.5, ap: 0 };
      return { e: V3(-33, 6.9, 9), t: V3(3, 1.75, -0.5), fov: 40, fit: 1.5, ap: 0 };
    case 'back':
      return { e: V3(31, 6.6, 7), t: V3(4.5, 1.6, -0.6), fov: 50, fit: 1.5, ap: 0 };
    case 'front':
      return far([-14.2, 2.5, 1.3], [a.L * 0.4, 1.85, 0], st ? 23.5 : 28, 1.3);
    case 'side': {
      const x = a.L * (ab ? 0.7 : 0.52); // en poscombustión, encuadre abierto: cabe el penacho
      return far([x, 2.5, 25], [x, out ? 2.6 : 1.75, 0], ab ? 43 : 32.5, 1.45);
    }
    case 'top':
      return far([a.L * 0.5 - 0.5, st || out ? 26 : 11.8, st || out ? 7 : 9], [a.L * 0.5, 1.4, 0], st || out ? 37 : 66, 1.4);
    case 'bay': {
      const [e, t] = {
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
      return { e: W(...e), t: W(...t), fov: 64, fit: 1.2, ap: 0.006 };
    }
    case 'gear': {
      const g = NEARGEAR[a.id];
      return {
        e: a.id === 'f35' ? W(g[0] - 4.1, 0.62, g[1] + 1.75) : W(g[0] - 3.5, 0.85, g[1] + 3.0),
        t: W(g[0] + 0.1, 1.02, g[1] - 0.25),
        fov: 34,
        fit: 1.1,
        ap: 0.022,
      };
    }
    case 'noz':
      return { e: W(a.L + 4.6, 3.15, 3.5), t: W(a.L - 1.9, 2.32, 0.15), fov: 43, fit: 1.35, ap: 0.018 };
    case 'can':
      return {
        e: W(a.canopy.pivot[0] - { f22: 7.0, f35: 3.6, su57: 6.6 }[a.id], 4.9, 4.7),
        t: W({ f22: 4.3, f35: 3, su57: 4.2 }[a.id], { f22: 3.15, f35: 3.0, su57: 3.0 }[a.id], 0),
        fov: 34,
        fit: 1.2,
        ap: 0.02,
      };
    case 'cab': {
      const y = j.geo.localToWorld(V3(a.eye[0], a.eye[1], 0));
      return { e: y, t: y.clone().add(V3(-0.0186, { f22: -0.0108, f35: -0.0112, su57: -0.0106 }[a.id], 0)), fov: 74, fit: 0, ap: 0 };
    }
    default: // insp: vista general de tres cuartos
      if (st) return far([-13.5, 4.6, 16.5], [a.L * 0.49, 1.75, 0], 22.8, 1.5);
      if (out) return far([-11.5, 2.7, 15.2], [a.L * 0.47, 2.5, 0], 30, 1.5);
      return far(a.id === 'su57' ? [-4.6, 5.6, 12.9] : [-7.4, 5.4, 11.6], [a.L * 0.47, 1.9, 0], 36, 1.5);
  }
}

/** Interpolación suave de órbita entre dos encuadres. */
export class Tween {
  constructor(cam, target, fov, p, e) {
    this.k = 0;
    this.s = new THREE.Spherical().setFromVector3(cam.clone().sub(target));
    this.d = new THREE.Spherical().setFromVector3(e.clone().sub(p.t));
    const th = this.d.theta - this.s.theta;
    this.th = th - Math.round(th / (2 * Math.PI)) * 2 * Math.PI;
    this.t0 = target.clone();
    this.t1 = p.t;
    this.f0 = fov;
    this.f1 = p.fov;
    this.sp = new THREE.Spherical();
  }
  /** Avanza dt segundos y coloca cámara y objetivo. Devuelve true al terminar. */
  step(dt, cam, target) {
    const { s, d, sp } = this,
      k = (this.k = Math.min(1, this.k + dt / 1.5)),
      e = k * k * k * (k * (k * 6 - 15) + 10),
      L = (a, b) => a + (b - a) * e;
    sp.set(L(s.radius, d.radius) * (1 + 0.1 * Math.sin(Math.PI * e)), L(s.phi, d.phi), s.theta + this.th * e);
    target.lerpVectors(this.t0, this.t1, e);
    cam.position.setFromSpherical(sp).add(target);
    cam.fov = L(this.f0, this.f1);
    cam.updateProjectionMatrix();
    return k >= 1;
  }
}
