// Livret des Vêpres : l'office du jour noté par l'AppMesse (data/breviaire/AAAA/MM-JJ/Vespera-gregorien.json,
// tiré de Divinum Officium en grégorien, calendrier propre compris) et sa traduction (Vespera.json, mêmes lignes).
// Chaque ligne de l'office est découpée en pièces : antiennes, psaumes sur leur ton, capitule, hymne, verset,
// Magnificat, oraison, conclusion. Quand Divinum Officium n'a pas la partition d'une antienne (certaines grandes fêtes),
// elle est cherchée dans GregoBase par son texte ; le psaume reste alors en texte.
import { lireFichier } from '../liturgie/source.js'
import { gabc as gabcGregobase, indexChants, plat } from './donnees.js'

const cache = new Map()
const chemin = (iso, f) => `data/breviaire/${iso.slice(0, 4)}/${iso.slice(5, 7)}-${iso.slice(8, 10)}/${f}.json`

/** Office du jour : { g (lignes latines notées ou texte), fr (lignes françaises), titre, titreFr }. */
export async function chargerVepres(iso) {
  if (!cache.has(iso)) {
    cache.set(iso, (async () => {
      const [g, t] = await Promise.all([lireFichier(chemin(iso, 'Vespera-gregorien')).catch(() => null), lireFichier(chemin(iso, 'Vespera'))])
      if (!t && !g) throw new Error('Les Vêpres de ce jour ne sont pas encore dans l’AppMesse.')
      const la = (t?.lignes || []).map((l) => l[0] || '')
      const lat = g?.lignes?.length ? g.lignes : la
      const fr = (t?.lignes || []).map((l) => l[1] || '')
      return { g: lat, la, fr, titre: (g || t).titre || '', titreFr: (t || g).titre_fr || '' }
    })().catch((e) => { cache.delete(iso); throw e }))
  }
  return cache.get(iso)
}

// ─── Lecture du HTML de Divinum Officium ───

const ENTITES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" }
const decoder = (s) => String(s).replace(/&(#?\w+);/g, (t, e) => ENTITES[e] ?? (e[0] === '#' ? String.fromCharCode(e[1] === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : t))

/** Une portion de HTML → lignes { rub (rubrique en tête : « Ant. », « Psalmus 109 », « ℣. »…), titre, t (texte) }. */
function lignesHtml(html) {
  return String(html).split(/<br\s*\/?>/i).map((l) => {
    const titre = /^\s*<span class="do-titre"><b><i>[^<]{2,}<\/i><\/b><\/span>/.test(l)
    const m = l.match(/^\s*<span class="do-rubr"><i>([^<]*)<\/i><\/span>/)
    const rub = m ? decoder(m[1]).trim() : ''
    let t = m ? l.slice(m[0].length) : l
    if (titre) t = ''
    t = t.replace(/<span class="do-petit">[^<]*<\/span>/g, '')        // numéros de versets
      .replace(/<span class="do-titre"><b><i>([^<]*)<\/i><\/b><\/span>/g, '$1')   // lettrines
      .replace(/<span class="do-rubr"><b><i>([^<]*)<\/i><\/b><\/span>/g, '$1')
      .replace(/<span class="do-rubr">✠<\/span>/g, '+')   // signe de croix (✠ absent des polices du PDF)
      .replace(/<[^>]+>/g, '').replace(/\{[^}]*\}/g, '').replace(/^\s*\[\d+\]\s*/, '')
    return { rub, titre, t: decoder(t).replace(/\s+/g, ' ').trim() }
  })
}

/** Ligne de l'office → jetons : { lignes } (texte) ou { gabc } (partition). */
function jetons(cellule) {
  return String(cellule).split(/(<div class="gabc">[\s\S]*?<\/div>)/).filter((x) => x.trim()).map((x) =>
    x.startsWith('<div class="gabc">') ? { gabc: decoder(x.slice(18, -6)) } : { lignes: lignesHtml(x) })
}

const texteGabc = (g) => (g.includes('%%') ? g.split('%%').slice(1).join('%%') : g).replace(/\([^)]*\)/g, '').replace(/[*_^{}]/g, '').replace(/\s+/g, ' ').trim()
const nomGabc = (g) => ((g.match(/(?:^|;)\s*name:\s*([^;\n]*)/m) || [])[1] || '').trim()

// Sections de l'office (titre latin de Divinum Officium → titre français)
const SECTIONS = [[/^Incipit/, 'Introduction'], [/^Psalmi/, 'Psaumes'], [/^Capitulum|^Versus/, 'Capitule'], [/^Canticum: Magnificat/, 'Magnificat'],
  [/^Preces/, 'Prières'], [/^Oratio/, 'Oraison'], [/^Conclusio/, 'Conclusion'], [/^Commemoratio/, 'Mémoire']]
const RE_PSAUME = /^(Psalmus|Canticum)\b/
const RE_REF = /\d+:\d+/

/**
 * Découpe l'office en pièces du livret. Chaque pièce :
 * { cle, type: 'gabc' | 'texte', titre, latin, ref, src: [ligne, n] (partition de l'office) ou gregobase (id),
 *   psaume, versetsTexte (psaume sans partition), texteLa, trad, actif }
 */
export async function composerVepres(iso) {
  const o = await chargerVepres(iso)
  const pieces = []
  const vus = new Set()
  let nPsaume = 0, nAnt = 0, sectionPrec = null
  const ajoute = (p) => {
    let cle = p.cle || p.titre
    for (let k = 2; vus.has(cle); k++) cle = `${p.cle || p.titre} ${k}`
    vus.add(cle)
    pieces.push({ actif: true, ...p, cle })
    return pieces[pieces.length - 1]
  }
  for (let i = 0; i < o.g.length; i++) {
    const js = jetons(o.g[i])
    const tete = js[0]?.lignes?.find((l) => l.titre)
    const brut = String(o.g[i]).match(/<span class="do-titre"><b><i>([^<]{2,})<\/i><\/b><\/span>/)
    const titreSection = brut ? decoder(brut[1]) : ''
    if (/\{omittitur\}|\{omittuntur\}/.test(o.g[i]) || /^Preces/.test(titreSection) || /^Preces/.test(String(o.g[i]))) continue
    // une ligne sans titre continue la section précédente (psaumes 2 à 5)
    const section = (SECTIONS.find(([re]) => re.test(titreSection)) || [null, null])[1] || (tete ? titreSection : sectionPrec)
    sectionPrec = section
    let rub = '', antDeLaLigne = null, apresHymne = false, nGabc = 0, psaumeTexte = null, nConclu = 0
    let memoire = '', note = '', hymneTexte = null, strophe = false
    const ajouteIci = (x) => {
      if (note) { x.ref = [x.ref, note].filter(Boolean).join(' · '); note = '' }
      if (memoire) { x.titre = `Mémoire : ${x.titre.replace(/^Antienne.*/, 'antienne').replace(/^Oraison$/, 'verset').toLowerCase()}`; x.latin = memoire.replace(/^Commemoratio\s*/, '') }
      return ajoute(x)
    }
    const sansPartition = !js.some((j) => j.gabc)
    if (sansPartition && !/Psaumes|Magnificat/.test(section || '')) {
      // ligne sans aucune partition (rare) : en texte, d'un seul tenant
      const t = js.flatMap((j) => j.lignes || []).filter((l) => !l.titre && l.t).map((l) => (/^[℣℟]/.test(l.rub) ? l.rub + ' ' : '') + l.t).join(' ')
      if (t) ajoute({ cle: section || 'Texte', type: 'texte', titre: section || 'Texte', latin: titreSection, texteLa: t, ligne: i })
      continue
    }
    for (const j of js) {
      if (j.lignes) {
        for (const l of j.lignes) {
          if (l.titre) continue
          if (/^Commemoratio/.test(l.rub)) { memoire = l.rub; rub = ''; continue }
          if (l.rub.length > 30 && !RE_PSAUME.test(l.rub)) { note = /flex/.test(l.rub) ? 'Première strophe à genoux' : l.rub; continue }   // rubrique
          if (l.rub && !(RE_REF.test(l.rub) && RE_PSAUME.test(rub))) rub = l.rub   // la référence (Luc. 1:46-55) suit le titre du cantique
          // hymne en texte (pas de partition)
          if (/^Hymn/.test(rub) && !l.rub?.startsWith('Hymn') && (l.t || hymneTexte)) {
            if (!l.t) { strophe = true; continue }
            if (!hymneTexte) hymneTexte = ajouteIci({ cle: 'Hymne', type: 'texte', titre: 'Hymne', latin: '', texteLa: '', hymne: true, ligne: i })
            hymneTexte.texteLa += (hymneTexte.texteLa ? (strophe ? '\n' : ' / ') : '') + l.t
            strophe = false
            continue
          }
          // antienne ou psaume en texte (pas de partition dans Divinum Officium)
          if (l.rub === 'Ant.' && l.t) {
            psaumeTexte = null
            const t = l.t.replace(/\s*\*\s*/, ' * ')
            if (antDeLaLigne && plat(antDeLaLigne.texteLa).replace(/\W/g, '').startsWith(plat(t).replace(/\W/g, '').slice(0, 30))) continue   // reprise
            antDeLaLigne = ajouteIci({ cle: `Antienne ${++nAnt}`, type: 'texte', titre: section === 'Magnificat' ? 'Antienne du Magnificat' : `Antienne ${nPsaume + 1}`, latin: '', texteLa: t, ligne: i, antienne: true })
            rub = ''
          } else if (RE_PSAUME.test(l.rub) && !/Tonus/.test(l.rub)) {
            psaumeTexte = ajoute(psaumeDe(l.rub, ++nPsaume, i, { type: 'texte', versetsTexte: [], ref: 'Sur le ton de l’antienne (pas de partition dans l’office)' }))
          } else if (psaumeTexte && l.t && !RE_REF.test(l.rub) && !(l.rub && !/^[℣℟]/.test(l.rub))) {
            psaumeTexte.versetsTexte.push((/^[℣℟]/.test(l.rub) ? '' : '') + l.t)
          }
        }
        continue
      }
      // partition
      if (hymneTexte) { hymneTexte = null; rub = ''; apresHymne = true }
      const g = j.gabc, n = nGabc++
      const nom = nomGabc(g)
      if (rub === 'Ant.') {
        if (antDeLaLigne && (nom ? nom === antDeLaLigne.nom : texteGabc(g).slice(0, 40) === antDeLaLigne.debut)) { rub = ''; continue }   // reprise
        antDeLaLigne = ajouteIci({ cle: `Antienne ${++nAnt}`, type: 'gabc', titre: section === 'Magnificat' ? 'Antienne du Magnificat' : `Antienne ${nPsaume + 1}`,
          latin: '', src: [i, n], nom, debut: texteGabc(g).slice(0, 40), antienne: true, ligne: i })
      } else if (RE_PSAUME.test(rub)) {
        ajouteIci(psaumeDe(rub, ++nPsaume, i, { type: 'gabc', src: [i, n] }))
      } else if (/^Hymn/.test(rub)) {
        ajouteIci({ cle: 'Hymne', type: 'gabc', titre: 'Hymne', latin: nom.replace(/\s*\(.*$/, ''), src: [i, n], ligne: i, hymne: true })
        apresHymne = true
      } else if (section === 'Introduction') {
        ajouteIci({ cle: 'Introduction', type: 'gabc', titre: 'Deus in adjutorium', latin: 'Introduction', src: [i, n], ligne: i })
      } else if (section === 'Capitule') {
        if (!apresHymne && RE_REF.test(rub)) ajouteIci({ cle: 'Capitule', type: 'gabc', titre: 'Capitule', latin: '', ref: rub, src: [i, n], ligne: i })
        else ajouteIci({ cle: 'Verset', type: 'gabc', titre: 'Verset', latin: '', src: [i, n], ligne: i })
      } else if (section === 'Oraison') {
        ajouteIci({ cle: 'Oraison', type: 'gabc', titre: 'Oraison', latin: '', src: [i, n], ligne: i })
      } else if (section === 'Conclusion') {
        const t = texteGabc(g)
        const titre = /Benedic[aá]mus/.test(t) ? 'Benedicamus Domino' : /Fid[eé]lium/.test(t) ? 'Fidelium animæ' : nConclu ? 'Conclusion' : 'Domine, exaudi'
        nConclu++
        ajouteIci({ cle: titre, type: 'gabc', titre, latin: '', src: [i, n], ligne: i })
      } else {
        ajouteIci({ cle: section || 'Pièce', type: 'gabc', titre: section || 'Pièce', latin: titreSection, src: [i, n], ligne: i })
      }
      rub = ''
    }
  }
  // Antiennes sans partition dans l'office : chercher la mélodie dans GregoBase par le texte
  const aChercher = pieces.filter((p) => p.antienne && p.type === 'texte')
  if (aChercher.length) {
    const chants = await indexChants().catch(() => null)
    if (chants) {
      const ants = [...chants.values()].filter((c) => c.p === 'an')
      for (const p of aChercher) {
        const id = antienneGregobase(ants, p.texteLa)
        if (id) Object.assign(p, { type: 'gabc', gregobase: id, ref: 'Partition GregoBase retrouvée par le texte' })
      }
    }
  }
  // Deus in adjutorium, capitule et oraison : en texte, latin | français (le célébrant les chante seul)
  for (const p of pieces) if (['Introduction', 'Capitule', 'Oraison'].includes(p.cle)) Object.assign(p, { type: 'texte', sansNotes: true })
  traduire(pieces, o.fr, o.la)
  // retirés du livret (choix de la paroisse) : Domine exaudi, Fidelium animæ, mémoires
  for (let k = pieces.length - 1; k >= 0; k--) {
    const x = pieces[k]
    if (['Domine, exaudi', 'Fidelium animæ'].includes(x.cle) || /^Mémoire/.test(x.titre)) pieces.splice(k, 1)
    else if (x.cle === 'Introduction') x.sansTitre = true   // Deus in adjutorium : le texte seul, sans titre
  }
  for (const p of pieces) { delete p.nom; delete p.debut }
  return {
    genre: 'vepres', messeId: 'Vespera/' + iso, date: iso,
    titre: o.titreFr ? `Vêpres · ${o.titreFr}` : 'Vêpres', titreLa: (o.titre || '').split('~')[0].trim(),
    psaumes: 'compact', traductions: true, tailleOraisons: 11.5, pieces, soustitre: ''
  }
}

function psaumeDe(rub, n, ligne, o) {
  const num = (rub.match(/^Psalmus\s+(\d+)/) || [])[1]
  const ton = (rub.match(/Tonus:\s*([^;]+)/) || [])[1]?.trim()
  const magnificat = /^Canticum/.test(rub)
  return {
    cle: magnificat ? 'Magnificat' : `Psaume ${num || n}`, titre: magnificat ? 'Magnificat' : `Psaume ${num || ''}`.trim(),
    latin: magnificat ? 'Cantique de la Vierge Marie' : '', ref: ton ? `Ton ${ton.replace(/^(\d)\s*/, '$1 ')}` : '', psaume: true, ligne, ...o
  }
}

const RANG_EDITION = (v) => (/^Solesmes 1961/.test(v) ? 0 : /^Solesmes$/.test(v) ? 1 : /^Solesmes/.test(v) ? 2 : /^Vatican/.test(v) ? 3 : 9)
/** Antienne GregoBase dont l'incipit est le début du texte (le plus long incipit, puis la meilleure édition). */
function antienneGregobase(ants, texte) {
  const t = plat(texte).replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim()
  let best = null
  for (const c of ants) {
    const inc = plat(c.i).replace(/\(.*?\)/g, '').replace(/\.\.\..*$/, '').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim()
    if (inc.split(' ').length < 2 || !t.startsWith(inc + ' ') && t !== inc) continue
    const score = [inc.length, -RANG_EDITION(c.v), -c.id]
    if (!best || score[0] > best.s[0] || (score[0] === best.s[0] && (score[1] > best.s[1] || (score[1] === best.s[1] && score[2] > best.s[2])))) best = { id: c.id, s: score }
  }
  return best?.id || null
}

const R_ANT = /^Ant\./, R_PS = /^(Psalmus|Canticum|Psaume|Cantique)/, R_HYM = /^Hymn/, R_COMM = /^Comm[eé]mor/

/**
 * Une ligne de l'office (latin ou français, en texte) → pour chaque pièce, le passage qui lui revient :
 * { ant (texte), versets [..] (psaume), strophes [..] (hymne), lignes [..] (le reste, ℣. ℟. compris) }.
 */
function partager(ps, html) {
  const L = lignesHtml(html || '').filter((l) => !l.titre)
  const out = new Map()
  let c = 0
  const texte = (l) => ((/^[℣℟]/.test(l.rub) ? l.rub + ' ' : '') + l.t).trim()
  for (const p of ps) {
    const r = {}
    out.set(p, r)
    if (p.antienne) {
      const k = L.findIndex((l, x) => x >= c && R_ANT.test(l.rub))
      if (k >= 0) { r.ant = L[k].t.replace(/\s*\*\s*/, ' '); c = k + 1 }
    } else if (p.psaume) {
      let k = L.findIndex((l, x) => x >= c && R_PS.test(l.rub))
      if (k < 0) k = c - 1
      r.versets = []
      for (k = k + 1; k < L.length && !R_ANT.test(L[k].rub) && !R_COMM.test(L[k].rub); k++) if (L[k].t && !RE_REF.test(L[k].rub)) r.versets.push(texte(L[k]).replace(/^[℣℟]\.\s*/, ''))
      c = k
    } else if (p.hymne) {
      let k = L.findIndex((l, x) => x >= c && R_HYM.test(l.rub))
      if (k >= 0) {
        r.strophes = [[]]
        for (k = k + 1; k < L.length && L[k].rub !== '℣.' && !R_ANT.test(L[k].rub); k++) {
          if (L[k].rub && L[k].rub.length > 30) continue   // rubrique (« Prima stropha… »)
          if (!L[k].t) { if (r.strophes[r.strophes.length - 1].length) r.strophes.push([]); continue }
          r.strophes[r.strophes.length - 1].push(L[k].t)
        }
        r.strophes = r.strophes.filter((x) => x.length).map((x) => x.join('\n'))   // un vers par ligne
        c = k
      }
    } else {
      // introduction, capitule, verset, oraison, conclusion : jusqu'au ℣. qui suit un ℟., ou à la pièce suivante
      r.lignes = []
      let rep = false
      for (; c < L.length; c++) {
        const l = L[c]
        if (R_ANT.test(l.rub) || R_HYM.test(l.rub) || R_PS.test(l.rub) || R_COMM.test(l.rub)) break
        if (l.rub === '℣.' && rep) break
        if (l.rub === '℟.') rep = true
        if (l.t) r.lignes.push(texte(l))
      }
    }
  }
  return out
}

/** Oraison : le texte seul (sans ℣. ℟., Orémus, conclusion « Per Dóminum… » ni Amen). */
function corpsOraison(lignes) {
  const l = (lignes || []).filter((x) => !/^[℣℟]/.test(x))
  const k = l.findIndex((x) => /^(Or[ée]mus|Prions)\b/i.test(x))
  const corps = k >= 0 ? l.slice(k + 1) : l
  const sansConclusion = corps.length > 1 ? corps.slice(0, -1) : corps
  return sansConclusion.length ? sansConclusion : corps
}

/** Traductions (et texte latin des pièces sans notes) : chaque pièce prend le passage de sa ligne. */
function traduire(pieces, fr, la) {
  const parLigne = new Map()
  pieces.forEach((p) => { if (!parLigne.has(p.ligne)) parLigne.set(p.ligne, []); parLigne.get(p.ligne).push(p) })
  for (const [i, ps] of parLigne) {
    const f = partager(ps, fr[i]), l = partager(ps, la[i])
    for (const p of ps) {
      const x = f.get(p) || {}
      if (p.antienne) p.trad = x.ant || ''
      else if (p.psaume) { p.tradVersets = x.versets || []; p.trad = p.tradVersets.join('\n') }
      else if (p.hymne) { p.tradStrophes = x.strophes || []; p.trad = p.tradStrophes.join('\n\n') }
      else { p.lignesFr = x.lignes || []; p.trad = p.lignesFr.join(' ') }
      if (p.sansNotes) p.lignesLa = l.get(p)?.lignes || []
      if (p.cle === 'Oraison') { p.lignesLa = corpsOraison(p.lignesLa); p.lignesFr = corpsOraison(p.lignesFr); p.trad = p.lignesFr.join(' ') }
    }
  }
}

// ─── Sources des partitions ───

/** GABC brut d'une pièce (office ou GregoBase). */
export async function gabcVepres(l, p) {
  if (p.gregobase) return gabcGregobase(p.gregobase)
  if (!p.src) return null
  const o = await chargerVepres(l.date)
  const js = jetons(o.g[p.src[0]] || '').filter((j) => j.gabc)
  return js[p.src[1]]?.gabc || null
}

const RE_VERSET = /\s*(?:\^?(\d+)\.\^?|V\/\.|R\/\.)\s*\(::\)/g

/** En-tête de Divinum Officium (parfois sur une ligne, « annotation8.G* ») → en-tête propre pour Exsurge. */
export function nettoyerEnTete(g) {
  if (!g.includes('%%')) return g
  const [tete, ...reste] = g.split('%%')
  const champs = tete.split(/;\s*|\n/).map((x) => x.trim()).filter(Boolean).map((x) => x.replace(/^annotation(?=\d)/, 'annotation:'))
    .filter((x) => /^(annotation|initial-style|centering-scheme|mode):/.test(x))
  return champs.map((x) => x + ';').join('\n') + '\n%%\n' + reste.join('%%').trim()
}

/**
 * Psaume noté → { ton (GABC du premier verset), versets: [{ num, runs: [{ s, st: 'normal'|'bold'|'italic' }] }] }.
 * Repères de Divinum Officium : *syllabe* accent (gras), _syllabe_ préparation (italique), * médiante, † flexe.
 */
export function decouperPsaume(source) {
  const pos = source.indexOf('%%')
  if (pos < 0) return null
  const corps = source.slice(pos + 2)
  const re = new RegExp(RE_VERSET.source, 'g')
  const debut = corps.search(re)
  if (debut < 0) return null
  const ton = source.slice(0, pos + 2) + corps.slice(0, debut) + ' (::)'
  const blocs = [{ num: '1', txt: corps.slice(0, debut).replace(/^\s*\([a-z]\d\)/, '') }]   // le 1er verset (porte aussi le ton)
  let m, dernier = null
  re.lastIndex = 0
  while ((m = re.exec(corps))) {
    if (dernier) blocs.push({ num: dernier.num, txt: corps.slice(dernier.fin, m.index) })
    dernier = { num: m[1] || '', fin: re.lastIndex, vr: /V\/|R\//.test(m[0]) }
  }
  if (dernier) blocs.push({ num: dernier.num, txt: corps.slice(dernier.fin) })
  const versets = blocs.map((b) => {
    const t = b.txt.replace(/\*\(:\)/g, '\uE001').replace(/\^†\^|†\([^)]*\)/g, '\uE002').replace(/\([^)]*\)/g, '').replace(/\^[^^]*\^/g, '').replace(/\s+/g, ' ').trim()
    const runs = []
    const re2 = /\*([^*\s]+)\*|_([^_\s]+)_/g
    let k = 0, x
    const pousse = (s, st) => { s = s.replace(/\uE001/g, '*').replace(/\uE002/g, '†').replace(/[{}]/g, ''); if (s) runs.push({ s, st }) }
    while ((x = re2.exec(t))) { pousse(t.slice(k, x.index), 'normal'); pousse(x[1] || x[2], x[1] ? 'bold' : 'italic'); k = re2.lastIndex }
    pousse(t.slice(k), 'normal')
    return { num: b.num, runs }
  }).filter((v) => v.runs.length)
  return { ton, versets }
}

/** Hymne notée → une source par strophe (même clé ; lettrine et annotation sur la 1re seulement), Amen avec la dernière. */
export function strophesHymne(source) {
  const pos = source.indexOf('%%')
  if (pos < 0) return [source]
  const tete = source.slice(0, pos).trim(), corps = source.slice(pos + 2).trim()
  const cle = (corps.match(/^\(([cf]b?\d)\)/) || [])[1]
  const morceaux = corps.split(/\s*\d+\.\s*\(::\)\s*/)
  if (!cle || morceaux.length < 2) return [source]
  return morceaux.map((m, k) => {
    let c = m.trim()
    if (k) c = `(${cle}) ` + c
    if (!/\(::\)\s*$/.test(c)) c += ' (::)'
    return (k ? 'initial-style:0;' : tete) + '\n%%\n' + c
  })
}

/** Lignes à deux colonnes (latin | français) : psaume (versets) ou pièce sans notes (lignes). */
export function colonnesVepres(p, versets) {
  if (p.sansNotes) {
    const la = p.lignesLa?.length ? p.lignesLa : [p.texteLa || ''], fr = p.lignesFr || []
    return Array.from({ length: Math.max(la.length, fr.length) }, (_, i) => ({ num: '', la: [{ s: la[i] || '', st: 'normal' }], fr: fr[i] || '' }))
  }
  const v = versets || versetsTexte(p), fr = p.tradVersets || []
  const lignes = v.map((x, i) => ({ num: x.num, la: x.runs, fr: i === v.length - 1 ? fr.slice(i).join(' ') : fr[i] || '' }))
  return versets ? lignes.slice(1) : lignes   // psaume noté : le 1er verset est déjà sous la portée (sa traduction : tradTon)
}

/** Traduction du 1er verset d'un psaume noté (placée sous la portée). */
export const tradTon = (p) => (p.tradVersets || [])[0] || ''

/** Psaume en texte (sans partition) → versets sans repères. */
export const versetsTexte = (p) => (p.versetsTexte || []).map((t, i) => ({ num: /^(Gl[óo]ria Patri|Sicut erat)/.test(t) ? '' : String(i + 1), runs: [{ s: t, st: 'normal' }] }))
