import { decouperGraduel } from '../liturgie/messe.js'
// Propre de la messe pour la feuille : latin et français tirés des mêmes lignes que « Messe du jour »
// (données de l'AppMesse, Divinum Officium, rubriques de 1960). Aucun texte n'est ressaisi.

// Coquilles connues de la source, corrigées à chaque fois
const CORRECTIONS = { 'bient-aimé': 'bien-aimé', 'háberet': 'habéret', 'obtineat': 'obtíneat', 'et vitia nostra': 'et vítia nostra' }
const decoder = (s) => { const t = document.createElement('textarea'); t.innerHTML = s; return t.value }

function segments(html) {
  return String(html || '').split(/<br\s*\/?>/).map((part) => {
    const titre = (part.match(/<span class="do-titre"><b><i>([^<]{2,})<\/i><\/b><\/span>/) || [])[1] || null
    const rub = [...part.matchAll(/<span class="do-rubr"><i>(.*?)<\/i><\/span>/g)].map((m) => decoder(m[1]))
    const concl = /<span class="do-titre"><b><i>.<\/i><\/b><\/span>/u.test(part)
    const txt = decoder(part
      .replace(/<span class="do-rubr"><i>\s*(?:<[^>]+>)*\s*([℣℟VR])\/?\.?\s*(?:<[^>]+>)*\s*<\/i><\/span>/g, (t, x) => ` ${x === 'V' ? '℣' : x === 'R' ? '℟' : x}. `)
      .replace(/<span class="do-rubr"><i>.*?<\/i><\/span>/g, '')
      .replace(/<span class="do-titre"><b><i>[^<]{2,}<\/i><\/b><\/span>/g, '')
      .replace(/<span class="do-(?:rubr|titre)"><b><i>(.)<\/i><\/b><\/span>/gu, '$1')
      .replace(/<[^>]+>/g, '')).replace(/\s*\{[^{}]*\}/g, '').replace(/\s+/g, ' ').trim()
    return { titre, rub, txt, concl }
  })
}
export function typo(s, lang) {
  let t = String(s || '').replace(/'/g, '’').replace(/\u2011/g, '-')
  for (const [a, b] of Object.entries(CORRECTIONS)) t = t.split(a).join(b)
  if (lang === 'la') t = t.replace(/\s*([:;!?])/g, ' $1')
  return t.replace(/\s+/g, ' ').trim()
}
export function reference(r) {
  return String(r || '').trim().replace(/\.$/, '').replace(/^Sap\b/, 'Sag.').replace(/^Ps\b/, 'Ps.').replace(/^Matt\b/, 'Matth.').replace(/^Joann?\b/, 'Jean').replace(/:/g, ', ')
}
const refs = (S) => S.flatMap((s) => s.rub).filter((r) => !/^[℣℟]/.test(r) && /\d/.test(r))
function oraison(S, lang, avecConclusion) {
  const corps = []; let concl = ''
  for (const s of S.slice(1)) {
    if (s.txt === 'Orémus.' || s.txt === 'Prions.') continue
    if (s.concl) { concl = s.txt; break }
    if (s.txt) corps.push(s.txt)
  }
  let t = corps.join(' ')
  if (lang === 'la' && concl && avecConclusion) t += ' ' + concl.split(' ').slice(0, 2).join(' ').replace(/,$/, '') + '.'
  if (lang === 'fr') t = t.replace(/[ :,]+$/, '') + (/[.!?]$/.test(t.trim()) ? '' : '.')
  return typo(t, lang)
}
const chant = (S, lang) => ({ ref: reference(refs(S)[0]), txt: typo((S.slice(1).find((s) => s.txt) || {}).txt, lang) })
// Graduel, Alléluia, Trait, Séquence : toutes les lignes, « ℣. » devant les versets
const lignesChant = (S, lang) => S.filter((s) => s.txt).map((s) => typo(s.txt, lang))

// « Allelúia. » (temps pascal) et « Alleluia » désignent la même pièce
const cleDe = (t) => { const x = String(t || '').trim().replace(/\.$/, ''); return /^allel/i.test(x.normalize('NFD').replace(/[\u0300-\u036f]/g, '')) ? 'Alleluia' : x }
const NOMS = { Introitus: 'Introït', Oratio: 'Collecte', Graduale: 'Graduel', Alleluia: 'Alléluia', Tractus: 'Trait', Sequentia: 'Séquence', Offertorium: 'Offertoire', Secreta: 'Secrète', Communio: 'Communion', Postcommunio: 'Postcommunion' }

/** Propre d'une messe { titre, titre_fr, lignes: [[latin, français], …] } → pièces de la feuille. */
export function propreDe(messe) {
  const P = { titre: messe.titre_fr || messe.titre || '', pieces: [], preface: null, gloria: false, credo: false }
  const ajoute = (cle, ref, la, fr) => P.pieces.push({ cle, nom: NOMS[cle] || cle, ref: ref || '', la: la.join('\n'), fr: fr.join('\n') })
  for (const [la, fr] of messe.lignes || []) {
    const A = segments(la), B = segments(fr || la), nom = cleDe(A[0]?.titre)
    if (/omit/i.test(A.map((s) => s.txt + s.rub.join(' ')).join(' ')) && A.filter((s) => s.txt).length < 2 && !['Gloria', 'Credo'].includes(nom)) continue
    if (nom === 'Gloria') P.gloria = !/omit/i.test(la)
    else if (nom === 'Credo') P.credo = !/omit/i.test(la)
    else if (['Introitus', 'Offertorium', 'Communio'].includes(nom)) { const a = chant(A, 'la'), b = chant(B, 'fr'); ajoute(nom, a.ref, [a.txt], [b.txt]) }
    else if (['Oratio', 'Secreta', 'Postcommunio'].includes(nom)) ajoute(nom, '', [oraison(A, 'la', nom !== 'Secreta')], [oraison(B, 'fr')])
    else if (['Graduale', 'Alleluia', 'Tractus'].includes(nom)) {
      // le bloc « Graduale » contient aussi l'Alléluia ou le Trait : même découpage que « Messe du jour »
      const pa = decouperGraduel(la, la), pb = decouperGraduel(fr || la, la)
      pa.forEach((x, i) => {
        const X = segments(x), Y = segments(pb[i] || ''), cle = cleDe(X[0]?.titre) || nom
        if (!['Graduale', 'Alleluia', 'Tractus', 'Sequentia'].includes(cle)) return
        const un = cle === 'Alleluia'
        // l'Alléluia : « Allelúia, allelúia. ℣. … » même quand la source ne note pas le verset
        const al = (t) => t.replace(/^(All[eé]l[uú][ij]a,\s*all[eé]l[uú][ij]a)\.?\s+(?!℣)/i, '$1. ℣. ')
        ajoute(cle, reference(refs(X)[0]), un ? [al(lignesChant(X, 'la').join(' '))] : lignesChant(X, 'la'), un ? [al(lignesChant(Y, 'fr').join(' '))] : lignesChant(Y, 'fr'))
      })
    } else if (nom === 'Prefatio') {
      const nomFr = refs(B)[0] || B.flatMap((s) => s.rub).find((r) => !/^[℣℟]/.test(r)) || ''
      const t = B.slice(1).filter((s) => s.txt).map((s) => s.txt).join(' ').split(/\s*(?:Saint\s*,\s*Saint|Sanctus)/)[0]
      P.preface = { nom: typo(nomFr, 'fr'), fr: typo(t, 'fr') }
    }
  }
  return P
}
