// El sitio compilado: referencias resueltas, sin conexión completo y sin peticiones a terceros.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import test from 'node:test';

execFileSync('node', ['build.mjs'], { stdio: 'ignore' });
const read = f => fs.readFileSync('dist/' + f, 'utf8'),
  html = read('index.html'),
  sw = read('sw.js'),
  app = html.match(/app\.[0-9a-f]{10}\.js/)?.[0];

test('la página apunta al paquete compilado y todo lo que enlaza existe', () => {
  assert.ok(app && fs.existsSync('dist/' + app));
  for (const [, u] of html.matchAll(/(?:href|src)="([^"#]+)"/g)) if (!/^https?:/.test(u)) assert.ok(fs.existsSync('dist/' + u), u);
});

test('pantallas de arranque de todos los iPad de 11 pulgadas, con sus medidas reales', () => {
  for (const [w, h] of [
    [834, 1194],
    [834, 1210],
    [820, 1180],
  ])
    for (const [a, b] of [
      [w, h],
      [h, w],
    ]) {
      const f = `icons/splash-${a * 2}x${b * 2}.png`,
        p = fs.readFileSync('dist/' + f);
      assert.ok(html.includes(f), f);
      assert.deepEqual([p.readUInt32BE(16), p.readUInt32BE(20)], [a * 2, b * 2]);
    }
});

test('el service worker guarda la aplicación y lleva la versión puesta', () => {
  assert.ok(!sw.includes('__FILES__;') && !/'__VERSION__'/.test(sw));
  const files = JSON.parse(sw.match(/FILES = (\[.*?\])/)[1]);
  assert.ok(files.includes(app) && files.includes('./'));
  for (const f of files) assert.ok(f === './' || fs.existsSync('dist/' + f), f);
});

test('manifiesto válido y con iconos presentes', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.ok(m.name && m.start_url && m.display);
  for (const i of m.icons) assert.ok(fs.existsSync('dist/' + i.src), i.src);
});

test('no pide nada a otros dominios y pesa menos de 1 MB', () => {
  const js = read(app);
  assert.ok(js.length < 1e6, `${js.length}`);
  assert.ok(!/<script[^>]+src="https?:/.test(html));
  assert.ok(!/(?:fetch|import)\(["'`]https?:/.test(js));
});
