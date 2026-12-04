// Composition d'un livret selon les règles retenues pour la paroisse (messe Rorate, décembre 2026) :
// Kyriale selon la classe et le temps, Credo III quand il est dit, toujours « Ite, missa est »,
// préface en partition seule (sans traduction), oraisons latines traduites, antienne mariale du temps à la fin.
import { antienneMariale, dateDeFete, tempsDuJour } from './donnees.js'

export const KYRIALES = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII']
export const NOMS_KYRIALE = { I: 'Lux et origo', II: 'Fons bonitatis', III: 'Deus sempiterne', IV: 'Cunctipotens Genitor', V: 'Magnæ Deus potentiæ',
  VI: 'Rex Genitor', VII: 'Rex splendens', VIII: 'De Angelis', IX: 'Cum jubilo', X: 'Alme Pater', XI: 'Orbis factor', XII: 'Pater cuncta',
  XIII: 'Stelliferi Conditor orbis', XIV: 'Jesu Redemptor', XV: 'Dominator Deus', XVI: 'Féries per annum', XVII: 'Dimanches de l’Avent et du Carême',
  XVIII: 'Deus Genitor alme' }
export const CREDOS = ['I', 'II', 'III', 'IV', 'V', 'VI']
export const MARIALES = { Alma: 'Alma Redemptoris Mater', AveRegina: 'Ave Regina cælorum', ReginaCaeli: 'Regina cæli', Salve: 'Salve Regina' }
export const TONS_PREFACE = { solemnis: 'Ton solennel', ferialis: 'Ton férial', solemnior: 'Ton plus solennel' }
export const NOMS_PREFACE = { Communis: 'commune', Nat: 'de la Nativité', Epi: 'de l’Épiphanie', Quad: 'du Carême', Quad5: 'de la Sainte Croix',
  Pasch: 'pascale', Asc: 'de l’Ascension', Cord: 'du Sacré-Cœur', Regis: 'du Christ-Roi', Spiritu: 'du Saint-Esprit', Pent: 'du Saint-Esprit',
  Trinitate: 'de la Sainte Trinité', Maria: 'de la Sainte Vierge', Joseph: 'de saint Joseph', Apostolis: 'des Apôtres', Defunctorum: 'des défunts',
  Sacramento: 'du Saint-Sacrement', Dedicatio: 'de la Dédicace', Sanctis: 'de tous les saints et des patrons', Baptista: 'de saint Jean-Baptiste',
  Angelis: 'des Anges', Martyribus: 'des Martyrs', Nuptiis: 'du Mariage', Adv: 'de l’Avent' }
/** Menu des préfaces : Missel romain de 1962, préfaces ajoutées par le décret Quo magis (2020), préfaces propres. */
export const PREFACES_MISSEL = ['Communis', 'Nat', 'Epi', 'Quad', 'Quad5', 'Pasch', 'Asc', 'Cord', 'Regis', 'Spiritu', 'Trinitate', 'Maria', 'Joseph', 'Apostolis', 'Defunctorum']
export const PREFACES_QUO_MAGIS = ['Angelis', 'Baptista', 'Martyribus', 'Sacramento', 'Dedicatio', 'Sanctis', 'Nuptiis']
export const PREFACES_PROPRES = ['Adv']
/** Mentions de la préface de la Sainte Vierge (« Et te in … »). */
export const MENTIONS_MARIA = ['Veneratióne', 'Conceptióne immaculáta', 'Nativitáte', 'Annuntiatióne', 'Visitatióne', 'Purificatióne',
  'Assumptióne', 'Festivitáte', 'Transfixióne', 'Præsentatióne', 'Commemoratióne', 'Apparitióne']

const PARTIES = { Introitus: ['Introït', 'Introitus', 'Intr.'], Graduale: ['Graduel', 'Graduale', 'Grad.'], Alleluia: ['Alléluia', 'Alleluia', ''],
  Tractus: ['Trait', 'Tractus', 'Tract.'], Sequentia: ['Séquence', 'Sequentia', ''], Offertorium: ['Offertoire', 'Offertorium', 'Off.'],
  Communio: ['Communion', 'Communio', 'Comm.'] }

// Mentions de la préface de la Sainte Vierge (Divinum Officium les donne parfois sans accent)
const MENTIONS = { veneratione: 'Veneratióne', festivitate: 'Festivitáte', nativitate: 'Nativitáte', assumptione: 'Assumptióne',
  assumptionis: 'Assumptióne', annuntiatione: 'Annuntiatióne', visitatione: 'Visitatióne', purificatione: 'Purificatióne',
  presentatione: 'Præsentatióne', praesentatione: 'Præsentatióne', transfixione: 'Transfixióne', commemoratione: 'Commemoratióne',
  apparitione: 'Apparitióne', 'conceptione immaculata': 'Conceptióne immaculáta' }
export function mentionPreface(m) {
  const k = String(m || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
  return MENTIONS[k] || (m ? m.charAt(0).toUpperCase() + m.slice(1) : 'Veneratióne')
}

const estRequiem = (m) => /^Commune\/C9$/.test(m.id) || m.prefatio === 'Defunctorum'
const dimanche = (m) => /^Tempora\/.*-0$/.test(m.id)

/** Kyriale par défaut. */
export function kyrialeParDefaut(m, temps) {
  if (estRequiem(m)) return 'XVIII'
  if (temps === 'Paques') return 'I'
  if (m.marial || m.v) return m.categorie === 'Commune' || m.classe <= 2 ? 'IX' : 'X'
  if (['Avent', 'Careme', 'Passion', 'Septuagesime'].includes(temps) && m.categorie === 'Tempora') return dimanche(m) ? 'XVII' : 'XVIII'
  if (m.categorie === 'Tempora' && dimanche(m)) return m.classe === 1 ? 'I' : 'XI'
  if (m.classe === 1) return 'II'
  if (m.classe === 2) return m.prefatio === 'Apostolis' ? 'IV' : 'VIII'
  if (m.classe === 3) return 'XII'
  return 'XVI'
}

/**
 * Livret proposé pour une messe.
 * o : { date (AAAA-MM-JJ, facultative), choix (Map ou objet « messeId|partie » → id GregoBase validé) }
 */
export function composer(m, biblio, o = {}) {
  const date = o.date || (m.categorie === 'Sancti' ? dateDeFete(m.id) : null) || new Date().toISOString().slice(0, 10)
  const temps = m.temps || tempsDuJour(date)
  const tp = temps === 'Paques'
  const requiem = estRequiem(m)
  const choix = o.choix || {}
  const pieces = []
  const ajoute = (p) => pieces.push({ actif: true, ...p })

  // Propre chanté
  const propre = {}
  for (const p of m.pieces) {
    const [fr, la, abr] = PARTIES[p.partie] || [p.partie, p.partie, '']
    const n = (propre[p.partie] = (propre[p.partie] || 0) + 1)
    const cle = p.partie + (n > 1 ? n : '')
    const valide = choix[`${m.id}|${cle}`]
    const cands = p.candidats || []
    ajoute({
      cle, type: 'propre', titre: n > 1 ? `${fr} ${n}` : fr, latin: la, ref: p.ref,
      gabc: valide || cands[0]?.id || null, candidats: cands, valide: !!valide,
      aChoisir: !valide && cands.length > 1 && cands[1].score >= cands[0].score - 0.05,
      annotation: abr, texteLa: p.la, trad: p.fr, tempsPascal: tp, partie: p.partie
    })
  }
  const o1 = (cle) => pieces.find((x) => x.cle === cle)
  const ordre = []
  const prend = (cle) => { const p = o1(cle); if (p) ordre.push(p) }
  const oraison = (cle, titre, latin, t, orémus) => {
    const x = m.oraisons?.[cle]
    if (!x?.la) return null
    return { cle, type: 'oraison', titre, latin, texteLa: (orémus ? 'Orémus. ' : '') + x.la, trad: (orémus ? 'Prions. ' : '') + (x.fr || ''), actif: true }
  }
  const kyr = kyrialeParDefaut(m, temps)
  prend('Introitus')
  ordre.push({ cle: 'Kyrie', type: 'ordinaire', titre: 'Kyrie', ordinaire: 'kyrie', actif: true })
  ordre.push({ cle: 'Gloria', type: 'ordinaire', titre: 'Gloria', ordinaire: 'gloria', actif: !!m.gloria && !requiem })
  const col = oraison('Oratio', 'Collecte', 'Oratio', null, true); if (col) ordre.push(col)
  ;['Graduale', 'Alleluia', 'Alleluia2', 'Tractus', 'Sequentia'].forEach(prend)
  ordre.push({ cle: 'Credo', type: 'ordinaire', titre: 'Credo', ordinaire: 'credo', actif: !!m.credo })
  prend('Offertorium')
  const sec = oraison('Secreta', 'Secrète', 'Secreta', null, false); if (sec) ordre.push(sec)
  ordre.push({ cle: 'Prefatio', type: 'ordinaire', titre: 'Préface', latin: 'Præfatio', ordinaire: 'preface', actif: true })
  ordre.push({ cle: 'Sanctus', type: 'ordinaire', titre: 'Sanctus', ordinaire: 'sanctus', actif: true })
  ordre.push({ cle: 'Agnus', type: 'ordinaire', titre: 'Agnus Dei', ordinaire: 'agnus', actif: true })
  prend('Communio')
  const pc = oraison('Postcommunio', 'Postcommunion', 'Postcommunio', null, true); if (pc) ordre.push(pc)
  ordre.push(requiem
    ? { cle: 'Requiescant', type: 'ordinaire', titre: 'Requiescant in pace', ordinaire: 'requiescant', actif: true }
    : { cle: 'Ite', type: 'ordinaire', titre: 'Ite, missa est', ordinaire: 'ite', actif: true })
  // pièces restantes (au cas où)
  pieces.filter((p) => !ordre.includes(p)).forEach((p) => ordre.splice(ordre.findIndex((x) => x.cle === 'Credo'), 0, p))
  // Ajouts de la paroisse : après une messe Rorate, « Ecce Dominus veniet »
  if (m.id === 'Commune/C10a' && biblio.autres?.ecce_dominus_veniet) {
    ordre.push({ cle: 'Ecce', type: 'propre', titre: 'Ecce Dominus veniet', latin: 'Antienne', gabc: biblio.autres.ecce_dominus_veniet,
      annotation: 'Ant.', sansEuouae: true, actif: true, ajout: true,
      trad: 'Voici que le Seigneur viendra, et tous ses saints avec lui ; et il y aura en ce jour-là une grande lumière, alléluia.' })
  }
  if (!requiem) ordre.push({ cle: 'Mariale', type: 'propre', titre: 'Antienne mariale', latin: 'ton simple', mariale: antienneMariale(date), sansEuouae: true, actif: true, annotation: 'Ant.' })

  return {
    messeId: m.id, titre: m.fr, titreLa: m.la, date: o.date || '', temps, tp,
    kyriale: kyr, credo: 'III', preface: { cle: m.prefatio === 'Pent' ? 'Spiritu' : m.prefatio || 'Communis', ton: 'solemnis', mention: m.prefatio === 'Maria' ? mentionPreface(m.prefatio_mot) : '' },
    requiem, traductions: true, tailleOraisons: 11.5, pieces: ordre,
    soustitre: ''
  }
}

/** Identifiant GregoBase et options de rendu d'une pièce, selon les réglages du livret. */
export function partition(livret, p, biblio) {
  if (p.mariale) return { id: biblio.mariales?.[p.mariale], titre: MARIALES[p.mariale], annotation: 'Ant.', sansEuouae: true }
  if (p.type !== 'ordinaire') return { id: p.gabc, annotation: p.annotation, sansEuouae: p.sansEuouae, tempsPascal: p.tempsPascal }
  const k = livret.kyriale, ord = biblio.ordinaire?.[k] || {}
  if (livret.requiem && biblio.defunts) {
    const d = biblio.defunts
    if (p.ordinaire === 'kyrie') return { id: d.kyrie }
    if (p.ordinaire === 'sanctus') return { id: d.sanctus }
    if (p.ordinaire === 'agnus') return { id: d.agnus }
    if (p.ordinaire === 'requiescant') return { id: d.requiescant, lettrine: true }
  }
  switch (p.ordinaire) {
    case 'kyrie': return { id: ord.kyrie }
    case 'gloria': return { id: ord.gloria }
    case 'sanctus': return { id: ord.sanctus }
    case 'agnus': return { id: ord.agnus }
    case 'ite': return { id: livret.messeId.startsWith('Tempora/Pasc0-') ? biblio.ordinaire?.I?.ite_tp || ord.ite : ord.ite }
    case 'credo': return { id: biblio.credo?.[livret.credo] }
    case 'preface': {
      const pr = biblio.prefaces?.[livret.preface.cle] || biblio.prefaces?.Communis || {}
      return { id: pr[livret.preface.ton] || pr.solemnis, lettrine: false, mention: livret.preface.cle === 'Maria' ? livret.preface.mention || 'Veneratióne' : '' }
    }
    default: return { id: null }
  }
}

/** Le ton demandé existe-t-il pour cette préface ? (les défunts n'ont que le ton solennel) */
export function tonDisponible(biblio, cle, ton) { return !!biblio.prefaces?.[cle]?.[ton] }

/** Sous-titre du PDF. */
export function sousTitre(l) {
  const k = `Kyriale ${l.kyriale}${NOMS_KYRIALE[l.kyriale] && !/^(Féries|Dimanches)/.test(NOMS_KYRIALE[l.kyriale]) ? ', ' + NOMS_KYRIALE[l.kyriale] : ''}`
  return [l.titreLa !== l.titre ? l.titreLa : null, l.requiem ? null : k].filter(Boolean).join(' · ')
}
