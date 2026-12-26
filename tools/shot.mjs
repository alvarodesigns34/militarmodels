// Capturas del visor: node tools/shot.mjs <prefijo> 'nombre:código JS con a=app y S=estado' ...
import { open, settle } from './browser.mjs';
const [out, ...views] = process.argv.slice(2),
  e = process.env,
  { page, errors, close } = await open({ width: +(e.W || 1194), height: +(e.H || 834), dpr: +(e.DPR || 1), root: e.ROOT || 'dist' });
for (const v of views) {
  const i = v.indexOf(':'),
    name = v.slice(0, i),
    info = await settle(page, v.slice(i + 1), +(e.ACC || 12), +(e.SECS || 5));
  await page.screenshot({ path: `${out}-${name}.png` });
  console.log(name, JSON.stringify(info));
}
[...new Set(errors)].forEach(x => console.log('ERROR', x));
await close();
