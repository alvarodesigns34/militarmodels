// Render de los planos: node video/render.mjs [--out .video/hd] [--size 1080x1920] [--subs 5] [--jobs 2] [--only p06,p09]
// Cada plano da <plano>.mkv (color casi sin pérdida) y <plano>.m.mkv (máscara de los aviones). Reanudable: salta lo que ya existe.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { open } from '../tools/browser.mjs';
import { CUT, LEN } from './beats.js';

const arg = (k, d) => {
    const i = process.argv.indexOf('--' + k);
    return i < 0 ? d : process.argv[i + 1];
  },
  [W, H] = arg('size', '1080x1920').split('x').map(Number),
  out = path.resolve(arg('out', '.video/hd')),
  subs = +arg('subs', 5),
  only = arg('only', '').split(',').filter(Boolean),
  hash = arg('hash', 'test');
fs.mkdirSync(out, { recursive: true });
const f = t => Math.round(t * 60),
  list = Object.values(CUT)
    .flat()
    .filter(([k]) => k && (only.length ? only.includes(k) : true))
    .map(([k, a, b]) => ({ k, n: Math.min(f(b) - f(a), LEN[k] || 1e9) }))
    .filter(s => only.length || !fs.existsSync(`${out}/${s.k}.mkv`));
let total = list.reduce((a, s) => a + s.n, 0),
  done = 0;
const t0 = Date.now(),
  sink = {};
const srv = http
  .createServer((q, r) => {
    r.setHeader('Access-Control-Allow-Origin', '*');
    if (q.method !== 'POST') return r.end();
    const b = [];
    q.on('data', d => b.push(d)).on('end', () => {
      const s = sink[q.url.slice(1)];
      if (s.write(Buffer.concat(b))) r.end();
      else s.once('drain', () => r.end());
    });
  })
  .listen(0, '127.0.0.1');
const enc = (file, w, h, pix, cod) => {
  const p = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', pix, '-s', `${w}x${h}`, '-r', '60', '-i', '-', '-vf', 'vflip', ...cod, file], {
    stdio: ['pipe', 'inherit', 'inherit'],
  });
  p.end = new Promise((ok, no) => p.on('close', c => (c ? no(new Error('ffmpeg ' + c)) : ok())));
  return p;
};
async function worker() {
  let b, s;
  while ((s = list.shift())) {
    b ||= await open({ width: W, height: H, root: '.video/web', hash });
    const { k, n } = s,
      c = enc(`${out}/${k}.part.mkv`, W, H, 'rgba', ['-c:v', 'libx264rgb', '-preset', 'ultrafast', '-qp', '5', '-g', '30']),
      m = enc(`${out}/${k}.m.mkv`, W >> 1, H >> 1, 'gray', ['-c:v', 'libx264', '-preset', 'ultrafast', '-qp', '8', '-pix_fmt', 'gray', '-g', '30']);
    sink[k] = c.stdin;
    sink[k + 'm'] = m.stdin;
    for (let i = 0; i < n; i += 10) {
      await b.page.evaluate(
        async ([k, i, e, subs, W, H, u]) => {
          const r = window.__rig();
          if (r.w !== W) r.size(W, H);
          for (; i < e; i++) {
            r.frame(k, i, { subs });
            await fetch(u + k, { method: 'POST', body: r.pixels() });
            await fetch(u + k + 'm', { method: 'POST', body: r.matte() });
          }
        },
        [k, i, Math.min(n, i + 10), subs, W, H, `http://127.0.0.1:${srv.address().port}/`],
      );
      done += Math.min(10, n - i);
    }
    c.stdin.end();
    m.stdin.end();
    await Promise.all([c.end, m.end]);
    fs.renameSync(`${out}/${k}.part.mkv`, `${out}/${k}.mkv`);
    const e = (Date.now() - t0) / 1000;
    console.log(
      `${k} ${n}f · ${done}/${total} · ${(e / done).toFixed(2)} s/f · quedan ${(((e / done) * (total - done)) / 60).toFixed(0)} min${b.errors.length ? ' · ' + b.errors.splice(0).join(' | ').slice(0, 300) : ''}`,
    );
  }
  await b?.close();
}
await Promise.all(Array.from({ length: +arg('jobs', 2) }, worker));
srv.close();
