// Livret de messe de mariage : pré-remplissage du modèle Word avec les informations du dossier.
// Le modèle porte quatre champs liés (contrôles de contenu reliés à customXml/item1.xml,
// espace de noms urn:croix-glorieuse:livret-mariage) : lui, elle, date, eglise.
// On écrit la valeur dans les données liées (Word met alors à jour toutes les occurrences à l'ouverture)
// et dans le texte déjà affiché des champs (pour les logiciels qui n'appliquent pas la liaison).

export const ESPACE_LIVRET = 'urn:croix-glorieuse:livret-mariage'
export const CHAMPS_LIVRET = [
  ['lui', 'Prénom du fiancé'], ['elle', 'Prénom de la fiancée'], ['date', 'Date du mariage'], ['eglise', 'Église et ville']
]
export const TYPE_DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

const echapXml = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Remplit les données liées (customXml). Renvoie le XML modifié. */
export function remplirDonneesLiees(xml, valeurs) {
  for (const [cle] of CHAMPS_LIVRET) {
    const v = String(valeurs[cle] || '').trim()
    if (!v) continue
    xml = xml.replace(new RegExp(`<${cle}>[^<]*</${cle}>|<${cle}\\s*/>`), `<${cle}>${echapXml(v)}</${cle}>`)
  }
  return xml
}

/** Remplit le texte affiché des champs liés d'une partie Word (document, en-tête…). Renvoie { xml, remplis }. */
export function remplirChampsWord(xml, valeurs) {
  let remplis = 0
  const res = xml.replace(/<w:sdt>(?:(?!<w:sdt>)[\s\S])*?<\/w:sdt>/g, (bloc) => {
    const m = bloc.match(/w:xpath="\/[a-z0-9]+:livret\[1\]\/[a-z0-9]+:([a-z]+)\[1\]"/i)
    const v = m ? String(valeurs[m[1]] || '').trim() : ''
    if (!v) return bloc
    let premier = true
    const neuf = bloc.replace(/<w:showingPlcHdr\/>/, '').replace(/<w:t(?:\s[^>]*)?>[^<]*<\/w:t>|<w:t\/>/g, () => {
      if (!premier) return '<w:t></w:t>'
      premier = false
      return `<w:t xml:space="preserve">${echapXml(v)}</w:t>`
    })
    if (!premier) remplis++
    return neuf
  })
  return { xml: res, remplis }
}

/** octets : le modèle .docx (ArrayBuffer ou Uint8Array). Renvoie { octets: Uint8Array, remplis: nombre de champs écrits }. */
export async function remplirLivret(octets, valeurs) {
  const JSZip = (await import('jszip')).default
  const zip = await JSZip.loadAsync(octets)
  let remplis = 0
  for (const nom of Object.keys(zip.files)) {
    if (/^customXml\/item\d+\.xml$/.test(nom)) {
      const xml = await zip.file(nom).async('string')
      if (xml.includes(ESPACE_LIVRET)) zip.file(nom, remplirDonneesLiees(xml, valeurs))
    } else if (/^word\/(document|header\d*|footer\d*)\.xml$/.test(nom)) {
      const r = remplirChampsWord(await zip.file(nom).async('string'), valeurs)
      if (r.remplis) { zip.file(nom, r.xml); remplis += r.remplis }
    }
  }
  return { octets: await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', mimeType: TYPE_DOCX }), remplis }
}

const MAJ = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : '')

/** « Samedi 12 juin 2027 » à partir d'une date AAAA-MM-JJ (ou date et heure). */
export function dateLivret(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return ''
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12)
  if (Number.isNaN(d.getTime())) return ''
  const jour = d.getDate() === 1 ? '1er' : String(d.getDate())
  return `${MAJ(d.toLocaleDateString('fr-FR', { weekday: 'long' }))} ${jour} ${d.toLocaleDateString('fr-FR', { month: 'long' })} ${d.getFullYear()}`
}

/** Premier prénom (« Jean-Baptiste Marie Paul » → « Jean-Baptiste »). */
export const premierPrenom = (t) => String(t || '').trim().split(/[\s,]+/)[0] || ''

/** Valeurs proposées d'après le dossier de mariage ; reglages (facultatif) : église et commune de la paroisse, à défaut de lieu dans le dossier. */
export function valeursLivret(dossier, reglages) {
  const i = dossier?.infos || {}
  let lieu = String(i.lieu_celebration || (reglages ? reglages.eglise || 'Saint-Louis' : '')).trim()
  const commune = String(i.commune_celebration || reglages?.commune || '').trim()
  if (/^(église|eglise)$/i.test(lieu)) lieu = ''   // le mot seul ne dit rien : on laisse le champ à remplir
  if (lieu && commune && !lieu.includes(',')) lieu = `${lieu}, ${commune}`
  const avecType = /^(église|eglise|chapelle|cathédrale|cathedrale|basilique|abbatiale|abbaye|collégiale|collegiale|oratoire)\b/i.test(lieu)
  return {
    lui: premierPrenom(i.fiance_prenoms), elle: premierPrenom(i.fiancee_prenoms),
    date: dateLivret(dossier?.date_celebration || i.date_souhaitee),
    eglise: lieu ? (avecType ? lieu : `Église ${lieu}`) : ''
  }
}

/** Nom du fichier envoyé. */
export function nomFichierLivret(v) {
  const qui = [v.lui, v.elle].map((x) => String(x || '').trim()).filter(Boolean).join(' et ')
  return `Livret de messe de mariage${qui ? ' - ' + qui : ''}.docx`.replace(/[\\/:*?"<>|]/g, '-')
}

/** Texte du mail : {fiance}, {fiancee} ; sans prénoms, « Chers fiancés ». */
export function remplirMailLivret(texte, v) {
  let t = String(texte || '')
  if (!v.lui || !v.elle) t = t.replace(/\{fiance\}\s+et\s+\{fiancee\}/g, 'fiancés')
  return t.replace(/\{fiance\}/g, v.lui || '').replace(/\{fiancee\}/g, v.elle || '')
}

export function octetsEnBase64(octets) {
  let s = ''
  for (let i = 0; i < octets.length; i += 0x8000) s += String.fromCharCode.apply(null, octets.subarray(i, i + 0x8000))
  return btoa(s)
}
export function base64EnOctets(b64) {
  const s = atob(b64), o = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i)
  return o
}
