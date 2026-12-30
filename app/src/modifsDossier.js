// Enregistrement d'un dossier champ par champ : l'appli n'envoie que ce que l'utilisateur a changé.
// Ainsi, ce que les fiancés (par leur lien) ou un collègue ont modifié entre-temps n'est pas effacé.
const CARTES = ['infos', 'etapes', 'documents']
const SIMPLES = ['rencontres', 'etat', 'responsable', 'date_celebration']
const egal = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/** Différences entre deux états des champs modifiables d'un dossier : { infos: { cle: valeur | null (retiré) }, etapes, documents, rencontres, etat… }. */
export function modifsDossier(avant, apres) {
  const m = {}
  for (const k of CARTES) {
    const a = avant?.[k] || {}, b = apres?.[k] || {}, x = {}
    for (const c of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (egal(a[c], b[c])) continue
      x[c] = b[c] === undefined ? null : b[c]
    }
    if (Object.keys(x).length) m[k] = x
  }
  for (const k of SIMPLES) if (apres && apres[k] !== undefined && !egal(avant?.[k], apres[k])) m[k] = apres[k]
  return m
}

/** Reporte des modifications sur un état (celui que le serveur vient de renvoyer, par exemple). */
export function appliquerModifs(base, m) {
  const r = { ...base }
  for (const k of CARTES) {
    if (!m[k]) continue
    r[k] = { ...(base[k] || {}) }
    for (const [c, v] of Object.entries(m[k])) { if (v === null) delete r[k][c]; else r[k][c] = v }
  }
  for (const k of SIMPLES) if (m[k] !== undefined) r[k] = m[k]
  return r
}
export const aucuneModif = (m) => !Object.keys(m || {}).length
