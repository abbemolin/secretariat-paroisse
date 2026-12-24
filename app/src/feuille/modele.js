// Feuille de messe : modèle commun à l'aperçu modifiable et au document Word.
// Pages 1-2 : liturgie ; page 3 : annonces ; page 4 : calendrier de la semaine. Jamais plus de quatre pages.
import { propreDe } from './propre.js'
import { EMPLACEMENTS } from './chants.js'

export const CORPS = 16          // pt, texte courant
export const CORPS_MIN_ANNONCES = 9
export const CORPS_MIN_CALENDRIER = 6
export const PAGE = { largeur: 595.3, hauteur: 841.9, margeH: 36, margeV: 28.35 }   // pt (A4)
export const LARGEUR = PAGE.largeur - 2 * PAGE.margeH                                // 523,3 pt
export const HAUTEUR = PAGE.hauteur - 2 * PAGE.margeV                                // 785,2 pt

export const FRANCE = {
  la: 'Dómine, salvam fac rem públicam ; et exáudi nos in die qua invocavérimus te.',
  fr: 'Dieu tout-puissant et éternel, tous les pouvoirs et le gouvernement de tous les peuples sont entre vos mains : regardez avec bienveillance ceux qui exercent sur nous l’autorité, afin que sous la protection de votre main, la religion chrétienne garde partout sa pureté, et que la patrie connaisse toujours la sécurité.'
}

const deux = (n) => String(n).padStart(2, '0')
export const iso = (d) => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`
export function prochainDimanche(depuis = new Date()) { const d = new Date(depuis); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + ((7 - d.getDay()) % 7)); return iso(d) }
/** Lundi qui suit la date de la feuille : le calendrier va de ce lundi au dimanche suivant. */
export function lundiApres(date) { const d = new Date(date + 'T12:00:00'); d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7)); return iso(d) }

/** Annonces actives, cochées « Dans la feuille » et valables à la date de la feuille, dans l'ordre de l'appli. */
export function annoncesPour(liste, date) {
  return (liste || [])
    .filter((a) => a.actif && a.dans_feuille && (!a.date_debut || a.date_debut <= date) && (!a.date_fin || a.date_fin >= date))
    .sort((a, b) => (b.prioritaire ? 1 : 0) - (a.prioritaire ? 1 : 0) || (a.ordre || 0) - (b.ordre || 0))
    .map((a) => ({
      id: a.id, inclus: true,
      titre: String(a.titre || '').replace(/'/g, '’').trim().replace(/\.$/, ''),
      texte: String(a.description || '').replace(/'/g, '’').split(/\n+/).map((x) => x.trim()).filter(Boolean).join('\n'),
      lien: String(a.lien || '').replace(/^https?:\/\/(www\.)?/, '').split('#')[0].replace(/\/$/, '')
    }))
}

/** Jours de la « Feuille de semaine » → lignes de texte simple (le gras des messes est gardé). */
export function joursPour(jours) {
  const texte = (h) => { const d = document.createElement('div'); d.innerHTML = String(h || '').replace(/<br\s*\/?>/gi, ' '); return (d.textContent || '').replace(/\s+/g, ' ').trim() }
  return (jours || []).map((j) => ({
    date: j.dateFr || '', fete: j.sousTitre || '',
    notes: (j.notes || []).map((n) => texte(typeof n === 'object' && n ? n.html : n)).filter(Boolean),
    lignes: (j.horaires || []).map((h) => ({ heure: h.heure || '', texte: texte(h.labelHtml || h.label).replace(/'/g, '’'), gras: !!h.bold })).filter((l) => l.heure || l.texte)
  }))
}

/** Feuille neuve pour une date, à partir des sources (propre de la messe, annonces, semaine). */
export function nouvelleFeuille({ date, messeDate, messe, annonces, jours, mariale, introit }) {
  const P = messe ? propreDe(messe) : { titre: '', pieces: [], preface: null, gloria: true, credo: true }
  const chants = {}
  Object.keys(EMPLACEMENTS).forEach((k) => { chants[k] = '' })
  if (mariale) chants.mariale = mariale
  return {
    v: 1, date, messeDate: messeDate || date, titre: P.titre, pieces: P.pieces, preface: P.preface, gloria: P.gloria, credo: P.credo,
    introit: introit || null,                       // { id, mode } : partition GregoBase de l'antienne
    france: { ...FRANCE }, canon: 'p. 28',
    chants, textes: {},                             // textes[emplacement] = { titre, refrain: [], couplets: [], colonnes: 1|2, nonum, pairs }
    annonces: annonces || [], jours: jours || []
  }
}

export const piece = (f, cle) => (f.pieces || []).find((p) => p.cle === cle)

/** Suite des blocs de la liturgie, dans l'ordre de la messe. Un emplacement de chant resté vide ne donne aucun bloc. */
export function blocsLiturgie(f) {
  const B = []
  const chant = (...cles) => {
    const [a, b] = cles
    const texteA = f.textes?.[a], texteB = b && f.textes?.[b]
    if (texteA) B.push({ t: 'paroles', k: 'p-' + a, cle: a })
    const ligne = [a, b].filter((c) => c && !f.textes?.[c] && String(f.chants?.[c] || '').trim())
    if (ligne.length) B.push({ t: 'chant', k: 'c-' + a, cles: ligne })
    if (texteB) B.push({ t: 'paroles', k: 'p-' + b, cle: b })
  }
  const p = (cle) => { if (piece(f, cle)) B.push({ t: 'piece', k: cle, cle }) }
  B.push({ t: 'titre', k: 'titre' })
  chant('entree'); chant('asperges')
  if (piece(f, 'Introitus')) B.push({ t: 'introit', k: 'introit' })
  chant('kyrie', 'kyrie9')
  p('Oratio'); p('Graduale'); p('Alleluia'); p('Tractus'); p('Sequentia')
  if (f.credo !== false) chant('credo')
  p('Offertorium'); chant('offertoire', 'offertoire9'); p('Secreta')
  if (f.preface) B.push({ t: 'preface', k: 'preface' })
  chant('sanctus', 'sanctus9')
  B.push({ t: 'canon', k: 'canon' })
  chant('communion'); chant('communion9')
  p('Communio'); p('Postcommunio')
  B.push({ t: 'france', k: 'france' })
  chant('mariale', 'mariale9'); chant('sortie')
  return B
}

/** Texte d'une ligne de chant : « Kyrie & Gloria VIII p. 47 — 9h : Kyrie & Gloria XI p. 53 ». */
export function ligneChant(f, cles) {
  return cles.map((c, i) => (EMPLACEMENTS[c]?.neuf ? (i ? ' — ' : '') + '9h : ' : '') + String(f.chants[c] || '').trim()).join('')
}

export const annoncesIncluses = (f) => (f.annonces || []).filter((a) => a.inclus !== false && (a.titre || a.texte))

export function nomFichier(f) {
  const d = (f.date || '').slice(2).replace(/-/g, '')
  return `${d}_${String(f.titre || 'Feuille de messe').replace(/[\\/:*?"<>|]+/g, ' ').replace(/’/g, "'").replace(/\s+/g, ' ').trim()}.docx`
}
