// Fabrique un PDF A4 fidèle à partir du HTML d'un formulaire.
// Par défaut : rendu image haute définition. Avec { texte: true } : PDF en vrai texte (sélectionnable, léger),
// dessiné d'après la mise en page calculée par le navigateur ; retour à l'image si le document ne s'y prête pas.
import h2cUrl from 'html2canvas/dist/html2canvas.min.js?url'

// Caractères que les polices standard d'un PDF savent écrire (Windows-1252)
// eslint-disable-next-line no-control-regex
const CP1252 = /^[\u0000-\u007f\u00a0-\u00ff\u0152\u0153\u0160\u0161\u0178\u017d\u017e\u0192\u02c6\u02dc\u2013\u2014\u2018-\u201a\u201c-\u201e\u2020-\u2022\u2026\u2030\u2039\u203a\u20ac\u2122]*$/
const couleur = (c) => { const m = String(c).match(/rgba?\(([^)]+)\)/); if (!m) return null; const [r, g, b, a = 1] = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); return a < 0.05 ? null : [r, g, b] }

/** Le document peut-il être écrit en vrai texte ? (pas d'image, et seulement des caractères des polices standard) */
export function texteEcrivable(doc) {
  if (doc.querySelector('img, canvas, svg, video')) return false
  return CP1252.test(doc.body.textContent || '')
}

/**
 * Dessine un bloc .page dans la page courante du PDF, en vectoriel : fonds, bordures (pleines, pointillées, ovales) et texte mot à mot,
 * chacun à la place exacte que le navigateur lui a donnée (police Helvetica du PDF, de mêmes chasses qu'Arial).
 */
function dessinerPageTexte(pdf, page, win) {
  const doc = page.ownerDocument, cadre = page.getBoundingClientRect(), k = 210 / cadre.width   // mm par pixel
  const X = (x) => (x - cadre.left) * k, Y = (y) => (y - cadre.top) * k
  const metriques = new Map()
  const ctx = doc.createElement('canvas').getContext('2d')
  const metrique = (police, taille) => {   // hauteur de la ligne de base dans la boîte du texte
    if (!metriques.has(police)) {
      ctx.font = police
      const m = ctx.measureText('Hg')
      const asc = m.fontBoundingBoxAscent ?? taille * 0.905, desc = m.fontBoundingBoxDescent ?? taille * 0.212
      metriques.set(police, { asc, desc })
    }
    return metriques.get(police)
  }
  const trait = (st, w, c) => {
    pdf.setDrawColor(...c); pdf.setLineWidth(w * k)
    if (st === 'dotted') { pdf.setLineCap('round'); pdf.setLineDashPattern([0, w * k * 2], 0) } else if (st === 'dashed') { pdf.setLineCap('butt'); pdf.setLineDashPattern([w * k * 3, w * k * 2], 0) } else { pdf.setLineCap('butt'); pdf.setLineDashPattern([], 0) }
  }
  // 1. Fonds et bordures, dans l'ordre du document
  for (const el of page.querySelectorAll('*')) {
    const s = win.getComputedStyle(el)
    if (s.visibility === 'hidden' || s.display === 'none') continue
    const cotes = ['Top', 'Right', 'Bottom', 'Left'].map((c) => ({ c, w: parseFloat(s[`border${c}Width`]) || 0, st: s[`border${c}Style`], col: couleur(s[`border${c}Color`]) })).filter((b) => b.w > 0 && b.st !== 'none' && b.st !== 'hidden' && b.col)
    const fond = couleur(s.backgroundColor)
    if (!cotes.length && !fond) continue
    for (const r of el.getClientRects()) {
      if (!r.width && !r.height) continue
      if (fond) { pdf.setFillColor(...fond); pdf.rect(X(r.left), Y(r.top), r.width * k, r.height * k, 'F') }
      if (cotes.length === 4 && /%/.test(s.borderTopLeftRadius)) {   // réponse entourée (OUI / NON)
        const b = cotes[0]; trait('solid', b.w, b.col)
        pdf.ellipse(X(r.left + r.width / 2), Y(r.top + r.height / 2), (r.width - b.w) / 2 * k, (r.height - b.w) / 2 * k, 'S')
        continue
      }
      for (const b of cotes) {
        trait(b.st, b.w, b.col)
        const d = b.w / 2
        if (b.c === 'Top') pdf.line(X(r.left), Y(r.top + d), X(r.right), Y(r.top + d))
        else if (b.c === 'Bottom') pdf.line(X(r.left), Y(r.bottom - d), X(r.right), Y(r.bottom - d))
        else if (b.c === 'Left') pdf.line(X(r.left + d), Y(r.top), X(r.left + d), Y(r.bottom))
        else pdf.line(X(r.right - d), Y(r.top), X(r.right - d), Y(r.bottom))
      }
    }
  }
  pdf.setLineDashPattern([], 0)
  // Sens d'écriture d'un élément, en degrés (sens du PDF) : 0 = horizontal, 90 = de bas en haut, 270 = de haut en bas
  const sens = (el) => {
    let a = /^vertical/.test(win.getComputedStyle(el).writingMode) ? -90 : 0
    for (let x = el; x && x !== page.parentElement; x = x.parentElement) {
      const tr = win.getComputedStyle(x).transform
      if (!tr || tr === 'none') continue
      const m = tr.match(/^matrix\(([^)]+)\)$/)
      if (!m) throw new Error('transformation non prise en charge')
      const [p, q] = m[1].split(',').map(Number)
      a -= Math.round(Math.atan2(q, p) * 180 / Math.PI)
    }
    a = ((a % 360) + 360) % 360
    if (![0, 90, 270].includes(a)) throw new Error('texte incliné non pris en charge')
    return a
  }
  // 2. Texte, mot à mot
  const marcheur = doc.createTreeWalker(page, win.NodeFilter.SHOW_TEXT)
  const plage = doc.createRange()
  for (let n = marcheur.nextNode(); n; n = marcheur.nextNode()) {
    const brut = n.nodeValue
    if (!/\S/.test(brut.replace(/\u00a0/g, ' '))) continue
    const el = n.parentElement, s = win.getComputedStyle(el)
    if (s.visibility === 'hidden' || s.display === 'none') continue
    const taille = parseFloat(s.fontSize), gras = (parseInt(s.fontWeight, 10) || 400) >= 600, italique = s.fontStyle !== 'normal'
    const { asc, desc } = metrique(`${italique ? 'italic ' : ''}${gras ? 'bold ' : ''}${taille}px ${s.fontFamily}`, taille)
    pdf.setFont('helvetica', gras && italique ? 'bolditalic' : gras ? 'bold' : italique ? 'italic' : 'normal')
    pdf.setFontSize(taille * k * 72 / 25.4)
    pdf.setTextColor(...(couleur(s.color) || [0, 0, 0]))
    // zone visible : l'ancêtre qui coupe ce qui dépasse (valeur trop longue pour sa ligne)
    let coupe = null
    for (let a = el; a && a !== page; a = a.parentElement) { if (win.getComputedStyle(a).overflowX === 'hidden') { coupe = a.getBoundingClientRect(); break } }
    const majuscules = s.textTransform === 'uppercase', angle = sens(el)
    for (const m of brut.matchAll(/[^\s\u00a0]+/g)) {
      plage.setStart(n, m.index); plage.setEnd(n, m.index + m[0].length)
      const r = plage.getClientRects()[0]
      if (!r || !r.width) continue
      if (coupe && r.left >= coupe.right - 0.5) continue
      const mot = majuscules ? m[0].toUpperCase() : m[0]
      const longueur = angle ? r.height : r.width   // place prise par le mot dans le sens de l'écriture
      // l'écart entre lettres cale le mot sur la largeur exacte du navigateur (interlettrage, petites différences de chasse)
      // (largeur comptée lettre par lettre : le PDF écrit sans crénage, alors que getTextWidth d'un mot en tient compte)
      let large = 0
      for (const c of mot) large += pdf.getTextWidth(c)
      const ecart = mot.length > 1 ? (longueur * k - large) / (mot.length - 1) : 0
      const opts = { charSpace: Math.abs(ecart) < 1 ? ecart : 0 }   // toujours donné : l'écart du mot précédent ne doit pas rester
      const depasse = coupe && r.right > coupe.right + 0.5
      if (depasse) { pdf.saveGraphicsState(); pdf.rect(X(coupe.left), Y(coupe.top) - 2, coupe.width * k, coupe.height * k + 4, null); pdf.clip(); pdf.discardPath() }
      if (angle === 90) pdf.text(mot, X(r.right - (r.width - (asc + desc)) / 2 - desc), Y(r.bottom), { ...opts, angle: 90 })          // mention verticale, de bas en haut
      else if (angle === 270) pdf.text(mot, X(r.left + (r.width - (asc + desc)) / 2 + desc), Y(r.top), { ...opts, angle: -90 })
      else pdf.text(mot, X(r.left), Y(r.top + (r.height - (asc + desc)) / 2 + asc), opts)
      if (depasse) pdf.restoreGraphicsState()
    }
  }
}

/** preparer(doc) : appelé quand le document est prêt, juste avant la capture (ex. resserrer une lettre pour qu'elle tienne sur la page) ; son résultat est renvoyé dans `info`.
 *  texte : PDF en vrai texte si le document s'y prête (sinon image, comme d'habitude) ; `vectoriel` dit lequel a été fait. */
export async function htmlVersPdf(html, { preparer, texte } = {}) {
  const { jsPDF } = await import('jspdf')
  const cadre = document.createElement('iframe')
  Object.assign(cadre.style, { position: 'fixed', left: '-10000px', top: '0', width: '794px', height: '1123px', border: '0' })
  document.body.appendChild(cadre)
  try {
    await new Promise((ok) => {
      cadre.onload = ok
      // html2canvas est chargé DANS le cadre, pour un rendu identique à l'aperçu
      cadre.srcdoc = html.replace('</head>', `<style>body{background:#fff!important}.page{box-shadow:none!important;margin:0!important}</style><script src="${new URL(h2cUrl, location.href).href}"></script></head>`)
    })
    const doc = cadre.contentDocument
    await Promise.all([...doc.images].map((im) => (im.complete ? null : new Promise((ok) => { im.onload = ok; im.onerror = ok }))))
    if (doc.fonts?.ready) await doc.fonts.ready
    const info = preparer ? preparer(doc) : null
    // Un formulaire de plusieurs pages (dossier administratif de mariage) : une page du PDF par bloc .page
    const pages = [...doc.querySelectorAll('.page')]
    if (!pages.length) pages.push(doc.body)
    let pdf = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4', compress: true })
    let vectoriel = !!texte && texteEcrivable(doc)
    if (vectoriel) {
      try { pages.forEach((p, i) => { if (i) pdf.addPage(); dessinerPageTexte(pdf, p, cadre.contentWindow) }) }
      catch (e) { console.warn('PDF en texte impossible, rendu en image', e); vectoriel = false; pdf = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' }) }
    }
    if (!vectoriel) {
      for (let i = 0; i < pages.length; i++) {
        const canvas = await cadre.contentWindow.html2canvas(pages[i], { scale: 2, backgroundColor: '#ffffff', useCORS: true, windowWidth: 794 })
        const h = Math.min(297, (canvas.height * 210) / canvas.width)
        if (i) pdf.addPage()
        pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 210, h)
      }
    }
    return { base64: pdf.output('datauristring').split(',')[1], blob: pdf.output('blob'), info, vectoriel }
  } finally {
    cadre.remove()
  }
}

export function telechargerBlob(blob, nom) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = nom; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
