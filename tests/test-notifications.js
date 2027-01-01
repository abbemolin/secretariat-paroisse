// node tests/test-notifications.js — notifications de l'appli : liste, lecture, suppression (une, plusieurs, toutes), chacun les siennes (services simulés)
process.env.TZ = 'Europe/Paris';
const { SS, props } = require('./mocks.js');
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.join(__dirname, '..', 'backend');
vm.runInThisContext(fs.readdirSync(dir).filter((f) => f.endsWith('.gs')).map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n') +
  ';globalThis.__t={doPost,FEUILLES,hacher_,ecrireLigne_,lignes_,notifier_,oublierLignes_};');
const T = globalThis.__t;
let ok = 0, ko = 0; const verif = (c, m) => { if (c) ok++; else { ko++; console.log('ÉCHEC :', m); } };
const post = (action, payload, token) => JSON.parse(T.doPost({ postData: { contents: JSON.stringify({ action, payload, token }) } }).t);
Object.keys(T.FEUILLES).forEach((x) => SS.insertSheet(x).appendRow(T.FEUILLES[x]));
[['cure', 'cure'], ['sec', 'secretaire']].forEach(([id, role]) =>
  T.ecrireLigne_('Utilisateurs', { id, identifiant: id + '1', nom: id, role, sel: 's', hash: T.hacher_('motdepasse', 's'), actif: 'true', acces: JSON.stringify({ dossiers: {}, reglages: [], signer: false }) }));
props.CHARTES_EQUIPE = JSON.stringify({ cure: new Date().toISOString(), sec: new Date().toISOString() });
const tok = (x) => post('auth.login', { identifiant: x + '1', motdepasse: 'motdepasse' }).data.token;
const C = tok('cure'), S = tok('sec');
const liste = (t, p) => post('notifications.liste', p || { limite: 100 }, t).data;

// ─── Création et liste ───
for (let i = 1; i <= 5; i++) T.notifier_('cure', 'Pièce reçue : acte ' + i, 'Famille ' + i + '\nsuite du texte', '#/dossiers/d' + i);
T.notifier_('sec', 'Mail attribué par cure', 'Réservation de la salle', '#/courrier?fil=t1');
T.notifier_('sec', 'Paiement en ligne reçu', 'Retraite : 40 €', '#/retraites/r1');
verif(liste(C).length === 5 && liste(S).length === 2, 'chacun ne voit que ses notifications');
verif(liste(C).every((n) => !n.lu && n.id && n.titre && n.lien) && /\n/.test(liste(C)[0].texte), 'texte entier, lien et état « non lue »');
verif(liste(C, { nonLues: true, limite: 2 }).length === 2, 'limite respectée');

// ─── Lecture ───
const c = liste(C);
verif(post('notifications.lues', { ids: [c[0].id] }, C).ok && liste(C, { nonLues: true }).length === 4, 'une notification marquée lue');
verif(post('notifications.lues', {}, C).ok && liste(C, { nonLues: true }).length === 0 && liste(S, { nonLues: true }).length === 2, 'tout marquer lu : seulement les siennes');

// ─── Suppression ───
verif(post('notifications.supprimer', {}, C).code === 'INVALIDE' && post('notifications.supprimer', { ids: [] }, C).code === 'INVALIDE' && liste(C).length === 5, 'sans identifiant ni « toutes » : rien n\'est supprimé');
verif(post('notifications.supprimer', { ids: [c[1].id] }, C).data === 1 && liste(C).length === 4 && !liste(C).some((n) => n.id === c[1].id), 'une notification supprimée');
verif(post('notifications.supprimer', { ids: [c[1].id, 'inconnu'] }, C).data === 0 && liste(C).length === 4, 'déjà supprimée ou inconnue : sans effet');
const s = liste(S);
verif(post('notifications.supprimer', { ids: [s[0].id] }, C).data === 0 && liste(S).length === 2, 'on ne supprime pas la notification d\'un autre');
verif(post('notifications.supprimer', { ids: [c[2].id, c[3].id] }, C).data === 2 && liste(C).length === 2, 'plusieurs à la fois');
verif(liste(C).every((n) => n.lu) && liste(S).every((n) => !n.lu), 'les autres lignes gardent leur état');
// Une nouvelle notification après des suppressions : bien ajoutée, lisible, supprimable
T.notifier_('cure', 'Dossier confié par sec', 'Baptême – Louise WEBER', '#/dossiers/d9');
verif(liste(C).length === 3 && liste(C, { nonLues: true }).length === 1 && liste(C)[0].titre === 'Dossier confié par sec', 'nouvelle notification après suppression : en tête et non lue');
verif(post('notifications.lues', { ids: [liste(C)[0].id] }, C).ok && liste(C, { nonLues: true }).length === 0, 'marquée lue après réécriture de la feuille');
verif(post('notifications.supprimer', { toutes: true }, C).data === 3 && liste(C).length === 0 && liste(S).length === 2, 'tout effacer : seulement les siennes');
verif(post('notifications.supprimer', { toutes: true }, C).data === 0, 'tout effacer sur une liste vide : sans erreur');
verif(post('notifications.supprimer', { toutes: true }, 'faux').ok === false, 'sans session : refusé');
// La feuille reste saine : en-têtes intacts, lignes de l'autre utilisateur entières
const f = SS.getSheetByName('Notifications').rows;
verif(String(f[0]) === String(T.FEUILLES.Notifications) && f.filter((r) => r[0] !== '' && r[0] !== undefined).length === 3, 'feuille : en-têtes et 2 lignes restantes');

console.log(`${ok} vérifications réussies, ${ko} échec(s)`);
process.exit(ko ? 1 : 0);
