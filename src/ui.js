// Interfaz táctil. El DOM pone texto, foco y toques; el cristal que hay detrás lo refracta el sombreador final con la imagen real.
import { clamp } from './geo.js';
import { FILMS } from './film.js';
const $ = (s, e = document) => e.querySelector(s),
  $$ = s => document.querySelectorAll(s),
  el = h => {
    const t = document.createElement('template');
    t.innerHTML = h.trim();
    return t.content.firstChild;
  };
const CAMS = [
  ['comp', 'Delante'],
  ['back', 'Detrás'],
  ['insp', 'General'],
  ['front', 'Frontal'],
  ['side', 'Perfil'],
  ['top', 'Superior'],
  ['noz', 'Toberas'],
  ['gear', 'Tren'],
  ['bay', 'Bodegas'],
  ['can', 'Cúpula'],
  ['cab', 'Piloto'],
];
export class UI {
  constructor(app, S) {
    this.app = app;
    this.S = S;
    this.warm = 0;
  }
  progress(k, t) {
    performance.mark(t);
    $('#bar i').style.transform = `scaleX(${k})`;
    $('#ltxt').textContent = t;
  }
  ready() {
    this.progress(1, 'Listo');
    $('#load').classList.add('off');
    setTimeout(() => $('#load').remove(), 800);
    document.body.classList.add('on');
    this.touch();
  }
  fatal(t) {
    const l = $('#load') || document.body.appendChild(el('<div id="load"></div>'));
    l.classList.remove('off');
    l.innerHTML = `<p class="err">${t.replace(/[<&]/g, '')}</p>`;
  }
  /** Algo de la interfaz se mueve: durante s segundos el cristal sigue a los paneles fotograma a fotograma. */
  touch(s = 0.9) {
    this.warm = Math.max(this.warm, performance.now() + s * 1000);
  }
  build() {
    const A = this.app,
      S = this.S,
      on = (q, f) =>
        $$(q).forEach(b =>
          b.addEventListener('click', () => {
            f(b);
            this.touch();
          }),
        );
    const cs = $('#cams');
    for (const [k, n] of CAMS) cs.append(el(`<button data-cam="${k}">${n}</button>`));
    for (const [k, f] of Object.entries(FILMS))
      $('#cine').append(
        el(
          `<button data-film="${k}" title="${f.about}"><svg viewBox="0 0 24 24"><path d="M7 4.500v15l12.500-7.500Z" /></svg>${f.title}<small>${Math.round(f.d)} s</small></button>`,
        ),
      );
    on('[data-film]', b => A.cine(b.dataset.film));
    $('#gl').addEventListener('pointerup', () => A.film && A.cine(null));
    addEventListener('keydown', e => e.key === 'Escape' && A.film && A.cine(null));
    on('[data-mode]', b => A.setMode(b.dataset.mode));
    on('[data-scene]', b => {
      if (S.scene !== b.dataset.scene) A.setScene(b.dataset.scene);
    });
    on('#night', () => A.setNight(!S.night));
    on('[data-q]', b => A.setQuality(b.dataset.q));
    on('[data-t]', b => A.toggle(b.dataset.t));
    on('[data-cam]', b => {
      A.idle = false;
      A.view(b.dataset.cam);
    });
    on('[data-e]', () => A.engine(S.eng === 'off' ? 'idle' : 'off'));
    on('[data-l]', b => A.engine(b.dataset.l));
    on('#mute', () => A.sound(!S.snd));
    on('#hide', () => {
      document.body.classList.toggle('clean');
      $('#hide').setAttribute('aria-pressed', document.body.classList.contains('clean'));
    });
    on('#infob', () => {
      const o = $('#info').classList.toggle('open');
      $('#infob').setAttribute('aria-expanded', o);
      this.thumbs();
    });
    $('#camw').addEventListener('scroll', () => this.touch(0.2), { passive: true });
    addEventListener('resize', () => {
      this.thumbs();
      this.touch();
    });
    new MutationObserver(() => this.touch()).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    // iPadOS amplía la página con dos dedos sobre los paneles aunque el lienzo lo impida
    for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, e => e.preventDefault(), { passive: false });
    if (S.snd) document.addEventListener('pointerup', () => S.snd && A.snd.start(), { once: true });
    this.P = [...$$('.g')].map(e => ({ e, a: 0 }));
    this.sync();
  }
  /** Lleva la pastilla de cada selector a su opción activa. */
  thumbs() {
    for (const s of $$('.seg')) {
      const t = $('.th', s),
        b = $('button[aria-pressed=true]:not([hidden]):not(#night)', s);
      if (!t) continue;
      if (!b || !b.offsetWidth) {
        t.style.opacity = 0;
        continue;
      }
      t.style.opacity = 1;
      t.style.width = b.offsetWidth + 'px';
      t.style.transform = `translateX(${b.offsetLeft}px)`;
    }
  }
  sync() {
    if (!this.app.jets?.length) return;
    const S = this.S,
      A = this.app,
      pr = (q, f) => $$(q).forEach(b => b.setAttribute('aria-pressed', !!f(b)));
    pr('[data-mode]', b => b.dataset.mode === S.mode);
    pr('[data-scene]', b => b.dataset.scene === S.scene);
    pr('[data-q]', b => b.dataset.q === S.q);
    pr('[data-t]', b => S[b.dataset.t]);
    pr('[data-cam]', b => b.dataset.cam === S.cam);
    pr('[data-e]', () => S.eng !== 'off');
    pr('[data-l]', b => b.dataset.l === S.eng);
    pr('#mute', () => S.snd);
    pr('#night', () => S.night);
    $('#night').setAttribute('aria-label', { hangar: 'Hangar de noche', studio: 'Estudio oscuro', pista: 'Pista de noche' }[S.scene]);
    const all = S.mode === 'all';
    for (const b of $$('[data-cam]')) b.hidden = all !== /comp|back/.test(b.dataset.cam);
    $('#pow').classList.toggle('off', S.eng === 'off');
    document.body.classList.toggle('all', all);
    if (this.key !== S.mode) {
      this.key = S.mode;
      $('#specname').textContent = all ? 'Medidas reales' : A.lead.ac.name;
      if (all) {
        const R = [
          ['Longitud', 'L'],
          ['Envergadura', 'span'],
          ['Altura', 'H'],
        ];
        $('#spect').innerHTML =
          `<table><tr><th></th>${A.jets.map(j => `<th>${{ f22: 'F-22A', f35: 'F-35A', su57: 'Su-57' }[j.id]}</th>`).join('')}</tr>${R.map(([n, k]) => `<tr><td>${n}</td>${A.jets.map(j => `<td>${j.ac[k].toFixed(2).replace('.', ',')}</td>`).join('')}</tr>`).join('')}</table><p>En metros. En el hangar, la cuadrícula del suelo mide 1 m.</p>`;
      } else $('#spect').innerHTML = '<table>' + A.lead.ac.spec.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('') + '</table>';
    }
    this.thumbs();
    this.touch();
    const c = $('#cams [aria-pressed=true]'),
      w = $('#camw');
    if (c && w.scrollWidth > w.clientWidth) w.scrollTo({ left: c.offsetLeft - (w.clientWidth - c.offsetWidth) / 2, behavior: 'smooth' });
  }
  /** Pasa al sombreador el rectángulo, radio y opacidad de cada panel. Devuelve true si algo ha cambiado. */
  glass(u, scale) {
    if (!this.P) return false;
    u.uCs.value = scale;
    if (!this.warm) return false;
    const end = performance.now() > this.warm,
      cl = document.body.classList.contains('clean');
    let still = true;
    const on = document.body.classList.contains('on'),
      G = u.uGr.value,
      A = u.uGa.value;
    this.P.forEach((p, i) => {
      const r = p.e.getBoundingClientRect(),
        a = on && r.width ? +getComputedStyle(p.e).opacity : 0;
      if (r.width) {
        G[i].set(r.left + r.width / 2, r.top + r.height / 2, r.width / 2, r.height / 2);
        p.r = parseFloat(getComputedStyle(p.e).borderTopLeftRadius) || 0;
      }
      {
        const want =
          !on || !r.width || document.body.classList.contains('film') || (p.e.id === 'pow' && this.S.eng === 'off') || (cl && p.e.id !== 'hide')
            ? 0
            : p.e.id === 'hide' && cl
              ? 0.8
              : 1;
        if (Math.abs(a - want) > 0.01 && !(a === 0 && getComputedStyle(p.e).visibility === 'hidden')) still = false;
      }
      A[i].set(clamp(p.r || 0, 0, Math.min(r.width, r.height) / 2 || 1), a);
    });
    if (end && still) this.warm = 0;
    return true;
  }
}
