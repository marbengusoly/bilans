// Mots souvent mal reconnus par la dictée. Ce sont des propositions : rien n'est corrigé sans un appui.
const L = [
  ['la[ -]?s[eèé]gue|la[ -]?seg', 'Lasègue'],
  ['(signe de |test de )(?:laser|la serre|la s[eè]che|las[eè]gne)', '$1Lasègue'],
  ['eva(\\d{1,2})', 'EVA $1'],
  ['lac man+|lach?mann|lack?man+|la[ck]que? man+', 'Lachman'],
  ['mac ?m[ue]rr?a[iy]e?|mac mur[eé]', 'McMurray'],
  ['(test de )(?:job|jobbe|jaube|jobs)', '$1Jobe'],
  ['(test de )(?:nir|nire|nier|near)', '$1Neer'],
  ['hawking|haw kins|o kins', 'Hawkins'],
  ['(test de )(?:yocom|yokoum|yokum|yocoum)', '$1Yocum'],
  ['(test de |signe de )(?:fal[eè]ne?|phal[eè]ne|fallen|falen)', '$1Phalen'],
  ['(signe de |test de )(?:tinn?el+e?|tunnel)', '$1Tinel'],
  ['rond ?berg|rom berg', 'Romberg'],
  ['tr?endel+enbou?rg', 'Trendelenburg'],
  ['(échelle d[e\'’] ?)?(?:ash worth|ach ?worth|hash ?worth)', '$1Ashworth'],
  ['time[d]? up (?:and|end|&) go|taille meuble end go', 'Timed Up and Go'],
  ['coiffes? des? rotateurs?|coiffe d[ée]s rotateurs?', 'coiffe des rotateurs'],
  ['ischio jambiers?|iskio[ -]?jambiers?|ischios jambiers?', 'ischio-jambiers'],
  ['[eé]picond[iy]l+ites?', 'épicondylite'],
  ['pso ?asse?|pso as', 'psoas'],
  ['genoux (droit|gauche)', 'genou $1'],
  ['e\\.? ?v\\.? ?a\\.?(?= (?:à|a|au|de|repos|\\d))', 'EVA'],
  ['va(?= (?:repos|au repos|à l.effort|\\d{1,2} ?(?:/|sur)))', 'EVA'],
  ['(la )cours? (à pied)', '$1course $2'],
];
const bord = '[^\\p{L}\\p{N}]';
const REGLES = L.map(([faux, juste]) => ({ re: new RegExp(`(^|${bord})(?:${faux})(?=$|${bord})`, 'giu'), faux: new RegExp(`^(?:${faux.replace(/\(\?=.*$/, '')})$`, 'iu'), juste }));
// « VA » dans « E VA » n'est pas un mot à part.
const coupe = (texte, i, lu) => /^va$/i.test(lu) && /(^|[^\p{L}])e\.? ?$/iu.test(texte.slice(0, i));
export function propositions(texte) {
  const vus = new Map();
  for (const regle of REGLES) for (const m of texte.matchAll(regle.re)) {
    const lu = m[0].slice(m[1].length), brut = lu.replace(regle.faux, regle.juste);
    const propre = lu[0] !== lu[0].toLowerCase() ? brut[0].toUpperCase() + brut.slice(1) : brut;
    if (propre !== lu && !vus.has(lu) && !coupe(texte, m.index + m[1].length, lu)) vus.set(lu, { lu, propose: propre, re: regle.re });
  }
  return [...vus.values()];
}
// Seuls les passages repérés par la même règle sont changés, avec leur contexte.
export const corriger = (texte, { lu, propose, re }) => texte.replace(re, (tout, avant, ...r) => {
  const i = r.find(x => typeof x === 'number');
  return tout.slice(avant.length) === lu && !coupe(texte, i + avant.length, lu) ? avant + propose : tout;
});
// La dictée laisse parfois tomber un mot : « test de positif », ou « test de Lachman » sans son résultat.
// Il ne peut pas être deviné, seulement signalé. Les résultats ne sont cherchés que dans la rubrique des tests.
const SANS_NOM = /(?:^|[^\p{L}])((?:tests?|signes?) (?:de|du|d['’]) ?(?:est |sont )?(?:positif|négatif)s?)(?=$|[^\p{L}])/giu;
const RESULTAT = /positi|négati|normal|douloureu|indolore|limité|impossible|irréalisable|non |pas |sans |absen|présen|laxité|\d/iu;
export function manques(textes) {
  const sortie = [...Object.values(textes).join('\n').matchAll(SANS_NOM)].map(m => `« ${m[1]} » : le nom du test manque.`);
  for (const phrase of (textes.tests || '').split(/[.!?](?=\s|$)|\n/)) {
    const debuts = [...phrase.matchAll(/(?:^|[^\p{L}])(?=(?:tests?|signes?) (?:de |du |d['’]))/giu)].map(m => m.index + m[0].length);
    debuts.forEach((d, k) => { const bout = phrase.slice(d, debuts[k + 1]).replace(/[\s,;:]+(?:et)?\s*$/u, ''); if (!RESULTAT.test(bout + ' ')) sortie.push(`« ${bout} » : le résultat manque.`); });
  }
  return [...new Set(sortie)];
}
