import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowDown, ArrowLeft, ArrowUp, CalendarDays, Check, Download, Eye, FileMusic, FolderUp, Loader2, Minus, Plus, Save, Search, Send, Trash2 } from 'lucide-react'
import { api } from '../api.js'
import { telechargerBlob } from '../pdf.js'
import { Chargement, EnTete, Erreur, Modale, dateCourte, useConfirmer, useNotif } from '../ui.jsx'
import { bibliotheque, chercherMesses, indexChants, indexMesses, lireMesse, messesDuJour, plat } from '../livret/donnees.js'
import { CREDOS, KYRIALES, MARIALES, MENTIONS_MARIA, NOMS_KYRIALE, NOMS_PREFACE, PREFACES_MISSEL, PREFACES_PROPRES, PIECES_AJOUT, PREFACES_QUO_MAGIS, TONS_PREFACE, composer, pieceAjoutee, sousTitre, tonDisponible } from '../livret/regles.js'
import { PAGES_MAX_VEPRES, TRAD_MARIALES, apercu, nomFichier, pdf, refPiece, sourcePiece, titrePiece } from '../livret/livret.js'
import { SERIF, TITRE, chargerPolices, dessiner } from '../livret/rendu.js'
import { colonnesVepres, composerVepres, tradTon, versetsTexte } from '../livret/vepres.js'

const CATEGORIES = { Tempora: 'Temps', Sancti: 'Saints', Commune: 'Communs et votives' }
const NOMS_PARTIES = { in: 'Introït', gr: 'Graduel', al: 'Alléluia', tr: 'Trait', se: 'Séquence', of: 'Offertoire', co: 'Communion', an: 'Antienne', ky: 'Ordinaire', hy: 'Hymne', va: 'Divers' }
const PARTIE_GB = { Introitus: 'in', Graduale: 'gr', Alleluia: 'al', Tractus: 'tr', Sequentia: 'se', Offertorium: 'of', Communio: 'co' }
const isoAuj = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

/** Partitions : la messe (n'importe quelle messe du missel de 1962, selon les règles de la paroisse) et les Vêpres du jour. */
export default function Livret() {
  const notifier = useNotif()
  const [params, setParams] = useSearchParams()
  const [biblio, setBiblio] = useState(null)
  const [erreur, setErreur] = useState(null)
  const [livret, setLivret] = useState(null)
  const [choix, setChoix] = useState({})
  const [ouverture, setOuverture] = useState(false)

  useEffect(() => {
    bibliotheque().then(setBiblio).catch(setErreur)
    api('livret.choix').then(setChoix).catch(() => {})
    chargerPolices().catch(() => {})
  }, [])

  const ouvrirMesse = useCallback(async (id, date) => {
    setOuverture(true)
    try {
      const [m, b] = await Promise.all([lireMesse(id), bibliotheque()])
      const l = composer(m, b, { date, choix })
      setLivret(l)
      setParams({ messe: id, ...(date ? { date } : {}) }, { replace: true })
    } catch (e) { notifier(e.message, 'erreur') } finally { setOuverture(false) }
  }, [choix, notifier, setParams])

  const ouvrirVepres = useCallback(async (date) => {
    setOuverture(true)
    try {
      setLivret(await composerVepres(date))
      setParams({ vepres: date }, { replace: true })
    } catch (e) { notifier(e.message, 'erreur') } finally { setOuverture(false) }
  }, [notifier, setParams])

  const ouvrirLivret = useCallback(async (id) => {
    setOuverture(true)
    try { const l = await api('livret.lire', { id }); setLivret(l); setParams({ livret: id }, { replace: true }) }
    catch (e) { notifier(e.message, 'erreur') } finally { setOuverture(false) }
  }, [notifier, setParams])

  // Lien direct (?messe=…&date=… ou ?livret=…)
  const lu = useRef(false)
  useEffect(() => {
    if (lu.current || !biblio) return
    lu.current = true
    if (params.get('livret')) ouvrirLivret(params.get('livret'))
    else if (params.get('messe')) ouvrirMesse(params.get('messe'), params.get('date') || '')
    else if (params.get('vepres')) ouvrirVepres(params.get('vepres'))
  }, [biblio, params, ouvrirLivret, ouvrirMesse, ouvrirVepres])

  if (erreur) return <div className="space-y-3"><EnTete titre="Partitions" /><Erreur erreur={erreur} reessayer={() => { setErreur(null); bibliotheque().then(setBiblio).catch(setErreur) }} /><p className="text-sm text-nuit-600">Les données du livret sont publiées par l’AppMesse (dossier data/livret).</p></div>
  if (!biblio || ouverture) return <Chargement texte={ouverture ? 'Composition du livret…' : 'Chargement…'} />
  if (!livret) return <Choix ouvrirMesse={ouvrirMesse} ouvrirVepres={ouvrirVepres} ouvrirLivret={ouvrirLivret} onglet={params.get('office') === 'vepres' ? 'vepres' : 'messe'} setOnglet={(o) => setParams(o === 'vepres' ? { office: 'vepres' } : {}, { replace: true })} />
  return <Editeur livret={livret} setLivret={setLivret} biblio={biblio} setChoix={setChoix} fermer={() => { setParams(livret.genre === 'vepres' ? { office: 'vepres' } : {}, { replace: true }); setLivret(null) }} />
}

// ─────────────────────────────── Choix de la messe ───────────────────────────────

function Choix({ ouvrirMesse, ouvrirVepres, ouvrirLivret, onglet, setOnglet }) {
  const notifier = useNotif()
  const confirmer = useConfirmer()
  const [idx, setIdx] = useState(null)
  const [q, setQ] = useState('')
  const [date, setDate] = useState(isoAuj())
  const [jour, setJour] = useState(null)
  const [livrets, setLivrets] = useState(null)
  useEffect(() => {
    indexMesses().then(setIdx).catch((e) => notifier(e.message, 'erreur'))
    api('livret.liste').then(setLivrets).catch(() => setLivrets([]))
  }, [notifier])
  const res = useMemo(() => (idx && q.trim().length > 1 ? chercherMesses(idx, q, 40) : []), [idx, q])
  const chercherJour = async () => {
    setJour({ charge: true })
    try { setJour(await messesDuJour(date)) } catch (e) { setJour({ erreur: e.message }) }
  }
  const supprimer = async (l) => {
    if (!(await confirmer(`Supprimer le livret « ${l.titre} » ?`))) return
    try { await api('livret.supprimer', { id: l.id }); setLivrets((x) => x.filter((y) => y.id !== l.id)) } catch (e) { notifier(e.message, 'erreur') }
  }
  return (
    <div className="mx-auto max-w-3xl">
      <EnTete titre="Partitions" sousTitre="Livrets de chant grégorien : la messe et les Vêpres, avec aperçu, PDF, Drive et envoi" />
      <div className="mb-3 flex gap-1 rounded-lg bg-nuit-50/70 p-1" role="tablist">
        {[['messe', 'Messe'], ['vepres', 'Vêpres']].map(([k, v]) => (
          <button key={k} role="tab" aria-selected={onglet === k} className={`flex-1 rounded-md px-3 py-2 text-sm font-medium ${onglet === k ? 'bg-white text-nuit shadow-sm' : 'text-nuit-600 hover:text-nuit'}`} onClick={() => setOnglet(k)}>{v}</button>
        ))}
      </div>
      {onglet === 'vepres' ? <ChoixVepres ouvrirVepres={ouvrirVepres} /> : (
      <div className="carte space-y-4 p-4">
        <div>
          <label className="etiquette" htmlFor="livret-q">Chercher une messe</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-nuit-600/60" />
            <input id="livret-q" className="champ pl-9" autoFocus placeholder="Rorate, Immaculée Conception, Requiem, 3e dimanche de l’Avent, Sacré-Cœur…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>
        {!idx && <Chargement texte="Liste des messes…" />}
        {res.length > 0 && (
          <ul className="divide-y divide-nuit-50 overflow-hidden rounded-lg border border-nuit-100/70">
            {res.map((m) => (
              <li key={m.id}>
                <button className="flex w-full items-baseline gap-3 px-3 py-2.5 text-left hover:bg-nuit-50/60" onClick={() => ouvrirMesse(m.id, '')}>
                  <span className="min-w-0 flex-1"><span className="block font-titre text-lg leading-snug text-nuit">{m.fr}</span><span className="block truncate text-xs italic text-nuit-600/80">{m.la}</span></span>
                  <span className="shrink-0 text-xs text-nuit-600/70">{CATEGORIES[m.c]}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {idx && q.trim().length > 1 && !res.length && <p className="text-sm text-nuit-600">Aucune messe trouvée. Essayez un autre mot (en français ou en latin).</p>}
        <div className="border-t border-nuit-100/70 pt-4">
          <label className="etiquette" htmlFor="livret-date">Ou la messe d’un jour</label>
          <div className="flex flex-wrap gap-2">
            <input id="livret-date" type="date" className="champ w-auto" value={date} onChange={(e) => { setDate(e.target.value); setJour(null) }} />
            <button className="btn-clair" onClick={chercherJour} disabled={!date}><CalendarDays className="h-4 w-4" />Messe de ce jour</button>
          </div>
          {jour?.charge && <Chargement texte="Lecture du propre du jour…" />}
          {jour?.erreur && <p className="mt-2 text-sm text-red-700">{jour.erreur}</p>}
          {jour && !jour.charge && !jour.erreur && (
            <div className="mt-3">
              {jour.titre && <p className="mb-2 text-sm text-nuit-600">{dateCourte(date)} : <span className="font-medium text-nuit">{jour.titre}</span></p>}
              {jour.messes.length ? jour.messes.map((m) => (
                <button key={m.id} className="btn-principal mb-2 mr-2" onClick={() => ouvrirMesse(m.id, date)}><FileMusic className="h-4 w-4" />{m.fr}</button>
              )) : <p className="text-sm text-nuit-600">Pas de propre trouvé pour ce jour dans l’AppMesse : cherchez la messe par son nom.</p>}
            </div>
          )}
        </div>
      </div>
      )}

      <h2 className="mb-2 mt-6 text-xl font-semibold">Livrets enregistrés</h2>
      {!livrets ? <Chargement /> : !livrets.length ? <p className="text-sm text-nuit-600">Aucun livret enregistré pour le moment.</p> : (
        <ul className="carte divide-y divide-nuit-50 overflow-hidden">
          {livrets.map((l) => (
            <li key={l.id} className="flex items-center gap-2 px-3 py-2">
              <button className="min-w-0 flex-1 text-left" onClick={() => ouvrirLivret(l.id)}>
                <span className="block font-titre text-lg leading-snug text-nuit">{l.titre}{l.date ? ` · ${dateCourte(l.date)}` : ''}</span>
                {String(l.messeId || '').startsWith('Vespera/') && <span className="mr-2 inline-block rounded bg-[#5b2a6e]/10 px-1.5 text-[11px] font-medium text-[#5b2a6e]">Vêpres</span>}
                <span className="block text-xs text-nuit-600/80">Modifié le {dateCourte(l.maj_le)}{l.maj_par ? ` par ${l.maj_par}` : ''}</span>
              </button>
              {l.pdf && <a className="btn-icone" href={l.pdf} target="_blank" rel="noreferrer" title="PDF dans le Drive" aria-label="PDF dans le Drive"><FolderUp className="h-4 w-4" /></a>}
              <button className="btn-icone" onClick={() => supprimer(l)} title="Supprimer" aria-label="Supprimer"><Trash2 className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Vêpres : le soir d'un jour (Vêpres du jour, ou 1res Vêpres de la fête du lendemain, selon le calendrier propre). */
function ChoixVepres({ ouvrirVepres }) {
  const [date, setDate] = useState(isoAuj())
  const decale = (n) => { const d = new Date(date + 'T12:00'); d.setDate(d.getDate() + n); return d }
  const prochainDimanche = () => { const d = new Date(); d.setDate(d.getDate() + ((7 - d.getDay()) % 7)); return d }
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return (
    <div className="carte space-y-3 p-4">
      <div>
        <label className="etiquette" htmlFor="vepres-date">Vêpres du soir de</label>
        <div className="flex flex-wrap items-center gap-2">
          <input id="vepres-date" type="date" className="champ w-auto" value={date} onChange={(e) => setDate(e.target.value)} />
          <button className="btn-principal" onClick={() => ouvrirVepres(date)} disabled={!date}><FileMusic className="h-4 w-4" />Préparer les Vêpres</button>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 text-sm">
        <button className="btn-clair px-3 py-1.5" onClick={() => setDate(isoAuj())}>Ce soir</button>
        <button className="btn-clair px-3 py-1.5" onClick={() => setDate(iso(prochainDimanche()))}>Dimanche</button>
        <button className="btn-clair px-3 py-1.5" onClick={() => setDate(iso(decale(-1)))}>Jour précédent</button>
        <button className="btn-clair px-3 py-1.5" onClick={() => setDate(iso(decale(1)))}>Jour suivant</button>
      </div>
      <p className="text-xs text-nuit-600/80">L’office est celui du bréviaire de l’AppMesse (rubriques de 1960, calendrier propre de la paroisse) : la veille d’une fête, ce sont ses premières Vêpres. Antiennes, psaumes sur leur ton, capitule, hymne, verset, Magnificat, oraison et conclusion sont notés.</p>
    </div>
  )
}

// ─────────────────────────────── Éditeur du livret ───────────────────────────────

function Editeur({ livret: l, setLivret, biblio, setChoix, fermer }) {
  const notifier = useNotif()
  const [etat, setEtat] = useState('')
  const [occupe, setOccupe] = useState(false)
  const [vue, setVue] = useState(null)       // aperçu : tableau de SVG
  const [envoi, setEnvoi] = useState(false)
  const [autre, setAutre] = useState(null)   // pièce dont on cherche une autre partition
  const [ajout, setAjout] = useState(false)
  const maj = (f) => setLivret((x) => ({ ...x, ...(typeof f === 'function' ? f(x) : f) }))
  const majPiece = (cle, f) => setLivret((x) => ({ ...x, pieces: x.pieces.map((p) => (p.cle === cle ? { ...p, ...f } : p)) }))
  const nbActifs = l.pieces.filter((p) => p.actif).length
  const vepres = l.genre === 'vepres'
  const deplacer = useCallback((cle, d) => setLivret((x) => {
    const i = x.pieces.findIndex((p) => p.cle === cle), j = i + d
    if (i < 0 || j < 0 || j >= x.pieces.length) return x
    const pieces = [...x.pieces]; [pieces[i], pieces[j]] = [pieces[j], pieces[i]]
    return { ...x, pieces }
  }), [setLivret])
  const retirer = useCallback((cle) => setLivret((x) => ({ ...x, pieces: x.pieces.filter((p) => p.cle !== cle) })), [setLivret])
  const ajouter = (piece, apres) => {
    setLivret((x) => {
      const pieces = [...x.pieces]
      const i = apres === '' ? 0 : pieces.findIndex((p) => p.cle === apres) + 1
      pieces.splice(i > 0 || apres === '' ? i : pieces.length, 0, piece)
      return { ...x, pieces }
    })
    setAjout(false)
    notifier(`${piece.titre} ajouté au livret`)
  }

  const enregistrer = async () => {
    setOccupe(true)
    try { const r = await api('livret.ecrire', { livret: l }); maj({ id: r.id }); notifier('Livret enregistré') }
    catch (e) { notifier(e.message, 'erreur') } finally { setOccupe(false) }
    return l.id
  }
  const avecPdf = async (f) => {
    setOccupe(true)
    try { const r = await pdf(l, biblio, setEtat); setEtat(''); await f(r) }
    catch (e) { setEtat(''); notifier(e.message, 'erreur') } finally { setOccupe(false) }
  }
  const trop = (n) => `Le livret fait ${n} pages A4, même réduit : décochez quelques pièces pour tenir en ${PAGES_MAX_VEPRES} pages.`
  const telecharger = () => avecPdf(({ blob, pages, depasse }) => {
    telechargerBlob(blob, nomFichier(l))
    notifier(depasse ? trop(pages) : `PDF prêt (${pages} page${pages > 1 ? 's' : ''})`, depasse ? 'erreur' : undefined)
  })
  const drive = () => avecPdf(async ({ base64 }) => {
    const r = await api('livret.drive', { base64, nom: nomFichier(l), livretId: l.id || '' })
    notifier('PDF rangé dans Documents › Partage › Livrets')
    if (r.url && !r.demo) window.open(r.url, '_blank', 'noopener')
  })
  const voir = async () => {
    setOccupe(true)
    try { const v = await apercu(l, biblio, setEtat); setVue(v); if (v.depasse) notifier(trop(v.length), 'erreur') } catch (e) { notifier(e.message, 'erreur') } finally { setEtat(''); setOccupe(false) }
  }
  const choisir = async (p, id) => {
    majPiece(p.cle, { gabc: id, valide: true, aChoisir: false })
    try { setChoix(await api('livret.choixEcrire', { cle: `${l.messeId}|${p.cle}`, gabc: id })) } catch { /* le livret garde le choix */ }
  }

  return (
    <div className="mx-auto max-w-4xl" style={{ '--livret-or': l.tailleOraisons }}>
      <div className="mb-4 flex items-start gap-2">
        <button className="btn-icone mt-1" onClick={fermer} aria-label="Changer de messe" title="Changer de messe"><ArrowLeft className="h-5 w-5" /></button>
        <div className="min-w-0 flex-1">
          <textarea rows={1} className="block w-full resize-none overflow-hidden border-0 bg-transparent p-0 text-2xl font-semibold leading-tight text-nuit outline-none focus:ring-0 sm:text-[1.7rem]" style={{ fontFamily: TITRE, fieldSizing: 'content' }} value={l.titre} onChange={(e) => maj({ titre: e.target.value.replace(/\n/g, ' ') })} aria-label="Titre du livret" />
          <textarea rows={1} className="mt-1 block w-full resize-none overflow-hidden border-0 bg-transparent p-0 text-sm italic text-[#5b2a6e] outline-none focus:ring-0" style={{ fontFamily: SERIF, fieldSizing: 'content' }} value={l.soustitre || sousTitre(l)} onChange={(e) => maj({ soustitre: e.target.value.replace(/\n/g, ' ') })} aria-label="Sous-titre" />
          {l.date && <div className="mt-0.5 text-xs text-nuit-600/80">{vepres ? `Vêpres du ${dateCourte(l.date)} au soir` : `Messe du ${dateCourte(l.date)}`}</div>}
        </div>
      </div>

      {/* Réglages */}
      {vepres ? (
        <div className="carte mb-3 grid grid-cols-2 gap-3 p-3">
          <Reglage etiquette="Textes (PDF)">
            <div className="flex items-center gap-1">
              <button className="btn-clair px-2 py-1.5" onClick={() => maj({ tailleOraisons: Math.max(9, l.tailleOraisons - 0.5) })} disabled={l.tailleOraisons <= 9} aria-label="Réduire les textes"><Minus className="h-4 w-4" /></button>
              <span className="w-14 text-center text-sm tabular-nums">{String(l.tailleOraisons).replace('.', ',')} pt</span>
              <button className="btn-clair px-2 py-1.5" onClick={() => maj({ tailleOraisons: Math.min(20, l.tailleOraisons + 0.5) })} disabled={l.tailleOraisons >= 20} aria-label="Agrandir les textes"><Plus className="h-4 w-4" /></button>
            </div>
          </Reglage>
          <Reglage etiquette="Traductions">
            <label className="flex h-[38px] items-center gap-2 text-sm"><input type="checkbox" checked={l.traductions} onChange={(e) => maj({ traductions: e.target.checked })} />Dans le PDF</label>
          </Reglage>
        </div>
      ) : (<>
      <div className="carte mb-3 grid grid-cols-2 gap-3 p-3 sm:grid-cols-4">
        <Reglage etiquette="Kyriale">
          <select className="champ" value={l.kyriale} onChange={(e) => maj({ kyriale: e.target.value })} disabled={l.requiem}>
            {KYRIALES.map((k) => <option key={k} value={k}>{k} · {NOMS_KYRIALE[k]}</option>)}
          </select>
        </Reglage>
        <Reglage etiquette="Credo">
          <select className="champ" value={l.credo} onChange={(e) => maj({ credo: e.target.value })}>
            {CREDOS.map((k) => <option key={k} value={k}>Credo {k}</option>)}
          </select>
        </Reglage>
        <Reglage etiquette="Préface">
          <select className="champ" value={l.preface.cle} onChange={(e) => {
            const cle = e.target.value
            maj({ preface: { ...l.preface, cle, ton: tonDisponible(biblio, cle, l.preface.ton) ? l.preface.ton : 'solemnis', mention: cle === 'Maria' ? l.preface.mention || 'Veneratióne' : l.preface.mention } })
          }}>
            <optgroup label="Missel romain de 1962">{PREFACES_MISSEL.map((k) => <option key={k} value={k}>{NOMS_PREFACE[k].replace(/^./, (c) => c.toUpperCase())}</option>)}</optgroup>
            <optgroup label="Décret Quo magis (2020)">{PREFACES_QUO_MAGIS.filter((k) => biblio.prefaces?.[k]?.solemnis).map((k) => <option key={k} value={k}>{NOMS_PREFACE[k].replace(/^./, (c) => c.toUpperCase())}</option>)}</optgroup>
            <optgroup label="Préfaces propres">{PREFACES_PROPRES.filter((k) => biblio.prefaces?.[k]?.solemnis).map((k) => <option key={k} value={k}>{NOMS_PREFACE[k].replace(/^./, (c) => c.toUpperCase())}</option>)}</optgroup>
          </select>
        </Reglage>
        <Reglage etiquette="Ton de la préface">
          <select className="champ" value={l.preface.ton} onChange={(e) => maj({ preface: { ...l.preface, ton: e.target.value } })}>
            {Object.entries(TONS_PREFACE).map(([k, v]) => <option key={k} value={k} disabled={!tonDisponible(biblio, l.preface.cle, k)}>{v}</option>)}
          </select>
        </Reglage>
        <Reglage etiquette="Antienne mariale">
          <select className="champ" value={l.pieces.find((p) => p.mariale)?.mariale || ''} onChange={(e) => majPiece('Mariale', { mariale: e.target.value })} disabled={!l.pieces.some((p) => p.mariale)}>
            {Object.entries(MARIALES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Reglage>
        <Reglage etiquette="Oraisons (PDF)">
          <div className="flex items-center gap-1">
            <button className="btn-clair px-2 py-1.5" onClick={() => maj({ tailleOraisons: Math.max(9, l.tailleOraisons - 0.5) })} disabled={l.tailleOraisons <= 9} aria-label="Réduire les oraisons"><Minus className="h-4 w-4" /></button>
            <span className="w-14 text-center text-sm tabular-nums">{String(l.tailleOraisons).replace('.', ',')} pt</span>
            <button className="btn-clair px-2 py-1.5" onClick={() => maj({ tailleOraisons: Math.min(20, l.tailleOraisons + 0.5) })} disabled={l.tailleOraisons >= 20} aria-label="Agrandir les oraisons"><Plus className="h-4 w-4" /></button>
          </div>
        </Reglage>
        <Reglage etiquette="Traductions">
          <label className="flex h-[38px] items-center gap-2 text-sm"><input type="checkbox" checked={l.traductions} onChange={(e) => maj({ traductions: e.target.checked })} />Dans le PDF</label>
        </Reglage>
      </div>
      {l.preface.cle === 'Maria' && (
        <div className="carte mb-3 flex flex-wrap items-center gap-2 p-3 text-sm">
          <span className="text-nuit-600">Préface de la Sainte Vierge : <i>Et te in</i></span>
          <input className="champ w-64" list="mentions-maria" value={l.preface.mention} onChange={(e) => maj({ preface: { ...l.preface, mention: e.target.value } })} aria-label="Mention de la préface" />
          <datalist id="mentions-maria">{MENTIONS_MARIA.map((m) => <option key={m} value={m} />)}</datalist>
          <span className="text-xs text-nuit-600/70">Choisir dans la liste ou écrire la mention de la fête.</span>
        </div>
      )}
      </>)}

      {/* Actions */}
      <div className="sticky top-0 z-20 -mx-4 mb-3 flex flex-wrap items-center gap-2 bg-parchemin px-4 py-2 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
        <button className="btn-clair" onClick={enregistrer} disabled={occupe}><Save className="h-4 w-4" />Enregistrer</button>
        <button className="btn-clair" onClick={voir} disabled={occupe || !nbActifs}><Eye className="h-4 w-4" />Aperçu</button>
        <button className="btn-principal" onClick={telecharger} disabled={occupe || !nbActifs}><Download className="h-4 w-4" />PDF</button>
        <button className="btn-clair" onClick={drive} disabled={occupe || !nbActifs}><FolderUp className="h-4 w-4" />Drive</button>
        <button className="btn-clair" onClick={() => setEnvoi(true)} disabled={occupe || !nbActifs}><Send className="h-4 w-4" />Envoyer</button>
        <span className="ml-auto text-xs text-nuit-600">{nbActifs} pièce{nbActifs > 1 ? 's' : ''}</span>
        {etat && <span className="flex w-full items-center gap-2 text-xs text-nuit-600"><Loader2 className="h-3.5 w-3.5 animate-spin" />{etat}</span>}
      </div>

      {/* Pièces */}
      <div className="space-y-3">
        {l.pieces.map((p) => (vepres
          ? <PieceVepres key={p.cle} livret={l} p={p} majPiece={majPiece} />
          : <Piece key={p.cle} livret={l} p={p} biblio={biblio} majPiece={majPiece} choisir={choisir} autre={() => setAutre(p)} deplacer={deplacer} retirer={retirer} />))}
      </div>
      {!vepres && (
        <div className="mt-3 flex justify-center">
          <button className="btn-clair" onClick={() => setAjout(true)}><Plus className="h-4 w-4" />Ajouter une pièce</button>
        </div>
      )}
      <p className="mt-4 text-center text-xs text-nuit-600/70">{vepres
        ? 'Office : Divinum Officium (rubriques de 1960, calendrier propre), noté en grégorien et gravé avec Exsurge. Traductions indicatives.'
        : 'Partitions : GregoBase (Graduale Romanum 1961, Liber Usualis, Missel 1962) gravées avec Exsurge. Textes : Divinum Officium. Traductions indicatives.'}</p>

      {vue && <Apercu pages={vue} onFermer={() => setVue(null)} telecharger={telecharger} occupe={occupe} />}
      {envoi && <Envoi livret={l} biblio={biblio} onFermer={() => setEnvoi(false)} />}
      {ajout && <AjoutPiece livret={l} biblio={biblio} onFermer={() => setAjout(false)} ajouter={ajouter} />}
      {autre && <AutrePartition piece={autre} onFermer={() => setAutre(null)} choisir={(id) => { choisir(autre, id); setAutre(null) }} />}
    </div>
  )
}

function Reglage({ etiquette, children }) {
  return <div className="min-w-0"><span className="etiquette">{etiquette}</span>{children}</div>
}

const Piece = memo(function Piece({ livret: l, p, biblio, majPiece, choisir, autre, deplacer, retirer }) {
  const titre = titrePiece(l, p)
  const rouge = p.type !== 'ordinaire'
  const cands = p.candidats || []
  return (
    <section className={`carte p-3 sm:p-4 ${p.actif ? '' : 'opacity-45'}`}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className={`text-xl font-semibold ${rouge ? 'text-[#b3122b]' : 'text-nuit'}`} style={{ fontFamily: TITRE }}>{titre}</h2>
        {(p.mariale ? 'ton simple' : p.latin) && <span className="italic text-nuit-600/80" style={{ fontFamily: SERIF }}>{p.mariale ? 'ton simple' : p.latin}</span>}
        <div className="ml-auto flex items-center gap-1">
          {p.supprimable && (<>
            <button className="btn-icone" onClick={() => deplacer(p.cle, -1)} aria-label="Monter" title="Monter"><ArrowUp className="h-4 w-4" /></button>
            <button className="btn-icone" onClick={() => deplacer(p.cle, 1)} aria-label="Descendre" title="Descendre"><ArrowDown className="h-4 w-4" /></button>
            <button className="btn-icone" onClick={() => retirer(p.cle)} aria-label="Retirer du livret" title="Retirer du livret"><Trash2 className="h-4 w-4" /></button>
          </>)}
          <label className="flex min-h-[36px] items-center gap-1.5 text-sm text-nuit-600"><input type="checkbox" checked={p.actif} onChange={(e) => majPiece(p.cle, { actif: e.target.checked })} />Dans le livret</label>
        </div>
      </div>
      {p.aChoisir && p.actif && <p className="mt-1 rounded bg-or-50 px-2 py-1 text-xs text-nuit">Deux mélodies possibles pour ce texte : vérifiez et choisissez ci-dessous.</p>}
      {cands.length > 0 && p.actif && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
          <select className="champ w-auto max-w-full py-1 text-xs" value={p.gabc || ''} onChange={(e) => choisir(p, Number(e.target.value))} aria-label="Partition">
            {cands.map((c) => <option key={c.id} value={c.id}>{c.i} · {c.v}{c.m ? ' · mode ' + c.m : ''}</option>)}
            {p.gabc && !cands.some((c) => c.id === p.gabc) && <option value={p.gabc}>Partition {p.gabc} (choisie)</option>}
          </select>
          {!p.valide && p.aChoisir && <button className="btn-clair px-2 py-1 text-xs" onClick={() => choisir(p, p.gabc)}><Check className="h-3.5 w-3.5" />Valider ce choix</button>}
          {p.valide && <span className="text-nuit-600/70">Choix validé (retenu pour cette messe)</span>}
          <button className="underline decoration-dotted text-nuit-600" onClick={autre}>Autre partition…</button>
        </div>
      )}
      {!cands.length && p.type === 'propre' && !p.mariale && !p.ajout && p.actif && (
        <div className="mt-2 text-xs"><button className="underline decoration-dotted text-nuit-600" onClick={autre}>Chercher une partition…</button></div>
      )}
      {p.actif && (p.type === 'oraison' || (p.type === 'texte' && !p.psaume)
        ? <Oraison p={p} taille={l.tailleOraisons} />
        : p.type === 'texte'
          ? <>{p.ref && <p className="mt-1 text-xs text-nuit-600/80">{p.ref}</p>}<Versets versets={versetsTexte(p)} taille={l.tailleOraisons} /></>
          : <Partition livret={l} p={p} biblio={biblio} />)}
      {p.actif && l.traductions && (p.trad || p.mariale) && p.ordinaire !== 'preface' && (
        <p className="mt-3 whitespace-pre-line border-l-2 border-[#5b2a6e] pl-3 text-sm italic text-nuit-600" style={{ fontFamily: SERIF }}>{p.mariale ? TRAD_MARIALES[p.mariale] : p.trad}</p>
      )}
    </section>
  )
})

/** Vêpres : partition(s), psaumes et pièces sans notes en deux colonnes, hymne strophe par strophe avec sa traduction. */
const PieceVepres = memo(function PieceVepres({ livret: l, p, majPiece }) {
  const [sp, setSp] = useState(undefined)
  useEffect(() => {
    let vivant = true
    if (p.type !== 'gabc') { setSp(null); return undefined }
    sourcePiece(l, p, null).then((x) => vivant && setSp(x)).catch(() => vivant && setSp(null))
    return () => { vivant = false }
  }, [p.type, p.src, p.gregobase])   // eslint-disable-line react-hooks/exhaustive-deps
  const cols = p.psaume || p.sansNotes ? colonnesVepres(p, sp?.versets) : null
  const trad = (t, vers) => l.traductions && t && <p className={`whitespace-pre-line italic leading-snug text-nuit-600 ${vers ? 'mb-2 mt-3 pl-10' : 'mt-2'}`} style={{ fontFamily: SERIF, fontSize: `${(Math.max(8, l.tailleOraisons - (vers ? 1 : 1.5)) * 1.45).toFixed(1)}px` }}>{t}</p>
  const strophes = sp?.strophes?.length > 1 ? sp.strophes : null
  const tr = p.tradStrophes || []
  return (
    <section className={`carte p-3 sm:p-4 ${p.actif ? '' : 'opacity-45'}`}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-xl font-semibold text-[#b3122b]" style={{ fontFamily: TITRE }}>{p.titre}{p.sansTitre && <span className="ml-2 align-middle text-xs font-normal text-nuit-600/70" style={{ fontFamily: 'inherit' }}>(sans titre dans le PDF)</span>}</h2>
        {p.latin && p.cle !== 'Oraison' && <span className="italic text-nuit-600/80" style={{ fontFamily: SERIF }}>{p.latin}</span>}
        <label className="ml-auto flex min-h-[36px] items-center gap-1.5 text-sm text-nuit-600"><input type="checkbox" checked={p.actif} onChange={(e) => majPiece(p.cle, { actif: e.target.checked })} />Dans le livret</label>
      </div>
      {p.actif && (<>
        {p.ref && !p.psaume && <p className="mb-1 text-xs text-nuit-600/80">{p.ref}</p>}
        {p.type === 'gabc' && sp === undefined && <span className="text-sm italic text-nuit-600/60">Gravure…</span>}
        {p.type === 'gabc' && sp === null && <p className="text-sm text-red-700">Partition indisponible.</p>}
        {strophes
          ? strophes.map((st, k) => {
            const t = k === strophes.length - 1 ? tr.slice(k).join('\n\n') : tr[k]
            return l.traductions && t
              ? <div key={k} className={`grid grid-cols-[64%_1fr] items-start gap-4 ${k ? 'mt-2' : ''}`}><Score source={st} /><p className="mt-1 whitespace-pre-line italic leading-snug text-nuit-600" style={{ fontFamily: SERIF, fontSize: `${(Math.max(8, l.tailleOraisons - 1) * 1.45).toFixed(1)}px` }}>{t}</p></div>
              : <div key={k} className={k ? 'mt-3' : ''}><Score source={st} /></div>
          })
          : sp?.source && <Score source={sp.source} />}
        {sp?.versets && l.traductions && tradTon(p) && <p className="mt-1 italic leading-snug text-nuit-600" style={{ fontFamily: SERIF, fontSize: `${(Math.max(8, l.tailleOraisons - 1.5) * 1.45).toFixed(1)}px` }}>{tradTon(p)}</p>}
        {cols
          ? <Colonnes cols={cols} traductions={l.traductions} taille={l.tailleOraisons} />
          : p.hymne && p.type === 'texte'
            ? String(p.texteLa || '').split('\n').map((t, k, st) => (
              <div key={k} className={k ? 'mt-3' : ''}><Oraison p={{ texteLa: t }} taille={l.tailleOraisons} />{trad(k === st.length - 1 ? (p.tradStrophes || []).slice(k).join('\n\n') : p.tradStrophes?.[k], true)}</div>))
            : <>{p.type === 'texte' && <Oraison p={p} taille={l.tailleOraisons} />}{!strophes && trad(p.trad)}</>}
      </>)}
    </section>
  )
})

function Score({ source }) {
  const boite = useRef(null)
  useEffect(() => {
    let largeur = 0, minuterie = null
    const graver = () => {
      const el = boite.current
      if (!el || Math.abs(el.clientWidth - largeur) < 8) return
      largeur = el.clientWidth
      chargerPolices().catch(() => {}).then(() => dessiner(el, source)).catch(() => { el.textContent = 'Partition indisponible.' })
    }
    graver()
    const ro = new ResizeObserver(() => { clearTimeout(minuterie); minuterie = setTimeout(graver, 250) })
    if (boite.current) ro.observe(boite.current)
    return () => { ro.disconnect(); clearTimeout(minuterie) }
  }, [source])
  return <div ref={boite} className="livret-partition min-h-[60px] text-nuit" />
}

function Colonnes({ cols, traductions, taille }) {
  const deux = traductions && cols.some((c) => c.fr)
  return (
    <div className={`mt-2 grid gap-x-4 gap-y-1 ${deux ? 'grid-cols-2' : 'grid-cols-1'}`} style={{ fontFamily: SERIF }}>
      {cols.map((c, i) => (
        <div key={i} className="contents">
          <p className="relative pl-5 text-justify leading-snug text-nuit" style={{ fontSize: `${(taille * 1.45).toFixed(1)}px` }}>
            {c.num && <span className="absolute left-0 top-[0.2em] w-4 text-right text-[0.68em] text-nuit-600/70">{c.num}</span>}
            {c.la.map((r, k) => (r.st === 'bold' ? <b key={k}>{r.s}</b> : r.st === 'italic' ? <i key={k}>{r.s}</i> : <span key={k}>{r.s}</span>))}
          </p>
          {deux && <p className="text-justify italic leading-snug text-nuit-600" style={{ fontSize: `${(Math.max(8, taille - 1.5) * 1.45).toFixed(1)}px` }}>{c.fr}</p>}
        </div>
      ))}
    </div>
  )
}

function Versets({ versets, taille }) {
  if (!versets?.length) return null
  return (
    <div className="mt-2 space-y-0.5 text-nuit" style={{ fontFamily: SERIF, fontSize: `${(taille * 1.565).toFixed(1)}px` }}>
      {versets.map((v, i) => (
        <p key={i} className="pl-6 -indent-0 leading-snug">
          <span className="-ml-6 inline-block w-5 pr-1 text-right align-baseline text-[0.7em] text-nuit-600/70">{v.num}</span>
          {v.runs.map((r, k) => (r.st === 'bold' ? <b key={k}>{r.s}</b> : r.st === 'italic' ? <i key={k}>{r.s}</i> : <span key={k}>{r.s}</span>))}
        </p>
      ))}
    </div>
  )
}

function Oraison({ p, taille }) {
  return <p className="mt-2 whitespace-pre-line leading-relaxed text-nuit" style={{ fontFamily: SERIF, fontSize: `${(taille * 1.565).toFixed(1)}px` }}>{p.texteLa}</p>
}

function Partition({ livret, p, biblio }) {
  const boite = useRef(null)
  const [info, setInfo] = useState({ ref: '', erreur: '' })
  const [versets, setVersets] = useState(null)
  const cle = JSON.stringify([p.gabc, p.mariale, p.ordinaire && [livret.kyriale, livret.credo, livret.preface, livret.requiem], p.src, p.gregobase, p.psaume && livret.psaumes])
  useEffect(() => {
    let vivant = true, minuterie = null, largeur = 0
    const graver = async () => {
      const el = boite.current
      if (!el || Math.abs(el.clientWidth - largeur) < 8) return
      largeur = el.clientWidth
      try {
        await chargerPolices().catch(() => {})
        const sp = await sourcePiece(livret, p, biblio)
        if (!vivant) return
        setInfo({ ref: refPiece(livret, p, sp), erreur: sp ? '' : 'Pas de partition trouvée dans GregoBase pour cette pièce.' })
        setVersets(sp?.versets || null)
        if (sp) await dessiner(el, sp.source)
        else el.innerHTML = ''
      } catch (e) { if (vivant) setInfo({ ref: '', erreur: e.message }) }
    }
    graver()
    const ro = new ResizeObserver(() => { clearTimeout(minuterie); minuterie = setTimeout(graver, 250) })
    if (boite.current) ro.observe(boite.current)
    return () => { vivant = false; ro.disconnect(); clearTimeout(minuterie) }
  }, [cle])   // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="mt-1">
      {info.ref && <p className="mb-2 text-xs text-nuit-600/80">{info.ref}</p>}
      <div ref={boite} className="livret-partition min-h-[60px] text-nuit"><span className="text-sm italic text-nuit-600/60">Gravure…</span></div>
      {info.erreur && <p className="text-sm text-red-700">{info.erreur}</p>}
      <Versets versets={versets} taille={livret.tailleOraisons} />
    </div>
  )
}

// ─────────────────────────────── Aperçu, autre partition, envoi ───────────────────────────────

function Apercu({ pages, onFermer, telecharger, occupe }) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-nuit-800/80" role="dialog" aria-modal="true" aria-label="Aperçu du PDF">
      <div className="flex flex-wrap items-center gap-2 bg-parchemin px-4 py-2" style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}>
        <strong className="mr-auto text-lg" style={{ fontFamily: TITRE }}>Aperçu</strong>
        <span className="text-sm text-nuit-600">{pages.length} page{pages.length > 1 ? 's' : ''} A4</span>
        <button className="btn-clair" onClick={onFermer} autoFocus>Fermer</button>
        <button className="btn-principal" onClick={telecharger} disabled={occupe}><Download className="h-4 w-4" />PDF</button>
      </div>
      <div className="flex-1 overflow-auto px-3 py-5" onClick={onFermer}>
        <div className="mx-auto flex max-w-[680px] flex-col items-center gap-5" onClick={(e) => e.stopPropagation()}>
          {pages.map((svg, i) => (
            <div key={i} className="w-full">
              <div className="aspect-[210/297] w-full bg-white shadow-2xl" dangerouslySetInnerHTML={{ __html: svg }} />
              <p className="mt-1 text-center text-xs text-white/70">{i + 1} / {pages.length}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function AutrePartition({ piece, onFermer, choisir }) {
  return (
    <Modale titre="Choisir une autre partition" onFermer={onFermer} large>
      <RechercheGB qInitial={String(piece.texteLa || '').split(/\s+/).slice(0, 2).join(' ')} partieInitiale={PARTIE_GB[piece.partie] || ''} choisir={(c) => choisir(c.id)} />
    </Modale>
  )
}

const ANNOTATIONS = { an: 'Ant.', hy: 'Hymn.', se: 'Seq.', in: 'Intr.', gr: 'Grad.', tr: 'Tract.', of: 'Off.', co: 'Comm.' }

/** Ajouter une pièce : chants courants (motets, hymnes, antiennes) ou n'importe quelle partition GregoBase. */
function AjoutPiece({ livret: l, biblio, onFermer, ajouter }) {
  const defaut = ['Communio', 'Postcommunio', 'Ite'].map((c) => l.pieces.find((p) => p.cle === c)).find(Boolean)
  const [apres, setApres] = useState(defaut?.cle || l.pieces[l.pieces.length - 1]?.cle || '')
  const [cherche, setCherche] = useState(false)
  const autres = biblio.autres || {}
  return (
    <Modale titre="Ajouter une pièce" onFermer={onFermer} large>
      <label className="mb-3 block text-sm"><span className="etiquette">Placer</span>
        <select className="champ" value={apres} onChange={(e) => setApres(e.target.value)}>
          <option value="">Au début du livret</option>
          {l.pieces.map((p) => <option key={p.cle} value={p.cle}>Après : {titrePiece(l, p)}</option>)}
        </select>
      </label>
      <div className="mb-3 flex gap-2 text-sm">
        <button className={cherche ? 'btn-clair' : 'btn-principal'} onClick={() => setCherche(false)}>Chants courants</button>
        <button className={cherche ? 'btn-principal' : 'btn-clair'} onClick={() => setCherche(true)}><Search className="h-4 w-4" />Chercher une partition</button>
      </div>
      {cherche
        ? <RechercheGB qInitial="" partieInitiale="" choisir={(c) => ajouter(pieceAjoutee(c.id, c.i.replace(/\s*\(.*\)\s*$/, ''), ANNOTATIONS[c.p] || ''), apres)} />
        : (
          <div className="space-y-3">
            {PIECES_AJOUT.map(([rubrique, liste]) => (
              <div key={rubrique}>
                <h3 className="etiquette">{rubrique}</h3>
                <div className="flex flex-wrap gap-2">
                  {liste.filter(([k]) => autres[k]).map(([k, titre, annot]) => (
                    <button key={k} className="btn-clair px-3 py-1.5 text-sm" onClick={() => ajouter(pieceAjoutee(autres[k], titre, annot), apres)}>{titre}</button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
    </Modale>
  )
}

function RechercheGB({ qInitial, partieInitiale, choisir }) {
  const [chants, setChants] = useState(null)
  const [q, setQ] = useState(qInitial)
  const [partie, setPartie] = useState(partieInitiale)
  useEffect(() => { indexChants().then(setChants) }, [])
  const res = useMemo(() => {
    if (!chants) return []
    const mots = plat(q).split(/[^a-z0-9]+/).filter(Boolean)
    if (!mots.length) return []
    const l = []
    for (const c of chants.values()) {
      if (partie && c.p !== partie) continue
      const t = plat(c.i)
      if (mots.every((w) => t.includes(w))) l.push(c)
      if (l.length > 80) break
    }
    return l
  }, [chants, q, partie])
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-2">
        <input className="champ flex-1" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Incipit (ex. Ave Maria)" autoFocus />
        <select className="champ w-auto" value={partie} onChange={(e) => setPartie(e.target.value)}>
          <option value="">Toutes les pièces</option>
          {Object.entries(NOMS_PARTIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      {!chants ? <Chargement /> : !res.length ? <p className="text-sm text-nuit-600">Aucune partition.</p> : (
        <ul className="divide-y divide-nuit-50">
          {res.map((c) => (
            <li key={c.id}><button className="flex w-full items-baseline gap-2 px-1 py-2 text-left hover:bg-nuit-50/60" onClick={() => choisir(c)}>
              <span className="min-w-0 flex-1"><span className="block">{c.i}</span><span className="block text-xs text-nuit-600/80">{[NOMS_PARTIES[c.p], c.m ? 'mode ' + c.m : '', c.v, c.s].filter(Boolean).join(' · ')}</span></span>
              <span className="text-xs text-nuit-600/60">n° {c.id}</span>
            </button></li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Envoi({ livret: l, biblio, onFermer }) {
  const notifier = useNotif()
  const [groupes, setGroupes] = useState(null)
  const [groupe, setGroupe] = useState('')
  const [sujet, setSujet] = useState(`Partitions – ${l.titre}${l.date ? ' – ' + dateCourte(l.date) : ''}`)
  const [corps, setCorps] = useState(`Bonjour,\n\nVoici les partitions de la messe « ${l.titre} »${l.date ? ' du ' + dateCourte(l.date) : ''}.\n\nBonne préparation !`)
  const [essai, setEssai] = useState(null)
  const [etat, setEtat] = useState('')
  const [occupe, setOccupe] = useState(false)
  useEffect(() => { api('livret.groupes').then(setGroupes).catch((e) => { setGroupes([]); notifier(e.message, 'erreur') }) }, [notifier])
  const changerGroupe = (g) => {
    setGroupe(g); setEssai(null)
    if (g) api('livret.envoyer', { groupe: g, essai: true, base64: 'x' }).then(setEssai).catch((e) => setEssai({ erreur: e.message }))
  }
  const envoyer = async () => {
    setOccupe(true)
    try {
      const { base64 } = await pdf(l, biblio, setEtat)
      setEtat('Envoi…')
      const r = await api('livret.envoyer', { groupe, sujet, corps, base64, nom: nomFichier(l) })
      notifier(`Livret envoyé à ${r.nb} personne${r.nb > 1 ? 's' : ''}`)
      onFermer()
    } catch (e) { notifier(e.message, 'erreur') } finally { setEtat(''); setOccupe(false) }
  }
  return (
    <Modale titre="Envoyer le livret" onFermer={onFermer} pied={<>
      <button className="btn-clair" onClick={onFermer}>Annuler</button>
      <button className="btn-principal" onClick={envoyer} disabled={occupe || !groupe || !essai || essai.erreur}>{occupe ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}Envoyer le PDF</button>
    </>}>
      <div className="space-y-3">
        <div>
          <label className="etiquette" htmlFor="envoi-groupe">Groupe de contacts</label>
          {!groupes ? <Chargement /> : (
            <select id="envoi-groupe" className="champ" value={groupe} onChange={(e) => changerGroupe(e.target.value)}>
              <option value="">— choisir —</option>
              {groupes.map((g) => <option key={g.id} value={g.id}>{g.nom} ({g.nb})</option>)}
            </select>
          )}
          {essai && !essai.erreur && <p className="mt-1 text-xs text-nuit-600">{essai.nb} destinataire{essai.nb > 1 ? 's' : ''} en copie cachée{essai.sans ? ` · ${essai.sans} sans adresse e-mail` : ''}</p>}
          {essai?.erreur && <p className="mt-1 text-xs text-red-700">{essai.erreur}</p>}
        </div>
        <div><label className="etiquette" htmlFor="envoi-sujet">Objet</label><input id="envoi-sujet" className="champ" value={sujet} onChange={(e) => setSujet(e.target.value)} /></div>
        <div><label className="etiquette" htmlFor="envoi-corps">Message</label><textarea id="envoi-corps" className="champ min-h-[140px]" value={corps} onChange={(e) => setCorps(e.target.value)} /></div>
        <p className="text-xs text-nuit-600">Le PDF (pièces cochées, réglages actuels) est joint au message, envoyé depuis l’adresse du secrétariat.</p>
        {etat && <p className="flex items-center gap-2 text-xs text-nuit-600"><Loader2 className="h-3.5 w-3.5 animate-spin" />{etat}</p>}
      </div>
    </Modale>
  )
}

