// Sections de l'accueil : ordre, affichage, titres et réglages de chaque section, blocs libres.
import { useState } from 'react'
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Eye, EyeOff, Plus, Trash2 } from 'lucide-react'
import { Interrupteur } from '../ui.jsx'
import EditeurBlocs from './EditeurBlocs.jsx'
import { Champ, ChampLien, Liste } from './Champs.jsx'

export const ICONES = [['croix', 'Croix'], ['eau', 'Eau (baptême)'], ['anneaux', 'Alliances'], ['maison', 'Maison'], ['livre', 'Livre'], ['coeur', 'Cœur'], ['horloge', 'Horloge'], ['lieu', 'Lieu'], ['tel', 'Téléphone'], ['textes', 'Missel'], ['loupe', 'Loupe']]

// Mêmes valeurs par défaut que le site (gabarit/rendu.mjs, SECTIONS_ACCUEIL)
export const TYPES = {
  actions: { nom: 'Les actions', titre: 'Que souhaitez-vous faire ?' },
  annonces: { nom: 'Annonces du secrétariat', titre: 'Annonces de la paroisse', lienTexte: 'Toutes les annonces →' },
  avenir: { nom: 'À venir (agenda)', titre: 'À venir', lienTexte: 'Horaires et agenda complets →' },
  visite: { nom: 'Première visite et Nous trouver', titre: 'Première visite ?', texte: 'Vous découvrez la messe selon le missel traditionnel ? Apprenez à utiliser le missel, à comprendre les gestes et à répondre en latin.', boutons: [{ texte: 'Apprendre à suivre la messe', lien: '/suivre-la-messe/' }, { texte: 'Se faire connaître', lien: '/premiere-visite/' }], lieuTitre: 'Nous trouver', lieuBouton: 'Itinéraire' },
  actualites: { nom: 'Actualités', titre: 'Actualités', lienTexte: 'Tous les articles →', nombre: 10 },
  lettre: { nom: 'Lettre du dimanche', titre: 'La lettre du dimanche', texte: 'Un e-mail par semaine. Désinscription en un clic.', bouton: 'Recevoir la lettre' },
  blocs: { nom: 'Blocs libres', titre: '' },
}

/** Liste des sections ; un ancien accueil (zones de blocs fixes) est converti. */
export function sectionsDe(a) {
  if (Array.isArray(a.sections) && a.sections.length) return a.sections
  const B = a.blocs || {}, z = (k) => (B[k] && B[k].length ? [{ type: 'blocs', blocs: B[k] }] : [])
  return [...z('haut'), { type: 'actions' }, { type: 'annonces' }, ...z('apresActions'), { type: 'avenir' }, { type: 'visite' }, ...z('apresVisite'), { type: 'actualites' }, ...z('apresActualites'), { type: 'lettre' }]
}

const val = (x, k) => (x[k] !== undefined ? x[k] : TYPES[x.type][k])

function Reglages({ x, m, ro, actions, setActions }) {
  const champ = (k, etiquette, aide, props = {}) => <Champ etiquette={etiquette} aide={aide} valeur={val(x, k) ?? ''} lectureSeule={ro} onChange={(v) => m({ ...x, [k]: v })} {...props} />
  const titre = champ('titre', 'Titre de la section', 'Vide : pas de titre')
  switch (x.type) {
    case 'actions':
      return <>{titre}
        <div><span className="etiquette">Les actions</span>
          <Liste elements={actions} lectureSeule={ro} ajouter="Ajouter une action" nouveau={() => ({ icone: 'croix', titre: '', texte: '', lien: '' })} onChange={setActions}
            rendu={(c, mm) => <div className="grid gap-2 sm:grid-cols-2">
              <label className="block"><span className="etiquette">Icône</span><select className="champ" value={c.icone} disabled={ro} onChange={(e) => mm({ ...c, icone: e.target.value })}>{ICONES.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
              <Champ etiquette="Titre" valeur={c.titre} lectureSeule={ro} onChange={(t) => mm({ ...c, titre: t })} />
              <Champ etiquette="Petit texte" valeur={c.texte} lectureSeule={ro} onChange={(t) => mm({ ...c, texte: t })} />
              <div><span className="etiquette">Lien</span><ChampLien valeur={c.lien} lectureSeule={ro} onChange={(l) => mm({ ...c, lien: l })} /></div>
              <div className="sm:col-span-2"><span className="etiquette">Choix au survol (facultatif)</span>
                <p className="mb-1.5 text-xs text-nuit-600/70">2 ou 3 choix : au survol (ordinateur) ou au toucher (téléphone), le petit texte laisse place à ces boutons, et la carte ne mène plus au lien ci-dessus. Ex. Baptême : « Enfant » et « Adulte ».</p>
                <Liste elements={c.choix || []} lectureSeule={ro} max={3} ajouter="Ajouter un choix" nouveau={() => ({ texte: '', lien: '' })} onChange={(ch) => mm({ ...c, choix: ch.length ? ch : undefined })}
                  rendu={(o, mo) => <div className="grid gap-2 sm:grid-cols-2">
                    <Champ etiquette="Texte du bouton" valeur={o.texte} lectureSeule={ro} onChange={(t) => mo({ ...o, texte: t })} />
                    <div><span className="etiquette">Lien</span><ChampLien valeur={o.lien} lectureSeule={ro} onChange={(l) => mo({ ...o, lien: l })} /></div></div>} />
                {(c.choix || []).length === 1 && <p className="mt-1 text-xs text-amber-700">Un seul choix : il faut en ajouter un deuxième pour qu'ils s'affichent.</p>}
              </div></div>} />
        </div></>
    case 'annonces':
      return <>{titre}{champ('lienTexte', 'Lien vers toutes les annonces', 'Vide : pas de lien')}<p className="text-xs text-nuit-600/70">Les annonces actives du secrétariat, triées par date. Section cachée s'il n'y en a aucune.</p></>
    case 'avenir':
      return <>{titre}{champ('lienTexte', 'Lien vers l\'agenda', 'Vide : pas de lien')}<p className="text-xs text-nuit-600/70">Les prochains rendez-vous de l'agenda.</p></>
    case 'actualites':
      return <>{titre}{champ('lienTexte', 'Lien vers tous les articles', 'Vide : pas de lien')}
        <label className="block"><span className="etiquette">Nombre d'articles affichés</span><input type="number" min="1" max="30" className="champ w-28" disabled={ro} value={val(x, 'nombre')} onChange={(e) => m({ ...x, nombre: Math.max(1, +e.target.value || 1) })} /></label></>
    case 'lettre':
      return <>{titre}{champ('texte', 'Phrase', '', { multiligne: true })}{champ('bouton', 'Texte du bouton')}
        <div className="flex items-center justify-between"><span className="text-sm">Lien « Rejoindre la communauté WhatsApp »</span><Interrupteur actif={x.whatsapp !== false} disabled={ro} onChange={(v) => m({ ...x, whatsapp: v })} /></div></>
    case 'visite':
      return <>
        <div className="text-sm font-medium">Carte de gauche</div>
        {titre}{champ('texte', 'Texte', '', { multiligne: true })}
        <div><span className="etiquette">Boutons</span>
          <Liste elements={val(x, 'boutons')} lectureSeule={ro} ajouter="Ajouter un bouton" nouveau={() => ({ texte: '', lien: '' })} onChange={(boutons) => m({ ...x, boutons })}
            rendu={(b, mm) => <div className="grid gap-2 sm:grid-cols-2"><input className="champ" placeholder="Texte" value={b.texte} disabled={ro} onChange={(e) => mm({ ...b, texte: e.target.value })} /><ChampLien valeur={b.lien} lectureSeule={ro} onChange={(l) => mm({ ...b, lien: l })} /></div>} />
        </div>
        <div className="pt-1 text-sm font-medium">Carte de droite (lieu)</div>
        {champ('lieuTitre', 'Titre')}
        {champ('lieuNom', 'Nom du lieu', 'Vide : l\'église du site', { placeholder: 'Église Saint-Louis-en-ville' })}
        {champ('lieuAdresse', 'Adresse', 'Vide : l\'adresse du site', { placeholder: '11 rue Saint-Louis, 67000 Strasbourg' })}
        {champ('lieuBouton', 'Texte du bouton itinéraire', 'Vide : pas de bouton')}
      </>
    case 'blocs':
      return <>{champ('titre', 'Titre (facultatif)')}<EditeurBlocs blocs={x.blocs || []} lectureSeule={ro} onChange={(blocs) => m({ ...x, blocs })} /></>
    default: return null
  }
}

export default function SectionsAccueil({ a, changer, ro }) {
  const l = sectionsDe(a)
  const [ouverte, setOuverte] = useState(null)
  const [choix, setChoix] = useState('')
  const ecrire = (n) => changer((x) => { x.sections = n; delete x.blocs })
  const maj = (i, v) => ecrire(l.map((x, j) => (j === i ? v : x)))
  const bouger = (i, d) => { const n = l.slice(); const [x] = n.splice(i, 1); n.splice(i + d, 0, x); ecrire(n); if (ouverte === i) setOuverte(i + d) }
  const retirer = (i) => { ecrire(l.filter((_, j) => j !== i)); setOuverte(null) }
  const libres = Object.keys(TYPES).filter((t) => t === 'blocs' || !l.some((x) => x.type === t))
  const ajouter = () => { if (!choix) return; ecrire([...l, choix === 'blocs' ? { type: 'blocs', blocs: [] } : { type: choix }]); setOuverte(l.length); setChoix('') }
  return (
    <div className="space-y-2">
      <p className="text-xs text-nuit-600/70">Sous la grande photo, dans cet ordre. L'œil masque une section sans la supprimer.</p>
      {l.map((x, i) => {
        const T = TYPES[x.type] || { nom: x.type }, titre = val(x, 'titre')
        return <div key={i} className={`rounded-lg border border-nuit-100/80 ${x.masque ? 'bg-nuit-50/60 opacity-70' : 'bg-white'}`}>
          <div className="flex items-center gap-1 px-2 py-1.5">
            <button type="button" className="flex min-w-0 flex-1 items-center gap-2 py-1 text-left" onClick={() => setOuverte(ouverte === i ? null : i)}>
              {ouverte === i ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}
              <span className="min-w-0"><span className="block truncate text-sm font-medium">{T.nom}</span>{titre && x.type !== 'blocs' ? <span className="block truncate text-xs text-nuit-600/70">« {titre} »</span> : x.type === 'blocs' ? <span className="block truncate text-xs text-nuit-600/70">{(x.blocs || []).length} bloc(s){titre ? ' · ' + titre : ''}</span> : null}</span>
            </button>
            {!ro && <>
              <button type="button" className="btn-icone p-1.5" title={x.masque ? 'Afficher' : 'Masquer'} onClick={() => maj(i, { ...x, masque: !x.masque || undefined })}>{x.masque ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
              <button type="button" className="btn-icone p-1.5" title="Monter" disabled={i === 0} onClick={() => bouger(i, -1)}><ArrowUp className="h-4 w-4" /></button>
              <button type="button" className="btn-icone p-1.5" title="Descendre" disabled={i === l.length - 1} onClick={() => bouger(i, 1)}><ArrowDown className="h-4 w-4" /></button>
              <button type="button" className="btn-icone p-1.5 text-red-700" title="Supprimer la section" onClick={() => retirer(i)}><Trash2 className="h-4 w-4" /></button>
            </>}
          </div>
          {ouverte === i && <div className="space-y-3 border-t border-nuit-100/70 p-3">
            <Reglages x={x} m={(v) => maj(i, v)} ro={ro} actions={a.actions || []} setActions={(act) => changer((y) => { y.actions = act; y.sections = sectionsDe(y); delete y.blocs })} />
          </div>}
        </div>
      })}
      {!ro && <div className="flex gap-2">
        <select className="champ flex-1" value={choix} onChange={(e) => setChoix(e.target.value)}>
          <option value="">Ajouter une section…</option>
          {libres.map((t) => <option key={t} value={t}>{TYPES[t].nom}</option>)}
        </select>
        <button type="button" className="btn-clair" disabled={!choix} onClick={ajouter}><Plus className="h-4 w-4" />Ajouter</button>
      </div>}
    </div>
  )
}
