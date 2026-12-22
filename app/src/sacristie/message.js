// Message à la sacristie : la tablette l'écoute en temps réel (Supabase Realtime, table « sacristie_message »).
// Lecture seule avec la clé publique ; l'envoi passe par le serveur (action sacmsg.envoyer).
import { createClient } from '@supabase/supabase-js'
import { SB_PROJET, CLE } from '../appmesse.js'

let client = null
const sb = () => (client ||= createClient(SB_PROJET, CLE, { auth: { persistSession: false, autoRefreshToken: false } }))

async function dernier() {
  const { data, error } = await sb().from('sacristie_message').select('id,texte,auteur,cree_le').order('id', { ascending: false }).limit(1)
  if (error) throw error
  return data?.[0] || null
}

/** Appelle onMessage(message | null) au départ, à chaque nouveau message et à chaque reconnexion. Renvoie de quoi arrêter. */
export function ecouterMessage(onMessage) {
  let fini = false
  const relire = () => dernier().then((m) => !fini && onMessage(m)).catch(() => {})
  const canal = sb().channel('sacristie-message')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'sacristie_message' }, (p) => !fini && onMessage(p.new))
    .subscribe((statut) => { if (statut === 'SUBSCRIBED') relire() })
  const enLigne = () => relire()
  window.addEventListener('online', enLigne)
  return () => { fini = true; window.removeEventListener('online', enLigne); sb().removeChannel(canal) }
}
