// Préparation du GABC de GregoBase pour Exsurge (même nettoyage que la page « Missa Rorate » et la compétence
// partitions-messe) : lettrine, astérisques, alléluia du temps pascal, terminaisons, mention de la préface.

/** « GAu(..)DENS(..) » → « Gau(..)dens(..) » : seule la lettrine reste capitale, à travers les syllabes. */
export function minusculesInitiales(corps) {
  let out = '', dans = 0, vu = false
  for (let i = 0; i < corps.length; i++) {
    let c = corps[i]
    if (c === '(') dans++
    else if (c === ')') dans--
    else if (!dans) {
      if (/\p{L}/u.test(c)) {
        if (!vu) vu = true
        else if (c !== c.toLowerCase()) c = c.toLowerCase()
      } else if (vu && /\s/.test(c)) return out + corps.slice(i)
    }
    out += c
  }
  return out
}

const VOYELLES = 'aeiouyáéíóúýæœǽàèìòùäëïöü'
const MUETTES = 'bcdfgpt', LIQUIDES = 'lr'

/** Découpe un mot latin en syllabes (règles usuelles : diphtongues, muette + liquide, qu, ch, ph, th). */
export function syllabes(mot) {
  // unités : voyelles (diphtongues ae, oe, au comprises) et consonnes (qu, ch, ph, th comptent pour une)
  const u = []
  for (let i = 0; i < mot.length;) {
    const c = mot[i].toLowerCase(), d = mot.slice(i, i + 2).toLowerCase()
    if (VOYELLES.includes(c)) {
      if (['ae', 'oe', 'au'].includes(d)) { u.push({ v: true, t: mot.slice(i, i + 2) }); i += 2 } else { u.push({ v: true, t: mot[i] }); i++ }
    } else if (['qu', 'ch', 'ph', 'th'].includes(d)) { u.push({ v: false, t: mot.slice(i, i + 2), m: d !== 'qu' }); i += 2 }
    else { u.push({ v: false, t: mot[i], m: MUETTES.includes(c), l: LIQUIDES.includes(c) }); i++ }
  }
  const s = []
  let cur = ''
  for (let i = 0; i < u.length; i++) {
    cur += u[i].t
    if (!u[i].v) continue
    let j = i + 1
    while (j < u.length && !u[j].v) j++
    if (j >= u.length) { cur += u.slice(i + 1).map((x) => x.t).join(''); i = u.length; break }
    const cons = u.slice(i + 1, j)
    let suivantes = 1   // consonnes qui passent à la syllabe suivante
    if (cons.length === 0) suivantes = 0
    else if (cons.length >= 2 && cons[cons.length - 2].m && cons[cons.length - 1].l) suivantes = 2
    cur += cons.slice(0, cons.length - suivantes).map((x) => x.t).join('')
    s.push(cur)
    cur = cons.slice(cons.length - suivantes).map((x) => x.t).join('')
    i = j - 1
  }
  if (cur) {
    if ([...cur.toLowerCase()].some((c) => VOYELLES.includes(c)) || !s.length) s.push(cur)
    else s[s.length - 1] += cur
  }
  return s
}

/** « *(h) *(h) *(h) » d'une préface de la Vierge → la mention (« Veneratióne ») sur la note de récitation. */
export function remplirPreface(corps, mention) {
  const m = corps.match(/\*\((\w)\)\s*\*\(\w\)\s*\*\(\w\)/)
  if (!m || !mention) return corps
  const note = m[1]
  const gabc = mention.trim().split(/\s+/).map((mot) => syllabes(mot).map((x) => `${x}(${note})`).join('')).join(' ')
  return corps.replace(m[0], gabc)
}

/**
 * GABC complet (en-tête + corps) prêt pour Exsurge.
 * o : { annotation, lettrine (vrai par défaut), tempsPascal, sansEuouae, mention (préface) }
 */
export function preparer(gabcBrut, o = {}) {
  let corps = gabcBrut.includes('%%') ? gabcBrut.split('%%').slice(1).join('%%') : gabcBrut
  corps = corps.trim()
  if (o.mention) corps = remplirPreface(corps, o.mention)
  if (!o.tempsPascal) corps = corps.replace(/\s*<i>\s*T\.\s*P\.\s*<\/i>[\s\S]*$/, '').trim()
  if (o.sansEuouae) corps = corps.replace(/\s*<eu>[\s\S]*?<\/eu>\s*\([^)]*\)\s*(\(::\))?/g, '').trim()
  corps = corps.replace(/<\/?(?:i|sc|b|ul|c|v)>/g, '')
  // « ~ » hors des neumes (texte collé en GregoBase) : retiré
  corps = corps.replace(/(^|\))([^(]*)/g, (t0, a, texte) => a + texte.replace(/~/g, ''))
  if (o.lettrine !== false) corps = minusculesInitiales(corps)
  corps = corps.replace(/(\)\s+)\*\s+(?=[^\s(])/g, '$1*() ')
  if (!/\(::\)\s*$/.test(corps)) corps += ' (::)'
  corps = corps
    .replace(/<sp>V\/<\/sp>\.?/g, '℣.').replace(/<sp>R\/<\/sp>\.?/g, '℟.')
    .replace(/<\/?(?:eu|clear|nlba|sp)>/g, '')
    .replace(/\[(?:oh|ll|uh|ob|ub|ocb|ocba)[^\]]*\]/g, '')
    .replace(/\{([^}]*)\}/g, '$1')
    .replace(/\(Z-?\)/g, '')
    .replace(/~~+/g, '')
  const tete = []
  if (o.lettrine === false) tete.push('initial-style:0;')
  if (o.annotation) tete.push(`annotation:${o.annotation};`)
  return tete.join('\n') + '\n%%\n' + corps
}
