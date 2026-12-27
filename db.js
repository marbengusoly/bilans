// Tout reste dans cet appareil. Nom de base propre : l'adresse d'installation est partagée avec d'autres applications.
// bilans : { id, patient, date, source, range, derniere, textes, trame, cree, modifie, pdf } ; reglages : { id, valeur }
let base;
export const ouvrir = (nom = 'bilans-kine') => new Promise((ok, ko) => {
  const r = indexedDB.open(nom, 1);
  r.onupgradeneeded = () => ['bilans', 'reglages'].forEach(m => r.result.createObjectStore(m, { keyPath: 'id' }));
  r.onsuccess = () => { base = r.result; base.onversionchange = () => base.close(); ok(); };
  r.onerror = () => ko(r.error);
});
const lire = (m, f) => new Promise((ok, ko) => { const r = f(base.transaction(m).objectStore(m)); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
const agir = (m, f) => new Promise((ok, ko) => { const t = base.transaction(m, 'readwrite'); t.oncomplete = () => ok(); t.onabort = () => ko(t.error || new Error('L’enregistrement a échoué.')); f(t.objectStore(m)); });
export const tous = () => lire('bilans', s => s.getAll());
export const un = id => lire('bilans', s => s.get(id));
export const garder = b => agir('bilans', s => s.put(b));
export const effacer = id => agir('bilans', s => s.delete(id));
export const reglage = async (id, defaut) => (await lire('reglages', s => s.get(id)))?.valeur ?? defaut;
export const regler = (id, valeur) => agir('reglages', s => s.put({ id, valeur }));
