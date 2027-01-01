// Écran de la sacristie : tablette posée sur le chasublier (Galaxy Tab A 10.1, paysage), page #/sacristie sans connexion.
// À gauche l'Ordo du jour, à droite les intentions du jour ; « J'ai célébré », nouvelle intention, messe privée.
// Clé CLE_SACRISTIE (serveur) reçue une fois dans l'adresse (#/sacristie?cle=…), puis gardée sur la tablette.
// Veille après 2 minutes sans toucher (pape et archevêque, photo et armoiries) ; on en sort en touchant l'écran.
// 10 minutes avant chaque messe, l'écran se rallume seul jusqu'au début de la messe. Ni micro, ni vibrations, ni caméra.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { urlApi } from '../api.js'
import { ecouterCommandes, ecouterMessage } from './message.js'
import { chargerCalendrier } from '../liturgie/calendrier.js'
import { chargerNomsFrancais, details, fusionComm, joursDuMois, messesDuJourAppMesse } from '../liturgie/ordo.js'
import { definirRegles } from '../liturgie/reglesOrdo.js'

const CLE_CLE = 'sacristie.cle', CLE_ETAT = 'sacristie.etat', CLE_REGLAGES = 'sacristie.reglages'
const W = 1280, H = 800
const OR = '#C9A45C', OR_CLAIR = '#E2C78A', TEXTE = '#EDE6D6', BLANC = '#F5EFE2', GRIS = '#A39A89', GRIS2 = '#8E8676', LIGNE = '#2A2722'
const SERIF = "'Cormorant Garamond', Georgia, serif"
const COULEURS = { Blanc: '#E9E2CF', Rouge: '#C7362F', Vert: '#3E8E4F', Violet: '#8B5CC0', Rose: '#E48AA8', Noir: '#6B6B6B' }
const JOURS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi']
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
const TYPES = [{ v: 'Défunt', l: '† Défunt(s)' }, { v: 'Vivant', l: 'Vivant(s)' }, { v: 'Action de grâce', l: 'Action de grâce' }]
const REGLAGES_DEFAUT = { veille: 2, avant: 10 }
// Mise à jour toutes les 10 minutes (forfait avec Booster 1 Go), 15 minutes avant chaque messe, après chaque action.
const REFRESH_MS = 10 * 60000
const AVANT_MESSE_MS = 15 * 60000

const deux = (n) => String(n).padStart(2, '0')
const isoDe = (d) => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`
const decaler = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); return isoDe(new Date(y, m - 1, d + n, 12)) }
const minutes = (h) => Number(String(h).slice(0, 2)) * 60 + Number(String(h).slice(3, 5))
const heureFr = (h) => `${Number(String(h).slice(0, 2))} h ${String(h).slice(3, 5)}`
const dateLongue = (iso) => { const d = new Date(iso + 'T12:00:00'); return `${JOURS[d.getDay()]} ${d.getDate() === 1 ? '1er' : d.getDate()} ${MOIS[d.getMonth()]}` }
const lire = (k, def) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v ?? def } catch { return def } }
const ecrire = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* plein */ } }
const typeCourt = (t) => (t === 'Défunt' ? '† Défunt' : t === 'Vivant' ? 'Vivant' : t || '')

/** Clé : prise dans l'adresse (puis retirée de l'adresse), sinon celle gardée. */
function lireCle() {
  const q = new URLSearchParams((location.hash.split('?')[1] || ''))
  const c = q.get('cle')
  if (c) {
    try { localStorage.setItem(CLE_CLE, c) } catch { /* ignore */ }
    history.replaceState(null, '', location.pathname + location.search + '#/sacristie')
    return c
  }
  try { return localStorage.getItem(CLE_CLE) || '' } catch { return '' }
}

// Rapport envoyé au serveur avec chaque demande d'état : batterie, veille, version (surveillance depuis le Secrétariat)
let batterie = null
try { navigator.getBattery?.().then((b) => { batterie = b }).catch(() => {}) } catch { /* pas d'API batterie */ }
const VERSION = (() => { try { return (document.querySelector('script[type="module"][src]')?.getAttribute('src') || '').split('/').pop() } catch { return '' } })()
const rapport = (veille) => ({ batterie: batterie ? Math.round(batterie.level * 100) : null, charge: batterie ? batterie.charging : null, veille: !!veille, version: VERSION })

async function appel(action, cle, payload) {
  let rep
  try {
    rep = await fetch(urlApi(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, cle, payload }), redirect: 'follow' })
  } catch { const e = new Error('Pas de connexion. Réessayez dans un instant.'); e.code = 'RESEAU'; throw e }
  let j
  try { j = await rep.json() } catch { const e = new Error('Réponse inattendue du serveur.'); e.code = 'REPONSE'; throw e }
  if (!j.ok) { const e = new Error(j.message || 'Erreur'); e.code = j.code; throw e }
  return j.data
}

/** Ordo d'un jour : fête, classe, couleur, messe, Vêpres, pénitence (moteur de la tuile Liturgie). */
async function ordoDuJour(iso) {
  await chargerCalendrier()
  await chargerNomsFrancais().catch(() => {})
  const [y, m] = iso.split('-').map(Number)
  const j = joursDuMois(y, m).find((x) => x.iso === iso)
  const det = await details(iso).catch(() => null)
  const messes = await messesDuJourAppMesse(iso).catch(() => [])
  return { iso, j, det, messes }
}

/** Associe les messes de l'agenda d'un jour aux messes de l'AppMesse quand il y en a plusieurs (Noël : nuit, aurore, jour). */
function associer(lignes, am) {
  if (!am || am.length < 2) return
  const romaines = lignes.filter((l) => !l.intention?.privee && !/paul\s*vi/i.test(l.titre || ''))
  const noel = am.some((x) => /in nocte/i.test(x.latin))
  romaines.forEach((l, k) => {
    let i = k
    if (noel) { const h = minutes(l.heure) % 1440; i = h < 300 ? 0 : h < 600 ? 1 : 2 }
    l.am = am[Math.min(i, am.length - 1)]
  })
}

// ─── Petits éléments ───
const etiquette = { fontSize: 17, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: OR }
function Carte({ titre, children }) {
  return (
    <div style={{ background: '#121110', borderRadius: 18, padding: '14px 20px', display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={etiquette}>{titre}</div>
      {children}
    </div>
  )
}
// ─── Écran de veille : le pape et l'archevêque (photo et armoiries) ───
const VEILLE = [
  { nom: 'Léon XIV', titre: 'Pape', photo: './sacristie/photo-leon-xiv.jpg', armoiries: './sacristie/armoiries-leon-xiv.png' },
  { nom: 'Mgr Pascal Delannoy', titre: 'Archevêque de Strasbourg', photo: './sacristie/photo-delannoy.jpg', armoiries: './sacristie/armoiries-delannoy.png' }
]
function Image({ src, style, vide }) {
  const [ko, setKo] = useState(false)
  if (ko) return <div style={{ ...style, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px dashed #3A352D', color: '#5C554A', fontSize: 22, textAlign: 'center' }}>{vide}</div>
  return <img src={src} alt="" onError={() => setKo(true)} style={{ ...style, objectFit: 'contain' }} />
}
function EcranVeille({ maintenant, retard, jour, date }) {
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 34, opacity: 0.85, fontFamily: 'Inter, system-ui, sans-serif' }}>
      <div style={{ display: 'flex', gap: 90, alignItems: 'flex-end' }}>
        {VEILLE.map((p) => (
          <div key={p.nom} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18, width: 470 }}>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 22 }}>
              <Image src={p.photo} vide="Photo" style={{ width: 250, height: 320, borderRadius: 14 }} />
              <Image src={p.armoiries} vide="Armoiries" style={{ width: 230, height: 260 }} />
            </div>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontFamily: SERIF, fontWeight: 600, fontSize: 40, color: '#EDE6D6', lineHeight: 1.1 }}>{p.nom}</div>
              <div style={{ fontSize: 22, color: '#9A9080', marginTop: 4 }}>{p.titre}</div>
            </div>
          </div>
        ))}
      </div>
      {retard > 0 && <div style={{ fontSize: 28, fontWeight: 600, color: '#E0806F' }}>{retard === 1 ? '1 messe non déclarée célébrée' : `${retard} messes non déclarées célébrées`}</div>}
      <div style={{ display: 'flex', alignItems: 'stretch', gap: 18, maxWidth: 1100 }}>
        <div style={{ width: 10, borderRadius: 5, flexShrink: 0, background: COULEURS[jour?.couleur] || '#333' }} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <div style={{ fontSize: 24, color: '#9A9080' }}>{dateLongue(date)} · <span style={{ fontVariantNumeric: 'tabular-nums' }}>{maintenant.getHours()} h {String(maintenant.getMinutes()).padStart(2, '0')}</span></div>
          {jour?.fete && <div style={{ fontFamily: SERIF, fontWeight: 600, fontSize: 34, lineHeight: 1.1, color: '#D8D0BF' }}>{jour.fete}</div>}
          {jour && <div style={{ fontSize: 22, color: '#9A9080' }}>{[jour.classe, jour.couleur].filter(Boolean).join(' · ')}</div>}
        </div>
      </div>
    </div>
  )
}

/** Flèche ‹ › pour changer de jour. */
function FlecheJour({ sens, actif, onClick }) {
  return (
    <button onClick={actif ? onClick : undefined} aria-label={sens < 0 ? 'Jour précédent' : 'Jour suivant'}
      style={{ width: 64, height: 64, flexShrink: 0, borderRadius: 32, border: '1px solid #3A352D', background: '#0B0B0A', color: actif ? '#EDE6D6' : '#3A352D',
        fontSize: 40, lineHeight: '58px', padding: 0, cursor: actif ? 'pointer' : 'default', fontFamily: 'inherit' }}>{sens < 0 ? '‹' : '›'}</button>
  )
}


// ─── Calendrier du mois (deuxième écran : glisser vers le haut sur l'Ordo) ───
const JOURS_COURTS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
const moisDe = (iso) => iso.slice(0, 7)
const decalerMois = (mois, n) => { const [y, m] = mois.split('-').map(Number); const d = new Date(y, m - 1 + n, 1, 12); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }
const nomMois = (mois) => { const [y, m] = mois.split('-').map(Number); return `${MOIS[m - 1][0].toUpperCase()}${MOIS[m - 1].slice(1)} ${y}` }
const COUL_TYPE = { celebration: '#D98C7A', autre: '#8FB3C9' }

function Calendrier({ cle, aujourdhui, onFermer }) {
  const [mois, setMois] = useState(moisDe(aujourdhui))
  const [choisi, setChoisi] = useState(aujourdhui)
  const [donnees, setDonnees] = useState(() => lire('sacristie.mois.' + moisDe(aujourdhui), null))
  const [chargement, setChargement] = useState(false)
  const glisse = useRef(null)
  useEffect(() => {
    let fini = false
    const c = lire('sacristie.mois.' + mois, null)
    setDonnees(c)
    if (c && Date.now() - (c.recu || 0) < 30 * 60000) return
    setChargement(true)
    appel('sacristie.mois', cle, { mois }).then((d) => { if (fini) return; d.recu = Date.now(); ecrire('sacristie.mois.' + mois, d); setDonnees(d) })
      .catch(() => {}).finally(() => !fini && setChargement(false))
    return () => { fini = true }
  }, [mois, cle])
  const [y, m] = mois.split('-').map(Number)
  const ordo = useMemo(() => { try { return joursDuMois(y, m) } catch { return [] } }, [y, m])
  const ordoDe = (iso) => ordo.find((x) => x.iso === iso)
  const evtsDe = (iso) => (donnees?.mois === mois ? donnees.evenements : []).filter((e) => e.date === iso)
  const avecIntention = (e) => (donnees?.intentions || []).includes(`${e.date} ${e.heure}`)
  // cases : du lundi précédant le 1er au dimanche suivant la fin du mois
  const premier = new Date(y, m - 1, 1, 12), nb = new Date(y, m, 0, 12).getDate()
  const avant = (premier.getDay() + 6) % 7
  const cases = Array.from({ length: Math.ceil((avant + nb) / 7) * 7 }, (_, k) => { const d = k - avant + 1; return d >= 1 && d <= nb ? `${mois}-${String(d).padStart(2, '0')}` : null })
  const lignes = cases.length / 7
  const hCase = Math.floor((lignes > 5 ? 438 : 446) / lignes)
  const oc = ordoDe(choisi), ec = moisDe(choisi) === mois ? evtsDe(choisi) : []
  const changer = (n) => { const nm = decalerMois(mois, n); setMois(nm); setChoisi(nm === moisDe(aujourdhui) ? aujourdhui : `${nm}-01`) }
  return (
    <div style={{ position: 'absolute', inset: 0, background: '#000', zIndex: 30, padding: '20px 32px 18px', display: 'flex', flexDirection: 'column', gap: 10 }}
      onPointerDown={(e) => { glisse.current = { x: e.clientX, y: e.clientY } }}
      onPointerUp={(e) => { const g = glisse.current; glisse.current = null; if (!g) return; const dy = e.clientY - g.y, dx = e.clientX - g.x; if (dy > 110 && Math.abs(dy) > 2 * Math.abs(dx)) onFermer() }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexShrink: 0 }}>
        <FlecheJour sens={-1} actif onClick={() => changer(-1)} />
        <div style={{ fontFamily: SERIF, fontWeight: 600, fontSize: 42, color: BLANC, minWidth: 330, textAlign: 'center' }}>{nomMois(mois)}</div>
        <FlecheJour sens={1} actif onClick={() => changer(1)} />
        {mois !== moisDe(aujourdhui) && <Bouton onClick={() => { setMois(moisDe(aujourdhui)); setChoisi(aujourdhui) }} style={{ borderColor: OR, color: OR_CLAIR }}>Aujourd’hui</Bouton>}
        <span style={{ fontSize: 20, color: GRIS2 }}>{chargement ? 'Mise à jour…' : ''}</span>
        <Bouton onClick={onFermer} style={{ marginLeft: 'auto' }}>▼ Revenir</Bouton>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6, flexShrink: 0 }}>
        {JOURS_COURTS.map((j) => <div key={j} style={{ ...etiquette, color: GRIS, textAlign: 'center' }}>{j}</div>)}
        {cases.map((iso, k) => {
          if (!iso) return <div key={k} style={{ height: hCase }} />
          const o = ordoDe(iso), ev = evtsDe(iso), messes = ev.filter((e) => e.type === 'messe'), autres = ev.filter((e) => e.type !== 'messe')
          const sel = iso === choisi, auj = iso === aujourdhui, dim = k % 7 === 6
          return (
            <button key={k} onClick={() => setChoisi(iso)}
              style={{ height: hCase, display: 'flex', gap: 6, padding: '5px 7px', borderRadius: 10, textAlign: 'left', fontFamily: 'inherit', cursor: 'pointer', overflow: 'hidden',
                background: sel ? '#1E1A12' : '#0E0D0B', border: `${sel ? 2 : 1}px solid ${sel ? OR : '#24211C'}` }}>
              <div style={{ width: 5, borderRadius: 3, flexShrink: 0, background: COULEURS[o?.couleur] || '#333' }} />
              <div style={{ minWidth: 0, flexGrow: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 21, fontWeight: 700, color: auj ? '#14110B' : dim ? OR_CLAIR : TEXTE, background: auj ? OR : 'transparent', borderRadius: 12, padding: auj ? '0 7px' : 0 }}>{Number(iso.slice(8))}</span>
                  {/^1re/.test(o?.classe || '') && <span style={{ fontSize: 13, color: OR_CLAIR }}>I cl.</span>}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1px 5px', fontSize: 14, lineHeight: 1.25, color: '#CFC7B6' }}>
                  {messes.map((e, i) => <span key={i} style={{ whiteSpace: 'nowrap' }}><span style={{ color: avecIntention(e) ? OR : '#5C554A' }}>{avecIntention(e) ? '●' : '○'}</span>{e.heure.replace(':', 'h').replace('h00', 'h')}</span>)}
                  {autres.slice(0, 2).map((e, i) => <span key={'a' + i} style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%', color: COUL_TYPE[e.type] }}>{e.titre}</span>)}
                  {autres.length > 2 && <span style={{ color: GRIS2 }}>+{autres.length - 2}</span>}
                </div>
              </div>
            </button>
          )
        })}
      </div>
      <div style={{ flexGrow: 1, minHeight: 0, display: 'flex', gap: 22, borderTop: `1px solid ${LIGNE}`, paddingTop: 10 }}>
        <div style={{ width: 430, flexShrink: 0, display: 'flex', gap: 12 }}>
          <div style={{ width: 8, borderRadius: 4, flexShrink: 0, background: COULEURS[oc?.couleur] || '#333' }} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 21, color: GRIS }}>{dateLongue(choisi)}</div>
            <div style={{ fontFamily: SERIF, fontWeight: 600, fontSize: 28, lineHeight: 1.1, color: BLANC }}>{oc?.fete || '…'}</div>
            <div style={{ fontSize: 19, color: GRIS }}>{[oc?.classe, oc?.couleur].filter(Boolean).join(' · ')}</div>
          </div>
        </div>
        <div style={{ flexGrow: 1, minWidth: 0, display: 'flex', flexDirection: 'column', flexWrap: 'wrap', alignContent: 'flex-start', gap: '4px 26px', overflow: 'hidden' }}>
          {ec.length === 0 && <div style={{ fontSize: 22, color: GRIS2 }}>{donnees?.mois === mois ? 'Rien à l’agenda ce jour-là.' : 'Chargement…'}</div>}
          {ec.map((e, i) => (
            <div key={i} style={{ fontSize: 21, whiteSpace: 'nowrap', color: e.type === 'messe' ? TEXTE : COUL_TYPE[e.type] }}>
              <span style={{ fontWeight: 600, display: 'inline-block', width: 92 }}>{e.heure ? heureFr(e.heure) : 'Journée'}</span>
              {e.titre}{e.type === 'messe' && <span style={{ color: avecIntention(e) ? OR : GRIS2 }}> · {avecIntention(e) ? 'intention' : 'libre'}</span>}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function Bouton({ children, onClick, principal, style, disabled }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick}
      style={{ height: 58, padding: '0 20px', borderRadius: 29, border: `1px solid ${principal ? OR : '#4A443B'}`, background: principal ? OR : 'transparent',
        color: principal ? '#14110B' : '#E3DBCB', fontSize: 22, fontWeight: principal ? 600 : 500, fontFamily: 'inherit', cursor: 'pointer', opacity: disabled ? 0.5 : 1, ...style }}>
      {children}
    </button>
  )
}
function Puce({ actif, children, onClick, style }) {
  return (
    <button type="button" onClick={onClick}
      style={{ minHeight: 54, padding: '6px 14px', borderRadius: 14, border: `1px solid ${actif ? OR : LIGNE}`, background: actif ? '#17140F' : '#0B0B0A',
        color: TEXTE, fontSize: 21, fontFamily: 'inherit', cursor: 'pointer', lineHeight: 1.15, ...style }}>
      {children}
    </button>
  )
}
function Fenetre({ titre, sousTitre, onFermer, children }) {
  return (
    <div style={{ position: 'absolute', inset: 0, background: '#000', zIndex: 20, padding: '24px 32px', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontFamily: SERIF, fontWeight: 600, fontSize: 42, color: BLANC, lineHeight: 1.1 }}>{titre}</div>
          {sousTitre && <div style={{ fontSize: 22, color: GRIS, marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sousTitre}</div>}
        </div>
        <Bouton onClick={onFermer} style={{ flexShrink: 0 }}>Annuler</Bouton>
      </div>
      {children}
    </div>
  )
}

/** Choix du prêtre (J'ai célébré, messe privée). */
function ChoixPretre({ pretres, onChoix, occupe }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${pretres.length}, minmax(0, 1fr))`, gap: 14, flexGrow: 1 }}>
      {pretres.map((p) => (
        <button key={p.cle} type="button" disabled={occupe} onClick={() => onChoix(p)}
          style={{ borderRadius: 20, border: `1px solid ${p.cle === 'autre' ? LIGNE : '#3A3226'}`, background: p.cle === 'autre' ? '#0B0B0A' : '#17140F',
            color: p.cle === 'autre' ? '#C2B9A7' : BLANC, fontSize: 34, fontWeight: 500, fontFamily: 'inherit', cursor: 'pointer', opacity: occupe ? 0.5 : 1 }}>
          {p.nom}
        </button>
      ))}
    </div>
  )
}

function ChampIntention({ type, setType, texte, setTexte }) {
  return (
    <>
      <div style={etiquette}>Type</div>
      <div style={{ display: 'flex', gap: 10 }}>
        {TYPES.map((t) => <Puce key={t.v} actif={type === t.v} onClick={() => setType(t.v)} style={{ flex: '1 1 0' }}>{t.l}</Puce>)}
      </div>
      <label htmlFor="sac-texte" style={{ ...etiquette, marginTop: 6 }}>Intention</label>
      <textarea id="sac-texte" value={texte} onChange={(e) => setTexte(e.target.value)} placeholder="Pour…" maxLength={200}
        style={{ flexGrow: 1, minHeight: 90, boxSizing: 'border-box', resize: 'none', padding: '12px 16px', borderRadius: 14, border: '1px solid #4A443B',
          background: '#0B0B0A', color: BLANC, fontFamily: 'inherit', fontSize: 28 }} />
    </>
  )
}

export default function Sacristie() {
  const [cle, setCle] = useState(lireCle)
  const [etat, setEtat] = useState(() => lire(CLE_ETAT, null))
  const [erreurCle, setErreurCle] = useState('')
  const [maintenant, setMaintenant] = useState(() => new Date())
  const [ordo, setOrdo] = useState(null)
  const [vu, setVu] = useState(null)   // jour affiché (null = aujourd'hui)
  const [cal, setCal] = useState(false)   // calendrier du mois
  const [ordoAuj, setOrdoAuj] = useState(null)   // ordo d'aujourd'hui, pour l'écran de veille
  const [amSuivant, setAmSuivant] = useState({ iso: '', messes: [] })   // messes AppMesse du lendemain (messe de minuit)
  const [message, setMessage] = useState(undefined)   // message à la sacristie (temps réel)
  const [veille, setVeille] = useState(false)
  const [fenetre, setFenetre] = useState(null)
  const [annonce, setAnnonce] = useState(null)   // { texte, annuler?, erreur? }
  const [occupe, setOccupe] = useState(false)
  const [reglages, setReglagesBrut] = useState(() => ({ ...REGLAGES_DEFAUT, ...lire(CLE_REGLAGES, {}) }))
  const [echelle, setEchelle] = useState(1)
  const activite = useRef(Date.now())
  const reg = useRef(reglages); reg.current = reglages
  const setReglages = (r) => { setReglagesBrut(r); ecrire(CLE_REGLAGES, r) }
  const aujourdhui = isoDe(maintenant)
  const jourVu = vu || aujourdhui
  const estAujourdhui = jourVu === aujourdhui
  const JOUR_MIN = -7, JOUR_MAX = 14
  const ecartVu = Math.round((new Date(jourVu + 'T12:00:00') - new Date(aujourdhui + 'T12:00:00')) / 86400000)
  const changerJour = (n) => {
    const e = Math.max(JOUR_MIN, Math.min(JOUR_MAX, ecartVu + n))
    setVu(e === 0 ? null : decaler(aujourdhui, e))
  }
  const glisse = useRef(null)

  const reveiller = useCallback(() => { activite.current = Date.now(); setVeille(false) }, [])

  // ─── Données : toutes les 10 minutes, 15 min avant chaque messe, au changement de jour, après chaque action ───
  const dernier = useRef(0)            // dernière demande réussie
  const veilleRef = useRef(false); veilleRef.current = veille
  const etatRef = useRef(etat); etatRef.current = etat
  const actualiser = useCallback(async () => {
    if (!cle) return
    try {
      const e = await appel('sacristie.etat', cle, { rapport: rapport(veilleRef.current) })
      e.recu = Date.now()
      dernier.current = e.recu
      setEtat(e); ecrire(CLE_ETAT, e); setErreurCle('')
    } catch (e) {
      if (e.code === 'INTERDIT') setErreurCle('La clé de cet écran n’est pas reconnue.')
    }
  }, [cle])
  useEffect(() => {
    dernier.current = etatRef.current?.recu || 0
    try { if (sessionStorage.getItem('sacristie.forcer')) { sessionStorage.removeItem('sacristie.forcer'); dernier.current = 0 } } catch { /* rien */ }
    const aFaire = () => {
      const n = Date.now()
      if (n - dernier.current >= REFRESH_MS) return true
      const e = etatRef.current
      const auj = isoDe(new Date())
      if (!e || e.aujourdhui !== auj) return n - dernier.current >= 5 * 60000          // nouveau jour
      return (e.messes || []).some((m) => {
        if (m.date !== auj) return false
        const debut = new Date(`${m.date}T${String(m.heure).slice(0, 5)}:00`).getTime()
        return n >= debut - AVANT_MESSE_MS && n < debut && dernier.current < debut - AVANT_MESSE_MS
      })
    }
    const tic = () => { if (aFaire()) actualiser() }
    tic()
    const t = setInterval(tic, 60000)
    const enLigne = () => { if (Date.now() - dernier.current >= 10 * 60000) actualiser() }
    window.addEventListener('online', enLigne)
    return () => { clearInterval(t); window.removeEventListener('online', enLigne) }
  }, [actualiser])

  // Horloge (et changement de jour à minuit)
  useEffect(() => { const t = setInterval(() => setMaintenant(new Date()), 5000); return () => clearInterval(t) }, [])

  // Ordo du jour affiché (recalculé à minuit, en changeant de jour, et quand les règles de l'ordo changent)
  const reglesTexte = JSON.stringify(etat?.regles || null)
  useEffect(() => {
    let annule = false
    if (etat?.regles) definirRegles(etat.regles)
    ordoDuJour(jourVu).then((o) => !annule && setOrdo(o)).catch(() => {})
    const lendemain = decaler(jourVu, 1)
    if ((etatRef.current?.messes || []).some((m) => m.date === lendemain && m.heure < '03:00'))
      messesDuJourAppMesse(lendemain).then((ms) => !annule && setAmSuivant({ iso: lendemain, messes: ms })).catch(() => {})
    return () => { annule = true }
  }, [jourVu, reglesTexte])   // eslint-disable-line react-hooks/exhaustive-deps

  // Mise à l'échelle : la page est dessinée en 1280 × 800 puis agrandie ou réduite à l'écran
  useEffect(() => {
    const f = () => setEchelle(Math.min(window.innerWidth / W, window.innerHeight / H))
    f(); window.addEventListener('resize', f)
    document.title = 'Sacristie'
    document.body.style.background = '#000'
    return () => window.removeEventListener('resize', f)
  }, [])

  // Écran gardé allumé (la tablette est aussi réglée pour rester allumée en charge)
  useEffect(() => {
    let verrou = null
    const prendre = async () => { try { if (document.visibilityState === 'visible' && navigator.wakeLock) verrou = await navigator.wakeLock.request('screen') } catch { /* refusé */ } }
    prendre()
    document.addEventListener('visibilitychange', prendre)
    return () => { document.removeEventListener('visibilitychange', prendre); try { verrou?.release() } catch { /* ignore */ } }
  }, [])


  // ─── Intentions et messes d'aujourd'hui ───
  const jour = useMemo(() => {
    const ms = (etat?.messes || []).filter((m) => m.date === jourVu)
    const ints = (etat?.intentions || []).filter((i) => i.date === jourVu)
    const lignes = ms.map((m) => ({ heure: m.heure, titre: m.titre, intention: ints.find((i) => i.heure === m.heure) || null }))
    ints.forEach((i) => { if (!lignes.some((l) => l.intention?.id === i.id)) lignes.push({ heure: i.heure, titre: i.privee ? 'Messe privée' : '', intention: i }) })
    lignes.forEach((l) => { l.cle = minutes(l.heure) })
    associer(lignes, ordo?.iso === jourVu ? ordo.messes : null)
    // Messe de la nuit suivante (minuit, avant 3 h) : affichée aussi le soir d'avant
    const lendemain = decaler(jourVu, 1)
    const nuit = (etat?.messes || []).filter((m) => m.date === lendemain && m.heure < '03:00').map((m) => ({ heure: m.heure, titre: m.titre, nuit: true, cle: 1440 + minutes(m.heure),
      intention: (etat?.intentions || []).find((i) => i.date === lendemain && i.heure === m.heure) || null }))
    if (nuit.length) {
      const am = amSuivant.iso === lendemain ? amSuivant.messes : null
      if (am && am.length > 1) { const tous = (etat?.messes || []).filter((m) => m.date === lendemain).map((m) => ({ heure: m.heure, titre: m.titre })); associer(tous, am); nuit.forEach((l) => { l.am = tous.find((x) => x.heure === l.heure)?.am }) }
      lignes.push(...nuit)
    }
    lignes.sort((a, b) => a.cle - b.cle)
    const mn = maintenant.getHours() * 60 + maintenant.getMinutes()
    const prochaine = estAujourdhui ? lignes.find((l) => !l.intention?.celebrant && l.cle >= mn - 60) : null
    return { lignes, prochaine }
  }, [etat, jourVu, estAujourdhui, maintenant, ordo, amSuivant])
  const demain = useMemo(() => {
    const d = decaler(aujourdhui, 1)
    const ms = (etat?.messes || []).filter((m) => m.date === d)
    return ms.map((m) => `${heureFr(m.heure)} ${(etat?.intentions || []).some((i) => i.date === d && i.heure === m.heure) ? 'une intention' : 'libre'}`).join(' · ')
  }, [etat, aujourdhui])

  // Mise à jour de l'appli : la page reste ouverte des jours entiers, elle cherche donc elle-même une nouvelle
  // version toutes les 10 minutes, et se recharge dès que le service worker en a installé une (hors fenêtre ouverte).
  const fenetreRef = useRef(fenetre); fenetreRef.current = fenetre
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    const verifier = () => navigator.serviceWorker.getRegistration().then((r) => r && r.update()).catch(() => {})
    const t = setInterval(verifier, 10 * 60000)
    const avait = !!navigator.serviceWorker.controller
    let attente = null
    const recharger = () => {
      if (fenetreRef.current || Date.now() - activite.current < 20000) { attente = setTimeout(recharger, 15000); return }
      location.reload()
    }
    const changement = () => { if (avait) recharger() }
    navigator.serviceWorker.addEventListener('controllerchange', changement)
    return () => { clearInterval(t); clearTimeout(attente); navigator.serviceWorker.removeEventListener('controllerchange', changement) }
  }, [])

  // « Rafraîchir la tablette » depuis le Secrétariat : allume l'écran, cherche la dernière version et recharge tout
  useEffect(() => {
    if (!cle) return
    return ecouterCommandes(() => {
      activite.current = Date.now(); setVeille(false)
      const fin = () => { try { sessionStorage.setItem('sacristie.forcer', '1') } catch { /* rien */ } location.reload() }
      try { navigator.serviceWorker?.getRegistration().then((r) => r && r.update()).catch(() => {}).finally(() => setTimeout(fin, 1500)) } catch { fin() }
    })
  }, [cle])

  // Message à la sacristie, reçu en temps réel (il ne rallume pas l'écran)
  useEffect(() => { if (cle) return ecouterMessage(setMessage) }, [cle])
  const msg = message === undefined ? etat?.message : message

  // Calendrier : retour seul à l'écran principal après 2 minutes sans toucher
  useEffect(() => {
    if (!cal) return
    const t = setInterval(() => { if (Date.now() - activite.current > 120000) setCal(false) }, 10000)
    return () => clearInterval(t)
  }, [cal])

  // Retour seul à aujourd'hui après 2 minutes sans toucher
  useEffect(() => {
    if (!vu) return
    const t = setInterval(() => { if (Date.now() - activite.current > 120000) setVu(null) }, 10000)
    return () => clearInterval(t)
  }, [vu])

  // ─── Veille après quelques minutes sans toucher ; rallumé seul de 10 min avant chaque messe jusqu'à son début ───
  useEffect(() => {
    const t = setInterval(() => {
      const n = Date.now(), r = reg.current
      // heure réelle de chaque messe (la messe de minuit tombe le lendemain : rallumage à 23 h 50 la veille)
      const avantMesse = (etat?.messes || []).some((m) => { const t = new Date(`${m.date}T${String(m.heure).slice(0, 5)}:00`).getTime(); return n >= t - r.avant * 60000 && n < t })
      if (avantMesse) { setVeille(false); return }
      if (!fenetre && Date.now() - activite.current > r.veille * 60000) setVeille(true)
    }, 5000)
    return () => clearInterval(t)
  }, [etat, fenetre])

  const toucher = (e) => {
    if (veille) { e.preventDefault(); e.stopPropagation() }   // le premier toucher ne fait que rallumer
    reveiller()
  }

  // Plein écran (sans barre de Chrome ni barres d'Android) : redemandé à chaque toucher s'il a été perdu.
  // Le navigateur ne l'accorde qu'après un geste de l'utilisateur (fin de toucher), pas au chargement.
  const pleinEcran = () => {
    const el = document.documentElement
    if (document.fullscreenElement || !el.requestFullscreen) return
    el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {})
  }

  const dire = (texte, extra = {}) => {
    setAnnonce({ texte, ...extra, id: Date.now() })
    const id = Date.now()
    setTimeout(() => setAnnonce((a) => (a && a.id <= id ? null : a)), extra.duree || 10000)
  }
  const nomPretre = (c) => (etat?.pretres || []).find((p) => p.cle === c)?.nom || 'Autre prêtre'

  // ─── Actions ───
  const celebrer = async (intention, pretre) => {
    setOccupe(true)
    try {
      await appel('sacristie.celebrer', cle, { id: intention.id, celebrant: pretre.cle })
      setFenetre(null)
      majIntention(intention.id, { celebrant: pretre.cle })
      dire(`Célébrée · ${pretre.nom}`, {
        annuler: async () => {
          try { await appel('sacristie.celebrer', cle, { id: intention.id, celebrant: '' }); majIntention(intention.id, { celebrant: '' }); dire('Annulé', { duree: 3000 }) }
          catch (e) { dire(e.message, { erreur: true }) }
        }
      })
      actualiser()
    } catch (e) { dire(e.message, { erreur: true }) } finally { setOccupe(false) }
  }
  const majIntention = (id, champs) => setEtat((e) => { if (!e) return e; const n = { ...e, intentions: e.intentions.map((i) => (i.id === id ? { ...i, ...champs } : i)) }; ecrire(CLE_ETAT, n); return n })

  const enregistrer = async (action, payload, message) => {
    setOccupe(true)
    try {
      await appel(action, cle, payload)
      setFenetre(null)
      dire(message, { duree: 5000 })
      await actualiser()
    } catch (e) { dire(e.message, { erreur: true }) } finally { setOccupe(false) }
  }

  // Rappel : intentions d'hier, ou d'aujourd'hui commencées depuis plus d'une heure, sans « J'ai célébré »
  const nonDeclarees = useMemo(() => {
    const hier = decaler(aujourdhui, -1), mn = maintenant.getHours() * 60 + maintenant.getMinutes()
    return (etat?.intentions || []).filter((i) => !i.celebrant && (i.date === hier || (i.date === aujourdhui && i.heure && minutes(i.heure) + 60 <= mn)))
      .sort((a, b) => (a.date + a.heure).localeCompare(b.date + b.heure))
  }, [etat, aujourdhui, maintenant])
  // Liste des messes : signe « plus bas » quand une messe est cachée
  const listeRef = useRef(null)
  const [plusBas, setPlusBas] = useState(false)
  const verifierPlusBas = () => { const e = listeRef.current; setPlusBas(!!e && e.scrollHeight - e.scrollTop - e.clientHeight > 8) }
  useEffect(() => { verifierPlusBas() })   // après chaque affichage
  const libreDe = (l) => (etat?.libres || []).find((x) => x.date === (l.nuit ? decaler(jourVu, 1) : jourVu) && x.heure === l.heure) || null
  useEffect(() => { if (ordo?.iso === aujourdhui) setOrdoAuj(ordo) }, [ordo, aujourdhui])
  const o = ordo?.iso === jourVu ? ordo : null
  const penitence = [o?.j?.obligation, o?.j?.actuelle].filter(Boolean).join(' · ')
  const f = o ? fusionComm(o.j?.comm, o.det?.vepres) : {}
  // Plusieurs messes (Noël…) : la carte Messe donne celle de la prochaine messe
  const mp = (estAujourdhui && jour.prochaine?.am) || null
  const m = mp || o?.det?.messe
  const horsLigne = etat?.recu && Date.now() - etat.recu > 25 * 60000

  // ─── Sans clé ─── (après tous les « use… » : React exige le même nombre d'appels à chaque affichage)
  if (!cle || erreurCle) {
    return <SansCle message={erreurCle} onCle={(c) => { try { localStorage.setItem(CLE_CLE, c) } catch { /* ignore */ } setErreurCle(''); setCle(c) }} />
  }

  return (
    <div onPointerDownCapture={toucher} onPointerUpCapture={pleinEcran} onClickCapture={pleinEcran} style={{ position: 'fixed', inset: 0, background: '#000', overflow: 'hidden', touchAction: 'manipulation', userSelect: 'none' }}>
      <div style={{ position: 'absolute', left: '50%', top: '50%', width: W, height: H, transform: `translate(-50%, -50%) scale(${echelle})`, transformOrigin: 'center',
        boxSizing: 'border-box', padding: '26px 32px 22px', color: TEXTE, fontFamily: 'Inter, system-ui, sans-serif', display: 'flex', gap: 28 }}>

        {/* ─── Ordo ─── */}
        <div style={{ width: 600, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 16, minHeight: 0 }}
          onPointerDown={(e) => { glisse.current = { x: e.clientX, y: e.clientY } }}
          onPointerUp={(e) => {
            const g = glisse.current; glisse.current = null
            if (!g || veille) return
            const dx = (e.clientX - g.x) / echelle, dy = (e.clientY - g.y) / echelle
            if (Math.abs(dx) > 90 && Math.abs(dx) > 2 * Math.abs(dy)) changerJour(dx < 0 ? 1 : -1)
          }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <FlecheJour sens={-1} actif={ecartVu > JOUR_MIN} onClick={() => changerJour(-1)} />
            <Appui onLong={() => setFenetre({ type: 'reglages' })}>
              <div style={{ fontSize: 26, fontWeight: 500, color: estAujourdhui ? '#C2B9A7' : OR_CLAIR, whiteSpace: 'nowrap' }}>{dateLongue(jourVu)}</div>
              <div style={{ fontSize: 40, fontWeight: 600, color: '#EDE6D6', lineHeight: 1.1, marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
                {maintenant.getHours()} h {String(maintenant.getMinutes()).padStart(2, '0')}
              </div>
            </Appui>
            <FlecheJour sens={1} actif={ecartVu < JOUR_MAX} onClick={() => changerJour(1)} />
            {!estAujourdhui && <Bouton onClick={() => setVu(null)} style={{ marginLeft: 'auto', borderColor: OR, color: OR_CLAIR }}>Aujourd’hui</Bouton>}
          </div>
          <div style={{ display: 'flex', gap: 16, alignItems: 'stretch' }}>
            <div style={{ width: 16, borderRadius: 8, background: COULEURS[o?.j?.couleur] || '#333', flexShrink: 0 }} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
              <div style={{ fontFamily: SERIF, fontWeight: 600, fontSize: (o?.j?.fete || '').length > 40 ? 44 : 54, lineHeight: 1.04, color: BLANC }}>{o?.j?.fete || '…'}</div>
              <div style={{ fontSize: 26, color: '#C2B9A7' }}>{[o?.j?.classe, o?.j?.couleur].filter(Boolean).join(' · ')}</div>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, flexGrow: 1, minHeight: 0, overflow: 'hidden' }}>
            <Carte titre={mp ? `Messe de ${heureFr(jour.prochaine.heure)}${jour.prochaine.nuit ? ' (cette nuit)' : ''}` : 'Messe'}>
              {mp && <div style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 28, lineHeight: 1.15, color: OR_CLAIR }}>{mp.titre}</div>}
              {m?.texte ? <div style={{ fontSize: 30, lineHeight: 1.25 }}>{m.texte}</div> : m ? (
                <div style={{ fontSize: 30, lineHeight: 1.25 }}>{m.gloria ? 'Gloria' : 'Sans Gloria'} · {m.credo ? 'Credo' : 'Sans Credo'}{m.preface ? <><br />Préface {m.preface}</> : null}</div>
              ) : <div style={{ fontSize: 30, color: GRIS2 }}>…</div>}
              {o?.det?.plusieurs && !mp && <div style={{ fontSize: 22, color: GRIS }}>{o.det.plusieurs}</div>}
              {(o?.j?.choix || []).length > 0 && <div style={{ fontSize: 22, color: OR_CLAIR }}>Au choix : {o.j.choix.map((c) => c.texte).join(' · ')}</div>}
              {f.comm && <div style={{ fontSize: 22, fontStyle: 'italic', color: GRIS }}>{f.comm}</div>}
            </Carte>
            <Carte titre="Vêpres">
              <div style={{ fontSize: 30, lineHeight: 1.25 }}>{f.vepres || '…'}</div>
              {o?.det?.magnificat && <div style={{ fontSize: 26, lineHeight: 1.25, color: '#C2B9A7' }}>Ant. Magn. <span style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 30, color: BLANC }}>{o.det.magnificat}</span></div>}
            </Carte>
            {(penitence || o?.j?.ancienne) && <Carte titre="Pénitence">
              {penitence && <div style={{ fontSize: 30, lineHeight: 1.25 }}>{penitence}</div>}
              {o?.j?.ancienne && <div style={{ fontSize: penitence ? 21 : 30, color: penitence ? GRIS : TEXTE }}>1962 : {o.j.ancienne}</div>}
            </Carte>}
          </div>
          <button onClick={() => setCal(true)}
            style={{ flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14, height: 64, borderRadius: 32,
              background: 'linear-gradient(180deg, #2A2316 0%, #1A160E 100%)', border: `1.5px solid ${OR}`, color: OR_CLAIR,
              fontFamily: SERIF, fontWeight: 600, fontSize: 30, letterSpacing: 0.3, cursor: 'pointer', boxShadow: '0 2px 10px rgba(201,162,90,0.15)' }}>
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
              <rect x="3" y="4.5" width="18" height="16" rx="2.5" /><path d="M3 9.5h18M8 2.5v4M16 2.5v4" />
              <circle cx="8" cy="13.5" r=".9" fill="currentColor" /><circle cx="12" cy="13.5" r=".9" fill="currentColor" /><circle cx="16" cy="13.5" r=".9" fill="currentColor" />
              <circle cx="8" cy="17" r=".9" fill="currentColor" /><circle cx="12" cy="17" r=".9" fill="currentColor" />
            </svg>
            Calendrier du mois
          </button>
        </div>

        <div style={{ width: 2, background: '#1F1D1A', flexShrink: 0 }} />

        {/* ─── Intentions du jour ─── */}
        <div style={{ flexGrow: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
          {msg?.texte && (
            <div style={{ flexShrink: 0, padding: '14px 20px', borderRadius: 18, background: '#1E1A12', border: `2px solid ${OR}` }}>
              <div style={etiquette}>Message{msg.cree_le ? ` · ${new Date(msg.cree_le).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h ')}` : ''}{msg.auteur ? ` · ${msg.auteur}` : ''}</div>
              <div style={{ fontSize: 30, lineHeight: 1.25, color: BLANC, marginTop: 4, overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>{msg.texte}</div>
            </div>
          )}
          <div style={{ fontFamily: SERIF, fontWeight: 600, fontSize: 40, color: BLANC, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {estAujourdhui ? 'Intentions du jour' : `Intentions · ${dateLongue(jourVu)}`}
          </div>
          <div ref={listeRef} onScroll={verifierPlusBas} style={{ display: 'flex', flexDirection: 'column', gap: 12, flexGrow: 1, minHeight: 0, overflowY: 'auto' }}>
            {!etat && <div style={{ fontSize: 26, color: GRIS }}>Chargement…</div>}
            {etat && ecartVu < -1 && <div style={{ fontSize: 28, color: GRIS }}>Les intentions des jours passés ne sont pas affichées ici.</div>}
            {etat && ecartVu >= -1 && jour.lignes.length === 0 && <div style={{ fontSize: 28, color: GRIS }}>{estAujourdhui ? 'Pas de messe à l’agenda aujourd’hui.' : 'Pas de messe à l’agenda ce jour-là.'}</div>}
            {jour.lignes.map((l, k) => {
              const it = l.intention, fait = !!it?.celebrant, proch = jour.prochaine === l
              const passee = estAujourdhui && l.cle < maintenant.getHours() * 60 + maintenant.getMinutes() - 60
              return (
                <div key={k} style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: proch ? 20 : '14px 20px', borderRadius: 18, flexShrink: 0,
                  background: proch ? '#17140F' : '#0B0B0A', border: `1px solid ${proch ? OR : '#1F1D1A'}` }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 18 }}>
                    <div style={{ width: 150, flexShrink: 0, whiteSpace: 'nowrap' }}>
                      {proch && <div style={etiquette}>Prochaine</div>}
                      <div style={{ fontSize: proch ? 42 : 34, fontWeight: 600, lineHeight: 1.15, color: fait || (passee && !it) ? GRIS2 : BLANC }}>{heureFr(l.heure)}</div>
                      {l.nuit && <div style={{ fontSize: 20, color: GRIS }}>cette nuit</div>}
                    </div>
                    <div style={{ flexGrow: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {l.am && <div style={{ fontSize: 21, color: '#C2B9A7', fontStyle: 'italic' }}>{l.am.titre}</div>}
                      {it ? <>
                        <div style={{ ...etiquette, color: fait ? GRIS2 : OR }}>{typeCourt(it.type)}{it.privee ? ' · messe privée' : ''}</div>
                        <div style={{ fontFamily: proch ? SERIF : 'inherit', fontWeight: proch ? 600 : 400, fontSize: proch ? 40 : 30, lineHeight: 1.15, color: fait ? GRIS : BLANC, overflowWrap: 'break-word', wordBreak: 'normal', hyphens: 'manual' }}>{it.texte}</div>
                        {fait && <div style={{ fontSize: 22, color: '#7FB08A' }}>✓ Célébrée · {nomPretre(it.celebrant)}</div>}
                      </> : libreDe(l) ? (
                        <button onClick={() => setFenetre({ type: 'ajout', fixe: libreDe(l) })}
                          style={{ alignSelf: 'flex-start', marginTop: proch ? 18 : 0, padding: '6px 16px', borderRadius: 999, border: '1px dashed #5C554A', background: 'transparent', color: GRIS, fontSize: 26, fontFamily: 'inherit', cursor: 'pointer' }}>
                          Pas d’intention · <span style={{ color: OR_CLAIR }}>+ ajouter</span>
                        </button>
                      ) : <div style={{ fontSize: 28, color: GRIS2, paddingTop: proch ? 22 : 4 }}>Pas d’intention</div>}
                    </div>
                  </div>
                  {it && !fait && !proch && (estAujourdhui || ecartVu === -1) && <Bouton onClick={() => setFenetre({ type: 'pretre', intention: it, heure: l.heure })} style={{ height: 56, fontSize: 24 }}>J’ai célébré</Bouton>}
                  {it && !fait && proch && <Bouton principal onClick={() => setFenetre({ type: 'pretre', intention: it, heure: l.heure })} style={{ height: 64, fontSize: 26 }}>J’ai célébré</Bouton>}
                </div>
              )
            })}
          </div>
          {plusBas && <button onClick={() => listeRef.current?.scrollBy({ top: 240, behavior: 'smooth' })}
            style={{ flexShrink: 0, marginTop: -6, padding: '4px 0', background: 'transparent', border: 'none', color: OR_CLAIR, fontSize: 22, fontFamily: 'inherit', cursor: 'pointer' }}>▼ plus bas</button>}
          {nonDeclarees.length > 0 && (
            <button onClick={() => setFenetre({ type: 'retard' })}
              style={{ flexShrink: 0, textAlign: 'left', padding: '12px 18px', borderRadius: 16, background: '#2A1210', border: '2px solid #C0392B', color: '#F2C4BE', fontSize: 25, fontFamily: 'inherit', cursor: 'pointer' }}>
              {nonDeclarees.length === 1 ? '1 messe non déclarée célébrée' : `${nonDeclarees.length} messes non déclarées célébrées`} — toucher pour déclarer
            </button>
          )}
          <div style={{ display: 'flex', gap: 12 }}>
            <Bouton onClick={() => setFenetre({ type: 'privee' })} style={{ flex: '1 1 0' }}>Messe privée</Bouton>
            <Bouton onClick={() => setFenetre({ type: 'ajout' })} style={{ flex: '1 1 0', borderColor: OR, color: OR_CLAIR }}>+ Intention</Bouton>
          </div>
          <div style={{ fontSize: 22, color: GRIS, minHeight: 27 }}>
            {demain && estAujourdhui ? `Demain : ${demain}` : ''}
            {horsLigne && <span style={{ color: '#C98A5C' }}>{demain && estAujourdhui ? ' · ' : ''}Hors connexion (données de {new Date(etat.recu).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })})</span>}
          </div>
        </div>

        {cal && <Calendrier cle={cle} aujourdhui={aujourdhui} onFermer={() => setCal(false)} />}
        {/* ─── Fenêtres ─── */}
        {fenetre?.type === 'pretre' && (
          <Fenetre titre="Qui a célébré ?" sousTitre={`Messe de ${heureFr(fenetre.heure)} · ${fenetre.intention.texte}`} onFermer={() => setFenetre(null)}>
            <ChoixPretre pretres={etat?.pretres || []} occupe={occupe} onChoix={(p) => celebrer(fenetre.intention, p)} />
          </Fenetre>
        )}
        {fenetre?.type === 'retard' && (
          <Fenetre titre="Messes non déclarées" sousTitre="Touchez une intention pour dire qui l’a célébrée." onFermer={() => setFenetre(null)}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {nonDeclarees.length === 0 && <div style={{ fontSize: 26, color: GRIS }}>Tout est déclaré.</div>}
              {nonDeclarees.map((i) => (
                <button key={i.id} onClick={() => setFenetre({ type: 'pretre', intention: i, heure: i.heure })}
                  style={{ display: 'flex', alignItems: 'baseline', gap: 18, textAlign: 'left', padding: '14px 18px', borderRadius: 14, background: '#14120E', border: '1px solid #3A352D', color: BLANC, fontFamily: 'inherit', cursor: 'pointer' }}>
                  <span style={{ fontSize: 24, color: GRIS, width: 210, flexShrink: 0 }}>{i.date === aujourdhui ? 'Aujourd’hui' : 'Hier'} {heureFr(i.heure)}</span>
                  <span style={{ fontSize: 26 }}>{i.type === 'Défunt' || i.type === 'Défunts' ? '† ' : ''}{i.texte}</span>
                </button>
              ))}
            </div>
          </Fenetre>
        )}
        {fenetre?.type === 'ajout' && <FenetreAjout libres={etat?.libres || []} fixe={fenetre.fixe} occupe={occupe} onFermer={() => setFenetre(null)}
          onEnregistrer={(x) => enregistrer('sacristie.ajouter', x, 'Intention enregistrée')} />}
        {fenetre?.type === 'privee' && <FenetrePrivee aujourdhui={aujourdhui} pretres={etat?.pretres || []} occupe={occupe} onFermer={() => setFenetre(null)}
          onEnregistrer={(x) => enregistrer('sacristie.privee', x, 'Messe privée enregistrée')} />}
        {fenetre?.type === 'reglages' && <FenetreReglages reglages={reglages} setReglages={setReglages} onFermer={() => setFenetre(null)}
          onRecharger={() => location.reload()} onOublierCle={() => { try { localStorage.removeItem(CLE_CLE) } catch { /* ignore */ } setCle('') }} etat={etat} />}

        {annonce && (
          <div style={{ position: 'absolute', left: '50%', bottom: 26, transform: 'translateX(-50%)', zIndex: 30, display: 'flex', alignItems: 'center', gap: 20,
            padding: '14px 18px 14px 26px', borderRadius: 20, background: annonce.erreur ? '#3A1512' : '#1A2A1D', border: `1px solid ${annonce.erreur ? '#C7362F' : '#7FB08A'}`, fontSize: 24, color: BLANC }}>
            {annonce.texte}
            {annonce.annuler && <Bouton onClick={() => { const a = annonce.annuler; setAnnonce(null); a() }} style={{ height: 50 }}>Annuler</Bouton>}
          </div>
        )}
      </div>

      {/* Écran noir (veille) : le premier toucher rallume */}
      {veille && <div style={{ position: 'fixed', inset: 0, background: '#000', zIndex: 50 }}>
        <div style={{ position: 'absolute', left: '50%', top: '50%', width: W, height: H, transform: `translate(-50%, -50%) scale(${echelle})`, transformOrigin: 'center' }}>
          <EcranVeille maintenant={maintenant} retard={nonDeclarees.length} jour={ordoAuj?.iso === aujourdhui ? ordoAuj.j : null} date={aujourdhui} />
        </div>
      </div>}
    </div>
  )
}

/** Appui long (3 secondes) : ouvre les réglages de l'écran. */
function Appui({ onLong, children }) {
  const t = useRef(null)
  const debut = () => { t.current = setTimeout(onLong, 3000) }
  const fin = () => clearTimeout(t.current)
  return <div onPointerDown={debut} onPointerUp={fin} onPointerLeave={fin} onPointerCancel={fin}>{children}</div>
}

function FenetreAjout({ libres, fixe, occupe, onFermer, onEnregistrer }) {
  const [choix, setChoix] = useState(fixe ? fixe.date + ' ' + fixe.heure : null)
  const [type, setType] = useState('Défunt')
  const [texte, setTexte] = useState('')
  return (
    <Fenetre titre="Nouvelle intention" sousTitre={fixe ? `Messe du ${dateLongue(fixe.date)} à ${heureFr(fixe.heure)}` : undefined} onFermer={onFermer}>
      <div style={{ display: 'flex', gap: 24, flexGrow: 1, minHeight: 0 }}>
        {!fixe && <div style={{ width: 360, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0 }}>
          <div style={etiquette}>Messe libre</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, overflowY: 'auto', minHeight: 0 }}>
            {libres.length === 0 && <div style={{ fontSize: 24, color: GRIS }}>Aucune messe libre dans les 30 prochains jours.</div>}
            {libres.map((l) => {
              const k = l.date + ' ' + l.heure
              return (
                <Puce key={k} actif={choix === k} onClick={() => setChoix(k)} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexShrink: 0, textAlign: 'left' }}>
                  <span>{dateLongue(l.date)}</span><span style={{ fontWeight: 600 }}>{heureFr(l.heure)}</span>
                </Puce>
              )
            })}
          </div>
        </div>}
        <div style={{ flexGrow: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <ChampIntention type={type} setType={setType} texte={texte} setTexte={setTexte} />
          <Bouton principal disabled={occupe || !choix || !texte.trim()} style={{ height: 64, fontSize: 26 }}
            onClick={() => { const [date, heure] = choix.split(' '); onEnregistrer({ date, heure, type, texte }) }}>Enregistrer</Bouton>
        </div>
      </div>
    </Fenetre>
  )
}

function FenetrePrivee({ aujourdhui, pretres, occupe, onFermer, onEnregistrer }) {
  const [jourChoisi, setJour] = useState('auj')
  const [autre, setAutre] = useState(decaler(aujourdhui, -2))
  const [heure, setHeure] = useState('07:30')
  const [type, setType] = useState('Défunt')
  const [texte, setTexte] = useState('')
  const [etape, setEtape] = useState(1)
  const date = jourChoisi === 'auj' ? aujourdhui : jourChoisi === 'hier' ? decaler(aujourdhui, -1) : autre
  if (etape === 2) {
    return (
      <Fenetre titre="Qui a célébré ?" sousTitre={`Messe privée · ${dateLongue(date)} à ${heureFr(heure)} · ${texte}`} onFermer={onFermer}>
        <ChoixPretre pretres={pretres} occupe={occupe} onChoix={(p) => onEnregistrer({ date, heure, type, texte, celebrant: p.cle })} />
      </Fenetre>
    )
  }
  const champ = { height: 64, boxSizing: 'border-box', padding: '0 16px', borderRadius: 14, border: '1px solid #4A443B', background: '#0B0B0A', color: BLANC, fontFamily: 'inherit', fontSize: 30, colorScheme: 'dark' }
  return (
    <Fenetre titre="Messe privée" onFermer={onFermer}>
      <div style={{ display: 'flex', gap: 24, flexGrow: 1, minHeight: 0 }}>
        <div style={{ width: 360, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={etiquette}>Date</div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Puce actif={jourChoisi === 'auj'} onClick={() => setJour('auj')}>Aujourd’hui</Puce>
            <Puce actif={jourChoisi === 'hier'} onClick={() => setJour('hier')}>Hier</Puce>
            <Puce actif={jourChoisi === 'autre'} onClick={() => setJour('autre')}>Autre jour</Puce>
          </div>
          {jourChoisi === 'autre' && <input type="date" value={autre} min={decaler(aujourdhui, -30)} max={aujourdhui} onChange={(e) => setAutre(e.target.value)} style={champ} />}
          <label htmlFor="sac-heure" style={{ ...etiquette, marginTop: 6 }}>Heure</label>
          <input id="sac-heure" type="time" value={heure} onChange={(e) => setHeure(e.target.value)} style={{ ...champ, fontWeight: 600 }} />
        </div>
        <div style={{ flexGrow: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <ChampIntention type={type} setType={setType} texte={texte} setTexte={setTexte} />
          <Bouton principal disabled={occupe || !texte.trim() || !/^\d\d:\d\d$/.test(heure) || !date} style={{ height: 64, fontSize: 26 }} onClick={() => setEtape(2)}>Enregistrer · J’ai célébré</Bouton>
        </div>
      </div>
    </Fenetre>
  )
}

function FenetreReglages({ reglages: r, setReglages, onFermer, onRecharger, onOublierCle, etat }) {
  const ligne = { display: 'flex', alignItems: 'center', gap: 18, fontSize: 24 }
  const curseur = (cle, min, max, pas = 1) => (
    <input type="range" min={min} max={max} step={pas} value={r[cle]} onChange={(e) => setReglages({ ...r, [cle]: Number(e.target.value) })} style={{ flexGrow: 1, height: 40, accentColor: OR }} />
  )
  return (
    <Fenetre titre="Réglages de l’écran" sousTitre={etat?.recu ? `Données reçues à ${new Date(etat.recu).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : 'Pas encore de données'} onFermer={onFermer}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '18px 40px', alignContent: 'start' }}>
        <div style={ligne}>Veille après {r.veille} min sans toucher {curseur('veille', 1, 15)}</div>
        <div style={ligne}>Rallumé seul {r.avant} min avant chaque messe {curseur('avant', 0, 30)}</div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <Bouton onClick={onRecharger}>Recharger la page</Bouton>
          <Bouton onClick={() => { if (window.confirm('Oublier la clé de cet écran ? Il faudra rouvrir l’adresse avec la clé.')) onOublierCle() }}>Oublier la clé</Bouton>
        </div>
      </div>
      <div style={{ fontSize: 19, color: GRIS2, marginTop: 'auto' }}>L’écran reste rallumé jusqu’au début de la messe. Ces réglages restent sur cette tablette.</div>
    </Fenetre>
  )
}

function SansCle({ message, onCle }) {
  const [v, setV] = useState('')
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#000', color: TEXTE, fontFamily: 'Inter, system-ui, sans-serif', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <div style={{ maxWidth: 640, display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div style={{ fontFamily: SERIF, fontWeight: 600, fontSize: 40, color: BLANC }}>Écran de la sacristie</div>
        <div style={{ fontSize: 20, color: GRIS }}>{message || 'Cet écran a besoin de sa clé.'} Ouvrez l’adresse complète donnée par le secrétariat (elle se termine par « ?cle=… »), ou collez la clé ici.</div>
        <input value={v} onChange={(e) => setV(e.target.value.trim())} placeholder="Clé" aria-label="Clé de l’écran"
          style={{ height: 56, padding: '0 16px', borderRadius: 12, border: '1px solid #4A443B', background: '#0B0B0A', color: BLANC, fontSize: 22 }} />
        <Bouton principal disabled={!v} onClick={() => onCle(v)}>Valider</Bouton>
      </div>
    </div>
  )
}
