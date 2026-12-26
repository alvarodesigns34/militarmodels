// Música original de los cortos, compuesta con osciladores y ruido. Se programa entera sobre cualquier contexto de audio, en directo o fuera de tiempo.
import { noiseBuffer, roomBuffer } from './sound.js';
import { FILMS, LAMP_CUES } from './film.js';

/** Nota MIDI a hercios. */
const hz = m => 440 * 2 ** ((m - 69) / 12);

function desk(c, dest, t0) {
  const noise = noiseBuffer(c, 4, 11),
    live = new Set(),
    g = v => {
      const x = c.createGain();
      x.gain.value = v;
      return x;
    },
    master = g(0.85),
    send = g(0.42),
    rv = c.createConvolver();
  rv.buffer = roomBuffer(c, 4.4, 33);
  master.connect(dest);
  send.connect(rv);
  rv.connect(master);
  const filt = (type, f, q = 0.7) => {
    const x = c.createBiquadFilter();
    x.type = type;
    x.frequency.value = f;
    x.Q.value = q;
    return x;
  };
  /** Envolvente sobre el parámetro p: sube en a hasta v, se mantiene y cae en r a partir de t + d. */
  const env = (p, t, a, d, r, v) => {
    p.setValueAtTime(0.0001, t0 + t);
    p.linearRampToValueAtTime(v, t0 + t + a);
    p.setValueAtTime(v, t0 + t + Math.max(a, d));
    p.exponentialRampToValueAtTime(0.0001, t0 + t + Math.max(a, d) + r);
    return t0 + t + Math.max(a, d) + r + 0.05;
  };
  const run = (n, t, end) => {
    n.start(t0 + t);
    n.stop(end);
    live.add(n);
    n.onended = () => live.delete(n);
  };
  const out = (x, wet, pan = 0) => {
    let y = x;
    if (pan && c.createStereoPanner) {
      y = c.createStereoPanner();
      y.pan.value = pan;
      x.connect(y);
    }
    y.connect(master);
    if (wet) {
      const w = g(wet);
      y.connect(w);
      w.connect(send);
    }
  };
  return {
    c,
    t0,
    master,
    /** Voz sostenida: osciladores desafinados y filtro que se abre de f0 a f1. */
    pad(m, t, d, v, { type = 'sawtooth', f0 = 300, f1 = 900, a = 1.2, r = 2.2, det = 7, wet = 0.8 } = {}) {
      const e = g(0),
        F = filt('lowpass', f0, 0.5),
        end = env(e.gain, t, a, d, r, v);
      F.frequency.setValueAtTime(f0, t0 + t);
      F.frequency.linearRampToValueAtTime(f1, t0 + t + d);
      F.frequency.linearRampToValueAtTime(f0, end);
      for (const k of [-1, 0.15, 1]) {
        const o = c.createOscillator();
        o.type = type;
        o.frequency.value = hz(m);
        o.detune.value = k * det;
        o.connect(F);
        run(o, t, end);
      }
      F.connect(e);
      out(e, wet, ((m * 7) % 11) / 11 - 0.45);
    },
    /** Nota percutida de timbre metálico suave (modulación de fase por frecuencia). */
    bell(m, t, v, { d = 2.8, ratio = 2.01, idx = 1.6, wet = 1, pan = 0 } = {}) {
      const e = g(0),
        o = c.createOscillator(),
        mo = c.createOscillator(),
        mg = g(0),
        f = hz(m),
        end = env(e.gain, t, 0.006, 0.01, d, v);
      o.frequency.value = f;
      mo.frequency.value = f * ratio;
      mg.gain.setValueAtTime(f * idx, t0 + t);
      mg.gain.exponentialRampToValueAtTime(f * 0.02, t0 + t + d * 0.5);
      mo.connect(mg);
      mg.connect(o.frequency);
      o.connect(e);
      run(o, t, end);
      run(mo, t, end);
      out(e, wet, pan);
    },
    /** Golpe grave con caída de tono. */
    thump(t, v, { f = 120, to = 38, d = 0.5, wet = 0.15 } = {}) {
      const e = g(0),
        o = c.createOscillator(),
        end = env(e.gain, t, 0.004, 0.02, d, v);
      o.frequency.setValueAtTime(f, t0 + t);
      o.frequency.exponentialRampToValueAtTime(to, t0 + t + d * 0.35);
      o.connect(e);
      run(o, t, end);
      out(e, wet);
    },
    /** Ráfaga o barrido de ruido entre dos frecuencias. */
    air(t, d, v, { type = 'bandpass', f0 = 800, f1 = f0, q = 0.9, a = 0.004, r = 0.12, wet = 0.4, pan = 0 } = {}) {
      const s = c.createBufferSource(),
        F = filt(type, f0, q),
        e = g(0),
        end = env(e.gain, t, a, d, r, v);
      s.buffer = noise;
      s.loop = true;
      s.loopEnd = noise.loopEnd;
      F.frequency.setValueAtTime(f0, t0 + t);
      F.frequency.exponentialRampToValueAtTime(f1, t0 + t + d);
      s.connect(F);
      F.connect(e);
      run(s, t, end);
      out(e, wet, pan);
    },
    stop() {
      master.gain.setTargetAtTime(0, c.currentTime, 0.12);
      for (const n of live)
        try {
          n.stop(c.currentTime + 0.6);
        } catch {
          /* ya parada */
        }
    },
  };
}

const PIECES = {
  // Re menor muy lento sobre un bordón: cada luminaria entra con su relé y cada corte con una nota
  metro(k, F) {
    const cut = F.shots.map(s => s.t0),
      D = F.d;
    k.pad(26, 0, D - 3.5, 0.17, { f0: 70, f1: 210, a: 3, r: 3.2, wet: 0.3 });
    k.pad(38, 1.2, D - 5, 0.035, { f0: 120, f1: 520, a: 4, r: 3 });
    LAMP_CUES.forEach(([t], i) => {
      const p = [0.45, 0.2, -0.15, -0.4][i],
        v = 0.55 + 0.15 * i;
      k.thump(t, 0.34 * v, { f: 170, to: 52, d: 0.42, wet: 0.9 });
      k.air(t, 0.03, 0.5 * v, { f0: 2100, q: 2.2, r: 0.09, wet: 1.2, pan: p });
      k.air(t + 0.07, 0.2, 0.08 * v, { f0: 5200, q: 3, r: 0.25, wet: 0.8, pan: p });
      k.bell([50, 57, 60, 64][i], t + 0.02, 0.075, { d: 3.4, pan: p });
    });
    const H = [
      [50, 57, 65, 69],
      [46, 58, 62, 65],
      [48, 55, 64, 67],
      [43, 58, 62, 67],
      [45, 57, 60, 64],
      [50, 57, 64, 65],
    ];
    cut.slice(1).forEach((t, i) => {
      const last = i === 5,
        d = (cut[i + 2] ?? D - 1) - t;
      k.thump(t, last ? 0.75 : 0.42, { f: 95, to: 34, d: last ? 1.6 : 0.9, wet: 0.6 });
      H[i].forEach((m, n) => {
        k.pad(m, t - 0.05, Math.max(0.5, d - 0.6), last ? 0.034 : 0.021, { f0: 260, f1: last ? 1900 : 900, a: last ? 1.2 : 0.7, r: last ? 1.5 : 1.8 });
        if (n) k.bell(m + 12, t + n * 0.36, 0.042, { pan: n * 0.3 - 0.55 });
      });
      if (!last) k.bell(H[i][2] + 12, t + d * 0.62, 0.034, { pan: 0.35 });
    });
    k.air(cut[6] - 1.6, 1.5, 0.11, { f0: 300, f1: 5200, a: 1.4, r: 0.12, wet: 0.7 });
    [74, 81, 86].forEach((m, i) => k.bell(m, cut[6] + 2.3 + i * 0.42, 0.05, { d: 3.2, pan: i * 0.4 - 0.4 }));
  },
  // La menor a 111,6 pulsos por minuto: todos los cortes caen en tiempo fuerte
  linea(k, F) {
    const cut = F.shots.map(s => s.t0),
      b = 4.3 / 8,
      a = cut[1],
      z = cut[6],
      root = [33, 29, 36, 31, 33];
    k.pad(33, 0, a - 0.4, 0.1, { f0: 60, f1: 420, a: 2.5, r: 0.5, wet: 0.3 });
    for (let i = 0; i < 4; i++) k.thump(0.7 + i * b * 2, 0.3 + 0.06 * i, { f: 80, to: 36, d: 0.7 });
    k.air(a - 2.2, 2.15, 0.16, { f0: 260, f1: 7600, a: 2.1, r: 0.06, wet: 0.5 });
    const N = Math.round((z - a) / b);
    for (let i = 0; i < N; i++) {
      const t = a + i * b,
        bar = Math.min(4, (i / 8) | 0),
        r = root[bar];
      k.thump(t, 0.62, { f: 150, to: 44, d: 0.26, wet: 0.05 });
      k.air(t + b / 2, 0.012, 0.13, { type: 'highpass', f0: 7800, r: 0.05, wet: 0.12, pan: 0.2 });
      if (i % 2) k.air(t, 0.02, 0.17, { f0: 1900, q: 0.8, r: 0.13, wet: 0.5, pan: -0.1 });
      for (let q = 0; q < 4; q++) {
        const m = r + [0, 12, 0, [7, 10, 12, 3][i % 4]][q];
        k.pad(m, t + (q * b) / 4, 0.05, 0.1, { f0: 220 + 90 * bar, f1: 900 + 260 * bar + 300 * (i % 4 === 3), a: 0.006, r: 0.11, det: 9, wet: 0.08 });
      }
      if (bar > 0 && i % 8 === 6) k.bell(r + 48 + 7, t, 0.03, { ratio: 3.01, d: 1.2, pan: 0.4 });
    }
    cut.slice(1).forEach((t, i) => {
      const last = i === 5;
      k.thump(t, last ? 0.95 : 0.6, { f: 110, to: 30, d: last ? 2.4 : 1.0, wet: 0.7 });
      k.air(t, 0.03, last ? 0.32 : 0.2, { type: 'highpass', f0: 3200, r: last ? 2.4 : 0.9, wet: 0.9 });
      if (i < 5) {
        const h = [
          [57, 64, 72],
          [57, 60, 65],
          [55, 60, 64],
          [55, 59, 62],
          [57, 60, 64],
        ][i];
        h.forEach(m => k.pad(m, t, 3.4, 0.017 + 0.003 * i, { f0: 400, f1: 1500 + 250 * i, a: 0.3, r: 0.7 }));
        k.air(t + 3.0, 1.25, 0.1, { f0: 500, f1: 6400, a: 1.2, r: 0.05, wet: 0.4 });
      }
    });
    [45, 57, 64, 71, 72, 76].forEach((m, i) => k.pad(m, z, F.d - z - 1.8, 0.055, { f0: 300, f1: 2100, a: 0.05 + i * 0.12, r: 2.1 }));
    [76, 83, 88].forEach((m, i) => k.bell(m, z + 2.7 + (i * b) / 2, 0.05, { d: 3, pan: 0.4 - i * 0.4 }));
  },
  // Fa mayor abierto que se oscurece hacia re menor con la noche
  ocaso(k, F) {
    const cut = F.shots.map(s => s.t0),
      H = [
        [41, 53, 60, 64, 69],
        [45, 52, 60, 64, 67],
        [38, 53, 57, 64, 69],
        [46, 53, 58, 62, 69],
        [43, 55, 58, 65, 69],
        [36, 55, 60, 62, 67],
        [38, 53, 57, 64, 69, 76],
      ];
    k.air(0, F.d - 2, 0.035, { f0: 320, f1: 520, q: 0.5, a: 3, r: 1.8, wet: 0.2 });
    cut.forEach((t, i) => {
      const d = (cut[i + 1] ?? F.d - 1.2) - t,
        last = i === 6,
        big = i >= 4;
      H[i].forEach((m, n) =>
        k.pad(m, Math.max(0, t - (i ? 0.25 : 0)), d - 0.35, (n ? 0.024 : 0.075) * (big ? 1.25 : 1), {
          f0: 240,
          f1: [800, 950, 1050, 1200, 1900, 1800, 1500][i],
          a: i ? 0.9 : 2.4,
          r: last ? 1.6 : 1.5,
          det: 8,
        }),
      );
      if (i) k.thump(t, big ? 0.6 : 0.3, { f: 90, to: 33, d: 1.2, wet: 0.6 });
    });
    const mel = [
      [2.6, 72],
      [3.8, 76],
      [5.0, 74],
      [6.4, 72],
      [8.2, 67],
      [9.6, 71],
      [11.0, 72],
      [13.0, 76],
      [14.2, 77],
      [15.6, 74],
      [18.2, 72],
    ];
    mel.forEach(([t, m], i) => k.bell(m, t, 0.046, { d: 3.4, idx: 0.9, pan: ((i * 3) % 5) / 5 - 0.4 }));
    const ig = cut[4] + 0.7;
    k.air(ig - 1.5, 1.45, 0.12, { f0: 220, f1: 3600, a: 1.4, r: 0.08, wet: 0.5 });
    k.thump(ig + 0.1, 0.9, { f: 120, to: 28, d: 2.0, wet: 0.7 });
    [77, 81, 84, 86].forEach((m, i) => k.bell(m, cut[6] + 3.0 + i * 0.5, 0.048, { d: 3.4, idx: 0.9, pan: i * 0.3 - 0.45 }));
  },
};

/** Programa la pieza `id` a partir del instante t0. Devuelve la función que la detiene. */
export function score(id, c, dest, t0 = 0) {
  const k = desk(c, dest, t0);
  PIECES[id](k, FILMS[id]);
  return () => k.stop();
}
