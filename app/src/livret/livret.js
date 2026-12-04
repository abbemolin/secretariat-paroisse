// Livret → blocs mis en page (partitions gravées, textes) → aperçu ou PDF.
import { gabc, indexChants } from './donnees.js'
import { minusculesInitiales, preparer } from './gabc.js'
import { colonnesVepres, tradTon, decouperPsaume, gabcVepres, nettoyerEnTete, strophesHymne } from './vepres.js'
import { MARIALES, NOMS_PREFACE, partition, sousTitre } from './regles.js'
import { LARG_SVG, mettreEnPage, nouveauDoc, svgPourPdf as svgPourPdfBase, versApercu, versPdf } from './rendu.js'

const ROMAIN = { 1: 'I', 2: 'II', 3: 'III', 4: 'IV', 5: 'V', 6: 'VI', 7: 'VII', 8: 'VIII' }

export const TRAD_MARIALES = {
  Alma: 'Sainte Mère du Rédempteur, porte du ciel toujours ouverte, étoile de la mer, viens au secours du peuple qui tombe et qui cherche à se relever. Tu as enfanté, ô merveille, celui qui t’a créée, et tu demeures toujours vierge. Reçois le salut de l’ange Gabriel, et prends pitié de nous, pécheurs.',
  AveRegina: 'Salut, Reine des cieux ; salut, Souveraine des anges ; salut, tige de Jessé ; salut, porte par qui la lumière s’est levée sur le monde. Réjouis-toi, Vierge glorieuse, belle entre toutes ; salut, ô toute belle, et prie le Christ pour nous.',
  ReginaCaeli: 'Reine du ciel, réjouis-toi, alléluia ; car celui que tu as mérité de porter, alléluia, est ressuscité comme il l’avait dit, alléluia. Prie Dieu pour nous, alléluia.',
  Salve: 'Salut, ô Reine, Mère de miséricorde, notre vie, notre douceur et notre espérance, salut. Vers toi nous crions, enfants d’Ève exilés ; vers toi nous soupirons, gémissant et pleurant dans cette vallée de larmes. Ô toi, notre avocate, tourne vers nous ton regard miséricordieux. Et, après cet exil, montre-nous Jésus, le fruit béni de ton sein. Ô clémente, ô miséricordieuse, ô douce Vierge Marie.'
}

/** Titre affiché d'une pièce (Kyrie IX, Credo III, Alma Redemptoris Mater…). */
export function titrePiece(l, p) {
  if (p.mariale) return MARIALES[p.mariale] || p.titre
  if (p.ordinaire === 'preface') return `Préface ${NOMS_PREFACE[l.preface.cle] || 'commune'}`
  if (p.type !== 'ordinaire' || l.requiem) return p.titre
  if (p.ordinaire === 'credo') return `Credo ${l.credo}`
  return `${p.titre} ${l.kyriale}`
}

/** Partition d'une pièce : { id, source (GABC prêt pour Exsurge), meta } ou null. */
export async function sourcePiece(l, p, biblio) {
  if (l.genre === 'vepres') return sourceVepres(l, p)
  const pa = partition(l, p, biblio)
  if (!pa?.id) return null
  const [brut, chants] = await Promise.all([gabc(pa.id), indexChants()])
  const meta = chants.get(pa.id) || {}
  const mode = /^[1-8]$/.test(meta.m || '') ? meta.m : ''
  let annotation = ''
  if (pa.lettrine !== false && p.ordinaire !== 'ite' && p.ordinaire !== 'requiescant') {
    const abr = pa.annotation ?? p.annotation ?? ''
    annotation = mode ? [abr, mode + '.'].filter(Boolean).join(' ') : abr
  }
  const source = preparer(brut, { annotation, lettrine: pa.lettrine !== false, tempsPascal: !!pa.tempsPascal, sansEuouae: !!pa.sansEuouae, mention: pa.mention })
  return { id: pa.id, source, meta, mode: mode ? `Mode ${ROMAIN[mode]}` : '' }
}

/** Vêpres : partition de l'office (en-tête nettoyé, lettrine en minuscules) ou de GregoBase ; psaume compact = ton + versets. */
async function sourceVepres(l, p) {
  if (p.type !== 'gabc') return null
  const brut = await gabcVepres(l, p)
  if (!brut) return null
  if (p.gregobase) {
    const meta = (await indexChants()).get(p.gregobase) || {}
    const mode = /^[1-8]$/.test(meta.m || '') ? meta.m : ''
    return { id: p.gregobase, source: preparer(brut, { annotation: ['Ant.', mode && mode + '.'].filter(Boolean).join(' '), sansEuouae: true, tempsPascal: true }), meta, mode: mode ? `Mode ${ROMAIN[mode]}` : '' }
  }
  let source = nettoyerEnTete(brut)
  if (!/initial-style:\s*0/.test(source)) {
    const [tete, ...corps] = source.split('%%')
    source = tete + '%%\n' + minusculesInitiales(corps.join('%%').trim())
  }
  if (p.psaume) {   // toujours : le ton noté sur le 1er verset, puis le psaume en texte pointé (latin | français)
    const d = decouperPsaume(source)
    if (d) return { source: d.ton, versets: d.versets }
  }
  if (p.hymne) { const st = strophesHymne(source); return { source: st[0], strophes: st } }
  return { source }
}

/** Ligne de références sous le titre. */
export function refPiece(l, p, sp) {
  const ref = p.type === 'ordinaire' && !p.ref ? (p.ordinaire === 'preface' ? (l.preface.ton === 'ferialis' ? 'Ton férial' : l.preface.ton === 'solemnior' ? 'Ton plus solennel' : 'Ton solennel') : 'Kyriale') : p.ref
  return [ref, p.ordinaire === 'preface' ? '' : sp?.mode, sp?.meta?.s].filter(Boolean).join(' · ')
}

/** Blocs du livret pour la mise en page (seulement les pièces cochées). k < 1 : portées plus petites (gravées plus larges). */
export async function blocs(l, biblio, progres = () => {}, k = 1) {
  const svgPourPdf = (source) => svgPourPdfBase(source, Math.round(LARG_SVG / k))
  const actifs = l.pieces.filter((p) => p.actif)
  const out = []
  for (let i = 0; i < actifs.length; i++) {
    const p = actifs[i]
    progres(`Gravure : ${titrePiece(l, p)} (${i + 1}/${actifs.length})`)
    if (l.genre === 'vepres' && (p.psaume || p.sansNotes)) {
      const sp = p.type === 'gabc' ? await sourcePiece(l, p, biblio) : null
      const part = sp ? await svgPourPdf(sp.source) : null   // toutes les portées du livret à la même taille
      // ni le ton sous le titre du psaume (il reste sur la portée), ni « Oratio » à côté de l'oraison
      out.push({ titre: p.sansTitre ? '' : p.titre, latin: p.cle === 'Oraison' ? '' : p.latin, couleur: 'rouge', ref: p.psaume ? '' : p.ref, partition: part, colonnes: colonnesVepres(p, sp?.versets), tradTon: sp?.versets ? tradTon(p) : '' })
      continue
    }
    if (p.hymne && p.type === 'texte') {   // hymne sans partition : chaque strophe latine suivie de sa traduction
      const st = String(p.texteLa || '').split('\n'), tr = p.tradStrophes || []
      st.forEach((t, k) => out.push({ titre: k ? '' : p.titre, latin: k ? '' : p.latin, couleur: 'rouge', ref: k ? '' : p.ref, suite: k > 0, texte: t,
        trad: k === st.length - 1 ? tr.slice(k).join('\n\n') : tr[k] || '', tradVers: true }))
      continue
    }
    if (p.type === 'oraison' || p.type === 'texte') {
      out.push({ titre: p.titre, latin: p.latin, couleur: 'rouge', texte: p.texteLa, trad: p.trad })
      continue
    }
    const sp = await sourcePiece(l, p, biblio)
    if (sp?.strophes?.length > 1) {   // hymne : chaque strophe suivie de sa traduction
      const tr = p.tradStrophes || []
      for (let n = 0; n < sp.strophes.length; n++) {
        const dernier = n === sp.strophes.length - 1
        const trad = dernier ? tr.slice(n).join('\n\n') : tr[n] || ''
        // l'hymne suit la même taille de portée que le reste ; traduction en vers à droite de chaque strophe
        const cote = !!(l.traductions && trad)   // traduction à droite de la strophe : portée gravée plus étroite, même taille
        // partie notée élargie (64 → 74 → 82 %) tant que cela évite une ligne de portée de plus (syllabes seules en fin de strophe)
        let ratio = cote ? 0.64 : 1
        let partition = await svgPourPdfBase(sp.strophes[n], Math.round(LARG_SVG * ratio / k))
        for (const r of cote ? [0.74, 0.82] : []) {
          if (partition.lignes.length < 2) break
          const essai = await svgPourPdfBase(sp.strophes[n], Math.round(LARG_SVG * r / k))
          if (essai.lignes.length < partition.lignes.length) { partition = essai; ratio = r; break }
        }
        out.push({ titre: n ? '' : titrePiece(l, p), latin: n ? '' : p.latin, couleur: 'rouge', ref: n ? '' : refPiece(l, p, sp), suite: n > 0 && !cote,
          partition, ratio, trad, tradVers: true, tradCote: cote })
      }
      continue
    }
    const trad = p.mariale ? TRAD_MARIALES[p.mariale] : p.ordinaire ? '' : p.trad
    out.push({
      titre: titrePiece(l, p), latin: p.mariale ? 'ton simple' : p.type === 'ordinaire' && p.ordinaire !== 'preface' ? '' : p.latin,
      couleur: p.type === 'ordinaire' ? 'noir' : 'rouge', ref: refPiece(l, p, sp),
      partition: sp ? await svgPourPdf(sp.source) : null, trad, versets: sp?.versets,
      texte: sp ? '' : (p.texteLa || 'Partition introuvable dans GregoBase.')
    })
  }
  return out
}

// Vêpres : 8 pages A4 au plus, marges de 8 mm ; au-delà, réduction progressive (espacements, puis portées et textes)
export const PAGES_MAX_VEPRES = 8
const ETAPES = [{ k: 1, esp: 1, t: 1 }, { k: 1, esp: 0.6, t: 1 }, { k: 0.88, esp: 0.6, t: 0.94 }, { k: 0.78, esp: 0.5, t: 0.88 }, { k: 0.7, esp: 0.4, t: 0.82 }]

/** Pages mises en page (pour l'aperçu et le PDF). */
export async function paginer(l, biblio, progres) {
  const doc = await nouveauDoc()
  const entete = { titre: l.titre, sousTitre: l.soustitre || sousTitre(l) }
  const base = { tailleOraisons: l.tailleOraisons, traductions: l.traductions }
  const vepres = { sansTraits: true, tradSuitTexte: true, justifier: true }
  if (l.genre !== 'vepres') return { doc, pages: mettreEnPage(doc, entete, await blocs(l, biblio, progres), base) }
  const parK = new Map()
  let pages = null, etape = 0
  for (; etape < ETAPES.length; etape++) {
    const e = ETAPES[etape]
    if (!parK.has(e.k)) parK.set(e.k, await blocs(l, biblio, (t) => progres(etape ? `Réduction pour tenir en ${PAGES_MAX_VEPRES} pages… ${t}` : t), e.k))
    pages = mettreEnPage(doc, entete, parK.get(e.k), { ...base, ...vepres, marge: 8, esp: e.esp, t: e.t })
    if (pages.length <= PAGES_MAX_VEPRES) break
  }
  return { doc, pages, reduit: etape > 0, depasse: pages.length > PAGES_MAX_VEPRES }
}

export async function apercu(l, biblio, progres) {
  const { pages, depasse } = await paginer(l, biblio, progres)
  const svg = versApercu(pages)
  svg.depasse = depasse
  return svg
}

export async function pdf(l, biblio, progres = () => {}) {
  const { doc, pages, depasse } = await paginer(l, biblio, progres)
  const blob = await versPdf(doc, pages, (n, t) => progres(`PDF : page ${n}/${t}`))
  const base64 = await new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = ko; r.readAsDataURL(blob) })
  return { blob, base64, pages: pages.length, depasse }
}

export const nomFichier = (l) => `${String(l.titre || 'Livret de chant').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim()}${l.date ? ' ' + l.date : ''}.pdf`
