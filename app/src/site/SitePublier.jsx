// Publier : les modifications pas encore publiées, à cocher ; contrôles (liens cassés, photos sans texte
// alternatif) ; publication en un envoi ; suivi de la reconstruction du site.
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, Loader2, Send, RotateCcw, ImageOff, Link2Off, ExternalLink } from 'lucide-react'
import { EnTete, Vide, dateRelative, useConfirmer, useNotif } from '../ui.jsx'
import { useSite } from './contexte.jsx'
import { ADRESSES_FIXES, LIBELLES_SPECIAUX, SITE_URL, adresseDe, etatPublication, liensDe, photosDe, siteApi } from './donnees.js'
import { BandeauPublication } from './SiteTuile.jsx'

const vers = (c) => { const [t, s] = c.split('/'); return t === 'pages' ? '/site/page/' + s : t === 'articles' ? '/site/article/' + s : t === 'blocs' ? '/site/bloc/' + s : t === 'site' ? '/site/menu' : t === 'accueil' ? '/site/accueil' : t === 'sons' ? '/site/sons' : t === 'phototheque' || t === 'images' ? '/site/photos' : '/site' }
const genreDe = (c) => ({ pages: 'Page', articles: 'Article', blocs: 'Bloc réutilisable', corbeille: 'Corbeille' }[c.split('/')[0]] || '')

export default function SitePublier() {
  const { etat, brouillons, valeur, listes, publier, abandonner, publication } = useSite()
  const notifier = useNotif()
  const confirmer = useConfirmer()
  const [params] = useSearchParams()
  const chemins = Object.keys(etat.brouillons || {}).sort((a, b) => (etat.brouillons[b].le || '').localeCompare(etat.brouillons[a].le || ''))
  const demande = params.get('c')
  const [coches, setCoches] = useState(() => new Set(demande && chemins.includes(demande) ? [demande, ...(etat.brouillons[demande].lies || []).filter((l) => chemins.includes(l)), 'images', 'phototheque'].filter((c) => chemins.includes(c)) : chemins))
  const [controles, setControles] = useState(null)
  const [encours, setEncours] = useState(false)

  const basculer = (c) => setCoches((s) => {
    const n = new Set(s)
    if (n.has(c)) { n.delete(c); chemins.forEach((x) => { if ((etat.brouillons[x].lies || []).includes(c)) n.delete(x) }) }
    else { n.add(c); (etat.brouillons[c].lies || []).forEach((l) => { if (chemins.includes(l)) n.add(l) }) }
    return n
  })

  // Contrôles : liens internes vers des pages absentes, photos sans texte alternatif, liens externes injoignables
  const verifier = async () => {
    const pagesOk = new Set([...listes.pages.filter((p) => !etatPublication(p)).map((p) => '/' + p.slug + '/'), ...listes.articles.map((a) => '/actualites/' + a.slug + '/'), ...ADRESSES_FIXES, ...((valeur('sons') || {}).series || []).map((s) => '/audios/' + s.id + '/'), ...((valeur('sons') || {}).amis || []).map((s) => '/audios/' + s.id + '/')])
    const photos = valeur('phototheque') || {}
    const r = { internes: [], alt: [], externes: [] }, ext = new Map()
    ;[...coches].forEach((c) => {
      const v = brouillons[c]; if (!v || !/^(pages|articles|blocs|accueil)/.test(c)) return
      liensDe(v).forEach((l) => {
        if (/^\/(images|fichiers)\//.test(l) || /^(mailto|tel):|^#/.test(l)) return
        if (/^\//.test(l)) { const a = l.split(/[?#]/)[0]; if (!pagesOk.has(a.endsWith('/') ? a : a + '/')) r.internes.push({ c, l }) }
        else if (/^https?:/.test(l)) { if (!ext.has(l)) ext.set(l, []); ext.get(l).push(c) }
      })
      photosDe(v).forEach((p) => { if (!p.alt && !photos[p.src]?.alt) r.alt.push({ c, src: p.src }) })
    })
    setControles({ ...r, attente: true })
    try {
      const codes = ext.size ? await siteApi('liens', { urls: [...ext.keys()] }) : {}
      Object.entries(codes).forEach(([u, code]) => { if (!code || code >= 400) ext.get(u).forEach((c) => r.externes.push({ c, l: u, code })) })
    } catch { /* vérification externe impossible : ignorée */ }
    setControles({ ...r, attente: false })
    return r
  }
  const lancer = async () => {
    const r = controles && !controles.attente ? controles : await verifier()
    const n = r.internes.length + r.externes.length
    if (n && !(await confirmer({ titre: 'Publier malgré ' + n + ' lien(s) cassé(s) ?', texte: 'Des liens mènent à des pages absentes ou injoignables. Vous pouvez les corriger avant de publier.', bouton: 'Publier quand même' }))) return
    setEncours(true)
    try { await publier([...coches]); notifier('Publication envoyée : le site se met à jour (environ 1 minute)'); setControles(null) }
    catch (e) { notifier(e.message, 'erreur') } finally { setEncours(false) }
  }
  const titre = (c) => etat.brouillons[c]?.titre || LIBELLES_SPECIAUX[c] || c
  const nom = (c) => titre(c)

  return (
    <div className="max-w-3xl">
      <EnTete titre="Publier" sousTitre="Cochez ce qui doit partir sur le site. Le reste reste en brouillon." />
      {publication && <BandeauPublication />}
      {!chemins.length ? <Vide icone={CheckCircle2} texte="Tout est publié : aucune modification en attente." /> : <>
        <div className="carte divide-y divide-nuit-100/70">
          <label className="flex items-center gap-3 px-3 py-2 text-sm text-nuit-600"><input type="checkbox" checked={coches.size === chemins.length} onChange={(e) => setCoches(new Set(e.target.checked ? chemins : []))} />Tout cocher</label>
          {chemins.map((c) => {
            const b = etat.brouillons[c], suppr = brouillons[c] === null, adr = adresseDe(c)
            return <div key={c} className="flex items-center gap-3 px-3 py-2.5">
              <input type="checkbox" checked={coches.has(c)} onChange={() => basculer(c)} />
              <Link to={vers(c)} className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{suppr && <span className="mr-1 rounded bg-red-50 px-1.5 text-[11px] text-red-700">retrait</span>}{nom(c)}</div>
                <div className="truncate text-xs text-nuit-600/80">{genreDe(c)}{genreDe(c) && ' · '}{b.par_nom === 'moi' ? 'vous' : b.par_nom}, {dateRelative(b.le)}{(b.lies || []).length ? ' · publié avec : ' + b.lies.map(nom).join(', ') : ''}</div>
              </Link>
              {adr && !suppr && <a href={SITE_URL + adr} target="_blank" rel="noopener" className="btn-icone" title="Version en ligne"><ExternalLink className="h-4 w-4" /></a>}
              <button className="btn-icone" title="Abandonner cette modification" onClick={async () => { if (await confirmer({ titre: 'Abandonner « ' + nom(c) + ' » ?', texte: 'La version publiée est rétablie pour tout le monde.', bouton: 'Abandonner', danger: true })) { await abandonner(c); setCoches((s) => { const n = new Set(s); n.delete(c); return n }) } }}><RotateCcw className="h-4 w-4" /></button>
            </div>
          })}
        </div>
        {controles && <div className="carte mt-4 space-y-2 p-3 text-sm">
          <div className="flex items-center gap-2 font-medium">{controles.attente ? <Loader2 className="h-4 w-4 animate-spin" /> : (controles.internes.length + controles.externes.length + controles.alt.length) ? <AlertTriangle className="h-4 w-4 text-or-700" /> : <CheckCircle2 className="h-4 w-4 text-emerald-600" />}Contrôles{controles.attente ? ' en cours…' : ''}</div>
          {!controles.attente && !(controles.internes.length + controles.externes.length + controles.alt.length) && <p className="text-nuit-600">Aucun problème trouvé.</p>}
          {[...controles.internes, ...controles.externes].map((x, i) => <Link key={i} to={vers(x.c)} className="flex items-start gap-2 text-red-800 hover:underline"><Link2Off className="mt-0.5 h-4 w-4 shrink-0" /><span><strong>{nom(x.c)}</strong> : lien cassé vers {x.l}{x.code ? ` (erreur ${x.code})` : ''}</span></Link>)}
          {controles.alt.map((x, i) => <Link key={'a' + i} to={vers(x.c)} className="flex items-start gap-2 text-or-800 hover:underline"><ImageOff className="mt-0.5 h-4 w-4 shrink-0" /><span><strong>{nom(x.c)}</strong> : photo sans texte alternatif ({x.src.split('/').pop()}) — conseillé, pas obligatoire</span></Link>)}
        </div>}
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button className="btn-clair" onClick={verifier} disabled={!coches.size}>Vérifier</button>
          <button className="btn-or" onClick={lancer} disabled={!coches.size || encours}>{encours ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}Publier {coches.size} élément{coches.size > 1 ? 's' : ''}</button>
        </div>
      </>}
    </div>
  )
}
