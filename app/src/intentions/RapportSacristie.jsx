import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Tablet, BatteryCharging, Battery, AlertTriangle, RefreshCw } from 'lucide-react'
import { api } from '../api.js'
import { envoyerRechargement } from '../sacristie/commande.js'

const depuis = (min) => (min === null ? 'jamais' : min < 1 ? 'à l’instant' : min < 60 ? `il y a ${min} min` : min < 1440 ? `il y a ${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}` : `il y a ${Math.floor(min / 1440)} j`)

/** État de la tablette de la sacristie (elle envoie un rapport toutes les 10 minutes). */
export function useRapportSacristie() {
  const [r, setR] = useState(null)
  const [n, setN] = useState(0)
  useEffect(() => {
    let fini = false
    const lire = () => api('sacmsg.rapport').then((x) => !fini && setR(x)).catch(() => {})
    lire()
    const t = setInterval(lire, 5 * 60000)
    return () => { fini = true; clearInterval(t) }
  }, [n])
  return [r, () => setN((k) => k + 1)]
}

/** Carte « Tablette de la sacristie » (Intentions › Aujourd'hui). */
export default function RapportSacristie() {
  const [r, relire] = useRapportSacristie()
  const [etape, setEtape] = useState('')   // '', 'attente', 'ok', 'muet', 'erreur'
  const rafraichir = async () => {
    const t0 = Date.now()
    setEtape('attente')
    try { await envoyerRechargement() } catch { setEtape('erreur'); return }
    // la tablette se recharge puis envoie son rapport : on le guette pendant une minute
    for (let k = 0; k < 12; k++) {
      await new Promise((ok) => setTimeout(ok, 5000))
      const x = await api('sacmsg.rapport').catch(() => null)
      if (x?.rapport?.le && new Date(x.rapport.le).getTime() > t0) { setEtape('ok'); relire(); return }
    }
    setEtape('muet'); relire()
  }
  if (!r) return null
  const x = r.rapport || {}
  return (
    <div className="carte p-4">
      <div className="mb-2 flex items-center gap-2 font-semibold"><Tablet className="h-4 w-4" />Tablette de la sacristie
        <span className={`ml-auto rounded-full px-2 py-0.5 text-xs font-medium ${r.horsLigne ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-800'}`}>{r.horsLigne ? 'Hors ligne' : 'En ligne'}</span>
      </div>
      <ul className="space-y-1 text-sm">
        <li>Dernières nouvelles : {depuis(r.minutes)}{x.le ? ` (${new Date(x.le).toLocaleString('fr-FR', { weekday: 'short', hour: '2-digit', minute: '2-digit' })})` : ''}</li>
        <li className="flex items-center gap-1">{x.charge ? <BatteryCharging className="h-4 w-4" /> : <Battery className="h-4 w-4" />}
          Batterie : {typeof x.batterie === 'number' ? `${x.batterie} %` : 'inconnue'}{x.charge === true ? ', en charge' : x.charge === false ? ', sur batterie (pas branchée ?)' : ''}</li>
        {x.le && <li>Écran : {x.veille ? 'en veille' : 'allumé'}</li>}
      </ul>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button className="btn-clair py-1 text-sm" disabled={etape === 'attente'} onClick={rafraichir}><RefreshCw className={`h-4 w-4 ${etape === 'attente' ? 'animate-spin' : ''}`} />Rafraîchir la tablette</button>
        <span className="text-xs text-nuit-600/70">
          {etape === 'attente' && 'Demande envoyée, la tablette se recharge…'}
          {etape === 'ok' && '✓ La tablette s’est rechargée.'}
          {etape === 'muet' && 'Pas de réponse de la tablette depuis une minute : est-elle allumée et connectée ?'}
          {etape === 'erreur' && 'La demande n’a pas pu partir (connexion ?).'}
        </span>
      </div>
    </div>
  )
}

/** Bandeau d'alerte sur l'Accueil quand la tablette ne donne plus de nouvelles depuis une heure. */
export function AlerteSacristie() {
  const [r] = useRapportSacristie()
  if (!r || !r.horsLigne) return null
  return (
    <Link to="/intentions" className="mb-4 flex items-center gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900">
      <AlertTriangle className="h-5 w-5 shrink-0" />
      <span>La tablette de la sacristie ne donne plus de nouvelles depuis {r.minutes === null ? 'longtemps' : depuis(r.minutes).replace('il y a ', '')} : connexion, alimentation ou appli fermée ?</span>
    </Link>
  )
}
