// node tests/test-livret-mariage.js — livret de messe de mariage : modèle, envoi aux fiancés, étapes, rappel (services simulés)
const { SS, props } = require('./mocks.js');
const fs = require('fs'), vm = require('vm'), path = require('path'), zlib = require('zlib');
const dir = path.join(__dirname, '..', 'backend');
const fichiers = [], brouillons = [];
const fichierDrive = (b, id) => ({ getId: () => id, getName: () => b.nom, getUrl: () => 'https://drive/' + id, getMimeType: () => b.type, getSize: () => b.getBytes().length, getBlob: () => b, isTrashed: () => !!b.corbeille, setTrashed(v) { b.corbeille = v; }, setSharing() {} });
const dossierDrive = () => ({ getFoldersByName: () => ({ hasNext: () => false }), createFolder: () => dossierDrive(), createFile: (b) => { fichiers.push(b); return fichierDrive(b, 'f' + (fichiers.length - 1)); } });
global.DriveApp = { getFolderById: () => dossierDrive(), getFileById: (id) => { const b = fichiers[Number(String(id).slice(1))]; if (!b) throw new Error('introuvable'); return fichierDrive(b, id); } };
global.Utilities.base64Decode = (s) => [...Buffer.from(s, 'base64')];
global.Utilities.base64Encode = (o) => Buffer.from(o).toString('base64');
global.Utilities.newBlob = (t, type, nom) => { const octets = Array.isArray(t) ? t : [...Buffer.from(String(t))]; const b = { nom, type, getBytes: () => octets, getName: () => b.nom, setName(n) { b.nom = n; return b; }, getAs() { return b; } }; return b; };
global.GmailApp.createDraft = (a, sujet, texte, opts) => ({ send() { brouillons.push({ a, sujet, texte, opts }); return { getThread: () => ({ getId: () => 'fil' + brouillons.length }), getSubject: () => sujet, getTo: () => a }; } });
global.GmailApp.getThreadById = () => null;
vm.runInThisContext(fs.readdirSync(dir).filter(f => f.endsWith('.gs')).map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n') +
  ';globalThis.__t={doPost,FEUILLES,hacher_,ecrireLigne_,lignes_,oublierLignes_,trouverDossier_,livretMariageEnRetard_,dateDecalee_,aFaire_,LIVRET_MARIAGE_MOIS};');
const T = globalThis.__t;
let ok = 0, ko = 0; const verif = (c, m) => { if (c) ok++; else { ko++; console.log('ÉCHEC :', m); } };
const post = (action, payload, token) => JSON.parse(T.doPost({ postData: { contents: JSON.stringify({ action, payload, token }) } }).t);
Object.keys(T.FEUILLES).forEach(n => SS.insertSheet(n).appendRow(T.FEUILLES[n]));
props.DOSSIER_ID = 'racine';
props.SIGNATURES = JSON.stringify([{ cle: 'cure', nom: 'abbé Florent Molin', fonction: 'Curé', email: 'cure@croix-glorieuse.org', telephone: '06 98 74 02 46' }]);
T.ecrireLigne_('Utilisateurs', { id: 'adm', identifiant: 'adm', nom: 'Admin', role: 'admin', sel: 's', hash: T.hacher_('motdepasse', 's'), actif: 'true' });
T.ecrireLigne_('Utilisateurs', { id: 'sec', identifiant: 'sec', nom: 'Bertille', role: 'secretaire', sel: 's', hash: T.hacher_('motdepasse', 's'), actif: 'true', acces: JSON.stringify({ dossiers: { mariage: 'm', bapteme: 'm' }, reglages: [] }) });
T.ecrireLigne_('Utilisateurs', { id: 'lec', identifiant: 'lec', nom: 'Paul', role: 'diacre', sel: 's', hash: T.hacher_('motdepasse', 's'), actif: 'true', acces: JSON.stringify({ dossiers: { mariage: 'l' }, reglages: [] }) });
props.CHARTES_EQUIPE = JSON.stringify({ adm: new Date().toISOString(), sec: new Date().toISOString(), lec: new Date().toISOString() });
const tok = (u) => post('auth.login', { identifiant: u, motdepasse: 'motdepasse' }).data.token;
const tokA = tok('adm'), tokS = tok('sec'), tokL = tok('lec');
const jourIso = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const docx = (texte) => Buffer.concat([Buffer.from('PK\u0003\u0004'), Buffer.from(texte || 'livret')]).toString('base64');

(async () => {
  // ─── Remplissage du Word (appli) ───
  const L = await import(path.join(__dirname, '..', 'app', 'src', 'livretMariage.js'));
  const v = L.valeursLivret({ date_celebration: '2027-06-12T15:00', infos: { fiance_prenoms: 'Jean-Baptiste Marie', fiancee_prenoms: 'Anne-Claire, Lucie', lieu_celebration: 'Saint-Louis, Strasbourg' } });
  verif(v.lui === 'Jean-Baptiste' && v.elle === 'Anne-Claire', 'premier prénom de chacun');
  verif(v.date === 'Samedi 12 juin 2027' && L.dateLivret('2027-05-01') === 'Samedi 1er mai 2027' && L.dateLivret('') === '', 'date en toutes lettres');
  verif(v.eglise === 'Église Saint-Louis, Strasbourg' && L.valeursLivret({ infos: { lieu_celebration: 'Chapelle Sainte-Odile' } }).eglise === 'Chapelle Sainte-Odile'
    && L.valeursLivret({ infos: { lieu_celebration: 'Église' } }).eglise === '', 'église : « Église » ajouté seulement s\'il manque');
  verif(L.valeursLivret({ infos: { date_souhaitee: '2027-09-04' } }).date === 'Samedi 4 septembre 2027', 'à défaut, la date souhaitée');
  verif(L.nomFichierLivret(v) === 'Livret de messe de mariage - Jean-Baptiste et Anne-Claire.docx' && L.nomFichierLivret({}) === 'Livret de messe de mariage.docx', 'nom du fichier');
  verif(L.remplirMailLivret('Chers {fiance} et {fiancee},', v) === 'Chers Jean-Baptiste et Anne-Claire,' && L.remplirMailLivret('Chers {fiance} et {fiancee},', { lui: 'Paul' }) === 'Chers fiancés,', 'mail : prénoms, ou « fiancés »');
  const liees = L.remplirDonneesLiees('<livret xmlns="urn:croix-glorieuse:livret-mariage"><lui>Prénom du fiancé</lui><elle>Prénom de la fiancée</elle><date>Samedi 00 mois 0000</date><eglise/></livret>', { lui: 'Paul', elle: 'A & <B>', eglise: 'Église X' });
  verif(/<lui>Paul<\/lui><elle>A &amp; &lt;B&gt;<\/elle><date>Samedi 00 mois 0000<\/date><eglise>Église X<\/eglise>/.test(liees), 'données liées : valeurs écrites et protégées, champ vide laissé');
  const sdt = (cle, t) => '<w:sdt><w:sdtPr><w:alias w:val="x"/><w:tag w:val="' + cle + '"/><w:dataBinding w:prefixMappings="xmlns:l=\'urn:croix-glorieuse:livret-mariage\'" w:xpath="/l:livret[1]/l:' + cle + '[1]" w:storeItemID="{1}"/><w:text/></w:sdtPr><w:sdtContent><w:r><w:t>' + t + '</w:t></w:r><w:r><w:t xml:space="preserve"> reste</w:t></w:r></w:sdtContent></w:sdt>';
  const r = L.remplirChampsWord('<w:p>' + sdt('lui', 'Prénom du fiancé') + '<w:r><w:t>et</w:t></w:r>' + sdt('elle', 'Prénom de la fiancée') + sdt('lui', 'Prénom du fiancé') + '</w:p>', { lui: 'Paul', elle: '' });
  verif(r.remplis === 2 && (r.xml.match(/<w:t xml:space="preserve">Paul<\/w:t>/g) || []).length === 2 && r.xml.includes('Prénom de la fiancée') && r.xml.includes('<w:t>et</w:t>') && !r.xml.includes('Prénom du fiancé'),
    'texte des champs liés remplacé partout ; champ sans valeur et texte ordinaire intacts');
  // Le modèle embarqué porte bien les quatre champs (lecture directe de l'archive, sans dépendance)
  const zip = fs.readFileSync(path.join(__dirname, '..', 'app', 'public', 'modeles', 'livret-mariage.docx'));
  const lire = (nom) => {
    let i = zip.lastIndexOf(Buffer.from('PK\u0005\u0006')), n = zip.readUInt16LE(i + 10), p = zip.readUInt32LE(i + 16);
    while (n--) {
      const ln = zip.readUInt16LE(p + 28), le = zip.readUInt16LE(p + 30), lc = zip.readUInt16LE(p + 32), nomE = zip.toString('utf8', p + 46, p + 46 + ln);
      if (nomE === nom) { const o = zip.readUInt32LE(p + 42), d = o + 30 + zip.readUInt16LE(o + 26) + zip.readUInt16LE(o + 28), c = zip.subarray(d, d + zip.readUInt32LE(p + 20)); return (zip.readUInt16LE(p + 10) ? zlib.inflateRawSync(c) : c).toString('utf8'); }
      p += 46 + ln + le + lc;
    }
    return '';
  };
  const item = lire('customXml/item1.xml'), doc = lire('word/document.xml');
  verif(item.includes(L.ESPACE_LIVRET) && L.CHAMPS_LIVRET.every(([c]) => new RegExp('<' + c + '>[^<]+</' + c + '>').test(item)), 'modèle de l\'appli : quatre données liées');
  const rm = L.remplirChampsWord(doc, { lui: 'Paul', elle: 'Marie', date: 'Samedi 12 juin 2027', eglise: 'Église Saint-Louis' });
  verif(rm.remplis >= 10 && !/Prénom du fiancé<|Prénom de la fiancée<|Samedi 00 mois 0000<|Saint-…, ville</.test(rm.xml.replace(/w:val="[^"]*"/g, '')), 'modèle de l\'appli : tous les champs du texte se remplissent (' + rm.remplis + ')');

  // ─── Réglages → Modèles ───
  let m = post('modeles', {}, tokS).data.livret_mariage;
  verif(m && m.modele === null && /\{fiance\} et \{fiancee\}/.test(m.corps) && /prières à toutes vos intentions,$/.test(m.corps) && m.mois === 6, 'par défaut : modèle de l\'appli, mail d\'origine, 6 mois');
  verif(post('modeles', { livret: { objet: 'X', corps: 'Y' } }, tokS).code === 'INTERDIT', 'sans l\'onglet Modèles : texte du mail non modifiable');
  verif(post('modeles', { livretFichier: { nom: 'livret.docx', base64: docx() } }, tokS).code === 'INTERDIT', 'sans l\'onglet Modèles : modèle non remplaçable');
  verif(post('modeles', { livretFichier: { nom: 'livret.pdf', base64: docx() } }, tokA).code === 'INVALIDE', 'un modèle qui n\'est pas un .docx est refusé');
  verif(post('modeles', { livretFichier: { nom: 'livret.docx', base64: Buffer.from('pas un zip').toString('base64') } }, tokA).code === 'INVALIDE', 'un faux .docx est refusé');
  m = post('modeles', { livretFichier: { nom: 'Livret 2027.docx', base64: docx('modele-1') }, livret: { objet: 'Votre livret', corps: 'Chers {fiance} et {fiancee}, voici.' } }, tokA).data.livret_mariage;
  verif(m.modele && m.modele.nom === 'Livret 2027.docx' && m.modele.maj_par === 'Admin' && m.objet === 'Votre livret' && m.modifie, 'modèle déposé dans le Drive et texte du mail enregistrés');
  post('modeles', { livretFichier: { nom: 'Livret 2028.docx', base64: docx('modele-2') } }, tokA);
  verif(fichiers[0].corbeille === true && !fichiers[1].corbeille, 'l\'ancien modèle part à la corbeille du Drive');
  m = post('modeles', { livret: { retablir: true } }, tokA).data.livret_mariage;
  verif(!m.modifie && /Voici le livret de votre Messe de mariage/.test(m.corps) && m.modele.nom === 'Livret 2028.docx', '« Texte d\'origine » rétablit le mail et garde le modèle');

  // ─── Depuis un dossier de mariage ───
  const creer = (type, infos, date) => { const id = 'd' + Math.random().toString(36).slice(2, 8); T.ecrireLigne_('Dossiers', { id, type, etat: 'ouvert', nom: 'Marie DURAND & Paul MARTIN', email: 'marie@ex.fr, paul@ex.fr', date_celebration: date || '', cree_le: new Date().toISOString(), maj_le: new Date().toISOString(), donnees: JSON.stringify({ infos, etapes: {}, documents: {}, rencontres: [], pieces: [], fils: [], historique: [] }) }); return id; };
  const dm = creer('mariage', { fiance_prenoms: 'Paul', fiancee_prenoms: 'Marie', email: 'marie@ex.fr, paul@ex.fr' }, jourIso(300));
  const db = creer('bapteme', { enfant_prenoms: 'Léon' });
  let mod = post('dossiers.livretModele', { dossierId: dm }, tokS).data;
  verif(mod.modele && Buffer.from(mod.modele.base64, 'base64').toString().endsWith('modele-2') && mod.objet, 'le modèle en service est donné à l\'appli avec le texte du mail');
  verif(post('dossiers.livretModele', { dossierId: dm, sansFichier: true }, tokS).data.modele.base64 === undefined, 'sans le fichier sur demande');
  verif(post('dossiers.livretModele', { dossierId: dm }, tokL).code === 'INTERDIT', 'lecture seule : pas d\'envoi du livret');
  const envoi = { dossierId: dm, a: 'marie@ex.fr, paul@ex.fr', sujet: 'Votre livret de messe de mariage', corps: 'Chers Paul et Marie,\n\nVoici.', signature: 'cure', fichier: { nom: 'Livret de messe de mariage - Paul et Marie.docx', base64: docx('rempli') } };
  verif(post('dossiers.livretMariage', { ...envoi, dossierId: db }, tokS).code === 'INVALIDE', 'refusé depuis un dossier qui n\'est pas un mariage');
  verif(post('dossiers.livretMariage', { ...envoi, a: 'pas une adresse' }, tokS).code === 'INVALIDE', 'destinataire obligatoire');
  verif(post('dossiers.livretMariage', { ...envoi, fichier: { nom: 'x.pdf', base64: docx() } }, tokS).code === 'INVALIDE', 'pièce jointe : un Word seulement');
  verif(post('dossiers.livretMariage', envoi, tokL).code === 'INTERDIT', 'lecture seule : envoi refusé');
  verif(brouillons.length === 0, 'aucun mail parti pour les demandes refusées');
  const rep = post('dossiers.livretMariage', envoi, tokS);
  const b = brouillons[0];
  verif(rep.ok && brouillons.length === 1 && b.a === 'marie@ex.fr, paul@ex.fr' && b.opts.from === 'secretariat@croix-glorieuse.org', 'mail envoyé aux deux fiancés depuis secretariat@');
  verif(b.opts.attachments.length === 1 && b.opts.attachments[0].nom === 'Livret de messe de mariage - Paul et Marie.docx' && /wordprocessingml/.test(b.opts.attachments[0].type), 'le Word pré-rempli est en pièce jointe');
  verif(/abbé Florent Molin/.test(b.texte) && /abbé Florent Molin/.test(b.opts.htmlBody), 'signé du curé');
  T.oublierLignes_();
  let don = JSON.parse(T.trouverDossier_(dm).donnees);
  verif(don.etapes.livret_envoye.fait && don.etapes.livret_envoye.par === 'Bertille' && !don.etapes.livret_valide, 'étape « Livret de messe envoyé » cochée, « validé » non');
  verif(don.fils.includes('fil1') && don.historique.some(h => /Livret de messe envoyé → marie@ex\.fr, paul@ex\.fr/.test(h.texte)) && don.livret.envois === 1, 'fil rattaché au dossier (la réponse des fiancés y arrivera), historique tenu');
  verif(rep.data.etapes.livret_envoye.fait, 'le dossier renvoyé à l\'appli est à jour');
  post('dossiers.livretMariage', envoi, tokS); T.oublierLignes_();
  verif(JSON.parse(T.trouverDossier_(dm).donnees).livret.envois === 2, 'un nouvel envoi reste possible');
  // modèle supprimé du Drive : l'appli reprend le sien
  fichiers[1].corbeille = true;
  mod = post('dossiers.livretModele', { dossierId: dm }, tokS).data;
  verif(mod.modele === null && mod.modele_perdu, 'modèle supprimé du Drive : retour à celui de l\'appli');

  // ─── Rappel ───
  verif(T.dateDecalee_('2027-08-31', -6, 0) === '2027-03-03' && T.dateDecalee_('2027-06-12', 0, 21) === '2027-07-03' && T.dateDecalee_('', 1, 1) === '', 'dates décalées');
  const auj = jourIso(0);
  const cas = (jMariage, jEnvoi, etapes, etat) => T.livretMariageEnRetard_({ type: 'mariage', etat: etat || 'ouvert', date_celebration: jMariage == null ? '' : jourIso(jMariage),
    donnees: JSON.stringify({ infos: {}, etapes: Object.assign({ livret_envoye: { fait: true, date: new Date(Date.now() + jEnvoi * 86400000).toISOString() } }, etapes || {}), livret: { envoye_le: new Date(Date.now() + jEnvoi * 86400000).toISOString() } }) }, auj);
  verif(cas(100, -30) === true, 'mariage dans 100 jours, livret envoyé il y a 30 jours, pas validé : rappel');
  verif(cas(300, -30) === false, 'mariage dans plus de 6 mois : pas encore de rappel');
  verif(cas(100, -5) === false, 'livret envoyé il y a 5 jours : on laisse 3 semaines');
  verif(cas(100, -30, { livret_valide: { fait: true } }) === false, 'livret validé : plus de rappel');
  verif(cas(-3, -60) === false && cas(100, -30, { celebration: { fait: true } }) === false, 'mariage passé ou célébré : plus de rappel');
  verif(cas(null, -30) === false && cas(100, -30, {}, 'clos') === false, 'sans date, ou dossier clos : pas de rappel');
  verif(T.livretMariageEnRetard_({ type: 'mariage', etat: 'ouvert', date_celebration: jourIso(100), donnees: JSON.stringify({ infos: {}, etapes: {} }) }, auj) === false, 'livret jamais envoyé : pas de rappel');
  const dr = creer('mariage', { fiance_prenoms: 'Luc', fiancee_prenoms: 'Jeanne' }, jourIso(90));
  const x = T.trouverDossier_(dr); x.nom = 'Jeanne PETIT & Luc ROY';
  x.donnees = JSON.stringify({ infos: {}, etapes: { recue: { fait: true }, rdv: { fait: true }, livret_envoye: { fait: true, date: new Date(Date.now() - 40 * 86400000).toISOString() } }, historique: [1, 2, 3] });
  T.ecrireLigne_('Dossiers', x); T.oublierLignes_();
  const af = post('accueil.resume', {}, tokS).data.afaire.find(l => l.cle === 'livrets');
  verif(af && af.nombre === 1 && /Jeanne PETIT & Luc ROY/.test(af.texte) && af.lien === '/dossiers/' + dr, '« À traiter » : le livret pas encore validé, avec le lien du dossier');
  post('dossiers.modifier', { id: dr, etapes: { recue: { fait: true }, rdv: { fait: true }, livret_envoye: { fait: true, date: new Date(Date.now() - 40 * 86400000).toISOString() }, livret_valide: { fait: true, date: new Date().toISOString(), par: 'Bertille', libelle: 'Livret de messe validé' } } }, tokS);
  verif(!post('accueil.resume', {}, tokS).data.afaire.some(l => l.cle === 'livrets'), '« Livret de messe validé » coché dans le dossier : le rappel disparaît');

  console.log(ko ? ko + ' échec(s)' : 'OK ' + ok + ' vérifications');
  process.exit(ko ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
