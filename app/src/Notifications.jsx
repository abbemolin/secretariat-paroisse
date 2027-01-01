// Notifications de l'appli : la cloche, le volet de droite (ordinateur) et la page (téléphone).
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bell, BellOff, CheckCheck, Settings, Trash2, X } from 'lucide-react'
import { api, enCache } from './api.js'
import { useApp } from './App.jsx'
import { modaleOuverte } from './actualisation.js'
import { Chargement, EnTete, dateHeure, dateRelative, nb, useConfirmer, useNotif } from './ui.jsx'

const DEMANDE = { limite: 100 }
/** Ordinateur (menu à gauche) : volet ; téléphone et tablette : page. */
export const grandEcran = () => window.matchMedia('(min-width: 1024px)').matches

/**
 * Compteur de la cloche tenu à jour, une seule fois pour toute l'appli : toutes les 2 minutes (appli visible),
 * au retour sur l'appli, et dès qu'une alerte arrive sur l'appareil.
 */
export function useSuiviNotifications() {
  const { majDonnees } = useApp()
  const maj = useRef(majDonnees)
  maj.current = majDonnees
  useEffect(() => {
    let dernier = Date.now()
    const compter = () => {
      if (document.visibilityState !== 'visible' || navigator.onLine === false) return
      dernier = Date.now()
      api('notifications.liste', { nonLues: true, limite: 50 }).then((l) => maj.current({ nonLues: l.length })).catch(() => {})
    }
    const t = setInterval(compter, 120000)
    const retour = () => { if (Date.now() - dernier > 30000) compter() }
    const message = (e) => { if (e.data?.type === 'notifications') { compter(); window.dispatchEvent(new Event('notifications-recues')) } }
    document.addEventListener('visibilitychange', retour)
    navigator.serviceWorker?.addEventListener('message', message)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', retour); navigator.serviceWorker?.removeEventListener('message', message) }
  }, [])
}

export function Cloche({ onOuvrir, ouvert }) {
  const { nonLues } = useApp()
  const libelle = nonLues > 0 ? `Notifications : ${nb(nonLues, 'non lue', 'non lues')}` : 'Notifications'
  return (
    <button onClick={onOuvrir} className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-current hover:bg-white/10 lg:h-9 lg:w-9" aria-label={libelle} title={libelle} aria-haspopup="dialog" aria-expanded={!!ouvert}>
      <Bell className="h-6 w-6 lg:h-5 lg:w-5" />
      {nonLues > 0 && <span aria-hidden="true" className="absolute right-0.5 top-0.5 flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-or px-1 text-[11px] font-bold leading-none text-white lg:right-0 lg:top-0">{nonLues > 99 ? '99+' : nonLues}</span>}
    </button>
  )
}

/** La liste et ses actions (tout marquer lu, supprimer, tout effacer). onAller : appelée quand on ouvre une notification. */
function ListeNotifications({ onAller }) {
  const { majDonnees } = useApp()
  const nav = useNavigate(), notifier = useNotif(), confirmer = useConfirmer()
  const [liste, setListe] = useState(() => enCache('notifications.liste', DEMANDE) || null)
  const [erreur, setErreur] = useState(null)
  const [envoi, setEnvoi] = useState(false)

  // Le compteur de la cloche suit la liste (exact tant que la liste est entière)
  const compter = useCallback((l) => { if (l.length < DEMANDE.limite) majDonnees({ nonLues: l.filter((n) => !n.lu).length }) }, [majDonnees])
  const fixer = useCallback((l) => { setListe(l); compter(l) }, [compter])
  const charger = useCallback(() => api('notifications.liste', DEMANDE).then((l) => { setErreur(null); fixer(l) }).catch((e) => { setErreur(e); setListe((l) => l || []) }), [fixer])
  useEffect(() => {
    charger()
    window.addEventListener('notifications-recues', charger)
    return () => window.removeEventListener('notifications-recues', charger)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const refus = (e) => { notifier(e.code === 'ACTION_INCONNUE' ? 'Suppression pas encore disponible : le serveur doit être mis à jour.' : e.message, 'erreur'); charger() }

  function ouvrir(n) {
    if (!n.lu) { fixer(liste.map((x) => (x.id === n.id ? { ...x, lu: true } : x))); api('notifications.lues', { ids: [n.id] }).catch(() => {}) }
    const lien = String(n.lien || '').replace(/^#/, '')
    if (lien && lien !== '/') { onAller?.(); nav(lien) }
  }
  function supprimer(n) {
    fixer(liste.filter((x) => x.id !== n.id))
    api('notifications.supprimer', { ids: [n.id] }).catch(refus)
  }
  async function toutLire() {
    fixer(liste.map((x) => ({ ...x, lu: true }))); majDonnees({ nonLues: 0 })
    try { await api('notifications.lues', {}) } catch (e) { notifier(e.message, 'erreur'); charger() }
  }
  async function toutEffacer() {
    if (!(await confirmer({ titre: 'Effacer toutes les notifications ?', texte: 'Toutes vos notifications seront supprimées, lues ou non.\nLes dossiers, mails et demandes dont elles parlent ne sont pas touchés.', bouton: 'Tout effacer', danger: true }))) return
    setEnvoi(true)
    try { await api('notifications.supprimer', { toutes: true }); fixer([]); majDonnees({ nonLues: 0 }); notifier('Notifications effacées') } catch (e) { refus(e) } finally { setEnvoi(false) }
  }

  if (!liste) return <div className="p-4"><Chargement lignes={5} /></div>
  const nonLues = liste.filter((n) => !n.lu).length
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 border-b border-nuit-100/70 px-4 py-2.5">
        <p className="w-full text-sm text-nuit-600 sm:mr-auto sm:w-auto" aria-live="polite">{!liste.length ? 'Aucune notification' : nonLues ? nb(nonLues, 'non lue', 'non lues') : 'Tout est lu'}</p>
        {nonLues > 0 && <button className="btn-clair" onClick={toutLire}><CheckCheck className="h-4 w-4" />Tout marquer lu</button>}
        {liste.length > 0 && <button className="btn-clair" onClick={toutEffacer} disabled={envoi}><Trash2 className="h-4 w-4" />Tout effacer</button>}
      </div>
      {erreur && <p className="border-b border-nuit-100/70 bg-amber-50 px-4 py-2 text-sm text-amber-900">Liste non mise à jour : {erreur.message} <button className="underline" onClick={charger}>Réessayer</button></p>}
      {!liste.length ? (
        <div className="flex flex-col items-center gap-2 px-6 py-12 text-center text-nuit-600"><BellOff className="h-8 w-8 opacity-50" /><p>Aucune notification.</p></div>
      ) : (
        <ul className="divide-y divide-nuit-50">
          {liste.map((n) => (
            <li key={n.id} className={`flex items-stretch ${n.lu ? '' : 'bg-or-50'}`}>
              <button onClick={() => ouvrir(n)} className="flex min-w-0 flex-1 items-start gap-3 py-3 pl-4 pr-1 text-left hover:bg-nuit-50/60">
                <span aria-hidden="true" className={`mt-2 h-2.5 w-2.5 shrink-0 rounded-full ${n.lu ? 'bg-transparent' : 'bg-or'}`} />
                <span className="min-w-0 flex-1">
                  <span className={`block break-words text-base leading-snug text-nuit-800 ${n.lu ? 'font-medium' : 'font-semibold'}`}>{!n.lu && <span className="sr-only">Non lue : </span>}{n.titre}</span>
                  {n.texte && <span className="mt-0.5 block whitespace-pre-line break-words text-sm leading-snug text-nuit-600">{n.texte}</span>}
                  <span className="mt-1 block text-xs text-nuit-600" title={dateHeure(n.date)}>{dateRelative(n.date)}</span>
                </span>
              </button>
              <button onClick={() => supprimer(n)} className="flex w-12 shrink-0 items-center justify-center text-nuit-600 hover:bg-nuit-50 hover:text-red-700" aria-label={'Supprimer la notification « ' + n.titre + ' »'} title="Supprimer"><Trash2 className="h-5 w-5" /></button>
            </li>
          ))}
        </ul>
      )}
      {liste.length >= DEMANDE.limite && <p className="border-t border-nuit-50 px-4 py-3 text-center text-xs text-nuit-600">Les {DEMANDE.limite} dernières notifications. Supprimez-en pour voir les plus anciennes.</p>}
      <div className="border-t border-nuit-100/70 px-4 py-3 text-center"><Link to="/compte" onClick={() => onAller?.()} className="inline-flex items-center gap-1.5 text-sm text-or-600 hover:underline"><Settings className="h-4 w-4" />Choisir ce que je reçois</Link></div>
    </>
  )
}

/** Ordinateur : volet sur toute la hauteur, à droite. */
export function VoletNotifications({ onFermer }) {
  const ref = useRef(null)
  useEffect(() => {
    const avant = document.activeElement
    modaleOuverte(1); ref.current?.focus()
    return () => { modaleOuverte(-1); avant?.focus?.() }
  }, [])
  useEffect(() => {
    // Échap ferme le volet, sauf si une fenêtre de confirmation est ouverte par-dessus (elle se ferme d'abord)
    const f = (e) => { if (e.key === 'Escape' && ref.current?.contains(document.activeElement)) onFermer() }
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [onFermer])
  return (
    <div className="fixed inset-0 z-50 bg-nuit-800/30" onClick={onFermer}>
      <aside ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="titre-volet-notifications" className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-white text-nuit-800 shadow-2xl outline-none" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-nuit-100/70 px-4 py-3">
          <h2 id="titre-volet-notifications" className="font-titre text-2xl font-semibold">Notifications</h2>
          <button className="btn-icone" onClick={onFermer} aria-label="Fermer les notifications"><X className="h-5 w-5" /></button>
        </div>
        <div className="flex-1 overflow-y-auto"><ListeNotifications onAller={onFermer} /></div>
      </aside>
    </div>
  )
}

/** Téléphone : une vraie page (le retour en arrière la ferme). */
export default function PageNotifications() {
  return (
    <div className="mx-auto max-w-2xl">
      <EnTete titre="Notifications" />
      <div className="carte overflow-hidden"><ListeNotifications /></div>
    </div>
  )
}
