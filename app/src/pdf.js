// Fabrique un PDF A4 fidèle à partir du HTML d'un formulaire (rendu image haute définition).
import h2cUrl from 'html2canvas/dist/html2canvas.min.js?url'

/** preparer(doc) : appelé quand le document est prêt, juste avant la capture (ex. resserrer une lettre pour qu'elle tienne sur la page) ; son résultat est renvoyé dans `info`. */
export async function htmlVersPdf(html, { preparer } = {}) {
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
    const pdf = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' })
    for (let k = 0; k < pages.length; k++) {
      const canvas = await cadre.contentWindow.html2canvas(pages[k], { scale: 2, backgroundColor: '#ffffff', useCORS: true, windowWidth: 794 })
      const h = Math.min(297, (canvas.height * 210) / canvas.width)
      if (k) pdf.addPage()
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 210, h)
    }
    return { base64: pdf.output('datauristring').split(',')[1], blob: pdf.output('blob'), info }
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
