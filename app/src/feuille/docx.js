// Feuille de messe → document Word (.docx), même mise en page que l'aperçu : EB Garamond incorporée, noir et blanc,
// titre sur une ligne, lettrines sur deux lignes, introït gravé à gauche de sa traduction, annonces en page 3, calendrier en page 4.
import { blocsLiturgie, annoncesIncluses, piece, CORPS } from './modele.js'
import { EMPLACEMENTS } from './chants.js'
import { chargerPolices, svgPourPdf } from '../livret/rendu.js'

const F = 'EB Garamond', FAMILLE = "'EB Garamond Livret'", W = 10466, SZ = CORPS * 2
const PX = 96 / 72

async function pngDuCanvas(c) {
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/png'))
  return new Uint8Array(await blob.arrayBuffer())
}

/** Partition gravée (GABC prêt pour Exsurge) → image PNG en noir, polices comprises. */
export async function partitionPng(source, largeurPx = 552) {
  const b64 = await chargerPolices()
  const { svg, w, h } = await svgPourPdf(source, largeurPx)
  svg.querySelectorAll('*').forEach((el) => {
    const s = el.getAttribute('style')
    if (s && /fill:\s*(#b3122b|#f00|red)/i.test(s)) el.setAttribute('style', s.replace(/fill:\s*(#b3122b|#f00|red)/gi, 'fill:#000'))
    if (/^(#b3122b|#f00|red)$/i.test(el.getAttribute('fill') || '')) el.setAttribute('fill', '#000')
  })
  const st = document.createElementNS('http://www.w3.org/2000/svg', 'style')
  st.textContent = `@font-face{font-family:EBGaramond;font-style:normal;src:url(data:font/ttf;base64,${b64['ebg-r.ttf']})}@font-face{font-family:EBGaramond;font-style:italic;src:url(data:font/ttf;base64,${b64['ebg-i.ttf']})}`
  svg.insertBefore(st, svg.firstChild)
  svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  svg.setAttribute('width', w); svg.setAttribute('height', h)
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg))
  const img = new Image()
  await new Promise((ok, ko) => { img.onload = ok; img.onerror = () => ko(new Error('La partition n’a pas pu être dessinée.')); img.src = url })
  await new Promise((r) => setTimeout(r, 60))   // laisse les polices de l'image se charger
  const k = 3, c = document.createElement('canvas')
  c.width = Math.round(w * k); c.height = Math.round(h * k)
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height)
  return { data: await pngDuCanvas(c), w, h }
}

const lettrines = new Map()
/** Capitale en EB Garamond, détourée : { data, w, h, cap } (cap = hauteur de capitale, en pixels de l'image). */
async function lettrinePng(lettre) {
  if (lettrines.has(lettre)) return lettrines.get(lettre)
  const T = 400, c = document.createElement('canvas')
  let x = c.getContext('2d'); x.font = `${T}px ${FAMILLE}`
  const H = x.measureText('H'), m = x.measureText(lettre)
  const cap = Math.ceil(H.actualBoundingBoxAscent), haut = Math.max(cap, Math.ceil(m.actualBoundingBoxAscent)), bas = Math.max(0, Math.ceil(m.actualBoundingBoxDescent))
  const g = Math.ceil(m.actualBoundingBoxLeft), d = Math.ceil(m.actualBoundingBoxRight)
  c.width = Math.max(1, g + d); c.height = haut + bas
  x = c.getContext('2d'); x.font = `${T}px ${FAMILLE}`; x.fillStyle = '#000'; x.fillText(lettre, g, haut)
  const r = { data: await pngDuCanvas(c), w: c.width, h: c.height, cap }
  lettrines.set(lettre, r)
  return r
}

/** Taille du titre (demi-points) : 26 pt au plus, réduite seulement s'il dépasse la largeur du texte. */
export function tailleTitre(texte, max = 26, espace = 1.2) {
  const x = document.createElement('canvas').getContext('2d'); x.font = `1000px ${FAMILLE}`
  const avance = x.measureText(texte).width / 1000, large = (W / 20) * 0.97
  let s = max
  while (s > 10 && avance * s + espace * texte.length > large) s -= 0.5
  return Math.round(s * 2)
}

/** Part du corps (1 = inchangé) à donner à une ligne du calendrier pour qu'elle tienne sur une seule ligne de `largeur` points. */
export const COL_HEURE = 0.15
export function reductionLigne(texte, gras, corps, largeur = (W / 20) * (1 - COL_HEURE)) {
  const x = document.createElement('canvas').getContext('2d'); x.font = `${gras ? '700 ' : ''}100px ${FAMILLE}`
  const l = x.measureText(String(texte || '')).width * corps / 100
  return l <= largeur * 0.98 ? 1 : Math.max(0.5, largeur * 0.98 / l)
}

export async function docxFeuille(f, mise = {}, partition = null) {
  await chargerPolices()
  const D = await import('docx')
  const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, AlignmentType, BorderStyle, ImageRun, LineRuleType, VerticalAlign,
    HorizontalPositionRelativeFrom, VerticalPositionRelativeFrom, TextWrappingType, TextWrappingSide } = D
  const anSz = Math.round((mise.corpsAnnonces || CORPS) * 2), calSz = Math.round((mise.corpsCalendrier || CORPS) * 2), pagesLit = mise.pagesLiturgie || 2
  // espace ajouté devant un bloc quand la page a de la place (calculé par l'aperçu) : pris par son premier paragraphe
  let plus = 0
  const av = (b = 0) => { const x = b + plus; plus = 0; return x }
  const sans = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }
  const nb = { top: sans, bottom: sans, left: sans, right: sans, insideHorizontal: sans, insideVertical: sans }
  const run = (text, o = {}) => new TextRun({ text, font: F, size: SZ, ...o })
  const LN = (sz = SZ) => ({ line: Math.round(350 * sz / SZ), lineRule: LineRuleType.EXACT })
  // texte sur plusieurs lignes → morceaux avec retours
  const lignes = (texte, o = {}) => String(texte || '').split('\n').flatMap((l, i) => (i ? [new TextRun({ break: 1 })] : []).concat(run(l, o)))
  const label = (t, ref) => new Paragraph({ keepNext: true, alignment: AlignmentType.CENTER, spacing: { before: av(100), after: 30 },
    children: [new TextRun({ text: String(t).toUpperCase(), font: F, size: 23, bold: true, characterSpacing: 50 }), ...(ref ? [new TextRun({ text: '   ' + ref, font: F, size: 21, italics: true })] : [])] })
  const titrePage = (t, avant = {}) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 0, after: 120 }, ...avant, children: [new TextRun({ text: t, font: F, size: 52, characterSpacing: 24 })] })

  async function lettrine(c) {
    const l = await lettrinePng(c), CAP = 28
    const hp = CAP * l.h / l.cap, wp = hp * l.w / l.h
    return new ImageRun({ type: 'png', data: l.data, transformation: { width: wp * PX, height: hp * PX },
      floating: { horizontalPosition: { relative: HorizontalPositionRelativeFrom.COLUMN, offset: 0 }, verticalPosition: { relative: VerticalPositionRelativeFrom.PARAGRAPH, offset: Math.round(4.3 * 12700) },
        wrap: { type: TextWrappingType.SQUARE, side: TextWrappingSide.RIGHT }, margins: { top: 0, bottom: 0, left: 0, right: Math.round(2.5 * 12700) }, layoutInCell: true, allowOverlap: false } })
  }
  async function cellule(texte, w, o) {
    const ps = String(texte || '').split('\n'), kids = []
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i], cap = o.lettrine && i === 0 && /^\p{Lu}/u.test(p)
      kids.push(new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { before: 0, after: 0, ...LN() },
        children: cap ? [await lettrine(p[0]), run(p.slice(1), o.run)] : [run(p, o.run)] }))
    }
    return new TableCell({ width: { size: w, type: WidthType.DXA }, borders: nb, margins: { top: 0, bottom: 0, left: o.g, right: o.d }, children: kids })
  }
  async function deuxColonnes(nom, ref, la, fr) {
    const a = 5100, b = W - a
    return new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: [a, b], borders: nb, rows: [
      new TableRow({ cantSplit: true, children: [new TableCell({ columnSpan: 2, width: { size: W, type: WidthType.DXA }, borders: nb, margins: { top: 0, bottom: 0, left: 0, right: 0 }, children: [label(nom, ref)] })] }),
      new TableRow({ cantSplit: true, children: [await cellule(la, a, { g: 0, d: 170, run: {}, lettrine: true }), await cellule(fr, b, { g: 170, d: 0, run: { italics: true } })] })] })
  }
  function paroles(cle) {
    const t = f.textes[cle], out = [], z = 30
    const P = (kids, o = {}) => new Paragraph({ alignment: kids.some((k) => k.options?.break) || o.gauche ? AlignmentType.LEFT : AlignmentType.JUSTIFIED, keepNext: !!o.suite, spacing: { before: o.avant || 0, after: o.apres ?? 40, ...LN(z) }, children: kids })
    if (EMPLACEMENTS[cle]?.neuf) out.push(new Paragraph({ keepNext: true, alignment: AlignmentType.CENTER, spacing: { before: av(70), after: 0 }, children: [run('9h :', { italics: true, size: 28 })] }))
    const R = t.refrain || []
    R.forEach((r, i) => out.push(P(lignes(r, { bold: true, size: z }), { avant: i ? 0 : av(60), apres: i === R.length - 1 ? 60 : 0, suite: true })))
    const C = (t.couplets || []).map((c, n) => {
      const num = t.nonum ? [] : [run(`${n + 1}. `, { bold: true, size: z })]
      if (c && typeof c === 'object') return P([...num, ...lignes(c.la, { size: z }), ...(c.fr ? [new TextRun({ break: 1 }), ...lignes(c.fr, { italics: true, size: z })] : [])], { apres: 70, gauche: true, avant: n ? 0 : av() })
      return P([...num, ...lignes(c, { size: z })], { apres: 50, avant: n ? 0 : av() })
    })
    if ((t.colonnes || 1) < 2 || C.length < 2) return out.concat(C)
    const h = Math.ceil(C.length / 2), a = 5153, b = W - a
    const col = (w, kids, g, d) => new TableCell({ width: { size: w, type: WidthType.DXA }, borders: nb, margins: { top: 0, bottom: 0, left: g, right: d }, children: kids })
    out.push(new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: [a, b], borders: nb, rows: [new TableRow({ children: [col(a, C.slice(0, h), 0, 170), col(b, C.slice(h), 170, 0)] })] }))
    return out
  }

  // ── Pages 1 et 2 : la liturgie ──
  const corps = []
  for (const B of blocsLiturgie(f)) {
    plus = Math.round((mise.espaces?.[B.k] || 0) * 20)
    if (B.t === 'titre') {
      const t = String(f.titre || '').toUpperCase()
      corps.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 0, after: 60 }, children: [new TextRun({ text: t, font: F, size: tailleTitre(t), characterSpacing: 24 })] }))
    } else if (B.t === 'chant') {
      const kids = []
      B.cles.forEach((c, i) => {
        if (EMPLACEMENTS[c]?.neuf) kids.push(run((i ? ' — ' : '') + '9h : ', { italics: true, size: 28 }))
        kids.push(run(String(f.chants[c] || '').trim(), { bold: true, size: 28 }))
      })
      corps.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: av(70), after: 30 }, children: kids }))
    } else if (B.t === 'paroles') corps.push(...paroles(B.cle))
    else if (B.t === 'introit') {
      const p = piece(f, 'Introitus')
      if (!partition) { corps.push(await deuxColonnes(p.nom, p.ref, p.la, p.fr)); continue }
      const a = 6977, lp = (a - 170) / 20
      corps.push(label(p.nom, p.ref))
      corps.push(new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: [a, W - a], borders: nb, rows: [new TableRow({ cantSplit: true, children: [
        new TableCell({ width: { size: a, type: WidthType.DXA }, borders: nb, verticalAlign: VerticalAlign.CENTER, margins: { top: 0, bottom: 0, left: 0, right: 170 },
          children: [new Paragraph({ spacing: { before: 40, after: 20 }, children: [new ImageRun({ type: 'png', data: partition.data, transformation: { width: lp * PX, height: lp * PX * partition.h / partition.w } })] })] }),
        new TableCell({ width: { size: W - a, type: WidthType.DXA }, borders: nb, verticalAlign: VerticalAlign.CENTER, margins: { top: 0, bottom: 0, left: 170, right: 0 },
          children: [new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { before: 0, after: 0, ...LN() }, children: lignes(p.fr, { italics: true }) })] })] })] }))
    } else if (B.t === 'piece') { const p = piece(f, B.cle); corps.push(await deuxColonnes(p.nom, p.ref, p.la, p.fr)) }
    else if (B.t === 'preface') {
      corps.push(label('Préface ' + (f.preface.nom || '')))
      corps.push(new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { before: 0, after: 0, ...LN() }, children: lignes(f.preface.fr, { italics: true }) }))
    } else if (B.t === 'canon') {
      if (String(f.canon || '').trim()) corps.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 20, after: 0 }, children: [run('Pour suivre le Canon de la Messe : ', { italics: true, size: 26 }), run(f.canon, { bold: true, size: 26 })] }))
    } else if (B.t === 'france') {
      if (!(f.france?.la || f.france?.fr)) continue
      corps.push(label('Prière pour la France'))
      if (f.france.la) corps.push(new Paragraph({ keepNext: true, spacing: { before: 0, after: 0, ...LN() }, children: lignes(f.france.la, { bold: true }) }))
      if (f.france.fr) corps.push(new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { before: 0, after: 0, ...LN() }, children: lignes(f.france.fr, { italics: true }) }))
    }
  }

  // ── Page 3 : les annonces (à la suite de la liturgie seulement si elle occupe déjà trois pages) ──
  const A = annoncesIncluses(f), J = (f.jours || []).filter((j) => j.date)
  const sauts = (n) => Array.from({ length: Math.max(0, n) }, () => new Paragraph({ pageBreakBefore: true, children: [run('\u00a0')] }))   // page laissée blanche
  if (A.length) {
    corps.push(...sauts(2 - pagesLit))
    corps.push(titrePage('ANNONCES', pagesLit <= 2 ? { pageBreakBefore: true } : { spacing: { before: 200, after: 100 } }))
    plus = 0
    const espA = Math.round((mise.espaceAnnonces || 0) * 20)
    A.forEach((a) => {
      const ps = String(a.texte || '').split('\n')
      ps.forEach((p, i) => {
        const fin = i === ps.length - 1, kids = []
        if (i === 0 && a.titre) kids.push(run(a.titre + (p ? '. ' : '.'), { bold: true, size: anSz }))
        kids.push(run(p, { size: anSz }))
        if (fin && a.lien) kids.push(run('  ' + a.lien, { italics: true, size: anSz }))
        corps.push(new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { before: i ? 0 : espA, after: Math.round((fin ? 110 : 20) * anSz / SZ), ...LN(anSz) }, children: kids }))
      })
    })
  } else if (J.length) corps.push(...sauts(3 - pagesLit))

  // ── Page 4 : le calendrier de la semaine, toujours sur cette seule page ──
  if (J.length) {
    const z = calSz, k = z / SZ, wH = Math.round(W * COL_HEURE), wL = W - wH
    corps.push(new Paragraph({ pageBreakBefore: true, alignment: AlignmentType.CENTER, spacing: { before: 0, after: Math.round(100 * k) }, children: [new TextRun({ text: 'CALENDRIER DE LA SEMAINE', font: F, size: Math.min(52, Math.round(z * 1.6)), characterSpacing: 24 })] }))
    J.forEach((j) => {
      corps.push(new Paragraph({ keepNext: true, alignment: AlignmentType.LEFT, spacing: { before: Math.round(150 * k), after: Math.round(20 * k) }, children: [
        new TextRun({ text: String(j.date).toUpperCase(), font: F, size: Math.round(z * 0.72), bold: true, characterSpacing: Math.round(50 * k) }),
        ...(j.fete ? [new TextRun({ text: '   ' + j.fete, font: F, size: Math.round(z * 0.84), italics: true })] : [])] }))
      ;(j.notes || []).filter(Boolean).forEach((n) => corps.push(new Paragraph({ keepNext: true, alignment: AlignmentType.LEFT, spacing: { before: 0, after: 0 }, children: [run(n, { size: z, italics: true })] })))
      const rows = (j.lignes || []).filter((l) => l.heure || l.texte).map((l) => new TableRow({ cantSplit: true, children: [
        new TableCell({ width: { size: wH, type: WidthType.DXA }, borders: nb, margins: { top: 0, bottom: 0, left: 0, right: Math.round(170 * k) }, children: [new Paragraph({ alignment: AlignmentType.LEFT, spacing: { before: 0, after: 0 }, children: [run(l.heure || '', { size: z })] })] }),
        new TableCell({ width: { size: wL, type: WidthType.DXA }, borders: nb, verticalAlign: VerticalAlign.CENTER, margins: { top: 0, bottom: 0, left: 0, right: 0 }, children: [new Paragraph({ spacing: { before: 0, after: 0 }, children: [run(String(l.texte || '').replace(/✝/g, '†'), { size: Math.floor(z * reductionLigne(l.texte, l.gras, z / 2)), bold: !!l.gras })] })] })] }))
      if (rows.length) corps.push(new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: [wH, wL], borders: nb, rows }))
    })
  }

  const doc = new Document({ styles: { default: { document: { run: { font: F, size: SZ } } } },
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 567, bottom: 567, left: 720, right: 720 } } }, children: corps }] })
  return incorporerPolices(await Packer.toBlob(doc))
}

/** Incorpore EB Garamond (romain, italique, gras) dans le fichier : le rendu est le même sur un poste qui n'a pas la police. */
async function incorporerPolices(blob) {
  const b64 = await chargerPolices()
  const JSZip = (await import('jszip')).default
  const zip = await JSZip.loadAsync(blob)
  const octets = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
  let balises = '', liens = '', n = 0
  for (const [balise, fichier] of [['embedRegular', 'ebg-r.ttf'], ['embedBold', 'ebg-b.ttf'], ['embedItalic', 'ebg-i.ttf']]) {
    n++
    const guid = crypto.randomUUID().toUpperCase(), cle = guid.replace(/-/g, '').match(/../g).map((h) => parseInt(h, 16)).reverse()
    const data = octets(b64[fichier])
    for (let i = 0; i < 32; i++) data[i] ^= cle[i % 16]
    zip.file(`word/fonts/font${n}.odttf`, data)
    balises += `<w:${balise} r:id="rIdF${n}" w:fontKey="{${guid}}"/>`
    liens += `<Relationship Id="rIdF${n}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/font" Target="fonts/font${n}.odttf"/>`
  }
  zip.file('word/fontTable.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:fonts xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:font w:name="${F}"><w:altName w:val="Garamond"/><w:charset w:val="00"/><w:family w:val="roman"/><w:pitch w:val="variable"/>${balises}</w:font></w:fonts>`)
  zip.file('word/_rels/fontTable.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${liens}</Relationships>`)
  let ct = await zip.file('[Content_Types].xml').async('string')
  if (!ct.includes('odttf')) ct = ct.replace('<Default ', '<Default Extension="odttf" ContentType="application/vnd.openxmlformats-officedocument.obfuscatedFont"/><Default ')
  if (!ct.includes('fontTable.xml')) ct = ct.replace('</Types>', '<Override PartName="/word/fontTable.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.fontTable+xml"/></Types>')
  zip.file('[Content_Types].xml', ct)
  let rel = await zip.file('word/_rels/document.xml.rels').async('string')
  if (!rel.includes('fontTable')) rel = rel.replace('</Relationships>', '<Relationship Id="rIdFT" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/fontTable" Target="fontTable.xml"/></Relationships>')
  zip.file('word/_rels/document.xml.rels', rel)
  const reglages = zip.file('word/settings.xml')
  if (reglages) {
    let st = await reglages.async('string')
    if (!st.includes('embedTrueTypeFonts')) st = st.includes('<w:displayBackgroundShape/>') ? st.replace('<w:displayBackgroundShape/>', '<w:displayBackgroundShape/><w:embedTrueTypeFonts/>') : st.replace(/(<w:settings[^>]*>)/, '$1<w:embedTrueTypeFonts/>')
    zip.file('word/settings.xml', st)
  }
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', compression: 'DEFLATE' })
}
