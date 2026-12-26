// Estado inicial, niveles de calidad y ambientes. Todo lo que define el aspecto de cada escenario está aquí.
export const IDS = ['f22', 'f35', 'su57'];
export const NAMES = { f22: 'F-22A Raptor', f35: 'F-35A Lightning II', su57: 'Su-57 Felon' };
/** Posición [x, z] de cada avión en la comparativa. */
export const SLOT = { f22: [-3, 0], f35: [4, 13], su57: [4, -15] };

export const QUALITY = {
  ultra: { tex: 2048, aniso: true, msaa: 4, shadow: 4096, refl: true, bloom: 6, acc: 48 },
  eq: { tex: 2048, aniso: true, msaa: 2, shadow: 2048, refl: true, bloom: 5, acc: 24 },
};

/**
 * Ambientes: [día, noche] por escenario.
 * env: intensidad del entorno · sun/col/dir/soft: luz principal y su radio aparente · rim, rimCol, rimDir: contraluz · ex: exposición · bl: resplandor
 * con: contraste · vig: viñeta · sat: saturación · gl/rough: brillo y rugosidad de las cúpulas · tint: tono de la pintura por avión
 */
const base = { sat: 1.08, rimCol: [0.84, 0.92, 1], rimDir: [-9, 7, 26], tint: { f22: 1, f35: 1, su57: 1 } };
export const LOOK = {
  hangar: [
    {
      ...base,
      env: 0.92,
      sun: 2.0,
      col: [1, 0.97, 0.92],
      dir: [-0.18, 1, 0.3],
      soft: 0.16,
      rim: 0.4,
      ex: 0.94,
      bl: 0.13,
      con: 0.3,
      vig: 0.36,
      gl: 0.12,
      rough: 0.16,
      tint: { f22: 0.8, f35: 0.86, su57: 0.95 },
    },
    {
      ...base,
      env: 1.0,
      sun: 2.9,
      col: [1, 0.93, 0.82],
      dir: [-0.1, 1, 0.14],
      soft: 0.14,
      rim: 0.55,
      rimCol: [0.6, 0.78, 1],
      ex: 1.12,
      bl: 0.2,
      con: 0.34,
      vig: 0.5,
      gl: 0.3,
      rough: 0.1,
      tint: { f22: 0.85, f35: 0.9, su57: 0.97 },
    },
  ],
  studio: [
    {
      ...base,
      env: 0.84,
      sun: 2.0,
      col: [1, 0.98, 0.95],
      dir: [-0.1, 1, 0.17],
      soft: 0.15,
      rim: 0.8,
      ex: 1.1,
      bl: 0.1,
      con: 0.27,
      vig: 0.3,
      gl: 0.6,
      rough: 0.04,
    },
    {
      ...base,
      env: 1.0,
      sun: 0.35,
      col: [1, 0.98, 0.95],
      dir: [-0.1, 1, -0.2],
      soft: 0.12,
      rim: 0.25,
      ex: 1.15,
      bl: 0.16,
      con: 0.3,
      vig: 0.4,
      gl: 0.8,
      rough: 0.04,
    },
  ],
  pista: [
    { ...base, env: 0.95, rim: 0, ex: 1.0, bl: 0.2, con: 0.24, vig: 0.4, sat: 1.1, gl: 1, rough: 0.05 },
    { ...base, env: 1.0, rimCol: [1, 0.96, 0.9], ex: 1.35, bl: 0.26, con: 0.26, vig: 0.42, gl: 1, rough: 0.05 },
  ],
};

/** Límites de la cámara y distancia máxima por escenario. */
export const BOUNDS = {
  hangar: { x: 40, z: 30, y0: 0.32, y1: 11.4, max: 60 },
  studio: { x: 44, z: 44, y0: 0.22, y1: 40, max: 44 },
  pista: { x: 90, z: 55, y0: 0.3, y1: 45, max: 75 },
};

export const DEFAULTS = { mode: 'all', scene: 'hangar', night: false, cam: 'comp', q: 'ultra', can: false, bays: false, eng: 'off', snd: true };

const KEY = 'cazas3d',
  KEEP = { mode: ['all', ...IDS], scene: Object.keys(LOOK), night: [true, false], q: Object.keys(QUALITY), snd: [true, false] };
/** Solo se aceptan valores conocidos: una copia antigua o dañada no puede romper el arranque. */
export function restore(store) {
  try {
    const o = JSON.parse(store.getItem(KEY)) || {};
    return Object.fromEntries(Object.entries(KEEP).flatMap(([k, ok]) => (ok.includes(o[k]) ? [[k, o[k]]] : [])));
  } catch {
    return {};
  }
}
export function persist(store, S) {
  try {
    store.setItem(KEY, JSON.stringify(Object.fromEntries(Object.keys(KEEP).map(k => [k, S[k]]))));
  } catch {
    /* navegación privada o sin espacio */
  }
}
