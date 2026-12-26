// Lógica pura: no necesita navegador ni GPU.
import assert from 'node:assert/strict';
import test from 'node:test';
import { BOUNDS, DEFAULTS, IDS, LOOK, QUALITY, SLOT, persist, restore } from '../src/config.js';
import { FILMS } from '../src/film.js';
import { clamp, lerp, smooth, stations } from '../src/geo.js';
import { Governor } from '../src/governor.js';
import { halton } from '../src/pass.js';
import { rng } from '../src/sound.js';

const store = v => {
  const m = { cazas3d: v };
  return { getItem: k => m[k] ?? null, setItem: (k, x) => void (m[k] = x) };
};
const feed = (g, ms, s) => {
  const out = [];
  for (let t = 0; t < s * 1000; t += ms) {
    const r = g.push(ms);
    if (r !== null) out.push(r);
  }
  return out;
};

test('interpolación y límites', () => {
  assert.equal(lerp(2, 4, 0.5), 3);
  assert.equal(clamp(7), 1);
  assert.equal(clamp(-7), 0);
  assert.equal(smooth(0, 1, -1), 0);
  assert.equal(smooth(0, 1, 0.5), 0.5);
  assert.equal(smooth(0, 1, 2), 1);
});

test('las estaciones cubren el tramo, crecen y contienen las claves', () => {
  const s = stations(0, 5, 0.4, [1.03, 2.77]);
  assert.equal(s[0], 0);
  assert.equal(s.at(-1), 5);
  for (let i = 1; i < s.length; i++) assert.ok(s[i] > s[i - 1]);
  for (const k of [1.03, 2.77]) assert.ok(s.some(x => Math.abs(x - k) < 1e-6));
});

test('halton: valores en (0,1), sin repetir y repartidos', () => {
  const v = Array.from({ length: 48 }, (_, i) => halton(i + 1, 2));
  assert.ok(v.every(x => x > 0 && x < 1));
  assert.equal(new Set(v).size, 48);
  assert.ok(Math.abs(v.reduce((a, b) => a + b) / 48 - 0.5) < 0.03);
});

test('el generador pseudoaleatorio es repetible', () => {
  const a = rng(5),
    b = rng(5);
  for (let i = 0; i < 20; i++) assert.equal(a(), b());
});

test('regulador: a 60 fotogramas por segundo no toca la resolución', () => {
  assert.deepEqual(feed(new Governor(), 16.7, 30), []);
});

test('regulador: baja si la GPU no llega y conserva la bajada cuando ayuda', () => {
  const g = new Governor();
  feed(g, 30, 1.8);
  assert.ok(g.scale < 1);
  feed(g, 17.8, 10);
  assert.ok(g.scale < 1 && g.scale >= 0.6);
});

test('regulador: si bajar no acelera nada (30 Hz, bajo consumo) vuelve a resolución completa', () => {
  const g = new Governor();
  assert.deepEqual(feed(g, 33.3, 12), [0.86, 1]);
});

test('preferencias: ida y vuelta, y tolerancia a datos dañados', () => {
  const s = store();
  persist(s, { ...DEFAULTS, scene: 'pista', night: true, mode: 'su57', eng: 'ab' });
  assert.deepEqual(restore(s), { mode: 'su57', scene: 'pista', night: true, q: 'ultra', snd: true });
  assert.deepEqual(restore(store('{no es json')), {});
  assert.deepEqual(restore(store('{"mode":"x","scene":"__proto__","night":1,"snd":false}')), { snd: false });
  assert.deepEqual(
    restore({
      getItem: () => {
        throw new Error('bloqueado');
      },
    }),
    {},
  );
  assert.doesNotThrow(() =>
    persist(
      {
        setItem: () => {
          throw new Error('lleno');
        },
      },
      DEFAULTS,
    ),
  );
});

test('configuración completa para cada avión y escenario', () => {
  for (const id of IDS) assert.ok(SLOT[id].length === 2);
  for (const s of ['hangar', 'studio', 'pista']) {
    assert.equal(LOOK[s].length, 2);
    assert.ok(BOUNDS[s]);
    for (const l of LOOK[s]) for (const k of ['env', 'ex', 'bl', 'con', 'vig', 'sat']) assert.ok(Number.isFinite(l[k]), `${s}.${k}`);
  }
  assert.ok(QUALITY[DEFAULTS.q]);
});

test('cortos: tres, de 30 a 50 s, con planos encadenados y cámaras válidas sobre el suelo', () => {
  const F = Object.values(FILMS);
  assert.equal(F.length, 3);
  assert.equal(new Set(F.map(f => f.file)).size, 3);
  for (const f of F) {
    assert.ok(f.d >= 30 && f.d <= 50, `${f.title}: ${f.d}`);
    let t = 0;
    for (const s of f.shots) {
      assert.ok(Math.abs(s.t0 - t) < 1e-9);
      t += s.d;
      for (let u = 0; u <= 1.1; u += 0.05) {
        const c = s.cam(u);
        for (const v of [...c.e, ...c.t, c.fov]) assert.ok(Number.isFinite(v));
        assert.ok(c.e[1] > 0.25, `${f.title} a ras de suelo: ${c.e[1]}`);
      }
    }
  }
});
