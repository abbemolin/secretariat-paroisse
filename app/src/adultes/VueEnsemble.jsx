// Vue d'ensemble d'un groupe d'adultes (catéchumènes ou confirmands) : une ligne par personne,
// une case par étape et par pièce, ce qui manque en haut. Tout vient de la liste des dossiers (rien à ressaisir).
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, FileSpreadsheet, Loader2, Mail, Minus, Printer, Smartphone } from 'lucide-react'
import { api, precharger } from '../api.js'
import { useApp } from '../App.jsx'
import { Chargement, Erreur, Modale, Vide, imprimerHtml, nb, pluriel, useCharger, useConfirmer, useNotif } from '../ui.jsx'
import { ALERTES, TYPES, anneeSacrements, documentsDe, estOptionnel, etapesDe } from '../types.js'
import { ETATS_APP, estNeophyte } from '../catechumenat/ListeCatechumenes.jsx'
import { Redaction } from '../pages/Courrier.jsx'

const jourMois = (iso) => new Date(String(iso).length === 10 ? iso + 'T12:00:00' : iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })
const dansJours = (iso) => Math.round((new Date(String(iso).slice(0, 10) + 'T12:00:00') - new Date(new Date().toISOString().slice(0, 10) + 'T12:00:00')) / 86400000)
const echappe = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Ce qu'on sait d'une personne, mis à plat pour le tableau. */
export function ligneDe(d) {
  const etapes = etapesDe(d.type, d).map((e) => {
    const fait = d.etapes.includes(e.cle), sansObjet = !fait && estOptionnel(e, d)
    return { cle: e.cle, label: e.label, etat: fait ? 'fait' : sansObjet ? 'sans' : 'afaire' }
  })
  // Étape sautée : pas faite alors qu'une étape plus loin l'est déjà
  let dernierFait = -1
  etapes.forEach((e, i) => { if (e.etat === 'fait') dernierFait = i })
  etapes.forEach((e, i) => { if (e.etat === 'afaire' && i < dernierFait) e.etat = 'sautee' })
  const pieces = documentsDe(d.type, d).map((p) => ({ cle: p.cle, label: p.label, etat: d.documents.includes(p.cle) ? 'fait' : 'afaire' }))
  const accompagnateur = String(d.liste?.accompagnateur ?? d.infos?.accompagnateurs ?? '').trim()
  const parrain = String(d.liste?.parrain ?? d.infos?.parrain_marraine ?? '').trim()
  const prochaine = etapes.find((e) => e.etat === 'sautee') || etapes.find((e) => e.etat === 'afaire')
  const manquantes = pieces.filter((p) => p.etat !== 'fait')
  const sautees = etapes.filter((e) => e.etat === 'sautee')
  return { d, etapes, pieces, accompagnateur, parrain, prochaine, manquantes, sautees,
    faites: etapes.filter((e) => e.etat === 'fait').length, total: etapes.filter((e) => e.etat !== 'sans').length }
}

/** Les personnes du groupe encore en chemin. */
export function enChemin(dossiers, type) {
  return (dossiers || []).filter((d) => d.type === type && d.etat === 'ouvert' &&
    (type !== 'catechumene' || (!estNeophyte(d) && !d.etapes.includes('sacrements'))))
}

const CASE = {
  fait: 'border-green-600 bg-green-600 text-white',
  afaire: 'border-nuit-600/40 bg-white text-transparent',
  sautee: 'border-red-600 bg-red-50 text-red-700',
  sans: 'border-transparent bg-nuit-50 text-nuit-600/60'
}
const TITRE_ETAT = { fait: 'fait', afaire: 'à faire', sautee: 'sautée (une étape suivante est déjà faite)', sans: 'sans objet' }

function Case({ c, nom, onClick, occupe }) {
  const contenu = occupe ? <Loader2 className="h-3 w-3 animate-spin text-nuit-600" /> : c.etat === 'fait' ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : c.etat === 'sans' ? <Minus className="h-3 w-3" /> : c.etat === 'sautee' ? <span className="text-xs font-bold leading-none">!</span> : null
  const classe = `flex h-6 w-6 items-center justify-center rounded border ${CASE[c.etat]}`
  const titre = `${nom} — ${c.label} : ${TITRE_ETAT[c.etat]}`
  if (!onClick || c.etat === 'sans') return <span className={classe} title={titre} aria-label={titre}>{contenu}</span>
  return <button type="button" className={`${classe} transition hover:ring-2 hover:ring-or/50`} title={titre + (c.etat === 'fait' ? ' — cliquer pour décocher' : ' — cliquer pour cocher')} aria-label={titre} aria-pressed={c.etat === 'fait'} disabled={occupe} onClick={onClick}>{contenu}</button>
}

// Intitulés courts des colonnes (l'intitulé entier reste en infobulle et à l'impression)
const COURTS = { accompagnateur: 'Accompagnateur', entree: 'Entrée en catéchuménat', sacrements: 'Sacrements', registre: 'Registre', parcours: 'Parcours', profession_foi: 'Profession de foi',
  notification: 'Notification paroisse', cert_parrain: 'Certificat parrain', cert_bapteme: 'Certificat baptême', photo: 'Photo' }
const court = (x) => COURTS[x.cle] || x.label
const TETE = 'px-1 pb-2 align-bottom text-left text-xs font-medium text-nuit-600'
function TeteVerticale({ x }) {
  return <th className="w-8 px-0.5 pb-2 align-bottom" title={x.label}><span className="inline-block whitespace-nowrap text-xs font-medium text-nuit-600" style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}>{court(x)}</span></th>
}

function Compteur({ titre, valeur, sous, alerte }) {
  return (
    <div className="carte px-4 py-3"><div className="text-xs text-nuit-600">{titre}</div><div className="font-titre text-2xl font-semibold leading-tight text-nuit">{valeur}</div>
      {sous && <div className={`text-xs ${alerte ? 'text-red-700' : 'text-nuit-600/80'}`}>{sous}</div>}</div>
  )
}

export default function VueEnsemble({ type, calendrier }) {
  const { ecrit, utilisateur, reglages } = useApp()
  const notifier = useNotif(), confirmer = useConfirmer()
  const t = TYPES[type], cat = type === 'catechumene'
  const { data, chargement, erreur, recharger, setData } = useCharger(() => api('dossiers.liste', {}), [], ['dossiers.liste', {}])
  const peutEcrire = ecrit('dossiers', type)
  const [annee, setAnnee] = useState(null)      // null = pas encore choisi ; '' = toutes ; 'aucune' ; '2027'…
  const [occupe, setOccupe] = useState('')
  const [choixManque, setChoixManque] = useState(false)
  const [mail, setMail] = useState(null)        // { item, sorte, personnes }
  const [exporte, setExporte] = useState(false)

  const tous = useMemo(() => enChemin(data, type), [data, type])
  const annees = [...new Set(tous.map(anneeSacrements).filter(Boolean))].sort()
  const sansAnnee = tous.filter((d) => !anneeSacrements(d)).length
  // Promotion affichée d'abord : la plus proche à venir
  const anneeVue = annee !== null ? annee : (annees.find((a) => Number(a) >= new Date().getFullYear()) || annees[annees.length - 1] || (sansAnnee ? 'aucune' : ''))
  const lignes = useMemo(() => tous.filter((d) => !anneeVue || (anneeVue === 'aucune' ? !anneeSacrements(d) : anneeSacrements(d) === anneeVue))
    .sort((a, b) => a.nom.localeCompare(b.nom)).map(ligneDe), [tous, anneeVue])
  const modeleEtapes = t.etapes, modelePieces = t.documents
  const libelleGroupe = `${t.pluriel}${anneeVue === 'aucune' ? ' – année non fixée' : anneeVue ? ` – ${cat ? 'sacrements' : 'confirmations'} ${anneeVue}` : ''}`

  // ─── Ce qui demande une action ───
  const lettres = lignes.filter((l) => l.etapes.some((e) => e.cle === 'lettre' && e.etat === 'fait')).length
  const avecManques = lignes.filter((l) => l.manquantes.length)
  const nbPieces = avecManques.reduce((n, l) => n + l.manquantes.length, 0)
  const sansAcc = lignes.filter((l) => !l.accompagnateur), sansParrain = lignes.filter((l) => !l.parrain)
  const inscrits = lignes.filter((l) => l.d.retraite).length
  const echeance = (() => {
    const aujourdhui = new Date().toISOString().slice(0, 10)
    const dates = []
    if (cat && calendrier) calendrier.forEach((ev) => { if (ev.date >= aujourdhui && (ev.cible === 'tous' || (anneeVue && ev.cible === 'cat:' + anneeVue) || (anneeVue === 'aucune' && ev.cible === 'cat:attente'))) dates.push({ date: ev.date, titre: ev.titre }) })
    lignes.forEach((l) => { const r = l.d.retraite; if (r?.date && String(r.date).slice(0, 10) >= aujourdhui) dates.push({ date: String(r.date).slice(0, 10), titre: 'Retraite' }) })
    return dates.sort((a, b) => a.date.localeCompare(b.date))[0] || null
  })()
  const prenoms = (l) => l.slice(0, 3).map((x) => x.d.nom.split(' ')[0]).join(', ') + (l.length > 3 ? '…' : '')

  // ─── Cocher une case ───
  async function basculer(l, sorte, c) {
    const fait = c.etat === 'fait'
    if (fait && !(await confirmer({ titre: `Décocher « ${c.label} » ?`, texte: `${l.d.nom} : ${sorte === 'etapes' ? 'cette étape ne sera plus marquée comme faite' : 'cette pièce ne sera plus marquée comme reçue'}.`, bouton: 'Décocher' }))) return
    const valeur = fait ? null : sorte === 'etapes' ? { fait: true, date: new Date().toISOString(), par: utilisateur.nom, libelle: c.label } : { recu: true, date: new Date().toISOString() }
    const cle = l.d.id + ':' + sorte + ':' + c.cle
    setOccupe(cle)
    try {
      await api('dossiers.modifier', { id: l.d.id, modifs: { [sorte]: { [c.cle]: valeur } } })
      setData((liste) => (liste || []).map((x) => (x.id !== l.d.id ? x : { ...x, [sorte]: fait ? x[sorte].filter((k) => k !== c.cle) : [...x[sorte], c.cle] })))
      notifier(`${l.d.nom} : « ${c.label} » ${fait ? 'décoché' : sorte === 'etapes' ? 'fait' : 'reçu'}`)
    } catch (e) { notifier(e.message, 'erreur'); recharger() } finally { setOccupe('') }
  }

  // ─── Écrire à ceux à qui il manque… ───
  const manques = [
    ...modeleEtapes.map((e) => ({ sorte: 'etapes', cle: e.cle, label: e.label, personnes: lignes.filter((l) => l.etapes.some((x) => x.cle === e.cle && (x.etat === 'afaire' || x.etat === 'sautee'))) })),
    ...modelePieces.map((p) => ({ sorte: 'documents', cle: p.cle, label: p.label, personnes: lignes.filter((l) => l.pieces.some((x) => x.cle === p.cle && x.etat !== 'fait')) }))
  ]

  // ─── Imprimer, exporter ───
  const colonnesTexte = (l) => [
    ...(cat ? [l.accompagnateur] : []), l.parrain, l.d.fraternite?.equipe ? l.d.fraternite.equipe : '',
    l.d.retraite ? 'Inscrit' + (l.d.retraite.date ? ' (' + jourMois(l.d.retraite.date) + ')' : '') : '',
    ...(cat ? [ETATS_APP[l.d.app?.etat || 'aucun'].nom] : [])
  ]
  const tetesTexte = [...(cat ? ['Accompagnateur'] : []), 'Parrain / marraine', 'Fraternité', 'Retraite', ...(cat ? ['App personnelle'] : [])]
  function imprimer() {
    const signe = { fait: '✓', afaire: '', sautee: '!', sans: '–' }
    const th = (x) => `<th class="v"><span>${echappe(x.label)}</span></th>`
    const corps = lignes.map((l) => `<tr><td class="n">${echappe(l.d.nom)}</td>${l.etapes.length === modeleEtapes.length ? l.etapes.map((e) => `<td class="c ${e.etat}">${signe[e.etat]}</td>`).join('') : modeleEtapes.map((m) => { const e = l.etapes.find((x) => x.cle === m.cle); return `<td class="c ${e ? e.etat : 'sans'}">${e ? signe[e.etat] : '–'}</td>` }).join('')}<td class="s"></td>${modelePieces.map((m) => { const p = l.pieces.find((x) => x.cle === m.cle); return `<td class="c ${p ? p.etat : 'sans'}">${p ? signe[p.etat] : '–'}</td>` }).join('')}<td class="s"></td>${colonnesTexte(l).map((v) => `<td>${echappe(v)}</td>`).join('')}</tr>`).join('')
    imprimerHtml(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${echappe(libelleGroupe)}</title><style>
      @page { size: A4 landscape; margin: 10mm } body { font-family: Arial, Helvetica, sans-serif; font-size: 9pt; color: #111 }
      h1 { font-size: 14pt; margin: 0 0 1mm } p { margin: 0 0 4mm; color: #555; font-size: 8.5pt }
      table { border-collapse: collapse; width: 100% } td, th { border: 0.3pt solid #999; padding: 1.2mm 1.5mm; text-align: left; vertical-align: middle }
      th { font-size: 8pt; background: #f3f3f3 } th.v { height: 34mm; width: 6mm; padding: 1mm 0; vertical-align: bottom; text-align: center } th.v span { writing-mode: vertical-rl; transform: rotate(180deg); white-space: nowrap }
      td.c { text-align: center; width: 6mm; font-weight: bold } td.c.sautee { background: #f6d5d5 } td.c.sans { color: #999; background: #f3f3f3 } td.n { font-weight: bold; white-space: nowrap } .s { border: 0; width: 2mm; background: #fff }
      tr { page-break-inside: avoid } thead { display: table-header-group }
    </style></head><body><h1>${echappe(libelleGroupe)}</h1><p>${echappe(reglages?.paroisse || '')} · ${nb(lignes.length, 'personne', 'personnes')} · ${new Date().toLocaleDateString('fr-FR')} · ✓ fait ou reçu · ! étape sautée · – sans objet</p>
    <table><thead><tr><th>Personne</th>${modeleEtapes.map(th).join('')}<th class="s"></th>${modelePieces.map(th).join('')}<th class="s"></th>${tetesTexte.map((x) => `<th>${echappe(x)}</th>`).join('')}</tr></thead><tbody>${corps}</tbody></table></body></html>`)
  }
  async function exporter() {
    setExporte(true)
    try {
      const { default: ecrireXlsx } = await import('write-excel-file/browser')
      const mot = { fait: 'oui', afaire: '', sautee: 'à faire', sans: 'sans objet' }
      const entete = ['Nom', 'Année', 'Étapes faites', 'Prochaine étape', ...modeleEtapes.map((e) => e.label), ...modelePieces.map((p) => 'Pièce : ' + p.label), ...tetesTexte, 'E-mail', 'Téléphone']
      const corps = lignes.map((l) => [l.d.nom, anneeSacrements(l.d), `${l.faites}/${l.total}`, l.prochaine ? l.prochaine.label : 'Toutes les étapes faites',
        ...modeleEtapes.map((m) => mot[l.etapes.find((x) => x.cle === m.cle)?.etat || 'sans']), ...modelePieces.map((m) => (l.pieces.find((x) => x.cle === m.cle)?.etat === 'fait' ? 'reçue' : '')),
        ...colonnesTexte(l), l.d.email, l.d.telephone])
      const cellule = (v, gras) => ({ value: String(v ?? ''), type: String, fontWeight: gras ? 'bold' : undefined, wrap: false })
      await ecrireXlsx([entete.map((v) => cellule(v, true)), ...corps.map((r) => r.map((v) => cellule(v)))], {
        sheet: 'Vue d\'ensemble', stickyRowsCount: 1, columns: entete.map((h, i) => ({ width: i === 0 ? 28 : Math.min(34, Math.max(11, h.length + 2)) }))
      }).toFile(`${libelleGroupe} ${new Date().toLocaleDateString('fr-FR').replace(/\//g, '-')}.xlsx`)
    } catch (e) { notifier(e.message, 'erreur') } finally { setExporte(false) }
  }

  if (chargement && !data) return <Chargement />
  const pastille = (actif) => `pastille border py-1 ${actif ? 'border-or bg-or text-white' : 'border-or/40 bg-white text-or-600'}`
  return (
    <>
      <Erreur erreur={erreur} reessayer={recharger} />
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        {annees.map((a) => <button key={a} onClick={() => setAnnee(a)} className={pastille(anneeVue === a)}>{cat ? 'Sacrements' : 'Confirmations'} {a} <span className="ml-1 opacity-70">{tous.filter((d) => anneeSacrements(d) === a).length}</span></button>)}
        {sansAnnee > 0 && <button onClick={() => setAnnee('aucune')} className={pastille(anneeVue === 'aucune')}>Année non fixée <span className="ml-1 opacity-70">{sansAnnee}</span></button>}
        {(annees.length + (sansAnnee ? 1 : 0)) > 1 && <button onClick={() => setAnnee('')} className={pastille(anneeVue === '')}>Tous <span className="ml-1 opacity-70">{tous.length}</span></button>}
        <span className="ml-auto flex flex-wrap gap-2">
          <button className="btn-clair py-1.5 text-xs" disabled={!peutEcrire || !lignes.length} onClick={() => setChoixManque(true)} title="Un mail personnel à chacune des personnes à qui il manque la même étape ou la même pièce"><Mail className="h-3.5 w-3.5" />Écrire à ceux à qui il manque…</button>
          <button className="btn-clair py-1.5 text-xs" disabled={!lignes.length} onClick={imprimer}><Printer className="h-3.5 w-3.5" />Imprimer</button>
          <button className="btn-clair py-1.5 text-xs" disabled={!lignes.length || exporte} onClick={exporter}>{exporte ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}Tableur</button>
        </span>
      </div>

      {!lignes.length ? <Vide icone={Check} texte={`Aucun ${t.court.toLowerCase()} en chemin dans ce groupe.`} /> : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {echeance ? <Compteur titre="Prochaine échéance" valeur={echeance.titre} sous={`${jourMois(echeance.date)} · ${dansJours(echeance.date) === 0 ? 'aujourd\'hui' : dansJours(echeance.date) === 1 ? 'demain' : 'dans ' + dansJours(echeance.date) + ' jours'}`} />
              : <Compteur titre="Personnes" valeur={lignes.length} sous={libelleGroupe} />}
            <Compteur titre="Lettres à l'évêque" valeur={`${lettres} / ${lignes.length}`} sous={lettres < lignes.length ? nb(lignes.length - lettres, 'manquante', 'manquantes') : 'toutes reçues'} alerte={lettres < lignes.length} />
            <Compteur titre="Pièces manquantes" valeur={nbPieces} sous={nbPieces ? `chez ${nb(avecManques.length, 'personne', 'personnes')}` : 'tous les dossiers sont complets'} />
            {cat ? <Compteur titre="Sans accompagnateur" valeur={sansAcc.length} sous={sansAcc.length ? prenoms(sansAcc) : 'chacun est accompagné'} alerte={sansAcc.length > 0} />
              : <Compteur titre="Inscrits à la retraite" valeur={`${inscrits} / ${lignes.length}`} sous={sansParrain.length ? `${nb(sansParrain.length, 'personne', 'personnes')} sans parrain ni marraine` : 'chacun a un parrain ou une marraine'} />}
          </div>

          {/* Ordinateur : le tableau */}
          <div className="carte hidden overflow-x-auto p-3 md:block">
            <table className="w-full border-collapse text-sm">
              <thead><tr>
                <th className={TETE}>Personne</th>
                {modeleEtapes.map((e) => <TeteVerticale key={e.cle} x={e} />)}
                <th className="w-3" />
                {modelePieces.map((p) => <TeteVerticale key={p.cle} x={p} />)}
                <th className="w-3" />
                {cat && <th className={TETE}>Accompagnateur</th>}
                <th className={TETE}>Parrain / marraine</th><th className={TETE}>Fraternité</th><th className={TETE}>Retraite</th>
                {cat && <th className={TETE}>App</th>}
              </tr></thead>
              <tbody>{lignes.map((l) => (
                <tr key={l.d.id} className="border-t border-nuit-100">
                  <td className="py-2 pr-3">
                    <Link to={`/dossiers/${l.d.id}`} onPointerEnter={() => precharger('dossiers.lire', { id: l.d.id })} className="font-medium text-nuit hover:underline">{l.d.nom}</Link>
                    <div className="flex flex-wrap items-center gap-1 text-xs text-nuit-600/80"><span>{l.faites}/{l.total} {pluriel(l.total, 'étape', 'étapes')}</span>
                      {l.d.alertes?.map((a) => <span key={a} className={`pastille py-0 text-xs ${ALERTES[a]?.classe}`}>{ALERTES[a]?.nom}</span>)}</div>
                  </td>
                  {modeleEtapes.map((m) => { const e = l.etapes.find((x) => x.cle === m.cle) || { cle: m.cle, label: m.label, etat: 'sans' }; return <td key={m.cle} className="px-0.5 py-2"><Case c={e} nom={l.d.nom} occupe={occupe === l.d.id + ':etapes:' + m.cle} onClick={peutEcrire ? () => basculer(l, 'etapes', e) : null} /></td> })}
                  <td />
                  {modelePieces.map((m) => { const p = l.pieces.find((x) => x.cle === m.cle) || { cle: m.cle, label: m.label, etat: 'sans' }; return <td key={m.cle} className="px-0.5 py-2"><Case c={p} nom={l.d.nom} occupe={occupe === l.d.id + ':documents:' + m.cle} onClick={peutEcrire ? () => basculer(l, 'documents', p) : null} /></td> })}
                  <td />
                  {cat && <td className="px-1 py-2 text-xs">{l.accompagnateur || <span className="text-red-700">à désigner</span>}</td>}
                  <td className="px-1 py-2 text-xs">{l.parrain || <span className="text-nuit-600/60">à trouver</span>}</td>
                  <td className="px-1 py-2 text-xs">{l.d.fraternite?.equipe || <span className="text-nuit-600/60">—</span>}</td>
                  <td className="px-1 py-2 text-xs">{l.d.retraite ? <span className="text-green-800">Inscrit{l.d.retraite.date ? ' · ' + jourMois(l.d.retraite.date) : ''}</span> : <span className="text-nuit-600/60">—</span>}</td>
                  {cat && <td className="px-1 py-2"><span className={`pastille gap-0.5 whitespace-nowrap border py-0 text-xs ${ETATS_APP[l.d.app?.etat || 'aucun'].classe}`}><Smartphone className="h-2.5 w-2.5" />{{ installee: 'Installée', ouverte: 'Ouverte', jamais: 'Jamais ouverte', aucun: 'Pas créée' }[l.d.app?.etat || 'aucun']}</span></td>}
                </tr>
              ))}</tbody>
            </table>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-nuit-100 pt-2 text-xs text-nuit-600/80">
              <span className="flex items-center gap-1"><span className={`inline-flex h-4 w-4 items-center justify-center rounded border ${CASE.fait}`}><Check className="h-2.5 w-2.5" strokeWidth={3} /></span>fait ou reçu</span>
              <span className="flex items-center gap-1"><span className={`inline-block h-4 w-4 rounded border ${CASE.afaire}`} />à faire</span>
              <span className="flex items-center gap-1"><span className={`inline-flex h-4 w-4 items-center justify-center rounded border text-[10px] font-bold ${CASE.sautee}`}>!</span>étape sautée (une étape suivante est déjà faite)</span>
              <span className="flex items-center gap-1"><span className={`inline-flex h-4 w-4 items-center justify-center rounded border ${CASE.sans}`}><Minus className="h-2.5 w-2.5" /></span>sans objet</span>
              {peutEcrire && <span className="ml-auto">Un clic sur une case la coche.</span>}
            </div>
          </div>

          {/* Téléphone : une carte par personne */}
          <div className="space-y-2 md:hidden">{lignes.map((l) => (
            <Link key={l.d.id} to={`/dossiers/${l.d.id}`} className="carte block px-4 py-3">
              <div className="flex items-baseline justify-between gap-2"><span className="font-medium text-nuit">{l.d.nom}</span><span className="shrink-0 text-xs text-nuit-600/80">{l.faites}/{l.total} {pluriel(l.total, 'étape', 'étapes')}</span></div>
              <div className="mt-1.5 flex gap-0.5" aria-hidden="true">{l.etapes.filter((e) => e.etat !== 'sans').map((e) => <span key={e.cle} className={`h-1.5 flex-1 rounded-full ${e.etat === 'fait' ? 'bg-green-600' : e.etat === 'sautee' ? 'bg-red-500' : 'bg-nuit-100'}`} />)}</div>
              <div className="mt-2 text-sm text-nuit-600">{l.prochaine ? <>Prochaine étape : <span className={l.prochaine.etat === 'sautee' ? 'font-medium text-red-700' : 'font-medium text-nuit'}>{l.prochaine.label}</span></> : 'Toutes les étapes sont faites'}</div>
              {l.manquantes.length > 0 && <div className="mt-0.5 text-xs text-nuit-600/80">Pièces manquantes : {l.manquantes.map((p) => p.label).join(', ')}</div>}
              <div className="mt-1.5 flex flex-wrap gap-1 text-xs">
                {cat && <span className={`pastille py-0 ${l.accompagnateur ? 'bg-nuit-50 text-nuit-600' : 'bg-red-50 text-red-700'}`}>{l.accompagnateur ? 'Acc. ' + l.accompagnateur : 'Sans accompagnateur'}</span>}
                <span className="pastille bg-nuit-50 py-0 text-nuit-600">{l.parrain ? 'Parrain : ' + l.parrain : 'Parrain à trouver'}</span>
                {l.d.fraternite?.equipe && <span className="pastille bg-nuit-50 py-0 text-nuit-600">Fraternité {l.d.fraternite.equipe}</span>}
                {l.d.retraite && <span className="pastille bg-green-50 py-0 text-green-800">Retraite : inscrit</span>}
                {cat && <span className={`pastille border py-0 ${ETATS_APP[l.d.app?.etat || 'aucun'].classe}`}>{ETATS_APP[l.d.app?.etat || 'aucun'].nom}</span>}
              </div>
            </Link>
          ))}</div>
        </>
      )}

      {choixManque && (
        <Modale titre="Écrire à ceux à qui il manque…" onFermer={() => setChoixManque(false)}>
          <p className="mb-3 text-sm text-nuit-600">{libelleGroupe}. Choisissez ce qui manque : chaque personne concernée reçoit un mail personnel, que vous relisez avant l'envoi.</p>
          {[['etapes', 'Une étape'], ['documents', 'Une pièce']].map(([sorte, titre]) => (
            <div key={sorte} className="mb-3"><div className="etiquette">{titre}</div>
              <div className="carte divide-y divide-nuit-100">{manques.filter((m) => m.sorte === sorte).map((m) => {
                const avec = m.personnes.filter((l) => l.d.email)
                return <button key={m.cle} type="button" disabled={!avec.length} className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-nuit-50 disabled:opacity-50"
                  onClick={() => { setChoixManque(false); setMail({ ...m, personnes: avec }) }}>
                  <span>{m.label}</span><span className="shrink-0 text-xs text-nuit-600/80">{m.personnes.length ? nb(m.personnes.length, 'personne', 'personnes') + (avec.length < m.personnes.length ? ` (${avec.length} avec e-mail)` : '') : 'à jour pour tous'}</span></button>
              })}</div></div>
          ))}
        </Modale>
      )}
      {mail && <Redaction mode="nouveau" sujet={`Votre dossier : ${mail.label}`}
        corps={`Bonjour {prenom},\n\n${mail.sorte === 'documents' ? `Pour compléter votre dossier, il nous manque encore cette pièce : ${mail.label}.` : `Dans votre parcours, il reste cette étape : ${mail.label}.`}\n\n`}
        destinataires={`Un mail personnel à chacune des ${nb(mail.personnes.length, 'personne', 'personnes')} à qui il manque « ${mail.label} » : ${mail.personnes.map((l) => l.d.nom).join(', ')} ({prenom} est rempli pour chacun)`}
        envoiPersonnalise={({ sujet, corps, signature }) => api(cat ? 'catechumenat.mail' : 'conf.relancer', { ids: mail.personnes.map((l) => l.d.id), sujet, corps, signature })}
        onFermer={() => setMail(null)} onEnvoye={(r) => { setMail(null); notifier(`Envoyé à ${nb(r?.nb ?? mail.personnes.length, 'personne', 'personnes')}`) }} />}
    </>
  )
}
