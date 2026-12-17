// Tuile « Site » : éditeur du site croix-glorieuse.org.
import { useEffect, useState } from 'react'
import { Link, Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import { FilePlus2, Search, Send, Loader2, CheckCircle2, AlertTriangle, EyeOff, Clock, Trash2, RotateCcw, Newspaper, Plus, Recycle, KeyRound, ExternalLink, Pin, Headphones } from 'lucide-react'
import { Chargement, EnTete, Erreur, Modale, Vide, dateRelative, useNotif } from '../ui.jsx'
import { FournisseurSite, useSite } from './contexte.jsx'
import { MODELES, RUBRIQUES_ARTICLES, SITE_URL, slugifier, normaliser, siteApi, LIBELLES_SPECIAUX } from './donnees.js'
import EditeurContenu from './EditeurContenu.jsx'
import { Phototheque, urlImage } from './Champs.jsx'
import SiteMenu from './SiteMenu.jsx'
import SiteAccueil from './SiteAccueil.jsx'
import SitePublier from './SitePublier.jsx'
import SiteSons from './SiteSons.jsx'

export default function SiteTuile() {
  return <FournisseurSite><Contenu /></FournisseurSite>
}

function Contenu() {
  const { publie, etat, erreur, recharger } = useSite()
  if (erreur && !publie) return <div className="space-y-3"><EnTete titre="Site" /><Erreur erreur={erreur} reessayer={() => recharger(true)} /></div>
  if (!publie || !etat) return <Chargement texte="Chargement du site…" />
  return (
    <Routes>
      <Route index element={<ListePages />} />
      <Route path="page/:slug" element={<EditeurRoute genre="page" />} />
      <Route path="articles" element={<ListeArticles />} />
      <Route path="article/:slug" element={<EditeurRoute genre="article" />} />
      <Route path="blocs" element={<ListeBlocs />} />
      <Route path="bloc/:slug" element={<EditeurRoute genre="bloc" />} />
      <Route path="menu" element={<SiteMenu />} />
      <Route path="accueil" element={<SiteAccueil />} />
      <Route path="photos" element={<PagePhotos />} />
      <Route path="sons" element={<SiteSons />} />
      <Route path="publier" element={<SitePublier />} />
      <Route path="reglages" element={<Reglages />} />
      <Route path="*" element={<Navigate to="/site" replace />} />
    </Routes>
  )
}
function EditeurRoute({ genre }) { const { slug } = useParams(); return <EditeurContenu genre={genre} slug={slug} /> }

/** Bandeau commun : brouillons à publier, publication en cours. */
export function BandeauPublication() {
  const { etat, publication } = useSite()
  const n = Object.keys(etat?.brouillons || {}).length
  return <>
    {publication && <div className={`mb-3 flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${publication.etat === 'en ligne' ? 'bg-emerald-50 text-emerald-800' : publication.etat === 'échec' ? 'bg-red-50 text-red-800' : 'bg-or-50 text-or-800'}`}>
      {publication.etat === 'en cours' ? <><Loader2 className="h-4 w-4 animate-spin" />Publication en cours : le site se reconstruit (environ 1 minute)…</> : publication.etat === 'en ligne' ? <><CheckCircle2 className="h-4 w-4" />Publié : le site est à jour. <a className="underline" href={SITE_URL} target="_blank" rel="noopener">Voir le site</a></> : <><AlertTriangle className="h-4 w-4" />La reconstruction du site a échoué. Prévenez l'administrateur.</>}
    </div>}
    {n > 0 && <Link to="/site/publier" className="mb-3 flex items-center gap-2 rounded-lg border border-or/40 bg-or-50/60 px-3 py-2 text-sm hover:bg-or-50"><Send className="h-4 w-4 text-or-700" /><span className="flex-1">{n} modification{n > 1 ? 's' : ''} pas encore publiée{n > 1 ? 's' : ''}</span><span className="font-medium text-or-700">Publier →</span></Link>}
  </>
}

const Etiquette = ({ p }) => <>
  {p._nouveau && <span className="rounded bg-emerald-50 px-1.5 text-[11px] font-medium text-emerald-700">nouvelle</span>}
  {p._modifie && !p._nouveau && <span className="rounded bg-or-50 px-1.5 text-[11px] font-medium text-or-700">modifiée</span>}
  {p._etat === 'masquée' && <span className="flex items-center gap-0.5 rounded bg-nuit-50 px-1.5 text-[11px] text-nuit-600"><EyeOff className="h-3 w-3" />masquée</span>}
  {(p._etat === 'programmée' || p._etat === 'retirée') && <span className="flex items-center gap-0.5 rounded bg-nuit-50 px-1.5 text-[11px] text-nuit-600"><Clock className="h-3 w-3" />{p._etat}</span>}
  {p.epingle && <Pin className="h-3.5 w-3.5 text-or-700" />}
</>

// Pages faites automatiquement par le site : modifiées ailleurs dans l'éditeur
const AUTOMATIQUES = {
  '/audios/': { vers: '/site/sons', texte: 'automatique · Sons' },
  '/actualites/': { vers: '/site/articles', texte: 'automatique · Actualités' },
}
function LignePage({ p, verrou, vers, auto }) {
  return <Link to={vers} className="flex items-center gap-2 px-3 py-2 hover:bg-nuit-50/70">
    <span className="min-w-0 flex-1 truncate text-sm">{p.titre || p.slug}</span>
    <span className="flex shrink-0 items-center gap-1">{auto ? <span className="rounded bg-or-50 px-1.5 text-[11px] text-or-700">{auto}</span> : <Etiquette p={p} />}{verrou && <span className="rounded bg-nuit-50 px-1.5 text-[11px] text-nuit-600">✎ {verrou.nom}</span>}</span>
  </Link>
}

function ListePages() {
  const { listes, valeur, etat } = useSite()
  const [q, setQ] = useState('')
  const [nouvelle, setNouvelle] = useState(false)
  const site = valeur('site')
  const pages = listes.pages
  const parLien = Object.fromEntries(pages.map((p) => ['/' + p.slug + '/', p]))
  const verrou = (p) => { const v = etat.verrous?.['pages/' + p.slug]; return v && v.uid !== etat.moi ? v : null }
  const f = normaliser(q)
  const garde = (p) => !f || normaliser(p.titre + ' ' + p.slug).includes(f)
  const dansMenu = new Set()
  site.menu.forEach((r) => r.groupes.forEach((g) => g.liens.forEach((l) => { if (parLien[l.lien]) dansMenu.add(l.lien) })))
  const hors = pages.filter((p) => !dansMenu.has('/' + p.slug + '/')).filter(garde)
  return (
    <div>
      <EnTete titre="Pages du site" sousTitre={<a href={SITE_URL} target="_blank" rel="noopener" className="inline-flex items-center gap-1 underline">{SITE_URL.replace('https://', '')}<ExternalLink className="h-3 w-3" /></a>}
        actions={<button className="btn-or" onClick={() => setNouvelle(true)}><FilePlus2 className="h-4 w-4" />Nouvelle page</button>} />
      <BandeauPublication />
      <div className="relative mb-4"><Search className="absolute left-3 top-2.5 h-4 w-4 text-nuit-600/50" /><input className="champ pl-9" placeholder="Chercher une page…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="grid gap-4 lg:grid-cols-2">
        {site.menu.map((r) => {
          const groupes = r.groupes.map((g) => ({ ...g, pages: g.liens.map((l) => parLien[l.lien] ? { ...parLien[l.lien], titre: l.titre } : AUTOMATIQUES[l.lien] && { slug: l.lien, titre: l.titre, _auto: AUTOMATIQUES[l.lien] }).filter(Boolean).filter(garde) })).filter((g) => g.pages.length)
          if (!groupes.length) return null
          return <section key={r.id} className="carte overflow-hidden">
            <h2 className="border-b border-nuit-100/70 bg-nuit-50/50 px-3 py-2 font-titre text-lg font-semibold">{r.titre}</h2>
            {groupes.map((g, i) => <div key={i}><div className="px-3 pt-2 text-[11px] font-semibold uppercase tracking-wider text-or-700">{g.titre}</div>{g.pages.map((p) => p._auto ? <LignePage key={p.slug} p={p} vers={p._auto.vers} auto={p._auto.texte} /> : <LignePage key={p.slug} p={p} verrou={verrou(p)} vers={'/site/page/' + p.slug} />)}</div>)}
          </section>
        })}
        {hors.length > 0 && <section className="carte overflow-hidden">
          <h2 className="border-b border-nuit-100/70 bg-nuit-50/50 px-3 py-2 font-titre text-lg font-semibold">Hors du menu</h2>
          {hors.map((p) => <LignePage key={p.slug} p={p} verrou={verrou(p)} vers={'/site/page/' + p.slug} />)}
        </section>}
      </div>
      <Corbeille />
      {nouvelle && <NouvellePage onFermer={() => setNouvelle(false)} />}
    </div>
  )
}

function NouvellePage({ onFermer }) {
  const { listes, valeur, enregistrer } = useSite()
  const nav = useNavigate()
  const site = valeur('site')
  const [titre, setTitre] = useState('')
  const [modele, setModele] = useState('vide')
  const [place, setPlace] = useState({ rub: site.menu[0].id, groupe: 0, menu: true })
  const slugBase = slugifier(titre)
  let slug = slugBase; let k = 2; while (listes.pages.some((p) => p.slug === slug)) slug = slugBase + '-' + k++
  const creer = async () => {
    const m = MODELES.find((x) => x.cle === modele)
    const lies = []
    if (place.menu) {
      await enregistrer('site', (x) => { x.menu.find((r) => r.id === place.rub).groupes[place.groupe].liens.push({ titre: titre.trim(), lien: '/' + slug + '/' }); return x }, { titre: 'Menu et réglages du site', tout_de_suite: true })
      lies.push('site')
    }
    await enregistrer('pages/' + slug, { titre: titre.trim(), rubrique: place.rub, blocs: m.blocs(titre.trim()), ancien: [] }, { titre: titre.trim(), lies, tout_de_suite: true })
    nav('/site/page/' + slug)
  }
  return (
    <Modale titre="Nouvelle page" onFermer={onFermer} pied={<><button className="btn-clair" onClick={onFermer}>Annuler</button><button className="btn-principal" disabled={!titre.trim()} onClick={creer}>Créer la page</button></>}>
      <div className="space-y-4">
        <label className="block"><span className="etiquette">Titre</span><input className="champ" autoFocus value={titre} onChange={(e) => setTitre(e.target.value)} placeholder="Pèlerinage de Pentecôte" />
          {titre && <span className="mt-0.5 block text-xs text-nuit-600/70">Adresse : /{slug}/</span>}</label>
        <div><span className="etiquette">Modèle</span><div className="grid gap-2">{MODELES.map((m) => <button key={m.cle} type="button" onClick={() => setModele(m.cle)} className={`rounded-lg border p-2.5 text-left ${modele === m.cle ? 'border-or bg-or-50/60 ring-1 ring-or' : 'border-nuit-100'}`}><div className="text-sm font-medium">{m.titre}</div><div className="text-xs text-nuit-600/80">{m.texte}</div></button>)}</div></div>
        <div className="space-y-2"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={place.menu} onChange={(e) => setPlace({ ...place, menu: e.target.checked })} />Placer dans le menu</label>
          <div className="flex flex-wrap gap-2">
            <select className="champ w-auto" value={place.rub} onChange={(e) => setPlace({ ...place, rub: e.target.value, groupe: 0 })}>{site.menu.map((r) => <option key={r.id} value={r.id}>{r.titre}</option>)}</select>
            {place.menu && <select className="champ w-auto" value={place.groupe} onChange={(e) => setPlace({ ...place, groupe: +e.target.value })}>{site.menu.find((r) => r.id === place.rub).groupes.map((g, i) => <option key={i} value={i}>{g.titre}</option>)}</select>}
          </div></div>
      </div>
    </Modale>
  )
}

function Corbeille() {
  const { listes, enregistrer, valeur } = useSite()
  const notifier = useNotif()
  const l = listes.corbeille.filter((c) => c.contenu && Date.now() - new Date(c.supprime_le) < 30 * 864e5).sort((a, b) => b.supprime_le.localeCompare(a.supprime_le))
  if (!l.length) return null
  const restaurer = async (c) => {
    const chemin = c.type + '/' + c.adresse
    if (valeur(chemin)) { notifier('Une page existe déjà à cette adresse.', 'erreur'); return }
    await enregistrer(chemin, c.contenu, { titre: c.titre, lies: ['corbeille/' + c.slug], tout_de_suite: true })
    await enregistrer('corbeille/' + c.slug, null, { titre: 'Corbeille : ' + c.titre + ' (restaurée)', lies: [chemin], tout_de_suite: true })
    notifier('Restaurée — à publier pour la remettre sur le site. Pensez à la replacer dans le menu.')
  }
  return <section className="carte mt-6 overflow-hidden">
    <h2 className="flex items-center gap-2 border-b border-nuit-100/70 px-3 py-2 font-titre text-lg font-semibold"><Trash2 className="h-4 w-4" />Corbeille <span className="text-xs font-normal text-nuit-600">(30 jours)</span></h2>
    {l.map((c) => <div key={c.slug} className="flex items-center gap-2 px-3 py-2 text-sm"><span className="flex-1 truncate">{c.titre} <span className="text-xs text-nuit-600/70">· {c.type === 'articles' ? 'article' : c.type === 'blocs' ? 'bloc' : 'page'} · supprimé {dateRelative(c.supprime_le)}</span></span><button className="btn-clair py-1" onClick={() => restaurer(c)}><RotateCcw className="h-4 w-4" />Restaurer</button></div>)}
  </section>
}

function ListeArticles() {
  const { listes, enregistrer, etat } = useSite()
  const nav = useNavigate()
  const [rub, setRub] = useState('')
  const l = listes.articles.filter((a) => !rub || a.rubrique === rub).sort((a, b) => (b.epingle ? 1 : 0) - (a.epingle ? 1 : 0) || String(b.date).localeCompare(String(a.date)))
  const creer = async () => {
    let slug = 'nouvel-article', k = 2; while (listes.articles.some((a) => a.slug === slug)) slug = 'nouvel-article-' + k++
    await enregistrer('articles/' + slug, { titre: '', date: new Date().toISOString().slice(0, 10), rubrique: 'Vie de la paroisse', image: '', extrait: '', blocs: [{ type: 'texte', html: '<p></p>' }] }, { titre: 'Nouvel article', tout_de_suite: true })
    nav('/site/article/' + slug)
  }
  return <div>
    <EnTete titre="Actualités" sousTitre="Articles de la paroisse (distincts des annonces du secrétariat)" actions={<button className="btn-or" onClick={creer}><Plus className="h-4 w-4" />Nouvel article</button>} />
    <BandeauPublication />
    <div className="mb-3 flex flex-wrap gap-1.5">{['', ...RUBRIQUES_ARTICLES].map((r) => <button key={r} onClick={() => setRub(r)} className={`rounded-full border px-3 py-1 text-sm ${rub === r ? 'border-nuit bg-nuit text-white' : 'border-nuit-100 bg-white'}`}>{r || 'Tous'}</button>)}</div>
    {!l.length ? <Vide icone={Newspaper} texte="Aucun article." /> : <div className="carte divide-y divide-nuit-100/70">
      {l.map((a) => { const v = etat.verrous?.['articles/' + a.slug]; return <Link key={a.slug} to={'/site/article/' + a.slug} className="flex items-center gap-3 p-2.5 hover:bg-nuit-50/70">
        <div className="h-12 w-16 shrink-0 overflow-hidden rounded bg-nuit-50">{a.image && <img src={urlImage(a.image)} alt="" className="h-full w-full object-cover" />}</div>
        <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium">{a.titre || 'Sans titre'}</div><div className="text-xs text-nuit-600/80">{a.date && new Date(a.date + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })} · {a.rubrique}</div></div>
        <span className="flex shrink-0 items-center gap-1"><Etiquette p={a} />{v && v.uid !== etat.moi && <span className="rounded bg-nuit-50 px-1.5 text-[11px] text-nuit-600">✎ {v.nom}</span>}</span>
      </Link> })}
    </div>}
  </div>
}

function ListeBlocs() {
  const { listes, enregistrer } = useSite()
  const nav = useNavigate()
  const creer = async () => {
    let slug = 'bloc', k = 2; while (listes.blocs.some((a) => a.slug === slug)) slug = 'bloc-' + k++
    await enregistrer('blocs/' + slug, { titre: 'Nouveau bloc', blocs: [{ type: 'texte', html: '<p></p>' }] }, { titre: 'Bloc réutilisable', tout_de_suite: true })
    nav('/site/bloc/' + slug)
  }
  const usages = (ref) => [...listes.pages, ...listes.articles].filter((p) => JSON.stringify(p.blocs || []).includes('"ref":"' + ref + '"')).length
  return <div>
    <EnTete titre="Blocs réutilisables" sousTitre="Modifiés une fois, mis à jour sur toutes les pages qui les utilisent" actions={<button className="btn-or" onClick={creer}><Plus className="h-4 w-4" />Nouveau bloc</button>} />
    <BandeauPublication />
    {!listes.blocs.length ? <Vide icone={Recycle} texte="Aucun bloc réutilisable. Dans une page, le bouton ♻ d'un bloc le transforme en bloc réutilisable." />
      : <div className="carte divide-y divide-nuit-100/70">{listes.blocs.map((b) => <Link key={b.slug} to={'/site/bloc/' + b.slug} className="flex items-center gap-2 px-3 py-2.5 hover:bg-nuit-50/70"><Recycle className="h-4 w-4 text-or-700" /><span className="flex-1 text-sm">{b.titre || b.slug}</span><span className="text-xs text-nuit-600/70">{usages(b.slug)} page(s)</span><Etiquette p={b} /></Link>)}</div>}
  </div>
}

function PagePhotos() {
  const nav = useNavigate()
  return <Phototheque onFermer={() => nav('/site')} />
}

function Reglages() {
  const notifier = useNotif()
  const [r, setR] = useState(null)
  const [cle, setCle] = useState('')
  const [test, setTest] = useState('')
  const [sonsUrl, setSonsUrl] = useState(null)
  useEffect(() => { siteApi('reglages').then(setR).catch((e) => notifier(e.message, 'erreur')) }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  if (!r) return <Chargement />
  const enregistrerCle = async (effacer) => { try { setR(await siteApi('reglagesEcrire', effacer ? { cle_effacer: true } : { cle })); setCle(''); notifier('Enregistré') } catch (e) { notifier(e.message, 'erreur') } }
  return <div className="max-w-2xl">
    <EnTete titre="Réglages du site" />
    <div className="carte space-y-3 p-4">
      <h2 className="flex items-center gap-2 text-lg font-semibold"><KeyRound className="h-5 w-5 text-or-700" />Publication (GitHub)</h2>
      <p className="text-sm text-nuit-600">Le site est publié depuis le dépôt <strong>{r.depot}</strong>. {r.cle_ok ? (r.cle_propre ? 'Une clé propre au site est enregistrée.' : 'La clé de Réglages → Liturgie est utilisée : elle doit aussi donner accès à ce dépôt (droit « Contents » en écriture).') : 'Aucune clé : la publication est impossible.'}</p>
      <label className="block"><span className="etiquette">Clé GitHub propre au site (facultatif)</span><input className="champ" type="password" autoComplete="new-password" placeholder={r.cle_propre ? '•••••••• (enregistrée)' : 'github_pat_…'} value={cle} onChange={(e) => setCle(e.target.value)} /></label>
      <div className="flex flex-wrap gap-2">
        <button className="btn-principal" disabled={!cle} onClick={() => enregistrerCle(false)}>Enregistrer la clé</button>
        {r.cle_propre && <button className="btn-clair" onClick={() => enregistrerCle(true)}>Retirer la clé</button>}
        <button className="btn-clair" onClick={async () => { setTest('…'); try { setTest((await siteApi('tester')).message) } catch (e) { setTest('✗ ' + e.message) } }}>Tester</button>
      </div>
      {test && <p className="whitespace-pre-line text-sm">{test}</p>}
    </div>
    <div className="carte mt-4 space-y-3 p-4">
      <h2 className="flex items-center gap-2 text-lg font-semibold"><Headphones className="h-5 w-5 text-or-700" />Sons (podcasts, contes)</h2>
      <p className="text-sm text-nuit-600">Les fichiers MP3 vont dans le dépôt <strong>{r.sons_depot}</strong>, à part, pour ne pas alourdir le site. Une fois : créez ce dépôt sur GitHub (public, avec un README), activez GitHub Pages (Settings → Pages → Deploy from a branch → main), ajoutez-le à la clé GitHub (droit « Contents » en écriture), puis « Tester » ci-dessus.</p>
      <label className="block"><span className="etiquette">Adresse des sons</span><input className="champ" value={sonsUrl ?? r.sons_url} onChange={(e) => setSonsUrl(e.target.value)} placeholder="https://abbemolin.github.io/sons-croix-glorieuse" />
        <span className="mt-0.5 block text-xs text-nuit-600/70">À changer seulement si vous donnez au dépôt des sons un domaine propre (ex. https://sons.croix-glorieuse.org). Les épisodes déjà envoyés gardent leur adresse.</span></label>
      {sonsUrl !== null && sonsUrl !== r.sons_url && <button className="btn-principal" onClick={async () => { try { setR(await siteApi('reglagesEcrire', { sons_url: sonsUrl })); setSonsUrl(null); notifier('Enregistré') } catch (e) { notifier(e.message, 'erreur') } }}>Enregistrer l'adresse</button>}
    </div>
  </div>
}

export { LIBELLES_SPECIAUX }
