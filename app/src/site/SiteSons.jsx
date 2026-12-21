// Sons du site (podcasts, contes) : séries et épisodes, envoi des MP3 (allégés si besoin), écoute, fichiers du dépôt des sons.
// Le catalogue est l'élément « sons » (brouillon puis publication, comme les pages) ; les blocs « Audio » des pages s'y réfèrent.
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowLeft, ArrowUp, ChevronDown, ChevronRight, EyeOff, FolderOpen, Headphones, Loader2, Lock, Plus, Send, Trash2, Upload, CheckCircle2, AlertTriangle, Clock, Globe, Eye, ExternalLink, Users } from 'lucide-react'
import { Interrupteur, Modale, Vide, taille, useConfirmer, useNotif, dateCourte } from '../ui.jsx'
import { BoutonEcouter, dureeCourte } from '../lecteur.jsx'
import { useSite, useVerrou } from './contexte.jsx'
import { Champ, ChampDate, ChampImage, NomPhoto, urlImage } from './Champs.jsx'
import Apercu from './Apercu.jsx'
import { SITE_URL, blobEnBase64, siteApi, slugifier, nomSansExtension, altSuggere } from './donnees.js'
import { SONS_MAX, SONS_VIDE, ORDRES, THEMES_AUDIO, idCourt, aujourdhui, pistesDe, dureeFichier, allegerMp3 } from './sons.js'

/** Sons envoyés pendant la session : écoutés depuis l'appareil (le dépôt met environ une minute à les mettre en ligne). */
export const sonsLocaux = {}

export default function SiteSons() {
  const { valeur, enregistrer, estModifie, publie } = useSite()
  const verrou = useVerrou('sons')
  const ro = verrou.lectureSeule
  const cat = valeur('sons') || SONS_VIDE
  const [choisie, setChoisie] = useState(null)
  const [nouvelle, setNouvelle] = useState(false)
  const changer = (fn) => enregistrer('sons', (x) => { x = x && x.series ? x : { series: [] }; fn(x); return x }, { titre: 'Sons (podcasts, contes)' })
  const serie = cat.series.find((s) => s.id === choisie)

  return (
    <NomPhoto.Provider value={{ base: serie ? serie.id : 'audios', etiquettes: ['Art sacré'] }}>
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {serie ? <button className="btn-icone" onClick={() => setChoisie(null)} aria-label="Toutes les séries"><ArrowLeft className="h-5 w-5" /></button> : <Link to="/site" className="btn-icone" aria-label="Pages du site"><ArrowLeft className="h-5 w-5" /></Link>}
        <div className="min-w-0 flex-1">
          <h1 className="font-titre text-2xl font-semibold text-nuit">{serie ? serie.titre || 'Série sans titre' : 'Sons : podcasts et contes'}</h1>
          <div className="text-xs text-nuit-600/80">{estModifie('sons') ? 'Brouillon · pas encore publié sur le site' : 'Publié · à jour'}</div>
        </div>
        {!serie && !ro && <button className="btn-or" onClick={() => setNouvelle(true)}><Plus className="h-4 w-4" />Nouvelle série</button>}
        <Link to="/site/publier?c=sons" className="btn-clair"><Send className="h-4 w-4" />Publier</Link>
      </div>
      {verrou.autre && <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg bg-or-50 px-3 py-2 text-sm"><Lock className="h-4 w-4" /><span className="flex-1"><strong>{verrou.autre.nom}</strong> modifie les sons.</span><button className="btn-clair py-1" onClick={verrou.lireSeulement}>Lire seulement</button><button className="btn-principal py-1" onClick={verrou.reprendre}>Reprendre la main</button></div>}

      {serie
        ? <Serie serie={serie} ro={ro} changer={changer} publie={publie} onSupprimee={() => setChoisie(null)} />
        : <>
          {!cat.series.length ? <Vide icone={Headphones} texte="Aucune série. Créez-en une (« Les saints d'Alsace », « Contes de Noël »…), envoyez ses épisodes, puis placez-la dans une page avec le bloc « Audio »." />
            : <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {cat.series.map((s) => {
                const n = (s.episodes || []).length, caches = (s.episodes || []).filter((e) => e.masque).length
                return <button key={s.id} onClick={() => setChoisie(s.id)} className="carte flex items-center gap-3 p-3 text-left transition hover:border-or hover:shadow-md">
                  {s.image ? <img src={urlImage(s.image, publie)} alt="" className="h-16 w-16 shrink-0 rounded-lg object-cover" /> : <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg bg-or-50 text-or-600"><Headphones className="h-7 w-7" /></span>}
                  <span className="min-w-0"><span className="block truncate font-titre text-lg font-semibold text-nuit">{s.titre || 'Série sans titre'}</span>
                    <span className="block text-xs text-nuit-600">{n} épisode{n > 1 ? 's' : ''}{caches ? ` · ${caches} masqué${caches > 1 ? 's' : ''}` : ''}</span>
                    <span className="block text-xs text-nuit-600/70">{s.ordre === 'recent' ? 'Le plus récent d\'abord' : 'Numérotée'}</span></span>
                </button>
              })}
            </div>}
          <Amis cat={cat} ro={ro} changer={changer} />
          <PageAudios cat={cat} ro={ro} changer={changer} />
          <FichiersDepot cat={cat} />
        </>}
      {nouvelle && <NouvelleSerie cat={cat} onFermer={() => setNouvelle(false)} onCreer={(s) => { changer((x) => { x.series.push(s) }); setNouvelle(false); setChoisie(s.id) }} />}
    </div>
    </NomPhoto.Provider>
  )
}

function NouvelleSerie({ cat, onFermer, onCreer }) {
  const [titre, setTitre] = useState('')
  const [ordre, setOrdre] = useState('numerote')
  const base = slugifier(titre).slice(0, 50)
  let id = base, k = 2; while ([...cat.series, ...(cat.amis || [])].some((s) => s.id === id)) id = base + '-' + k++
  return <Modale titre="Nouvelle série" onFermer={onFermer} pied={<><button className="btn-clair" onClick={onFermer}>Annuler</button><button className="btn-principal" disabled={!titre.trim()} onClick={() => onCreer({ id, titre: titre.trim(), description: '', image: '', ordre, episodes: [] })}>Créer la série</button></>}>
    <div className="space-y-3">
      <label className="block"><span className="etiquette">Titre</span><input className="champ" autoFocus value={titre} onChange={(e) => setTitre(e.target.value)} placeholder="Les saints d'Alsace" /></label>
      <div><span className="etiquette">Ordre des épisodes</span>{ORDRES.map(([k2, t]) => <label key={k2} className="flex items-center gap-2 py-1 text-sm"><input type="radio" checked={ordre === k2} onChange={() => setOrdre(k2)} />{t}</label>)}</div>
    </div>
  </Modale>
}

function Serie({ serie, ro, changer, publie, onSupprimee }) {
  const confirmer = useConfirmer()
  const [ouvert, setOuvert] = useState(null)
  const maj = (champs) => changer((x) => { Object.assign(x.series.find((s) => s.id === serie.id), champs) })
  const majEp = (id, champs) => changer((x) => { const s = x.series.find((y) => y.id === serie.id); Object.assign(s.episodes.find((e) => e.id === id), champs) })
  const bouger = (i, d) => changer((x) => { const l = x.series.find((y) => y.id === serie.id).episodes; const [e] = l.splice(i, 1); l.splice(i + d, 0, e) })
  const eps = serie.episodes || []
  const pistes = pistesDe(serie, { tous: true, urlImage: (s) => urlImage(s, publie) }).map((p) => ({ ...p, src: sonsLocaux[p.src] || p.src }))
  const indexPiste = (id) => pistes.findIndex((p) => p.id === id)
  const auj = aujourdhui()
  const supprimerEp = async (e) => {
    if (!(await confirmer({ titre: 'Retirer cet épisode ?', texte: `« ${e.titre} » disparaîtra du site à la prochaine publication. Le fichier reste dans le dépôt des sons : vous pourrez le supprimer ensuite (« Fichiers du dépôt »).`, bouton: 'Retirer', danger: true }))) return
    changer((x) => { const s = x.series.find((y) => y.id === serie.id); s.episodes = s.episodes.filter((y) => y.id !== e.id) })
  }
  const supprimerSerie = async () => {
    if (!(await confirmer({ titre: 'Supprimer la série ?', texte: `« ${serie.titre} » et ses ${eps.length} épisode(s) disparaîtront du site à la prochaine publication, ainsi que les blocs « Audio » qui la montrent. Les fichiers restent dans le dépôt des sons.`, bouton: 'Supprimer', danger: true }))) return
    changer((x) => { x.series = x.series.filter((s) => s.id !== serie.id) }); onSupprimee()
  }
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <section className="order-2 lg:order-1">
        <Envoi serie={serie} ro={ro} onAjouts={(l) => changer((x) => { const s = x.series.find((y) => y.id === serie.id); s.episodes = serie.ordre === 'recent' ? [...l.slice().reverse(), ...s.episodes] : [...s.episodes, ...l] })} />
        {!eps.length ? <Vide icone={Headphones} texte="Aucun épisode : envoyez un ou plusieurs fichiers MP3." />
          : <ol className="carte divide-y divide-nuit-100/70 overflow-hidden">
            {eps.map((e, i) => {
              const prog = e.date && e.date > auj, o = ouvert === e.id
              return <li key={e.id} className={e.masque ? 'bg-nuit-50/50' : ''}>
                <div className="flex items-center gap-2 px-3 py-2">
                  <BoutonEcouter pistes={pistes} i={indexPiste(e.id)} />
                  <button className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={() => setOuvert(o ? null : e.id)}>
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{serie.ordre !== 'recent' && <span className="text-nuit-600/70">{i + 1}. </span>}{e.titre || 'Sans titre'}</span>
                      <span className="flex flex-wrap items-center gap-x-2 text-xs text-nuit-600/80">{dureeCourte(e.duree)}{e.date && <span>{dateCourte(e.date)}</span>}{e.taille ? <span>{taille(e.taille)}</span> : null}
                        {e.masque && <span className="flex items-center gap-0.5 rounded bg-nuit-50 px-1.5"><EyeOff className="h-3 w-3" />masqué</span>}
                        {prog && !e.masque && <span className="flex items-center gap-0.5 rounded bg-nuit-50 px-1.5"><Clock className="h-3 w-3" />programmé</span>}</span></span>
                    {o ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}
                  </button>
                  {!ro && <span className="flex shrink-0">
                    <button className="btn-icone p-1" title="Monter" disabled={i === 0} onClick={() => bouger(i, -1)}><ArrowUp className="h-4 w-4" /></button>
                    <button className="btn-icone p-1" title="Descendre" disabled={i === eps.length - 1} onClick={() => bouger(i, 1)}><ArrowDown className="h-4 w-4" /></button>
                  </span>}
                </div>
                {o && <div className="space-y-2 border-t border-nuit-100/60 bg-white px-3 py-3">
                  <Champ etiquette="Titre" valeur={e.titre} lectureSeule={ro} onChange={(titre) => majEp(e.id, { titre })} />
                  <Champ etiquette="Présentation (facultatif)" multiligne valeur={e.description} lectureSeule={ro} onChange={(description) => majEp(e.id, { description })} />
                  <div className="grid gap-2 sm:grid-cols-2">
                    <ChampDate etiquette="Date de parution" heure={false} valeur={e.date} lectureSeule={ro} onChange={(date) => majEp(e.id, { date })} aide="Date à venir : l'épisode paraît ce jour-là." />
                    <div><span className="etiquette">Visible sur le site</span><div className="flex items-center gap-2 pt-1.5"><Interrupteur actif={!e.masque} disabled={ro} onChange={(v) => majEp(e.id, { masque: !v })} /><span className="text-sm text-nuit-600">{e.masque ? 'Masqué' : 'Oui'}</span></div></div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-nuit-600/80">
                    <a href={e.src} target="_blank" rel="noopener" className="truncate underline">{String(e.src).split('/').slice(-2).join('/')}</a>
                    {!ro && <button className="ml-auto flex items-center gap-1 text-red-700 underline" onClick={() => supprimerEp(e)}><Trash2 className="h-3.5 w-3.5" />Retirer l'épisode</button>}
                  </div>
                </div>}
              </li>
            })}
          </ol>}
      </section>
      <aside className="order-1 space-y-3 lg:order-2">
        <div className="carte space-y-3 p-3">
          <Champ etiquette="Titre de la série" valeur={serie.titre} lectureSeule={ro} onChange={(titre) => maj({ titre })} />
          <Champ etiquette="Présentation" multiligne valeur={serie.description} lectureSeule={ro} onChange={(description) => maj({ description })} />
          <ChampImage etiquette="Image (carrée de préférence)" src={serie.image} avecAlt={false} lectureSeule={ro} onChange={(v) => maj({ image: v.src })} />
          <label className="block"><span className="etiquette">Thème (rayon de la page Audios)</span>
            <select className="champ" value={serie.theme || ''} disabled={ro} onChange={(ev) => maj({ theme: ev.target.value })}>{THEMES_AUDIO.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
          <label className="block"><span className="etiquette">Ordre des épisodes</span>
            <select className="champ" value={serie.ordre || 'numerote'} disabled={ro} onChange={(ev) => maj({ ordre: ev.target.value })}>{ORDRES.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
          <p className="text-xs text-nuit-600/70">Sur le site, la série a sa page : <a className="underline" href={SITE_URL + '/audios/' + serie.id + '/'} target="_blank" rel="noopener">/audios/{serie.id}/</a> (dès qu'un épisode est visible), et une carte sur la page <strong>Audios</strong>. Pour la montrer aussi ailleurs : bloc <strong>« Audio »</strong> dans une page.</p>
          {!ro && <button className="flex items-center gap-1 text-xs text-red-700 underline" onClick={supprimerSerie}><Trash2 className="h-3.5 w-3.5" />Supprimer la série</button>}
        </div>
      </aside>
    </div>
  )
}

/** Envoi d'un ou plusieurs fichiers : durée lue, allègement si besoin (ou demandé), envoi dans le dépôt des sons. */
function Envoi({ serie, ro, onAjouts }) {
  const notifier = useNotif()
  const [mode, setMode] = useState('auto')
  const [suivi, setSuivi] = useState([])   // { nom, etat, pc, message }
  const enCours = suivi.some((x) => !['fait', 'erreur'].includes(x.etat))
  const envoyer = async (liste) => {
    const fichiers = [...liste].filter((f) => /^audio\//.test(f.type) || /\.(mp3|m4a|wav|ogg|aac|flac)$/i.test(f.name))
    if (!fichiers.length) { notifier('Choisissez des fichiers son (MP3 de préférence).', 'erreur'); return }
    const etat = fichiers.map((f) => ({ nom: f.name, etat: 'attente', pc: 0 }))
    setSuivi(etat)
    const maj = (i, champs) => setSuivi((l) => l.map((x, j) => (j === i ? { ...x, ...champs } : x)))
    const ajouts = []
    for (let i = 0; i < fichiers.length; i++) {
      let f = fichiers[i]
      try {
        maj(i, { etat: 'lecture' })
        let duree = await dureeFichier(f)
        const mp3 = /\.mp3$/i.test(f.name) || f.type === 'audio/mpeg'
        const alleger = mode !== 'auto' || f.size > SONS_MAX || !mp3
        if (alleger) {
          maj(i, { etat: 'allègement', pc: 0 })
          const r = await allegerMp3(f, { genre: mode === 'voix' ? 'voix' : 'musique', onProgres: (pc) => maj(i, { pc }) })
          f = r.fichier; duree = r.duree || duree
          maj(i, { message: `allégé : ${taille(fichiers[i].size)} → ${taille(f.size)} (${r.debit} kbit/s)` })
        }
        if (f.size > SONS_MAX) throw new Error(`Encore trop lourd (${taille(f.size)}) : coupez-le en plusieurs épisodes.`)
        maj(i, { etat: 'envoi' })
        const r = await siteApi('sonEnvoyer', { serie: serie.id, nom: f.name, base64: await blobEnBase64(f) })
        sonsLocaux[r.src] = URL.createObjectURL(f)
        ajouts.push({ id: idCourt(), titre: altSuggere(nomSansExtension(fichiers[i].name)), description: '', src: r.src, duree, taille: f.size, date: aujourdhui() })
        maj(i, { etat: 'fait' })
      } catch (e) { maj(i, { etat: 'erreur', message: e.message }) }
    }
    if (ajouts.length) { onAjouts(ajouts); notifier(ajouts.length > 1 ? `${ajouts.length} épisodes ajoutés` : 'Épisode ajouté') }
  }
  if (ro) return null
  return (
    <div className="carte mb-3 space-y-2 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className={`btn-or cursor-pointer ${enCours ? 'pointer-events-none opacity-60' : ''}`}>{enCours ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}Ajouter des épisodes
          <input type="file" multiple accept="audio/*,.mp3,.m4a" hidden disabled={enCours} onChange={(e) => { envoyer(e.target.files); e.target.value = '' }} /></label>
        <select className="champ w-auto py-1.5 text-sm" value={mode} onChange={(e) => setMode(e.target.value)} disabled={enCours} aria-label="Qualité">
          <option value="auto">Tels quels (allégés seulement au-delà de 15 Mo)</option>
          <option value="voix">Allégés : voix seule (mono, léger)</option>
          <option value="musique">Allégés : avec musique (stéréo)</option>
        </select>
      </div>
      <p className="text-xs text-nuit-600/70">MP3 de préférence, 15 Mo au plus par épisode (au-delà, l'appli l'allège avant l'envoi). Un fichier envoyé met environ une minute à être en ligne ; vous pouvez l'écouter ici tout de suite.</p>
      {suivi.length > 0 && <ul className="space-y-1 text-sm">
        {suivi.map((x, i) => <li key={i} className="flex items-center gap-2">
          {x.etat === 'fait' ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" /> : x.etat === 'erreur' ? <AlertTriangle className="h-4 w-4 shrink-0 text-red-700" /> : <Loader2 className="h-4 w-4 shrink-0 animate-spin text-or-600" />}
          <span className="min-w-0 flex-1 truncate">{x.nom}</span>
          <span className={`shrink-0 text-xs ${x.etat === 'erreur' ? 'text-red-700' : 'text-nuit-600/80'}`}>{x.etat === 'allègement' ? `allègement ${Math.round(x.pc * 100)} %` : x.etat === 'envoi' ? 'envoi…' : x.etat === 'lecture' ? 'lecture…' : x.etat === 'attente' ? 'en attente' : x.message || (x.etat === 'fait' ? 'envoyé' : '')}</span>
        </li>)}
      </ul>}
    </div>
  )
}

/** Fichiers du dépôt des sons : place occupée, fichiers inutilisés à supprimer. */
function FichiersDepot({ cat }) {
  const notifier = useNotif()
  const confirmer = useConfirmer()
  const { publie } = useSite()
  const [ouvert, setOuvert] = useState(false)
  const [d, setD] = useState(null)
  const [erreur, setErreur] = useState('')
  const charger = () => { setErreur(''); siteApi('sonsFichiers').then(setD).catch((e) => setErreur(e.message)) }
  useEffect(() => { if (ouvert && !d) charger() }, [ouvert])   // eslint-disable-line react-hooks/exhaustive-deps
  // épisodes (brouillon et publié) qui utilisent chaque fichier
  const usages = useMemo(() => {
    const u = {}
    ;[cat, publie?.sons].forEach((c) => (c?.series || []).forEach((s) => (s.episodes || []).forEach((e) => { const k = String(e.src || '').split('/').slice(-2).join('/'); (u[k] = u[k] || new Set()).add(s.titre + ' — ' + e.titre) })))
    return u
  }, [cat, publie])
  const supprimer = async (f) => {
    if (!(await confirmer({ titre: 'Supprimer ce fichier ?', texte: `« ${f.chemin} » sera effacé du dépôt des sons. Il ne pourra plus être écouté.`, bouton: 'Supprimer', danger: true }))) return
    try { await siteApi('sonSupprimer', { chemin: f.chemin }); setD((x) => ({ ...x, fichiers: x.fichiers.filter((y) => y.chemin !== f.chemin) })); notifier('Fichier supprimé') } catch (e) { notifier(e.message, 'erreur') }
  }
  const total = (d?.fichiers || []).reduce((a, f) => a + (f.taille || 0), 0)
  const inutiles = (d?.fichiers || []).filter((f) => !usages[f.chemin])
  return (
    <div className="carte mt-6">
      <button className="flex w-full items-center gap-2 px-3 py-2.5 text-left" onClick={() => setOuvert(!ouvert)}>{ouvert ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}<FolderOpen className="h-4 w-4 text-or-700" /><span className="font-medium">Fichiers du dépôt des sons</span>
        {d && <span className="ml-auto text-xs text-nuit-600/80">{d.fichiers.length} fichier(s) · {taille(total)}{inutiles.length ? ` · ${inutiles.length} inutilisé(s)` : ''}</span>}</button>
      {ouvert && <div className="border-t border-nuit-100/70 p-3 text-sm">
        {erreur && <p className="text-red-700">{erreur} <span className="text-nuit-600">— vérifiez Site → Réglages du site → Tester.</span></p>}
        {!d && !erreur && <p className="flex items-center gap-2 text-nuit-600"><Loader2 className="h-4 w-4 animate-spin" />Lecture du dépôt…</p>}
        {d && <>
          <p className="mb-2 text-xs text-nuit-600/80">En ligne sur {d.url}. Place conseillée : 1 Go au plus ({Math.round((total / (1024 ** 3)) * 100)} % utilisés).</p>
          {!d.fichiers.length ? <p className="text-nuit-600">Aucun fichier pour l'instant.</p>
            : <ul className="divide-y divide-nuit-100/60">{d.fichiers.map((f) => <li key={f.chemin} className="flex items-center gap-2 py-1.5">
              <span className="min-w-0 flex-1"><span className="block truncate">{f.chemin}</span><span className="block truncate text-xs text-nuit-600/70">{usages[f.chemin] ? [...usages[f.chemin]].join(' · ') : 'inutilisé'}</span></span>
              <span className="shrink-0 text-xs text-nuit-600/80">{taille(f.taille)}</span>
              {!usages[f.chemin] && <button className="btn-icone p-1 text-red-700" title="Supprimer ce fichier" onClick={() => supprimer(f)}><Trash2 className="h-4 w-4" /></button>}
            </li>)}</ul>}
        </>}
      </div>}
    </div>
  )
}

/** La page /audios/ du site : titre, phrase d'introduction, derniers épisodes ; aperçu. */
function PageAudios({ cat, ro, changer }) {
  const [ouvert, setOuvert] = useState(false)
  const [apercu, setApercu] = useState(false)
  const P = cat.page || {}
  const maj = (champs) => changer((x) => { x.page = { ...(x.page || {}), ...champs } })
  return (
    <div className="carte mt-6">
      <button className="flex w-full items-center gap-2 px-3 py-2.5 text-left" onClick={() => setOuvert(!ouvert)}>{ouvert ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}<Globe className="h-4 w-4 text-or-700" /><span className="font-medium">Page « {P.titre || 'Audios'} » du site</span><span className="ml-auto text-xs text-nuit-600/80">/audios/</span></button>
      {ouvert && <div className="space-y-3 border-t border-nuit-100/70 p-3">
        <p className="text-xs text-nuit-600/80">Cette page se remplit toute seule : « À écouter en ce moment » (selon la date : Avent, Carême, neuvaines…), les dernières parutions (une par série), puis un rayon défilant par thème (Chemins de croix, Neuvaines, Chapelets et rosaires…), dans l'ordre de la liste ci-dessus. Chaque thème et chaque série a sa page. Le thème se choisit dans chaque série. Elle est dans le menu : La paroisse → Nouvelles.</p>
        <Champ etiquette="Titre" valeur={P.titre} placeholder="Audios" lectureSeule={ro} onChange={(titre) => maj({ titre })} />
        <Champ etiquette="Phrase d'introduction" multiligne valeur={P.chapeau} placeholder="Podcasts, contes et enseignements de la paroisse, à écouter ici ou sur votre téléphone, même écran éteint." lectureSeule={ro} onChange={(chapeau) => maj({ chapeau })} />
        <div className="grid gap-2 sm:grid-cols-2">
          <Champ etiquette="Titre de la partie « podcasts amis »" valeur={P.titreAmis} placeholder="Podcasts amis" lectureSeule={ro} onChange={(titreAmis) => maj({ titreAmis })} />
          <Champ etiquette="Phrase sous ce titre" valeur={P.introAmis} placeholder="Des podcasts que nous aimons et que nous vous recommandons, à écouter ici même." lectureSeule={ro} onChange={(introAmis) => maj({ introAmis })} />
        </div>
        <div className="flex items-center gap-2"><Interrupteur actif={P.derniers !== false} disabled={ro} onChange={(v) => maj({ derniers: v })} /><span className="text-sm">Montrer « Derniers épisodes parus »</span></div>
        <div className="flex flex-wrap gap-2">
          <button className="btn-clair" onClick={() => setApercu(true)}><Eye className="h-4 w-4" />Aperçu</button>
          <a className="btn-clair" href={SITE_URL + '/audios/'} target="_blank" rel="noopener"><ExternalLink className="h-4 w-4" />Voir en ligne</a>
        </div>
      </div>}
      {apercu && <Modale titre="Aperçu de la page Audios" large onFermer={() => setApercu(false)}><div className="h-[70vh]"><Apercu genre="audios" contenu={cat} /></div></Modale>}
    </div>
  )
}

const PLATEFORMES = [['spotify', 'Spotify'], ['apple', 'Apple Podcasts'], ['deezer', 'Deezer'], ['youtube', 'YouTube'], ['site', 'Site du podcast']]

/** Lit un flux RSS depuis le navigateur (si l'hébergeur le permet) pour vérifier l'adresse. */
async function verifierFlux(url) {
  const r = await fetch(url)
  if (!r.ok) throw new Error('le flux répond ' + r.status)
  const d = new DOMParser().parseFromString(await r.text(), 'text/xml')
  const c = d.querySelector('channel'); if (!c) throw new Error('ce n\'est pas un flux de podcast')
  const items = [...c.querySelectorAll('item')].filter((i) => i.querySelector('enclosure'))
  return { titre: c.querySelector(':scope > title')?.textContent?.trim() || '', n: items.length, image: c.getElementsByTagName('itunes:image')[0]?.getAttribute('href') || '' }
}

/** Podcasts amis : leurs épisodes sont repris de leur flux public à chaque construction du site (chaque heure). */
function Amis({ cat, ro, changer }) {
  const confirmer = useConfirmer()
  const [ouvert, setOuvert] = useState(null)
  const [verif, setVerif] = useState({})
  const amis = cat.amis || []
  const maj = (id, champs) => changer((x) => { Object.assign(x.amis.find((a) => a.id === id), champs) })
  const ajouter = () => {
    let id = 'ami', k = 2; const pris = new Set([...cat.series.map((s) => s.id), ...amis.map((a) => a.id)]); while (pris.has(id)) id = 'ami-' + k++
    changer((x) => { x.amis = [...(x.amis || []), { id, titre: '', flux: '', liens: {}, nombre: 30 }] }); setOuvert(id)
  }
  const bouger = (i, d) => changer((x) => { const [a] = x.amis.splice(i, 1); x.amis.splice(i + d, 0, a) })
  const retirer = async (a) => {
    if (!(await confirmer({ titre: 'Retirer ce podcast ami ?', texte: `« ${a.titre || a.id} » disparaîtra de la page Audios à la prochaine publication.`, bouton: 'Retirer', danger: true }))) return
    changer((x) => { x.amis = x.amis.filter((y) => y.id !== a.id) })
  }
  const tester = async (a) => {
    setVerif((v) => ({ ...v, [a.id]: { en: true } }))
    try {
      const r = await verifierFlux(a.flux)
      setVerif((v) => ({ ...v, [a.id]: { ok: `✓ « ${r.titre} » : ${r.n} épisode(s) à écouter.` } }))
      if (!a.titre && r.titre) {   // adresse de la page tirée du titre, si elle est encore provisoire
        const base = slugifier(r.titre).slice(0, 50) || a.id, pris = new Set([...cat.series.map((s) => s.id), ...amis.filter((y) => y.id !== a.id).map((y) => y.id)])
        let id = base, k = 2; while (pris.has(id)) id = base + '-' + k++
        if (/^ami(-\d+)?$/.test(a.id)) { changer((x) => { const y = x.amis.find((z) => z.id === a.id); y.id = id; y.titre = r.titre }); setOuvert(id); setVerif((v) => ({ ...v, [id]: v[a.id] })) }
      }
    } catch (e) {
      setVerif((v) => ({ ...v, [a.id]: { ko: `Vérification impossible depuis l'appli (${e.message}). Le site essaiera quand même de le lire à la publication.` } }))
    }
  }
  return (
    <div className="carte mt-6">
      <div className="flex flex-wrap items-center gap-2 px-3 py-2.5">
        <Users className="h-4 w-4 text-or-700" /><span className="flex-1 font-medium">Podcasts amis</span>
        {!ro && <button className="btn-clair py-1" onClick={ajouter}><Plus className="h-4 w-4" />Ajouter</button>}
      </div>
      <p className="border-t border-nuit-100/70 px-3 pt-2 text-xs text-nuit-600/80">Montrés sur la page Audios après vos séries, chacun avec sa page. Leurs épisodes sont repris de leur <strong>flux public (RSS)</strong> chaque heure et s'écoutent dans le lecteur du site ; les fichiers restent chez eux. Laissez vides le titre, la présentation et l'image pour reprendre ceux du flux.</p>
      {!amis.length ? <p className="px-3 py-3 text-sm text-nuit-600">Aucun podcast ami.</p>
        : <ul className="divide-y divide-nuit-100/60">{amis.map((a, i) => {
          const o = ouvert === a.id, v = verif[a.id] || {}
          return <li key={a.id}>
            <div className="flex items-center gap-2 px-3 py-2">
              <button className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={() => setOuvert(o ? null : a.id)}>
                {o ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{a.titre || 'Podcast ami (titre du flux)'}</span>
                  <span className="block truncate text-xs text-nuit-600/70">{a.masque ? 'masqué · ' : ''}{a.flux ? a.flux : 'pas de flux : carte avec liens seulement'}</span></span>
              </button>
              {!ro && <span className="flex shrink-0">
                <button className="btn-icone p-1" title="Monter" disabled={i === 0} onClick={() => bouger(i, -1)}><ArrowUp className="h-4 w-4" /></button>
                <button className="btn-icone p-1" title="Descendre" disabled={i === amis.length - 1} onClick={() => bouger(i, 1)}><ArrowDown className="h-4 w-4" /></button>
              </span>}
            </div>
            {o && <div className="space-y-2 border-t border-nuit-100/60 bg-white px-3 py-3">
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-[16rem] flex-1"><Champ etiquette="Adresse du flux RSS" valeur={a.flux} placeholder="https://feed.ausha.co/… ou https://anchor.fm/s/…/podcast/rss" lectureSeule={ro} onChange={(flux) => maj(a.id, { flux: flux.trim() })} /></div>
                <button className="btn-clair" disabled={!/^https:\/\//.test(a.flux || '') || v.en} onClick={() => tester(a)}>{v.en ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}Vérifier</button>
              </div>
              {(v.ok || v.ko) && <p className={`text-xs ${v.ok ? 'text-emerald-700' : 'text-or-700'}`}>{v.ok || v.ko}</p>}
              <div className="grid gap-2 sm:grid-cols-2">
                <Champ etiquette="Titre (vide : celui du flux)" valeur={a.titre} lectureSeule={ro} onChange={(titre) => maj(a.id, { titre })} />
                <Champ etiquette="Auteurs (vide : ceux du flux)" valeur={a.auteurs} placeholder="Alfred, Clotilde et Emeline" lectureSeule={ro} onChange={(auteurs) => maj(a.id, { auteurs })} />
              </div>
              <Champ etiquette="Présentation (vide : celle du flux)" multiligne valeur={a.description} lectureSeule={ro} onChange={(description) => maj(a.id, { description })} />
              <ChampImage etiquette="Image (vide : celle du flux)" src={a.image} avecAlt={false} lectureSeule={ro} onChange={(x) => maj(a.id, { image: x.src })} />
              <div className="grid gap-2 sm:grid-cols-2">
                {PLATEFORMES.map(([k, t]) => <Champ key={k} etiquette={t} valeur={(a.liens || {})[k]} placeholder="https://…" lectureSeule={ro} onChange={(u) => maj(a.id, { liens: { ...(a.liens || {}), [k]: u.trim() } })} />)}
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 text-sm">Épisodes repris : <input type="number" min="1" max="200" className="champ w-20 py-1" value={a.nombre ?? 30} disabled={ro} onChange={(e) => maj(a.id, { nombre: Math.max(1, Math.min(200, +e.target.value || 30)) })} /> les plus récents</label>
                <span className="flex items-center gap-2 text-sm"><Interrupteur actif={!a.masque} disabled={ro} onChange={(x) => maj(a.id, { masque: !x })} />Visible</span>
                <span className="text-xs text-nuit-600/70">Page : /audios/{a.id}/</span>
                {!ro && <button className="ml-auto flex items-center gap-1 text-xs text-red-700 underline" onClick={() => retirer(a)}><Trash2 className="h-3.5 w-3.5" />Retirer</button>}
              </div>
            </div>}
          </li>
        })}</ul>}
    </div>
  )
}
