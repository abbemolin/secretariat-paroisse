// Écran de la sacristie : tablette posée sur le chasublier (Galaxy Tab A 10.1, paysage), page #/sacristie sans connexion.
// À gauche l'Ordo du jour, à droite les intentions du jour ; « J'ai célébré », nouvelle intention, messe privée.
// Clé CLE_SACRISTIE (serveur) reçue une fois dans l'adresse (#/sacristie?cle=…), puis gardée sur la tablette.
// Écran noir après quelques minutes sans activité, sauf autour des messes ; réveil au toucher, au bruit (micro, rien
// n'est enregistré) et aux vibrations du meuble (accéléromètre). Pas de caméra.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { urlApi } from '../api.js'
import { chargerCalendrier } from '../liturgie/calendrier.js'
import { chargerNomsFrancais, details, fusionComm, joursDuMois } from '../liturgie/ordo.js'
import { definirRegles } from '../liturgie/reglesOrdo.js'

const CLE_CLE = 'sacristie.cle', CLE_ETAT = 'sacristie.etat', CLE_REGLAGES = 'sacristie.reglages'
const W = 1280, H = 800
const OR = '#C9A45C', OR_CLAIR = '#E2C78A', TEXTE = '#EDE6D6', BLANC = '#F5EFE2', GRIS = '#A39A89', GRIS2 = '#8E8676', LIGNE = '#2A2722'
const SERIF = "'Cormorant Garamond', Georgia, serif"
const COULEURS = { Blanc: '#E9E2CF', Rouge: '#C7362F', Vert: '#3E8E4F', Violet: '#8B5CC0', Rose: '#E48AA8', Noir: '#6B6B6B' }
const JOURS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi']
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
const TYPES = [{ v: 'Défunt', l: '† Défunt(s)' }, { v: 'Vivant', l: 'Vivant(s)' }, { v: 'Action de grâce', l: 'Action de grâce' }]
const REGLAGES_DEFAUT = { veille: 2, avant: 10, apres: 75, micro: true, sensMicro: 50, vibration: true, sensVibration: 60 }
// Forfait à 50 Mo : peu de mises à jour. Une par heure, une 15 minutes avant chaque messe, une après chaque action.
const REFRESH_MS = 60 * 60000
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
  return { iso, j, det }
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
/** Flèche ‹ › pour changer de jour. */
function FlecheJour({ sens, actif, onClick }) {
  return (
    <button onClick={actif ? onClick : undefined} aria-label={sens < 0 ? 'Jour précédent' : 'Jour suivant'}
      style={{ width: 64, height: 64, flexShrink: 0, borderRadius: 32, border: '1px solid #3A352D', background: '#0B0B0A', color: actif ? '#EDE6D6' : '#3A352D',
        fontSize: 40, lineHeight: '58px', padding: 0, cursor: actif ? 'pointer' : 'default', fontFamily: 'inherit' }}>{sens < 0 ? '‹' : '›'}</button>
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
  const [veille, setVeille] = useState(false)
  const [fenetre, setFenetre] = useState(null)
  const [annonce, setAnnonce] = useState(null)   // { texte, annuler?, erreur? }
  const [occupe, setOccupe] = useState(false)
  const [reglages, setReglagesBrut] = useState(() => ({ ...REGLAGES_DEFAUT, ...lire(CLE_REGLAGES, {}) }))
  const [niveaux, setNiveaux] = useState({ micro: null, vibration: null })
  const [echelle, setEchelle] = useState(1)
  const activite = useRef(Date.now())
  const audio = useRef(null)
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

  // ─── Données : une fois par heure, 15 min avant chaque messe, au changement de jour, après chaque action ───
  const dernier = useRef(0)            // dernière demande réussie
  const etatRef = useRef(etat); etatRef.current = etat
  const actualiser = useCallback(async () => {
    if (!cle) return
    try {
      const e = await appel('sacristie.etat', cle)
      e.recu = Date.now()
      dernier.current = e.recu
      setEtat(e); ecrire(CLE_ETAT, e); setErreurCle('')
    } catch (e) {
      if (e.code === 'INTERDIT') setErreurCle('La clé de cet écran n’est pas reconnue.')
    }
  }, [cle])
  useEffect(() => {
    dernier.current = etatRef.current?.recu || 0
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

  // ─── Réveil : vibrations du meuble ───
  useEffect(() => {
    if (!reglages.vibration) return
    let moyenne = null, dernier = 0
    const f = (ev) => {
      const a = ev.accelerationIncludingGravity || ev.acceleration
      if (!a || a.x == null) return
      const g = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z)
      if (moyenne == null) { moyenne = g; return }
      const ecart = Math.abs(g - moyenne)
      moyenne = moyenne * 0.95 + g * 0.05
      const seuil = 0.06 * Math.pow(15, (100 - reg.current.sensVibration) / 100)
      if (ecart > seuil) activite.current = Date.now()
      const t = Date.now()
      if (t - dernier > 300) { dernier = t; setNiveaux((n) => ({ ...n, vibration: Math.min(1, ecart / 1) })) }
      if (ecart > seuil) setVeille(false)
    }
    window.addEventListener('devicemotion', f)
    return () => window.removeEventListener('devicemotion', f)
  }, [reglages.vibration])

  // ─── Réveil : bruit (micro). Seul le niveau sonore est mesuré, rien n'est enregistré ni envoyé ───
  useEffect(() => {
    if (!reglages.micro || !navigator.mediaDevices?.getUserMedia) return
    let flux = null, ctx = null, minuterie = null, fini = false
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }).then((f) => {
      if (fini) { f.getTracks().forEach((t) => t.stop()); return }
      flux = f
      ctx = new (window.AudioContext || window.webkitAudioContext)()
      audio.current = ctx
      const an = ctx.createAnalyser(); an.fftSize = 1024
      ctx.createMediaStreamSource(f).connect(an)
      const buf = new Float32Array(an.fftSize)
      minuterie = setInterval(() => {
        if (ctx.state === 'suspended') ctx.resume().catch(() => {})
        an.getFloatTimeDomainData(buf)
        let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i]
        const db = 20 * Math.log10(Math.sqrt(s / buf.length) + 1e-9)
        const seuil = -25 - reg.current.sensMicro * 0.4
        if (db > seuil) { activite.current = Date.now(); setVeille(false) }
        setNiveaux((n) => ({ ...n, micro: Math.max(0, Math.min(1, (db + 80) / 70)), seuilMicro: Math.max(0, Math.min(1, (seuil + 80) / 70)) }))
      }, 250)
    }).catch(() => setNiveaux((n) => ({ ...n, micro: -1 })))
    return () => { fini = true; clearInterval(minuterie); try { flux?.getTracks().forEach((t) => t.stop()) } catch { /* ignore */ } try { ctx?.close() } catch { /* ignore */ } audio.current = null }
  }, [reglages.micro])

  // ─── Intentions et messes d'aujourd'hui ───
  const jour = useMemo(() => {
    const ms = (etat?.messes || []).filter((m) => m.date === jourVu)
    const ints = (etat?.intentions || []).filter((i) => i.date === jourVu)
    const lignes = ms.map((m) => ({ heure: m.heure, titre: m.titre, intention: ints.find((i) => i.heure === m.heure) || null }))
    ints.forEach((i) => { if (!lignes.some((l) => l.intention?.id === i.id)) lignes.push({ heure: i.heure, titre: i.privee ? 'Messe privée' : '', intention: i }) })
    lignes.sort((a, b) => a.heure.localeCompare(b.heure))
    const mn = maintenant.getHours() * 60 + maintenant.getMinutes()
    const prochaine = estAujourdhui ? lignes.find((l) => !l.intention?.celebrant && minutes(l.heure) >= mn - 60) : null
    return { lignes, prochaine }
  }, [etat, jourVu, estAujourdhui, maintenant])
  const demain = useMemo(() => {
    const d = decaler(aujourdhui, 1)
    const ms = (etat?.messes || []).filter((m) => m.date === d)
    return ms.map((m) => `${heureFr(m.heure)} ${(etat?.intentions || []).some((i) => i.date === d && i.heure === m.heure) ? 'une intention' : 'libre'}`).join(' · ')
  }, [etat, aujourdhui])

  // Retour seul à aujourd'hui après 2 minutes sans toucher
  useEffect(() => {
    if (!vu) return
    const t = setInterval(() => { if (Date.now() - activite.current > 120000) setVu(null) }, 10000)
    return () => clearInterval(t)
  }, [vu])

  // ─── Veille : écran noir après quelques minutes sans activité, sauf autour des messes du jour ───
  useEffect(() => {
    const t = setInterval(() => {
      const d = new Date(), mn = d.getHours() * 60 + d.getMinutes(), r = reg.current
      const autourMesse = (etat?.messes || []).some((m) => m.date === isoDe(d) && mn >= minutes(m.heure) - r.avant && mn <= minutes(m.heure) + r.apres)
      if (autourMesse) { setVeille(false); return }
      if (!fenetre && Date.now() - activite.current > r.veille * 60000) setVeille(true)
    }, 5000)
    return () => clearInterval(t)
  }, [etat, fenetre])

  const toucher = (e) => {
    if (audio.current?.state === 'suspended') audio.current.resume().catch(() => {})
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

  // ─── Sans clé ───
  if (!cle || erreurCle) {
    return <SansCle message={erreurCle} onCle={(c) => { try { localStorage.setItem(CLE_CLE, c) } catch { /* ignore */ } setErreurCle(''); setCle(c) }} />
  }

  const o = ordo?.iso === jourVu ? ordo : null
  const penitence = [o?.j?.obligation, o?.j?.actuelle].filter(Boolean).join(' · ')
  const f = o ? fusionComm(o.j?.comm, o.det?.vepres) : {}
  const m = o?.det?.messe
  const horsLigne = etat?.recu && Date.now() - etat.recu > 25 * 60000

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
            <Carte titre="Messe">
              {m?.texte ? <div style={{ fontSize: 30, lineHeight: 1.25 }}>{m.texte}</div> : m ? (
                <div style={{ fontSize: 30, lineHeight: 1.25 }}>{m.gloria ? 'Gloria' : 'Sans Gloria'} · {m.credo ? 'Credo' : 'Sans Credo'}{m.preface ? <><br />Préface {m.preface}</> : null}</div>
              ) : <div style={{ fontSize: 30, color: GRIS2 }}>…</div>}
              {o?.det?.plusieurs && <div style={{ fontSize: 22, color: GRIS }}>{o.det.plusieurs}</div>}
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
        </div>

        <div style={{ width: 2, background: '#1F1D1A', flexShrink: 0 }} />

        {/* ─── Intentions du jour ─── */}
        <div style={{ flexGrow: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ fontFamily: SERIF, fontWeight: 600, fontSize: 40, color: BLANC, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {estAujourdhui ? 'Intentions du jour' : `Intentions · ${dateLongue(jourVu)}`}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, flexGrow: 1, minHeight: 0, overflowY: 'auto' }}>
            {!etat && <div style={{ fontSize: 26, color: GRIS }}>Chargement…</div>}
            {etat && ecartVu < 0 && <div style={{ fontSize: 28, color: GRIS }}>Les intentions des jours passés ne sont pas affichées ici.</div>}
            {etat && ecartVu >= 0 && jour.lignes.length === 0 && <div style={{ fontSize: 28, color: GRIS }}>{estAujourdhui ? 'Pas de messe à l’agenda aujourd’hui.' : 'Pas de messe à l’agenda ce jour-là.'}</div>}
            {jour.lignes.map((l, k) => {
              const it = l.intention, fait = !!it?.celebrant, proch = jour.prochaine === l
              const passee = estAujourdhui && minutes(l.heure) < maintenant.getHours() * 60 + maintenant.getMinutes() - 60
              return (
                <div key={k} style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: proch ? 20 : '14px 20px', borderRadius: 18, flexShrink: 0,
                  background: proch ? '#17140F' : '#0B0B0A', border: `1px solid ${proch ? OR : '#1F1D1A'}` }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 18 }}>
                    <div style={{ width: 150, flexShrink: 0, whiteSpace: 'nowrap' }}>
                      {proch && <div style={etiquette}>Prochaine</div>}
                      <div style={{ fontSize: proch ? 42 : 34, fontWeight: 600, lineHeight: 1.15, color: fait || (passee && !it) ? GRIS2 : BLANC }}>{heureFr(l.heure)}</div>
                    </div>
                    <div style={{ flexGrow: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {it ? <>
                        <div style={{ ...etiquette, color: fait ? GRIS2 : OR }}>{typeCourt(it.type)}{it.privee ? ' · messe privée' : ''}</div>
                        <div style={{ fontFamily: proch ? SERIF : 'inherit', fontWeight: proch ? 600 : 400, fontSize: proch ? 40 : 30, lineHeight: 1.15, color: fait ? GRIS : BLANC, overflowWrap: 'anywhere' }}>{it.texte}</div>
                        {fait && <div style={{ fontSize: 22, color: '#7FB08A' }}>✓ Célébrée · {nomPretre(it.celebrant)}</div>}
                      </> : <div style={{ fontSize: 28, color: GRIS2, paddingTop: proch ? 22 : 4 }}>Pas d’intention</div>}
                    </div>
                    {it && !fait && !proch && estAujourdhui && <Bouton onClick={() => setFenetre({ type: 'pretre', intention: it, heure: l.heure })} style={{ flexShrink: 0, alignSelf: 'center' }}>J’ai célébré</Bouton>}
                  </div>
                  {it && !fait && proch && <Bouton principal onClick={() => setFenetre({ type: 'pretre', intention: it, heure: l.heure })} style={{ height: 64, fontSize: 26 }}>J’ai célébré</Bouton>}
                </div>
              )
            })}
          </div>
          <div style={{ display: 'flex', gap: 12 }}>
            <Bouton onClick={() => setFenetre({ type: 'privee' })} style={{ flex: '1 1 0' }}>Messe privée</Bouton>
            <Bouton onClick={() => setFenetre({ type: 'ajout' })} style={{ flex: '1 1 0', borderColor: OR, color: OR_CLAIR }}>+ Intention</Bouton>
          </div>
          <div style={{ fontSize: 22, color: GRIS, minHeight: 27 }}>
            {demain && estAujourdhui ? `Demain : ${demain}` : ''}
            {horsLigne && <span style={{ color: '#C98A5C' }}>{demain && estAujourdhui ? ' · ' : ''}Hors connexion (données de {new Date(etat.recu).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })})</span>}
          </div>
        </div>

        {/* ─── Fenêtres ─── */}
        {fenetre?.type === 'pretre' && (
          <Fenetre titre="Qui a célébré ?" sousTitre={`Messe de ${heureFr(fenetre.heure)} · ${fenetre.intention.texte}`} onFermer={() => setFenetre(null)}>
            <ChoixPretre pretres={etat?.pretres || []} occupe={occupe} onChoix={(p) => celebrer(fenetre.intention, p)} />
          </Fenetre>
        )}
        {fenetre?.type === 'ajout' && <FenetreAjout libres={etat?.libres || []} occupe={occupe} onFermer={() => setFenetre(null)}
          onEnregistrer={(x) => enregistrer('sacristie.ajouter', x, 'Intention enregistrée')} />}
        {fenetre?.type === 'privee' && <FenetrePrivee aujourdhui={aujourdhui} pretres={etat?.pretres || []} occupe={occupe} onFermer={() => setFenetre(null)}
          onEnregistrer={(x) => enregistrer('sacristie.privee', x, 'Messe privée enregistrée')} />}
        {fenetre?.type === 'reglages' && <FenetreReglages reglages={reglages} setReglages={setReglages} niveaux={niveaux} onFermer={() => setFenetre(null)}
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
      {veille && <div style={{ position: 'fixed', inset: 0, background: '#000', zIndex: 50 }} />}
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

function FenetreAjout({ libres, occupe, onFermer, onEnregistrer }) {
  const [choix, setChoix] = useState(null)
  const [type, setType] = useState('Défunt')
  const [texte, setTexte] = useState('')
  return (
    <Fenetre titre="Nouvelle intention" onFermer={onFermer}>
      <div style={{ display: 'flex', gap: 24, flexGrow: 1, minHeight: 0 }}>
        <div style={{ width: 360, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0 }}>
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
        </div>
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

function Jauge({ valeur, seuil }) {
  return (
    <div style={{ position: 'relative', height: 14, borderRadius: 7, background: '#1F1D1A', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', inset: 0, width: `${Math.round((valeur > 0 ? valeur : 0) * 100)}%`, background: '#7FB08A' }} />
      {seuil != null && <div style={{ position: 'absolute', top: 0, bottom: 0, left: `${Math.round(seuil * 100)}%`, width: 3, background: OR }} />}
    </div>
  )
}

function FenetreReglages({ reglages: r, setReglages, niveaux, onFermer, onRecharger, onOublierCle, etat }) {
  const ligne = { display: 'flex', alignItems: 'center', gap: 18, fontSize: 24 }
  const curseur = (cle, min, max, pas = 1) => (
    <input type="range" min={min} max={max} step={pas} value={r[cle]} onChange={(e) => setReglages({ ...r, [cle]: Number(e.target.value) })} style={{ flexGrow: 1, height: 40, accentColor: OR }} />
  )
  return (
    <Fenetre titre="Réglages de l’écran" sousTitre={etat?.recu ? `Données reçues à ${new Date(etat.recu).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : 'Pas encore de données'} onFermer={onFermer}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '18px 40px', alignContent: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label style={ligne}><input type="checkbox" checked={r.micro} onChange={(e) => setReglages({ ...r, micro: e.target.checked })} style={{ width: 28, height: 28 }} />Réveil au bruit (micro)</label>
          {niveaux.micro === -1 ? <div style={{ fontSize: 20, color: '#C98A5C' }}>Micro refusé : autorisez-le dans Chrome pour ce site.</div> : <Jauge valeur={niveaux.micro} seuil={niveaux.seuilMicro} />}
          <div style={ligne}>Sensibilité {curseur('sensMicro', 0, 100)}</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label style={ligne}><input type="checkbox" checked={r.vibration} onChange={(e) => setReglages({ ...r, vibration: e.target.checked })} style={{ width: 28, height: 28 }} />Réveil aux vibrations du meuble</label>
          <Jauge valeur={niveaux.vibration} seuil={Math.min(1, 0.06 * Math.pow(15, (100 - r.sensVibration) / 100))} />
          <div style={ligne}>Sensibilité {curseur('sensVibration', 0, 100)}</div>
        </div>
        <div style={ligne}>Écran noir après {r.veille} min {curseur('veille', 1, 15)}</div>
        <div style={ligne}>Allumé {r.avant} min avant chaque messe {curseur('avant', 0, 30)}</div>
        <div style={ligne}>et jusqu’à {r.apres} min après le début {curseur('apres', 0, 120, 5)}</div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <Bouton onClick={onRecharger}>Recharger la page</Bouton>
          <Bouton onClick={() => { if (window.confirm('Oublier la clé de cet écran ? Il faudra rouvrir l’adresse avec la clé.')) onOublierCle() }}>Oublier la clé</Bouton>
        </div>
      </div>
      <div style={{ fontSize: 19, color: GRIS2, marginTop: 'auto' }}>Le micro ne mesure que le niveau sonore : rien n’est enregistré ni envoyé. Pas de caméra. Ces réglages restent sur cette tablette.</div>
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
