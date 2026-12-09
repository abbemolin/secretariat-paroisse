// node tests/test-contact.js — formulaire « Écrire au secrétariat » du site
const { SS } = require('./mocks.js');
const fs = require('fs'), vm = require('vm'), path = require('path');
global.Utilities = Object.assign(global.Utilities || {}, { sleep() {} });
const dir = path.join(__dirname, '..', 'backend');
vm.runInThisContext(fs.readdirSync(dir).filter(f => f.endsWith('.gs')).map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n') + ';globalThis.__t={doPost,FEUILLES};');
const T = globalThis.__t;
Object.keys(T.FEUILLES).forEach(nom => SS.insertSheet(nom).appendRow(T.FEUILLES[nom]));
let ok = 0, ko = 0; const verif = (c, m) => { if (c) ok++; else { ko++; console.log('ÉCHEC :', m); } };
const post = (payload) => JSON.parse(T.doPost({ postData: { contents: JSON.stringify({ action: 'public.contact', payload }) } }).t);
const bon = { nom: 'Jean Martin', email: 'jean@exemple.fr', telephone: '06 00 00 00 00', objet: 'Catéchisme', message: 'Bonjour,\nune question.', consentement: true, page: '/contact/' };

global.mails = [];
let r = post(bon);
verif(r.ok && r.data.recu, 'message reçu');
verif(global.mails.length === 1 && global.mails[0].to === 'secretariat@croix-glorieuse.org', 'mail au secrétariat');
verif(/\[Site\] Catéchisme – Jean Martin/.test(global.mails[0].sujet), 'sujet');
verif(/jean@exemple\.fr/.test(global.mails[0].texte) && /06 00 00 00 00/.test(global.mails[0].texte) && /une question/.test(global.mails[0].texte), 'texte');
verif(/croix-glorieuse\.org\/contact\//.test(global.mails[0].texte), 'page');

r = post({ ...bon, objet: 'Inventé' }); verif(r.ok && /\[Site\] Autre/.test(global.mails[1].sujet), 'objet inconnu → Autre');
r = post({ ...bon, consentement: false }); verif(!r.ok, 'sans consentement refusé');
r = post({ ...bon, email: 'pas-un-mail' }); verif(!r.ok && /e-mail/.test(r.message), 'e-mail invalide');
r = post({ ...bon, message: '  ' }); verif(!r.ok, 'message vide refusé');
const n = global.mails.length;
r = post({ ...bon, site_web: 'robot' }); verif(r.ok && global.mails.length === n, 'pot de miel : rien envoyé');
r = post({ ...bon, page: 'https://pirate.example/x' }); verif(r.ok && !/pirate/.test(global.mails[global.mails.length - 1].texte), 'page étrangère ignorée');
for (let i = 0; i < 25; i++) r = post(bon);
verif(!r.ok && /Trop de messages/.test(r.message), 'limite par heure');

// Question à un prêtre (« Des questions ? »)
global.CacheService.getScriptCache().put('contact_n', '0');
const nq = global.mails.length;
r = post({ type: 'question', nom: 'Claire', email: 'claire@ex.fr', objet: 'Confession', message: 'Comment faire ?', reponse: 'email', consentement: true });
verif(r.ok && /^\[Site\] Question – Confession – Claire$/.test(global.mails[nq].sujet), 'question : sujet ' + (global.mails[nq] || {}).sujet);
verif(!post({ type: 'question', nom: 'Claire', email: 'claire@ex.fr', message: 'x', reponse: 'telephone', consentement: true }).ok, 'question par téléphone : numéro obligatoire');
r = post({ type: 'question', nom: 'Paul', email: 'p@ex.fr', telephone: '06 01', message: 'Rappelez-moi', reponse: 'telephone', consentement: true });
verif(r.ok && /Souhaite être rappelé\(e\) au 06 01/.test(global.mails[global.mails.length - 1].texte) && /^\[Site\] Question – Paul$/.test(global.mails[global.mails.length - 1].sujet), 'question par téléphone : numéro en tête');
// Annonces publiques pour le site
global.UrlFetchApp = { fetch: () => ({ getResponseCode: () => 200, getContentText: () => JSON.stringify([{ id: 'a1', titre: 'Messe de minuit', prioritaire: true }]) }) };
r = JSON.parse(T.doPost({ postData: { contents: JSON.stringify({ action: 'public.annonces' }) } }).t);
verif(r.ok && Array.isArray(r.data), 'annonces publiques : réponse ' + JSON.stringify(r).slice(0, 120));
console.log(`${ok} réussis, ${ko} échoués`);
process.exit(ko ? 1 : 0);
