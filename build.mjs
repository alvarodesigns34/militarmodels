// npm run build → dist/: web estática lista para GitHub Pages (rutas relativas, sirve en cualquier subcarpeta)
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import fs from 'node:fs';

const OUT = 'dist',
  THREE = 'three-0.170.0.min.js';
const hash = b => createHash('sha256').update(b).digest('hex').slice(0, 10);
fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync('public', OUT, { recursive: true });
fs.copyFileSync('node_modules/three/build/three.module.min.js', `${OUT}/${THREE}`);
fs.copyFileSync('node_modules/three/LICENSE', `${OUT}/three-LICENSE.txt`);

const r = await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  format: 'esm',
  target: 'safari16.4',
  write: false,
  charset: 'utf8',
  legalComments: 'none',
  plugins: [
    {
      name: 'three',
      setup(b) {
        b.onResolve({ filter: /^three$/ }, () => ({ path: 'three', external: true }));
      },
    },
  ],
});
const js = r.outputFiles[0].contents,
  app = `app.${hash(js)}.js`;
fs.writeFileSync(`${OUT}/${app}`, js);
fs.writeFileSync(`${OUT}/index.html`, fs.readFileSync('src/index.html', 'utf8').replace('__APP__', app));

const files = ['./', app, THREE, 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-64.png'];
const sw = fs.readFileSync(`${OUT}/sw.js`, 'utf8');
const version = hash(files.map(f => hash(fs.readFileSync(`${OUT}/${f === './' ? 'index.html' : f}`))).join() + sw);
fs.writeFileSync(`${OUT}/sw.js`, sw.replace("'__VERSION__'", `'${version}'`).replace('= __FILES__', `= ${JSON.stringify(files)}`));
console.log(`${OUT}/ · ${app} · versión ${version}`);
