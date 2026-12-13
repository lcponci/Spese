// Memoria del dispositivo (IndexedDB): un semplice archivio chiave → valore.
// Si usa IndexedDB e non localStorage perché localStorage è piccolo (5 MB) e condiviso con UniOne (stesso sito).

const NOME = 'spiccioli', ARCHIVIO = 'kv';
let db = null;

function apri() {
  if (db) return Promise.resolve(db);
  return new Promise((ok, ko) => {
    const r = indexedDB.open(NOME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(ARCHIVIO);
    r.onsuccess = () => { db = r.result; db.onversionchange = () => { db.close(); db = null; }; ok(db); };
    r.onerror = () => ko(r.error);
  });
}

export async function leggi(chiave, predefinito = null) {
  try {
    const d = await apri();
    return await new Promise((ok, ko) => {
      const r = d.transaction(ARCHIVIO, 'readonly').objectStore(ARCHIVIO).get(chiave);
      r.onsuccess = () => ok(r.result ?? predefinito);
      r.onerror = () => ko(r.error);
    });
  } catch { return predefinito; }
}

export async function scrivi(chiave, valore) {
  try {
    const d = await apri();
    await new Promise((ok, ko) => {
      const t = d.transaction(ARCHIVIO, 'readwrite');
      if (valore == null) t.objectStore(ARCHIVIO).delete(chiave); else t.objectStore(ARCHIVIO).put(valore, chiave);
      t.oncomplete = () => ok();
      t.onerror = () => ko(t.error);
    });
    return true;
  } catch (e) { console.warn('Memoria del dispositivo non disponibile', e); return false; }
}
