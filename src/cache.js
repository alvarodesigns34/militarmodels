// Memoria entre visitas de cálculos costosos y deterministas (la oclusión de cada avión), ligada a la versión de la aplicación.
const open = () =>
  new Promise((ok, no) => {
    const q = indexedDB.open('cazas3d', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('calculos');
    q.onsuccess = () => ok(q.result);
    q.onerror = q.onblocked = () => no(q.error);
  });
const run = async (mode, f) => {
  const db = await open();
  try {
    return await new Promise((ok, no) => {
      const t = db.transaction('calculos', mode),
        q = f(t.objectStore('calculos'));
      t.oncomplete = () => ok(q.result);
      t.onabort = t.onerror = () => no(t.error);
    });
  } finally {
    db.close();
  }
};
// en navegación privada, sin espacio o con el almacén atascado se sigue sin caché
const soft = p => Promise.race([p, new Promise(r => setTimeout(r, 1500))]).catch(() => undefined);

/** Devuelve los datos guardados con esa clave por esta misma versión, o undefined. */
export const recall = async (key, version) => {
  const v = await soft(run('readonly', s => s.get(key)));
  return v?.version === version ? v.data : undefined;
};
/** Guarda (sin esperar) y sustituye a lo que hubiera de versiones anteriores. */
export const remember = (key, version, data) => void soft(run('readwrite', s => s.put({ version, data }, key)));
