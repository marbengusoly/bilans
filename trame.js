// Trame du bilan et rangement du texte dicté. Les mots sont déplacés, jamais réécrits.
export const A_CLASSER = 'a-classer';
const r = (id, titre, ...mots) => ({ id, titre, mots });
export const TRAME = [
  r('motif', 'Prescription et motif', 'prescription', 'motif de consultation', 'motif'),
  r('antecedents', 'Antécédents et traitements', 'antécédents', 'antécédent', 'traitements en cours', 'traitement en cours', 'traitement médicamenteux'),
  r('histoire', 'Histoire et contexte de vie', 'histoire de la maladie', 'histoire', 'contexte de vie', 'contexte', 'mode de vie', 'anamnèse'),
  r('douleur', 'Douleur', 'douleurs'),
  r('observation', 'Observation et palpation', 'observation', 'inspection', 'palpation'),
  r('mobilite', 'Mobilité', 'mobilités', 'amplitudes articulaires', 'amplitudes', 'bilan articulaire'),
  r('force', 'Force', 'force musculaire', 'testing musculaire', 'bilan musculaire'),
  r('tests', 'Tests spécifiques', 'test spécifique', 'tests cliniques', 'tests'),
  r('fonction', 'Fonction et activités', 'bilan fonctionnel', 'fonction', 'activités de la vie quotidienne', 'activités'),
  r('diagnostic', 'Diagnostic kinésithérapique', 'diagnostic kiné', 'diagnostic'),
  r('objectifs', 'Objectifs', 'objectif'),
  r('traitement', 'Traitement proposé', 'plan de traitement', 'projet thérapeutique', 'traitement'),
  r('remarques', 'Remarques', 'remarque', 'conclusion'),
];

// Une lettre donnée reste une seule lettre : les positions sont les mêmes dans le texte d'origine.
export const plat = t => [...t.normalize('NFC')].map(c => { const b = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); return b.length === c.length ? b : c; }).join('').replace(/’/g, "'");
const lettre = c => !!c && /[\p{L}\p{N}]/u.test(c);
const sansS = t => plat(t).replace(/s\b/g, '').trim();

function annonces(trame) {
  return trame.flatMap(x => [x.titre, ...x.mots].map(m => ({ id: x.id, mot: plat(m).trim(), titre: sansS(m) === sansS(x.titre), dansTitre: ` ${sansS(x.titre)} `.includes(` ${sansS(m)} `) })))
    .filter(a => a.mot).sort((a, b) => b.mot.length - a.mot.length);
}
const chercher = (liste, p, i) => liste.find(a => p.startsWith(a.mot, i) && !lettre(p[i + a.mot.length])
  && !/^est de /.test(p.slice(i + a.mot.length, i + a.mot.length + 12).trimStart()));
const debutPhrase = (p, i) => {
  let j = i - 1;
  while (j >= 0 && /\s/.test(p[j])) { if (p[j] === '\n') return true; j--; }
  return j < 0 || (j < i - 1 && /[.!?…]/.test(p[j]));
};
const majuscule = t => t.replace(/^\s*\p{L}/u, c => c.toUpperCase());

/* Découpe texte à partir de « depuis ». Une rubrique est annoncée :
   - par son nom en début de phrase ; - par « rubrique » + son nom, n'importe où.
   Renvoie [{ id, texte, annonce }] dans l'ordre dicté. */
export function decouper(texte, trame, depuis = 0, courante = A_CLASSER) {
  const t = texte.normalize('NFC'), p = plat(t), liste = annonces(trame), morceaux = [];
  let id = courante, debut = depuis, annonce = false;
  const fermer = fin => { let m = t.slice(debut, fin); if (fin < t.length) m = m.replace(/\s*[,;]\s*$/, '.'); /* virgule dictée avant l'annonce suivante */ if (m.trim()) morceaux.push({ id, texte: annonce ? majuscule(m.trimStart()) : m, annonce }); };
  for (let i = depuis; i < p.length; i++) {
    if (!lettre(p[i]) || lettre(p[i - 1])) continue;
    let mot = i, dit = false;
    const m = /^rubriques? *:? */.exec(p.slice(i, i + 20));
    if (m && chercher(liste, p, i + m[0].length)) { mot = i + m[0].length; dit = true; }
    else if (!debutPhrase(p, i)) continue;
    const a = chercher(liste, p, mot);
    if (!a) continue;
    fermer(i);
    const fin = mot + a.mot.length, sep = /^[ \u00a0]*(?:[:.]|\n)\s*/.exec(p.slice(fin)) || (dit && /^\s*,?\s*/.exec(p.slice(fin)));
    // Après « rubrique », le nom est retiré s'il figure dans le titre. Sinon, seulement s'il répète exactement le titre :
    // « Palpation : » en début de phrase reste écrit sous « Observation et palpation ».
    debut = (a.titre || (dit && a.dansTitre)) && sep ? fin + sep[0].length : mot;
    id = a.id; annonce = true;
    i = fin - 1;
  }
  fermer(t.length);
  return { morceaux, derniere: id };
}

export function ajouter(textes, morceaux) {
  const n = { ...textes };
  for (const m of morceaux) {
    const a = n[m.id] || '';
    const joint = m.annonce ? '\n' : /^\s/.test(m.texte) || !/[.!?…]$/.test(a) ? '' : ' ';
    n[m.id] = (a.trim() ? a.trimEnd() + joint + m.texte : m.texte.trimStart()).trimEnd();
  }
  return n;
}
/* bilan : { source, range (texte déjà rangé), derniere, textes }.
   Seule la suite de la dictée est rangée ; les corrections déjà faites dans les rubriques sont gardées. */
export const suite = b => { const s = b.source.normalize('NFC'), f = b.range || ''; return s.startsWith(f) ? s.slice(f.length) : null; };
export function ranger(b, toutRefaire = false) {
  const source = b.source.normalize('NFC');
  const depuis = toutRefaire ? 0 : (b.range || '').length;
  const { morceaux, derniere } = decouper(source, b.trame, depuis, toutRefaire ? A_CLASSER : b.derniere || A_CLASSER);
  return { ...b, source, textes: ajouter(toutRefaire ? {} : b.textes, morceaux), range: source.trimEnd(), derniere };
}
