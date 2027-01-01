// Le serveur (Apps Script) est-il à jour ? Les fichiers .gs sont collés à la main : l'appli compare la version de chaque
// fichier suivi (empreintes.json, écrit par outils/maj-verification.js) à celle que le serveur annonce (serveur.version).
import attendues from './empreintes.json'
import { api, estDemo } from './api.js'

/** Fichiers à coller dans Apps Script ([] = à jour ; null = impossible de le savoir pour l'instant). */
export async function fichiersAColler() {
  const noms = Object.keys(attendues)
  if (estDemo() || !noms.length) return []
  try {
    const r = await api('serveur.version', { fichiers: noms })
    return noms.filter((n) => (r || {})[n] !== attendues[n]).map((n) => n + '.gs')
  } catch (e) {
    if (e?.code === 'ACTION_INCONNUE') return noms.map((n) => n + '.gs')   // le serveur ne connaît pas encore ce contrôle
    return null
  }
}
