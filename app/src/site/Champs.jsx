// Tuile « Site » : champs communs (lien, photo, listes, dates) et photothèque.
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Check, Crop, Crosshair, HardDrive, Image as ImageIcon, Loader2, Plus, Search, Tag, Trash2, Upload, X } from 'lucide-react'
import { Modale, useNotif } from '../ui.jsx'
import { useSite } from './contexte.jsx'
import { DEPOT_BRUT, ADRESSES_FIXES, normaliser, altSuggere, blobEnBase64, base64EnBlob, lisible, siteApi, slugifier, versWebp } from './donnees.js'

// Photos envoyées pendant la session : aperçu immédiat (avant la reconstruction du site)
export const imagesLocales = {}
export const urlImage = (src, publie) => !src ? '' : imagesLocales[src] || (publie?.images?.[src] ? src.replace(/^\//, 'https://www.croix-glorieuse.org/') : /^\/(images|fichiers)\//.test(src) ? DEPOT_BRUT + src : src)

/** Lien : page du site (suggestions), adresse web, mail, téléphone. */
export function ChampLien({ valeur, onChange, autoFocus, lectureSeule, placeholder = 'Page du site, adresse web, mail…' }) {
  const { listes, publie } = useSite()
  const [ouvert, setOuvert] = useState(false)
  const choix = useMemo(() => {
    const l = (listes?.pages || []).filter((p) => !p._etat).map((p) => ({ lien: '/' + p.slug + '/', titre: p.titre }))
    ;(publie?.site?.menu || []).forEach((r) => l.push({ lien: r.lien, titre: r.titre + ' (rubrique)' }))
    ;[['/', 'Accueil'], ['/horaires/', 'Horaires et agenda'], ['/textes/', 'Textes de la messe du jour'], ['/actualites/', 'Actualités'], ['/annonces/', 'Annonces de la paroisse'], ['/lettre/', 'La lettre du dimanche'], ['/premiere-visite/', 'Première visite ?'], ['/recherche/', 'Rechercher'], ['/audios/', 'Audios (podcasts, contes)']].forEach(([lien, titre]) => { if (!l.some((x) => x.lien === lien)) l.push({ lien, titre }) })
    ;(publie?.sons?.series || []).forEach((s) => l.push({ lien: '/audios/' + s.id + '/', titre: 'Audios : ' + s.titre }))
    ;(publie?.sons?.amis || []).forEach((s) => l.push({ lien: '/audios/' + s.id + '/', titre: 'Audios (podcast ami) : ' + (s.titre || s.id) }))
    ;(listes?.articles || []).forEach((a) => l.push({ lien: '/actualites/' + a.slug + '/', titre: 'Article : ' + a.titre }))
    return l
  }, [listes, publie])
  const q = normaliser(valeur)
  const proposes = choix.filter((c) => !q || normaliser(c.titre).includes(q) || c.lien.includes(valeur)).slice(0, 8)
  const nom = choix.find((c) => c.lien === valeur)?.titre
  const corriger = (v) => {
    v = v.trim()
    if (/^[^\s@/]+@[^\s@]+\.[a-z]{2,}$/i.test(v)) return 'mailto:' + v
    if (/^\+?[\d .]{9,}$/.test(v)) return 'tel:' + v.replace(/[ .]/g, '')
    if (/^www\./i.test(v)) return 'https://' + v
    const site = v.match(/^https?:\/\/(?:www\.|nouveau\.)?croix-glorieuse\.org(\/.*)?$/i)
    if (site) return site[1] || '/'
    return v
  }
  return (
    <div className="relative">
      <input className="champ" value={valeur || ''} placeholder={placeholder} autoFocus={autoFocus} disabled={lectureSeule}
        onChange={(e) => { onChange(e.target.value); setOuvert(true) }} onFocus={() => setOuvert(true)} onBlur={(e) => { onChange(corriger(e.target.value)); setTimeout(() => setOuvert(false), 150) }} />
      {nom && <div className="mt-0.5 text-xs text-nuit-600/80">→ {nom}</div>}
      {valeur && /^\/[^/]/.test(valeur) && !nom && !ADRESSES_FIXES.includes(valeur) && !/^\/(images|fichiers|audios)\//.test(valeur) && <div className="mt-0.5 text-xs text-red-700">Cette page n'existe pas sur le site.</div>}
      {ouvert && !lectureSeule && proposes.length > 0 && (
        <div className="absolute left-0 right-0 z-30 mt-1 max-h-64 overflow-auto rounded-lg border border-nuit-100 bg-white py-1 shadow-lg">
          {proposes.map((c) => <button key={c.lien} type="button" onMouseDown={(e) => { e.preventDefault(); onChange(c.lien); setOuvert(false) }} className="flex w-full items-baseline justify-between gap-3 px-3 py-1.5 text-left text-sm hover:bg-nuit-50"><span className="truncate">{c.titre}</span><span className="shrink-0 text-xs text-nuit-600/60">{c.lien}</span></button>)}
        </div>
      )}
    </div>
  )
}

/** Champ texte simple avec étiquette. */
export function Champ({ etiquette, valeur, onChange, aide, multiligne, lectureSeule, ...rest }) {
  const C = multiligne ? 'textarea' : 'input'
  return <label className="block"><span className="etiquette">{etiquette}</span>
    <C className="champ" rows={multiligne ? 3 : undefined} value={valeur ?? ''} disabled={lectureSeule} onChange={(e) => onChange(e.target.value)} lang="fr" spellCheck {...rest} />
    {aide && <span className="mt-0.5 block text-xs text-nuit-600/70">{aide}</span>}</label>
}

/** Liste d'éléments : ajouter, monter, descendre, supprimer. */
export function Liste({ elements, onChange, nouveau, rendu, ajouter = 'Ajouter', lectureSeule, horizontal, max }) {
  const l = elements || []
  const maj = (i, v) => onChange(l.map((x, j) => (j === i ? v : x)))
  const bouger = (i, d) => { const n = l.slice(); const [x] = n.splice(i, 1); n.splice(i + d, 0, x); onChange(n) }
  return (
    <div className="space-y-2">
      <div className={horizontal ? 'grid gap-2 sm:grid-cols-2' : 'space-y-2'}>
        {l.map((x, i) => (
          <div key={i} className="relative rounded-lg border border-nuit-100/80 bg-nuit-50/30 p-2.5 pr-9">
            {rendu(x, (v) => maj(i, v), i)}
            {!lectureSeule && <div className="absolute right-1 top-1 flex flex-col">
              <button type="button" className="btn-icone p-1" title="Monter" disabled={i === 0} onClick={() => bouger(i, -1)}><ArrowUp className="h-3.5 w-3.5" /></button>
              <button type="button" className="btn-icone p-1" title="Descendre" disabled={i === l.length - 1} onClick={() => bouger(i, 1)}><ArrowDown className="h-3.5 w-3.5" /></button>
              <button type="button" className="btn-icone p-1 text-red-700" title="Retirer" onClick={() => onChange(l.filter((_, j) => j !== i))}><Trash2 className="h-3.5 w-3.5" /></button>
            </div>}
          </div>
        ))}
      </div>
      {!lectureSeule && !(max && l.length >= max) && <button type="button" className="btn-clair w-full border-dashed" onClick={() => onChange([...l, nouveau()])}><Plus className="h-4 w-4" />{ajouter}</button>}
    </div>
  )
}

/** Date et heure (ou date seule) au format ISO local. */
export function ChampDate({ etiquette, valeur, onChange, heure = true, lectureSeule, aide }) {
  const local = valeur ? (heure ? new Date(valeur).toLocaleString('sv-SE').slice(0, 16).replace(' ', 'T') : String(valeur).slice(0, 10)) : ''
  return <label className="block"><span className="etiquette">{etiquette}</span>
    <div className="flex gap-1"><input type={heure ? 'datetime-local' : 'date'} className="champ" value={local} disabled={lectureSeule}
      onChange={(e) => onChange(e.target.value ? (heure ? new Date(e.target.value).toISOString() : e.target.value) : '')} />
      {valeur && !lectureSeule && <button type="button" className="btn-icone" title="Effacer" onClick={() => onChange('')}><X className="h-4 w-4" /></button>}</div>
    {aide && <span className="mt-0.5 block text-xs text-nuit-600/70">{aide}</span>}</label>
}

/** Photo : vignette + choisir / changer / retirer + texte alternatif. */
export function ChampImage({ src, alt, onChange, avecAlt = true, lectureSeule, etiquette = 'Photo' }) {
  const { publie, valeur } = useSite()
  const [choix, setChoix] = useState(false)
  const photos = valeur('phototheque') || {}
  const altPhototheque = photos[src]?.alt
  return (
    <div>
      <span className="etiquette">{etiquette}</span>
      <div className="flex items-start gap-3">
        <button type="button" disabled={lectureSeule} onClick={() => setChoix(true)} className="flex h-20 w-28 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-dashed border-nuit-200 bg-nuit-50 text-nuit-600/60 hover:border-or">
          {src ? <img src={urlImage(src, publie)} alt="" className="h-full w-full object-cover" style={photos[src]?.point ? { objectPosition: `${photos[src].point[0]}% ${photos[src].point[1]}%` } : undefined} /> : <ImageIcon className="h-6 w-6" />}
        </button>
        <div className="min-w-0 flex-1 space-y-1.5">
          {!lectureSeule && <div className="flex flex-wrap gap-1.5">
            <button type="button" className="btn-clair py-1" onClick={() => setChoix(true)}>{src ? 'Changer' : 'Choisir une photo'}</button>
            {src && <button type="button" className="btn-clair py-1 text-red-700" onClick={() => onChange({ src: '', alt: '' })}>Retirer</button>}
          </div>}
          {src && avecAlt && <div>
            <input className="champ py-1.5" value={alt ?? ''} disabled={lectureSeule} placeholder={altPhototheque || 'Ce que montre la photo (pour les personnes aveugles)'} onChange={(e) => onChange({ src, alt: e.target.value })} lang="fr" spellCheck />
            {!alt && !altPhototheque && <div className="mt-0.5 text-xs text-or-700">Texte alternatif manquant.</div>}
          </div>}
        </div>
      </div>
      {choix && <Phototheque onFermer={() => setChoix(false)} onChoisir={(p) => { onChange({ src: p.src, alt: alt || '' }); setChoix(false) }} />}
    </div>
  )
}

// ─── Classement des photos ───
// Étiquettes proposées (on peut en créer d'autres : elles s'ajoutent à la liste dès qu'une photo les porte)
export const ETIQUETTES = [
  ['Lieux', ['Église Saint-Louis', 'Presbytère']],
  ['Liturgie', ['Messes', 'Fêtes et processions', 'Adoration']],
  ['Sacrements', ['Baptêmes', 'Communions', 'Confirmations', 'Mariages', 'Ordinations']],
  ['Vie paroissiale', ['Patronage', 'Catéchisme', 'Jeunes', 'Écoles', 'Pèlerinages', 'Maraudes', 'Art sacré']],
  ['Origine', ['Web (libre de droits)']],
]
const REGLES_ETIQUETTES = [[/^(bapteme|catechumen)/, 'Baptêmes'], [/^(mariage|cana)/, 'Mariages'], [/confirmation/, 'Confirmations'], [/communion/, 'Communions'], [/ordination/, 'Ordinations'],
  [/^(adoration|quarante|40-heures)/, 'Adoration'], [/^(suivre-la-messe|messe|textes|laudes|musique-sacree|service-de-messe|horaires)/, 'Messes'], [/^(procession|fete|noel|paques|careme|avent|rorate)/, 'Fêtes et processions'],
  [/^patronage/, 'Patronage'], [/^catechisme/, 'Catéchisme'], [/^(collegiens|lyceens|groupe-saint-louis|etudiants|scoutisme|misericordiae|cor-unum|camps)/, 'Jeunes'],
  [/^(ecole|ganzau)/, 'Écoles'], [/^(pelerinage|himmelsweg)/, 'Pèlerinages'], [/^maraude/, 'Maraudes'], [/^(notre-histoire|eglise|premiere-visite)/, 'Église Saint-Louis'], [/^(contact|presbytere)/, 'Presbytère'],
  [/^(chapelet|rosaire|neuvaine|lettre|misericorde|un-mois-avec|chemin-de-|les-anges|saint-joseph|audios|fleurs|couture)/, 'Art sacré']]
/** Étiquettes proposées pour une photo ajoutée depuis la page « base » (adresse de la page). */
export const proposerEtiquettes = (base) => REGLES_ETIQUETTES.filter(([r]) => r.test(base || '')).map(([, t]) => t).slice(0, 2)

/** Nom donné à une photo ajoutée depuis une page : on l'y retrouve facilement (« bapteme-3.webp »). */
export const NomPhoto = createContext(null)   // { base: 'bapteme' } : fourni par l'éditeur de la page ou de l'article
const ETIQ_SLUG = (t) => slugifier(t)
function prochainNom(base, connus) {
  const b = slugifier(base || 'photo') || 'photo'
  const re = new RegExp('^/images/' + b.replace(/[-]/g, '\\-') + '-(\\d+)\\.[a-z]+$')
  const max = Math.max(0, ...connus.map((s) => (s.match(re) || [])[1]).filter(Boolean).map(Number))
  return `${b}-${max + 1}.webp`
}

/** Envoie une photo (fichier ou blob) dans le dépôt, allégée en WebP, renommée « page-numéro » ; met à jour la photothèque et les dimensions. */
export function useEnvoiPhoto() {
  const { publie, valeur, enregistrer } = useSite()
  const ctx = useContext(NomPhoto)
  const connus = useRef([]); connus.current = [...Object.keys(publie?.images || {}), ...Object.keys(valeur('images') || {}), ...Object.keys(valeur('phototheque') || {})]
  return async (source, nomFichier, { recadrage, alt, base, etiquettes, credit } = {}) => {
    const { blob, largeur, hauteur } = await versWebp(source, { recadrage })
    const b = base || ctx?.base || 'photo'
    const nom = prochainNom(b, connus.current)
    const r = await siteApi('envoyer', { nom, base64: await blobEnBase64(blob) })
    connus.current.push(r.src)
    imagesLocales[r.src] = URL.createObjectURL(blob)
    const etiq = etiquettes || ctx?.etiquettes || proposerEtiquettes(b)
    enregistrer('images', (d) => ({ ...(d || {}), [r.src]: [largeur, hauteur] }), { titre: 'Dimensions des photos' })
    enregistrer('phototheque', (ph) => ({ ...(ph || {}), [r.src]: { alt: alt ?? altSuggere(nomFichier), le: new Date().toISOString().slice(0, 10), ...(etiq.length ? { etiquettes: etiq } : {}), ...(credit ? { credit } : {}) } }), { titre: 'Photothèque' })
    return { src: r.src, alt: alt ?? altSuggere(nomFichier) }
  }
}

/** Où chaque photo est utilisée : { src: [{ chemin, titre }] } (pages, articles, blocs, accueil, audios, menu ; brouillons compris). */
const RE_IMG = /\/images\/[A-Za-z0-9._/-]+\.(?:webp|jpe?g|png|gif|svg)/g
export function useUsagesPhotos() {
  const { listes, valeur } = useSite()
  const accueil = valeur('accueil'), sons = valeur('sons'), site = valeur('site')
  return useMemo(() => {
    const u = {}
    const noter = (x, chemin, titre) => { for (const m of new Set(JSON.stringify(x || '').match(RE_IMG) || [])) (u[m] = u[m] || []).push({ chemin, titre }) }
    for (const p of listes?.pages || []) noter(p, p.chemin, p.titre || p.slug)
    for (const a of listes?.articles || []) noter(a, a.chemin, a.titre || a.slug)
    for (const b of listes?.blocs || []) noter(b, b.chemin, (b.titre || b.slug) + ' (bloc)')
    noter(accueil, 'accueil', 'Accueil'); noter(sons, 'sons', 'Audios'); noter(site, 'site', 'Menu et réglages')
    return u
  }, [listes, accueil, sons, site])
}
const LIEN_USAGE = (c) => { const [t, s] = c.split('/'); return t === 'pages' ? '/site/page/' + s : t === 'articles' ? '/site/article/' + s : t === 'blocs' ? '/site/bloc/' + s : t === 'accueil' ? '/site/accueil' : t === 'sons' ? '/site/sons' : '/site/menu' }

/** Photothèque : toutes les photos du site, recherche, envoi, Google Drive, recadrage, point d'intérêt. */
export function Phototheque({ onFermer, onChoisir }) {
  const { publie, valeur, enregistrer } = useSite()
  const notifier = useNotif()
  const envoyerPhoto = useEnvoiPhoto()
  const ctxNom = useContext(NomPhoto)
  const usages = useUsagesPhotos()
  const [onglet, setOnglet] = useState('site')
  const [q, setQ] = useState('')
  const [etiq, setEtiq] = useState('')          // étiquette choisie ('' : toutes ; '—' : sans étiquette)
  const [libres, setLibres] = useState(false)   // seulement les photos utilisées nulle part
  const [nb, setNb] = useState(80)
  const [envoi, setEnvoi] = useState(0)
  const [aRecadrer, setARecadrer] = useState(null)   // { fichier, url, nom }
  const [point, setPoint] = useState(null)           // src dont on choisit le point d'intérêt
  const [classer, setClasser] = useState(null)       // src dont on modifie les étiquettes
  const entree = useRef(null)
  const photos = valeur('phototheque') || {}
  const dims = valeur('images') || {}
  const toutes = useMemo(() => {
    const s = new Set([...Object.keys(publie?.images || {}), ...Object.keys(dims), ...Object.keys(photos)])
    return [...s].filter((x) => /^\/images\//.test(x)).map((src) => ({ src, ...(photos[src] || {}), d: dims[src] }))
      .sort((a, b) => (b.le || '').localeCompare(a.le || '') || a.src.localeCompare(b.src, 'fr', { numeric: true }))
  }, [publie, dims, photos])
  const toutesEtiq = useMemo(() => {
    const connues = new Set(ETIQUETTES.flatMap(([, l]) => l)), autres = new Set()
    toutes.forEach((p) => (p.etiquettes || []).forEach((t) => { if (!connues.has(t)) autres.add(t) }))
    return [...ETIQUETTES.flatMap(([, l]) => l), ...[...autres].sort()]
  }, [toutes])
  const compte = useMemo(() => { const c = {}; toutes.forEach((p) => (p.etiquettes || []).forEach((t) => { c[t] = (c[t] || 0) + 1 })); return c }, [toutes])
  const filtre = normaliser(q)
  const visibles = toutes.filter((p) => (!filtre || normaliser(p.src + ' ' + (p.alt || '') + ' ' + (p.etiquettes || []).join(' ') + ' ' + (usages[p.src] || []).map((x) => x.titre).join(' ')).includes(filtre))
    && (!etiq || (etiq === '—' ? !(p.etiquettes || []).length : (p.etiquettes || []).includes(etiq)))
    && (!libres || !usages[p.src]))
  // Nom et étiquettes des photos ajoutées : la page en cours, sinon l'étiquette choisie dans la photothèque
  const reglagesEnvoi = () => ctxNom?.base ? {} : etiq && etiq !== '—' ? { base: ETIQ_SLUG(etiq), etiquettes: [etiq] } : { base: 'photo' }

  const envoyer = async (fichiers) => {
    const l = [...fichiers].filter((f) => /^image\//.test(f.type) || /\.tiff?$/i.test(f.name))
    if (!l.length) return
    if (l.length === 1) {
      setEnvoi(1)
      try { const f = await lisible(l[0]); setARecadrer({ fichier: f, url: URL.createObjectURL(f), nom: l[0].name }) }
      catch (e) { notifier('Photo illisible : ' + e.message, 'erreur') } finally { setEnvoi(0) }
      return
    }
    setEnvoi(l.length)
    try { for (const f of l) { await envoyerPhoto(await lisible(f), f.name, reglagesEnvoi()); setEnvoi((n) => n - 1) } notifier(l.length + ' photos ajoutées') }
    catch (e) { notifier(e.message, 'erreur') } finally { setEnvoi(0) }
  }
  const finirRecadrage = async (recadrage) => {
    const a = aRecadrer; setARecadrer(null); setEnvoi(1)
    const x = a.extra || {}, base = reglagesEnvoi()
    const etiq = x.etiquettes ? [...new Set([...(base.etiquettes || ctxNom?.etiquettes || proposerEtiquettes(base.base || ctxNom?.base)), ...x.etiquettes])] : undefined
    try { const r = await envoyerPhoto(a.fichier, a.nom, { recadrage, ...base, ...(x.alt ? { alt: x.alt } : {}), ...(etiq ? { etiquettes: etiq } : {}), ...(x.credit ? { credit: x.credit } : {}) }); notifier('Photo ajoutée : ' + r.src.split('/').pop()); if (onChoisir) onChoisir(r) }
    catch (e) { notifier(e.message, 'erreur') } finally { setEnvoi(0) }
  }
  const majPhoto = (src, champs) => enregistrer('phototheque', (ph) => ({ ...(ph || {}), [src]: { ...((ph || {})[src] || {}), ...champs } }), { titre: 'Photothèque' })

  return (
    <Modale titre="Photothèque" large onFermer={onFermer}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg bg-nuit-50 p-0.5 text-sm">
          {[['site', 'Photos du site'], ['drive', 'Google Drive'], ['web', 'Sur le web (libres)']].map(([k, t]) => <button key={k} type="button" onClick={() => setOnglet(k)} className={`rounded-md px-3 py-1.5 ${onglet === k ? 'bg-white font-medium shadow-sm' : 'text-nuit-600'}`}>{t}</button>)}
        </div>
        <button type="button" className="btn-or ml-auto" onClick={() => entree.current.click()} disabled={!!envoi}>{envoi ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}Envoyer depuis l'appareil</button>
        <input ref={entree} type="file" accept="image/*,.tif,.tiff" multiple hidden onChange={(e) => { envoyer(e.target.files); e.target.value = '' }} />
      </div>
      {onglet === 'site' ? <>
        <div className="relative mb-2"><Search className="absolute left-3 top-2.5 h-4 w-4 text-nuit-600/50" /><input className="champ pl-9" placeholder="Chercher une photo (nom, description, étiquette, page)…" value={q} onChange={(e) => { setQ(e.target.value); setNb(80) }} /></div>
        <div className="mb-3 flex flex-wrap gap-1.5 text-xs">
          {[['', 'Toutes', toutes.length], ...toutesEtiq.filter((t) => compte[t]).map((t) => [t, t, compte[t]]), ['—', 'Sans étiquette', toutes.filter((p) => !(p.etiquettes || []).length).length]].map(([k, t, n]) => (
            <button key={k || 'tout'} type="button" onClick={() => { setEtiq(k); setNb(80) }} className={`rounded-full border px-2.5 py-1 ${etiq === k ? 'border-bordeaux bg-bordeaux text-white' : 'border-nuit-100 bg-white hover:border-nuit-300'}`}>{t} <span className="opacity-60">{n}</span></button>))}
          <label className="ml-auto flex items-center gap-1.5 rounded-full border border-nuit-100 bg-white px-2.5 py-1"><input type="checkbox" checked={libres} onChange={(e) => setLibres(e.target.checked)} />Non utilisées</label>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4"
          onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); envoyer(e.dataTransfer.files) }}>
          {visibles.slice(0, nb).map((p) => (
            <div key={p.src} className="group overflow-hidden rounded-lg border border-nuit-100 bg-white">
              <button type="button" className="block aspect-[4/3] w-full overflow-hidden bg-nuit-50" onClick={() => onChoisir && onChoisir(p)} title={onChoisir ? 'Choisir cette photo' : ''}>
                <img src={urlImage(p.src, publie)} alt="" loading="lazy" className="h-full w-full object-cover" style={p.point ? { objectPosition: `${p.point[0]}% ${p.point[1]}%` } : undefined} />
              </button>
              <div className="space-y-1 p-1.5">
                <input className="w-full rounded border border-transparent px-1 py-0.5 text-xs hover:border-nuit-100 focus:border-or focus:outline-none" placeholder="Texte alternatif…" value={p.alt || ''} onChange={(e) => majPhoto(p.src, { alt: e.target.value })} />
                <div className="flex items-center justify-between text-[11px] text-nuit-600/60">
                  <span className="truncate">{p.src.split('/').pop()}</span>
                  <button type="button" className="flex items-center gap-0.5 rounded px-1 hover:bg-nuit-50" title="Point d'intérêt (ce qui reste visible quand la photo est coupée)" onClick={() => setPoint(p.src)}><Crosshair className="h-3 w-3" />Point</button>
                  <button type="button" className="flex items-center gap-0.5 rounded px-1 hover:bg-nuit-50" title="Étiquettes (classement)" onClick={() => setClasser(p.src)}><Tag className="h-3 w-3" />{(p.etiquettes || []).length || ''}</button>
                </div>
                {p.credit && <div className="truncate text-[10px] text-nuit-600/60" title={p.credit.auteur + ' · ' + p.credit.licence}>© {p.credit.auteur} · {p.credit.licence}</div>}
                {(p.etiquettes || []).length > 0 && <div className="flex flex-wrap gap-1">{p.etiquettes.map((t) => <span key={t} className="rounded bg-or-50 px-1 text-[10px] text-or-800">{t}</span>)}</div>}
                <div className="text-[10.5px] leading-tight text-nuit-600/70">{usages[p.src] ? <>Sur : {usages[p.src].slice(0, 3).map((x, i) => <span key={x.chemin}>{i ? ', ' : ''}<a href={'#' + LIEN_USAGE(x.chemin)} className="underline decoration-nuit-200 hover:text-bordeaux" onClick={(e) => { e.preventDefault(); onFermer?.(); window.location.hash = LIEN_USAGE(x.chemin) }}>{x.titre}</a></span>)}{usages[p.src].length > 3 ? ` +${usages[p.src].length - 3}` : ''}</> : <span className="italic">Utilisée nulle part</span>}</div>
              </div>
            </div>
          ))}
        </div>
        {visibles.length > nb && <div className="mt-3 text-center"><button type="button" className="btn-clair" onClick={() => setNb(nb + 120)}>Afficher plus ({visibles.length - nb} autres)</button></div>}
        {!visibles.length && <p className="py-8 text-center text-sm text-nuit-600/70">Aucune photo ne correspond.</p>}
        <p className="mt-3 text-xs text-nuit-600/70">Glissez des photos ici pour les ajouter. Elles sont allégées (WebP, 1600 px au plus ; les TIF sont convertis) et renommées d'après {ctxNom?.base ? <>la page (« {ctxNom.base}-1.webp », « {ctxNom.base}-2.webp »…)</> : etiq && etiq !== '—' ? <>l'étiquette choisie (« {ETIQ_SLUG(etiq)}-1.webp »…)</> : <>« photo-1.webp »… — choisissez d'abord une étiquette pour mieux les nommer</>}.</p>
      </> : onglet === 'web' ? <PhotosWeb onImporter={async (w) => {
        setEnvoi(1)
        try {
          const rep = await fetch(w.grande); if (!rep.ok) throw new Error('photo introuvable (' + rep.status + ')')
          const b = await rep.blob(), nom = w.titre || 'photo'
          setARecadrer({ fichier: b, url: URL.createObjectURL(b), nom, extra: { alt: w.titre, credit: w.credit, etiquettes: ['Web (libre de droits)'] } })
        } catch (e) { notifier('Photo non importée : ' + e.message, 'erreur') } finally { setEnvoi(0) }
      }} /> : <PhotosDrive onImporter={async (f) => {
        setEnvoi(1)
        try { const d = await siteApi('driveFichier', { id: f.id }); const x = await lisible(new File([base64EnBlob(d.base64, d.type)], d.nom, { type: d.type })); setARecadrer({ fichier: x, url: URL.createObjectURL(x), nom: d.nom }) }
        catch (e) { notifier(e.message, 'erreur') } finally { setEnvoi(0) }
      }} />}
      {aRecadrer && <Recadrage image={aRecadrer} onAnnuler={() => setARecadrer(null)} onValider={finirRecadrage} />}
      {classer && <ChoixEtiquettes src={classer} publie={publie} valeur={photos[classer]?.etiquettes || []} toutes={toutesEtiq} onFermer={() => setClasser(null)} onValider={(l) => { majPhoto(classer, { etiquettes: l }); setClasser(null) }} />}
      {point && <PointInteret src={point} publie={publie} valeurInit={photos[point]?.point} onFermer={() => setPoint(null)} onValider={(pt) => { majPhoto(point, { point: pt }); setPoint(null) }} />}
    </Modale>
  )
}

function ChoixEtiquettes({ src, publie, valeur, toutes, onFermer, onValider }) {
  const [l, setL] = useState(valeur)
  const [neuve, setNeuve] = useState('')
  const basculer = (t) => setL((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]))
  const autres = toutes.filter((t) => !ETIQUETTES.some(([, g]) => g.includes(t)))
  return (
    <Modale titre="Étiquettes de la photo" onFermer={onFermer} pied={<><button className="btn-clair" onClick={onFermer}>Annuler</button><button className="btn-principal" onClick={() => onValider(l)}><Check className="h-4 w-4" />Enregistrer</button></>}>
      <div className="flex gap-3"><img src={urlImage(src, publie)} alt="" className="h-20 w-28 shrink-0 rounded object-cover" /><p className="text-xs text-nuit-600/70">{src.split('/').pop()}<br />Une photo peut porter plusieurs étiquettes.</p></div>
      {[...ETIQUETTES, ...(autres.length ? [['Autres', autres]] : [])].map(([g, ts]) => (
        <div key={g} className="mt-3"><div className="etiquette">{g}</div><div className="flex flex-wrap gap-1.5">{ts.map((t) => (
          <button key={t} type="button" onClick={() => basculer(t)} className={`rounded-full border px-2.5 py-1 text-sm ${l.includes(t) ? 'border-bordeaux bg-bordeaux text-white' : 'border-nuit-100 bg-white hover:border-nuit-300'}`}>{l.includes(t) && <Check className="mr-1 inline h-3 w-3" />}{t}</button>))}</div></div>))}
      <div className="mt-4 flex gap-2"><input className="champ" placeholder="Nouvelle étiquette…" value={neuve} onChange={(e) => setNeuve(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && neuve.trim()) { basculer(neuve.trim()); setNeuve('') } }} /><button type="button" className="btn-clair" disabled={!neuve.trim()} onClick={() => { basculer(neuve.trim()); setNeuve('') }}><Plus className="h-4 w-4" />Ajouter</button></div>
    </Modale>
  )
}

/** Recherche de photos libres sur Wikimedia Commons (domaine public, CC0, CC BY, CC BY-SA), en français et en anglais. */
const COMMONS = 'https://commons.wikimedia.org/w/api.php'
const texteSeul = (h) => { const d = document.createElement('div'); d.innerHTML = h || ''; return (d.textContent || '').replace(/\s+/g, ' ').trim() }
const licenceOk = (m) => {
  const l = String(m.License?.value || '').toLowerCase().trim(), n = String(m.LicenseShortName?.value || '').toLowerCase().trim()
  if (l) return /^(pd|cc0)/.test(l) || /^cc-by(-sa)?(-\d[\d.]*)?$/.test(l)
  return /^(public domain|cc0( 1\.0)?|cc by(-sa)? [\d.]+)$/.test(n)
}
async function chercherCommons(q, offset = 0) {
  const u = COMMONS + '?' + new URLSearchParams({ action: 'query', format: 'json', origin: '*', generator: 'search', gsrnamespace: '6', gsrsearch: q + ' filetype:bitmap', gsrlimit: '40', gsroffset: String(offset),
    prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: '400', iiextmetadatafilter: 'License|LicenseShortName|LicenseUrl|Artist|ObjectName|ImageDescription|Credit' })
  const rep = await fetch(u)
  if (!rep.ok) throw new Error(rep.status === 429 ? 'trop de recherches d\'affilée, réessayez dans une minute' : 'Wikimedia ne répond pas (' + rep.status + ')')
  const d = await rep.json()
  if (d.error) throw new Error(/busy/.test(d.error.code) ? 'Wikimedia est très sollicité, réessayez dans un instant' : d.error.info)
  return Object.values(d.query?.pages || {}).sort((a, b) => a.index - b.index).map((p) => {
    const i = (p.imageinfo || [])[0]; if (!i || !/jpe?g|png|webp|tiff/.test(i.mime || '')) return null
    const m = i.extmetadata || {}; if (!licenceOk(m)) return null
    const titre = texteSeul(m.ObjectName?.value) || p.title.replace(/^File:|\.[a-z]+$/gi, '').replace(/_/g, ' ')
    const auteur = texteSeul(m.Artist?.value).slice(0, 80) || 'Auteur inconnu'
    const licence = (m.LicenseShortName?.value || '').replace(/^Public domain$/i, 'Domaine public')
    return { id: p.pageid, titre: titre.slice(0, 120), miniature: i.thumburl, largeur: i.width, hauteur: i.height, page: i.descriptionurl,
      grande: i.width > 2000 ? i.thumburl.replace(/\/\d+px-/, '/2000px-') : i.url,
      credit: { auteur, licence, lien: i.descriptionurl, source: 'Wikimedia Commons' } }
  }).filter(Boolean)
}
function PhotosWeb({ onImporter }) {
  const [q, setQ] = useState('')
  const [l, setL] = useState(null)
  const [charge, setCharge] = useState(false)
  const [info, setInfo] = useState('')
  const [suite, setSuite] = useState(null)   // { fr, en, offset }
  const notifier = useNotif()
  const chercher = async (plus) => {
    const fr = plus ? suite.fr : q.trim(); if (!fr) return
    setCharge(true)
    try {
      let en = plus ? suite.en : ''
      if (!plus) { try { en = (await siteApi('traduire', { texte: fr })).texte || '' } catch { en = '' } }
      const off = plus ? suite.offset : 0
      const [a, b] = await Promise.all([chercherCommons(fr, off), en && en.toLowerCase() !== fr.toLowerCase() ? chercherCommons(en, off) : Promise.resolve([])])
      const vus = new Set(plus ? (l || []).map((x) => x.id) : []), res = []
      for (let k = 0; k < Math.max(a.length, b.length); k++) [a[k], b[k]].forEach((x) => { if (x && !vus.has(x.id)) { vus.add(x.id); res.push(x) } })
      setL(plus ? [...(l || []), ...res] : res); setSuite({ fr, en, offset: off + 40 })
      setInfo(en && en.toLowerCase() !== fr.toLowerCase() ? `Recherché aussi en anglais : « ${en} »` : '')
    } catch (e) { notifier('Recherche impossible : ' + e.message, 'erreur') } finally { setCharge(false) }
  }
  return (
    <div>
      <form className="mb-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); chercher(false) }}>
        <div className="relative flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-nuit-600/50" /><input className="champ pl-9" placeholder="Ex. vitrail Vierge Marie, cathédrale de Strasbourg, cierge…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus /></div>
        <button className="btn-principal" disabled={charge || !q.trim()}>{charge ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}Chercher</button>
      </form>
      <p className="mb-3 text-xs text-nuit-600/70">Photos libres de Wikimedia Commons : domaine public, CC0, CC BY et CC BY-SA. L'auteur et la licence sont enregistrés et affichés en petit sous la photo sur le site. {info}</p>
      {l && !l.length && <p className="py-8 text-center text-sm text-nuit-600/70">Aucune photo libre trouvée. Essayez d'autres mots.</p>}
      {l && l.length > 0 && <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {l.map((x) => (
          <button key={x.id} type="button" className="overflow-hidden rounded-lg border border-nuit-100 bg-white text-left hover:border-or" onClick={() => onImporter(x)} title={x.titre + '\n© ' + x.credit.auteur + ' · ' + x.credit.licence}>
            <span className="block aspect-[4/3] w-full overflow-hidden bg-nuit-50"><img src={x.miniature} alt="" loading="lazy" className="h-full w-full object-cover" /></span>
            <span className="block px-1.5 pt-1 text-[11px] font-medium leading-tight line-clamp-2">{x.titre}</span>
            <span className="block truncate px-1.5 pb-1 text-[10px] text-nuit-600/60">{x.credit.licence} · {x.largeur}×{x.hauteur}</span>
          </button>))}
      </div>}
      {l && l.length > 0 && <div className="mt-3 text-center"><button type="button" className="btn-clair" disabled={charge} onClick={() => chercher(true)}>{charge && <Loader2 className="h-4 w-4 animate-spin" />}Plus de résultats</button></div>}
    </div>
  )
}

function PhotosDrive({ onImporter }) {
  const [q, setQ] = useState('')
  const [l, setL] = useState(null)
  const [err, setErr] = useState(null)
  const chercher = async (t) => { setL(null); setErr(null); try { setL(await siteApi('drive', { texte: t })) } catch (e) { setErr(e.message); setL([]) } }
  useEffect(() => { chercher('') }, [])
  return <>
    <form className="relative mb-3" onSubmit={(e) => { e.preventDefault(); chercher(q) }}><HardDrive className="absolute left-3 top-2.5 h-4 w-4 text-nuit-600/50" /><input className="champ pl-9" placeholder="Chercher dans le Drive de la paroisse (nom du fichier)…" value={q} onChange={(e) => setQ(e.target.value)} /></form>
    {err && <p className="text-sm text-red-700">{err}</p>}
    {!l ? <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-nuit-600" /></div>
      : <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">{l.map((f) => (
        <button key={f.id} type="button" onClick={() => onImporter(f)} className="overflow-hidden rounded-lg border border-nuit-100 bg-white text-left hover:border-or">
          <div className="aspect-square bg-nuit-50">{f.miniature && <img src={f.miniature} alt="" className="h-full w-full object-cover" />}</div>
          <div className="truncate px-1.5 py-1 text-[11px]">{f.nom}</div>
        </button>))}
        {!l.length && !err && <p className="col-span-full py-8 text-center text-sm text-nuit-600/70">Aucune photo trouvée.</p>}
      </div>}
  </>
}

const FORMATS = [['libre', 'Libre', null], ['16:9', 'Paysage 16:9', 16 / 9], ['4:3', '4:3', 4 / 3], ['1:1', 'Carré', 1], ['3:4', 'Portrait 3:4', 3 / 4]]
/** Recadrage avant l'envoi : format, cadre qu'on déplace et redimensionne. */
function Recadrage({ image, onAnnuler, onValider }) {
  const [nat, setNat] = useState(null)
  const [format, setFormat] = useState('libre')
  const [cadre, setCadre] = useState({ x: 0, y: 0, l: 1, h: 1 })   // en fractions de l'image
  const boite = useRef(null), geste = useRef(null)
  useEffect(() => { const i = new window.Image(); i.onload = () => setNat({ l: i.naturalWidth, h: i.naturalHeight }); i.src = image.url }, [image])
  const appliquerFormat = (f) => {
    setFormat(f); const r = FORMATS.find((x) => x[0] === f)[2]
    if (!r || !nat) { setCadre({ x: 0, y: 0, l: 1, h: 1 }); return }
    const ri = nat.l / nat.h
    const c = r > ri ? { l: 1, h: ri / r } : { l: r / ri, h: 1 }
    setCadre({ x: (1 - c.l) / 2, y: (1 - c.h) / 2, ...c })
  }
  const bas = (e, mode) => {
    e.preventDefault(); e.stopPropagation()
    const b = boite.current.getBoundingClientRect()
    geste.current = { mode, x0: e.clientX, y0: e.clientY, c0: cadre, b }
    window.addEventListener('pointermove', bouge); window.addEventListener('pointerup', fin, { once: true })
  }
  const bouge = (e) => {
    const g = geste.current; if (!g) return
    const dx = (e.clientX - g.x0) / g.b.width, dy = (e.clientY - g.y0) / g.b.height, c = { ...g.c0 }
    const r = FORMATS.find((x) => x[0] === format)[2], ri = nat ? nat.l / nat.h : 1
    if (g.mode === 'deplacer') { c.x = Math.min(1 - c.l, Math.max(0, g.c0.x + dx)); c.y = Math.min(1 - c.h, Math.max(0, g.c0.y + dy)) }
    else {
      c.l = Math.max(0.08, Math.min(1 - c.x, g.c0.l + dx)); c.h = r ? c.l * ri / r : Math.max(0.08, Math.min(1 - c.y, g.c0.h + dy))
      if (c.y + c.h > 1) { c.h = 1 - c.y; if (r) c.l = c.h * r / ri }
    }
    setCadre(c)
  }
  const fin = () => { geste.current = null; window.removeEventListener('pointermove', bouge) }
  const valider = () => {
    if (!nat) return
    const plein = cadre.x === 0 && cadre.y === 0 && cadre.l === 1 && cadre.h === 1
    onValider(plein ? null : { x: Math.round(cadre.x * nat.l), y: Math.round(cadre.y * nat.h), l: Math.round(cadre.l * nat.l), h: Math.round(cadre.h * nat.h) })
  }
  return (
    <Modale titre="Recadrer la photo" large onFermer={onAnnuler} pied={<><button className="btn-clair" onClick={onAnnuler}>Annuler</button><button className="btn-principal" onClick={valider}><Check className="h-4 w-4" />Ajouter la photo</button></>}>
      <div className="mb-3 flex flex-wrap gap-1.5">{FORMATS.map(([k, t]) => <button key={k} type="button" onClick={() => appliquerFormat(k)} className={`rounded-full border px-3 py-1 text-xs ${format === k ? 'border-nuit bg-nuit text-white' : 'border-nuit-100'}`}><Crop className="mr-1 inline h-3 w-3" />{t}</button>)}</div>
      <div ref={boite} className="relative mx-auto w-fit max-w-full touch-none select-none">
        <img src={image.url} alt="" className="block max-h-[60vh] max-w-full" draggable={false} />
        <div className="absolute inset-0 bg-black/45" style={{ clipPath: `polygon(0 0,100% 0,100% 100%,0 100%,0 0,${cadre.x * 100}% ${cadre.y * 100}%,${cadre.x * 100}% ${(cadre.y + cadre.h) * 100}%,${(cadre.x + cadre.l) * 100}% ${(cadre.y + cadre.h) * 100}%,${(cadre.x + cadre.l) * 100}% ${cadre.y * 100}%,${cadre.x * 100}% ${cadre.y * 100}%)` }} />
        <div onPointerDown={(e) => bas(e, 'deplacer')} className="absolute cursor-move border-2 border-white shadow" style={{ left: cadre.x * 100 + '%', top: cadre.y * 100 + '%', width: cadre.l * 100 + '%', height: cadre.h * 100 + '%' }}>
          <div onPointerDown={(e) => bas(e, 'taille')} className="absolute -bottom-2 -right-2 h-5 w-5 cursor-nwse-resize rounded-full border-2 border-white bg-or shadow" />
        </div>
      </div>
      <p className="mt-2 text-center text-xs text-nuit-600/70">Déplacez le cadre ; tirez le rond pour l'agrandir. « Libre » sans toucher au cadre garde la photo entière.</p>
    </Modale>
  )
}

/** Point d'intérêt : un clic sur la photo marque ce qui doit rester visible quand elle est coupée. */
function PointInteret({ src, publie, valeurInit, onFermer, onValider }) {
  const [pt, setPt] = useState(valeurInit || [50, 50])
  const clic = (e) => { const r = e.currentTarget.getBoundingClientRect(); setPt([Math.round((e.clientX - r.left) / r.width * 100), Math.round((e.clientY - r.top) / r.height * 100)]) }
  const u = urlImage(src, publie)
  return (
    <Modale titre="Point d'intérêt" large onFermer={onFermer} pied={<><button className="btn-clair" onClick={onFermer}>Annuler</button><button className="btn-principal" onClick={() => onValider(pt)}>Enregistrer</button></>}>
      <p className="mb-2 text-sm text-nuit-600">Touchez ce qui doit rester visible (un visage, l'autel…) quand la photo est coupée sur une carte ou un bandeau.</p>
      <div className="relative mx-auto w-fit max-w-full cursor-crosshair" onClick={clic}>
        <img src={u} alt="" className="block max-h-[50vh] max-w-full" />
        <span className="pointer-events-none absolute h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-or/70 shadow" style={{ left: pt[0] + '%', top: pt[1] + '%' }} />
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">{[16 / 9, 1, 3 / 4].map((r) => <div key={r} className="overflow-hidden rounded-lg border border-nuit-100" style={{ aspectRatio: r }}><img src={u} alt="" className="h-full w-full object-cover" style={{ objectPosition: `${pt[0]}% ${pt[1]}%` }} /></div>)}</div>
    </Modale>
  )
}
