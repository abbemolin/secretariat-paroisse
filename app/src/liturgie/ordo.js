// Ordo liturgique : pour chaque jour, la fête (calendrier propre compris), la messe (Gloria, Credo, préface),
// les commémoraisons, les Vêpres, la pénitence et les fêtes d'obligation. Tout vient des fichiers déjà calculés par l'AppMesse,
// puis les règles de la paroisse (reglesOrdo.js) s'appliquent : préfaces de 2020, commémoraisons, Rorate, votives, solennités.
import { deux, lireFichier } from './source.js'
import { jourCalendrier, jourLiturgique, titreFrancais } from './calendrier.js'
import { correctionDu, regles, SOLENNITES } from './reglesOrdo.js'
import Ordo1962 from '../annonces/ordo1962.js'

// Préfaces, d'après leur nom chez Divinum Officium (minuscules, sans accents)
const PREFACES = {
  communis: 'commune', 'de adventu': 'de l’Avent', 'de nativitate domini': 'de la Nativité', 'de epiphania domini': 'de l’Épiphanie',
  'de quadragesima': 'du Carême', 'de sancta cruce': 'de la Croix', 'de cruce': 'de la Croix', paschalis: 'de Pâques',
  'de ascensione domini': 'de l’Ascension', 'de spiritu sancto': 'du Saint-Esprit', 'de sanctissima trinitate': 'de la Sainte Trinité',
  'de trinitate': 'de la Sainte Trinité', 'de beata maria virgine': 'de la Sainte Vierge', 'de apostolis': 'des Apôtres',
  'de sancto joseph': 'de saint Joseph', 'de s. joseph': 'de saint Joseph', 'de s. ioseph': 'de saint Joseph',
  'de sacratissimo corde jesu': 'du Sacré-Cœur', 'de sacratissimo corde iesu': 'du Sacré-Cœur', 'de sacratissimo cordis jesu': 'du Sacré-Cœur',
  'de sacratissimo cordis iesu': 'du Sacré-Cœur', 'de d.n. jesu christi rege': 'du Christ-Roi', 'de d.n. iesu christi rege': 'du Christ-Roi',
  defunctorum: 'des défunts', 'de sanctissimo sacramento': 'du Saint-Sacrement', 'in dedicatione ecclesiae': 'de la Dédicace',
  'de s. joannis baptistae': 'de saint Jean-Baptiste', 'de s. ioannis baptistae': 'de saint Jean-Baptiste',
  'de omnibus sanctis et ss. patronis': 'des Saints et des Patrons', 'de angelis': 'des Anges', 'de martyribus': 'des Martyrs'
}
const cleNom = (n) => String(n || '').toLowerCase().replace(/æ/g, 'ae').replace(/\s+/g, ' ').trim()
const nomPreface = (n) => PREFACES[cleNom(n)] || String(n || '').trim()

// Préfaces ajoutées en 2020 (décret Quo magis) : ce que le missel de 1962 dit à la place
const P2020 = new Set(['de l’Avent', 'du Saint-Sacrement', 'de la Dédicace', 'de saint Jean-Baptiste', 'des Saints et des Patrons', 'des Anges', 'des Martyrs'])
function preface1962(p2020, dimanche) {
  if (p2020 === 'de l’Avent') return dimanche ? 'de la Sainte Trinité' : 'commune'
  if (p2020 === 'du Saint-Sacrement') return 'de la Nativité'
  return 'commune'
}
/** Préface de 2020 possible un jour où le moteur garde la préface commune (d'après le titre latin du jour). */
function preface2020Possible(titre) {
  const t = String(titre || '')
  if (/Omnium Sanctorum/i.test(t)) return 'des Saints et des Patrons'
  if (/Archangel|Angelorum|Michaëlis|Michaelis|Gabrielis Archang|Raphaëlis/i.test(t)) return 'des Anges'
  if (/Dedicatione/i.test(t)) return 'de la Dédicace'
  if (/Martyr/i.test(t) && !/Feria|Dominica|Vigilia/i.test(t)) return 'des Martyrs'
  return ''
}
/** Texte de la préface selon la règle : « commune (ou de l’Avent) ». */
export function prefaceSelonRegles(brute, { dimanche = false, titre = '' } = {}, r = regles()) {
  if (!brute) return ''
  let p1962 = brute, p2020 = ''
  if (P2020.has(brute)) { p2020 = brute; p1962 = preface1962(brute, dimanche) }
  else if (brute === 'commune') p2020 = preface2020Possible(titre)
  if (!p2020 || r.prefaces2020 === 'non') return p1962
  return r.prefaces2020 === 'defaut' ? `${p2020} (ou ${p1962})` : `${p1962} (ou ${p2020})`
}

const sansBalises = (h) => String(h || '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()

/** { gloria, credo, preface } d'après le propre de la messe principale (préface : nom brut, en français). */
export function detailsMesse(fichier, idx) {
  if (!fichier?.messes?.length) return null
  const m = fichier.messes[idx ?? (fichier.principal || 0)]
  if (!m) return null
  const res = { gloria: false, credo: false, preface: '' }
  for (const [la] of m.lignes) {
    const t = (la.match(/^\s*<span class="do-titre"><b><i>([^<]+)</) || [])[1]?.trim()
    if (!t) continue
    const reste = la.replace(/^\s*<span class="do-titre">[^]*?<\/span>/, '')
    const corps = sansBalises(reste)
    if (t === 'Gloria') res.gloria = !/^omit/i.test(corps)
    else if (t === 'Credo') res.credo = !/^omit/i.test(corps)
    else if (/^Prefatio/.test(t) && !res.preface) {
      // Le nom est dans la rubrique qui suit le titre : « Prefatio <br> <span class="do-rubr"><i>de Adventu</i></span> »
      const nom = t.replace(/^Prefatio\s*/, '').trim() || (reste.match(/^\s*<br>\s*<span class="do-rubr"><i>([^<]+)</) || [])[1] || 'Communis'
      res.preface = nomPreface(nom)
    }
  }
  return res
}

// ─── Temps liturgiques ───
const JOUR = 86400000
const midi = (iso) => new Date(iso + 'T12:00:00')
export function ecartPaques(iso) {
  const j = midi(iso)
  const p = Ordo1962.paques(j.getFullYear())
  return Math.round((j - new Date(p.getFullYear(), p.getMonth(), p.getDate(), 12)) / JOUR)
}
/** 1er dimanche de l'Avent de l'année (entre le 27 novembre et le 3 décembre). */
function premierAvent(annee) {
  const noel = new Date(annee, 11, 25, 12)
  return new Date(annee, 11, 25 - (noel.getDay() || 7) - 21, 12)
}
export const enAvent = (iso) => { const j = midi(iso); return j >= premierAvent(j.getFullYear()) && iso.slice(5) <= '12-24' }
export const enCareme = (iso) => { const e = ecartPaques(iso); return e >= -46 && e <= -1 }

// Noms français des fêtes commémorées (tirés des fichiers français du moteur), chargés à la demande
let NOMS_FR = null
export async function chargerNomsFrancais() {
  if (!NOMS_FR) NOMS_FR = (await import('./nomsFrancais.json')).default
  return NOMS_FR
}
/** Nom français d'une commémoraison (« Feria Secunda infra Hebdomadam II in Quadragesima » → « Lundi de la deuxième semaine de Carême »). */
export function nomFrancais(la) {
  const t = String(la || '').replace(/\s*\.\s*$/, '').trim()
  if (!NOMS_FR) return t
  if (NOMS_FR[t]) return NOMS_FR[t]
  const dim = t.replace(/\s+[IV]+\.\s+\w+$/, '')        // « Dominica XIII Post Pentecosten III. Augusti »
  if (dim !== t && (NOMS_FR[dim] || titreFrancais(dim) !== dim)) return NOMS_FR[dim] || titreFrancais(dim)
  const debut = Object.keys(NOMS_FR).filter((k) => t.startsWith(k + ' ')).sort((a, b) => b.length - a.length)[0]
  return debut ? NOMS_FR[debut] : titreFrancais(t)
}

/** « Comm. (à Laudes seulement) : S. Chrysogone » d'après la ligne du calendrier, selon la règle des commémoraisons. */
export function commemoraisons(c, iso, r = regles()) {
  const t = String(c?.comm || '').trim()
  // « Tempora » / « Scriptura » : simple indication des leçons de l'Écriture de la férie, sans commémoraison ; « Transfer » : fête transférée
  if (!t || /^(Tempora|Scriptura|Transfer)\b/i.test(t)) return ''
  if (!garderComm(iso, r)) return ''
  const m = t.match(/^Commemoratio( ad Laudes tantum)?\s*:?\s*(.*)$/i)
  if (!m) return t
  return `${m[1] ? 'Comm. à Laudes seulement' : 'Comm.'} : ${nomFrancais(m[2])}`
}
const garderComm = (iso, r) => r.commemoraisons === 'toujours' || (r.commemoraisons === 'careme' && !!iso && enCareme(iso))

/** Vêpres : de la fête, ou du jour suivant, avec leurs commémoraisons (selon la règle). */
export function detailsVepres(v, demain, iso, r = regles()) {
  if (!v) return ''
  const sous = String(v.sous || '')
  const comm = (sous.match(/Commemoratio[^:]*:\s*(.*)$/i) || [])[1]
  let t
  if (/a capitulo de sequenti/i.test(sous)) t = 'Vêpres : à partir du capitule, du suivant'
  else if (/de sequenti/i.test(sous)) t = `Vêpres du suivant${demain ? ' (' + demain + ')' : ''}`
  else t = 'Vêpres du jour'
  if (!comm || !garderComm(iso, r)) return t
  const nom = nomFrancais(comm.split(/\s+·\s+/)[0])
  return `${t} · comm. ${nom}`
}

/** Début de l'antienne du Magnificat (latin, jusqu'à l'astérisque), d'après le fichier des Vêpres. */
export function antMagnificat(v) {
  for (const l of v?.lignes || []) {
    const la = String((Array.isArray(l) ? l[0] : l) || '')
    if (!/Canticum: Magnificat/.test(la)) continue
    const m = la.match(/<i>Ant\.<\/i><\/span>\s*([^]*?)<br>/)
    if (!m) return ''
    const [avant, apres = ''] = sansBalises(m[1]).split('*')
    let mots = avant.trim().split(/\s+/).filter(Boolean)
    if (mots.length < 2) mots = mots.concat(apres.trim().split(/\s+/).filter(Boolean)).slice(0, Math.max(mots.length, 4))
    return mots.join(' ').replace(/[,;:.]$/, '')
  }
  return ''
}

const est = (c, re) => re.test(c?.titre || '')

/** Solennités du calendrier actuel (pour l'abstinence du vendredi dans la discipline actuelle). */
function solenniteActuelle(iso, ecart) {
  const md = iso.slice(5)
  if (['12-25', '01-01', '06-24', '06-29', '08-15', '11-01', '12-08'].includes(md)) return true
  if (md === '03-19' && !(ecart >= -7 && ecart <= 7)) return true          // S. Joseph (hors Semaine sainte et octave de Pâques)
  if (md === '03-25' && !(ecart >= -7 && ecart <= 7)) return true          // Annonciation, sinon reportée au lundi après l'octave
  const e25 = ecartPaques(midi(iso).getFullYear() + '-03-25')
  if (ecart === 8 && e25 >= -7 && e25 <= 7) return true
  return ecart >= 0 && ecart <= 7 || [39, 49, 56, 68].includes(ecart)     // octave de Pâques, Ascension, Pentecôte, Trinité, Sacré-Cœur
}

/** Calendrier actuel en France : Épiphanie et Saint-Sacrement célébrés le dimanche. */
const JOURS_FR = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
const MOIS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
function calendrierActuel(iso, ecart) {
  const j = midi(iso), y = j.getFullYear()
  const dimEpi = new Date(y, 0, 2 + ((7 - new Date(y, 0, 2, 12).getDay()) % 7), 12)    // dimanche entre le 2 et le 8 janvier
  const dateCourte = (d) => `${JOURS_FR[d.getDay()]} ${d.getDate() === 1 ? '1er' : d.getDate()} ${MOIS_FR[d.getMonth()]}`
  if (j.getMonth() === 0 && j.getDate() === 6 && dimEpi.getDate() !== 6) return `Calendrier actuel : Épiphanie célébrée le ${dateCourte(dimEpi)}`
  if (j.getMonth() === 0 && j.getDate() === dimEpi.getDate() && j.getDate() !== 6) return 'Calendrier actuel : Épiphanie du Seigneur'
  if (ecart === 60) { const d = new Date(j); d.setDate(d.getDate() + 3); return `Calendrier actuel : Saint-Sacrement célébré le ${dateCourte(d)}` }
  if (ecart === 63) return 'Calendrier actuel : Saint-Sacrement du Corps et du Sang du Christ'
  return ''
}

/** Pénitence et obligation. actuelle : discipline en vigueur en France ; ancienne : discipline de 1962 (dévotion). */
export function penitence(date, c, o, r = regles()) {
  const j = midi(date)
  const ecart = ecartPaques(date)
  const cendres = ecart === -46, vendrediSaint = ecart === -2, samediSaint = ecart === -1
  const dow = j.getDay()
  const md = date.slice(5)
  // Fêtes d'obligation en France (en plus des dimanches)
  const obligation = md === '12-25' || md === '08-15' || md === '11-01' || ecart === 39 ? 'Fête d’obligation' : ''
  const actuelle = cendres || vendrediSaint ? 'Jeûne et abstinence' : dow === 5 && !solenniteActuelle(date, ecart) ? 'Abstinence' : ''
  // Discipline de 1962 : jeûne en Carême (sauf dimanche), aux Quatre-Temps et aux vigiles ; abstinence complète les vendredis
  // (sauf fête d'obligation hors Carême), le mercredi des Cendres, le vendredi des Quatre-Temps et les vigiles ; partielle les autres jours de jeûne.
  const careme = ecart >= -46 && ecart <= -2 && dow !== 0
  const quatreTemps = est(c, /Quatt?uor Temporum/)
  const vigile = est(c, /Vigilia (Nativitatis|Pentecostes|Assumptionis)/)
  let ancienne = ''
  if (samediSaint) ancienne = 'Jeûne et abstinence jusqu’à midi'
  else if (careme || quatreTemps || vigile) ancienne = dow === 5 || cendres || vigile ? 'Jeûne et abstinence' : 'Jeûne (abstinence partielle)'
  else if (dow === 5 && !obligation) ancienne = 'Abstinence'
  return { actuelle, ancienne: r.penitence1962 && ancienne && ancienne !== actuelle ? ancienne : '', obligation, calendrierActuel: calendrierActuel(date, ecart) }
}

// ─── Messes au choix : Rorate, votives du 1er vendredi et du 1er samedi, solennités extérieures ───
function solennitesDe(annee, r) {
  const p = Ordo1962.paques(annee)
  const dateDe = (s) => s.date ? `${annee}-${s.date}` : ((d) => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`)(new Date(p.getFullYear(), p.getMonth(), p.getDate() + s.ecart, 12))
  return [...SOLENNITES.filter((s) => r.solennites.includes(s.cle)), ...(r.autresSolennites || []).filter((s) => /^\d\d-\d\d$/.test(s.date || ''))]
    .map((s) => ({ nom: s.nom, iso: dateDe(s) }))
}
/** Dimanche qui suit (strictement) le jour iso. */
function dimancheApres(iso) {
  const d = midi(iso)
  d.setDate(d.getDate() + (7 - d.getDay()))
  return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`
}
export function messesAuChoix(iso, o, c, r = regles()) {
  const res = []
  const j = midi(iso), dow = j.getDay(), rang = Number(o?.rang) || 4
  const fete = !!c?.titre && !/^(Feria|Sabbato|Dominica|Vigilia)/i.test(c.titre)
  // Rorate : messe votive de la Sainte Vierge au temps de l'Avent
  if (r.rorate !== 'non' && enAvent(iso) && dow !== 0 && rang !== 1 && (r.rorate === 'feries' || dow === 6) && (r.rorateMemeFete || !fete)) {
    res.push({ texte: 'Messe Rorate (votive de la Sainte Vierge en Avent)', lien: `/messe?date=${iso}&votive=rorate` })
  }
  // Votives de dévotion : 1er vendredi, 1er samedi du mois (pas en Carême ni au temps de la Passion)
  const permise = rang >= r.votiveClasse && !enCareme(iso)
  if (j.getDate() <= 7 && permise) {
    if (dow === 5 && r.votiveVendredi) res.push({ texte: 'Messe votive du Sacré-Cœur (1er vendredi)', lien: `/messe?date=${iso}&votive=sacre-coeur` })
    if (dow === 6 && r.votiveSamedi) res.push({ texte: 'Messe votive du Cœur immaculé de Marie (1er samedi)', lien: `/messe?date=${iso}&votive=coeur-immacule` })
  }
  // Solennités extérieures, le dimanche qui suit la fête (si ce dimanche n'est pas de 1re classe)
  if (dow === 0 && rang >= 2) {
    for (const s of [...solennitesDe(j.getFullYear(), r), ...solennitesDe(j.getFullYear() - 1, r)]) {
      if (midi(s.iso).getDay() !== 0 && dimancheApres(s.iso) === iso) res.push({ texte: `Solennité extérieure : ${s.nom}`, lien: `/messe?date=${s.iso}` })
    }
  }
  return res
}

/** Les jours d'un mois : base immédiate (calendrier), puis détails lus dans les fichiers de l'AppMesse. */
export function joursDuMois(annee, mois, r = regles()) {
  const n = new Date(annee, mois, 0).getDate()
  return Array.from({ length: n }, (_, i) => {
    const d = i + 1
    const iso = `${annee}-${deux(mois)}-${deux(d)}`
    const o0 = jourLiturgique(annee, mois, d) || {}
    const k = correctionDu(iso, r)
    // Correction d'un jour : remplace ce que le moteur a calculé (fête, classe, couleur)
    const o = k ? { ...o0, fete: k.fete || o0.fete, classe: k.classe || o0.classe, couleur: k.couleur || o0.couleur,
      rang: k.classe ? Number(k.classe[0]) : o0.rang } : o0
    const c = jourCalendrier(iso)
    return { iso, d, dow: new Date(annee, mois - 1, d).getDay(), fete: o.fete || '', classe: o.classe || '', couleur: o.couleur || '', c, o,
      corrige: k ? (k.note || 'Jour corrigé à la main') : '', comm: commemoraisons(c, iso, r), choix: messesAuChoix(iso, o, c, r), ...penitence(iso, c, o, r) }
  })
}

/** Détails messe + Vêpres d'un jour (lecture réseau, sinon la copie hors ligne). */
export async function details(iso, r = regles()) {
  const [y, m, d] = iso.split('-')
  const [messe, vepres] = await Promise.all([
    lireFichier(`data/messe/${y}/${m}-${d}.json`).catch(() => null),
    lireFichier(`data/breviaire/${y}/${m}-${d}/Vespera.json`).catch(() => null)
  ])
  const demain = new Date(+y, +m - 1, +d + 1)
  const cd = jourCalendrier(`${demain.getFullYear()}-${deux(demain.getMonth() + 1)}-${deux(demain.getDate())}`)
  let dm = detailsMesse(messe)
  if (dm) dm.preface = prefaceSelonRegles(dm.preface, { dimanche: midi(iso).getDay() === 0, titre: messe?.titre || jourCalendrier(iso)?.titre }, r)
  const e = ecartPaques(iso)
  if (e === -2) dm = { texte: 'Pas de messe : office de la Passion' }
  if (e === -1) dm = { texte: 'Vigile pascale (la nuit) : Gloria · Préface de Pâques' }
  const k = correctionDu(iso, r)
  if (k && (k.gloria != null || k.credo != null || k.preface)) {
    dm = { ...(dm?.texte ? { gloria: false, credo: false, preface: '' } : dm || { gloria: false, credo: false, preface: '' }) }
    if (k.gloria != null) dm.gloria = k.gloria
    if (k.credo != null) dm.credo = k.credo
    if (k.preface) dm.preface = k.preface
  }
  return { messe: dm, ...plusieursMesses(messe, iso), vepres: vepres ? detailsVepres(vepres, cd ? titreFrancais(cd.titre_fr || cd.titre) : '', iso, r) : '', magnificat: antMagnificat(vepres) }
}

/** Les messes du rite romain d'un jour (plusieurs à Noël…) : titre en français, Gloria, Credo, préface de chacune. */
export async function messesDuJourAppMesse(iso, r = regles()) {
  const [y, m, d] = iso.split('-')
  const f = await lireFichier(`data/messe/${y}/${m}-${d}.json`).catch(() => null)
  return (f?.messes || []).map((x, idx) => ({ x, idx })).filter(({ x }) => !x.smmd).map(({ x, idx }) => {
    const det = detailsMesse(f, idx)
    if (det) det.preface = prefaceSelonRegles(det.preface, { dimanche: midi(iso).getDay() === 0, titre: x.titre }, r)
    return { titre: titreFrancais(x.titre_fr || x.titre), latin: x.titre || '', ...(det || {}) }
  })
}

/** Une seule ligne quand la même commémoraison est à la messe et aux Vêpres : « Comm. (messe et Vêpres) : … ». */
export function fusionComm(comm, vepres) {
  const nom = (String(comm || '').match(/^Comm\.[^:]*:\s*(.*)$/) || [])[1]
  const fin = ` · comm. ${nom}`
  if (!nom || !String(vepres || '').endsWith(fin)) return { comm, vepres }
  return { comm: `Comm. (messe et Vêpres) : ${nom}`, vepres: vepres.slice(0, -fin.length) }
}

/** « Au choix : … » en texte (PDF, listes). */
export const texteChoix = (choix) => (choix || []).map((c) => c.texte).join(' · ')

/** Jours à plusieurs messes : { plusieurs: 'Trois messes : …', choixJour: [{ texte, lien }] } (messe de la communauté en second choix). */
export function plusieursMesses(fichier, iso) {
  const ms = fichier?.messes || []
  const res = { plusieurs: '', choixJour: [] }
  if (ms.length < 2) return res
  const romaines = ms.filter((m) => !m.smmd)
  const t = romaines.map((m) => m.titre).join(' | ')
  if (/in nocte/i.test(t)) res.plusieurs = 'Trois messes : la nuit, à l’aurore, le jour'
  else if (/Defunctorum/i.test(t) && romaines.length > 1) res.plusieurs = 'Trois messes des défunts (chaque prêtre peut célébrer les trois)'
  else if (/chrismatis/i.test(t)) res.plusieurs = 'Messe chrismale (le matin, à la cathédrale) et messe du soir de la Cène'
  else if (/Quattuor Temporum/i.test(t) && romaines.length > 1) res.plusieurs = 'Forme longue (toutes les leçons) ou forme courte'
  const c = ms.find((m) => m.smmd)
  if (c && ms.indexOf(c) !== (fichier.principal || 0)) res.choixJour.push({ texte: `Messe de la communauté : ${titreFrancais(c.titre_fr || c.titre)}`, lien: `/messe?date=${iso}` })
  return res
}

/** Ligne « Messe : Gloria · Credo · Préface … » */
export const ligneMesse = (m) => m?.texte ? m.texte : m ? 'Messe : ' + [m.gloria ? 'Gloria' : 'sans Gloria', m.credo ? 'Credo' : null, m.preface ? 'Préface ' + m.preface : null].filter(Boolean).join(' · ') : ''

export const CLASSE_COURTE = { '1re classe': 'I cl.', '2e classe': 'II cl.', '3e classe': 'III cl.', '4e classe': 'IV cl.' }
export const COULEURS = { Blanc: '#d9cfae', Rouge: '#b3261e', Vert: '#2e7d4f', Violet: '#6c3483', Rose: '#e48aa8', Noir: '#222222' }
