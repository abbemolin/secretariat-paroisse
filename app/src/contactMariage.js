// Mariage : chacun des fiancés a son mail et son téléphone (fiance_email, fiance_telephone, fiancee_email, fiancee_telephone).
// L'ancien contact du couple (email, telephone) reste dans les dossiers ouverts avant, jusqu'à ce qu'on l'attribue à l'un des deux.
const liste = (v) => String(v ?? '').split(/[\s,;]+/).filter((m) => m.includes('@'))
const chiffres = (v) => String(v ?? '').replace(/\D/g, '').replace(/^33/, '0')

/** Adresses auxquelles écrire aux fiancés : les deux (puis l'ancien contact du couple), sans doublon, séparées par une virgule. */
export function adressesMariage(infos) {
  const l = []
  for (const v of [infos?.fiance_email, infos?.fiancee_email, infos?.email]) for (const m of liste(v)) if (!l.some((y) => y.toLowerCase() === m.toLowerCase())) l.push(m)
  return l.join(', ')
}
/** Ancien contact du couple encore à attribuer : { telephone, email } (vides s'il n'y en a pas, ou s'il est déjà celui de l'un des deux). */
export function ancienContact(infos) {
  const i = infos || {}
  const tel = String(i.telephone ?? '').trim(), mail = String(i.email ?? '').trim()
  return {
    telephone: tel && ![i.fiance_telephone, i.fiancee_telephone].some((v) => chiffres(v) && chiffres(v) === chiffres(tel)) ? tel : '',
    email: mail && ![i.fiance_email, i.fiancee_email].some((v) => String(v ?? '').trim().toLowerCase() === mail.toLowerCase()) ? mail : ''
  }
}
/** Donne l'ancien téléphone ou l'ancien mail du couple (cle : 'telephone' | 'email') à l'un des fiancés (p : 'fiance' | 'fiancee'). Renvoie les champs à changer. */
export function attribuerContact(infos, cle, p) {
  const v = String(infos?.[cle] ?? '').trim(), cible = `${p}_${cle}`
  if (!v) return {}
  const deja = String(infos?.[cible] ?? '').trim()
  // la case est déjà remplie par autre chose : on ne l'écrase pas, l'ancien contact reste affiché
  if (deja && (cle === 'email' ? deja.toLowerCase() !== v.toLowerCase() : chiffres(deja) !== chiffres(v))) return {}
  return { [cible]: deja || v, [cle]: '' }
}
