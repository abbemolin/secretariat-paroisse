// node tests/test-mariage-suivi.js — mariage : enregistrement champ par champ, pièce « reçue » ou « à refaire », ce qui manque,
// relance du lien des fiancés, demande du site à quatre cases (services simulés)
const { SS, props } = require('./mocks.js');
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.join(__dirname, '..', 'backend');
const fichiers = [];
const fichierDrive = (b, id) => ({ getId: () => id, getName: () => b.nom, getUrl: () => 'https://drive/' + id, getMimeType: () => b.type, getSize: () => b.getBytes().length, getBlob: () => b, isTrashed: () => false, setTrashed() {}, setSharing() {}, setName(n) { b.nom = n; } });
const dossierDrive = () => ({ getFoldersByName: () => ({ hasNext: () => false }), createFolder: () => dossierDrive(), createFile: (b) => { fichiers.push(b); return fichierDrive(b, 'f' + (fichiers.length - 1)); } });
global.DriveApp = { getFolderById: () => dossierDrive(), getFileById: (id) => fichierDrive(fichiers[Number(String(id).slice(1))], id) };
global.Utilities.base64Decode = (s) => [...Buffer.from(s, 'base64')];
global.Utilities.newBlob = (t, type, nom) => { const octets = Array.isArray(t) ? t : [...Buffer.from(String(t))]; const b = { nom, type, getBytes: () => octets, getName: () => b.nom, setName(n) { b.nom = n; return b; } }; return b; };
global.GmailApp.getThreadById = () => null;
vm.runInThisContext(fs.readdirSync(dir).filter(f => f.endsWith('.gs')).map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n') +
  ';globalThis.__t={doPost,FEUILLES,hacher_,ecrireLigne_,lignes_,oublierLignes_,trouverDossier_,feuilleDemandesSite_,FIANCES_RELANCE_JOURS,contactDossier_,personnesDesModules_};');
const T = globalThis.__t;
let ok = 0, ko = 0; const verif = (c, m) => { if (c) ok++; else { ko++; console.log('ÉCHEC :', m); } };
const post = (action, payload, token) => JSON.parse(T.doPost({ postData: { contents: JSON.stringify({ action, payload, token }) } }).t);
Object.keys(T.FEUILLES).forEach(n => SS.insertSheet(n).appendRow(T.FEUILLES[n]));
props.DOSSIER_ID = 'racine'; props.SECRET_CHEF = 'secret-de-test';
T.ecrireLigne_('Utilisateurs', { id: 'vic', identifiant: 'vic', nom: 'abbé Guillaume', role: 'vicaire', sel: 's', hash: T.hacher_('motdepasse', 's'), actif: 'true', acces: JSON.stringify({ dossiers: { mariage: 'm' }, reglages: [] }) });
T.ecrireLigne_('Utilisateurs', { id: 'lec', identifiant: 'lec', nom: 'Paul', role: 'diacre', sel: 's', hash: T.hacher_('motdepasse', 's'), actif: 'true', acces: JSON.stringify({ dossiers: { mariage: 'l' }, reglages: [] }) });
props.CHARTES_EQUIPE = JSON.stringify({ vic: new Date().toISOString(), lec: new Date().toISOString() });
const tok = (u) => post('auth.login', { identifiant: u, motdepasse: 'motdepasse' }).data.token;
const tokV = tok('vic'), tokL = tok('lec');
const brut = (id) => { T.oublierLignes_(); return T.trouverDossier_(id); };
const don = (id) => JSON.parse(brut(id).donnees);
const ecrireDon = (id, fn) => { const d = brut(id), x = JSON.parse(d.donnees); fn(x); d.donnees = JSON.stringify(x); T.ecrireLigne_('Dossiers', d); T.oublierLignes_(); };
const png = Buffer.from('image de test').toString('base64');
const fichier = (nom) => ({ nom, type: 'image/png', base64: png });

(async () => {
  let r = post('dossiers.creer', { type: 'mariage', responsable: 'vic', infos: { fiance_prenoms: 'Paul', fiance_nom: 'Martin', fiancee_prenoms: 'Marie', fiancee_nom: 'Durand' } }, tokV);
  const id = r.data.id;
  const f = post('dossiers.lienFiances', { id, envoye: true }, tokV).data.fiances.lien.split('f=')[1];

  // ─── 1. Enregistrement champ par champ ───
  const ouvert = post('dossiers.lire', { id }, tokV).data;   // le prêtre ouvre le dossier…
  post('public.fiancesEcrire', { f, infos: { fiance_profession: 'Menuisier', fiancee_religion: 'catholique' }, temoins: [{ de: 'fiance', prenoms: 'Jean', nom: 'Weber' }] });   // … pendant que les fiancés écrivent
  post('public.fiancesPiece', { f, cle: 'naissance_fiance', fichier: fichier('acte.png') });
  // l'appli envoie ce qu'il a changé (modifs) et, pour un serveur pas à jour, ses objets complets (périmés)
  r = post('dossiers.modifier', { id, modifs: { infos: { lieu_celebration: 'Saint-Louis', fiancee_nom: 'Durant' }, etapes: { rdv: { fait: true, date: new Date().toISOString(), par: 'abbé Guillaume', libelle: 'Rendez-vous' } } },
    infos: { ...ouvert.infos, lieu_celebration: 'Saint-Louis', fiancee_nom: 'Durant' }, etapes: ouvert.etapes, documents: ouvert.documents, rencontres: ouvert.rencontres }, tokV);
  let dd = don(id);
  verif(r.ok && dd.infos.lieu_celebration === 'Saint-Louis' && dd.infos.fiancee_nom === 'Durant' && dd.etapes.rdv.fait, 'ce que le prêtre a changé est enregistré');
  verif(dd.infos.fiance_profession === 'Menuisier' && dd.infos.fiancee_religion === 'catholique' && dd.infos.temoins_liste.length === 1, 'ce que les fiancés ont écrit entre-temps n\'est pas effacé');
  verif(dd.documents.naissance_fiance && dd.documents.naissance_fiance.a_verifier === true, 'la mention « à vérifier » de la pièce déposée entre-temps est gardée');
  verif(r.data.nom === 'Marie DURANT & Paul MARTIN', 'le nom du dossier suit');
  r = post('dossiers.modifier', { id, modifs: { infos: { lieu_celebration: null }, etapes: { rdv: null }, date_celebration: '2027-06-12T13:00:00.000Z', rencontres: [{ date: '2027-01-10', note: 'Première rencontre' }] } }, tokV);
  dd = don(id);
  verif(r.ok && !('lieu_celebration' in dd.infos) && !dd.etapes.rdv && r.data.date_celebration === '2027-06-12T13:00:00.000Z' && dd.rencontres.length === 1, 'champ retiré (null), étape décochée, date et rencontres');
  verif(post('dossiers.modifier', { id, modifs: { etat: 'perdu' } }, tokV).code === 'INVALIDE', 'état inconnu refusé aussi par modifs');
  r = post('dossiers.modifier', { id, infos: { ...dd.infos, fiance_profession: 'Ébéniste' } }, tokV);   // appli pas encore à jour : objets complets, comme avant
  verif(r.ok && don(id).infos.fiance_profession === 'Ébéniste', 'sans modifs : les objets complets s\'appliquent comme avant');
  const M = await import(path.join(__dirname, '..', 'app', 'src', 'modifsDossier.js'));
  const A = { infos: { a: 1, b: 'x', c: [1] }, etapes: {}, documents: { n: { recu: true } }, rencontres: [], etat: 'ouvert', responsable: 'u', date_celebration: '' };
  const B = { infos: { a: 1, b: 'y', d: 2 }, etapes: { e: { fait: true } }, documents: {}, rencontres: [], etat: 'clos', responsable: 'u', date_celebration: '' };
  const m = M.modifsDossier(A, B);
  verif(JSON.stringify(m) === JSON.stringify({ infos: { b: 'y', c: null, d: 2 }, etapes: { e: { fait: true } }, documents: { n: null }, etat: 'clos' }), 'appli : seules les différences sont calculées (' + JSON.stringify(m) + ')');
  verif(M.aucuneModif(M.modifsDossier(A, JSON.parse(JSON.stringify(A)))) && JSON.stringify(M.appliquerModifs(A, m)) === JSON.stringify({ ...B, infos: { a: 1, b: 'y', d: 2 } }), 'appli : aucune différence → rien à envoyer ; différences reportées sur un autre état');
  const serveur = { ...A, infos: { ...A.infos, z: 'fiancés' }, documents: { n: { recu: true }, p: { a_verifier: true } } };
  const fusion = M.appliquerModifs(serveur, M.modifsDossier(A, { ...A, infos: { ...A.infos, b: 'moi' } }));
  verif(fusion.infos.z === 'fiancés' && fusion.infos.b === 'moi' && fusion.documents.p.a_verifier, 'appli : la saisie en cours se reporte sur l\'état du serveur sans rien écraser');

  // ─── 2. Pièce des fiancés : « Reçu » ou « À refaire » ───
  let piece = don(id).pieces.find(p => p.fiances === 'naissance_fiance');
  verif(post('dossiers.pieceFiances', { id, piece: piece.id, decision: 'recu' }, tokL).code === 'INTERDIT', 'lecture seule : pas de décision sur une pièce');
  verif(post('dossiers.pieceFiances', { id, piece: 'inconnue', decision: 'recu' }, tokV).code === 'INTROUVABLE' && post('dossiers.pieceFiances', { id, piece: piece.id, decision: 'autre' }, tokV).code === 'INVALIDE', 'pièce inconnue ou décision inconnue refusées');
  verif(post('dossiers.pieceFiances', { id, piece: piece.id, decision: 'refaire', motif: '  ' }, tokV).code === 'INVALIDE', '« à refaire » exige un motif');
  r = post('dossiers.pieceFiances', { id, piece: piece.id, decision: 'refaire', motif: 'Il faut la copie intégrale, et non un extrait.' }, tokV);
  dd = don(id); piece = dd.pieces.find(p => p.id === piece.id);
  verif(r.ok && piece.refusee.par === 'abbé Guillaume' && !piece.a_verifier && !dd.documents.naissance_fiance, 'à refaire : la pièce reste au dossier, la mention « à vérifier » tombe');
  verif(r.data.fiances.refus.naissance_fiance.motif.includes('copie intégrale') && r.data.historique.some(h => /Pièce à refaire : Acte de naissance – fiancé/.test(h.texte)), 'le motif est gardé et l\'historique le dit');
  let v = post('public.fiances', { f });
  verif(v.data.pieces.naissance_fiance.etat === '' && v.data.pieces.naissance_fiance.refus.includes('copie intégrale') && v.data.pieces.naissance_fiance.nombre === 0, 'les fiancés voient « à refaire » et le motif dans leur lien');
  verif(v.data.manques.some(x => x.de === 'fiance' && x.quoi === 'acte de naissance'), 'une pièce refusée compte comme manquante');
  v = post('public.fiancesPiece', { f, cle: 'naissance_fiance', fichier: fichier('acte-complet.png') });
  dd = don(id);
  verif(v.data.pieces.naissance_fiance.etat === 'depose' && !v.data.pieces.naissance_fiance.refus && dd.documents.naissance_fiance.a_verifier && !v.data.manques.some(x => x.de === 'fiance' && x.quoi === 'acte de naissance'), 'pièce déposée à nouveau : le refus est levé, elle revient « à vérifier »');
  const piece2 = dd.pieces.filter(p => p.fiances === 'naissance_fiance' && !p.refusee)[0];
  r = post('dossiers.pieceFiances', { id, piece: piece2.id, decision: 'recu' }, tokV);
  dd = don(id);
  verif(r.ok && dd.documents.naissance_fiance.recu === true && dd.pieces.find(p => p.id === piece2.id).verifiee.par === 'abbé Guillaume' && post('public.fiances', { f }).data.pieces.naissance_fiance.etat === 'recu', '« Reçu » : le document est coché, les fiancés le voient');
  // pièce remplacée par les fiancés avant la vérification : refuser l'ancienne ne dit pas « à refaire » tant que la nouvelle attend
  post('public.fiancesPiece', { f, cle: 'naissance_fiancee', fichier: fichier('a1.png') });
  post('public.fiancesPiece', { f, cle: 'naissance_fiancee', fichier: fichier('a2.png') });
  const deux = don(id).pieces.filter(p => p.fiances === 'naissance_fiancee');
  post('dossiers.pieceFiances', { id, piece: deux[0].id, decision: 'refaire', motif: 'Photo floue.' }, tokV);
  v = post('public.fiances', { f });
  verif(v.data.pieces.naissance_fiancee.etat === 'depose' && !v.data.pieces.naissance_fiancee.refus && don(id).documents.naissance_fiancee.a_verifier, 'ancienne version refusée alors qu\'une nouvelle attend : rien à refaire pour les fiancés');
  // livret de famille (plusieurs pages, sans document) : une page refusée est signalée, les autres restent
  post('public.fiancesPiece', { f, cle: 'livret_famille_fiance', fichier: fichier('p1.png') });
  post('public.fiancesPiece', { f, cle: 'livret_famille_fiance', fichier: fichier('p2.png') });
  const pages = don(id).pieces.filter(p => p.fiances === 'livret_famille_fiance');
  post('dossiers.pieceFiances', { id, piece: pages[1].id, decision: 'refaire', motif: 'La page du baptême est coupée.' }, tokV);
  v = post('public.fiances', { f });
  verif(v.data.pieces.livret_famille_fiance.etat === 'depose' && v.data.pieces.livret_famille_fiance.nombre === 1 && v.data.pieces.livret_famille_fiance.refus.includes('coupée'), 'livret de famille : la page refusée est signalée, l\'autre reste déposée');
  verif(post('dossiers.pieceFiances', { id, piece: pages[0].id, decision: 'recu' }, tokV).ok && !don(id).documents.livret_famille_fiance, 'livret de famille vérifié : pas de case de document');

  // ─── 3. Ce qui manque aux fiancés ───
  v = post('public.fiances', { f });
  const de = (p) => v.data.manques.filter(x => x.de === p).map(x => x.quoi).join(' | ');
  verif(de('fiance') === 'religion | date du baptême | église et ville du baptême | confirmation (oui ou non) | première communion (oui ou non) | célibataire (oui ou non)', 'fiancé : ' + de('fiance'));
  verif(de('fiancee') === 'date du baptême | église et ville du baptême | confirmation (oui ou non) | première communion (oui ou non) | célibataire (oui ou non) | au moins un témoin', 'fiancée : ' + de('fiancee'));
  v = post('public.fiancesEcrire', { f, infos: { fiance_religion: 'catholique', fiance_bapteme_date: '1998-01-04', fiance_bapteme_eglise: 'Saint-Martin', fiance_bapteme_ville: 'Colmar', fiance_confirme: 'oui', fiance_eucharistie: 'oui', fiance_celibataire: 'oui',
    fiancee_catechumenat_date: '2026-11-29', fiancee_celibataire: 'oui' }, temoins: [{ de: 'fiance', prenoms: 'Jean', nom: 'Weber' }, { de: 'fiancee', prenoms: 'Anne', nom: 'Roy' }] });
  verif(v.ok && v.data.manques.length === 0, 'tout rempli (fiancée catéchumène : pas de baptême à renseigner) : il ne manque rien — ' + JSON.stringify(v.data.manques));
  verif(post('dossiers.lire', { id }, tokV).data.fiances.manques.length === 0, 'le dossier le voit aussi');

  // ─── 4. Relance ───
  const id2 = post('dossiers.creer', { type: 'mariage', responsable: 'vic', infos: { fiance_prenoms: 'Marc', fiance_nom: 'Adam', fiancee_prenoms: 'Zoé', fiancee_nom: 'Blum' } }, tokV).data.id;
  r = post('dossiers.lienFiances', { id: id2 }, tokV);
  const afaire = () => post('accueil.resume', {}, tokV).data.afaire.find(l => l.cle === 'fiances');
  verif(r.data.fiances.a_relancer === false && r.data.fiances.manques.length === 16 && !afaire(), 'lien créé mais pas envoyé : rien à relancer');
  r = post('dossiers.lienFiances', { id: id2, envoye: true }, tokV);
  verif(r.data.fiances.a_relancer === false && !afaire(), 'lien envoyé aujourd\'hui : pas encore à relancer');
  const ilYA = (j) => new Date(Date.now() - j * 86400000).toISOString();
  ecrireDon(id2, (x) => { x.fiances.envoye_le = ilYA(T.FIANCES_RELANCE_JOURS - 2); });
  verif(post('dossiers.lire', { id: id2 }, tokV).data.fiances.a_relancer === false, 'douze jours : pas encore');
  ecrireDon(id2, (x) => { x.fiances.envoye_le = ilYA(T.FIANCES_RELANCE_JOURS + 1); });
  r = post('dossiers.lire', { id: id2 }, tokV);
  let l = afaire();
  verif(r.data.fiances.a_relancer === true && l && l.nombre === 1 && /à relancer \(Zoé BLUM & Marc ADAM\)/.test(l.texte) && l.lien === '/dossiers/' + id2, 'deux semaines sans ouverture : ligne « à relancer » dans « À traiter »');
  r = post('dossiers.lienFiances', { id: id2, relance: true }, tokV);
  verif(!!r.data.fiances.relance_le && r.data.fiances.a_relancer === false && !afaire(), 'relance envoyée : le rappel repart pour deux semaines');
  ecrireDon(id2, (x) => { x.fiances.relance_le = ilYA(T.FIANCES_RELANCE_JOURS + 1); });
  verif(post('dossiers.lire', { id: id2 }, tokV).data.fiances.a_relancer === true, 'deux semaines après la relance, toujours incomplet : à relancer de nouveau');
  post('dossiers.verrouFiances', { id: id2, verrou: true }, tokV);
  verif(post('dossiers.lire', { id: id2 }, tokV).data.fiances.a_relancer === false && !afaire(), 'informations verrouillées : plus de relance');
  ecrireDon(id, (x) => { x.fiances.envoye_le = ilYA(40); x.fiances.derniere_visite = ilYA(1); });
  verif(post('dossiers.lire', { id }, tokV).data.fiances.a_relancer === false, 'lien ouvert et complet : rien à relancer, même ancien');
  post('dossiers.verrouFiances', { id: id2, verrou: false }, tokV);
  post('dossiers.modifier', { id: id2, modifs: { etat: 'annule' } }, tokV);
  verif(!afaire(), 'dossier annulé : pas de relance');

  // ─── 5. Demande du site : prénom et nom de chacun des fiancés ───
  T.feuilleDemandesSite_();
  const base = { formulaire: 'mariage', email: 'luc@ex.fr', telephone: '0600000000', consentement: true, date_souhaitee: 'été 2027' };
  r = post('public.demandeSite', { ...base, nom: 'Luc Roy et Jeanne Durand', concerne: 'Luc et Jeanne', fiance_prenoms: ' Luc ', fiance_nom: 'Roy', fiancee_prenoms: 'Jeanne', fiancee_nom: 'Durand' });
  T.oublierLignes_();
  let dem = T.lignes_('DemandesSite').slice(-1)[0], det = JSON.parse(dem.details);
  verif(r.ok && det.fiance_prenoms === 'Luc' && det.fiance_nom === 'Roy' && det.fiancee_prenoms === 'Jeanne' && det.fiancee_nom === 'Durand' && dem.concerne === 'Luc et Jeanne' && dem.nom === 'Luc Roy et Jeanne Durand', 'quatre cases : prénom et nom de chacun gardés dans la demande');
  r = post('formulaires.liste', {}, tokV);
  verif(r.ok && r.data.demandes.find(x => x.id === dem.id).details.fiancee_nom === 'Durand', 'l\'appli reçoit le détail pour ouvrir le dossier sans rien deviner');
  verif(post('public.demandeSite', { ...base, nom: 'X', concerne: 'Luc et Jeanne', fiance_prenoms: 'Luc', fiancee_prenoms: 'Jeanne' }).code === 'INVALIDE', 'un nom manquant : demande refusée');
  r = post('public.demandeSite', { ...base, fiance_prenoms: 'Luc', fiance_nom: 'Roy', fiancee_prenoms: 'Jeanne', fiancee_nom: 'Durand' });
  T.oublierLignes_(); dem = T.lignes_('DemandesSite').slice(-1)[0];
  verif(r.ok && dem.nom === 'Luc Roy et Jeanne Durand' && dem.concerne === 'Luc et Jeanne', 'sans « nom » ni « concerne » : ils sont composés');
  verif(post('public.demandeSite', { ...base, nom: 'Durand', concerne: 'Jeanne et Luc' }).ok, 'page du site pas encore à jour (une seule case) : encore acceptée');
  verif(post('public.demandeSite', { ...base, nom: 'Durand' }).code === 'INVALIDE', 'ni prénoms ni noms : refusée');

  // ─── 6. Mail et téléphone de chacun des fiancés ───
  const id3 = post('dossiers.creer', { type: 'mariage', responsable: 'vic', infos: { fiance_prenoms: 'Hugo', fiance_nom: 'Lang', fiancee_prenoms: 'Élise', fiancee_nom: 'Roth', fiancee_email: 'elise@ex.fr', fiancee_telephone: '06 11 22 33 44' } }, tokV).data.id;
  verif(brut(id3).email === 'elise@ex.fr' && brut(id3).telephone === '06 11 22 33 44', 'dossier ouvert avec les coordonnées de la fiancée : colonnes du dossier remplies');
  r = post('dossiers.modifier', { id: id3, modifs: { infos: { fiance_email: 'hugo@ex.fr', fiance_telephone: '07 55 44 33 22' } } }, tokV);
  verif(r.ok && r.data.email === 'hugo@ex.fr, elise@ex.fr' && brut(id3).telephone === '07 55 44 33 22, 06 11 22 33 44', 'les deux mails et les deux téléphones : ' + r.data.email);
  // dossier d'avant : un seul contact pour le couple
  ecrireDon(id2, (x) => { x.infos.email = 'Zoe.Blum@ex.fr'; x.infos.telephone = '+33 6 01 02 03 04'; });
  r = post('dossiers.modifier', { id: id2, modifs: { infos: { fiance_email: 'marc@ex.fr' } } }, tokV);
  verif(r.data.email === 'marc@ex.fr, Zoe.Blum@ex.fr' && don(id2).infos.email === 'Zoe.Blum@ex.fr', 'ancien contact du couple pas encore attribué : il reste, et les mails y partent aussi');
  r = post('dossiers.modifier', { id: id2, modifs: { infos: { fiancee_email: 'zoe.blum@ex.fr', fiancee_telephone: '06 01 02 03 04' } } }, tokV);
  dd = don(id2);
  verif(r.data.email === 'marc@ex.fr, zoe.blum@ex.fr' && !('email' in dd.infos) && !('telephone' in dd.infos) && brut(id2).telephone === '06 01 02 03 04', 'attribué à la fiancée (même adresse, même numéro) : l\'ancien contact disparaît, sans doublon');
  const c = T.contactDossier_('bapteme', { email: 'a@b.fr', telephone: '06', fiance_email: 'x@y.fr' });
  verif(c.email === 'a@b.fr' && c.telephone === '06', 'les autres types de dossiers ne changent pas');
  // les fiancés, dans leur lien
  const f3 = post('dossiers.lienFiances', { id: id3 }, tokV).data.fiances.lien.split('f=')[1];
  v = post('public.fiances', { f: f3 });
  verif(v.data.infos.fiance_email === 'hugo@ex.fr' && v.data.infos.fiancee_telephone === '06 11 22 33 44', 'le lien montre à chacun son mail et son téléphone');
  verif(post('public.fiancesEcrire', { f: f3, infos: { fiance_email: 'pas une adresse' } }).code === 'INVALIDE', 'adresse e-mail invalide refusée');
  v = post('public.fiancesEcrire', { f: f3, infos: { fiance_email: 'hugo.lang@ex.fr', fiancee_telephone: '06 99 88 77 66' } });
  verif(v.ok && brut(id3).email === 'hugo.lang@ex.fr, elise@ex.fr' && brut(id3).telephone === '07 55 44 33 22, 06 99 88 77 66' && don(id3).historique.some(h => /fiancé : e-mail/.test(h.texte) && /fiancée : téléphone/.test(h.texte)), 'les fiancés corrigent leurs coordonnées : le dossier suit');
  // carnet de contacts : chacun le sien
  const gens = T.personnesDesModules_().filter(x => x.groupes.some(g => /^Mariages/.test(g)));
  const hugo = gens.find(x => x.prenom === 'Hugo'), elise = gens.find(x => x.prenom === 'Élise');
  verif(hugo && hugo.emails[0] === 'hugo.lang@ex.fr' && elise && elise.emails[0] === 'elise@ex.fr' && elise.tels[0] === '06 99 88 77 66', 'carnet de contacts : un contact par fiancé, avec son mail et son téléphone');
  // demande du site : qui remplit
  r = post('public.demandeSite', { ...base, email: 'jeanne@ex.fr', fiance_prenoms: 'Luc', fiance_nom: 'Roy', fiancee_prenoms: 'Jeanne', fiancee_nom: 'Durand', qui: 'fiancee' });
  T.oublierLignes_();
  verif(r.ok && JSON.parse(T.lignes_('DemandesSite').slice(-1)[0].details).qui === 'fiancee', 'demande du site : « qui remplit » est gardé');
  r = post('public.demandeSite', { ...base, email: 'autre@ex.fr', fiance_prenoms: 'Luc', fiance_nom: 'Roy', fiancee_prenoms: 'Jeanne', fiancee_nom: 'Durand', qui: 'le curé' });
  T.oublierLignes_();
  verif(r.ok && !('qui' in JSON.parse(T.lignes_('DemandesSite').slice(-1)[0].details)), 'valeur inconnue pour « qui remplit » : ignorée');
  const CM = await import(path.join(__dirname, '..', 'app', 'src', 'contactMariage.js'));
  const vieux = { fiance_email: 'marc@ex.fr', email: 'Zoe@ex.fr', telephone: '06 01 02 03 04' };
  verif(CM.adressesMariage(vieux) === 'marc@ex.fr, Zoe@ex.fr' && CM.adressesMariage({ fiance_email: 'a@b.fr', fiancee_email: 'A@b.fr' }) === 'a@b.fr' && CM.adressesMariage({}) === '', 'appli : les mails partent aux deux, sans doublon');
  verif(JSON.stringify(CM.ancienContact(vieux)) === JSON.stringify({ telephone: '06 01 02 03 04', email: 'Zoe@ex.fr' }) && !CM.ancienContact({ ...vieux, fiancee_email: 'zoe@ex.fr' }).email, 'appli : ancien contact à attribuer');
  verif(JSON.stringify(CM.attribuerContact(vieux, 'email', 'fiancee')) === JSON.stringify({ fiancee_email: 'Zoe@ex.fr', email: '' }) && Object.keys(CM.attribuerContact(vieux, 'email', 'fiance')).length === 0, 'appli : attribuer remplit la case vide, sans écraser une case déjà remplie');

  console.log(ko ? ko + ' échec(s)' : 'OK ' + ok + ' vérifications');
  process.exit(ko ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
