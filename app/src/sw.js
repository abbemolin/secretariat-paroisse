/* Service worker : appli hors ligne + notifications sur téléphone. */
import { precacheAndRoute, cleanupOutdatedCaches, createHandlerBoundToURL } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'

self.skipWaiting()
cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST)
// L'écran de la sacristie a sa propre page (son manifeste d'appli plein écran)
registerRoute(new NavigationRoute(createHandlerBoundToURL('sacristie.html'), { allowlist: [/\/sacristie\.html$/] }))
// Les formulaires publics (formulaires/*.html) ne passent pas par l'appli
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html'), { denylist: [/\/(formulaires|premiere-communion|profession-de-foi|demande-bapteme|demande-mariage|bapteme-adulte|confirmation-adulte|accord-bapteme|certificat-parrain|confirmation-jeunes|depot|fiances|lettre-recommandation|fraternite|rejoindre|retraite|paiement|livres|rendez-vous|40-heures)\//, /\/sacristie\.html$/] }))
self.addEventListener('activate', () => self.clients.claim())

// Outils lourds (PDF, éditeur du site, MP3…) : absents de l'installation, gardés sur l'appareil dès leur premier usage
// (les fichiers de assets/ portent une empreinte dans leur nom : une copie gardée est toujours la bonne)
registerRoute(({ url, request }) => request.method === 'GET' && url.origin === self.location.origin && /\/assets\/[^/]+\.(m?js|css)$/.test(url.pathname), async ({ request }) => {
  const cache = await caches.open('outils-v1')
  const copie = await cache.match(request)
  if (copie) return copie
  const rep = await fetch(request)
  if (rep.ok) {
    await cache.put(request, rep.clone())
    const cles = await cache.keys()   // anciennes versions : on ne garde que les 40 derniers fichiers
    await Promise.all(cles.slice(0, Math.max(0, cles.length - 40)).map((k) => cache.delete(k)))
  }
  return rep
})

// Polices (Google Fonts) gardées sur l'appareil : le bréviaire et la Bible gardent leur apparence hors ligne
self.addEventListener('fetch', (event) => {
  const u = new URL(event.request.url)
  if (event.request.method !== 'GET' || !/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) return
  event.respondWith(caches.open('polices-v1').then(async (cache) => {
    const copie = await cache.match(event.request)
    const reseau = fetch(event.request).then((r) => { if (r.ok || r.type === 'opaque') cache.put(event.request, r.clone()); return r }).catch(() => copie)
    return copie || reseau
  }))
})

function lire(cle) {
  return new Promise((ok) => {
    const r = indexedDB.open('secretariat', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('kv')
    r.onsuccess = () => {
      const g = r.result.transaction('kv').objectStore('kv').get(cle)
      g.onsuccess = () => ok(g.result)
      g.onerror = () => ok(null)
    }
    r.onerror = () => ok(null)
  })
}

/** Appel au serveur du secrétariat avec la session gardée sur l'appareil (null si on ne peut pas). */
async function serveur(action, payload) {
  const [url, token] = await Promise.all([lire('apiUrl'), lire('token')])
  if (!url || !token) return null
  const rep = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, token, payload }) })
  const json = await rep.json()
  return json.ok ? json.data : null
}
/** L'appli ouverte met tout de suite sa cloche à jour. */
async function prevenirAppli() {
  const fenetres = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  fenetres.forEach((f) => f.postMessage({ type: 'notifications' }))
}

// Le serveur envoie une notification « vide » : on va chercher le texte.
self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    let titre = 'Secrétariat – La Croix glorieuse', texte = 'Nouvelle notification', lien = '#/', id = ''
    try {
      const n = ((await serveur('notifications.liste', { nonLues: true, limite: 1 })) || [])[0]
      if (n) { titre = n.titre; texte = n.texte; lien = n.lien || lien; id = n.id }
    } catch { /* texte générique */ }
    // Une alerte par notification (elles ne se remplacent plus l'une l'autre en silence) ; sans texte, l'alerte générique sonne à chaque fois
    await self.registration.showNotification(titre, { body: texte, icon: 'icon-192.png', badge: 'icon-192.png', data: { lien, id }, tag: id ? 'notif-' + id : 'secretariat', renotify: !id })
    await prevenirAppli().catch(() => {})
  })())
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const { lien, id } = event.notification.data || {}
  const racine = new URL(self.registration.scope)
  const cible = racine.href + (lien || '#/')
  event.waitUntil((async () => {
    // Ouverte depuis l'alerte : la notification est lue
    if (id) await serveur('notifications.lues', { ids: [id] }).catch(() => {})
    // La fenêtre de l'appli elle-même (pas l'écran de la sacristie ni un formulaire ouverts sur le même appareil)
    const fenetres = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true }))
      .filter((f) => { const c = new URL(f.url).pathname; return c === racine.pathname || c === racine.pathname + 'index.html' })
    for (const f of fenetres) { if ('focus' in f) { await f.focus(); f.navigate?.(cible); f.postMessage({ type: 'notifications' }); return } }
    await self.clients.openWindow(cible)
  })())
})
