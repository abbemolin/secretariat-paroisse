// Éditeur de blocs : liste des blocs d'une page (ou d'une zone), à remplir comme des fiches.
// Ajouter entre deux blocs, glisser-déposer, monter/descendre, dupliquer, supprimer, transformer en bloc réutilisable.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, ChevronRight, Copy, GripVertical, Lock, Plus, Trash2, ArrowUp, ArrowDown, Recycle, Upload, Loader2 } from 'lucide-react'
import { useConfirmer, useNotif } from '../ui.jsx'
import { useSite } from './contexte.jsx'
import { BLOCS, NOM_BLOC, texteDeHtml, siteApi, slugifier, blobEnBase64, FORMULAIRES_SITE, OBJETS_CONTACT, PICTOS } from './donnees.js'
import TexteRiche from './TexteRiche.jsx'
import { Champ, ChampDate, ChampImage, ChampLien, Liste } from './Champs.jsx'

const resumeBloc = (b) => {
  switch (b.type) {
    case 'texte': case 'encadre': return texteDeHtml(b.html).slice(0, 90) || 'Texte vide'
    case 'intertitre': return [b.surtitre, b.texte].filter(Boolean).join(' — ') || 'Intertitre vide'
    case 'image': return b.legende || b.alt || (b.src ? b.src.split('/').pop() : 'Aucune photo')
    case 'galerie': return (b.images || []).length + ' photo(s)'
    case 'cartes': return (b.cartes || []).map((c) => c.titre).filter(Boolean).join(' · ') || (b.cartes || []).length + ' carte(s)'
    case 'colonnes': return (b.colonnes || []).length + ' colonnes'
    case 'boutons': return (b.boutons || []).map((x) => x.texte).filter(Boolean).join(' · ') || 'Boutons'
    case 'faq': return (b.questions || []).length + ' question(s)'
    case 'fichier': return b.titre || 'Fichier'
    case 'audio': return b.serie ? (b.titre || b.serie) + (b.episode ? ' — un épisode' : ' — toute la série') : 'Aucune série choisie'
    case 'contact': return (b.personnes || []).map((p) => p.nom).filter(Boolean).join(', ') || 'Contact'
    case 'prochaines': return (b.titre || 'Prochaines dates') + ' — ' + ((b.motifs || []).join(', ') || 'aucun mot')
    case 'integration': return b.url || 'Aucun lien'
    case 'video': return b.src || ''
    case 'html': return texteDeHtml(b.html).slice(0, 90) || (b.html ? 'Code HTML' : 'Vide')
    case 'formulaire': return (FORMULAIRES_SITE.find((f) => f.cle === (b.formulaire || (b.champs ? 'contact' : '')))?.nom || 'Formulaire') + (b.replie ? ' · replié' : '')
    case 'appel': return [b.titre, b.bouton].filter(Boolean).join(' — ') || b.lien || 'Carte'
    case 'entete': return b.titre || 'Titre de la page'
    case 'chiffre': return [b.valeur, b.texte].filter(Boolean).join(' — ') || 'Chiffre'
    case 'chiffres': case 'etapes': case 'pictos': return (b.items || []).map((x) => x.valeur || x.titre).filter(Boolean).join(' · ') || (b.items || []).length + ' élément(s)'
    case 'evenement': return (b.titre || 'Prochaine date') + (b.agenda || b.motif ? ' · agenda : « ' + (b.agenda || b.motif) + ' »' : '')
    case 'ouverture': return (b.mode === 'encart' ? 'Encart « ouverte maintenant »' : 'Semaine d’ouverture') + ((b.plages || []).length ? ' · ' + b.plages.length + ' plage(s) de bénévoles' : ' · horaires de la page Veille orante')
    case 'programme': return (b.items || []).length + ' rencontre(s)' + ((b.items || [])[0]?.titre ? ' — ' + b.items[0].titre : '')
    case 'citation': return b.texte || 'Citation'
    case 'bandeau': return b.titre || 'Bandeau'
    default: return ''
  }
}

function Catalogue({ onChoisir, imbrique, onFermer }) {
  return (
    <div className="mt-1 grid gap-1 rounded-xl border border-nuit-100 bg-white p-2 shadow-lg sm:grid-cols-2">
      {BLOCS.filter((b) => !(imbrique && (b.type === 'colonnes' || b.type === 'reutilisable'))).map((b) => (
        <button key={b.type} type="button" onClick={() => onChoisir(b.neuf())} className="rounded-lg px-2.5 py-1.5 text-left hover:bg-or-50">
          <span className="block text-sm font-medium">{b.titre}</span><span className="block text-xs text-nuit-600/70">{b.aide}</span>
        </button>
      ))}
      <button type="button" className="text-xs text-nuit-600 underline sm:col-span-2" onClick={onFermer}>Fermer</button>
    </div>
  )
}

function Insertion({ onAjouter, imbrique, lectureSeule, toujours }) {
  const [ouvert, setOuvert] = useState(false)
  if (lectureSeule) return null
  return (
    <div className={`group relative ${toujours ? 'py-1' : 'h-3'}`}>
      {!ouvert && <button type="button" onClick={() => setOuvert(true)} title="Ajouter un bloc ici"
        className={`absolute left-1/2 top-1/2 z-10 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-full border border-or/40 bg-white px-2.5 py-0.5 text-xs text-or-700 shadow-sm transition ${toujours ? 'static translate-x-0 translate-y-0 mx-auto' : 'opacity-0 group-hover:opacity-100 focus:opacity-100'}`}><Plus className="h-3.5 w-3.5" />Ajouter un bloc</button>}
      {ouvert && <div className="relative z-20"><Catalogue imbrique={imbrique} onChoisir={(b) => { onAjouter(b); setOuvert(false) }} onFermer={() => setOuvert(false)} /></div>}
    </div>
  )
}

export default function EditeurBlocs({ blocs, onChange, lectureSeule, imbrique, ouvertInit }) {
  const l = blocs || []
  const [ouvert, setOuvert] = useState(ouvertInit ?? (l.length === 1 ? 0 : null))
  const [glisse, setGlisse] = useState(null)   // { de, vers }
  const confirmer = useConfirmer()
  const { enregistrer, listes } = useSite()
  const notifier = useNotif()
  const maj = (i, b) => onChange(l.map((x, j) => (j === i ? b : x)))
  const inserer = (i, b) => { const n = l.slice(); n.splice(i, 0, b); onChange(n); setOuvert(i) }
  const bouger = (i, d) => { const n = l.slice(); const [x] = n.splice(i, 1); n.splice(i + d, 0, x); onChange(n); if (ouvert === i) setOuvert(i + d) }
  const supprimer = async (i) => {
    const b = l[i]
    const vide = (b.type === 'texte' && !texteDeHtml(b.html)) || b.type === 'separateur'
    if (!vide && !(await confirmer({ titre: 'Supprimer ce bloc ?', texte: `« ${NOM_BLOC[b.type] || b.type} » sera retiré de la page. Ctrl+Z pour revenir en arrière.`, bouton: 'Supprimer', danger: true }))) return
    onChange(l.filter((_, j) => j !== i)); setOuvert(null)
  }
  const reutiliser = (i) => {
    const b = l[i], titre = (NOM_BLOC[b.type] || 'Bloc') + ' — ' + resumeBloc(b).slice(0, 40)
    let id = slugifier(titre).slice(0, 40); while ((listes?.blocs || []).some((x) => x.slug === id)) id += '-2'
    enregistrer('blocs/' + id, { titre, blocs: [b] }, { titre: 'Bloc réutilisable : ' + titre, tout_de_suite: true })
    maj(i, { type: 'reutilisable', ref: id })
    notifier('Bloc réutilisable créé : il se modifie dans « Blocs réutilisables », partout à la fois.')
  }
  const deposer = (vers) => { if (glisse && glisse.de !== vers) { const n = l.slice(); const [x] = n.splice(glisse.de, 1); n.splice(vers > glisse.de ? vers - 1 : vers, 0, x); onChange(n) } setGlisse(null) }

  return (
    <div>
      <Insertion onAjouter={(b) => inserer(0, b)} imbrique={imbrique} lectureSeule={lectureSeule} toujours={!l.length} />
      {l.map((b, i) => {
        const fige = b.type === 'agenda'
        const estOuvert = ouvert === i
        return (
          <div key={i}>
            <div onDragOver={(e) => { if (glisse) { e.preventDefault(); setGlisse({ ...glisse, vers: i }) } }} onDrop={() => deposer(i)}
              className={`rounded-xl border bg-white transition ${estOuvert ? 'border-or shadow-md' : 'border-nuit-100 hover:border-nuit-200'} ${glisse?.vers === i && glisse.de !== i ? 'border-t-4 border-t-or' : ''}`}>
              <div className="flex items-center gap-1 px-1.5 py-1.5">
                {!lectureSeule && <span draggable onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; setGlisse({ de: i, vers: i }) }} onDragEnd={() => setGlisse(null)} className="cursor-grab rounded p-1 text-nuit-600/50 hover:bg-nuit-50" title="Glisser pour déplacer"><GripVertical className="h-4 w-4" /></span>}
                <button type="button" onClick={() => setOuvert(estOuvert ? null : i)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                  {estOuvert ? <ChevronDown className="h-4 w-4 shrink-0 text-nuit-600" /> : <ChevronRight className="h-4 w-4 shrink-0 text-nuit-600" />}
                  <span className="shrink-0 text-xs font-semibold uppercase tracking-wide text-or-700">{NOM_BLOC[b.type] || b.type}</span>
                  {fige && <Lock className="h-3.5 w-3.5 shrink-0 text-nuit-600/50" />}
                  <span className="truncate text-sm text-nuit-600">{resumeBloc(b)}</span>
                </button>
                {!lectureSeule && <div className="flex shrink-0 items-center">
                  <button type="button" className="btn-icone p-1" title="Monter" disabled={i === 0} onClick={() => bouger(i, -1)}><ArrowUp className="h-4 w-4" /></button>
                  <button type="button" className="btn-icone p-1" title="Descendre" disabled={i === l.length - 1} onClick={() => bouger(i, 1)}><ArrowDown className="h-4 w-4" /></button>
                  {!fige && <button type="button" className="btn-icone p-1" title="Dupliquer" onClick={() => inserer(i + 1, JSON.parse(JSON.stringify(b)))}><Copy className="h-4 w-4" /></button>}
                  {!imbrique && !fige && b.type !== 'reutilisable' && <button type="button" className="btn-icone hidden p-1 sm:inline-flex" title="Transformer en bloc réutilisable (modifié une fois, mis à jour partout)" onClick={() => reutiliser(i)}><Recycle className="h-4 w-4" /></button>}
                  <button type="button" className="btn-icone p-1 text-red-700" title="Supprimer" onClick={() => supprimer(i)}><Trash2 className="h-4 w-4" /></button>
                </div>}
              </div>
              {estOuvert && <div className="border-t border-nuit-100/70 p-3"><FormulaireBloc bloc={b} onChange={(x) => maj(i, x)} lectureSeule={lectureSeule} /></div>}
            </div>
            <Insertion onAjouter={(x) => inserer(i + 1, x)} imbrique={imbrique} lectureSeule={lectureSeule} toujours={i === l.length - 1} />
          </div>
        )
      })}
      {glisse && <div className="h-8 rounded-lg border-2 border-dashed border-or/50" onDragOver={(e) => { e.preventDefault(); setGlisse({ ...glisse, vers: l.length }) }} onDrop={() => deposer(l.length)} />}
    </div>
  )
}

function FormulaireBloc({ bloc: b, onChange, lectureSeule: ro }) {
  const set = (champs) => onChange({ ...b, ...champs })
  const { listes } = useSite()
  switch (b.type) {
    case 'texte':
      return <TexteRiche valeur={b.html} onChange={(html) => set({ html })} lectureSeule={ro} />
    case 'intertitre':
      return <div className="space-y-2">
        <Champ etiquette="Intertitre" valeur={b.texte} onChange={(texte) => set({ texte })} lectureSeule={ro} />
        <div className="grid gap-2 sm:grid-cols-2">
          <Champ etiquette="Petit titre au-dessus (facultatif)" valeur={b.surtitre} onChange={(surtitre) => set({ surtitre })} lectureSeule={ro} placeholder="1 · Un constat" aide="Rempli, l'intertitre ouvre une nouvelle partie (trait et espace au-dessus)." />
          {b.surtitre && <Champ etiquette="Ancre (facultatif)" valeur={b.ancre} onChange={(ancre) => set({ ancre: ancre.replace(/[^\w-]/g, '-') })} lectureSeule={ro} placeholder="pratique" aide={b.ancre ? `Lien direct : …/#${b.ancre}` : ''} />}
        </div>
      </div>
    case 'image':
      return <div className="space-y-3">
        <ChampImage src={b.src} alt={b.alt} onChange={(x) => set(x)} lectureSeule={ro} />
        <Champ etiquette="Légende (facultatif)" valeur={b.legende} onChange={(legende) => set({ legende })} lectureSeule={ro} />
        <div><span className="etiquette">Lien au clic (facultatif)</span><ChampLien valeur={b.lien} onChange={(lien) => set({ lien })} lectureSeule={ro} /></div>
      </div>
    case 'galerie':
      return <Liste elements={b.images} onChange={(images) => set({ images })} nouveau={() => ({ src: '', alt: '' })} ajouter="Ajouter une photo" lectureSeule={ro} horizontal
        rendu={(x, m) => <div className="space-y-2"><ChampImage src={x.src} alt={x.alt} etiquette="" onChange={(v) => m({ ...x, ...v })} lectureSeule={ro} />
          {(x.titre !== undefined || x.lien !== undefined) && <><Champ etiquette="Titre" valeur={x.titre} onChange={(titre) => m({ ...x, titre })} lectureSeule={ro} /><ChampLien valeur={x.lien} onChange={(lien) => m({ ...x, lien })} lectureSeule={ro} /></>}</div>} />
    case 'cartes':
      return <Liste elements={b.cartes} onChange={(cartes) => set({ cartes })} nouveau={() => ({ src: '', titre: '', texte: '', lien: '' })} ajouter="Ajouter une carte" lectureSeule={ro} horizontal
        rendu={(x, m) => <div className="space-y-2">
          <ChampImage src={x.src} alt={x.alt} etiquette="Photo" onChange={(v) => m({ ...x, ...v })} lectureSeule={ro} />
          <Champ etiquette="Titre" valeur={x.titre} onChange={(titre) => m({ ...x, titre })} lectureSeule={ro} />
          <Champ etiquette="Texte" multiligne valeur={x.texte} onChange={(texte) => m({ ...x, texte })} lectureSeule={ro} />
          <div><span className="etiquette">Lien</span><ChampLien valeur={x.lien} onChange={(lien) => m({ ...x, lien })} lectureSeule={ro} /></div></div>} />
    case 'colonnes':
      return <div className="space-y-3">
        <div className="flex items-center gap-2 text-sm"><span className="etiquette mb-0">Nombre de colonnes</span>
          {[2, 3].map((n) => <button key={n} type="button" disabled={ro} onClick={() => set({ colonnes: Array.from({ length: n }, (_, k) => b.colonnes[k] || { blocs: [{ type: 'texte', html: '<p></p>' }] }) })} className={`rounded-full border px-3 py-0.5 ${b.colonnes.length === n ? 'border-nuit bg-nuit text-white' : 'border-nuit-100'}`}>{n}</button>)}
          {b.colonnes.length === 2 && <select className="champ w-auto py-0.5 text-xs" value={b.proportions || ''} disabled={ro} onChange={(e) => set({ proportions: e.target.value || undefined })}><option value="">Largeurs égales</option><option value="large-etroit">Large | étroite</option><option value="etroit-large">Étroite | large</option></select>}
          <span className="text-xs text-nuit-600/70">Sur téléphone, les colonnes passent l'une sous l'autre.</span></div>
        <div className={`grid gap-3 ${b.colonnes.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-2'}`}>
          {b.colonnes.map((c, k) => <div key={k} className="rounded-lg bg-nuit-50/40 p-2"><div className="mb-1 text-xs font-semibold text-nuit-600">Colonne {k + 1}</div>
            <EditeurBlocs imbrique blocs={c.blocs} lectureSeule={ro} onChange={(bl) => set({ colonnes: b.colonnes.map((y, j) => (j === k ? { ...y, blocs: bl } : y)) })} /></div>)}
        </div>
      </div>
    case 'entete':
      return <div className="space-y-2">
        <p className="text-xs text-nuit-600/80">À placer en premier : il remplace le titre de la page et la page prend toute la largeur.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <Champ etiquette="Petit titre au-dessus" valeur={b.surtitre} onChange={(surtitre) => set({ surtitre })} lectureSeule={ro} placeholder="S'engager · Vivre en fraternité" />
          <Champ etiquette="Titre" valeur={b.titre} onChange={(titre) => set({ titre })} lectureSeule={ro} placeholder="Titre de la page" />
          <Champ etiquette="Verset ou citation (facultatif)" multiligne valeur={b.citation} onChange={(citation) => set({ citation })} lectureSeule={ro} />
          <Champ etiquette="Référence" valeur={b.reference} onChange={(reference) => set({ reference })} lectureSeule={ro} placeholder="Actes des Apôtres 4, 32" />
        </div>
        <Champ etiquette="Phrase de présentation" multiligne valeur={b.texte} onChange={(texte) => set({ texte })} lectureSeule={ro} />
        <div><span className="etiquette">Boutons (le premier est plein)</span>
          <Liste elements={b.boutons} onChange={(boutons) => set({ boutons })} nouveau={() => ({ texte: '', lien: '' })} ajouter="Ajouter un bouton" lectureSeule={ro}
            rendu={(x, m) => <div className="grid gap-2 sm:grid-cols-2"><Champ etiquette="Texte" valeur={x.texte} onChange={(texte) => m({ ...x, texte })} lectureSeule={ro} /><div><span className="etiquette">Lien</span><ChampLien valeur={x.lien} onChange={(lien) => m({ ...x, lien })} lectureSeule={ro} /></div></div>} /></div>
        <ChampImage etiquette="Image (à droite)" src={b.image} alt={b.alt} onChange={(v) => set({ image: v.src ?? b.image, alt: v.alt ?? b.alt })} lectureSeule={ro} />
      </div>
    case 'chiffre':
      return <div className="grid gap-2 sm:grid-cols-[10rem_1fr]">
        <Champ etiquette="Chiffre" valeur={b.valeur} onChange={(valeur) => set({ valeur })} lectureSeule={ro} placeholder="50 %" />
        <Champ etiquette="Texte" multiligne valeur={b.texte} onChange={(texte) => set({ texte })} lectureSeule={ro} />
      </div>
    case 'chiffres':
      return <Liste elements={b.items} onChange={(items) => set({ items: items.slice(0, 4) })} nouveau={() => ({ valeur: '', texte: '' })} ajouter="Ajouter un chiffre" lectureSeule={ro}
        rendu={(x, m) => <div className="grid gap-2 grid-cols-[6rem_1fr]"><Champ etiquette="Chiffre" valeur={x.valeur} onChange={(valeur) => m({ ...x, valeur })} lectureSeule={ro} /><Champ etiquette="Légende" valeur={x.texte} onChange={(texte) => m({ ...x, texte })} lectureSeule={ro} /></div>} />
    case 'etapes':
      return <div className="space-y-2">
        <div className="grid gap-2 sm:grid-cols-2"><Champ etiquette="Mot devant le numéro" valeur={b.prefixe} onChange={(prefixe) => set({ prefixe })} lectureSeule={ro} placeholder="Étape, Mois, Semaine…" />
          <Champ etiquette="Note sous les étapes (facultatif)" valeur={b.note} onChange={(note) => set({ note })} lectureSeule={ro} /></div>
        <Liste elements={b.items} onChange={(items) => set({ items })} nouveau={() => ({ titre: '', texte: '' })} ajouter="Ajouter une étape" lectureSeule={ro} horizontal
          rendu={(x, m, i) => <div className="space-y-1"><span className="text-xs font-semibold text-or-700">{(b.prefixe || 'Étape') + ' ' + (i + 1)}</span><Champ etiquette="Titre" valeur={x.titre} onChange={(titre) => m({ ...x, titre })} lectureSeule={ro} /><Champ etiquette="Texte" valeur={x.texte} onChange={(texte) => m({ ...x, texte })} lectureSeule={ro} /></div>} />
      </div>
    case 'evenement':
      return <div className="space-y-2">
        <div className="grid gap-2 sm:grid-cols-2">
          <Champ etiquette="Petit titre" valeur={b.surtitre} onChange={(surtitre) => set({ surtitre })} lectureSeule={ro} placeholder="Prochaine date" />
          <Champ etiquette="Titre de l’encart" valeur={b.titre} onChange={(titre) => set({ titre })} lectureSeule={ro} placeholder="Profession de foi" />
          <Champ etiquette="Titre de l’événement dans l’agenda" valeur={b.agenda} onChange={(agenda) => set({ agenda, motif: undefined })} lectureSeule={ro} placeholder="Profession de foi" />
          <Champ etiquette="Événement des jours d’avant (facultatif)" valeur={b.veille} onChange={(veille) => set({ veille, annexe: undefined, annexe_titre: undefined })} lectureSeule={ro} placeholder="Retraite de profession de foi" />
        </div>
        <Champ etiquette="Texte quand l’agenda n’a pas encore de date" valeur={b.sinon} onChange={(sinon) => set({ sinon })} lectureSeule={ro} placeholder="Date annoncée prochainement" />
        <p className="text-xs text-nuit-600/70">Le site prend le premier événement à venir (jusqu’à un an) dont le titre commence par ces mots, sans tenir compte des accents ni du pluriel, et affiche sa date, son heure et son lieu. L’événement des jours d’avant est cherché dans le mois qui précède.</p>
      </div>
    case 'ouverture': {
      const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']
      return <div className="space-y-2">
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="block"><span className="etiquette">Présentation</span><select className="champ" value={b.mode || 'grille'} disabled={ro} onChange={(e) => set({ mode: e.target.value })}><option value="grille">Semaine (grille, liste sur téléphone)</option><option value="encart">Encart « l’église est ouverte / fermée »</option></select></label>
          {b.mode !== 'encart' && <Champ etiquette="Titre (facultatif)" valeur={b.titre} onChange={(titre) => set({ titre })} lectureSeule={ro} />}
        </div>
        {b.mode !== 'encart' && <Champ etiquette="Texte d’introduction (facultatif)" multiligne valeur={b.texte} onChange={(texte) => set({ texte })} lectureSeule={ro} />}
        <p className="text-xs text-nuit-600/70">Les offices (messes, laudes, vêpres, adoration, chapelet, confessions) viennent de l’agenda Google. Ci-dessous, les plages d’ouverture assurées par les bénévoles. <strong>Laissez la liste vide</strong> pour reprendre celles de la page Veille orante (un seul endroit à tenir à jour).</p>
        <Liste elements={b.plages || []} onChange={(plages) => set({ plages })} nouveau={() => ({ jour: 'lundi', debut: '', fin: '' })} ajouter="Ajouter une plage" lectureSeule={ro}
          rendu={(x, m) => <div className="grid grid-cols-3 gap-2">
            <label className="block"><span className="etiquette">Jour</span><select className="champ" value={x.jour} disabled={ro} onChange={(e) => m({ ...x, jour: e.target.value })}>{JOURS.map((j) => <option key={j} value={j}>{j[0].toUpperCase() + j.slice(1)}</option>)}</select></label>
            <label className="block"><span className="etiquette">De</span><input type="time" className="champ" value={x.debut || ''} disabled={ro} onChange={(e) => m({ ...x, debut: e.target.value })} /></label>
            <label className="block"><span className="etiquette">À</span><input type="time" className="champ" value={x.fin || ''} disabled={ro} onChange={(e) => m({ ...x, fin: e.target.value })} /></label></div>} />
      </div>
    }
    case 'programme':
      return <div className="space-y-2">
        <div className="grid gap-2 sm:grid-cols-2"><Champ etiquette="Mot devant le numéro" valeur={b.prefixe} onChange={(prefixe) => set({ prefixe })} lectureSeule={ro} placeholder="Rencontre, Séance…" />
          <Champ etiquette="Note sous la frise (facultatif)" valeur={b.note} onChange={(note) => set({ note })} lectureSeule={ro} /></div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={ro} checked={!!b.historique} onChange={(e) => set({ historique: e.target.checked || undefined })} /> Frise historique (l'année en grand, rien n'est grisé)</label>
        <p className="text-xs text-nuit-600/70">{b.historique ? 'Date : « 1989 », « 2021-09 » ou « 1989-04-16 ». Laissez le mot devant le numéro vide pour ne pas numéroter.' : 'Classées par date sur le site ; la prochaine rencontre est mise en avant et les passées grisées automatiquement.'}</p>
        <Liste elements={b.items} onChange={(items) => set({ items })} nouveau={() => ({ date: '', titre: '', points: '' })} ajouter="Ajouter une rencontre" lectureSeule={ro}
          rendu={(x, m, i) => <div className="grid gap-2 sm:grid-cols-[11rem_1fr]">
            <div><span className="text-xs font-semibold text-or-700">{b.historique && !b.prefixe ? 'Étape ' + (i + 1) : (b.prefixe || 'Rencontre') + ' ' + (i + 1)}</span>{b.historique ? <Champ etiquette="Date" valeur={x.date} onChange={(date) => m({ ...x, date })} lectureSeule={ro} placeholder="1989-04-16" /> : <ChampDate etiquette="Date" heure={false} valeur={x.date} onChange={(date) => m({ ...x, date: (date || '').slice(0, 10) })} lectureSeule={ro} />}</div>
            <div className="space-y-1"><Champ etiquette="Thème" valeur={x.titre} onChange={(titre) => m({ ...x, titre })} lectureSeule={ro} />
              <Champ etiquette="Points abordés (un par ligne)" multiligne valeur={Array.isArray(x.points) ? x.points.join('\n') : (x.points || '')} onChange={(points) => m({ ...x, points })} lectureSeule={ro} /></div></div>} />
      </div>
    case 'pictos':
      return <Liste elements={b.items} onChange={(items) => set({ items: items.slice(0, 4) })} nouveau={() => ({ icone: 'croix', titre: '', texte: '' })} ajouter="Ajouter une carte" lectureSeule={ro}
        rendu={(x, m) => <div className="grid gap-2 sm:grid-cols-[9rem_1fr]">
          <label className="block"><span className="etiquette">Pictogramme</span><select className="champ" value={x.icone || 'croix'} disabled={ro} onChange={(e) => m({ ...x, icone: e.target.value })}>{PICTOS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
          <div className="space-y-1"><Champ etiquette="Titre" valeur={x.titre} onChange={(titre) => m({ ...x, titre })} lectureSeule={ro} /><Champ etiquette="Texte" multiligne valeur={x.texte} onChange={(texte) => m({ ...x, texte })} lectureSeule={ro} /></div></div>} />
    case 'citation':
      return <div className="space-y-2"><Champ etiquette="Citation" multiligne valeur={b.texte} onChange={(texte) => set({ texte })} lectureSeule={ro} />
        <Champ etiquette="Auteur ou référence (facultatif)" valeur={b.auteur} onChange={(auteur) => set({ auteur })} lectureSeule={ro} /></div>
    case 'bandeau':
      return <div className="space-y-2">
        <div className="grid gap-2 sm:grid-cols-2"><Champ etiquette="Petit titre au-dessus" valeur={b.surtitre} onChange={(surtitre) => set({ surtitre })} lectureSeule={ro} />
          <Champ etiquette="Titre" valeur={b.titre} onChange={(titre) => set({ titre })} lectureSeule={ro} /></div>
        <Champ etiquette="Texte (facultatif)" multiligne valeur={b.texte} onChange={(texte) => set({ texte })} lectureSeule={ro} />
        <Liste elements={b.choix} onChange={(choix) => set({ choix: choix.slice(0, 3) })} nouveau={() => ({ titre: '', texte: '', bouton: '', lien: '' })} ajouter="Ajouter un choix" lectureSeule={ro} horizontal
          rendu={(x, m) => <div className="space-y-1"><Champ etiquette="Titre" valeur={x.titre} onChange={(titre) => m({ ...x, titre })} lectureSeule={ro} /><Champ etiquette="Texte" valeur={x.texte} onChange={(texte) => m({ ...x, texte })} lectureSeule={ro} />
            <Champ etiquette="Bouton" valeur={x.bouton} onChange={(bouton) => m({ ...x, bouton })} lectureSeule={ro} /><div><span className="etiquette">Lien du bouton</span><ChampLien valeur={x.lien} onChange={(lien) => m({ ...x, lien })} lectureSeule={ro} /></div></div>} />
        <p className="text-xs text-nuit-600/70">Astuce : un lien « #inscription » mène au formulaire de la page qui a cette ancre ; pour Cor Unum, « #inscription-chef » coche aussi « chef de fraternité ».</p>
      </div>
    case 'boutons':
      return <Liste elements={b.boutons} onChange={(boutons) => set({ boutons })} nouveau={() => ({ texte: '', lien: '' })} ajouter="Ajouter un bouton" lectureSeule={ro}
        rendu={(x, m, i) => <div className="grid gap-2 sm:grid-cols-2"><Champ etiquette={i === 0 && b.boutons.length > 1 ? 'Texte (bouton principal)' : 'Texte du bouton'} valeur={x.texte} onChange={(texte) => m({ ...x, texte })} lectureSeule={ro} /><div><span className="etiquette">Lien</span><ChampLien valeur={x.lien} onChange={(lien) => m({ ...x, lien })} lectureSeule={ro} /></div></div>} />
    case 'encadre':
      return <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-1.5"><span className="etiquette mb-0">Fond</span>
          {[['doux', 'Rosé', '#f6ece6'], ['or', 'Sable', '#f3e8d8'], ['blanc', 'Blanc', '#ffffff'], ['bordeaux', 'Bordeaux', '#551a25']].map(([k, t, c]) => <button key={k} type="button" disabled={ro} onClick={() => set({ couleur: k })} className={`flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs ${(b.couleur || 'doux') === k ? 'border-nuit ring-1 ring-nuit' : 'border-nuit-100'}`}><span className="h-3 w-3 rounded-full border border-black/10" style={{ background: c }} />{t}</button>)}</div>
        <TexteRiche valeur={b.html} onChange={(html) => set({ html })} lectureSeule={ro} compact />
      </div>
    case 'faq':
      return <div className="space-y-3">
        <Champ etiquette="Titre (facultatif)" valeur={b.titre} onChange={(titre) => set({ titre })} lectureSeule={ro} />
        <Liste elements={b.questions} onChange={(questions) => set({ questions })} nouveau={() => ({ q: '', r: '<p></p>' })} ajouter="Ajouter une question" lectureSeule={ro}
          rendu={(x, m) => <div className="space-y-2"><Champ etiquette="Question" valeur={x.q} onChange={(q) => m({ ...x, q })} lectureSeule={ro} /><span className="etiquette">Réponse</span><TexteRiche valeur={x.r} onChange={(r) => m({ ...x, r })} lectureSeule={ro} compact /></div>} />
      </div>
    case 'fichier':
      return <ChampFichier bloc={b} set={set} lectureSeule={ro} />
    case 'audio':
      return <ChampAudio bloc={b} set={set} lectureSeule={ro} />
    case 'contact':
      return <div className="space-y-3">
        <Champ etiquette="Titre (facultatif)" valeur={b.titre} onChange={(titre) => set({ titre })} lectureSeule={ro} />
        <Liste elements={b.personnes} onChange={(personnes) => set({ personnes })} nouveau={() => ({ nom: '', role: '', email: '', telephone: '' })} ajouter="Ajouter une personne" lectureSeule={ro}
          rendu={(x, m) => <div className="grid gap-2 sm:grid-cols-2">
            <Champ etiquette="Nom" valeur={x.nom} onChange={(nom) => m({ ...x, nom })} lectureSeule={ro} />
            <Champ etiquette="Rôle" valeur={x.role} onChange={(role) => m({ ...x, role })} lectureSeule={ro} />
            <Champ etiquette="Mail" type="email" valeur={x.email} onChange={(email) => m({ ...x, email })} lectureSeule={ro} />
            <Champ etiquette="Téléphone" type="tel" valeur={x.telephone} onChange={(telephone) => m({ ...x, telephone })} lectureSeule={ro} />
            <div className="sm:col-span-2"><ChampImage src={x.photo} etiquette="Photo (facultatif)" avecAlt={false} onChange={(v) => m({ ...x, photo: v.src })} lectureSeule={ro} /></div></div>} />
        <div className="grid gap-2 sm:grid-cols-2">
          <Champ etiquette="Lieu (facultatif)" valeur={b.lieu?.nom} onChange={(nom) => set({ lieu: { ...(b.lieu || {}), nom } })} lectureSeule={ro} placeholder="Église Saint-Louis-en-ville" />
          <Champ etiquette="Adresse" valeur={b.lieu?.adresse} onChange={(adresse) => set({ lieu: { ...(b.lieu || {}), adresse } })} lectureSeule={ro} aide="Un bouton « Itinéraire » ouvre le plan." />
        </div>
      </div>
    case 'prochaines':
      return <div className="space-y-2">
        <Champ etiquette="Titre" valeur={b.titre} onChange={(titre) => set({ titre })} lectureSeule={ro} />
        <Champ etiquette="Mots de l'agenda" valeur={(b.motifs || []).join(', ')} lectureSeule={ro}
          onChange={(v) => set({ motifs: v.split(',').map((m) => m.trim()).filter(Boolean), recherche: b.recherche || v.split(',')[0]?.trim() || '' })}
          aide="Les événements dont le titre contient l'un de ces mots (sans accents, séparés par des virgules). Ex. : catechisme, pas de catechisme. Le bloc reste caché s'il n'y a aucune date." />
        <Champ etiquette="Petite note (facultatif)" valeur={b.note} onChange={(note) => set({ note })} lectureSeule={ro} placeholder="Rendez-vous à 19h30 au presbytère" />
      </div>
    case 'integration': case 'video': {
      const u = b.url || b.src || ''
      const genre = /youtu/.test(u) ? 'Vidéo YouTube' : /helloasso/.test(u) ? 'Formulaire HelloAsso' : /google\.[a-z.]+\/maps|maps\.app|goo\.gl\/maps/.test(u) ? 'Plan Google Maps' : u ? 'Page intégrée' : ''
      return <div className="space-y-2">
        <Champ etiquette="Lien" valeur={u} onChange={(url) => onChange({ type: 'integration', url, titre: b.titre, hauteur: b.hauteur })} lectureSeule={ro} placeholder="https://www.youtube.com/watch?v=…, https://www.helloasso.com/…, https://maps.app.goo.gl/…" aide={genre ? '✓ ' + genre : 'Collez le lien d\'une vidéo YouTube, d\'un formulaire HelloAsso ou d\'un plan Google Maps.'} />
        <div className="grid gap-2 sm:grid-cols-2"><Champ etiquette="Titre (pour l'accessibilité)" valeur={b.titre} onChange={(titre) => set({ titre })} lectureSeule={ro} />
          {!/youtu/.test(u) && <Champ etiquette="Hauteur (pixels)" type="number" valeur={b.hauteur} onChange={(hauteur) => set({ hauteur })} lectureSeule={ro} placeholder="automatique" />}</div>
      </div>
    }
    case 'reutilisable':
      return <label className="block"><span className="etiquette">Bloc réutilisable</span>
        <select className="champ" value={b.ref || ''} disabled={ro} onChange={(e) => set({ ref: e.target.value })}>
          <option value="">— choisir —</option>
          {(listes?.blocs || []).map((x) => <option key={x.slug} value={x.slug}>{x.titre || x.slug}</option>)}
        </select>
        <span className="mt-1 block text-xs text-nuit-600/70">Il se modifie dans « Blocs réutilisables » : la modification vaut pour toutes les pages qui l'utilisent.</span></label>
    case 'separateur':
      return <p className="text-sm text-nuit-600/70">Un trait fin entre deux parties de la page.</p>
    case 'html':
      return <div className="space-y-2">
        <label className="block"><span className="etiquette">HTML</span>
          <textarea className="champ min-h-[180px] font-mono text-xs" spellCheck={false} value={b.html || ''} readOnly={ro} placeholder={'<div class="mon-bloc">…</div>'} onChange={(e) => onChange({ ...b, html: e.target.value })} /></label>
        <label className="block"><span className="etiquette">CSS (facultatif)</span>
          <textarea className="champ min-h-[110px] font-mono text-xs" spellCheck={false} value={b.css || ''} readOnly={ro} placeholder={'.mon-bloc { … }'} onChange={(e) => onChange({ ...b, css: e.target.value })} /></label>
        <p className="text-xs text-nuit-600/70">Le code est collé tel quel dans la page. Le CSS s'applique à toute la page : préfixez vos règles par une classe propre au bloc (ex. <code>.mon-bloc</code>). Les scripts ne s'exécutent pas dans l'aperçu, seulement sur le site publié.</p>
      </div>
    case 'agenda':
      return <p className="text-sm text-nuit-600">L'agenda complet (semaine, mois, recherche), lu dans l'agenda Google de la paroisse.</p>
    case 'formulaire': {
      const cle = b.formulaire || (b.champs ? 'contact' : 'contact'), f = FORMULAIRES_SITE.find((x) => x.cle === cle) || FORMULAIRES_SITE[2]
      return <div className="space-y-2">
        <label className="block"><span className="etiquette">Formulaire</span>
          <select className="champ" value={cle} disabled={ro} onChange={(e) => onChange({ type: 'formulaire', formulaire: e.target.value, replie: b.replie, ancre: b.ancre })}>
            <optgroup label="Inscriptions par e-mail">{FORMULAIRES_SITE.filter((x) => x.genre === 'brevo').map((x) => <option key={x.cle} value={x.cle}>{x.nom}</option>)}</optgroup>
            <optgroup label="Message">{FORMULAIRES_SITE.filter((x) => x.genre === 'contact' || x.genre === 'question').map((x) => <option key={x.cle} value={x.cle}>{x.nom}</option>)}</optgroup>
            <optgroup label="Adoration">{FORMULAIRES_SITE.filter((x) => x.genre === 'quarante').map((x) => <option key={x.cle} value={x.cle}>{x.nom}</option>)}</optgroup>
            <optgroup label="Demandes (le secrétariat envoie ensuite le formulaire complet)">{FORMULAIRES_SITE.filter((x) => x.genre === 'demande').map((x) => <option key={x.cle} value={x.cle}>{x.nom}</option>)}</optgroup>
          </select>
          <span className="mt-1 block text-xs text-nuit-600/70">{f.genre === 'quarante' ? 'Les heures d\'adoration des 40 Heures. Inscriptions, heures fermées et ouverture se règlent dans l\'appli, page « 40 Heures ».' : f.genre === 'brevo' ? 'L\'adresse e-mail est ajoutée à la liste Brevo correspondante.' : f.genre === 'question' ? 'La question arrive dans le Courrier de l\'appli, non lue, avec le libellé « Questions » (rappel demandé : numéro en tête). On répond directement à la personne.' : f.genre === 'contact' ? 'Le message arrive dans le Courrier de l\'appli, non lu, avec le libellé « Site web ». On répond directement à la personne.' : 'Le site demande l\'essentiel (nom, e-mail, téléphone, prénom de l\'enfant ou des fiancés, date souhaitée, message). La demande arrive dans Formulaires → Demandes du site ; le secrétariat envoie ensuite le formulaire complet.'}</span></label>
        {f.genre !== 'quarante' && <div className="grid gap-2 sm:grid-cols-2">
          <Champ etiquette="Titre" valeur={b.titre} onChange={(titre) => set({ titre })} lectureSeule={ro} placeholder={f.titre} />
          <Champ etiquette="Phrase d'introduction" valeur={b.intro} onChange={(intro) => set({ intro })} lectureSeule={ro} placeholder={f.intro} />
        </div>}
        {f.genre === 'contact' && <label className="block"><span className="etiquette">Objet choisi d'avance</span>
          <select className="champ" value={b.objet || ''} disabled={ro} onChange={(e) => set({ objet: e.target.value })}>
            <option value="">— aucun (la personne choisit) —</option>{OBJETS_CONTACT.map((o) => <option key={o}>{o}</option>)}
          </select></label>}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!b.replie} disabled={ro} onChange={(e) => set({ replie: e.target.checked })} />Replié : une carte « Remplir le formulaire » qu'on ouvre (utile quand la page en a plusieurs)</label>
        {b.replie && <div className="grid gap-2 sm:grid-cols-2">
          <Champ etiquette="Titre de la carte" valeur={b.titre_replie} onChange={(titre_replie) => set({ titre_replie })} lectureSeule={ro} placeholder={f.titre || f.nom} />
          <Champ etiquette="Petite phrase" valeur={b.texte_replie} onChange={(texte_replie) => set({ texte_replie })} lectureSeule={ro} placeholder="Pour les jeunes en 3e" />
        </div>}
        <Champ etiquette="Ancre (facultatif)" valeur={b.ancre} onChange={(ancre) => set({ ancre: ancre.replace(/[^\w-]/g, '-') })} lectureSeule={ro} placeholder="inscription" aide={b.ancre ? `Lien direct : …/#${b.ancre} (le formulaire s'ouvre tout seul)` : 'Pour faire un lien direct vers ce formulaire.'} />
      </div>
    }
    case 'appel': {
      const u = b.lien || '', service = /helloasso/.test(u) ? 'HelloAsso' : /docs\.google\.com\/forms|forms\.gle/.test(u) ? 'Google Forms' : ''
      return <div className="space-y-2">
        <div className="grid gap-2 sm:grid-cols-2">
          <Champ etiquette="Titre" valeur={b.titre} onChange={(titre) => set({ titre })} lectureSeule={ro} placeholder="Faire un don" />
          <Champ etiquette="Texte du bouton" valeur={b.bouton} onChange={(bouton) => set({ bouton })} lectureSeule={ro} placeholder="Je fais un don" />
        </div>
        <Champ etiquette="Texte" multiligne valeur={b.texte} onChange={(texte) => set({ texte })} lectureSeule={ro} />
        <div><span className="etiquette">Lien du bouton</span><ChampLien valeur={u} onChange={(lien) => set({ lien })} lectureSeule={ro} placeholder="https://www.helloasso.com/…, https://forms.gle/…" />
          <span className="mt-0.5 block text-xs text-nuit-600/70">{service ? '✓ ' + service + ' : s\'ouvre dans un nouvel onglet.' : 'Un formulaire HelloAsso, Google Forms, ou n\'importe quelle page.'}</span></div>
        <div className="grid gap-2 sm:grid-cols-2">
          <Champ etiquette="Petite note" valeur={b.note} onChange={(note) => set({ note })} lectureSeule={ro} placeholder={service === 'HelloAsso' ? 'Paiement sécurisé sur HelloAsso' : service ? 'Formulaire Google : s\'ouvre dans un nouvel onglet' : 'facultatif'} />
          <label className="block"><span className="etiquette">Pictogramme</span>
            <select className="champ" value={b.icone || ''} disabled={ro} onChange={(e) => set({ icone: e.target.value || undefined })}>
              <option value="">Automatique</option><option value="coeur">Cœur</option><option value="paiement">Carte de paiement</option><option value="formulaire">Formulaire</option><option value="livre">Livre</option><option value="courrier">Lettre</option><option value="croix">Croix</option>
            </select></label>
        </div>
        <Champ etiquette="Ancre (facultatif)" valeur={b.ancre} onChange={(ancre) => set({ ancre: ancre.replace(/[^\w-]/g, '-') })} lectureSeule={ro} placeholder="don" />
      </div>
    }
    default:
      return <p className="text-sm text-nuit-600">Bloc « {b.type} ».</p>
  }
}

function ChampFichier({ bloc: b, set, lectureSeule }) {
  const notifier = useNotif()
  const [envoi, setEnvoi] = useState(false)
  const envoyer = async (f) => {
    if (!f) return
    if (f.size > 15 * 1024 * 1024) { notifier('Fichier trop lourd (15 Mo au plus).', 'erreur'); return }
    setEnvoi(true)
    try {
      const r = await siteApi('envoyer', { dossier: 'fichiers', nom: f.name, base64: await blobEnBase64(f) })
      const t = f.size < 1048576 ? Math.round(f.size / 1024) + ' Ko' : (f.size / 1048576).toFixed(1).replace('.', ',') + ' Mo'
      set({ src: r.src, taille: t, titre: b.titre || f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ') })
    } catch (e) { notifier(e.message, 'erreur') } finally { setEnvoi(false) }
  }
  return <div className="space-y-2">
    <div className="flex flex-wrap items-center gap-2">
      {!lectureSeule && <label className="btn-clair cursor-pointer">{envoi ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}{b.src ? 'Remplacer le fichier' : 'Envoyer un fichier'}<input type="file" hidden accept=".pdf,.doc,.docx,.odt,.xls,.xlsx,.ppt,.pptx,.mp3" onChange={(e) => envoyer(e.target.files[0])} /></label>}
      {b.src && <span className="text-sm text-nuit-600">{b.src.split('/').pop()} {b.taille && `· ${b.taille}`}</span>}
    </div>
    <Champ etiquette="Titre affiché" valeur={b.titre} onChange={(titre) => set({ titre })} lectureSeule={lectureSeule} placeholder="Bulletin d'inscription 2026-2027" />
  </div>
}

/** Bloc « Audio » : une série des Sons (tous ses épisodes) ou un seul épisode. */
function ChampAudio({ bloc: b, set, lectureSeule: ro }) {
  const { valeur } = useSite()
  const series = (valeur('sons') || {}).series || []
  const serie = series.find((s) => s.id === b.serie)
  if (!series.length) return <p className="text-sm text-nuit-600">Aucune série pour l'instant : créez-la et envoyez ses épisodes dans <Link to="/site/sons" className="underline">Sons</Link>.</p>
  return <div className="space-y-2">
    <div className="grid gap-2 sm:grid-cols-2">
      <label className="block"><span className="etiquette">Série</span>
        <select className="champ" value={b.serie || ''} disabled={ro} onChange={(e) => set({ serie: e.target.value, episode: '' })}>
          <option value="">— choisir —</option>{series.map((s) => <option key={s.id} value={s.id}>{s.titre || s.id}</option>)}</select></label>
      <label className="block"><span className="etiquette">Épisodes</span>
        <select className="champ" value={b.episode || ''} disabled={ro || !serie} onChange={(e) => set({ episode: e.target.value })}>
          <option value="">Toute la série ({(serie?.episodes || []).length})</option>{(serie?.episodes || []).map((e, i) => <option key={e.id} value={e.id}>{serie.ordre !== 'recent' ? i + 1 + '. ' : ''}{e.titre}</option>)}</select></label>
    </div>
    <div className="grid gap-2 sm:grid-cols-2">
      <Champ etiquette="Titre (vide : celui de la série)" valeur={b.titre} onChange={(titre) => set({ titre })} lectureSeule={ro} placeholder={serie?.titre} />
      {!b.episode && <Champ etiquette="Épisodes montrés d'abord" type="number" min="1" valeur={b.nombre ?? 10} onChange={(n) => set({ nombre: Math.max(1, +n || 10) })} lectureSeule={ro} aide="Les autres derrière « Afficher les autres épisodes »." />}
    </div>
    {serie && <Link to="/site/sons" className="inline-block text-xs underline">Modifier la série et ses épisodes →</Link>}
  </div>
}
