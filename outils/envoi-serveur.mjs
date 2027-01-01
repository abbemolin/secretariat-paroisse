// Envoi du serveur (backend/*.gs) vers Apps Script par GitHub : les contrôles, sans dépendance.
//   node outils/envoi-serveur.mjs comparer <dossier du serveur> [--depot <dossier>] [--forcer]
//       Compare ce qui est dans Apps Script (téléchargé par « clasp pull ») au dépôt. Refuse l'envoi (code 2) si un
//       fichier du serveur a un contenu que le dépôt n'a jamais eu (modifié dans l'éditeur) ou si les autorisations changent.
//   node outils/envoi-serveur.mjs versions | compte | deploiement <id>   (lisent sur l'entrée le résultat JSON de clasp)
//   node outils/envoi-serveur.mjs verifier <adresse /exec> [--essais n] [--attente s]
//       Après l'envoi : le serveur répond, lit sa base, et chaque fichier suivi est dans la version attendue.
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ICI = path.dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2), commande = args[0]
const option = (nom, defaut) => { const i = args.indexOf('--' + nom); return i > -1 ? args[i + 1] : defaut }
const LIMITE_VERSIONS = 200   // limite de Google par projet Apps Script

/** Texte comparé sans tenir compte des fins de ligne ni des espaces de fin (l'éditeur peut les changer). */
export const normal = (t) => String(t).replace(/\r/g, '').split('\n').map((l) => l.replace(/\s+$/, '')).join('\n').trim()
const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v)
const manifeste = (t) => { try { const m = JSON.parse(t); if (Array.isArray(m.oauthScopes)) m.oauthScopes = [...m.oauthScopes].sort(); return JSON.stringify(canon(m)) } catch { return 'illisible:' + normal(t) } }
/** Ce qui touche aux autorisations du compte : si cela change, Google redemande un accord à la main. */
const autorisations = (t) => { try { const m = JSON.parse(t); return JSON.stringify(canon({ scopes: [...(m.oauthScopes || [])].sort(), services: m.dependencies || {}, webapp: m.webapp || {} })) } catch { return 'illisible' } }

function versionsPassees(depot, chemin) {
  let ids = []
  try { ids = execFileSync('git', ['-C', depot, 'rev-list', 'HEAD', '--', chemin], { encoding: 'utf8' }).split('\n').filter(Boolean) } catch { return [] }
  const vues = new Set(), textes = []
  for (const id of ids) {
    try {
      const blob = execFileSync('git', ['-C', depot, 'rev-parse', `${id}:${chemin}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
      if (vues.has(blob)) continue
      vues.add(blob)
      textes.push(execFileSync('git', ['-C', depot, 'cat-file', 'blob', blob], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }))
    } catch { /* fichier absent de ce commit (supprimé) */ }
  }
  return textes
}

/** Compare le serveur au dépôt. Renvoie { lignes: [{ nom, etat }], bloque: [...], aEnvoyer }. */
export function comparer(dossierServeur, depot) {
  const dos = path.join(depot, 'backend')
  const lireDossier = (d) => Object.fromEntries(fs.readdirSync(d).filter((f) => /\.(gs|js)$/.test(f) || f === 'appsscript.json')
    .map((f) => [f === 'appsscript.json' ? f : f.replace(/\.(gs|js)$/, '') + '.gs', fs.readFileSync(path.join(d, f), 'utf8')]))
  const serveur = lireDossier(dossierServeur), attendu = lireDossier(dos)
  const lignes = [], bloque = []
  for (const nom of [...new Set([...Object.keys(attendu), ...Object.keys(serveur)])].sort()) {
    const estManifeste = nom === 'appsscript.json', n = estManifeste ? manifeste : normal
    const s = serveur[nom], a = attendu[nom]
    if (s !== undefined && a !== undefined && n(s) === n(a)) { lignes.push({ nom, etat: 'identique' }); continue }
    if (s === undefined) { lignes.push({ nom, etat: 'nouveau' }); continue }
    if (estManifeste && a !== undefined && autorisations(s) !== autorisations(a)) {
      lignes.push({ nom, etat: 'autorisations' })
      bloque.push(`${nom} : les autorisations ou les services du projet changent (oauthScopes, services, application web). Google demande alors un accord à la main : coller appsscript.json dans l'éditeur, exécuter une fonction pour accepter, puis relancer l'envoi.`)
      continue
    }
    const connu = versionsPassees(depot, 'backend/' + nom).some((t) => n(t) === n(s))
    if (a === undefined) {
      lignes.push({ nom, etat: connu ? 'retire' : 'inconnu' })
      if (!connu) bloque.push(`${nom} : ce fichier existe dans Apps Script mais n'a jamais existé dans le dépôt. L'envoi le supprimerait : le reporter d'abord dans le dépôt, ou le retirer de l'éditeur.`)
    } else {
      lignes.push({ nom, etat: connu ? 'ancien' : 'inconnu' })
      if (!connu) bloque.push(`${nom} : son contenu dans Apps Script ne correspond à aucune version du dépôt (modifié dans l'éditeur ?). L'envoi l'écraserait : reporter d'abord la différence dans le dépôt.`)
    }
  }
  return { lignes, bloque, aEnvoyer: lignes.some((l) => l.etat !== 'identique') }
}

const ETATS = { identique: 'à jour', ancien: 'ancienne version → remplacé', nouveau: 'nouveau → ajouté', retire: 'retiré du dépôt → supprimé', inconnu: '⚠ contenu inconnu du dépôt', autorisations: '⚠ autorisations différentes' }
function resume(texte) { console.log(texte); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, texte + '\n') }
function sortie(cle, valeur) { if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `${cle}=${valeur}\n`) }

async function appel(url, corps) {
  const r = await fetch(url, corps ? { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(corps) } : { redirect: 'follow' })
  const t = await r.text()
  try { return JSON.parse(t) } catch { throw new Error(`réponse illisible (HTTP ${r.status}) : ${t.replace(/\s+/g, ' ').slice(0, 160)}`) }
}
/** Contrôle du serveur en ligne. Renvoie la liste des problèmes ([] = tout va bien). */
export async function controler(url, attendues, appeler = appel) {
  const pb = []
  try { const r = await appeler(url); if (!(r && r.ok && r.service === 'secretariat')) pb.push('le serveur ne répond pas comme attendu') } catch (e) { pb.push('le serveur ne répond pas : ' + e.message) }
  try { const r = await appeler(url, { action: 'public.fonctions', payload: {} }); if (!(r && r.ok)) pb.push('le serveur ne lit pas sa base (' + ((r && r.message) || 'erreur') + ') — mauvais compte de déploiement ?') } catch (e) { pb.push('lecture de la base : ' + e.message) }
  const noms = Object.keys(attendues)
  if (noms.length) {
    try {
      const r = await appeler(url, { action: 'public.version', payload: { fichiers: noms } })
      if (!(r && r.ok)) pb.push('version des fichiers indisponible (' + ((r && r.message) || 'erreur') + ')')
      else noms.forEach((n) => { if (r.data[n] !== attendues[n]) pb.push(`${n}.gs : version ${r.data[n] || 'absente'} au lieu de ${attendues[n]}`) })
    } catch (e) { pb.push('version des fichiers : ' + e.message) }
  }
  return pb
}

/** Lit du JSON sur l'entrée, même précédé d'un message (clasp). */
function jsonEntree() {
  const t = fs.readFileSync(0, 'utf8'), i = t.search(/[[{]/)
  try { return JSON.parse(i > -1 ? t.slice(i) : 'null') } catch { return null }
}

const direct = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (direct && commande === 'comparer') {
  const depot = path.resolve(option('depot', path.join(ICI, '..'))), forcer = args.includes('--forcer')
  const r = comparer(path.resolve(args[1]), depot)
  const autres = r.lignes.filter((l) => l.etat !== 'identique')
  resume(`### Serveur Apps Script comparé au dépôt\n${r.lignes.length - autres.length} fichier(s) à jour, ${autres.length} à changer.\n`)
  autres.forEach((l) => resume(`- \`${l.nom}\` : ${ETATS[l.etat]}`))
  sortie('a_envoyer', r.aEnvoyer ? 'oui' : 'non')
  if (r.bloque.length) {
    resume('\n**Envoi refusé pour ne rien écraser :**\n' + r.bloque.map((b) => '- ' + b).join('\n'))
    const seulementContenu = r.lignes.every((l) => l.etat !== 'autorisations')
    if (forcer && seulementContenu) resume('\n« Forcer » demandé : l\'envoi remplace quand même ces fichiers.')
    else { r.bloque.forEach((b) => console.log('::error::' + b)); process.exit(2) }
  }
} else if (direct && commande === 'compte') {
  // entrée : « clasp show-authorized-user --json » ; affiche l'adresse du compte autorisé
  console.log(String((jsonEntree() || {}).email || '').toLowerCase())
} else if (direct && commande === 'deploiement') {
  // entrée : « clasp list-deployments --json » ; affiche le numéro de version publié pour ce déploiement
  const d = (jsonEntree() || []).find((x) => x.deploymentId === args[1])
  if (!d || !d.versionNumber) { console.log(`::error::Déploiement ${args[1]} introuvable dans le projet Apps Script (ou sans version publiée).`); process.exit(1) }
  console.log(d.versionNumber)
} else if (direct && commande === 'versions') {
  const liste = jsonEntree() || [], n = liste.length
  resume(`\nVersions du projet Apps Script : ${n} sur ${LIMITE_VERSIONS}.`)
  if (n >= LIMITE_VERSIONS - 2) { console.log(`::error::Le projet Apps Script a ${n} versions : la limite de Google est ${LIMITE_VERSIONS}. Supprimer d'anciennes versions (éditeur → Historique du projet → Supprimer des versions de manière groupée), puis relancer.`); process.exit(3) }
  if (n >= LIMITE_VERSIONS - 40) console.log(`::warning::Le projet Apps Script a déjà ${n} versions sur ${LIMITE_VERSIONS} : supprimer d'anciennes versions dans l'éditeur (Historique du projet).`)
} else if (direct && commande === 'verifier') {
  const url = args[1], essais = Number(option('essais', 6)), attente = Number(option('attente', 10))
  const attendues = JSON.parse(fs.readFileSync(path.join(ICI, '..', 'app', 'src', 'empreintes.json'), 'utf8'))
  let pb = []
  for (let i = 1; i <= essais; i++) {
    pb = await controler(url, attendues)
    if (!pb.length) break
    console.log(`Essai ${i}/${essais} : ${pb.length} point(s) en attente`)
    if (i < essais) await new Promise((ok) => setTimeout(ok, attente * 1000))
  }
  if (pb.length) { resume('\n**Contrôle après envoi : échec**\n' + pb.map((x) => '- ' + x).join('\n')); pb.forEach((x) => console.log('::error::' + x)); process.exit(1) }
  resume(`\n**Contrôle après envoi : réussi** — le serveur répond, lit sa base, et ses ${Object.keys(attendues).length} fichiers suivis sont dans la bonne version.`)
} else if (direct) { console.log('Commandes : comparer <dossier>, versions, compte, deploiement <id>, verifier <adresse>'); process.exit(64) }
