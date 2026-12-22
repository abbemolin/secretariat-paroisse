import { useEffect, useState } from 'react'
import { MessageSquare } from 'lucide-react'
import { api } from '../api.js'
import { useNotif } from '../ui.jsx'

/** Message affiché tout de suite sur l'écran de la sacristie, au-dessus des intentions du jour. */
export default function MessageSacristie() {
  const notifier = useNotif()
  const [actuel, setActuel] = useState(null)
  const [texte, setTexte] = useState('')
  const [envoi, setEnvoi] = useState(false)
  useEffect(() => { api('sacmsg.lire').then(setActuel).catch(() => {}) }, [])
  const envoyer = async (t) => {
    setEnvoi(true)
    try {
      const r = await api('sacmsg.envoyer', { texte: t })
      setActuel(r); setTexte('')
      notifier(t ? 'Message affiché à la sacristie' : 'Message effacé de la sacristie')
    } catch (e) { notifier(e.message, 'erreur') } finally { setEnvoi(false) }
  }
  const heure = actuel?.cree_le ? new Date(actuel.cree_le).toLocaleString('fr-FR', { weekday: 'long', hour: '2-digit', minute: '2-digit' }) : ''
  return (
    <div className="carte p-4">
      <div className="mb-2 flex items-center gap-2 font-semibold"><MessageSquare className="h-4 w-4" />Message à la sacristie</div>
      {actuel?.texte ? (
        <div className="mb-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">
          <div className="whitespace-pre-wrap">{actuel.texte}</div>
          <div className="mt-1 flex items-center gap-2 text-xs text-nuit-600/70">
            <span>Affiché depuis {heure}{actuel.auteur ? ` · ${actuel.auteur}` : ''}</span>
            <button className="btn-clair ml-auto py-1 text-xs" disabled={envoi} onClick={() => envoyer('')}>Effacer</button>
          </div>
        </div>
      ) : <p className="mb-3 text-sm text-nuit-600/70">Aucun message affiché.</p>}
      <textarea className="champ w-full" rows={2} maxLength={300} value={texte} onChange={(e) => setTexte(e.target.value)}
        placeholder="Ex. : M. Durand passera chercher son attestation après la messe." />
      <div className="mt-2 flex justify-end">
        <button className="btn-principal" disabled={envoi || !texte.trim()} onClick={() => envoyer(texte)}>{actuel?.texte ? 'Remplacer le message' : 'Afficher à la sacristie'}</button>
      </div>
    </div>
  )
}
