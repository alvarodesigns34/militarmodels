// Prueba visual con navegador real. Partes independientes: node test/smoke.mjs [escenas] [interfaz] [cortos] [vivo] [conexion]
// Comprueba que nada falla ni sale en negro, quemado o con valores no numéricos; el juicio estético sigue siendo de quien mira.
import assert from 'node:assert/strict';
import { open } from '../tools/browser.mjs';

const want = process.argv.slice(2),
  parts = {
    async escenas() {
      const b = await open({ width: 597, height: 417, hash: 'test-rapido' });
      const r = await b.page.evaluate(() => {
        const a = window.__sim,
          S = a.S,
          gl = a.r.getContext(),
          w = a.cv.width,
          h = a.cv.height,
          px = new Uint8Array(w * h * 4),
          out = [];
        for (const scene of ['hangar', 'studio', 'pista'])
          for (const night of [false, true]) {
            a.setScene(scene, night);
            for (const mode of ['all', 'f22', 'f35', 'su57']) {
              a.setMode(mode);
              a.engine(mode === 'su57' ? 'ab' : 'off');
              a.view(mode === 'f35' ? 'pov' : 'comp', true);
              a.wake(0.1);
              a.step(1 / 60);
              gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
              let s = 0,
                hot = 0,
                dark = 0;
              for (let i = 0; i < px.length; i += 4) {
                const y = (px[i] * 2 + px[i + 1] * 5 + px[i + 2]) / 8;
                s += y;
                hot += y > 252;
                dark += y < 1.5;
              }
              const n = px.length / 4;
              out.push({ id: `${scene}/${night ? 'noche' : 'día'}/${mode}`, media: s / n, quemado: hot / n, negro: dark / n, gl: gl.getError(), cam: S.cam });
            }
          }
        return out;
      });
      for (const x of r) {
        assert.equal(x.gl, 0, x.id);
        assert.ok(x.media > 5 && x.media < 215, `${x.id}: luminancia ${x.media}`);
        assert.ok(x.quemado < 0.12 && x.negro < 0.5, `${x.id}: quemado ${x.quemado} negro ${x.negro}`);
      }
      return [b, `${r.length} combinaciones de escenario, luz y avión`];
    },
    async interfaz() {
      const b = await open({ width: 1194, height: 834, hash: 'test-rapido' }),
        p = b.page;
      let n = 0;
      for (const [w, h] of [
        [1194, 834],
        [834, 1194],
        [1180, 820],
        [820, 1180],
      ]) {
        await p.setViewportSize({ width: w, height: h });
        for (const mode of ['all', 'f22']) {
          await p.click(`[data-mode=${mode}]`);
          await p.waitForTimeout(700);
          const bad = await p.evaluate(() => {
            const W = innerWidth,
              H = innerHeight,
              vis = e => e.offsetWidth && getComputedStyle(e).visibility !== 'hidden',
              P = [...document.querySelectorAll('.g')].filter(vis).map(e => [e.id, e.getBoundingClientRect()]),
              out = [];
            for (const [id, r] of P) if (r.left < 0 || r.top < 0 || r.right > W + 0.5 || r.bottom > H + 0.5) out.push(id + ' fuera de pantalla');
            P.forEach(([i, a], k) => {
              for (const [j, c] of P.slice(k + 1)) if (a.left < c.right && c.left < a.right && a.top < c.bottom && c.top < a.bottom) out.push(`${i} pisa ${j}`);
            });
            for (const e of document.querySelectorAll('.g button, button.g')) {
              const r = e.getBoundingClientRect();
              if (vis(e) && e.closest('.g').id !== 'info' && (r.width < 43.5 || r.height < 43.5))
                out.push(`${e.textContent.trim() || e.id}: ${r.width.toFixed()}×${r.height.toFixed()}`);
            }
            return out;
          });
          assert.deepEqual(bad, [], `${w}×${h} ${mode}`);
          n++;
        }
      }
      const S = k => p.evaluate(k => window.__sim.S[k], k);
      await p.setViewportSize({ width: 1194, height: 834 });
      for (const [sel, k, v] of [
        ['[data-mode=su57]', 'mode', 'su57'],
        ['[data-scene=pista]', 'scene', 'pista'],
        ['#night', 'night', true],
        ['[data-t=can]', 'can', true],
        ['[data-t=bays]', 'bays', true],
        ['[data-e]', 'eng', 'idle'],
        ['[data-l=ab]', 'eng', 'ab'],
        ['[data-e]', 'eng', 'off'],
        ['#mute', 'snd', false],
        ['[data-cam=side]', 'cam', 'side'],
      ]) {
        await p.click(sel);
        assert.equal(await S(k), v, sel);
      }
      await p.click('#infob');
      await p.waitForTimeout(700);
      await p.click('[data-q=eq]');
      assert.equal(await S('q'), 'eq');
      await p.click('[data-film=ocaso]');
      assert.equal(await p.evaluate(() => window.__sim.film?.id), 'ocaso');
      await p.waitForTimeout(400);
      await p.mouse.click(500, 400);
      assert.deepEqual(await p.evaluate(() => [window.__sim.film, window.__sim.S.mode, window.__sim.S.scene, window.__sim.S.night, window.__sim.S.q]), [
        null,
        'su57',
        'pista',
        true,
        'eq',
      ]);
      return [b, `${n} composiciones de iPad sin solapes y 14 mandos`];
    },
    async cortos() {
      const b = await open({ width: 480, height: 201, hash: 'test-rapido' });
      const n = await b.page.evaluate(() => {
        const a = window.__sim;
        let n = 0;
        for (const [id, f] of Object.entries(a.films())) {
          a.cine(id);
          for (let i = 0; i < f.shots.length; i++, n++) a.film.frame(Math.round((f.shots[i].t0 + 1.5) * 24), { shot: i, subs: 1 });
        }
        a.cine(null);
        return n;
      });
      return [b, `${n} planos`];
    },
    async vivo() {
      // con el bucle propio de la aplicación, sonido incluido, y preferencias guardadas entre visitas
      const b = await open({ width: 320, height: 220, hash: 'rapido' }),
        p = b.page,
        st = () => p.evaluate(() => ({ film: window.__sim.film?.id, t: window.__sim.film?.t, snd: window.__sim.snd.c?.state, S: { ...window.__sim.S } }));
      await p.evaluate(() => document.querySelector('[data-scene=studio]').click());
      await p.mouse.click(160, 110);
      await p.evaluate(() => document.querySelector('[data-film=metro]').click());
      await p.waitForFunction(() => window.__sim.film?.t > 0.2, null, { timeout: 60000 });
      const a = await st();
      assert.equal(a.film, 'metro');
      assert.equal(a.snd, 'running');
      await p.evaluate(() => (window.__sim.film.now = 1e3)); // salta al final: vuelve solo al visor
      await p.waitForFunction(() => !window.__sim.film, null, { timeout: 60000 });
      assert.equal((await st()).S.scene, 'studio');
      assert.equal(await p.evaluate(() => JSON.parse(localStorage.cazas3d).scene), 'studio');
      return [b, 'corto en directo, con sonido, y regreso al visor'];
    },
    async conexion() {
      const b = await open({ width: 480, height: 320, hash: 'test-rapido', serviceWorkers: 'allow' });
      await b.page.evaluate(() => navigator.serviceWorker.ready);
      await b.page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 20000 });
      await b.page.context().setOffline(true);
      await b.page.reload();
      await b.page.waitForFunction(() => window.__sim?.ok, null, { timeout: 180000 });
      return [b, 'arranque completo sin red'];
    },
  };
for (const k of want.length ? want : Object.keys(parts)) {
  const t = Date.now(),
    [b, msg] = await parts[k]();
  assert.deepEqual([...new Set(b.errors)], [], k);
  await b.close();
  console.log(`✓ ${k}: ${msg} (${Math.round((Date.now() - t) / 1000)} s)`);
}
