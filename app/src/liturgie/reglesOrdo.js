// Règles de l'ordo propres à la paroisse : ce que l'ordo ajoute ou retire au calcul du moteur (rubriques 1960).
// Rangées sur le serveur (routes ordo.regles / ordo.reglesEcrire) ; tant que le serveur ne les connaît pas, les valeurs par défaut servent.
const api = async (...a) => (await import('../api.js')).api(...a)   // chargé à la demande (l'ordo reste utilisable sans)

export const REGLES_DEFAUT = {
  prefaces2020: 'choix',     // 'choix' : préface de 1962, celle de 2020 entre parenthèses ; 'defaut' : l'inverse ; 'non' : 1962 seule
  commemoraisons: 'careme',  // 'careme' : seulement du mercredi des Cendres au Samedi saint ; 'toujours' ; 'jamais'
  rorate: 'samedis',         // 'samedis' : samedis de l'Avent ; 'feries' : du lundi au samedi ; 'non'
  rorateMemeFete: true,      // proposée même quand une fête tombe ce jour-là (jamais les jours de 1re classe)
  votiveVendredi: true,      // Sacré-Cœur, 1er vendredi du mois
  votiveSamedi: true,        // Cœur immaculé de Marie, 1er samedi du mois
  votiveClasse: 3,           // permise les jours de 3e et 4e classe (3), ou de 4e classe seulement (4)
  solennites: ['fete-dieu', 'sacre-coeur', 'croix-glorieuse', 'pierre-paul'],
  autresSolennites: [],      // [{ nom, date: 'MM-JJ' }]
  penitence1962: true,       // afficher aussi la discipline de 1962
  // Corrections d'un jour : [{ date: 'AAAA-MM-JJ' (ce jour-là) ou 'MM-JJ' (chaque année), fete, classe, couleur, gloria, credo, preface, note }]
  // Pré-remplies : erreurs du moteur relevées sur l'année 2026-2027 (missel de 1962)
  corrections: [
    { date: '12-28', fete: 'Ss. Innocents, Martyrs', classe: '2e classe', couleur: 'Rouge', gloria: true, note: 'Missel de 1962 (le moteur donne le 4e jour de l’octave)' },
    { date: '01-01', fete: 'Octave de la Nativité du Seigneur', classe: '1re classe', couleur: 'Blanc', note: 'Rubriques de 1960 (le moteur donne la Circoncision, 2e classe)' },
    { date: '2027-05-19', gloria: true, note: 'Gloria : octave de la Pentecôte' },
    { date: '2027-05-22', gloria: true, note: 'Gloria : octave de la Pentecôte' },
    { date: '2027-08-22', fete: '14e dimanche après la Pentecôte', classe: '2e classe', couleur: 'Vert', gloria: true, credo: true, preface: 'de la Sainte Trinité', note: 'Le dimanche l’emporte ; Cœur immaculé de Marie en commémoraison' }
  ]
}
export const CLASSES = ['1re classe', '2e classe', '3e classe', '4e classe']
export const COULEURS_NOMS = ['Blanc', 'Rouge', 'Vert', 'Violet', 'Rose', 'Noir']
/** Correction saisie pour ce jour (ou null). */
export const correctionDu = (iso, r = REGLES) => (r.corrections || []).find((c) => c.date === iso) || (r.corrections || []).find((c) => c.date === iso.slice(5)) || null

/** Solennités qu'on peut reporter au dimanche suivant. ecart : jours après Pâques ; date : MM-JJ. */
export const SOLENNITES = [
  { cle: 'fete-dieu', nom: 'Fête-Dieu', ecart: 60 },
  { cle: 'sacre-coeur', nom: 'Sacré-Cœur', ecart: 68 },
  { cle: 'croix-glorieuse', nom: 'Croix glorieuse (titre de la paroisse)', date: '09-14' },
  { cle: 'pierre-paul', nom: 'Saints Pierre et Paul', date: '06-29' }
]

const CLE = 'liturgie.reglesOrdo'
let REGLES = { ...REGLES_DEFAUT }
try { REGLES = { ...REGLES_DEFAUT, ...JSON.parse(localStorage.getItem(CLE) || '{}') } } catch { /* ignore */ }
export const regles = () => REGLES
/** Règles reçues autrement que par ordo.regles (écran de la sacristie, sans session). */
export const definirRegles = (r) => garder(r)

function garder(r) {
  REGLES = { ...REGLES_DEFAUT, ...(r || {}) }
  try { localStorage.setItem(CLE, JSON.stringify(REGLES)) } catch { /* plein */ }
  return REGLES
}

/** Lit les règles sur le serveur. enService : false si le serveur n'a pas encore la route (fichiers .gs à coller). */
export async function chargerRegles() {
  try {
    const r = await api('ordo.regles')
    return { regles: garder(r?.regles), enService: true, historique: r?.historique || [] }
  } catch (e) {
    if (/ACTION_INCONNUE|Action inconnue|non simulée/i.test(e.code + ' ' + e.message)) return { regles: REGLES, enService: false, historique: [] }
    throw e
  }
}

export async function enregistrerRegles(r) {
  const x = await api('ordo.reglesEcrire', { regles: r })
  return { regles: garder(x?.regles), enService: true, historique: x?.historique || [], depot: x?.depot || '' }
}
