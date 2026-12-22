// Commande « Rafraîchir la tablette » envoyée depuis le Secrétariat (Supabase Realtime, diffusion sans table).
import { SB_PROJET, CLE } from '../appmesse.js'

export const CANAL_COMMANDE = 'sacristie-commande'

export async function envoyerRechargement() {
  const r = await fetch(`${SB_PROJET}/realtime/v1/api/broadcast`, {
    method: 'POST',
    headers: { apikey: CLE, Authorization: `Bearer ${CLE}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages: [{ topic: CANAL_COMMANDE, event: 'recharger', payload: { le: new Date().toISOString() } }] })
  })
  if (!r.ok) throw new Error('La demande n’a pas pu être envoyée à la tablette.')
}
