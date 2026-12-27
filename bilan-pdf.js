// PDF écrit directement ici, sans bibliothèque ni service extérieur : texte sélectionnable, format A4.
import { NORMAL, GRAS } from './largeurs.js';
import { A_CLASSER } from './trame.js';
const L = 595.28, H = 841.89, M = 56, BAS = 64;
const CP = { '€': 128, '‚': 130, 'ƒ': 131, '„': 132, '…': 133, '†': 134, '‡': 135, 'ˆ': 136, '‰': 137, 'Š': 138, '‹': 139, 'Œ': 140, 'Ž': 142, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151, '˜': 152, '™': 153, 'š': 154, '›': 155, 'œ': 156, 'ž': 158, 'Ÿ': 159 };
const EQUIV = { '≥': '>=', '≤': '<=', '→': '->', '←': '<-', '≠': '!=', '≈': '~', '−': '-', '‑': '-', '\u202f': '\u00a0', '\u2009': '\u00a0', '\t': '  ', '′': "'", '″': '"', '⁄': '/', '\u200b': '', '\ufeff': '' };
const code = c => CP[c] || (c.charCodeAt(0) >= 32 && c.charCodeAt(0) < 127 || c.charCodeAt(0) > 159 && c.charCodeAt(0) < 256 ? c.charCodeAt(0) : 0);
// Un caractère impossible à imprimer devient « ? » et est signalé : il ne disparaît pas en silence.
function octets(t, perdus) {
  const o = [];
  for (const c of t.normalize('NFC')) for (const d of EQUIV[c] ?? c) { const n = d.length === 1 ? code(d) : 0; if (!n) perdus?.add(d); o.push(n || 63); }
  return o;
}
const largeur = (o, taille, gras) => o.reduce((s, c) => s + (gras ? GRAS : NORMAL)[c - 32], 0) * taille / 1000;

function lignes(texte, taille, gras, max, perdus) {
  const sortie = [];
  for (const para of texte.replace(/\r/g, '').replace(/ (?=[:;!?»%])/g, '\u00a0').split('\n')) {
    let l = [];
    for (const mot of para.split(/ +/).filter(Boolean)) {
      let m = octets(mot, perdus);
      const essai = l.length ? [...l, 32, ...m] : m;
      if (largeur(essai, taille, gras) <= max) { l = essai; continue; }
      if (l.length) sortie.push(l);
      while (largeur(m, taille, gras) > max) { let n = m.length; while (n > 1 && largeur(m.slice(0, n), taille, gras) > max) n--; sortie.push(m.slice(0, n)); m = m.slice(n); }
      l = m;
    }
    sortie.push(l);
  }
  return sortie;
}
const hexa = o => '<' + o.map(c => c.toString(16).padStart(2, '0')).join('') + '>';
const n2 = x => +x.toFixed(2);

/* La dictée d'origine n'y figure pas : elle reste dans l'application. cabinet : { nom, coordonnees, logo: { octets (JPEG), l, h } } */
export function creerPDF(b, cabinet = {}) {
  const pages = [], perdus = new Set();
  let ops, y;
  const page = () => { ops = []; pages.push(ops); y = H - M; };
  const place = h => { if (y - h < BAS) page(); };
  const ecrire = (o, x, yy, taille, gras, couleur = '0.09 0.13 0.18') => o.length && ops.push(`${couleur} rg BT /${gras ? 'G' : 'N'} ${taille} Tf ${n2(x)} ${n2(yy)} Td ${hexa(o)} Tj ET`);
  const bloc = (t, taille, gras, { inter = 1.4, couleur, x = M, droite } = {}) => { for (const l of lignes(t, taille, gras, L - M - x, perdus)) { place(taille * inter); y -= taille * inter; ecrire(l, droite ? L - M - largeur(l, taille, gras) : x, y, taille, gras, couleur); } };
  const titre = t => { place(70); y -= 14; bloc(t, 12, true, { couleur: '0.15 0.27 0.44' }); y -= 2; };
  const jour = b.date.split('-').reverse().join('/');
  page();
  const { logo } = cabinet, haut = y;
  let x = M, bas = y;
  if (logo) { // 170 x 100 points au plus, proportions gardées
    const e = Math.min(170 / logo.l, 100 / logo.h), l = logo.l * e, h = logo.h * e;
    bas = haut - h; x = M + l + 18;
    ops.push(`q ${n2(l)} 0 0 ${n2(h)} ${M} ${n2(bas)} cm /Logo Do Q`);
  }
  if (cabinet.nom) bloc(cabinet.nom, 11, true, { x, droite: true });
  if (cabinet.coordonnees) bloc(cabinet.coordonnees, 9.5, false, { couleur: '0.35 0.4 0.46', x, droite: true });
  y = Math.min(y, bas);
  if (y < haut) y -= 16;
  bloc('Bilan-diagnostic kinésithérapique', 18, true, { inter: 1.3 });
  y -= 4;
  bloc(`Patient : ${b.patient || 'non renseigné'}`, 11, false);
  bloc(`Date du bilan : ${jour}`, 11, false);
  y -= 8; ops.push(`0.75 0.79 0.84 RG 0.8 w ${M} ${n2(y)} m ${L - M} ${n2(y)} l S`);
  const texte = r => (b.textes[r.id] || '').trim();
  for (const r of b.trame.filter(texte)) { titre(r.titre); bloc(texte(r), 10.5, false); }
  const reste = (b.textes[A_CLASSER] || '').trim();
  if (reste) { titre('Non classé'); bloc(reste, 10.5, false); }
  const vides = b.trame.filter(r => !texte(r)).map(r => r.titre).join(', ');
  if (vides) { y -= 16; bloc(`Non renseigné : ${vides}.`, 9.5, false, { couleur: '0.35 0.4 0.46' }); }
  pages.forEach((p, i) => {
    ops = p;
    const g = octets(`Page ${i + 1} sur ${pages.length}`), x = L - M - largeur(g, 8.5);
    let nom = lignes(`${b.patient || 'Patient non renseigné'} - ${jour}`, 8.5, false, x - M - 12, perdus)[0];
    ecrire(nom, M, 36, 8.5, false, '0.35 0.4 0.46'); ecrire(g, x, 36, 8.5, false, '0.35 0.4 0.46');
  });

  const objets = ['<</Type/Catalog/Pages 2 0 R/Lang(fr-FR)/ViewerPreferences<</DisplayDocTitle true>>>>',
    `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${6 + 2 * i} 0 R`).join(' ')}]>>`,
    ...['Helvetica', 'Helvetica-Bold'].map(f => `<</Type/Font/Subtype/Type1/BaseFont/${f}/Encoding/WinAnsiEncoding>>`),
    `<</Title${hexa(octets('Bilan kinésithérapique'))}>>`];
  pages.forEach((p, i) => { const s = p.join('\n'); objets.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${L} ${H}]/Resources<</Font<</N 3 0 R/G 4 0 R>>${logo && !i ? `/XObject<</Logo ${6 + 2 * pages.length} 0 R>>` : ''}>>/Contents ${7 + 2 * i} 0 R>>`, `<</Length ${s.length}>>\nstream\n${s}\nendstream`); });
  if (logo) {
    const o = new Uint8Array(logo.octets); let s = '';
    for (let i = 0; i < o.length; i += 8192) s += String.fromCharCode(...o.subarray(i, i + 8192));
    objets.push(`<</Type/XObject/Subtype/Image/Width ${logo.l}/Height ${logo.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${s.length}>>\nstream\n${s}\nendstream`);
  }
  let pdf = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'; const pos = [];
  objets.forEach((o, i) => { pos.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objets.length + 1}\n0000000000 65535 f \n${pos.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${objets.length + 1}/Root 1 0 R/Info 5 0 R>>\nstartxref\n${xref}\n%%EOF\n`;
  return { octets: Uint8Array.from(pdf, c => c.charCodeAt(0)), pages: pages.length, perdus: [...perdus] };
}
export const nomFichier = b => `Bilan_${b.date}_${(b.patient || 'patient').normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'patient'}.pdf`;
