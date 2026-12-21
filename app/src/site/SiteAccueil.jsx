// Accueil du site : grande photo et titre, sections (ordre, affichage, réglages), bandeau d'avis, fenêtre d'accueil.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ChevronDown, ChevronRight, Eye, LayoutList, Lock, Send } from 'lucide-react'
import { Interrupteur } from '../ui.jsx'
import { useSite, useVerrou } from './contexte.jsx'
import Apercu from './Apercu.jsx'
import TexteRiche from './TexteRiche.jsx'
import SectionsAccueil, { sectionsDe } from './SectionsAccueil.jsx'
import { Champ, ChampDate, ChampImage, ChampLien, Liste, NomPhoto } from './Champs.jsx'


function Section({ titre, sous, children, ouvert, basculer }) {
  return <div className="carte">
    <button className="flex w-full items-center gap-2 px-3 py-2.5 text-left" onClick={basculer}>{ouvert ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}<span className="font-medium">{titre}</span>{sous && <span className="ml-auto truncate text-xs text-nuit-600/70">{sous}</span>}</button>
    {ouvert && <div className="space-y-3 border-t border-nuit-100/70 p-3">{children}</div>}
  </div>
}

export default function SiteAccueil() {
  return <NomPhoto.Provider value={{ base: 'accueil' }}><SiteAccueilCorps /></NomPhoto.Provider>
}
function SiteAccueilCorps() {
  const { valeur, enregistrer, estModifie } = useSite()
  const verrou = useVerrou('accueil')
  const ro = verrou.lectureSeule
  const a = valeur('accueil') || {}
  const [ouvert, setOuvert] = useState('hero')
  const [onglet, setOnglet] = useState('blocs')
  const changer = (fn) => enregistrer('accueil', (x) => { x = x || {}; fn(x); return x }, { titre: 'Accueil' })
  const H = a.hero || {}, P = a.popup || {}, B = a.bandeau || {}
  const majPopup = (champs) => changer((x) => {
    const n = { ...(x.popup || {}), ...champs }
    // Nouvelle fenêtre (titre, texte, HTML ou dates changés) : les visiteurs qui avaient fermé la précédente la verront
    n.id = 'p' + Math.abs([...(n.mode === 'html' ? 'html' + (n.html || '') : (n.titre || '') + (n.texte || '')) + (n.debut || '')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7)).toString(36)
    x.popup = n
  })
  const s = (k) => ({ ouvert: ouvert === k, basculer: () => setOuvert(ouvert === k ? null : k) })

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-nuit-100/70 bg-white px-3 py-2">
        <Link to="/site" className="btn-icone"><ArrowLeft className="h-5 w-5" /></Link>
        <div className="flex-1"><div className="font-titre text-lg font-semibold">Accueil du site</div><div className="text-xs text-nuit-600/80">{estModifie('accueil') ? 'Brouillon · pas encore publié' : 'Publié · à jour'}</div></div>
        <Link to="/site/publier?c=accueil" className="btn-or"><Send className="h-4 w-4" /><span className="hidden sm:inline">Publier</span></Link>
      </div>
      {verrou.autre && <div className="flex flex-wrap items-center gap-2 border-b border-or/30 bg-or-50 px-3 py-2 text-sm"><Lock className="h-4 w-4" /><span className="flex-1"><strong>{verrou.autre.nom}</strong> modifie l'accueil.</span><button className="btn-clair py-1" onClick={verrou.lireSeulement}>Lire seulement</button><button className="btn-principal py-1" onClick={verrou.reprendre}>Reprendre la main</button></div>}
      <div className="flex border-b border-nuit-100/70 bg-white lg:hidden">
        {[['blocs', 'Contenu', LayoutList], ['apercu', 'Aperçu', Eye]].map(([k, t, I]) => <button key={k} onClick={() => setOnglet(k)} className={`flex flex-1 items-center justify-center gap-1.5 py-2 text-sm ${onglet === k ? 'border-b-2 border-or font-medium' : 'text-nuit-600'}`}><I className="h-4 w-4" />{t}</button>)}
      </div>
      <div className="flex min-h-0 flex-1">
        <div className={`min-h-0 w-full space-y-3 overflow-y-auto bg-nuit-50/40 p-3 lg:block lg:w-[46%] lg:max-w-[720px] lg:shrink-0 lg:border-r lg:border-nuit-100 ${onglet === 'blocs' ? '' : 'hidden'}`}>
          <Section titre="Grande photo et titre" sous={H.titre} {...s('hero')}>
            <ChampImage etiquette="Grande photo" src={H.image} avecAlt={false} lectureSeule={ro} onChange={(v) => changer((x) => { x.hero = { ...(x.hero || {}), image: v.src } })} />
            <Champ etiquette="Petite ligne au-dessus du titre" valeur={H.surtitre} lectureSeule={ro} onChange={(v) => changer((x) => { x.hero.surtitre = v })} />
            <Champ etiquette="Titre" valeur={H.titre} lectureSeule={ro} onChange={(v) => changer((x) => { x.hero.titre = v })} />
            <Champ etiquette="Phrase (vide : celle du site)" multiligne valeur={H.phrase} lectureSeule={ro} onChange={(v) => changer((x) => { x.hero.phrase = v })} />
            <div><span className="etiquette">Raccourcis sous la recherche</span>
              <Liste elements={H.raccourcis} lectureSeule={ro} ajouter="Ajouter un raccourci" nouveau={() => ({ texte: '', lien: '' })} onChange={(l) => changer((x) => { x.hero.raccourcis = l })}
                rendu={(r, m) => <div className="grid gap-2 sm:grid-cols-2"><input className="champ" placeholder="Texte" value={r.texte} disabled={ro} onChange={(e) => m({ ...r, texte: e.target.value })} /><ChampLien valeur={r.lien} lectureSeule={ro} onChange={(lien) => m({ ...r, lien })} /></div>} /></div>
            <div className="flex items-center justify-between"><span className="text-sm">Recherche « Que cherchez-vous ? »</span><Interrupteur actif={H.recherche !== false} disabled={ro} onChange={(v) => changer((x) => { x.hero = { ...(x.hero || {}), recherche: v } })} /></div>
            {H.recherche !== false && <div className="grid gap-2 sm:grid-cols-2">
              <Champ etiquette="Question de la recherche" valeur={H.rechercheTitre} placeholder="Que cherchez-vous ?" lectureSeule={ro} onChange={(v) => changer((x) => { x.hero = { ...(x.hero || {}), rechercheTitre: v } })} />
              <Champ etiquette="Exemple dans le champ" valeur={H.rechercheExemple} placeholder="Baptême, confession…" lectureSeule={ro} onChange={(v) => changer((x) => { x.hero = { ...(x.hero || {}), rechercheExemple: v } })} />
            </div>}
            <div className="flex items-center justify-between"><span className="text-sm">Encadré « Aujourd'hui » (agenda du jour)</span><Interrupteur actif={H.aujourdhui !== false} disabled={ro} onChange={(v) => changer((x) => { x.hero = { ...(x.hero || {}), aujourdhui: v } })} /></div>
            {H.aujourdhui !== false && <div className="grid gap-2 sm:grid-cols-2">
              <Champ etiquette="Titre de l'encadré" valeur={H.aujourdhuiTitre} placeholder="Aujourd'hui" lectureSeule={ro} onChange={(v) => changer((x) => { x.hero = { ...(x.hero || {}), aujourdhuiTitre: v } })} />
              <Champ etiquette="Texte du bouton" valeur={H.aujourdhuiBouton} placeholder="Horaires et agenda" lectureSeule={ro} onChange={(v) => changer((x) => { x.hero = { ...(x.hero || {}), aujourdhuiBouton: v } })} />
              <div className="sm:col-span-2"><span className="etiquette">Lien du bouton</span><ChampLien valeur={H.aujourdhuiLien || '/horaires/'} lectureSeule={ro} onChange={(v) => changer((x) => { x.hero = { ...(x.hero || {}), aujourdhuiLien: v } })} /></div>
            </div>}
          </Section>
          <Section titre="Sections de la page" sous={sectionsDe(a).filter((x) => !x.masque).length + ' affichée(s)'} {...s('sections')}>
            <SectionsAccueil a={a} changer={changer} ro={ro} />
          </Section>
          <Section titre="Bandeau d'avis (toutes les pages)" sous={B.actif ? 'actif' : 'inactif'} {...s('bandeau')}>
            <div className="flex items-center justify-between"><span className="text-sm">Afficher le bandeau</span><Interrupteur actif={!!B.actif} disabled={ro} onChange={(v) => changer((x) => { x.bandeau = { ...(x.bandeau || {}), actif: v } })} /></div>
            <Champ etiquette="Texte" valeur={B.texte} lectureSeule={ro} placeholder="Pas de messe en semaine du 1er au 15 août" onChange={(v) => changer((x) => { x.bandeau = { ...(x.bandeau || {}), texte: v } })} />
            <div><span className="etiquette">Lien (facultatif)</span><ChampLien valeur={B.lien} lectureSeule={ro} onChange={(v) => changer((x) => { x.bandeau = { ...(x.bandeau || {}), lien: v } })} /></div>
            <div className="grid gap-2 sm:grid-cols-2">
              <ChampDate etiquette="À partir du" valeur={B.debut} lectureSeule={ro} onChange={(v) => changer((x) => { x.bandeau = { ...(x.bandeau || {}), debut: v } })} />
              <ChampDate etiquette="Jusqu'au" valeur={B.fin} lectureSeule={ro} onChange={(v) => changer((x) => { x.bandeau = { ...(x.bandeau || {}), fin: v } })} />
            </div>
            <p className="text-xs text-nuit-600/70">Les annonces « prioritaires » du secrétariat s'ajoutent à ce bandeau.</p>
          </Section>
          <Section titre="Fenêtre d'accueil (pop-up)" sous={P.actif ? 'active' : 'inactive'} {...s('popup')}>
            <div className="flex items-center justify-between"><span className="text-sm">Afficher la fenêtre sur l'accueil</span><Interrupteur actif={!!P.actif} disabled={ro} onChange={(v) => majPopup({ actif: v })} /></div>
            <div><span className="etiquette">Contenu</span>
              <div className="flex rounded-lg bg-nuit-50 p-0.5 text-sm">{[['fiche', 'Fiche simple'], ['html', 'HTML collé']].map(([k, t]) => <button key={k} type="button" disabled={ro} aria-pressed={(P.mode || 'fiche') === k} onClick={() => majPopup({ mode: k })} className={`flex-1 rounded-md px-2 py-1.5 ${(P.mode || 'fiche') === k ? 'bg-white font-medium shadow-sm' : 'text-nuit-600'}`}>{t}</button>)}</div></div>
            {P.mode === 'html' ? <>
              <Champ etiquette="Code HTML" multiligne rows={12} spellCheck={false} lang="en" autoCapitalize="off" autoCorrect="off" className="champ font-mono text-xs" valeur={P.html} lectureSeule={ro} placeholder="Collez ici le code : page complète, affiche ou code d'un service (HelloAsso, Brevo, vidéo…)" onChange={(html) => majPopup({ html })}
                aide="Il remplace la fiche simple, qui reste gardée. Pour un bouton qui ferme la fenêtre, donnez-lui le lien #fermer." />
              {(P.html || '').length > 500000 && <p className="rounded-lg bg-or-50 p-2 text-xs">Ce code est lourd ({Math.round(P.html.length / 1000)} ko) et ralentit la page d'accueil pour tous. Mettez plutôt les photos dans la photothèque et utilisez leur adresse.</p>}
              <div><span className="etiquette">Taille sur ordinateur</span>
                <select className="champ" value={P.taille || 'moyenne'} disabled={ro} onChange={(e) => majPopup({ taille: e.target.value })}>
                  <option value="petite">Petite (520 px)</option><option value="moyenne">Moyenne (720 px)</option><option value="grande">Grande (960 px)</option><option value="plein">Plein écran</option>
                </select></div>
              <p className="text-xs text-nuit-600/70">Par sécurité, l'aperçu isole ce code du secrétariat : un service extérieur peut ne pas y fonctionner tout à fait et marcher sur le site.</p>
            </> : <>
            <Champ etiquette="Titre" valeur={P.titre} lectureSeule={ro} placeholder="Messes de Noël" onChange={(titre) => majPopup({ titre })} />
            <div><span className="etiquette">Texte</span><TexteRiche compact valeur={P.texte} lectureSeule={ro} onChange={(texte) => majPopup({ texte })} /></div>
            <ChampImage etiquette="Photo (facultatif)" src={P.image} avecAlt={false} lectureSeule={ro} onChange={(v) => majPopup({ image: v.src })} />
            <div className="grid gap-2 sm:grid-cols-2">
              <Champ etiquette="Texte du bouton" valeur={P.bouton?.texte} lectureSeule={ro} placeholder="Voir les horaires" onChange={(texte) => majPopup({ bouton: { ...(P.bouton || {}), texte } })} />
              <div><span className="etiquette">Lien du bouton</span><ChampLien valeur={P.bouton?.lien} lectureSeule={ro} onChange={(lien) => majPopup({ bouton: { ...(P.bouton || {}), lien } })} /></div>
            </div>
            </>}
            <div className="grid gap-2 sm:grid-cols-2">
              <ChampDate etiquette="Affichée à partir du" valeur={P.debut} lectureSeule={ro} onChange={(debut) => majPopup({ debut })} />
              <ChampDate etiquette="Jusqu'au" valeur={P.fin} lectureSeule={ro} onChange={(fin) => majPopup({ fin })} />
            </div>
            <p className="text-xs text-nuit-600/70">Une fois par visiteur : fermée, elle ne revient plus — jusqu'à ce que vous changiez son titre, son texte, son HTML ou sa date de début.</p>
          </Section>
          <div className="h-12" />
        </div>
        <div className={`min-h-0 min-w-0 flex-1 lg:block ${onglet === 'apercu' ? '' : 'hidden'}`}><Apercu genre="accueil" contenu={a} /></div>
      </div>
    </div>
  )
}
