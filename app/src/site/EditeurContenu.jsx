// Éditeur d'une page, d'un article ou d'un bloc réutilisable : réglages + blocs à gauche, aperçu à droite.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Eye, LayoutList, Redo2, Send, Settings2, Trash2, Undo2, RotateCcw, Lock, Copy, ChevronDown, ChevronRight, CalendarDays, Pin, Replace } from 'lucide-react'
import { CtxAncres, ancre } from './TexteRiche.jsx'
import { Interrupteur, Modale, useConfirmer, useNotif, dateHeure } from '../ui.jsx'
import { useSite, useVerrou } from './contexte.jsx'
import { RUBRIQUES_ARTICLES, SITE_URL, etatPublication, slugifier, siteApi, texteDeHtml } from './donnees.js'
import EditeurBlocs from './EditeurBlocs.jsx'
import Apercu from './Apercu.jsx'
import { Champ, ChampDate, ChampImage, NomPhoto } from './Champs.jsx'

const copie = (x) => JSON.parse(JSON.stringify(x))

/** Historique local (annuler / rétablir) : les modifications rapprochées (moins d'1 s) comptent pour une. */
function useHistorique(initial) {
  const [doc, setDocBrut] = useState(initial)
  const pile = useRef({ passe: [], futur: [], t: 0 })
  const setDoc = useCallback((n) => {
    setDocBrut((d) => {
      const v = typeof n === 'function' ? n(d) : n
      const P = pile.current, maintenant = Date.now()
      if (maintenant - P.t > 1000) { P.passe.push(d); if (P.passe.length > 100) P.passe.shift() }
      P.futur = []; P.t = maintenant
      return v
    })
  }, [])
  const annuler = () => { const P = pile.current; if (!P.passe.length) return null; let v; setDocBrut((d) => { P.futur.push(d); v = P.passe.pop(); return v }); P.t = 0; return true }
  const retablir = () => { const P = pile.current; if (!P.futur.length) return null; setDocBrut((d) => { P.passe.push(d); return P.futur.pop() }); P.t = 0; return true }
  return { doc, setDoc, annuler, retablir, peutAnnuler: pile.current.passe.length > 0, peutRetablir: pile.current.futur.length > 0, remplacer: setDocBrut }
}

export default function EditeurContenu({ genre, slug }) {
  const type = genre === 'article' ? 'articles' : genre === 'bloc' ? 'blocs' : 'pages'
  const chemin = type + '/' + slug
  const site = useSite()
  const { valeur, enregistrer, etat, estModifie, abandonner, publie, listes } = site
  const initial = valeur(chemin)
  if (initial === undefined || initial === null) return <div className="carte p-6 text-sm">Cet élément n'existe pas (ou a été supprimé). <Link className="underline" to="/site">Retour aux pages</Link></div>
  // Photos ajoutées depuis cette page : « <adresse>-1.webp », « <adresse>-2.webp »…
  return <NomPhoto.Provider value={{ base: genre === 'bloc' ? 'bloc-' + slug : slug }}><Editeur key={chemin} {...{ genre, slug, type, chemin, initial, enregistrer, etat, estModifie, abandonner, publie, listes, valeur }} /></NomPhoto.Provider>
}

function Editeur({ genre, slug, type, chemin, initial, enregistrer, etat, estModifie, abandonner, publie, listes, valeur }) {
  const nav = useNavigate()
  const notifier = useNotif()
  const confirmer = useConfirmer()
  const { doc, setDoc, annuler, retablir, peutAnnuler, peutRetablir, remplacer } = useHistorique(copie(initial))
  const verrou = useVerrou(chemin)
  const ro = verrou.lectureSeule
  const [onglet, setOnglet] = useState('blocs')   // téléphone : blocs | apercu
  const [reglages, setReglages] = useState(!!initial._nouveau || !(initial.blocs || []).length)
  const [etatEnr, setEtatEnr] = useState('')
  const [chercher, setChercher] = useState(false)
  const ancres = ancresDe(doc.blocs)
  const dernier = useRef(JSON.stringify(initial))

  // Un brouillon modifié ailleurs (autre personne) alors qu'on lit seulement : on suit
  useEffect(() => { if (ro) remplacer(copie(valeur(chemin) || doc)) }, [valeur(chemin), ro])   // eslint-disable-line react-hooks/exhaustive-deps

  // Enregistrement automatique (brouillon partagé)
  useEffect(() => {
    const j = JSON.stringify(doc)
    if (j === dernier.current || ro) return
    dernier.current = j
    setEtatEnr('encours')
    enregistrer(chemin, doc, { titre: titreDe(doc, genre) }).then(() => setEtatEnr('ok')).catch((e) => { setEtatEnr('erreur'); if (e.code === 'VERROU') notifier(e.message, 'erreur') })
  }, [doc])   // eslint-disable-line react-hooks/exhaustive-deps

  // Raccourcis : Ctrl+Z / Ctrl+Maj+Z hors des zones de texte (qui ont leur propre annulation)
  useEffect(() => {
    const f = (e) => {
      if (!(e.ctrlKey || e.metaKey)) return
      const t = e.target, dansTexte = t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)
      if (e.key.toLowerCase() === 'z' && !dansTexte) { e.preventDefault(); e.shiftKey ? retablir() : annuler() }
      if (e.key.toLowerCase() === 'y' && !dansTexte) { e.preventDefault(); retablir() }
      if (e.key.toLowerCase() === 's') { e.preventDefault(); notifier('Enregistré automatiquement') }
      if (e.key.toLowerCase() === 'h' && !ro) { e.preventDefault(); setChercher(true) }
    }
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f)
  })

  const set = (champs) => setDoc((d) => ({ ...d, ...champs }))
  const b = etat?.brouillons?.[chemin]
  const etatPub = etatPublication(doc)
  const nouveau = !(publie?.[type] || {})[slug]

  const supprimer = async () => {
    const nom = genre === 'article' ? 'cet article' : genre === 'bloc' ? 'ce bloc réutilisable' : 'cette page'
    if (!(await confirmer({ titre: 'Supprimer ' + nom + ' ?', texte: nouveau ? 'Elle n\'a jamais été publiée : le brouillon est effacé.' : 'Elle part à la corbeille (récupérable 30 jours) ; elle disparaîtra du site à la prochaine publication.', bouton: 'Supprimer', danger: true }))) return
    if (nouveau) { await abandonner(chemin) }
    else {
      const id = type + '-' + slug + '-' + Date.now().toString(36)
      await enregistrer('corbeille/' + id, { type, adresse: slug, titre: titreDe(doc, genre), contenu: doc, supprime_le: new Date().toISOString() }, { titre: 'Corbeille : ' + titreDe(doc, genre), tout_de_suite: true })
      const lies = ['corbeille/' + id]
      if (type === 'pages') {
        const s = valeur('site'), l = '/' + slug + '/'
        if (s.menu.some((r) => r.groupes.some((g) => g.liens.some((x) => x.lien === l)))) {
          await enregistrer('site', (x) => { x.menu.forEach((r) => r.groupes.forEach((g) => { g.liens = g.liens.filter((y) => y.lien !== l) })); return x }, { titre: 'Menu et réglages du site', tout_de_suite: true }); lies.push('site')
        }
      }
      await enregistrer(chemin, null, { titre: 'Suppression : ' + titreDe(doc, genre), lies, tout_de_suite: true })
    }
    notifier(nouveau ? 'Brouillon effacé' : 'Mis à la corbeille — à publier pour le retirer du site')
    nav(genre === 'article' ? '/site/articles' : genre === 'bloc' ? '/site/blocs' : '/site')
  }
  const abandonnerModifs = async () => {
    if (!(await confirmer({ titre: 'Abandonner les modifications ?', texte: nouveau ? 'Cette page n\'a jamais été publiée : elle sera effacée.' : 'La version publiée sera rétablie (pour tout le monde).', bouton: 'Abandonner', danger: true }))) return
    await abandonner(chemin)
    if (nouveau) nav(genre === 'article' ? '/site/articles' : '/site')
    else { dernier.current = JSON.stringify(publie[type][slug]); remplacer(copie(publie[type][slug])); notifier('Modifications abandonnées') }
  }

  return (
    <CtxAncres.Provider value={ancres}>
    <div className="flex h-full flex-col">
      {chercher && <Remplacer doc={doc} onFermer={() => setChercher(false)} onAppliquer={(d) => setDoc(d)} />}
      {/* Barre du haut */}
      <div className="flex flex-wrap items-center gap-2 border-b border-nuit-100/70 bg-white px-3 py-2">
        <Link to={genre === 'article' ? '/site/articles' : genre === 'bloc' ? '/site/blocs' : '/site'} className="btn-icone" title="Retour"><ArrowLeft className="h-5 w-5" /></Link>
        <div className="min-w-0 flex-1">
          <div className="truncate font-titre text-lg font-semibold leading-tight">{titreDe(doc, genre) || 'Sans titre'}</div>
          <div className="truncate text-xs text-nuit-600/80">
            {etatEnr === 'encours' ? 'Enregistrement…' : etatEnr === 'erreur' ? <span className="text-red-700">Non enregistré</span> : estModifie(chemin) ? `Brouillon${b?.par_nom && b.par_nom !== 'moi' ? ' de ' + b.par_nom : ''} · pas encore publié` : 'Publié · à jour'}
            {etatPub && <span className="ml-1 rounded bg-or-50 px-1.5 text-or-700">{etatPub}</span>}
          </div>
        </div>
        <button className="btn-icone" title="Annuler (Ctrl+Z)" disabled={!peutAnnuler || ro} onClick={annuler}><Undo2 className="h-5 w-5" /></button>
        <button className="btn-icone" title="Rétablir (Ctrl+Maj+Z)" disabled={!peutRetablir || ro} onClick={retablir}><Redo2 className="h-5 w-5" /></button>
        {!ro && <button className="btn-icone" title="Rechercher et remplacer (Ctrl+H)" onClick={() => setChercher(true)}><Replace className="h-5 w-5" /></button>}
        {estModifie(chemin) && !ro && <button className="btn-icone hidden sm:inline-flex" title="Abandonner les modifications" onClick={abandonnerModifs}><RotateCcw className="h-5 w-5" /></button>}
        {!ro && <button className="btn-icone" title="Supprimer" onClick={supprimer}><Trash2 className="h-5 w-5" /></button>}
        <Link to={'/site/publier?c=' + encodeURIComponent(chemin)} className="btn-or"><Send className="h-4 w-4" /><span className="hidden sm:inline">Publier</span></Link>
      </div>
      {verrou.autre && <div className="flex flex-wrap items-center gap-2 border-b border-or/30 bg-or-50 px-3 py-2 text-sm">
        <Lock className="h-4 w-4 text-or-700" /><span className="flex-1"><strong>{verrou.autre.nom}</strong> modifie {genre === 'article' ? 'cet article' : 'cette page'} depuis {new Date(verrou.autre.depuis || verrou.autre.le).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h ')}.</span>
        <button className="btn-clair py-1" onClick={verrou.lireSeulement}>Lire seulement</button>
        <button className="btn-principal py-1" onClick={verrou.reprendre}>Reprendre la main</button>
      </div>}
      {ro && !verrou.autre && <div className="border-b border-nuit-100 bg-nuit-50 px-3 py-1.5 text-xs text-nuit-600"><Lock className="mr-1 inline h-3.5 w-3.5" />Lecture seule : {verrou.autreVerrou?.nom} modifie cet élément. <button className="underline" onClick={verrou.reprendre}>Reprendre la main</button></div>}
      {/* Téléphone : onglets */}
      <div className="flex border-b border-nuit-100/70 bg-white lg:hidden">
        {[['blocs', 'Contenu', LayoutList], ['apercu', 'Aperçu', Eye]].map(([k, t, I]) => <button key={k} onClick={() => setOnglet(k)} className={`flex flex-1 items-center justify-center gap-1.5 py-2 text-sm ${onglet === k ? 'border-b-2 border-or font-medium text-nuit' : 'text-nuit-600'}`}><I className="h-4 w-4" />{t}</button>)}
      </div>
      <div className="flex min-h-0 flex-1">
        <div className={`min-h-0 w-full overflow-y-auto bg-nuit-50/40 p-3 lg:block lg:w-[46%] lg:max-w-[720px] lg:shrink-0 lg:border-r lg:border-nuit-100 ${onglet === 'blocs' ? '' : 'hidden'}`}>
          {genre !== 'bloc' && <div className="carte mb-3">
            <button className="flex w-full items-center gap-2 px-3 py-2.5 text-left" onClick={() => setReglages(!reglages)}>
              {reglages ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}<Settings2 className="h-4 w-4 text-or-700" />
              <span className="font-medium">Réglages {genre === 'article' ? 'de l\'article' : 'de la page'}</span>
              <span className="ml-auto truncate text-xs text-nuit-600/70">{genre === 'article' ? (doc.rubrique || '') : '/' + slug + '/'}</span>
            </button>
            {reglages && <div className="border-t border-nuit-100/70 p-3">
              {genre === 'article' ? <ReglagesArticle doc={doc} set={set} slug={slug} ro={ro} /> : <ReglagesPage doc={doc} set={set} slug={slug} ro={ro} nouveau={nouveau} />}
            </div>}
          </div>}
          {genre === 'bloc' && <div className="carte mb-3 p-3"><Champ etiquette="Nom du bloc réutilisable" valeur={doc.titre} onChange={(titre) => set({ titre })} lectureSeule={ro} aide={'Utilisé sur : ' + (utilisations(listes, slug).join(', ') || 'aucune page pour l\'instant')} /></div>}
          {doc.modele === 'suivre-la-messe'
            ? <div className="carte p-4 text-sm text-nuit-600">Cette page a une mise en page à part (frise, moments, réponses) : ses textes se modifient dans l'atelier « Suivre la messe ».</div>
            : <EditeurBlocs blocs={doc.blocs} onChange={(blocs) => set({ blocs })} lectureSeule={ro} />}
          <div className="h-16" />
        </div>
        <div className={`min-h-0 min-w-0 flex-1 lg:block ${onglet === 'apercu' ? '' : 'hidden'}`}>
          <Apercu genre={genre === 'bloc' ? 'blocs' : genre} contenu={doc} slug={slug} />
        </div>
      </div>
    </div>
    </CtxAncres.Provider>
  )
}

/** Intertitres de la page (blocs « Intertitre » et titres dans les textes), pour les liens vers un endroit de la page. */
function ancresDe(blocs, acc = []) {
  ;(blocs || []).forEach((b) => {
    if (b.type === 'intertitre' && b.texte) acc.push({ id: ancre(b.texte), texte: b.texte })
    if ((b.type === 'texte' || b.type === 'encadre') && b.html) (b.html.match(/<h[234][^>]*>[\s\S]*?<\/h[234]>/g) || []).forEach((h) => { const t = h.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim(); if (t) acc.push({ id: ancre(t), texte: t }) })
    if (b.type === 'colonnes') (b.colonnes || []).forEach((c) => ancresDe(c.blocs, acc))
  })
  return acc.filter((x, i) => acc.findIndex((y) => y.id === x.id) === i)
}

/** Rechercher et remplacer dans toute la page (textes, titres, légendes, questions…). */
const CHAMPS_HTML = ['html', 'r'], CHAMPS_TEXTE = ['titre', 'texte', 'q', 'legende', 'alt', 'extrait', 'chapeau', 'note', 'nom', 'role']
function Remplacer({ doc, onFermer, onAppliquer }) {
  const [q, setQ] = useState('')
  const [r, setR] = useState('')
  const [casse, setCasse] = useState(false)
  const [mot, setMot] = useState(false)
  const notifier = useNotif()
  const motif = q ? new RegExp((mot ? '(?<![\\p{L}\\p{N}])' : '') + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + (mot ? '(?![\\p{L}\\p{N}])' : ''), 'gu' + (casse ? '' : 'i')) : null
  const parcourir = (x, fn) => {
    if (Array.isArray(x)) return x.map((y) => parcourir(y, fn))
    if (!x || typeof x !== 'object') return x
    const n = {}
    Object.entries(x).forEach(([k, v]) => {
      if (typeof v === 'string' && CHAMPS_HTML.includes(k)) n[k] = fn(v, true)
      else if (typeof v === 'string' && CHAMPS_TEXTE.includes(k)) n[k] = fn(v, false)
      else n[k] = parcourir(v, fn)
    })
    return n
  }
  const dansHtml = (h, f) => { const d = document.createElement('div'); d.innerHTML = h; const w = document.createTreeWalker(d, NodeFilter.SHOW_TEXT); const l = []; while (w.nextNode()) l.push(w.currentNode); l.forEach(f); return d.innerHTML }
  let total = 0
  if (motif) parcourir(doc, (v, html) => { const compter = (t) => { total += (t.match(motif) || []).length }; if (html) dansHtml(v, (n) => compter(n.nodeValue)); else compter(v); return v })
  const tout = () => {
    const nouveau = parcourir(doc, (v, html) => (html ? dansHtml(v, (n) => { n.nodeValue = n.nodeValue.replace(motif, r) }) : v.replace(motif, r)))
    onAppliquer(nouveau); notifier(total + ' remplacement' + (total > 1 ? 's' : '') + ' (Ctrl+Z pour annuler)'); onFermer()
  }
  return <Modale titre="Rechercher et remplacer" onFermer={onFermer} pied={<><button className="btn-clair" onClick={onFermer}>Fermer</button><button className="btn-principal" disabled={!total} onClick={tout}>Tout remplacer ({total})</button></>}>
    <div className="space-y-3">
      <label className="block"><span className="etiquette">Rechercher</span><input className="champ" autoFocus value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <label className="block"><span className="etiquette">Remplacer par</span><input className="champ" value={r} onChange={(e) => setR(e.target.value)} /></label>
      <div className="flex flex-wrap gap-4 text-sm"><label className="flex items-center gap-1.5"><input type="checkbox" checked={casse} onChange={(e) => setCasse(e.target.checked)} />Respecter majuscules et minuscules</label><label className="flex items-center gap-1.5"><input type="checkbox" checked={mot} onChange={(e) => setMot(e.target.checked)} />Mot entier</label></div>
      {q && <p className="text-sm text-nuit-600">{total ? total + ' occurrence' + (total > 1 ? 's' : '') + ' dans la page (textes, titres, légendes, questions).' : 'Aucune occurrence.'}</p>}
    </div>
  </Modale>
}

export const titreDe = (doc, genre) => (doc ? doc.titre || '' : '') || (genre === 'bloc' ? 'Bloc réutilisable' : '')
const utilisations = (listes, ref) => [...(listes?.pages || []), ...(listes?.articles || [])].filter((p) => JSON.stringify(p.blocs || []).includes('"ref":"' + ref + '"')).map((p) => p.titre)

function ReglagesPage({ doc, set, slug, ro, nouveau }) {
  const { valeur, enregistrer, listes } = useSite()
  const nav = useNavigate()
  const notifier = useNotif()
  const site = valeur('site')
  const lien = '/' + slug + '/'
  const place = []
  site.menu.forEach((r) => r.groupes.forEach((g, gi) => g.liens.forEach((l) => { if (l.lien === lien) place.push({ r, g, gi }) })))
  const [adresse, setAdresse] = useState(slug)
  const [ajout, setAjout] = useState(null)   // { rub, groupe }
  const renommer = async () => {
    const n = slugifier(adresse)
    if (n === slug) return
    if ((listes.pages || []).some((p) => p.slug === n) || ['actualites', 'horaires', 'textes', 'recherche', 'images', 'statique', 'fichiers', '_contenu'].includes(n)) { notifier('Cette adresse est déjà prise.', 'erreur'); return }
    const contenu = { ...doc, ancien: nouveau ? doc.ancien : [...new Set([...(doc.ancien || []), lien])] }
    const lies = ['pages/' + slug]
    if (place.length) {
      await enregistrer('site', (x) => { x.menu.forEach((r) => r.groupes.forEach((g) => g.liens.forEach((l) => { if (l.lien === lien) l.lien = '/' + n + '/' }))); return x }, { titre: 'Menu et réglages du site', tout_de_suite: true }); lies.push('site')
    }
    await enregistrer('pages/' + n, contenu, { titre: doc.titre, lies, tout_de_suite: true })
    if (nouveau) await siteApi('abandonner', { chemin: 'pages/' + slug })
    else await enregistrer('pages/' + slug, null, { titre: 'Ancienne adresse de « ' + doc.titre + ' »', lies: ['pages/' + n], tout_de_suite: true })
    notifier('Nouvelle adresse : /' + n + '/' + (nouveau ? '' : ' — l\'ancienne redirigera vers elle'))
    nav('/site/page/' + n, { replace: true })
  }
  const ajouterAuMenu = () => {
    enregistrer('site', (x) => { const r = x.menu.find((m) => m.id === ajout.rub); r.groupes[ajout.groupe].liens.push({ titre: doc.titre, lien }); return x }, { titre: 'Menu et réglages du site' })
    if (!doc.rubrique) set({ rubrique: ajout.rub })
    setAjout(null); notifier('Ajoutée au menu')
  }
  return (
    <div className="space-y-3">
      <Champ etiquette="Titre" valeur={doc.titre} onChange={(titre) => set({ titre })} lectureSeule={ro} />
      <div><span className="etiquette">Adresse</span>
        <div className="flex gap-1.5"><span className="flex items-center rounded-l-lg border border-r-0 border-nuit-100 bg-nuit-50 px-2 text-xs text-nuit-600">{SITE_URL.replace('https://', '')}/</span>
          <input className="champ rounded-l-none" value={adresse} disabled={ro} onChange={(e) => setAdresse(e.target.value)} onBlur={() => setAdresse(slugifier(adresse))} />
          {slugifier(adresse) !== slug && <button className="btn-principal shrink-0" onClick={renommer}>Changer</button>}</div>
        {(doc.ancien || []).length > 0 && <span className="mt-0.5 block text-xs text-nuit-600/70">Anciennes adresses redirigées ici : {(doc.ancien || []).slice(0, 4).join(', ')}{doc.ancien.length > 4 ? '…' : ''}</span>}
      </div>
      <Champ etiquette="Chapeau (phrase sous le titre, facultatif)" multiligne valeur={doc.chapeau} onChange={(chapeau) => set({ chapeau })} lectureSeule={ro} />
      <div>
        <span className="etiquette">Dans le menu</span>
        {place.length ? place.map((p, i) => <div key={i} className="text-sm">{p.r.titre} › {p.g.titre}</div>) : <div className="text-sm text-nuit-600">Pas dans le menu.</div>}
        {!ro && !ajout && <button className="mt-1 text-xs text-or-700 underline" onClick={() => setAjout({ rub: doc.rubrique || site.menu[0].id, groupe: 0 })}>{place.length ? 'Ajouter aussi ailleurs' : 'Ajouter au menu'}</button>}
        {ajout && <div className="mt-2 flex flex-wrap items-end gap-2 rounded-lg bg-nuit-50 p-2">
          <select className="champ w-auto" value={ajout.rub} onChange={(e) => setAjout({ rub: e.target.value, groupe: 0 })}>{site.menu.map((r) => <option key={r.id} value={r.id}>{r.titre}</option>)}</select>
          <select className="champ w-auto" value={ajout.groupe} onChange={(e) => setAjout({ ...ajout, groupe: +e.target.value })}>{site.menu.find((r) => r.id === ajout.rub).groupes.map((g, i) => <option key={i} value={i}>{g.titre}</option>)}</select>
          <button className="btn-principal" onClick={ajouterAuMenu}>Ajouter</button><button className="btn-clair" onClick={() => setAjout(null)}>Annuler</button>
        </div>}
        <span className="mt-1 block text-xs text-nuit-600/70">Pour tout réorganiser : Site → Menu.</span>
      </div>
      <label className="block"><span className="etiquette">Rubrique (fil d'Ariane, menu en surbrillance)</span>
        <select className="champ" value={doc.rubrique || ''} disabled={ro} onChange={(e) => set({ rubrique: e.target.value })}><option value="">—</option>{site.menu.map((r) => <option key={r.id} value={r.id}>{r.titre}</option>)}</select></label>
      <div className="rounded-lg border border-nuit-100 p-2.5">
        <div className="mb-1 text-sm font-medium">Carte de la page (pages « Voir la rubrique »)</div>
        <ChampImage etiquette="Photo de la carte" src={doc.image} avecAlt={false} lectureSeule={ro} onChange={(v) => set({ image: v.src })} />
        <p className="mt-1 text-xs text-nuit-600/70">Vide : la première photo de la page, sinon une croix.</p>
        <div className="mt-2"><Champ etiquette="Texte de la carte" multiligne valeur={doc.description} lectureSeule={ro} onChange={(description) => set({ description })} aide="Une ou deux phrases sous le titre de la carte." /></div>
      </div>
      <Visibilite doc={doc} set={set} ro={ro} />
      <Referencement doc={doc} set={set} ro={ro} />
    </div>
  )
}

function Visibilite({ doc, set, ro }) {
  const p = doc.publication || {}
  return <div className="space-y-2 rounded-lg bg-nuit-50/60 p-2.5">
    <div className="flex items-center justify-between gap-3"><div><div className="text-sm font-medium">Masquer</div><div className="text-xs text-nuit-600/70">Retirée du site et du menu, sans être supprimée.</div></div><Interrupteur actif={!!doc.masquee} disabled={ro} onChange={(v) => set({ masquee: v || undefined })} /></div>
    <div className="grid gap-2 sm:grid-cols-2">
      <ChampDate etiquette="En ligne à partir du" valeur={p.debut} lectureSeule={ro} onChange={(debut) => set({ publication: { ...p, debut } })} />
      <ChampDate etiquette="Retirée le" valeur={p.fin} lectureSeule={ro} onChange={(fin) => set({ publication: { ...p, fin } })} aide="Ex. inscriptions : retirée à la fin de la période." />
    </div>
    <p className="text-xs text-nuit-600/70">Le site vérifie ces dates chaque heure.</p>
  </div>
}

function Referencement({ doc, set, ro }) {
  const seo = doc.seo || {}
  const auto = texteDeHtml((doc.blocs || []).filter((b) => b.type === 'texte').map((b) => b.html).join(' ')).slice(0, 155)
  return <details className="rounded-lg border border-nuit-100 p-2.5"><summary className="cursor-pointer text-sm font-medium">Google et partage (WhatsApp, Facebook)</summary>
    <div className="mt-2 space-y-2">
      <Champ etiquette="Description pour Google" multiligne valeur={seo.description} lectureSeule={ro} placeholder={auto} onChange={(description) => set({ seo: { ...seo, description } })} aide={`${(seo.description || '').length}/155 caractères. Vide : le début du texte.`} />
      <ChampImage etiquette="Photo de partage" src={seo.image} avecAlt={false} lectureSeule={ro} onChange={(v) => set({ seo: { ...seo, image: v.src } })} />
    </div></details>
}

function ReglagesArticle({ doc, set, slug, ro }) {
  const notifier = useNotif()
  const [evts, setEvts] = useState(null)
  const chercherEvts = async () => {
    try { const d = new Date(); setEvts(await siteApi('evenements', { debut: new Date(d - 30 * 864e5).toISOString(), fin: new Date(+d + 200 * 864e5).toISOString() })) } catch (e) { notifier(e.message, 'erreur') }
  }
  const lien = SITE_URL + '/actualites/' + slug + '/'
  const copier = async (t, quoi) => { try { await navigator.clipboard.writeText(t); notifier(quoi + ' copié') } catch { notifier('Copie impossible', 'erreur') } }
  const whatsapp = `*${doc.titre || ''}*\n${doc.evenement?.date ? '📅 ' + new Date(doc.evenement.date + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) + (doc.evenement.heure ? ' à ' + doc.evenement.heure.replace(':', 'h') : '') + (doc.evenement.lieu ? ' · ' + doc.evenement.lieu : '') + '\n' : ''}${doc.extrait ? doc.extrait + '\n' : ''}${lien}`
  const encart = `<table role="presentation" width="100%" style="border:1px solid #ebe1d5;border-radius:12px;font-family:Arial,sans-serif"><tr>${doc.image ? `<td width="180" style="padding:12px"><img src="${SITE_URL + doc.image}" width="170" style="border-radius:8px;display:block" alt=""></td>` : ''}<td style="padding:12px"><div style="font-size:12px;color:#7a4f12;font-weight:bold;text-transform:uppercase">${doc.rubrique || 'Actualité'}</div><div style="font-size:19px;color:#551a25;font-weight:bold;margin:4px 0">${doc.titre || ''}</div><div style="font-size:14px;color:#4d4446">${doc.extrait || ''}</div><a href="${lien}" style="display:inline-block;margin-top:8px;color:#551a25;font-weight:bold">Lire l'article →</a></td></tr></table>`
  return (
    <div className="space-y-3">
      <Champ etiquette="Titre" valeur={doc.titre} onChange={(titre) => set({ titre })} lectureSeule={ro} />
      <div className="grid gap-2 sm:grid-cols-2">
        <ChampDate etiquette="Date de l'article" heure={false} valeur={doc.date} onChange={(date) => set({ date })} lectureSeule={ro} />
        <label className="block"><span className="etiquette">Rubrique</span><select className="champ" value={doc.rubrique || ''} disabled={ro} onChange={(e) => set({ rubrique: e.target.value })}><option value="">—</option>{RUBRIQUES_ARTICLES.map((r) => <option key={r}>{r}</option>)}</select></label>
      </div>
      <ChampImage etiquette="Photo en tête" src={doc.image} lectureSeule={ro} onChange={(v) => set({ image: v.src })} avecAlt={false} />
      <Champ etiquette="Extrait (sur la carte de l'accueil)" multiligne valeur={doc.extrait} onChange={(extrait) => set({ extrait })} lectureSeule={ro} />
      <Champ etiquette="Auteur (facultatif)" valeur={doc.auteur} onChange={(auteur) => set({ auteur })} lectureSeule={ro} />
      <div className="flex items-center justify-between gap-3 rounded-lg bg-nuit-50/60 p-2.5"><div><div className="flex items-center gap-1 text-sm font-medium"><Pin className="h-4 w-4" />Épingler en tête</div><div className="text-xs text-nuit-600/70">Reste en premier sur l'accueil et dans Actualités.</div></div><Interrupteur actif={!!doc.epingle} disabled={ro} onChange={(v) => set({ epingle: v || undefined })} /></div>
      <ChampDate etiquette="Publication programmée (facultatif)" valeur={doc.publication?.debut} lectureSeule={ro} onChange={(debut) => set({ publication: { ...(doc.publication || {}), debut } })} aide="L'article apparaîtra tout seul à cette date et cette heure (vérifié chaque heure)." />
      <div className="rounded-lg border border-nuit-100 p-2.5">
        <div className="mb-1 flex items-center gap-1 text-sm font-medium"><CalendarDays className="h-4 w-4" />Événement relié</div>
        {doc.evenement?.date ? <div className="flex items-center justify-between gap-2 text-sm"><span>{doc.evenement.titre || 'Événement'} — {new Date(doc.evenement.date + 'T12:00').toLocaleDateString('fr-FR')}{doc.evenement.heure ? ' à ' + doc.evenement.heure : ''}{doc.evenement.lieu ? ' · ' + doc.evenement.lieu : ''}</span>{!ro && <button className="text-xs underline" onClick={() => set({ evenement: undefined })}>Retirer</button>}</div>
          : !ro && <button className="btn-clair py-1" onClick={chercherEvts}>Choisir dans l'agenda</button>}
        {evts && <div className="mt-2 max-h-56 overflow-auto rounded border border-nuit-100">{evts.filter((e) => !/^(messe|laudes|vepres|vêpres|adoration|confessions?)$/i.test(e.titre || '')).map((e) => (
          <button key={e.id} className="flex w-full justify-between gap-2 px-2 py-1 text-left text-sm hover:bg-nuit-50" onClick={() => { const d = new Date(e.debut); set({ evenement: { titre: e.titre, date: d.toLocaleDateString('sv-SE'), heure: e.journee ? '' : d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }), lieu: e.lieu || '' } }); setEvts(null) }}>
            <span className="truncate">{e.titre}</span><span className="shrink-0 text-xs text-nuit-600">{dateHeure(e.debut)}</span></button>))}</div>}
      </div>
      <Referencement doc={doc} set={set} ro={ro} />
      <div className="flex flex-wrap gap-2 rounded-lg bg-or-50/60 p-2.5">
        <span className="w-full text-sm font-medium">Partager</span>
        <button className="btn-clair py-1" onClick={() => copier(whatsapp, 'Texte WhatsApp')}><Copy className="h-4 w-4" />Copier le texte WhatsApp</button>
        <button className="btn-clair py-1" onClick={() => copier(encart, 'Encart pour la newsletter')}><Copy className="h-4 w-4" />Copier l'encart newsletter</button>
      </div>
    </div>
  )
}
