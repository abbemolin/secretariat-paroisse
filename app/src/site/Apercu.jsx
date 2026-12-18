// Aperçu : la page rendue avec le vrai gabarit du site (rendu.mjs, publié par le site), avec les brouillons.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Loader2, Monitor, Smartphone, ExternalLink } from 'lucide-react'
import { useSite } from './contexte.jsx'
import { SITE_URL, chargerRendu, etatPublication, adresseDe } from './donnees.js'
import { imagesLocales, urlImage } from './Champs.jsx'

/** Contexte de rendu (comme le constructeur du site), avec les brouillons. */
export function useCtxRendu() {
  const { publie, valeur, listes } = useSite()
  return useMemo(() => {
    if (!publie || !listes) return null
    const site = JSON.parse(JSON.stringify(valeur('site') || publie.site)), accueil = valeur('accueil') || {}
    if (accueil.bandeau) site.bandeau = accueil.bandeau
    const visibles = Object.fromEntries(listes.pages.filter((p) => !etatPublication(p)).map((p) => [p.slug, p]))
    const toutes = Object.fromEntries(listes.pages.map((p) => [p.slug, p]))
    for (const r of site.menu) for (const g of r.groupes) g.liens = g.liens.filter((l) => { const s = l.lien.replace(/^\/|\/$/g, ''); return !toutes[s] || visibles[s] })
    const articles = listes.articles.filter((a) => !etatPublication(a)).sort((a, b) => (b.epingle ? 1 : 0) - (a.epingle ? 1 : 0) || String(b.date).localeCompare(String(a.date)))
    return { site, accueil, dims: valeur('images') || {}, photos: valeur('phototheque') || {}, pages: visibles, articles, reutilisables: Object.fromEntries(listes.blocs.map((b) => [b.slug, b])), sons: valeur('sons') || { series: [] } }
  }, [publie, valeur, listes])
}

/** genre : 'page' | 'article' | 'accueil' | 'blocs' (un bloc réutilisable seul). */
export default function Apercu({ genre, contenu, slug, className = '' }) {
  const { publie } = useSite()
  const ctx = useCtxRendu()
  const [R, setR] = useState(null)
  const [erreur, setErreur] = useState(null)
  const [largeur, setLargeur] = useState(() => (typeof window !== 'undefined' && window.innerWidth < 1100 ? 'tel' : 'ordi'))
  const [html, setHtml] = useState('')
  const cadre = useRef(null), defil = useRef(0), zone = useRef(null)
  const [taille, setTaille] = useState({ l: 800, h: 600 })
  useEffect(() => {
    if (!zone.current) return
    const o = new ResizeObserver(([e]) => setTaille({ l: e.contentRect.width, h: e.contentRect.height }))
    o.observe(zone.current); return () => o.disconnect()
  }, [])
  const echelle = Math.min(1, taille.l / 1280)
  useEffect(() => { chargerRendu().then(setR).catch((e) => setErreur(e)) }, [])

  useEffect(() => {
    if (!R || !ctx || contenu === undefined) return
    const t = setTimeout(() => {
      try {
        const c = { ...ctx }
        R.preparer(c)
        let h
        if (genre === 'accueil') { c.accueil = contenu; c.chemin = '/'; if (contenu.bandeau) c.site = { ...c.site, bandeau: contenu.bandeau }; h = R.pageAccueil(c) }
        else if (genre === 'article') { c.chemin = '/actualites/' + slug + '/'; h = R.pageArticle({ slug, date: new Date().toISOString().slice(0, 10), ...contenu }, c) }
        else if (genre === 'audios') { c.chemin = '/audios/'; c.sons = { ...contenu, amisCharges: (publie?.sons?.amisCharges || []).filter((x) => (contenu.amis || []).some((a) => a.id === x.id && !a.masque)) }; h = R.pageAudios ? R.pageAudios(c) : '<p>Le site n\'a pas encore la page Audios.</p>' }
        else if (genre === 'blocs') { c.chemin = '/apercu/'; h = R.pageSimple({ titre: contenu.titre || 'Bloc réutilisable', rubrique: '', corps: R.blocs(contenu.blocs, c) }, c) }
        else { c.chemin = '/' + slug + '/'; h = contenu.modele === 'suivre-la-messe' ? R.pageSuivreMesse(contenu, c) : R.pageStandard(contenu, c) }
        // Adresses : le site pour les styles et scripts, le dépôt pour les photos pas encore publiées ; liens inactifs
        h = h.replace('<head>', `<head><base href="${SITE_URL}/">`)
          .replace(/(src|href)="(\/(?:images|fichiers)\/[^"]+)"/g, (m, a, src) => `${a}="${publie.images?.[src] && !imagesLocales[src] ? SITE_URL + src : urlImage(src, publie)}"`)
          .replace('</body>', `<script>document.addEventListener('click',function(e){var a=e.target.closest('a');if(a&&!a.closest('[data-galerie]')){e.preventDefault();}},true);try{document.querySelectorAll('[data-popup]').forEach(function(p){localStorage.removeItem('popup-vu-'+p.dataset.popup)})}catch(e){}</script></body>`)
        setHtml(h); setErreur(null)
      } catch (e) { setErreur(e) }
    }, 250)
    return () => clearTimeout(t)
  }, [R, ctx, contenu, genre, slug, publie])

  const charge = () => { try { cadre.current.contentWindow.scrollTo(0, defil.current) } catch { /* ignoré */ } }
  const avant = () => { try { defil.current = cadre.current.contentWindow.scrollY } catch { /* ignoré */ } }
  useEffect(() => { avant() }, [html])
  const adresse = genre === 'audios' ? '/audios/' : genre === 'accueil' ? '/' : genre === 'article' ? '/actualites/' + slug + '/' : genre === 'page' ? adresseDe('pages/' + slug) : null

  return (
    <div className={`flex h-full min-w-0 flex-col ${className}`}>
      <div className="flex items-center gap-2 border-b border-nuit-100/70 bg-white px-3 py-1.5 text-xs text-nuit-600">
        <span className="font-semibold uppercase tracking-wide">Aperçu</span>
        <div className="ml-auto flex rounded-lg bg-nuit-50 p-0.5">
          <button type="button" onClick={() => setLargeur('tel')} className={`flex items-center gap-1 rounded-md px-2 py-1 ${largeur === 'tel' ? 'bg-white shadow-sm' : ''}`}><Smartphone className="h-3.5 w-3.5" />Téléphone</button>
          <button type="button" onClick={() => setLargeur('ordi')} className={`flex items-center gap-1 rounded-md px-2 py-1 ${largeur === 'ordi' ? 'bg-white shadow-sm' : ''}`}><Monitor className="h-3.5 w-3.5" />Ordinateur</button>
        </div>
        {adresse && <a href={SITE_URL + adresse} target="_blank" rel="noopener" className="flex items-center gap-1 rounded px-1.5 py-1 hover:bg-nuit-50" title="Voir la page publiée"><ExternalLink className="h-3.5 w-3.5" /><span className="hidden xl:inline">En ligne</span></a>}
      </div>
      <div ref={zone} className="relative flex-1 overflow-hidden bg-nuit-50/60">
        {erreur && <div className="m-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">L'aperçu ne s'affiche pas : {erreur.message}</div>}
        {!html && !erreur && <div className="flex h-full items-center justify-center text-sm text-nuit-600"><Loader2 className="mr-2 h-4 w-4 animate-spin" />Préparation de l'aperçu…</div>}
        {html && (largeur === 'tel'
          ? <div className="mx-auto h-full max-w-[390px] py-3"><div className="h-full overflow-hidden rounded-[22px] border-[6px] border-nuit-800 bg-white shadow-xl">
            <iframe ref={cadre} title="Aperçu de la page" srcDoc={html} onLoad={charge} className="h-full w-full border-0" /></div></div>
          : <iframe ref={cadre} title="Aperçu de la page" srcDoc={html} onLoad={charge} className="absolute left-0 top-0 border-0 bg-white"
            style={{ width: 1280, height: taille.h / echelle, transform: `scale(${echelle})`, transformOrigin: '0 0' }} />)}
      </div>
    </div>
  )
}
