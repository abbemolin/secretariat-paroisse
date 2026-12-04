// Données du livret de chant, publiées par l'AppMesse (data/livret/, générées par tools/livret/construire.py) :
// messes du missel de 1962, partitions GregoBase rapprochées, Kyriale, Credo, préfaces, antiennes mariales.
import { lireFichier, deux } from '../liturgie/source.js'

const D = 'data/livret/'
const PAQUET = 250
let index = null, biblio = null, chants = null
const messes = new Map(), paquets = new Map()

export const plat = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/æ/g, 'ae').replace(/œ/g, 'oe').replace(/[’']/g, ' ')

async function lire(chemin) {
  const r = await lireFichier(D + chemin, { garder: true })
  if (!r) throw new Error('Données du livret introuvables (' + chemin + ').')
  return r
}

export async function indexMesses() { if (!index) index = await lire('messes.json'); return index }
export async function bibliotheque() { if (!biblio) biblio = await lire('bibliotheque.json'); return biblio }
export async function lireMesse(id) {
  if (!messes.has(id)) messes.set(id, await lire('messes/' + id.replace(/\//g, '_') + '.json'))
  return messes.get(id)
}

/** Toutes les partitions : Map id → { id, p (fonction), m (mode), v (édition), i (incipit), s (sources), tr }. */
export async function indexChants() {
  if (!chants) {
    const l = await lire('chants/index.json')
    chants = new Map(l.map(([id, p, m, v, i, s, tr]) => [id, { id, p, m, v, i, s, tr }]))
  }
  return chants
}

/** GABC d'une partition (paquet de 250 chargé une fois). */
export async function gabc(id) {
  const n = Math.floor(id / PAQUET)
  if (!paquets.has(n)) paquets.set(n, lire(`chants/${n}.json`).catch((e) => { paquets.delete(n); throw e }))
  const g = (await paquets.get(n))[String(id)]
  if (!g) throw new Error('Partition ' + id + ' introuvable.')
  return g
}

/** Recherche d'une messe par son nom (français ou latin) ; les mots peuvent être dans le désordre. */
export function chercherMesses(idx, q, n = 30) {
  const mots = plat(q).split(/[^a-z0-9]+/).filter(Boolean)
  if (!mots.length) return []
  const res = []
  for (const m of idx) {
    const t = plat(m.fr + ' ' + m.la + ' ' + m.id)
    if (mots.every((w) => t.includes(w))) {
      const debut = plat(m.fr).startsWith(mots[0]) || plat(m.la).startsWith(mots[0])
      res.push([(debut ? 0 : 1) + (m.c === 'Tempora' ? 0 : m.c === 'Sancti' ? 0.2 : 0.4), m])
    }
  }
  return res.sort((a, b) => a[0] - b[0]).slice(0, n).map((x) => x[1])
}

const ISO = (d) => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`

/** Messe(s) d'une date, d'après le propre du jour de l'AppMesse (titre latin rapproché de l'index). */
export async function messesDuJour(iso) {
  const [y, m, d] = iso.split('-')
  const jour = await lireFichier(`data/messe/${y}/${m}-${d}.json`)
  const idx = await indexMesses()
  if (!jour) return { titre: null, messes: [] }
  const trouve = []
  for (const ms of jour.messes || []) {
    const la = plat(String(ms.titre || '').split('~')[0]).trim()
    const m1 = idx.find((x) => plat(x.la).trim() === la) || idx.find((x) => la && plat(x.la).startsWith(la.slice(0, 30)))
    if (m1 && !trouve.includes(m1)) trouve.push(m1)
  }
  return { titre: jour.titre_fr || jour.titre, messes: trouve }
}

// ─── Temps liturgique d'une date (pour le Kyriale et l'antienne mariale) ───
export function paques(annee) {
  const a = annee % 19, b = Math.floor(annee / 100), c = annee % 100, d = Math.floor(b / 4), e = b % 4
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mois = Math.floor((h + l - 7 * m + 114) / 31), jour = ((h + l - 7 * m + 114) % 31) + 1
  return new Date(annee, mois - 1, jour)
}
const plus = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }

/** Antienne mariale du temps pour une date : Alma, AveRegina, ReginaCaeli ou Salve. */
export function antienneMariale(date) {
  const d = new Date(date); d.setHours(12)
  const P = paques(d.getFullYear())
  const noel = new Date(d.getFullYear(), 11, 25)
  const avent = plus(noel, -((noel.getDay() || 7) + 21))   // 4e dimanche avant Noël
  if (d >= avent) return 'Alma'
  const purif = new Date(d.getFullYear(), 1, 2)
  if (d < purif) return 'Alma'
  if (d < plus(P, -3)) return 'AveRegina'          // jusqu'au Mercredi saint
  if (d <= plus(P, 55)) return 'ReginaCaeli'       // jusqu'au samedi après la Pentecôte
  return 'Salve'
}

/** Temps liturgique d'une date (mêmes noms que les données). */
export function tempsDuJour(date) {
  const d = new Date(date); d.setHours(12)
  const y = d.getFullYear(), P = paques(y)
  const noel = new Date(y, 11, 25), avent = plus(noel, -((noel.getDay() || 7) + 21))
  if (d >= avent && d < noel) return 'Avent'
  if (d >= noel || d < new Date(y, 0, 14)) return 'Noel'
  if (d < plus(P, -63)) return 'Epiphanie'
  if (d < plus(P, -46)) return 'Septuagesime'
  if (d < plus(P, -14)) return 'Careme'
  if (d < P) return 'Passion'
  if (d < plus(P, 49)) return 'Paques'
  return 'Pentecote'
}

/** Prochaine date d'une fête du sanctoral (MM-JJ) ; sinon aujourd'hui. */
export function dateDeFete(id) {
  const m = String(id).match(/Sancti\/(\d\d)-(\d\d)/)
  const auj = new Date(); auj.setHours(12, 0, 0, 0)
  if (!m) return ISO(auj)
  let d = new Date(auj.getFullYear(), Number(m[1]) - 1, Number(m[2]), 12)
  if (d < auj) d = new Date(auj.getFullYear() + 1, Number(m[1]) - 1, Number(m[2]), 12)
  return ISO(d)
}
