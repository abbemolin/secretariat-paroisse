// node tests/test-vue-ensemble.js — vue d'ensemble des catéchumènes et des confirmands : la liste des dossiers donne
// le parrain, l'accompagnateur et l'inscription à la retraite ; une case cochée depuis le tableau n'écrit que cette case.
process.env.TZ = 'Europe/Paris';
const { SS, props } = require('./mocks.js');
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.join(__dirname, '..', 'backend');
vm.runInThisContext(fs.readdirSync(dir).filter((f) => f.endsWith('.gs')).map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n') +
  ';globalThis.__t={doPost,FEUILLES,hacher_,ecrireLigne_,feuillesRetraites_,retraitesDesDossiers_,oublierLignes_};');
const T = globalThis.__t;
let ok = 0, ko = 0; const verif = (c, m) => { if (c) ok++; else { ko++; console.log('ÉCHEC :', m); } };
const post = (action, payload, token) => JSON.parse(T.doPost({ postData: { contents: JSON.stringify({ action, payload, token }) } }).t);
Object.keys(T.FEUILLES).forEach((x) => SS.insertSheet(x).appendRow(T.FEUILLES[x]));
T.ecrireLigne_('Utilisateurs', { id: 'cure', identifiant: 'cure1', nom: 'abbé Test', role: 'cure', sel: 's', hash: T.hacher_('motdepasse', 's'), actif: 'true', acces: '' });
props.CHARTES_EQUIPE = JSON.stringify({ cure: new Date().toISOString() });
const C = post('auth.login', { identifiant: 'cure1', motdepasse: 'motdepasse' }).data.token;
const dossier = (id, type, infos, etapes, documents) => T.ecrireLigne_('Dossiers', { id, type, etat: 'ouvert', nom: infos.prenoms + ' ' + infos.nom.toUpperCase(), email: infos.email || '', telephone: '', cree_le: '2026-10-01T10:00:00Z', maj_le: '2026-10-01T10:00:00Z',
  donnees: JSON.stringify({ infos, etapes: etapes || {}, documents: documents || {} }) });
dossier('c1', 'catechumene', { prenoms: 'Sarah', nom: 'Kessler', annee_sacrements: '2027', accompagnateurs: 'Claire Martin', parrain_marraine: 'Anne Weber', email: 's@example.fr' }, { accueil: { fait: true }, entree: { fait: true } }, { acte_naissance: { recu: true } });
dossier('c2', 'catechumene', { prenoms: 'Hugo', nom: 'Bernard', annee_sacrements: '2027' });
dossier('f1', 'confirmand', { prenoms: 'Léa', nom: 'Fischer', annee_sacrements: '2027', parrain_marraine: 'Paul Fischer' }, { accueil: { fait: true } });
dossier('f2', 'confirmand', { prenoms: 'Lucas', nom: 'Jung', annee_sacrements: '2027' });
dossier('b1', 'bapteme', { enfant_prenoms: 'Jean', enfant_nom: 'Muller', prenoms: 'Jean', nom: 'Muller' });

// ─── Sans aucune retraite : la liste fonctionne, sans inscription ───
let liste = post('dossiers.liste', {}, C);
const de = (id) => liste.data.find((d) => d.id === id);
verif(liste.ok && liste.data.length === 5, 'liste des dossiers lue');
verif(de('c1').liste.accompagnateur === 'Claire Martin' && de('c1').liste.parrain === 'Anne Weber', 'catéchumène : accompagnateur et parrain dans la liste');
verif(de('f1').liste && de('f1').liste.parrain === 'Paul Fischer' && de('f2').liste.parrain === '', 'confirmand : parrain dans la liste');
verif(de('b1').liste === undefined, 'autres dossiers : rien de plus');
verif(liste.data.every((d) => d.retraite === undefined) && Object.keys(T.retraitesDesDossiers_()).length === 0, 'aucune retraite : aucune inscription');

// ─── Retraites et inscriptions ───
T.feuillesRetraites_();
T.ecrireLigne_('Retraites', { id: 'r1', annee: '2025-2026', type: 'confirmation_adultes', date_debut: '2026-03-07' });
T.ecrireLigne_('Retraites', { id: 'r2', annee: '2026-2027', type: 'confirmation_adultes', date_debut: '2027-03-06' });
const inscription = (id, retraite_id, statut, ids) => T.ecrireLigne_('RetraitesInscrits', { id, retraite_id, statut, participants: JSON.stringify(ids.map((x) => ({ prenoms: 'x', nom: 'y', dossier_id: x }))) });
inscription('i1', 'r2', 'inscrit', ['c1']);
inscription('i2', 'r2', 'annule', ['c2']);
inscription('i3', 'r1', 'inscrit', ['f1']);
inscription('i4', 'r2', 'inscrit', ['f1', '']);
inscription('i5', 'rX', 'inscrit', ['f2']);   // retraite supprimée
T.oublierLignes_();
liste = post('dossiers.liste', {}, C);
verif(de('c1').retraite && de('c1').retraite.id === 'r2' && de('c1').retraite.date === '2027-03-06', 'catéchumène inscrit : retraite et date');
verif(de('c2').retraite === undefined, 'inscription annulée : pas inscrit');
verif(de('f1').retraite && de('f1').retraite.id === 'r2', 'deux inscriptions : la retraite la plus récente');
verif(de('f2').retraite === undefined, 'inscription à une retraite supprimée : ignorée');

// ─── Cocher une case depuis le tableau : seule cette case change ───
const m1 = post('dossiers.modifier', { id: 'c1', modifs: { etapes: { lettre: { fait: true, date: '2027-01-01T10:00:00Z', par: 'abbé Test', libelle: 'Lettre à l\'évêque' } } } }, C);
verif(m1.ok, 'étape cochée' + (m1.ok ? '' : ' — ' + m1.message));
const m2 = post('dossiers.modifier', { id: 'c1', modifs: { documents: { photo: { recu: true, date: '2027-01-01T10:00:00Z' } } } }, C);
verif(m2.ok, 'pièce cochée');
liste = post('dossiers.liste', {}, C);
verif(['accueil', 'entree', 'lettre'].every((k) => de('c1').etapes.includes(k)) && de('c1').etapes.length === 3, 'les étapes déjà faites sont gardées, la nouvelle ajoutée');
verif(['acte_naissance', 'photo'].every((k) => de('c1').documents.includes(k)) && de('c1').documents.length === 2, 'les pièces déjà reçues sont gardées, la nouvelle ajoutée');
verif(de('c1').liste.accompagnateur === 'Claire Martin' && de('c1').nom === 'Sarah KESSLER', 'le reste du dossier n\'a pas bougé');
const m3 = post('dossiers.modifier', { id: 'c1', modifs: { etapes: { lettre: null } } }, C);
liste = post('dossiers.liste', {}, C);
verif(m3.ok && !de('c1').etapes.includes('lettre') && de('c1').etapes.length === 2, 'étape décochée');
const complet = post('dossiers.lire', { id: 'c1' }, C);
verif(complet.ok && (complet.data.historique || []).some((h) => /Lettre à l'évêque/.test(h.texte)), 'l\'étape cochée est notée dans l\'historique du dossier');

console.log(`${ok} vérifications réussies, ${ko} échec(s)`);
process.exit(ko ? 1 : 0);
