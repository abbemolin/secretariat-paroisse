// node tests/test-envoi-serveur.js — contrôles de l'envoi du serveur par GitHub (outils/envoi-serveur.mjs) :
// comparaison du serveur au dépôt (rien d'inconnu n'est écrasé), limite des versions, contrôle après envoi.
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
let ok = 0, ko = 0; const verif = (c, m) => { if (c) ok++; else { ko++; console.log('ÉCHEC :', m); } };
const outil = path.join(__dirname, '..', 'outils', 'envoi-serveur.mjs');
(async () => {
  const { comparer, controler, normal } = await import(require('url').pathToFileURL(outil).href);
  // Un petit dépôt avec un historique : A.gs (2 versions), B.gs, Vieux.gs (supprimé ensuite), appsscript.json
  const depot = fs.mkdtempSync(path.join(os.tmpdir(), 'depot-')), git = (...a) => cp.execFileSync('git', ['-C', depot, '-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { stdio: 'pipe' });
  const ecrire = (d, f, t) => { fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, f), t); };
  const M1 = { timeZone: 'Europe/Paris', oauthScopes: ['https://mail.google.com/', 'https://www.googleapis.com/auth/drive'], webapp: { executeAs: 'USER_DEPLOYING', access: 'ANYONE_ANONYMOUS' } };
  const back = path.join(depot, 'backend');
  git('init', '-q');
  ecrire(back, 'A.gs', 'function a() { return 1; }\n'); ecrire(back, 'B.gs', 'function b() {}\n'); ecrire(back, 'Vieux.gs', 'function vieux() {}\n');
  ecrire(back, 'appsscript.json', JSON.stringify(M1, null, 2)); git('add', '-A'); git('commit', '-q', '-m', '1');
  ecrire(back, 'A.gs', 'function a() { return 2; }\nvar EMPREINTE_A = \'abc\';\n'); fs.rmSync(path.join(back, 'Vieux.gs')); ecrire(back, 'C.gs', 'function c() {}\n');
  git('add', '-A'); git('commit', '-q', '-m', '2');
  const serveur = (fichiers) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'serveur-')); Object.entries(fichiers).forEach(([f, t]) => ecrire(d, f, t)); return d; };
  const etat = (r, nom) => (r.lignes.find((l) => l.nom === nom) || {}).etat;
  const M = JSON.stringify(M1);

  // 1. Serveur en retard d'une version : tout est connu, l'envoi est permis
  let r = comparer(serveur({ 'A.gs': 'function a() { return 1; }\n', 'B.gs': 'function b() {}\n', 'Vieux.gs': 'function vieux() {}\n', 'appsscript.json': M }), depot);
  verif(etat(r, 'A.gs') === 'ancien' && etat(r, 'B.gs') === 'identique' && etat(r, 'C.gs') === 'nouveau' && etat(r, 'Vieux.gs') === 'retire', 'ancien, identique, nouveau, retiré reconnus');
  verif(r.bloque.length === 0 && r.aEnvoyer, 'serveur en retard : envoi permis');
  verif(etat(r, 'appsscript.json') === 'identique', 'manifeste : la mise en forme ne compte pas');

  // 2. Serveur à jour (fins de ligne Windows, espaces de fin, fichiers en .js) : rien à envoyer
  r = comparer(serveur({ 'A.js': 'function a() { return 2; }  \r\nvar EMPREINTE_A = \'abc\';\r\n\r\n', 'B.gs': 'function b() {}', 'C.gs': 'function c() {}\n', 'appsscript.json': JSON.stringify({ webapp: M1.webapp, oauthScopes: [...M1.oauthScopes].reverse(), timeZone: 'Europe/Paris' }) }), depot);
  verif(!r.aEnvoyer && r.bloque.length === 0 && r.lignes.every((l) => l.etat === 'identique'), 'serveur à jour : rien à envoyer (fins de ligne, espaces, .js, ordre des autorisations)');

  // 3. Fichier modifié dans l'éditeur : refus
  r = comparer(serveur({ 'A.gs': 'function a() { return 2; }\nfunction ajoutDansEditeur() {}\n', 'B.gs': 'function b() {}\n', 'C.gs': 'function c() {}\n', 'appsscript.json': M }), depot);
  verif(etat(r, 'A.gs') === 'inconnu' && r.bloque.length === 1 && /A\.gs/.test(r.bloque[0]), 'fichier modifié dans l\'éditeur : envoi refusé');

  // 4. Fichier qui n'existe que dans l'éditeur : refus
  r = comparer(serveur({ 'A.gs': 'function a() { return 2; }\nvar EMPREINTE_A = \'abc\';\n', 'B.gs': 'function b() {}\n', 'C.gs': 'function c() {}\n', 'Compteur.gs': 'function compteur() {}\n', 'appsscript.json': M }), depot);
  verif(etat(r, 'Compteur.gs') === 'inconnu' && r.bloque.length === 1, 'fichier présent seulement dans l\'éditeur : envoi refusé');

  // 5. Autorisations différentes : refus
  r = comparer(serveur({ 'A.gs': 'function a() { return 2; }\nvar EMPREINTE_A = \'abc\';\n', 'B.gs': 'function b() {}\n', 'C.gs': 'function c() {}\n', 'appsscript.json': JSON.stringify({ ...M1, oauthScopes: [...M1.oauthScopes, 'https://www.googleapis.com/auth/userinfo.email'] }) }), depot);
  verif(etat(r, 'appsscript.json') === 'autorisations' && r.bloque.length === 1, 'autorisations différentes : envoi refusé');
  verif(normal('a  \r\nb\r\n\r\n') === 'a\nb', 'normalisation du texte');

  // 6. En ligne de commande : codes de sortie
  const lancer = (a, entree) => cp.spawnSync(process.execPath, [outil, ...a], { encoding: 'utf8', input: entree, env: { ...process.env, GITHUB_OUTPUT: '', GITHUB_STEP_SUMMARY: '' } });
  const inconnu = serveur({ 'A.gs': 'function autre() {}\n', 'B.gs': 'function b() {}\n', 'C.gs': 'function c() {}\n', 'appsscript.json': M });
  verif(lancer(['comparer', inconnu, '--depot', depot]).status === 2, 'comparer : code 2 quand l\'envoi est refusé');
  verif(lancer(['comparer', inconnu, '--depot', depot, '--forcer']).status === 0, 'comparer --forcer : passe pour un contenu inconnu');
  const versions = (n) => JSON.stringify(Array.from({ length: n }, (_, i) => ({ versionNumber: i + 1 })));
  verif(lancer(['versions'], versions(120)).status === 0 && lancer(['versions'], versions(198)).status === 3, 'versions : refus près de la limite de 200');
  verif(/::warning::/.test(lancer(['versions'], versions(170)).stdout), 'versions : avertissement à partir de 160');

  // 7. Contrôle après envoi (serveur simulé)
  const attendues = { Code: 'aaa', Acces: 'bbb' };
  const faux = (rep) => async (url, corps) => (!corps ? rep.get : corps.action === 'public.fonctions' ? rep.fonctions : rep.version);
  const bon = { get: { ok: true, service: 'secretariat' }, fonctions: { ok: true, data: {} }, version: { ok: true, data: { Code: 'aaa', Acces: 'bbb' } } };
  verif((await controler('u', attendues, faux(bon))).length === 0, 'contrôle : tout va bien');
  let pb = await controler('u', attendues, faux({ ...bon, version: { ok: true, data: { Code: 'aaa', Acces: '' } } }));
  verif(pb.length === 1 && /Acces\.gs/.test(pb[0]), 'contrôle : fichier pas dans la bonne version');
  pb = await controler('u', attendues, faux({ ...bon, fonctions: { ok: false, message: 'You do not have permission' } }));
  verif(pb.length === 1 && /base/.test(pb[0]), 'contrôle : base illisible (mauvais compte de déploiement)');
  pb = await controler('u', attendues, async () => { throw new Error('réponse illisible (HTTP 500)'); });
  verif(pb.length === 3, 'contrôle : serveur en panne');
  pb = await controler('u', attendues, faux({ ...bon, version: { ok: false, code: 'SESSION', message: 'Veuillez vous connecter.' } }));
  verif(pb.length === 1 && /version des fichiers/.test(pb[0]), 'contrôle : serveur qui ne connaît pas encore public.version');

  console.log(`${ok} vérifications réussies, ${ko} échec(s)`);
  process.exit(ko ? 1 : 0);
})().catch((e) => { console.log('ÉCHEC :', e); process.exit(1); });
