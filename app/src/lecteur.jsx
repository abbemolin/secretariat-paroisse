// Lecteur de sons de l'appli : un seul lecteur pour toute l'appli, qui continue quand on change de page,
// en arrière-plan et écran verrouillé (commandes du téléphone : Media Session).
// useLecteur().jouer(pistes, i) — piste : { id, t (titre), s (série), src, d (durée en s), img }
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Pause, Play, RotateCcw, RotateCw, SkipForward, X, ListMusic } from 'lucide-react'

const Ctx = createContext(null)
export const useLecteur = () => useContext(Ctx)

export const temps = (s) => {
  s = Math.max(0, Math.floor(+s || 0))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`
}
export const dureeCourte = (s) => { s = Math.round(+s || 0); if (!s) return ''; const m = Math.round(s / 60); return m < 1 ? s + ' s' : m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + String(m % 60).padStart(2, '0') : '') }
const VITESSES = [1, 1.25, 1.5, 1.75, 0.75]

export function FournisseurLecteur({ children }) {
  const ref = useRef(null)
  const son = useCallback(() => { if (!ref.current) { ref.current = new Audio(); ref.current.preload = 'metadata' } return ref.current }, [])
  const [file, setFile] = useState([])
  const [n, setN] = useState(-1)
  const [lit, setLit] = useState(false)
  const [pos, setPos] = useState({ t: 0, d: 0 })
  const [vitesse, setVitesse] = useState(1)
  const [erreur, setErreur] = useState('')
  const etat = useRef({ file: [], n: -1 })
  useEffect(() => { etat.current = { file, n } }, [file, n])
  const piste = file[n]

  const charger = useCallback((l, i, jouer = true) => {
    const a = son(), p = l[i]; if (!a || !p) return
    etat.current = { file: l, n: i }; setFile(l); setN(i); setErreur('')
    a.src = p.src; a.playbackRate = vitesse
    if (jouer) a.play().catch((e) => { if (e?.name !== 'AbortError') setErreur('Lecture impossible') })
  }, [vitesse, son])
  const basculer = useCallback(() => { const a = son(); if (!a?.src) return; if (a.paused) a.play().catch(() => {}); else a.pause() }, [son])
  const jouer = useCallback((l, i = 0) => {
    const { file: f, n: k } = etat.current
    if (f[k] && l[i] && f[k].id === l[i].id) { etat.current = { file: l, n: i }; setFile(l); setN(i); basculer(); return }
    charger(l, i)
  }, [charger, basculer])
  const deplacer = useCallback((d) => { const a = son(); if (a?.duration) a.currentTime = Math.max(0, Math.min(a.duration - 0.5, a.currentTime + d)) }, [son])
  const suivant = useCallback(() => { const { file: f, n: k } = etat.current; if (k < f.length - 1) charger(f, k + 1) }, [charger])
  const fermer = useCallback(() => { const a = son(); a.pause(); a.removeAttribute('src'); a.load(); setFile([]); setN(-1); setLit(false) }, [son])
  const changerVitesse = () => { const v = VITESSES[(VITESSES.indexOf(vitesse) + 1) % VITESSES.length]; setVitesse(v); son().playbackRate = v }
  const aller = useCallback((t) => { const a = son(); if (a?.duration) a.currentTime = t }, [son])

  useEffect(() => {
    const a = son(); if (!a) return
    const maj = () => setPos({ t: a.currentTime || 0, d: isFinite(a.duration) ? a.duration : 0 })
    const surLecture = () => setLit(true), surPause = () => setLit(false)
    const fin = () => { const { file: f, n: k } = etat.current; if (k < f.length - 1) charger(f, k + 1); else setLit(false) }
    const err = () => { if (a.getAttribute('src')) setErreur('Lecture impossible (fichier pas encore en ligne ?)') }
    a.addEventListener('timeupdate', maj); a.addEventListener('loadedmetadata', maj); a.addEventListener('play', surLecture)
    a.addEventListener('pause', surPause); a.addEventListener('ended', fin); a.addEventListener('error', err)
    return () => { a.removeEventListener('timeupdate', maj); a.removeEventListener('loadedmetadata', maj); a.removeEventListener('play', surLecture); a.removeEventListener('pause', surPause); a.removeEventListener('ended', fin); a.removeEventListener('error', err) }
  }, [charger, son])

  // Commandes du téléphone (écran verrouillé, casque)
  useEffect(() => {
    if (!('mediaSession' in navigator)) return
    const ms = navigator.mediaSession
    if (!piste) { ms.metadata = null; return }
    try { ms.metadata = new MediaMetadata({ title: piste.t, artist: piste.s || 'La Croix glorieuse', album: 'La Croix glorieuse', artwork: piste.img ? [{ src: piste.img, sizes: '512x512' }] : [] }) } catch { /* navigateur ancien */ }
    const A = [['play', () => son().play()], ['pause', () => son().pause()], ['seekbackward', () => deplacer(-15)], ['seekforward', () => deplacer(30)], ['nexttrack', suivant], ['seekto', (d) => aller(d.seekTime)], ['stop', fermer]]
    A.forEach(([k, f]) => { try { ms.setActionHandler(k, f) } catch { /* non pris en charge */ } })
  }, [piste, deplacer, suivant, fermer, aller, son])
  useEffect(() => { if ('mediaSession' in navigator) navigator.mediaSession.playbackState = piste ? (lit ? 'playing' : 'paused') : 'none' }, [lit, piste])
  useEffect(() => () => { ref.current?.pause() }, [])

  const v = useMemo(() => ({ jouer, basculer, fermer, piste, lit, file, n }), [jouer, basculer, fermer, piste, lit, file, n])
  return <Ctx.Provider value={v}>
    {children}
    {piste && <Barre piste={piste} lit={lit} pos={pos} erreur={erreur} vitesse={vitesse} file={file} n={n}
      basculer={basculer} deplacer={deplacer} suivant={suivant} fermer={fermer} aller={aller} changerVitesse={changerVitesse} choisir={(i) => charger(file, i)} />}
  </Ctx.Provider>
}

function Barre({ piste, lit, pos, erreur, vitesse, file, n, basculer, deplacer, suivant, fermer, aller, changerVitesse, choisir }) {
  const [liste, setListe] = useState(false)
  const [glisse, setGlisse] = useState(null)
  useEffect(() => { document.body.classList.add('avec-lecteur'); return () => document.body.classList.remove('avec-lecteur') }, [])
  const pc = pos.d ? ((glisse ?? pos.t) / pos.d) * 100 : 0
  return (
    <div role="region" aria-label="Lecteur audio" className="fixed bottom-14 left-0 right-0 z-30 border-t border-white/10 bg-nuit text-white shadow-[0_-6px_20px_rgba(0,0,0,0.18)] lg:bottom-0 lg:left-60">
      {liste && file.length > 1 && <ol className="max-h-64 overflow-y-auto border-b border-white/10 bg-white py-1 text-nuit">
        {file.map((x, i) => <li key={x.id}><button onClick={() => { choisir(i); setListe(false) }} className={`flex w-full items-center gap-2 px-4 py-2 text-left text-sm hover:bg-or-50 ${i === n ? 'bg-or-50 font-semibold' : ''}`}><span className="flex-1 truncate">{x.t}</span><span className="text-xs text-nuit-600">{x.d ? temps(x.d) : ''}</span></button></li>)}
      </ol>}
      <input type="range" min="0" max={pos.d || 1} step="1" value={glisse ?? pos.t} aria-label="Position dans l'épisode"
        onChange={(e) => setGlisse(+e.target.value)} onPointerUp={() => { if (glisse != null) { aller(glisse); setGlisse(null) } }} onKeyUp={() => { if (glisse != null) { aller(glisse); setGlisse(null) } }}
        className="lecteur-curseur block h-1.5 w-full cursor-pointer appearance-none" style={{ background: `linear-gradient(to right, #d08c4c ${pc}%, rgba(255,255,255,.2) ${pc}%)` }} />
      <div className="flex items-center gap-2 px-3 py-1.5">
        {piste.img && <img src={piste.img} alt="" className="h-9 w-9 shrink-0 rounded object-cover" />}
        <div className="min-w-0 flex-1 leading-tight">
          <div className="truncate text-sm font-medium">{piste.t}</div>
          <div className="truncate text-xs text-or">{erreur || [piste.s, temps(glisse ?? pos.t) + (pos.d ? ' / ' + temps(pos.d) : '')].filter(Boolean).join(' · ')}</div>
        </div>
        <button onClick={() => deplacer(-15)} className="hidden rounded-full p-2 hover:bg-white/10 sm:block" aria-label="Reculer de 15 secondes" title="−15 s"><RotateCcw className="h-5 w-5" /></button>
        <button onClick={basculer} className="flex h-10 w-10 items-center justify-center rounded-full bg-or text-nuit hover:bg-or-100" aria-label={lit ? 'Pause' : 'Lecture'}>{lit ? <Pause className="h-5 w-5" fill="currentColor" /> : <Play className="h-5 w-5 translate-x-px" fill="currentColor" />}</button>
        <button onClick={() => deplacer(30)} className="rounded-full p-2 hover:bg-white/10" aria-label="Avancer de 30 secondes" title="+30 s"><RotateCw className="h-5 w-5" /></button>
        <button onClick={suivant} disabled={n >= file.length - 1} className="hidden rounded-full p-2 hover:bg-white/10 disabled:opacity-30 sm:block" aria-label="Épisode suivant"><SkipForward className="h-5 w-5" /></button>
        <button onClick={changerVitesse} className="hidden rounded-full px-2 py-1.5 text-xs font-bold hover:bg-white/10 sm:block" aria-label="Vitesse de lecture">{String(vitesse).replace('.', ',')}×</button>
        {file.length > 1 && <button onClick={() => setListe(!liste)} className="rounded-full p-2 hover:bg-white/10" aria-label="Liste des épisodes" aria-expanded={liste}><ListMusic className="h-5 w-5" /></button>}
        <button onClick={fermer} className="rounded-full p-2 hover:bg-white/10" aria-label="Fermer le lecteur"><X className="h-5 w-5" /></button>
      </div>
    </div>
  )
}

/** Bouton lecture / pause pour une piste (dans une liste). */
export function BoutonEcouter({ pistes, i = 0, className = '', taille = 'h-9 w-9' }) {
  const L = useLecteur()
  const x = pistes[i], ici = L?.piste && x && L.piste.id === x.id
  if (!L || !x?.src) return null
  return <button type="button" onClick={() => L.jouer(pistes, i)} className={`flex shrink-0 items-center justify-center rounded-full border ${ici ? 'border-nuit bg-nuit text-white' : 'border-nuit/40 text-nuit hover:bg-or-50'} ${taille} ${className}`}
    aria-label={(ici && L.lit ? 'Mettre en pause « ' : 'Écouter « ') + x.t + ' »'} title={ici && L.lit ? 'Pause' : 'Écouter'}>
    {ici && L.lit ? <Pause className="h-4 w-4" fill="currentColor" /> : <Play className="h-4 w-4 translate-x-px" fill="currentColor" />}
  </button>
}
