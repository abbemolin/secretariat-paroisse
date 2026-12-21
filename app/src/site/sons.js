// Sons du site (podcasts, contes) : catalogue « sons » (contenu/sons.json), durée d'un fichier, allègement en MP3.
// Les fichiers vont dans le dépôt à part des sons (Site.gs : SONS_DEPOT), 15 Mo au plus.

export const SONS_MAX = 15 * 1024 * 1024
export const SONS_VIDE = { series: [] }
// Thèmes de la page Audios du site (gabarit/rendu.mjs → THEMES_AUDIO) ; vide : deviné d'après l'identifiant de la série
export const THEMES_AUDIO = [['', 'Automatique (d\'après le nom)'], ['contes', 'Contes'], ['chemins-de-croix', 'Chemins de croix'], ['neuvaines', 'Neuvaines'], ['chapelets-et-rosaires', 'Chapelets et rosaires'], ['avec-marie', 'Avec Marie'], ['autres', 'Autres séries']]
export const ORDRES = [['numerote', 'Du premier au dernier épisode (série numérotée)'], ['recent', 'Le plus récent d\'abord (podcast)']]

export const idCourt = (p = 'e') => p + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 5)
export const aujourdhui = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)

/** Épisodes d'une série au format du lecteur ; « tous » : y compris masqués et programmés (pour écouter avant de publier). */
export function pistesDe(serie, { tous = false, urlImage = (x) => x } = {}) {
  const auj = aujourdhui()
  return (serie?.episodes || []).filter((e) => e.src && (tous || (!e.masque && (!e.date || e.date <= auj))))
    .map((e) => ({ id: e.id, t: e.titre || 'Sans titre', s: serie.titre, src: e.ecoute || e.src, d: Math.round(+e.duree || 0), img: serie.image ? urlImage(serie.image) : '' }))
}

/** Durée (secondes) d'un fichier son, lue par le navigateur. */
export function dureeFichier(f) {
  return new Promise((ok) => {
    const a = new Audio(), u = URL.createObjectURL(f)
    const fin = (d) => { URL.revokeObjectURL(u); ok(d) }
    a.preload = 'metadata'
    a.onloadedmetadata = () => {
      if (isFinite(a.duration)) { fin(Math.round(a.duration)); return }
      // certains MP3 sans en-tête de durée : on demande la fin du fichier
      a.ondurationchange = () => { if (isFinite(a.duration)) fin(Math.round(a.duration)) }
      a.currentTime = 1e9
    }
    a.onerror = () => fin(0)
    setTimeout(() => fin(0), 15000)
    a.src = u
  })
}

const DEBITS = [32, 40, 48, 56, 64, 80, 96, 112, 128]
/**
 * Réencode un son en MP3 plus léger, dans le navigateur (aucun envoi avant la fin).
 * genre 'voix' : mono 32 kHz, 64 kbit/s au plus ; 'musique' : stéréo 44,1 kHz, 128 kbit/s au plus.
 * Le débit baisse si besoin pour tenir sous 14 Mo. onProgres(0…1).
 */
export async function allegerMp3(fichier, { genre = 'voix', onProgres = () => {} } = {}) {
  const { Mp3Encoder } = await import('@breezystack/lamejs')
  const voix = genre === 'voix', taux = voix ? 32000 : 44100
  const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext
  const tampon = await new Ctx(1, 1, taux).decodeAudioData(await fichier.arrayBuffer())
  const duree = tampon.duration, canaux = voix ? 1 : Math.min(2, tampon.numberOfChannels)
  const plafond = Math.floor((14 * 1024 * 1024 * 8) / 1000 / duree)
  const debit = DEBITS.filter((d) => d <= Math.min(voix ? 64 : 128, plafond)).pop()
  if (!debit) throw new Error(`Son trop long (${Math.round(duree / 60)} min) pour tenir sous 15 Mo : coupez-le en plusieurs épisodes.`)
  const versInt16 = (f32) => { const r = new Int16Array(f32.length); for (let i = 0; i < f32.length; i++) { const v = Math.max(-1, Math.min(1, f32[i])); r[i] = v < 0 ? v * 0x8000 : v * 0x7fff } return r }
  let g = tampon.getChannelData(0), d = null
  if (voix && tampon.numberOfChannels > 1) {   // mélange des canaux en mono
    const m = new Float32Array(g.length), k = tampon.numberOfChannels
    for (let c = 0; c < k; c++) { const x = tampon.getChannelData(c); for (let i = 0; i < m.length; i++) m[i] += x[i] / k }
    g = m
  } else if (canaux === 2) d = tampon.getChannelData(1)
  const enc = new Mp3Encoder(canaux, taux, debit), morceaux = [], PAS = 1152 * 200
  for (let i = 0; i < g.length; i += PAS) {
    const a = versInt16(g.subarray(i, i + PAS)), b = d ? versInt16(d.subarray(i, i + PAS)) : null
    for (let j = 0; j < a.length; j += 1152) { const o = b ? enc.encodeBuffer(a.subarray(j, j + 1152), b.subarray(j, j + 1152)) : enc.encodeBuffer(a.subarray(j, j + 1152)); if (o.length) morceaux.push(new Uint8Array(o)) }
    onProgres(Math.min(1, (i + PAS) / g.length))
    await new Promise((ok) => setTimeout(ok, 0))
  }
  const f = enc.flush(); if (f.length) morceaux.push(new Uint8Array(f))
  const nom = String(fichier.name || 'son').replace(/\.[a-z0-9]+$/i, '') + '.mp3'
  return { fichier: new File(morceaux, nom, { type: 'audio/mpeg' }), duree: Math.round(duree), debit }
}
