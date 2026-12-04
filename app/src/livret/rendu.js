// Gravure (Exsurge), aperçu A4 et PDF vectoriel (jsPDF + svg2pdf), avec la même mise en page des deux côtés.
// Polices : EB Garamond et Cinzel, réduites et rangées dans public/livret/ (disponibles hors ligne).
import { chargerExsurge } from '../liturgie/exsurge.js'

const PT = 25.4 / 72
export const LARG_SVG = 720
const ROUGE = [179, 18, 43], VIOLET = [91, 42, 110], GRIS = [95, 90, 100], NOIR = [20, 20, 24]
const POLICES = [['ebg-r.ttf', 'EBGaramond', 'normal', 'EB Garamond Livret', 'normal', '400'], ['ebg-i.ttf', 'EBGaramond', 'italic', 'EB Garamond Livret', 'italic', '400'],
  ['ebg-b.ttf', 'EBGaramond', 'bold', 'EB Garamond Livret', 'normal', '700'], ['cinzel.ttf', 'Cinzel', 'normal', 'Cinzel Livret', 'normal', '400']]
export const SERIF = "'EB Garamond Livret', 'EB Garamond', 'Cormorant Garamond', Georgia, serif"
export const TITRE = "'Cinzel Livret', Cinzel, 'Cormorant Garamond', serif"

let polices = null
/** Charge les polices dans la page (aperçu, gravure) et en base64 (PDF). */
export function chargerPolices() {
  if (!polices) {
    polices = (async () => {
      const b64 = {}
      for (const [f, , , famille, style, weight] of POLICES) {
        const buf = await (await fetch(`./livret/${f}`)).arrayBuffer()
        try { const ff = new FontFace(famille, buf.slice(0), { style, weight }); await ff.load(); document.fonts.add(ff) } catch { /* police système */ }
        let s = ''; const u = new Uint8Array(buf)
        for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000))
        b64[f] = btoa(s)
      }
      return b64
    })().catch((e) => { polices = null; throw e })
  }
  return polices
}

/** Grave une partition dans `boite` (largeur de la boîte, ou `largeur`). */
export async function dessiner(boite, source, largeur) {
  const exsurge = await chargerExsurge()
  const ctxt = new exsurge.ChantContext()
  ctxt.lyricTextFont = ctxt.dropCapTextFont = ctxt.annotationTextFont = SERIF
  ctxt.lyricTextSize *= 1.2
  ctxt.spaceBetweenSystems = 0
  const tete = (source.match(/^annotation:\s*([^;]*);/m) || [])[1]
  const lettrine = !/initial-style:\s*0/.test(source)
  const mapping = exsurge.Gabc.createMappingsFromSource(ctxt, source)
  const score = new exsurge.ChantScore(ctxt, mapping, lettrine)
  if (lettrine && tete) score.annotation = new exsurge.Annotation(ctxt, tete)
  await new Promise((fin) => score.performLayoutAsync(ctxt, () =>
    score.layoutChantLines(ctxt, largeur || boite.clientWidth || 700, () => { boite.innerHTML = score.createSvg(ctxt); fin() })))
  const svg = boite.querySelector('svg')
  raccourcirDernierePortee(svg)
  return svg
}

/** La dernière ligne s'arrête à la double barre : la portée ne court plus, vide, jusqu'au bord. */
function raccourcirDernierePortee(svg) {
  const lignes = svg ? svg.querySelectorAll('g.chantLine') : []
  const g = lignes[lignes.length - 1]
  if (!g) return
  let fin = 0
  for (const el of g.querySelectorAll(':scope > g.ChantNotationElement')) {
    const tx = +((el.getAttribute('transform') || '').match(/translate\(([-\d.]+)/) || [])[1] || 0
    let bb = null
    try { bb = el.getBBox() } catch { /* hors du document */ }
    if (bb) fin = Math.max(fin, tx + bb.x + bb.width)
  }
  if (!fin) return
  g.querySelectorAll(':scope > line.staffLine').forEach((l) => {
    if (+l.getAttribute('x2') > fin + 2) l.setAttribute('x2', String(Math.ceil(fin + 1)))
  })
}

/** Partition gravée à 720 px et préparée pour svg2pdf (glyphes recopiés, couleurs explicites, viewBox). */
export async function svgPourPdf(source, largeur = LARG_SVG) {
  const boite = document.createElement('div')
  boite.style.cssText = `position:absolute;left:-10000px;top:0;width:${largeur}px`
  document.body.appendChild(boite)
  try {
    const svg = await dessiner(boite, source, largeur)
    const NS = 'http://www.w3.org/2000/svg'
    // hauteur de chaque ligne de portée (pour couper une longue pièce entre deux pages)
    const haut = svg.getBoundingClientRect().top
    const lignes = [...svg.querySelectorAll('g.chantLine')].map((g) => { const r = g.getBoundingClientRect(); return [r.top - haut, r.bottom - haut] })
    svg.querySelectorAll('text').forEach((tx) => {
      let s = (tx.getAttribute('style') || '').replace(/font-family:[^;]*;?/, 'font-family:EBGaramond;')
      if (tx.classList.contains('dropCap')) s += 'fill:#b3122b;'
      s = s.replace('fill:#f00', 'fill:#b3122b')
      if (!/fill:/.test(s)) tx.setAttribute('fill', '#000')
      tx.setAttribute('style', s)
    })
    svg.querySelectorAll('use').forEach((u) => {
      const id = (u.getAttribute('xlink:href') || u.getAttribute('href') || '').slice(1)
      const src = id && svg.querySelector(`[id="${id}"]`)
      const g = document.createElementNS(NS, 'g')
      let tr = `translate(${+(u.getAttribute('x') || 0)},${+(u.getAttribute('y') || 0)})`
      if (u.getAttribute('transform')) tr = u.getAttribute('transform') + ' ' + tr
      g.setAttribute('transform', tr)
      if (u.getAttribute('fill')) g.setAttribute('fill', u.getAttribute('fill'))
      if (src) { const c = src.cloneNode(true); c.removeAttribute('id'); g.appendChild(c) }
      u.replaceWith(g)
    })
    svg.querySelectorAll('defs').forEach((d) => d.remove())
    svg.querySelectorAll('path:not([fill])').forEach((p) => p.setAttribute('fill', '#000'))
    const w = +svg.getAttribute('width'), h = +svg.getAttribute('height')
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`)
    svg.remove()
    return { svg, w, h, lignes: lignes.length ? lignes : [[0, h]] }
  } finally { boite.remove() }
}

/** Bornes verticales (px de la partition) des lignes a..b-1. */
function bornes(p, a, b) {
  const L = p.lignes, n = L.length
  const y0 = a <= 0 ? 0 : (L[a - 1][1] + L[a][0]) / 2
  const y1 = b >= n ? p.h : (L[b - 1][1] + L[b][0]) / 2
  return [Math.max(0, y0), Math.min(p.h, y1)]
}

/** Partition réduite aux lignes a..b-1 (pour svg2pdf). */
function morceau(p, a, b) {
  if (a === 0 && b >= p.lignes.length) return p.svg
  p.morceaux = p.morceaux || {}
  const k = a + '-' + b
  if (!p.morceaux[k]) {
    const s = p.svg.cloneNode(true)
    const groupes = [...s.querySelectorAll('g.chantLine')]
    groupes.forEach((g, i) => { if (i < a || i >= b) g.remove() })
    const [y0, y1] = bornes(p, a, b)
    s.setAttribute('viewBox', `0 ${y0} ${p.w} ${y1 - y0}`)
    s.setAttribute('height', String(y1 - y0))
    p.morceaux[k] = s
  }
  return p.morceaux[k]
}

async function nouveauDoc() {
  const b64 = await chargerPolices()
  const { jsPDF } = await import('jspdf')
  await import('svg2pdf.js')
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  for (const [f, nom, style] of POLICES) { doc.addFileToVFS(f, b64[f]); doc.addFont(f, nom, style) }
  return doc
}

/** Texte enrichi (gras, italique) → lignes de segments placés { s, st, x } (x en mm depuis le début de ligne). */
function envelopper(doc, runs, size, largeur, justifier = false) {
  const mots = []
  let cur = []
  for (const r of runs) {
    for (const pt of String(r.s).split(/(\s+)/)) {
      if (/^\s+$/.test(pt)) { if (cur.length) mots.push(cur); cur = [] } else if (pt) cur.push({ s: pt, st: r.st })
    }
  }
  if (cur.length) mots.push(cur)
  const larg = (seg) => { doc.setFont('EBGaramond', seg.st); doc.setFontSize(size); return doc.getTextWidth(seg.s) }
  doc.setFont('EBGaramond', 'normal'); doc.setFontSize(size)
  const esp = doc.getTextWidth(' ')
  // lignes de mots (chaque mot : segments placés), puis justification : l'espace restant réparti entre les mots
  const lignes = []
  let ligne = [], x = 0
  for (const m of mots) {
    const w = m.reduce((a, sg) => a + larg(sg), 0)
    if (ligne.length && x + esp + w > largeur) { lignes.push({ mots: ligne, w: x }); ligne = []; x = 0 }
    if (ligne.length) x += esp
    const mot = []
    for (const sg of m) { mot.push({ ...sg, x }); x += larg(sg) }
    ligne.push(mot)
  }
  if (ligne.length) lignes.push({ mots: ligne, w: x, derniere: true })
  return lignes.map((lg) => {
    const ecart = justifier && !lg.derniere && lg.mots.length > 1 ? (largeur - lg.w) / (lg.mots.length - 1) : 0
    return lg.mots.flatMap((mot, i) => mot.map((sg) => ({ ...sg, x: sg.x + i * ecart })))
  })
}

/**
 * Mise en page commune à l'aperçu et au PDF.
 * entete : { titre, sousTitre } ; blocs : [{ titre, latin, couleur ('rouge'|'noir'), ref, partition: {svg,w,h} | null, texte, trad }]
 * o : { tailleOraisons, traductions, marge (mm, 16 par défaut), esp (facteur des espacements), t (facteur des textes) }
 * Renvoie des pages d'opérations (texte, trait, partition) en mm.
 */
export function mettreEnPage(doc, entete, blocs, o) {
  const M = o.marge || 16, ESP = o.esp || 1, T = o.t || 1
  const L = M, R = 210 - M, LW = R - L, HAUT = Math.max(9, M), BAS = 297 - M
  const pages = [[]]
  let ops = pages[0], y = HAUT
  const txt = (s, x, yy, f, st, size, c, a = 'left') => ops.push({ t: 'text', s, x, y: yy, f, st, size, c, a })
  const police = (f, st, size) => { doc.setFont(f, st); doc.setFontSize(size) }
  txt(entete.titre, 105, y + 6, 'Cinzel', 'normal', 20, NOIR, 'center')
  police('Cinzel', 'normal', 20)
  if (doc.getTextWidth(entete.titre) > LW) ops[ops.length - 1].size = Math.max(13, 20 * LW / doc.getTextWidth(entete.titre))
  if (entete.sousTitre) txt(entete.sousTitre, 105, y + 13, 'EBGaramond', 'italic', 11.5, VIOLET, 'center')
  y += 22
  for (const b of blocs) {
    let hScore = 0
    // hymne : strophe notée à gauche (64 %), traduction en vers à droite
    const cote = !!(b.tradCote && b.partition && o.traductions && b.trad), wS = LW * (b.ratio || 0.64), xT = L + wS + 5, wT = LW - wS - 5
    const ech = b.partition ? (cote ? wS : LW) / b.partition.w : 1
    if (b.partition) hScore = b.partition.h * ech
    const tLa = o.tailleOraisons * T, ilLa = tLa * PT * 1.3
    police('EBGaramond', 'normal', tLa)
    const lignesLa = b.texte ? doc.splitTextToSize(b.texte, LW) : []
    let tTr = b.texte ? Math.max(8.5, tLa - 2) : o.tradSuitTexte ? Math.max(8, tLa - 1.5) : Math.max(8, 9.5 * T)
    const xTr = b.tradVers ? 10 : o.sansTraits ? 0 : 3
    if (b.tradVers) tTr = Math.max(9, (o.tailleOraisons - 1) * T)   // traduction de l'hymne
    police('EBGaramond', 'italic', tTr)
    const ilTr = tTr * PT * (b.tradVers ? 1.3 : 1.22)
    const lignesTr = o.traductions && b.trad ? doc.splitTextToSize(b.trad, cote ? wT : LW - xTr - 1) : []
    // deux colonnes : latin (texte pointé des psaumes) | français, ligne à ligne
    const tV = o.tailleOraisons * T, ilV = tV * PT * 1.28, tF = Math.max(8, tV - 1.5), ilF = tF * PT * 1.25
    const deuxCol = o.traductions && (b.colonnes || []).some((c) => c.fr)
    const NUM = (b.colonnes || []).some((c) => c.num) ? 5 : 0, GAP = 6
    const wLa = deuxCol ? (LW - GAP) * 0.53 : LW, xFr = L + wLa + GAP, wFr = LW - wLa - GAP
    const rangs = (b.colonnes || []).map((c) => {
      const la = envelopper(doc, c.la, tV, wLa - NUM, !!o.justifier)
      const fr = deuxCol && c.fr ? envelopper(doc, [{ s: c.fr, st: 'italic' }], tF, wFr, !!o.justifier) : []
      return { num: c.num, la, fr, h: Math.max(la.length * ilV, fr.length * ilF) }
    })
    // traduction du 1er verset d'un psaume, juste sous le ton noté
    police('EBGaramond', 'italic', tF)
    const lignesTon = o.traductions && b.tradTon ? doc.splitTextToSize(b.tradTon, LW) : []
    const hTon = lignesTon.length ? lignesTon.length * ilF + 1.5 : 0
    const hVersets = hTon + rangs.reduce((a, r) => a + r.h + 1.1, rangs.length ? 1.5 : 0)
    const hTete = b.titre ? 7 + (b.ref ? 6.5 : 0) : 0
    const hTexte = lignesLa.length ? lignesLa.length * ilLa + 1.5 : 0
    const hTr = cote ? 0 : lignesTr.length ? lignesTr.length * ilTr + 3 : 0
    if (cote) hScore = Math.max(hScore, lignesTr.length * ilTr + 2)
    const nouvellePage = () => { ops = []; pages.push(ops); y = HAUT }
    if (b.suite) y -= 4   // strophe suivante d'une hymne : collée à la précédente
    const total = hTete + hScore + hVersets + hTexte + hTr + 6
    const premiere = b.partition ? (bornes(b.partition, 0, 1)[1]) * ech : 0
    // psaume en colonnes : il peut commencer en bas de page si le ton et trois versets y tiennent
    const debutColonnes = rangs.length ? hTete + hScore + 1.5 + rangs.slice(0, 3).reduce((a, r) => a + r.h + 1.1, 0) : 0
    if (rangs.length && y + total > BAS && y > HAUT + 1 && y + debutColonnes > BAS) nouvellePage()
    else if (!rangs.length && y + total > BAS && y > HAUT + 1 && (total <= BAS - HAUT || y + hTete + premiere > BAS)) nouvellePage()
    if (b.titre) {
      txt(b.titre, L, y + 5, 'Cinzel', 'normal', 14, b.couleur === 'noir' ? NOIR : ROUGE)
      if (b.latin) { police('Cinzel', 'normal', 14); txt(b.latin, L + doc.getTextWidth(b.titre) + 3, y + 5, 'EBGaramond', 'italic', 11, GRIS) }
      y += 7
      if (b.ref) { txt(b.ref, L, y + 2.5, 'EBGaramond', 'normal', 8.5, GRIS); y += 6.5 }
    }
    if (cote) {
      const p = b.partition, hS = p.h * ech
      if (y + hScore > BAS && y > HAUT + 1) nouvellePage()
      ops.push({ t: 'svg', p, a: 0, b: p.lignes.length, x: L, y, w: wS, h: hS })
      lignesTr.forEach((s, j) => txt(s, xT, y + 2 + tTr * PT * 0.95 + j * ilTr, 'EBGaramond', 'italic', tTr, GRIS))
      y += hScore + 3 * ESP
      continue
    }
    if (b.partition) {
      // la partition entière si elle tient, sinon ligne par ligne sur plusieurs pages (jamais réduite)
      const p = b.partition, n = p.lignes.length
      let a = 0
      while (a < n) {
        let k = a
        while (k < n && (bornes(p, a, k + 1)[1] - bornes(p, a, k + 1)[0]) * ech <= BAS - y + 0.01) k++
        if (k === a) {
          if (y > HAUT + 1) { nouvellePage(); continue }
          k = a + 1   // une seule ligne plus haute qu'une page : on la pose quand même
        }
        const [y0, y1] = bornes(p, a, k)
        ops.push({ t: 'svg', p, a, b: k, x: L, y, w: LW, h: (y1 - y0) * ech })
        y += (y1 - y0) * ech
        a = k
        if (a < n) nouvellePage()
      }
    }
    if (lignesTon.length) {
      y += 1
      lignesTon.forEach((s, j) => txt(s, L, y + tF * PT * 0.95 + j * ilF, 'EBGaramond', 'italic', tF, GRIS))
      y += lignesTon.length * ilF + 0.5
    }
    if (rangs.length) {
      y += 1.5
      for (const r of rangs) {
        if (y + r.h > BAS) nouvellePage()
        if (r.num) txt(r.num, L + NUM - 1.5, y + tV * PT * 0.95, 'EBGaramond', 'normal', tV * 0.72, GRIS, 'right')
        r.la.forEach((lg, j) => lg.forEach((sg) => txt(sg.s, L + NUM + sg.x, y + tV * PT * 0.95 + j * ilV, 'EBGaramond', sg.st, tV, NOIR)))
        r.fr.forEach((lg, j) => lg.forEach((sg) => txt(sg.s, xFr + sg.x, y + tF * PT * 0.95 + j * ilF, 'EBGaramond', 'italic', tF, GRIS)))
        if (deuxCol && !o.sansTraits) ops.push({ t: 'line', x1: xFr - GAP / 2, y1: y - 0.6, x2: xFr - GAP / 2, y2: y + r.h + 0.5, c: [205, 198, 210], lw: 0.25 })
        y += r.h + 1.1
      }
    }
    if (lignesTr.length && y + hTr > BAS) nouvellePage()
    if (lignesLa.length) {
      y += 1.5
      lignesLa.forEach((s, j) => txt(s, L, y + tLa * PT * 0.95 + j * ilLa, 'EBGaramond', 'normal', tLa, NOIR))
      y += lignesLa.length * ilLa
    }
    if (lignesTr.length) {
      y += b.tradVers ? 3.5 : 2
      if (!o.sansTraits) ops.push({ t: 'line', x1: L, y1: y, x2: L, y2: y + lignesTr.length * ilTr + 0.5, c: VIOLET, lw: 0.4 })
      lignesTr.forEach((s, j) => txt(s, L + xTr, y + tTr * PT * 0.95 + j * ilTr, 'EBGaramond', 'italic', tTr, GRIS))
      y += lignesTr.length * ilTr + 1
    }
    y += 6 * ESP
  }
  return pages
}

/** Pages → PDF (Blob). */
export async function versPdf(doc, pages, progres = () => {}) {
  for (let n = 0; n < pages.length; n++) {
    if (n) doc.addPage()
    progres(n + 1, pages.length)
    for (const o of pages[n]) {
      if (o.t === 'text') {
        doc.setFont(o.f, o.st); doc.setFontSize(o.size); doc.setTextColor(...o.c)
        doc.text(o.s, o.x, o.y, o.a === 'center' || o.a === 'right' ? { align: o.a } : undefined)
      } else if (o.t === 'line') {
        doc.setDrawColor(...o.c); doc.setLineWidth(o.lw); doc.line(o.x1, o.y1, o.x2, o.y2)
      } else {
        await doc.svg(morceau(o.p, o.a, o.b), { x: o.x, y: o.y, width: o.w, height: o.h })
      }
    }
  }
  return doc.output('blob')
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

/** Pages → SVG A4 (aperçu fidèle : mêmes positions, mêmes polices). */
export function versApercu(pages) {
  const rgb = (c) => `rgb(${c.join(',')})`
  return pages.map((ops) => '<svg viewBox="0 0 210 297" xmlns="http://www.w3.org/2000/svg" style="display:block;width:100%;height:100%">' + ops.map((o) => {
    if (o.t === 'text') {
      const fam = o.f === 'Cinzel' ? TITRE : SERIF
      return `<text x="${o.x}" y="${o.y}" font-family="${esc(fam)}" font-weight="${o.f === 'Cinzel' ? 600 : o.st === 'bold' ? 700 : 400}" font-style="${o.st === 'italic' ? 'italic' : 'normal'}" font-size="${(o.size * PT).toFixed(3)}" fill="${rgb(o.c)}"${o.a === 'center' ? ' text-anchor="middle"' : o.a === 'right' ? ' text-anchor="end"' : ''}>${esc(o.s)}</text>`
    }
    if (o.t === 'line') return `<line x1="${o.x1}" y1="${o.y1}" x2="${o.x2}" y2="${o.y2}" stroke="${rgb(o.c)}" stroke-width="${o.lw}"/>`
    const inner = o.p.svg.innerHTML.replace(/font-family:EBGaramond;/g, `font-family:${SERIF.replace(/"/g, "'")};`)
    const [y0, y1] = bornes(o.p, o.a, o.b)
    return `<svg x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" viewBox="0 ${y0} ${o.p.w} ${y1 - y0}" preserveAspectRatio="xMidYMin meet" overflow="hidden">${inner}</svg>`
  }).join('') + '</svg>')
}

export { nouveauDoc }
