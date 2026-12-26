// node video/build.mjs → .video/web: copia de la aplicación con la mesa de rodaje. No se publica.
import { build } from 'esbuild';
import fs from 'node:fs';
export async function web(out = '.video/web') {
  fs.mkdirSync(out, { recursive: true });
  await build({
    entryPoints: ['video/entry.js'],
    bundle: true,
    minify: true,
    format: 'esm',
    target: 'es2022',
    outfile: `${out}/app.js`,
    legalComments: 'none',
    logLevel: 'error',
  });
  fs.writeFileSync(`${out}/index.html`, fs.readFileSync('src/index.html', 'utf8').replaceAll('__APP__', 'app.js'));
  return out;
}
if (import.meta.url === `file://${process.argv[1]}`) console.log(await web());
