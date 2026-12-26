// Exporta los cortos de src/film.js a MP4. Cada plano se dibuja en su propio archivo intermedio casi sin pérdidas, así que se puede interrumpir y reanudar.
//   node tools/render-video.mjs [corto…] [--w 1920] [--h 804] [--fps 24] [--subs 8] [--jobs 2] [--out videos] [--tmp .render] [--solo-audio] [--shots 0,3]
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { open } from './browser.mjs';

const A = { w: 1920, h: 804, fps: 24, subs: 8, jobs: 2, out: 'videos', tmp: '.render', root: 'dist' },
  ids = [];
for (let i = 2; i < process.argv.length; i++) {
  const k = process.argv[i];
  if (k === '--solo-audio') A.audio = true;
  else if (k.startsWith('--')) A[k.slice(2)] = isNaN(+process.argv[i + 1]) ? process.argv[++i] : +process.argv[++i];
  else ids.push(k);
}
fs.mkdirSync(A.out, { recursive: true });
fs.mkdirSync(A.tmp, { recursive: true });

/** Recibe cuerpos binarios de la página: POST /clave */
const inbox = {};
const srv = http.createServer((q, r) => {
  const b = [];
  q.on('data', d => b.push(d)).on('end', async () => {
    await inbox[q.url.slice(1)]?.(Buffer.concat(b));
    r.writeHead(200, { 'Access-Control-Allow-Origin': '*' }).end();
  });
});
await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
const post = `http://127.0.0.1:${srv.address().port}/`;

const start = () => open({ width: A.w, height: A.h, hash: 'test', root: A.root });
async function plan() {
  const b = await start(),
    F = await b.page.evaluate(() => window.__sim.films());
  return { b, F };
}
const { b: first, F } = await plan();
if (!ids.length) ids.push(...Object.keys(F));

async function shot(page, id, n) {
  const s = F[id].shots[n],
    file = path.join(A.tmp, `${id}-${n}.mkv`),
    i0 = Math.ceil(s.t0 * A.fps - 1e-6),
    last = n === F[id].shots.length - 1,
    i1 = Math.ceil((s.t0 + s.d + (last ? 0 : F[id].x)) * A.fps - 1e-6);
  const ff = spawn(
    'ffmpeg',
    `-y -loglevel error -f rawvideo -pix_fmt rgba -s ${A.w}x${A.h} -r ${A.fps} -i - -vf vflip -c:v libx264rgb -qp 6 -preset ultrafast -threads 1 -f matroska ${file}.part`.split(
      ' ',
    ),
    { stdio: ['pipe', 'inherit', 'inherit'] },
  );
  const done = new Promise((ok, no) => ff.on('close', c => (c ? no(new Error(`ffmpeg ${c}`)) : ok())));
  const key = `${id}-${n}`;
  inbox[key] = d => new Promise(ok => ff.stdin.write(d, () => ok()));
  const t = Date.now();
  for (let i = i0; i < i1; i += 6)
    await page.evaluate(
      async ({ id, n, i, e, url, fps, subs }) => {
        const a = window.__sim,
          gl = a.r.getContext(),
          w = a.cv.width,
          h = a.cv.height;
        if (a.film?.id !== id) {
          a.cine(id);
          // el suavizado sale de las submuestras; el multimuestreo por hardware sobra
          a.post.resize(w, h, 0, 6, w, h);
        }
        const px = new Uint8Array(w * h * 4);
        for (; i < e; i++) {
          a.film.frame(i, { shot: n, fps, subs });
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
          await fetch(url, { method: 'POST', body: px, mode: 'no-cors' });
        }
      },
      { id, n, i, e: Math.min(i1, i + 6), url: post + key, fps: A.fps, subs: A.subs },
    );
  ff.stdin.end();
  await done;
  fs.renameSync(file + '.part', file);
  console.log(`${key}: ${i1 - i0} fotogramas, ${((Date.now() - t) / 1000 / (i1 - i0)).toFixed(2)} s cada uno`);
}

/** Banda sonora: ambiente y motores según la acción de la película, más la música, en un contexto fuera de tiempo real. */
async function sound(page, id) {
  let wav;
  inbox['wav-' + id] = d => void (wav = d);
  await page.evaluate(({ id, url }) => window.__sim.bounce(id).then(b => fetch(url, { method: 'POST', body: b, mode: 'no-cors' })), {
    id,
    url: post + 'wav-' + id,
  });
  fs.writeFileSync(path.join(A.tmp, `${id}.f32`), wav);
  console.log(`${id}: banda sonora ${(wav.length / 8 / 48000).toFixed(1)} s`);
}

const pending = ids.flatMap(id =>
  F[id].shots
    .map((_, n) => [id, n])
    .filter(([, n]) => (A.shots === undefined || String(A.shots).split(',').includes(String(n))) && !fs.existsSync(path.join(A.tmp, `${id}-${n}.mkv`))),
);
for (const id of ids) if (A.audio || !fs.existsSync(path.join(A.tmp, `${id}.f32`))) await sound(first.page, id);
if (A.audio) pending.length = 0;
// el recorrido de sonido deja entornos sin dibujar: la imagen parte de una página limpia
await first.page.reload();
await first.page.waitForFunction(() => window.__sim?.ok, null, { timeout: 180000 });
const work = async b => {
  for (let j; (j = pending.shift());) await shot(b.page, ...j);
  if (b.errors.length) console.log([...new Set(b.errors)].join('\n'));
  await b.close();
};
await Promise.all(Array.from({ length: Math.max(1, Math.min(A.jobs, pending.length)) }, async (_, i) => work(i ? await start() : first)));
srv.close();

/** Ganancia lineal hasta −16 LUFS: conserva la dinámica de la mezcla (el limitador solo recorta picos). */
function gain(id) {
  const o = spawnSync('ffmpeg', `-hide_banner -f f32le -ar 48000 -ac 2 -i ${A.tmp}/${id}.f32 -af ebur128 -f null -`.split(' '), { encoding: 'utf8' }).stderr;
  return (-16 - +o.slice(o.lastIndexOf('Summary')).match(/I:\s+(-?[\d.]+)/)[1]).toFixed(2);
}
for (const id of ids) {
  const parts = F[id].shots.map((_, n) => `${id}-${n}.mkv`);
  if (!parts.every(p => fs.existsSync(path.join(A.tmp, p)))) continue;
  // corte seco, o fundido encadenado de x segundos si la película lo pide
  const x = F[id].x,
    join = x
      ? parts
          .slice(1)
          .map((_, k) => `[${k ? 'v' + k : '0:v'}][${k + 1}:v]xfade=transition=fade:duration=${x}:offset=${F[id].shots[k + 1].t0.toFixed(4)}[v${k + 1}]`)
          .join(';') + `;[v${parts.length - 1}]`
      : parts.map((_, k) => `[${k}:v]`).join('') + `concat=n=${parts.length}:v=1:a=0,`;
  const r = spawnSync(
    'ffmpeg',
    [
      ...'-y -loglevel error'.split(' '),
      ...parts.flatMap(p => ['-i', path.join(A.tmp, p)]),
      ...`-f f32le -ar 48000 -ac 2 -i ${A.tmp}/${id}.f32`.split(' '),
      ...[
        '-filter_complex',
        `${join}scale=trunc(iw/2)*2:trunc(ih/2)*2:out_color_matrix=bt709:out_range=tv,format=yuv420p[v]`,
        '-map',
        '[v]',
        '-map',
        `${parts.length}:a`,
      ],
      ...'-c:v libx264 -profile:v high -preset slow -crf 16 -tune grain'.split(' '),
      ...'-colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv'.split(' '),
      ...`-af volume=${gain(id)}dB,alimiter=limit=0.84:level=0 -c:a aac -b:a 256k -movflags +faststart`.split(' '),
      ...['-t', String(F[id].d), '-metadata', `title=${F[id].title}`, path.join(A.out, F[id].file)],
    ],
    { stdio: 'inherit' },
  );
  if (r.status) throw new Error('montaje de ' + id);
  console.log('→ ' + path.join(A.out, F[id].file));
}
process.exit(0);
