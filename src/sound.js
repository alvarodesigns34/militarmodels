// Sonido sintetizado: motores (rugido, silbido y crepitar), accionadores hidráulicos, ambiente de cada escenario y reverberación de nave.
// La misma mesa funciona en directo (AudioContext) y fuera de tiempo (OfflineAudioContext, para la banda sonora de los vídeos).
import { clamp } from './geo.js';

const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Generador reproducible: la banda sonora exportada es idéntica en cada pasada. */
export const rng =
  (s = 1) =>
  () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

/** Ruido estéreo con más energía en graves, con el final fundido sobre el principio para repetirlo sin salto. */
export function noiseBuffer(c, secs = 5, seed = 7) {
  const sr = c.sampleRate,
    n = Math.round(sr * secs),
    x = 2000,
    buf = c.createBuffer(2, n, sr),
    R = rng(seed);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let b = 0;
    for (let i = 0; i < n; i++) {
      const w = R() * 2 - 1;
      b = (b + 0.035 * w) / 1.035;
      d[i] = b * 2.6 + w * 0.16;
    }
    for (let i = 0; i < x; i++) d[i] = (d[i] * i) / x + d[n - x + i] * (1 - i / x);
  }
  buf.loopEnd = secs - x / sr;
  return buf;
}
/** Respuesta de sala: cola de ruido que pierde agudos con el tiempo y primeras reflexiones en las paredes. */
export function roomBuffer(c, secs = 2.6, seed = 21) {
  const sr = c.sampleRate,
    n = Math.round(sr * secs),
    buf = c.createBuffer(2, n, sr),
    R = rng(seed);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      lp += (R() * 2 - 1 - lp) * (0.55 * (1 - t) ** 2 + 0.03);
      d[i] = lp * Math.exp(-5.2 * t) * Math.min(1, i / (sr * 0.012));
    }
    for (const [ms, g] of [
      [23, 0.5],
      [41, 0.42],
      [67, 0.33],
      [98, 0.26],
    ])
      d[Math.round((sr * (ms + ch * 3.1)) / 1000)] += g;
  }
  return buf;
}

/** Ambientes: zumbido de luminarias, aire y reverberación por escenario. */
const ROOM = {
  hangar: { hum: 0.012, air: 0.03, wind: 0, wet: 0.34 },
  studio: { hum: 0, air: 0.01, wind: 0, wet: 0.1 },
  pista: { hum: 0, air: 0, wind: 0.16, wet: 0.05 },
};

export class Sound {
  constructor() {
    this.on = true;
    this.shown = true;
  }
  /** Crea el contexto en directo. Debe llamarse dentro de un toque. */
  start() {
    if (this.c) {
      if (this.on && this.shown) this.c.resume?.();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
    } catch {
      /* no disponible */
    }
    const c = new AC();
    this.build(c, c.destination);
  }
  build(c, dest) {
    this.c = c;
    const buf = noiseBuffer(c),
      R = rng(3),
      g = v => {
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
        s.loopEnd = buf.loopEnd;
        s.playbackRate.value = r;
        s.start(0, R() * 3);
        return s;
      },
      osc = (type, F) => {
        const o = c.createOscillator();
        o.type = type;
        o.frequency.value = F;
        o.start();
        return o;
      },
      chain = (...n) => n.reduce((a, b) => (a.connect(b), b));
    const out = (this.out = g(0)),
      cp = c.createDynamicsCompressor(),
      cv = c.createConvolver();
    cp.threshold.value = -16;
    cp.ratio.value = 5;
    cv.buffer = roomBuffer(c);
    this.wet = g(0);
    out.connect(cp);
    chain(out, this.wet, cv, cp);
    cp.connect(dest);
    // entrada de la música de los cortos: directa, más un envío a la misma sala
    this.bus = g(1);
    this.bus.connect(dest);
    // motores
    this.ro = g(0);
    chain(src(1), (this.roF = f('lowpass', 0.4, 200)), this.ro, out);
    this.hi = g(0);
    chain(src(1.3), (this.hiF = f('bandpass', 0.7, 2400)), this.hi, out);
    const ws = c.createWaveShaper(),
      k = new Float32Array(512);
    for (let i = 0; i < 512; i++) {
      const x = i / 256 - 1;
      k[i] = Math.sign(x) * Math.pow(Math.abs(x), 2.4) * 3;
    }
    ws.curve = k;
    this.ab = g(0);
    chain(src(0.42), ws, f('lowpass', 0.6, 420), this.ab, out);
    this.sub = g(0);
    chain(src(0.21), f('lowpass', 0.9, 62), this.sub, out);
    this.wh = g(0);
    const wf = f('lowpass', 0.5, 6500);
    chain(wf, this.wh, out);
    this.os = [
      [1, 0.5],
      [1.503, 0.28],
      [2.02, 0.16],
      [0.252, 0.5],
    ].map(([m, a]) => {
      const o = osc(m < 1 ? 'triangle' : 'sine', 100);
      chain(o, g(a), wf);
      return [o, m];
    });
    // accionadores: bomba hidráulica y paso de fluido
    this.sv = g(0);
    this.svO = [osc('sawtooth', 96), osc('sawtooth', 97.3), osc('triangle', 384)];
    const sf = f('bandpass', 1.4, 520);
    this.svO.forEach((o, i) => chain(o, g([0.3, 0.3, 0.22][i]), sf));
    chain(src(1.7), f('bandpass', 0.9, 1900), g(0.5), sf);
    chain(sf, this.sv, out);
    // ambiente
    this.hum = g(0);
    for (const [F, a] of [
      [100, 0.6],
      [200, 0.25],
      [300, 0.12],
      [50, 0.5],
    ])
      chain(osc('sine', F), g(a), this.hum);
    this.hum.connect(out);
    this.air = g(0);
    chain(src(0.5), f('lowpass', 0.3, 420), this.air, out);
    this.wind = g(0);
    const wb = f('bandpass', 0.8, 420),
      gu = g(0.55),
      l1 = osc('sine', 0.11),
      l2 = osc('sine', 0.043);
    chain(src(0.7), wb, gu, this.wind, out);
    chain(l1, g(0.28), gu.gain);
    chain(l2, g(170), wb.frequency);
  }
  /** Página visible u oculta. */
  visible(v) {
    this.shown = v;
    if (!this.c) return;
    if (v && this.on) this.c.resume?.();
    else this.c.suspend?.();
  }
  mute(m) {
    this.on = !m;
    if (this.c && this.on) this.c.resume?.();
    this.quiet = 0;
  }
  /** Lleva la mezcla al estado de motores s, a la distancia d y con los accionadores a `servo` (0-1). t: instante de la programación. */
  update(s, dist, room = 'hangar', servo = 0, t = this.c?.currentTime, vol = 0.8) {
    const c = this.c;
    if (!c) return;
    if (!this.on) {
      this.out.gain.setTargetAtTime(0, t, 0.08);
      if (c.state === 'running' && c.suspend && (this.quiet = (this.quiet || 0) + 1) === 60) c.suspend();
      return;
    }
    const A = ROOM[room],
      S = (p, v, k = 0.08) => p.setTargetAtTime(v, t, k),
      d = clamp(1.25 - dist / 46, 0.35, 1.1);
    S(this.out.gain, d * vol, 0.12);
    S(this.wet.gain, A.wet);
    S(this.ro.gain, 0.02 * s.n + 0.55 * s.n ** 3 * (0.35 + s.thr));
    S(this.roF.frequency, 90 + 520 * s.n * s.n + 500 * s.thr);
    S(this.hi.gain, 0.1 * s.n ** 2 * (1 + s.thr));
    S(this.hiF.frequency, 900 + 2600 * s.n);
    S(this.ab.gain, 1.5 * s.ab, 0.05);
    S(this.sub.gain, 2.4 * s.ab + 0.5 * s.n ** 3 * s.thr, 0.1);
    S(this.wh.gain, 0.075 * smooth(0.03, 0.3, s.n) * (1 - 0.55 * s.thr));
    for (const [o, k] of this.os) S(o.frequency, (90 + 2650 * s.n ** 1.35) * k);
    S(this.sv.gain, servo > 0.02 ? 0.05 + 0.07 * servo : 0, 0.07);
    this.svO.forEach((o, i) => S(o.frequency, [96, 97.3, 384][i] * (0.72 + 0.5 * servo), 0.12));
    S(this.hum.gain, A.hum, 0.5);
    S(this.air.gain, A.air, 0.5);
    S(this.wind.gain, A.wind, 0.8);
  }
}
