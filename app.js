import * as db from './db.js';
import { TRAME, A_CLASSER, ranger, suite, ajouter } from './trame.js';
import { propositions, corriger, manques } from './lexique.js';
import { creerPDF, nomFichier } from './bilan-pdf.js';
import { preparerLogo, apercu } from './logo.js';
import { lireLogo, lireCabinet } from './entete.js';

const $ = id => document.getElementById(id);
// Tous les textes passent par des nœuds texte : rien de ce qui est dicté ne peut devenir du code.
function h(balise, props = {}, ...enfants) {
  const e = document.createElement(balise);
  for (const [k, v] of Object.entries(props)) if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e) e[k] = v; else e.setAttribute(k, v);
  e.append(...enfants.flat(Infinity).filter(n => n != null && n !== false));
  return e;
}
const jour = d => d.split('-').reverse().join('/');
const aujourdhui = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'); };
let minuterie;
function dire(t) { clearTimeout(minuterie); $('message').replaceChildren(h('p', {}, t)); minuterie = setTimeout(() => $('message').replaceChildren(), 5000); }
const tenter = f => async (...a) => { try { return await f(...a); } catch (e) { console.error(e); dire(e.message || 'Une erreur est survenue.'); } };
function dialogue(...contenu) { const d = $('dialogue'); d.replaceChildren(h('div', {}, ...contenu)); if (!d.open) d.showModal(); return d; }
const confirmer = (titre, texte, oui, danger) => new Promise(ok => {
  let r = false;
  const d = dialogue(h('h2', {}, titre), h('p', {}, texte), h('div', { className: 'actions' },
    h('button', { onclick: () => d.close() }, 'Annuler'), h('button', { className: danger ? 'danger' : 'principal', onclick: () => { r = true; d.close(); } }, oui)));
  d.addEventListener('close', () => ok(r), { once: true });
});
const aller = u => { location.hash = u; };
const retour = titre => h('header', {}, h('button', { className: 'lien', onclick: () => aller('') }, '‹ Bilans'), titre && h('h1', {}, titre));

// ---------- Liste ----------
const etat = b => !b.pdf ? 'PDF à créer' : b.pdf < b.modifie ? 'Modifié depuis le PDF' : 'PDF créé le ' + new Date(b.pdf).toLocaleDateString('fr-FR');
async function ecranListe() {
  const bilans = (await db.tous()).sort((a, b) => b.date.localeCompare(a.date) || b.cree.localeCompare(a.cree));
  const liste = h('ul', { className: 'bilans' });
  const montrer = q => liste.replaceChildren(...bilans.filter(b => b.patient.toLowerCase().includes(q.trim().toLowerCase())).map(b => h('li', {}, h('button', { onclick: () => aller('/bilan/' + b.id) },
    h('span', {}, h('strong', {}, b.patient || 'Patient sans nom'), h('small', {}, jour(b.date))), h('small', { className: 'etat' + (!b.pdf || b.pdf < b.modifie ? ' afaire' : '') }, etat(b))))));
  montrer('');
  $('vue').replaceChildren(h('header', {}, h('h1', {}, 'Bilans'), h('button', { className: 'lien', onclick: () => aller('/reglages') }, 'Réglages')),
    ...bilans.length > 6 ? [h('input', { type: 'search', placeholder: 'Chercher un patient', 'aria-label': 'Chercher un patient', oninput: e => montrer(e.target.value) })] : [],
    bilans.length ? liste : h('p', { className: 'rien' }, 'Aucun bilan pour le moment. Touchez « Nouveau bilan », puis dictez avec le micro du clavier.'),
    h('div', { className: 'barre' }, h('button', { className: 'principal', onclick: tenter(nouveau) }, 'Nouveau bilan')));
}
async function nouveau() {
  const t = new Date().toISOString();
  // La trame est copiée dans le bilan : la modifier plus tard ne change pas les bilans existants.
  const b = { id: crypto.randomUUID?.() || t + Math.random(), patient: '', date: aujourdhui(), source: '', range: '', derniere: A_CLASSER, textes: {}, trame: await db.reglage('trame', TRAME), cree: t, modifie: t, pdf: null };
  await db.garder(b); aller('/bilan/' + b.id);
}

// ---------- Bilan ----------
let enAttente = null; // enregistre tout de suite ce qui ne l'est pas encore
const vider = () => enAttente?.();
addEventListener('pagehide', vider);
document.addEventListener('visibilitychange', () => { if (document.hidden) vider(); });

function ajuster(z) { z.style.height = 'auto'; z.style.height = z.scrollHeight + 2 + 'px'; }
async function ecranBilan(id) {
  let b = await db.un(id);
  if (!b) return aller('');
  let minuteur, avant = null;
  const sauver = async () => { clearTimeout(minuteur); enAttente = null; await db.garder(b); };
  const change = n => { b = { ...b, ...n, modifie: new Date().toISOString() }; clearTimeout(minuteur); enAttente = tenter(sauver); minuteur = setTimeout(enAttente, 300); };

  const source = h('textarea', { id: 'source', value: b.source, placeholder: 'Touchez ici, puis le micro du clavier.', oninput: () => { change({ source: source.value }); etatBouton(); } });
  const bouton = h('button', { className: 'principal', onclick: tenter(async () => {
    const reste = suite(b);
    if (reste === null && !await confirmer('Tout ranger de nouveau ?', 'Le début de la dictée a changé. Les rubriques seront refaites à partir de la dictée, et les corrections faites dans les rubriques seront remplacées.', 'Tout ranger')) return;
    avant = b; change(ranger(b, reste === null)); source.value = b.source; await sauver(); rubriques(); etatBouton();
    dire('Dictée rangée. Relisez chaque rubrique.');
  }) }, 'Ranger par rubriques');
  const defaire = h('button', { hidden: true, onclick: tenter(async () => { change({ textes: avant.textes, range: avant.range, derniere: avant.derniere }); avant = null; await sauver(); rubriques(); etatBouton(); }) }, 'Annuler la dernière action');
  const etatBouton = () => { bouton.disabled = !b.source.trim() || suite(b)?.trim() === ''; defaire.hidden = !avant; };

  const droite = h('div', { className: 'rubriques' });
  const zone = r => {
    const z = h('textarea', { id: 'r-' + r.id, rows: 1, value: b.textes[r.id] || '', placeholder: 'Non renseigné', oninput: () => { avant = null; defaire.hidden = true; change({ textes: { ...b.textes, [r.id]: z.value } }); ajuster(z); }, onblur: () => corrections() });
    const vers = h('select', { 'aria-label': `Déplacer le texte de ${r.titre}`, onchange: tenter(async () => {
      const cible = vers.value, [d, f] = z.selectionStart < z.selectionEnd ? [z.selectionStart, z.selectionEnd] : [0, z.value.length], bout = z.value.slice(d, f).trim();
      if (bout) {
        avant = b;
        change({ textes: ajouter({ ...b.textes, [r.id]: (z.value.slice(0, d).trimEnd() + ' ' + z.value.slice(f).trimStart()).trim() }, [{ id: cible, texte: bout, annonce: true }]) });
        await sauver(); rubriques(); etatBouton(); dire('Texte déplacé.');
      } else { vers.value = ''; dire('Cette rubrique est vide.'); }
    }) }, h('option', { value: '' }, 'Déplacer…'), b.trame.filter(x => x.id !== r.id).map(x => h('option', { value: x.id }, x.titre)));
    return h('section', { className: r.id === A_CLASSER ? 'reste' : '' }, h('div', { className: 'tete' }, h('label', { htmlFor: z.id }, r.titre), vers), z);
  };
  const liste = h('div', { className: 'corrections' });
  function corrections() {
    const t = Object.values(b.textes).join('\n'), p = propositions(t);
    liste.replaceChildren(...manques(b.textes).map(m => h('div', { className: 'correction manque' }, m + ' Complétez-le.')), ...p.map(c => h('div', { className: 'correction' }, h('span', {}, `« ${c.lu} » : écrire « ${c.propose} » ?`), h('button', { onclick: tenter(async () => {
      avant = b; change({ textes: Object.fromEntries(Object.entries(b.textes).map(([k, t]) => [k, corriger(t, c)])) }); await sauver(); rubriques(); etatBouton();
    }) }, 'Corriger'))));
  }
  function rubriques() {
    const reste = (b.textes[A_CLASSER] || '').trim() && { id: A_CLASSER, titre: 'À classer' };
    droite.replaceChildren(h('h2', {}, 'Bilan'), liste, ...[reste, ...b.trame].filter(Boolean).map(zone));
    droite.querySelectorAll('textarea').forEach(ajuster); corrections();
  }
  const patient = h('input', { type: 'text', value: b.patient, maxLength: 80, autocomplete: 'off', placeholder: 'Nom ou initiales', oninput: () => change({ patient: patient.value }) });
  const date = h('input', { type: 'date', value: b.date, onchange: () => { if (date.value) change({ date: date.value }); else date.value = b.date; } });
  $('vue').className = 'large';
  $('vue').replaceChildren(
    h('header', {}, h('button', { className: 'lien', onclick: () => aller('') }, '‹ Bilans'), h('button', { className: 'lien danger', onclick: tenter(async () => {
      if (!await confirmer('Supprimer ce bilan ?', 'Il sera effacé définitivement de cette application. Le PDF déjà enregistré dans Fichiers n’est pas touché.', 'Supprimer définitivement', true)) return;
      clearTimeout(minuteur); enAttente = null; await db.effacer(b.id); aller('');
    }) }, 'Supprimer')),
    h('div', { className: 'identite' }, h('label', {}, 'Patient', patient), h('label', {}, 'Date', date)),
    h('div', { className: 'colonnes' },
      h('div', { className: 'dictee' }, h('h2', {}, h('label', { htmlFor: 'source' }, 'Dictée')), 
        h('p', { className: 'aide' }, 'Annoncez chaque partie : « rubrique douleur », « rubrique mobilité »… Vous pouvez aussi dicter directement dans une rubrique.'),
        source, bouton, defaire),
      droite),
    h('div', { className: 'barre' }, h('button', { className: 'principal', onclick: tenter(async () => { await sauver(); await ecranPDF(b, n => { b = { ...b, ...n }; return db.garder(b); }); }) }, 'Créer le PDF')));
  rubriques(); etatBouton();
}

// ---------- PDF ----------
async function ecranPDF(b, garder) {
  const cabinet = { ...await lireCabinet(), logo: await lireLogo() };
  const vides = b.trame.filter(r => !(b.textes[r.id] || '').trim()), alertes = [];
  if (!b.patient.trim()) alertes.push('Le nom du patient est vide.');
  if (b.source.trim() && suite(b)?.trim() !== '') alertes.push('Une partie de la dictée n’est pas rangée dans les rubriques : elle ne sera pas dans le PDF.');
  if ((b.textes[A_CLASSER] || '').trim()) alertes.push('Il reste du texte à classer. Il figurera à la fin du bilan sous « Non classé ».');
  alertes.push(...manques(b.textes));
  if (vides.length) alertes.push(`${vides.length > 1 ? 'Rubriques non renseignées' : 'Rubrique non renseignée'} : ${vides.map(r => r.titre).join(', ')}.`);
  const { octets, perdus } = creerPDF(b, cabinet), fichier = new File([octets], nomFichier(b), { type: 'application/pdf' });
  if (perdus.length) alertes.push(`Caractères remplacés par « ? » dans le PDF : ${perdus.join(' ')}`);
  const relu = h('input', { type: 'checkbox', onchange: () => { creer.disabled = !relu.checked; } });
  // Le fichier est prêt d'avance : iOS exige que le menu de partage s'ouvre juste après l'appui.
  const creer = h('button', { className: 'principal', disabled: true, onclick: tenter(async () => {
    if (navigator.canShare?.({ files: [fichier] })) {
      try { await navigator.share({ files: [fichier] }); } catch (e) { if (e.name === 'AbortError') return; throw new Error('Le PDF n’a pas pu être enregistré. Recommencez.'); }
    } else { const u = URL.createObjectURL(fichier); h('a', { href: u, download: fichier.name }).click(); setTimeout(() => URL.revokeObjectURL(u), 60000); }
    await garder({ pdf: new Date().toISOString() }); d.close(); dire('PDF transmis. Vérifiez qu’il est bien dans Fichiers.');
  }) }, 'Enregistrer le PDF');
  const d = dialogue(h('h2', {}, 'Créer le PDF'), alertes.length > 0 && h('div', { className: 'alertes' }, alertes.map(a => h('p', {}, a))),
    h('label', { className: 'case' }, relu, 'J’ai relu le bilan'),
    h('p', { className: 'aide' }, 'Choisissez « Enregistrer dans Fichiers », puis « Sur mon iPad » ou « Sur mon iPhone », et non iCloud Drive.'),
    h('div', { className: 'actions' }, h('button', { onclick: () => d.close() }, 'Retour'), creer));
}

// ---------- Réglages ----------
async function ecranReglages() {
  const cabinet = await lireCabinet();
  let trame = structuredClone(await db.reglage('trame', TRAME));
  const gCab = tenter(() => db.regler('cabinet', { nom: nom.value.trim(), coordonnees: coord.value.trim() }));
  const nom = h('input', { type: 'text', value: cabinet.nom || '', onchange: gCab }), coord = h('textarea', { rows: 5, value: cabinet.coordonnees || '', onchange: gCab });
  const zoneLogo = h('div', { className: 'logo' });
  const choisir = h('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-label': 'Choisir le logo', onchange: tenter(async () => {
    const f = choisir.files[0]; choisir.value = '';
    if (f) { await db.regler('logo', await preparerLogo(f)); await montrerLogo(); dire('Logo enregistré.'); }
  }) });
  const montrerLogo = async () => {
    const logo = await lireLogo();
    zoneLogo.replaceChildren(...logo ? [await apercu(logo)] : [], h('div', { className: 'ligne' }, h('button', { onclick: () => choisir.click() }, logo ? 'Changer le logo' : 'Ajouter mon logo'),
      logo && h('button', { className: 'danger', onclick: tenter(async () => { await db.regler('logo', false); await montrerLogo(); }) }, 'Retirer le logo')));
  };
  await montrerLogo();
  const liste = h('ul', { className: 'trame' });
  const gTrame = () => db.regler('trame', trame);
  const montrer = () => liste.replaceChildren(...trame.map((r, i) => {
    const t = h('input', { type: 'text', value: r.titre, maxLength: 60, onchange: tenter(async () => { if (!t.value.trim()) { t.value = r.titre; return; } r.titre = t.value.trim(); await gTrame(); }) });
    const m = h('input', { type: 'text', value: r.mots.join(', '), autocapitalize: 'none', onchange: tenter(async () => { r.mots = m.value.split(',').map(x => x.trim()).filter(Boolean); await gTrame(); }) });
    return h('li', {}, h('label', {}, 'Rubrique', t), h('label', {}, 'Autres mots qui l’annoncent', m), h('div', { className: 'ligne' },
      h('button', { disabled: !i, 'aria-label': `Monter ${r.titre}`, onclick: tenter(async () => { [trame[i - 1], trame[i]] = [trame[i], trame[i - 1]]; await gTrame(); montrer(); }) }, 'Monter'),
      h('button', { disabled: trame.length < 2, className: 'danger', 'aria-label': `Retirer ${r.titre}`, onclick: tenter(async () => { trame.splice(i, 1); await gTrame(); montrer(); }) }, 'Retirer')));
  }));
  montrer();
  $('vue').replaceChildren(retour('Réglages'),
    h('h2', {}, 'En-tête du PDF'), zoneLogo, choisir, h('label', {}, 'Votre nom et votre titre', nom), h('label', {}, 'Cabinet, adresse, téléphone, numéro RPPS (une ligne par information)', coord),
    h('h2', {}, 'Protéger les données'), h('ul', { className: 'points' }, [
      'Dictez en mode avion, Wi-Fi coupé : votre voix ne peut pas quitter l’appareil.',
      'Dans Réglages > Général > Clavier, vérifiez que la dictée est traitée sur l’appareil.',
      'La sauvegarde iCloud de l’appareil peut copier les bilans hors de l’appareil. Désactivez-la si vous ne le souhaitez pas.',
      'Supprimer l’application efface les bilans. Copiez régulièrement les PDF sur un support chiffré ou dans votre logiciel métier.'].map(t => h('li', {}, t))),
    h('h2', {}, 'Trame du bilan'), h('p', { className: 'aide' }, 'Les changements s’appliquent aux prochains bilans.'), liste,
    h('div', { className: 'ligne' }, h('button', { onclick: tenter(async () => { trame.push({ id: 'p' + Date.now(), titre: 'Nouvelle rubrique', mots: [] }); await gTrame(); montrer(); liste.lastChild.querySelector('input').select(); }) }, 'Ajouter une rubrique'),
      h('button', { className: 'danger', onclick: tenter(async () => { if (await confirmer('Revenir à la trame de départ ?', 'Vos modifications de la trame seront perdues. Les bilans existants ne changent pas.', 'Revenir')) { trame = structuredClone(TRAME); await gTrame(); montrer(); } }) }, 'Trame de départ')));
}

const afficher = tenter(async () => {
  await vider(); if ($('dialogue').open) $('dialogue').close();
  $('vue').className = ''; scrollTo(0, 0);
  const u = location.hash.slice(1), m = /^\/bilan\/(.+)$/.exec(u);
  await (m ? ecranBilan(m[1]) : u === '/reglages' ? ecranReglages() : ecranListe());
});
addEventListener('hashchange', afficher);
tenter(async () => { await db.ouvrir(); await afficher(); navigator.storage?.persist?.(); })();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(e => console.warn('Hors connexion indisponible', e));
