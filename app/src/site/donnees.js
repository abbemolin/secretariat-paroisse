// Tuile « Site » : données du site croix-glorieuse.org, catalogue des blocs, outils de texte.
import { api } from '../api.js'

export const SITE_URL = 'https://www.croix-glorieuse.org'
export const DEPOT_BRUT = 'https://raw.githubusercontent.com/abbemolin/site-croix-glorieuse/main'

// ─── Contenu publié (paquet produit par le site à chaque publication) et gabarit du site ───
let paquetP = null, renduP = null
export function chargerPublie(forcer) {
  if (!paquetP || forcer) {
    paquetP = fetch(SITE_URL + '/_contenu/tout.json?t=' + Date.now()).then((r) => { if (!r.ok) throw new Error('Site injoignable (' + r.status + ')'); return r.json() })
      .catch((e) => { paquetP = null; throw e })
  }
  return paquetP
}
export function chargerRendu() {
  if (!renduP) renduP = import(/* @vite-ignore */ SITE_URL + '/statique/rendu.mjs?t=' + Math.floor(Date.now() / 3600000)).catch((e) => { renduP = null; throw e })
  return renduP
}

// ─── Chemins ───
// « pages/bapteme » → fichier contenu/pages/bapteme.json ; adresse sur le site /bapteme/
export const adressePage = (slug) => `/${slug}/`
export const adresseArticle = (slug) => `/actualites/${slug}/`
export function adresseDe(chemin) {
  const [t, s] = chemin.split('/')
  if (t === 'pages') return adressePage(s)
  if (t === 'articles') return adresseArticle(s)
  if (t === 'accueil') return '/'
  return null
}
export function slugifier(t) {
  return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/œ/g, 'oe').replace(/æ/g, 'ae')
    .replace(/['’]/g, '-').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'page'
}
/** Texte sans accents ni ponctuation, pour chercher. */
export const normaliser = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').replace(/[^a-z0-9]+/g, ' ').trim()
export const LIBELLES_SPECIAUX = { site: 'Menu et réglages du site', accueil: 'Accueil', sons: 'Sons (podcasts, contes)', phototheque: 'Photothèque (textes et points d\'intérêt)', images: 'Dimensions des photos' }
export const RUBRIQUES_ARTICLES = ['Enseignements', 'Vie de la paroisse', 'Saints et dévotions']

// Adresses fixes du site (créées par le gabarit, pas par une page)
export const ADRESSES_FIXES = ['/', '/horaires/', '/textes/', '/actualites/', '/recherche/', '/annonces/', '/lettre/', '/premiere-visite/', '/mentions-legales/', '/audios/', '/prier/', '/sacrements/', '/se-former/', '/s-engager/', '/la-paroisse/']

// ─── Catalogue des blocs ───
export const BLOCS = [
  { type: 'texte', titre: 'Texte', aide: 'Paragraphes, intertitres, listes, liens, tableaux', neuf: () => ({ type: 'texte', html: '<p></p>' }) },
  { type: 'intertitre', titre: 'Intertitre', aide: 'Un titre de section', neuf: () => ({ type: 'intertitre', texte: '' }) },
  { type: 'image', titre: 'Photo', aide: 'Une photo, avec légende et lien', neuf: () => ({ type: 'image', src: '', alt: '', legende: '' }) },
  { type: 'galerie', titre: 'Galerie', aide: 'Plusieurs photos qu\'on agrandit', neuf: () => ({ type: 'galerie', images: [] }) },
  { type: 'cartes', titre: 'Cartes', aide: 'Photo, titre, texte et lien, en grille', neuf: () => ({ type: 'cartes', cartes: [{ src: '', titre: '', texte: '', lien: '' }] }) },
  { type: 'colonnes', titre: 'Colonnes', aide: '2 ou 3 colonnes de blocs', neuf: () => ({ type: 'colonnes', colonnes: [{ blocs: [{ type: 'texte', html: '<p></p>' }] }, { blocs: [{ type: 'texte', html: '<p></p>' }] }] }) },
  { type: 'boutons', titre: 'Boutons', aide: 'Un ou plusieurs boutons vers une page', neuf: () => ({ type: 'boutons', boutons: [{ texte: '', lien: '' }] }) },
  { type: 'encadre', titre: 'Encadré', aide: 'Texte mis en valeur sur un fond coloré', neuf: () => ({ type: 'encadre', couleur: 'doux', html: '<p></p>' }) },
  { type: 'faq', titre: 'Questions / réponses', aide: 'Questions qu\'on déplie', neuf: () => ({ type: 'faq', titre: 'Questions fréquentes', questions: [{ q: '', r: '<p></p>' }] }) },
  { type: 'audio', titre: 'Audio (podcast, conte)', aide: 'Une série d\'épisodes ou un seul épisode à écouter', neuf: () => ({ type: 'audio', serie: '', episode: '', nombre: 10 }) },
  { type: 'fichier', titre: 'Fichier à télécharger', aide: 'PDF, livret, bulletin d\'inscription', neuf: () => ({ type: 'fichier', src: '', titre: '', taille: '' }) },
  { type: 'contact', titre: 'Contact et lieu', aide: 'Personne à contacter, plan d\'accès', neuf: () => ({ type: 'contact', titre: 'Contact', personnes: [{ nom: '', role: '', email: '', telephone: '' }], lieu: { nom: '', adresse: '' } }) },
  { type: 'prochaines', titre: 'Prochaines dates', aide: 'Les dates de l\'agenda pour cette activité', neuf: () => ({ type: 'prochaines', titre: 'Prochaines dates', motifs: [], recherche: '' }) },
  { type: 'video', titre: 'Vidéo YouTube', aide: 'Lien d\'une vidéo ou d\'une liste YouTube', neuf: () => ({ type: 'integration', url: '' }) },
  { type: 'integration', titre: 'Intégration', aide: 'HelloAsso, Google Maps, YouTube', neuf: () => ({ type: 'integration', url: '' }) },
  { type: 'html', titre: 'HTML / CSS', aide: 'Coller du code HTML et son CSS', neuf: () => ({ type: 'html', html: '', css: '' }) },
  { type: 'entete', titre: 'Grand haut de page', aide: 'Titre, verset, phrase, boutons et image (à mettre en premier)', neuf: () => ({ type: 'entete', surtitre: '', titre: '', citation: '', reference: '', texte: '', boutons: [], image: '' }) },
  { type: 'chiffre', titre: 'Chiffre mis en valeur', aide: 'Un grand chiffre sur fond bordeaux', neuf: () => ({ type: 'chiffre', valeur: '', texte: '' }) },
  { type: 'chiffres', titre: 'Chiffres clés', aide: '2 à 4 chiffres côte à côte', neuf: () => ({ type: 'chiffres', items: [{ valeur: '', texte: '' }, { valeur: '', texte: '' }, { valeur: '', texte: '' }] }) },
  { type: 'etapes', titre: 'Étapes', aide: 'Étapes numérotées (mois, semaines…)', neuf: () => ({ type: 'etapes', prefixe: 'Étape', items: [{ titre: '', texte: '' }, { titre: '', texte: '' }, { titre: '', texte: '' }] }) },
  { type: 'evenement', titre: 'Prochaine date (agenda)', aide: 'Encart avec la date, l’heure et le lieu lus dans l’agenda Google (profession de foi, confirmation…)', neuf: () => ({ type: 'evenement', surtitre: 'Prochaine date', titre: '', agenda: '', veille: '', icone: 'horloge', sinon: 'Date annoncée prochainement' }) },
  { type: 'ouverture', titre: 'Ouverture de l’église', aide: 'Semaine d’ouverture (bénévoles + offices de l’agenda), ou encart « ouverte maintenant »', neuf: () => ({ type: 'ouverture', mode: 'grille', plages: [] }) },
  { type: 'programme', titre: 'Programme daté (frise)', aide: 'Rencontres datées en frise ; la prochaine mise en avant', neuf: () => ({ type: 'programme', prefixe: 'Rencontre', items: [{ date: '', titre: '', points: '' }, { date: '', titre: '', points: '' }] }) },
  { type: 'pictos', titre: 'Cartes à pictogramme', aide: '2 à 4 idées avec un pictogramme', neuf: () => ({ type: 'pictos', items: [{ icone: 'croix', titre: '', texte: '' }, { icone: 'coeur', titre: '', texte: '' }, { icone: 'gens', titre: '', texte: '' }] }) },
  { type: 'citation', titre: 'Citation', aide: 'Une phrase mise en valeur', neuf: () => ({ type: 'citation', texte: '', auteur: '' }) },
  { type: 'bandeau', titre: 'Bandeau final', aide: 'Fond bordeaux pleine largeur, avec 1 à 3 choix', neuf: () => ({ type: 'bandeau', surtitre: '', titre: '', texte: '', choix: [{ titre: '', texte: '', bouton: '', lien: '' }] }) },
  { type: 'formulaire', titre: 'Formulaire', aide: 'Lettre du dimanche, contact, baptême, mariage…', neuf: () => ({ type: 'formulaire', formulaire: 'contact' }) },
  { type: 'appel', titre: 'Carte avec bouton', aide: 'Don, adhésion (HelloAsso), formulaire Google…', neuf: () => ({ type: 'appel', titre: '', texte: '', bouton: '', lien: '' }) },
  { type: 'reutilisable', titre: 'Bloc réutilisable', aide: 'Un bloc partagé par plusieurs pages', neuf: () => ({ type: 'reutilisable', ref: '' }) },
  { type: 'separateur', titre: 'Séparateur', aide: 'Un trait entre deux parties', neuf: () => ({ type: 'separateur' }) },
]
export const NOM_BLOC = { ...Object.fromEntries(BLOCS.map((b) => [b.type, b.titre])), agenda: 'Agenda complet', video: 'Vidéo YouTube' }

// ─── Formulaires du site (voir rendu.mjs du site) ───
export const FORMULAIRES_SITE = [
  { cle: 'lettre', nom: 'Lettre du dimanche (inscription)', genre: 'brevo', titre: 'Recevoir la lettre du dimanche', intro: 'Chaque semaine, les annonces de la paroisse, les horaires et les rendez-vous à venir.' },
  { cle: 'cea', nom: 'Catéchisme élémentaire pour adultes (inscription)', genre: 'brevo', titre: 'S\'inscrire au catéchisme élémentaire pour adultes', intro: 'Laissez votre adresse e-mail : vous recevrez les informations et les dates du CEA.' },
  { cle: 'question', nom: 'Question à un prêtre', genre: 'question', titre: 'Votre question', intro: 'Un prêtre de la paroisse vous répond personnellement, en général sous quelques jours.' },
  { cle: 'contact', nom: 'Écrire au secrétariat', genre: 'contact', titre: 'Écrire au secrétariat', intro: 'Le secrétariat vous répond par e-mail, en général sous quelques jours.' },
  { cle: 'quarante_heures', nom: 'Les 40 Heures (inscription à l\'adoration)', genre: 'quarante', titre: '', intro: '' },
  { cle: 'bapteme', nom: 'Baptême d\'un enfant (demande)', genre: 'demande', titre: 'Demander le baptême de votre enfant', intro: 'Laissez-nous vos coordonnées : le secrétariat vous enverra par e-mail le formulaire complet.' },
  { cle: 'catechumene', nom: 'Baptême d\'un adulte (demande)', genre: 'demande', titre: 'Demander le baptême', intro: 'Laissez-nous vos coordonnées : le secrétariat vous enverra par e-mail le formulaire complet, puis un prêtre vous recontactera.' },
  { cle: 'mariage', nom: 'Mariage (demande)', genre: 'demande', titre: 'Demander le mariage', intro: 'Laissez-nous vos coordonnées : le secrétariat vous enverra par e-mail le formulaire complet.' },
  { cle: 'premiere_communion', nom: 'Première communion (demande)', genre: 'demande', titre: 'Inscrire votre enfant à la première communion', intro: 'Laissez-nous vos coordonnées : le secrétariat vous enverra par e-mail le formulaire d\'inscription.' },
  { cle: 'profession_foi', nom: 'Profession de foi (demande)', genre: 'demande', titre: 'Inscrire votre enfant à la profession de foi', intro: 'Laissez-nous vos coordonnées : le secrétariat vous enverra par e-mail le formulaire d\'inscription.' },
  { cle: 'confirmation_jeune', nom: 'Confirmation des jeunes (demande)', genre: 'demande', titre: 'Inscrire un jeune à la confirmation', intro: 'Laissez-nous vos coordonnées : le secrétariat vous enverra par e-mail le formulaire d\'inscription.' },
  { cle: 'cor_unum', nom: 'Cor Unum (inscription)', genre: 'demande', titre: 'S\'inscrire à Cor Unum', intro: 'Laissez-nous vos coordonnées : nous vous proposerons une fraternité.' },
  { cle: 'confirmand', nom: 'Confirmation d\'un adulte (demande)', genre: 'demande', titre: 'Demander la confirmation', intro: 'Laissez-nous vos coordonnées : le secrétariat vous enverra par e-mail le formulaire complet.' },
]
export const PICTOS = [['croix', 'Croix'], ['coeur', 'Cœur'], ['gens', 'Personnes'], ['livre', 'Livre'], ['priere', 'Prière'], ['main', 'Main'], ['etoile', 'Étoile'], ['eau', 'Eau'], ['anneaux', 'Anneaux'], ['maison', 'Maison'], ['horloge', 'Horloge'], ['lieu', 'Lieu'], ['courrier', 'Lettre']]
export const OBJETS_CONTACT = ['Faire célébrer une messe', 'Baptême, mariage, sacrements', 'Catéchisme', 'Rendez-vous avec un prêtre', 'Musique sacrée', 'Autre']
// ─── Modèles de page ───
export const MODELES = [
  { cle: 'vide', titre: 'Page vide', texte: 'Un titre et un premier texte', blocs: () => [{ type: 'texte', html: '<p></p>' }] },
  { cle: 'activite', titre: 'Page d\'activité', texte: 'Présentation, prochaines dates, contact, inscription', blocs: (t) => [
    { type: 'prochaines', titre: 'Prochaines dates', motifs: [slugifier(t).replace(/-/g, ' ')], recherche: t },
    { type: 'texte', html: '<p>Présentation de l\'activité : pour qui, quand, où.</p>' },
    { type: 'image', src: '', alt: '', legende: '' },
    { type: 'contact', titre: 'Contact', personnes: [{ nom: '', role: 'Responsable', email: '', telephone: '' }], lieu: { nom: 'Église Saint-Louis-en-ville', adresse: '11 rue Saint-Louis, 67000 Strasbourg' } },
    { type: 'boutons', boutons: [{ texte: 'S\'inscrire', lien: '' }] }] },
  { cle: 'sacrement', titre: 'Page de sacrement', texte: 'Ce qu\'est le sacrement, la préparation, questions, demande', blocs: () => [
    { type: 'texte', html: '<h2>Le sacrement</h2><p></p>' },
    { type: 'texte', html: '<h2>La préparation</h2><p></p>' },
    { type: 'faq', titre: 'Questions fréquentes', questions: [{ q: 'Quand faut-il prendre contact ?', r: '<p></p>' }] },
    { type: 'boutons', boutons: [{ texte: 'Faire la demande', lien: '' }, { texte: 'Nous écrire', lien: '/contact/' }] }] },
]

// ─── Pages : ce qui est visible maintenant ───
export function etatPublication(x) {
  if (!x) return ''
  if (x.masquee) return 'masquée'
  const p = x.publication || {}, n = Date.now()
  if (p.debut && new Date(p.debut) > n) return 'programmée'
  if (p.fin && new Date(p.fin) <= n) return 'retirée'
  return ''
}

// ─── Texte : typographie française et nettoyage du collage ───
const NB = ' ', FNB = ' '
/** Espaces insécables et guillemets français dans un texte brut (sans balises). */
export function typoTexte(t) {
  return String(t)
    .replace(/(^|[\s(\[«])"(?=\S)/g, '$1«' + NB).replace(/(\S)"(?=[\s.,;:!?)\]]|$)/g, '$1' + NB + '»')
    .replace(/«\s*/g, '«' + NB).replace(/\s*»/g, NB + '»')
    .replace(/[  ]+([;:!?])/g, NB + '$1').replace(/([^\s \d/:])([;!?])(?=\s|$)/g, '$1' + NB + '$2')
    .replace(/(\d) (%|€)/g, '$1' + NB + '$2')
    .replace(/'/g, '’').replace(/\.\.\./g, '…')
    .replace(new RegExp(FNB, 'g'), NB)
}
/** Applique la typographie aux nœuds texte d'un HTML (sans toucher aux balises, adresses et code). */
export function typoHtml(html) {
  const d = document.createElement('div'); d.innerHTML = html
  const w = document.createTreeWalker(d, NodeFilter.SHOW_TEXT)
  const l = []; while (w.nextNode()) l.push(w.currentNode)
  l.forEach((n) => { if (!n.parentElement.closest('a[href^="http"] code, pre, script, style')) n.nodeValue = typoTexte(n.nodeValue).replace(/ (?=[:])(?=:\/\/)/g, '') })
  return d.innerHTML
}
const PERMIS = { P: [], H2: [], H3: [], H4: [], STRONG: [], B: [], EM: [], I: [], U: [], S: [], SUP: [], A: ['href', 'target', 'class'], UL: [], OL: [], LI: [], BLOCKQUOTE: [], BR: [], TABLE: [], THEAD: [], TBODY: [], TR: [], TH: ['colspan', 'rowspan'], TD: ['colspan', 'rowspan'], SPAN: ['class'] }
const CLASSES = ['a-centre', 'a-droite', 'a-justifie', 'c-bordeaux', 'c-or', 'c-gris', 't-grand', 't-petit', 'latin', 'pcap', 'btn', 'btn-plein']
/** Nettoie un HTML (collé depuis Word, un mail, une page) : garde gras, italiques, listes, liens, titres, tableaux. */
export function nettoyerHtml(html) {
  const src = document.createElement('div'); src.innerHTML = String(html || '').replace(/<!--[\s\S]*?-->/g, '').replace(/<o:p>[\s\S]*?<\/o:p>/g, '')
  const marche = (n, parent) => {
    n.childNodes.forEach((c) => {
      if (c.nodeType === 3) { parent.appendChild(document.createTextNode(c.nodeValue.replace(/\s+/g, ' '))); return }
      if (c.nodeType !== 1) return
      let tag = c.tagName
      if (/^(SCRIPT|STYLE|META|LINK|TITLE|XML|IMG|IFRAME|OBJECT|SVG)$/.test(tag)) return
      const st = (c.getAttribute('style') || '').toLowerCase()
      if (tag === 'H1') tag = 'H2'
      if (tag === 'H5' || tag === 'H6') tag = 'H4'
      if (tag === 'B') tag = 'STRONG'
      if (tag === 'I') tag = 'EM'
      if (tag === 'STRIKE' || tag === 'DEL') tag = 'S'
      if (tag === 'DIV' || tag === 'SECTION' || tag === 'ARTICLE') tag = c.querySelector('p,div,h1,h2,h3,ul,ol,table') ? null : 'P'
      if (tag === 'SPAN' || tag === 'FONT') {
        const gras = /font-weight:\s*(bold|[6-9]00)/.test(st), ital = /font-style:\s*italic/.test(st), soul = /text-decoration[^;]*underline/.test(st), sup = /vertical-align:\s*super/.test(st)
        if (gras || ital || soul || sup) {
          let cible = parent
          if (gras) { const s = document.createElement('strong'); cible.appendChild(s); cible = s }
          if (ital) { const e = document.createElement('em'); cible.appendChild(e); cible = e }
          if (soul) { const u = document.createElement('u'); cible.appendChild(u); cible = u }
          if (sup) { const x = document.createElement('sup'); cible.appendChild(x); cible = x }
          marche(c, cible); return
        }
        const cl = [...(c.classList || [])].filter((x) => CLASSES.includes(x))
        if (!cl.length) { marche(c, parent); return }
      }
      if (!tag || !PERMIS[tag]) { marche(c, parent); return }
      const e = document.createElement(tag)
      PERMIS[tag].forEach((a) => {
        const v = c.getAttribute(a); if (!v) return
        if (a === 'href' && !/^(https?:|mailto:|tel:|\/|#)/i.test(v.trim())) return
        if (a === 'class') { const cl = v.split(/\s+/).filter((x) => CLASSES.includes(x)); if (cl.length) e.setAttribute('class', cl.join(' ')); return }
        e.setAttribute(a, v.trim())
      })
      if (/^(P|H2|H3|H4)$/.test(tag)) { const cl = (c.getAttribute('class') || '').split(/\s+/).filter((x) => CLASSES.includes(x)); if (/text-align:\s*center/.test(st) || (c.getAttribute('align') || '') === 'center') cl.push('a-centre'); if (/text-align:\s*right/.test(st)) cl.push('a-droite'); if (/text-align:\s*justify/.test(st)) cl.push('a-justifie'); if (cl.length) e.setAttribute('class', [...new Set(cl)].join(' ')) }
      parent.appendChild(e); marche(c, e)
    })
  }
  const out = document.createElement('div'); marche(src, out)
  // paragraphes vides en trop, espaces en début de paragraphe
  out.querySelectorAll('p').forEach((p) => { if (!p.textContent.trim() && !p.querySelector('br')) p.remove() })
  return out.innerHTML.replace(/<p>\s+/g, '<p>').replace(/\s+<\/p>/g, '</p>')
}
export const texteDeHtml = (h) => { const d = document.createElement('div'); d.innerHTML = h || ''; return d.textContent.replace(/\s+/g, ' ').trim() }

// ─── Photos : allègement en WebP ───
/** Photo lisible par le navigateur : les TIF (scans, originaux) sont décodés ici (première page) et rendus en JPEG de haute qualité. */
export const estTif = (f) => /tiff?$/i.test(f?.type || '') || /\.tiff?$/i.test(f?.name || '')
export async function lisible(fichier, nom) {
  if (!estTif(fichier) && !/\.tiff?$/i.test(nom || '')) return fichier
  const UTIF = (await import('utif')).default
  const buf = await fichier.arrayBuffer()
  const ifds = UTIF.decode(buf)
  if (!ifds.length) throw new Error('TIF illisible')
  const page = ifds.reduce((a, b) => ((b.width || 0) * (b.height || 0) > (a.width || 0) * (a.height || 0) ? b : a), ifds[0])   // la plus grande image (pas la vignette)
  UTIF.decodeImage(buf, page, ifds)
  const rgba = UTIF.toRGBA8(page)
  const c = document.createElement('canvas'); c.width = page.width; c.height = page.height
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height)
  const tmp = document.createElement('canvas'); tmp.width = page.width; tmp.height = page.height
  tmp.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer), page.width, page.height), 0, 0)
  g.drawImage(tmp, 0, 0)
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.95))
  return new File([blob], String(nom || fichier.name || 'photo').replace(/\.tiff?$/i, '') + '.jpg', { type: 'image/jpeg' })
}
export async function versWebp(source, { max = 1600, qualite = 0.8, recadrage } = {}) {
  const bmp = source instanceof ImageBitmap ? source : await createImageBitmap(source)
  const r = recadrage || { x: 0, y: 0, l: bmp.width, h: bmp.height }
  const k = Math.min(1, max / Math.max(r.l, r.h))
  const c = document.createElement('canvas'); c.width = Math.round(r.l * k); c.height = Math.round(r.h * k)
  c.getContext('2d').drawImage(bmp, r.x, r.y, r.l, r.h, 0, 0, c.width, c.height)
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/webp', qualite))
  return { blob, largeur: c.width, hauteur: c.height }
}
export function blobEnBase64(blob) {
  return new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = ko; r.readAsDataURL(blob) })
}
export const base64EnBlob = (b64, type) => { const s = atob(b64), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return new Blob([a], { type }) }
export const nomSansExtension = (n) => String(n || '').replace(/\.[^.]+$/, '')
export const altSuggere = (nom) => nomSansExtension(String(nom).split('/').pop()).replace(/[-_]+/g, ' ').replace(/\b\d{2,}\b/g, '').replace(/\s+/g, ' ').trim().replace(/^./, (c) => c.toUpperCase())

/** Liste les photos utilisées par un contenu (page, article, accueil…), avec le chemin pour retrouver le bloc. */
export function photosDe(x, acc = []) {
  if (!x || typeof x !== 'object') return acc
  if (Array.isArray(x)) { x.forEach((y) => photosDe(y, acc)); return acc }
  ;['src', 'image', 'photo'].forEach((k) => { if (typeof x[k] === 'string' && /^\/images\//.test(x[k])) acc.push({ src: x[k], alt: x.alt }) })
  Object.values(x).forEach((v) => { if (v && typeof v === 'object') photosDe(v, acc) })
  return acc
}
/** Liens d'un contenu (blocs, boutons, textes). */
export function liensDe(x, acc = []) {
  if (!x || typeof x !== 'object') return acc
  if (Array.isArray(x)) { x.forEach((y) => liensDe(y, acc)); return acc }
  if (typeof x.lien === 'string' && x.lien) acc.push(x.lien)
  if (x.type === 'html') return acc   // blocs figés : pas vérifiés
  ;['html', 'r', 'texte'].forEach((k) => { if (typeof x[k] === 'string' && /href=/.test(x[k])) (x[k].match(/href="([^"]+)"/g) || []).forEach((m) => acc.push(m.slice(6, -1))) })
  Object.values(x).forEach((v) => { if (v && typeof v === 'object') liensDe(v, acc) })
  return acc
}

export const siteApi = (action, p) => api('site.' + action, p)
