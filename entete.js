// En-tête présent d'office sur chaque appareil. Ce qui est changé dans les réglages le remplace.
import { reglage } from './db.js';
const LOGO = { fichier: 'logo-cabinet.jpg', l: 837, h: 748 };
const COORDONNEES = 'Cabinet de kinésithérapie\n48 avenue Jacques Douzans\n31600 MURET\n05 67 08 16 60';
export async function lireLogo() {
  const choisi = await reglage('logo', null);
  if (choisi !== null) return choisi || null; // false : logo retiré à la main
  const r = await fetch(LOGO.fichier).catch(() => null);
  return r?.ok ? { octets: await r.arrayBuffer(), l: LOGO.l, h: LOGO.h } : null;
}
export async function lireCabinet() {
  const c = await reglage('cabinet', {});
  return { nom: c.nom || '', coordonnees: c.coordonnees || COORDONNEES };
}
