// Lanza Chromium sin ventana y abre el visor en modo de prueba (#test: sin bucle propio, los pasos se piden a mano).
// Con Mesa instalado se usa llvmpipe, unas 12 veces más rápido que SwiftShader en esta escena.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const require = createRequire(import.meta.url);
function playwright() {
  try {
    return require('playwright');
  } catch {
    return require(path.join(execSync('npm root -g').toString().trim(), 'playwright')); // instalación global
  }
}

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
/** Servidor estático mínimo de dist/ en un puerto libre. */
export function serve(root = 'dist') {
  const s = http.createServer((q, r) => {
    const p = path.join(root, path.normalize(decodeURIComponent(q.url.split(/[?#]/)[0])).replace(/^(\.\.[/\\])+/, '')),
      f = p.endsWith(path.sep) ? p + 'index.html' : p;
    if (!fs.existsSync(f) || !fs.statSync(f).isFile()) return r.writeHead(404).end();
    r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'text/plain', 'Cache-Control': 'no-store' });
    fs.createReadStream(f).pipe(r);
  });
  return new Promise(ok => s.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${s.address().port}/`, close: () => s.close() })));
}

export async function open({ width = 1194, height = 834, dpr = 1, hash = 'test', root = 'dist', serviceWorkers = 'block' } = {}) {
  if (process.env.GL !== 'gpu') process.env.LIBGL_ALWAYS_SOFTWARE ??= '1';
  const mesa = process.env.GL !== 'swiftshader' && fs.existsSync('/usr/lib/x86_64-linux-gnu/dri/swrast_dri.so');
  const gl = process.env.GL === 'gpu' ? [] : mesa ? ['--use-gl=angle', '--use-angle=gl-egl'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  const srv = await serve(root),
    browser = await playwright().chromium.launch({ args: [...gl, '--ignore-gpu-blocklist'] }),
    ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, serviceWorkers }),
    page = await ctx.newPage(),
    errors = [];
  page.on('console', m => {
    if (m.type() === 'error' || (m.type() === 'warning' && /THREE|INVALID|error/i.test(m.text()) && !/KHR_parallel|ReadPixels/.test(m.text())))
      errors.push(m.text().slice(0, 900));
  });
  page.on('pageerror', e => errors.push('EXCEPCIÓN ' + e.message));
  await page.goto(srv.url + (hash ? '#' + hash : ''));
  await page.waitForFunction(() => window.__sim?.ok || document.querySelector('.err'), null, { timeout: 180000 });
  const fatal = await page.evaluate(() => document.querySelector('.err')?.textContent);
  if (fatal) throw new Error(fatal + '\n' + errors.join('\n'));
  const close = async () => {
    await browser.close();
    srv.close();
  };
  return { page, errors, close, url: srv.url };
}

/** Ejecuta `js` (con a = app, S = estado), asienta la cinemática sin dibujar y acumula n fotogramas en reposo. */
export const settle = (page, js, n = 12, secs = 5) =>
  page.evaluate(
    async ([js, n, secs]) => {
      const a = window.__sim,
        r = a.r,
        gl = r.getContext(),
        sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      await new Function('a', 'S', `return (async()=>{${js}})()`)(a, a.S);
      const draw = r.render;
      r.render = () => {};
      for (let i = 0; i < secs * 20; i++) a.step(0.05);
      r.render = draw;
      a.hangar.stat = false; // el contacto fijo se calculó sin dibujar
      a.wake(0.02);
      sync();
      let t = performance.now();
      a.step(1 / 60);
      sync();
      const first = performance.now() - t,
        info = { calls: r.info.render.calls, tris: r.info.render.triangles, ...r.info.memory };
      a.busy = 0;
      t = performance.now();
      for (let i = 0; i < n; i++) a.step(1 / 60);
      sync();
      a.ui.touch(0.05);
      await new Promise(r => setTimeout(r, 650));
      a.ui.glass(a.post.cp.u, innerWidth / a.cv.width);
      a.post.compose(a.time, a.eng.live ? (a.eng.state().ab > 0.004 ? 2 : 1) : 0);
      return { mover: Math.round(first), reposo: Math.round((performance.now() - t - 650) / Math.max(1, n)), ...info };
    },
    [js, n, secs],
  );
