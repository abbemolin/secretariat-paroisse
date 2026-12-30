import { useMemo, useRef, useState } from 'react'
import { ArrowLeft, Check, CircleAlert, Eye, FileText, Loader2, Plus, Printer, Trash2, ScrollText } from 'lucide-react'
import { api } from '../api.js'
import { Modale, useNotif, dateCourte } from '../ui.jsx'
import { htmlVersPdf } from '../pdf.js'
import { PERSONNES, RUBRIQUES_DEBUT, RUBRIQUES_FIN, DOCUMENTS_JOINTS, rubriquesPersonne, defautsM1, valeurM1, temoinsM1, htmlM1, valeursImpressionM1, dateLongue, manquesM1 } from '../mariageM1.js'
import { etatPieceFiances } from './PieceDossier.jsx'

const versLocal = (iso) => { const x = new Date(iso); return Number.isNaN(x.getTime()) ? '' : new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 16) }
export const LIBELLE_M1 = 'Dossier administratif (M 1)'

/**
 * Dossier administratif en vue du mariage (formulaire M 1) : écran de saisie dans l'ordre du formulaire,
 * rubriques 1 à 15, fiancé puis fiancée. Les valeurs sont celles du dossier (enregistrement automatique de la page).
 * props : d (dossier lu), b (brouillon), setB, lecture, ctx { reglages, utilisateurs }, changerDate, basculerDoc, avantAction, onArchive, onFermer, onDemandeActe, onVoirPiece, etat
 */
export default function DossierAdministratif({ d, b, setB, lecture, ctx, changerDate, basculerDoc, avantAction, onArchive, onFermer, onDemandeActe, onVoirPiece, etat }) {
  const dossier = { ...d, ...b }
  const def = useMemo(() => defautsM1({ ...d, ...b }, ctx), [d, b, ctx])
  const [personne, setPersonne] = useState('fiance')
  const [apercu, setApercu] = useState(false)
  const maj = (cle, v) => setB({ ...b, infos: { ...b.infos, [cle]: v } })
  const v = (cle) => valeurM1(b.infos, def, cle)
  const temoins = temoinsM1(b.infos, def)
  const majTemoins = (liste) => maj('temoins_liste', liste)
  const aller = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  // Ce qui manque (état religieux et baptême, témoins, pièces) : un clic mène à la rubrique
  const manques = useMemo(() => manquesM1({ ...d, ...b }, def), [d, b, def])
  const allerManque = (x) => { setPersonne(x.p); setTimeout(() => aller(x.vers), 60) }

  const Champ = (c) => {
    if (c.type === 'doc') {
      const doc = b.documents[c.cle] || {}
      return (
        <label key={c.cle} className="flex cursor-pointer items-center gap-2 rounded-lg px-1 py-1.5 text-sm sm:col-span-2">
          <button type="button" disabled={lecture} onClick={() => basculerDoc({ cle: c.cle })} className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${doc.recu ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-nuit-100 bg-white'}`}>{doc.recu && <Check className="h-3 w-3" />}</button>
          <span className="flex-1">{c.label}</span>
          {doc.a_verifier && !doc.recu && <span className="pastille bg-amber-50 text-amber-900">déposé, à vérifier</span>}
        </label>
      )
    }
    if (c.type === 'case') {
      const on = !!v(c.cle)
      return (
        <label key={c.cle} className="flex cursor-pointer items-center gap-2 rounded-lg px-1 py-1.5 text-sm sm:col-span-2">
          <button type="button" disabled={lecture} onClick={() => maj(c.cle, !on)} className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${on ? 'border-nuit bg-nuit text-white' : 'border-nuit-100 bg-white'}`}>{on && <Check className="h-3 w-3" />}</button>
          <span>{c.label}</span>
        </label>
      )
    }
    if (c.type === 'ouinon') {
      const val = v(c.cle)
      return (
        <div key={c.cle} className="flex items-center gap-2 text-sm sm:col-span-2">
          <span className="flex-1">{c.label}</span>
          {['oui', 'non'].map((x) => (
            <button key={x} type="button" disabled={lecture} onClick={() => maj(c.cle, val === x ? '' : x)}
              className={`pastille border px-3 py-1 uppercase ${val === x ? 'border-nuit bg-nuit text-white' : 'border-nuit-100 bg-white text-nuit-600'}`}>{x}</button>
          ))}
        </div>
      )
    }
    return (
      <div key={c.cle} className={c.type === 'lignes' ? 'sm:col-span-2' : ''}>
        <label className="etiquette">{c.label}</label>
        {c.type === 'lignes'
          ? <textarea className="champ text-sm" rows={c.n || 2} disabled={lecture} value={v(c.cle)} onChange={(e) => maj(c.cle, e.target.value)} />
          : <input className="champ" type={c.type === 'date' ? 'date' : 'text'} disabled={lecture} value={v(c.cle)} onChange={(e) => maj(c.cle, e.target.value)} />}
        {c.aide && <p className="mt-0.5 text-xs text-nuit-600/70">{c.aide}</p>}
      </div>
    )
  }
  // Fonctions de rendu (et non composants) : les champs gardent le curseur pendant la frappe
  const rubrique = (r, id, children) => (
    <section key={id || r.n} id={id} className="carte scroll-mt-28 p-4">
      <h2 className="mb-3 flex items-baseline gap-2 text-xl font-semibold"><span className="text-or-600">{r.numeros || r.n}</span>{r.titre}</h2>
      {children}
      <div className="grid gap-x-3 gap-y-2.5 sm:grid-cols-2">{r.champs.map(Champ)}</div>
      {r.note && <p className="mt-2 text-xs text-nuit-600/70">{r.note}</p>}
    </section>
  )
  const caseDoc = (x, key) => {
    if (!x) return <span key={key} />
    const [genre, cle] = x
    const doc = genre === 'doc' ? b.documents[cle] || {} : null
    const on = doc ? !!doc.recu : !!v(cle)
    return (
      <button key={key} type="button" disabled={lecture} title={doc?.a_verifier && !doc.recu ? 'Déposé par les fiancés, à vérifier' : ''} onClick={() => (doc ? basculerDoc({ cle }) : maj(cle, !on))}
        className={`mx-auto flex h-6 w-6 items-center justify-center rounded border ${on ? (doc ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-nuit bg-nuit text-white') : doc?.a_verifier ? 'border-amber-500 bg-amber-50' : 'border-nuit-100 bg-white'}`}>{on && <Check className="h-3.5 w-3.5" />}</button>
    )
  }
  const piecesDe = (cle) => (d.pieces || []).filter((p) => p.fiances === cle)
  const pieces = (cle, titre) => {
    const liste = piecesDe(cle)
    if (!liste.length) return null
    return (
      <div key={cle} className="mb-3 rounded-lg bg-or-50 px-3 py-2 text-sm">
        <div className="mb-1 font-medium text-or-600">{titre}</div>
        {liste.map((p) => (
          <button key={p.id} type="button" className="mr-3 inline-flex items-center gap-1 text-nuit hover:underline" title="Ouvrir la pièce pour la vérifier" onClick={() => onVoirPiece(p)}>
            <Eye className="h-3.5 w-3.5" />{dateCourte(p.date)}{etatPieceFiances(p) && <span className={`pastille ml-0.5 py-0 text-xs ${etatPieceFiances(p)[1]}`}>{etatPieceFiances(p)[0]}</span>}</button>
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="sticky top-0 z-20 -mx-1 space-y-2 bg-parchemin/95 px-1 pb-2 pt-1 backdrop-blur">
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn-clair" onClick={onFermer}><ArrowLeft className="h-4 w-4" />Dossier</button>
          <div className="min-w-0 flex-1">
            <div className="truncate text-lg font-semibold">Dossier administratif (M 1)</div>
            <div className="truncate text-xs text-nuit-600/75">{d.nom}{etat === 'encours' ? ' · enregistrement…' : etat === 'ok' ? ' · enregistré' : etat === 'erreur' ? ' · non enregistré' : ''}</div>
          </div>
          <button className="btn-principal" onClick={async () => { try { await avantAction() } catch { return } setApercu(true) }}><Printer className="h-4 w-4" />Imprimer</button>
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1 text-xs">
          {[['m1-1', '1 · Mariage'], ['m1-3', '3 · Préparation'], ['m1-4', '4 · Documents'], ['m1-5', '5 · Envoi'], ['m1-p', '6 à 11 · Fiancés'], ['m1-13', '13 · Témoins'], ['m1-14', '14 · Délégation'], ['m1-2', '2 et 15 · Après']].map(([id, l]) => (
            <button key={id} onClick={() => aller(id)} className="pastille shrink-0 border border-nuit-100 bg-white px-2.5 py-1 text-nuit-600 hover:border-or">{l}</button>
          ))}
        </div>
      </div>
      {lecture && <p className="rounded-lg bg-nuit-50 px-3 py-2 text-sm text-nuit-600">Lecture seule : vous ne pouvez pas modifier ce dossier.</p>}

      {manques.length === 0
        ? <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800"><Check className="h-4 w-4 shrink-0" />Baptême, état religieux, témoins et pièces : il ne manque rien.</p>
        : (
          <details open className="carte border-amber-200 bg-amber-50/60 p-3">
            <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-amber-900"><CircleAlert className="h-4 w-4 shrink-0" />Ce qui manque · {manques.length} élément{manques.length > 1 ? 's' : ''}</summary>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              {PERSONNES.map(([p, l]) => {
                const liste = manques.filter((x) => x.p === p)
                return (
                  <div key={p}>
                    <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-nuit-600">{l}</div>
                    {liste.length === 0 ? <span className="text-sm text-emerald-700">Rien ne manque.</span> : (
                      <div className="flex flex-wrap gap-1.5">
                        {liste.map((x) => <button key={x.quoi} type="button" onClick={() => allerManque(x)} className="pastille border border-amber-200 bg-white px-2.5 py-1 text-xs text-nuit hover:border-or">{x.quoi}{x.note && <span className="ml-1 text-amber-800">· {x.note}</span>}</button>)}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
            <p className="mt-2 text-xs text-nuit-600/70">Sont signalés : la religion, le baptême, la confirmation, l'eucharistie, « célibataire », un témoin pour chacun, les actes de naissance et de baptême, les déclarations d'intention.</p>
          </details>
        )}

      {rubrique(RUBRIQUES_DEBUT[0], 'm1-1', <>
        <div className="mb-3 rounded-lg bg-nuit-50 px-3 py-2 text-sm">
          <div><span className="text-nuit-600">de</span> <strong>{[b.infos.fiance_prenoms, String(b.infos.fiance_nom || '').toUpperCase()].filter(Boolean).join(' ') || '—'}</strong></div>
          <div><span className="text-nuit-600">et de</span> <strong>{[b.infos.fiancee_prenoms, String(b.infos.fiancee_nom || '').toUpperCase()].filter(Boolean).join(' ') || '—'}</strong></div>
        </div>
        <div className="mb-2.5">
          <label className="etiquette">prévu le, heure</label>
          <input className="champ sm:max-w-xs" type="datetime-local" disabled={lecture} value={b.date_celebration ? versLocal(b.date_celebration) : ''} onChange={(e) => changerDate(e.target.value)} />
          <p className="mt-0.5 text-xs text-nuit-600/70">C'est la date de célébration du dossier (publiée dans l'agenda comme « Mariage », sans nom).{!b.date_celebration && b.infos.date_souhaitee ? ` Date souhaitée par les fiancés : ${dateLongue(b.infos.date_souhaitee)}.` : ''}</p>
        </div>
      </>)}
      {rubrique(RUBRIQUES_DEBUT[1], 'm1-3')}

      <section id="m1-4" className="carte scroll-mt-28 p-4">
        <h2 className="mb-3 flex items-baseline gap-2 text-xl font-semibold"><span className="text-or-600">4</span>Documents joints au dossier</h2>
        <div className="grid grid-cols-[1fr_3.2rem_3.2rem_3.2rem] items-center gap-y-1.5 text-sm">
          <span /><span className="text-center text-xs text-nuit-600">fiancé</span><span className="text-center text-xs text-nuit-600">commun</span><span className="text-center text-xs text-nuit-600">fiancée</span>
          {DOCUMENTS_JOINTS.map((g) => [
            <div key={g.titre} className="col-span-4 mt-2 text-xs font-semibold uppercase tracking-wide text-nuit-600">{g.titre}</div>,
            ...g.lignes.map((l) => [
              <div key={l.label} className="pr-2">{l.label}{l.texte && <input className="champ mt-1 py-1 text-sm" disabled={lecture} placeholder="dispense(s) de…" value={v(l.texte)} onChange={(e) => maj(l.texte, e.target.value)} />}</div>,
              caseDoc(l.fiance, l.label + 'f'), caseDoc(l.commun, l.label + 'c'), caseDoc(l.fiancee, l.label + 'e')
            ])
          ])}
        </div>
        <p className="mt-3 text-xs text-nuit-600/70">Les cases vertes sont les documents reçus du dossier ; une case orangée signale une pièce déposée par les fiancés, à vérifier.</p>
      </section>
      {rubrique(RUBRIQUES_DEBUT[2], 'm1-5')}

      <div id="m1-p" className="scroll-mt-28 space-y-4">
        <div className="flex gap-2">
          {PERSONNES.map(([p, l]) => (
            <button key={p} onClick={() => setPersonne(p)} className={`flex-1 rounded-xl border px-3 py-2.5 text-base font-semibold ${personne === p ? 'border-nuit bg-nuit text-white' : 'border-nuit-100 bg-white text-nuit-600'}`}>{l}
              <span className={`block truncate text-xs font-normal ${personne === p ? 'text-white/75' : 'text-nuit-600/70'}`}>{[b.infos[`${p}_prenoms`], b.infos[`${p}_nom`]].filter(Boolean).join(' ') || 'rubriques 6 à 11'}</span></button>
          ))}
        </div>
        {rubriquesPersonne(personne).map((r) => rubrique(r, `m1-${personne}-${r.n}`, <>
          {r.n === 6 && pieces(`naissance_${personne}`, 'Acte de naissance déposé par les fiancés')}
          {r.n === 9 && pieces(`livret_famille_${personne}`, 'Livret de famille catholique déposé par les fiancés')}
          {r.n === 9 && onDemandeActe && !lecture && <button type="button" className="btn-clair mb-3 text-sm" onClick={() => onDemandeActe(personne)}><ScrollText className="h-4 w-4" />Demander l'acte de baptême</button>}
        </>))}
      </div>

      <section id="m1-13" className="carte scroll-mt-28 p-4">
        <h2 className="mb-1 flex items-baseline gap-2 text-xl font-semibold"><span className="text-or-600">13</span>Témoins</h2>
        <p className="mb-3 text-xs text-nuit-600/70">Autant de témoins que nécessaire pour chacun. Sur le formulaire, la ligne 1 porte ceux du fiancé, la ligne 2 ceux de la fiancée.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          {PERSONNES.map(([p, l]) => (
            <div key={p}>
              <div className="mb-1.5 text-sm font-medium">{p === 'fiance' ? 'Témoins du fiancé' : 'Témoins de la fiancée'}</div>
              {temoins.map((t, k) => (t.de !== p ? null : (
                <div key={k} className="mb-1.5 flex gap-1.5">
                  <input className="champ py-1.5 text-sm" placeholder="Prénoms" disabled={lecture} value={t.prenoms || ''} onChange={(e) => majTemoins(temoins.map((x, j) => (j === k ? { ...x, prenoms: e.target.value } : x)))} />
                  <input className="champ py-1.5 text-sm" placeholder="Nom" disabled={lecture} value={t.nom || ''} onChange={(e) => majTemoins(temoins.map((x, j) => (j === k ? { ...x, nom: e.target.value } : x)))} />
                  {!lecture && <button className="btn-icone p-1 text-nuit-600/50 hover:text-red-700" aria-label="Retirer ce témoin" onClick={() => majTemoins(temoins.filter((_, j) => j !== k))}><Trash2 className="h-4 w-4" /></button>}
                </div>
              )))}
              {!lecture && <button className="btn-clair py-1.5 text-xs" onClick={() => majTemoins([...temoins, { de: p, prenoms: '', nom: '' }])}><Plus className="h-3.5 w-3.5" />Ajouter un témoin {l.toLowerCase().replace(/^l[ea] /, p === 'fiance' ? 'du ' : 'de la ')}</button>}
            </div>
          ))}
        </div>
      </section>
      {rubrique(RUBRIQUES_FIN[0], 'm1-14')}
      {rubrique(RUBRIQUES_FIN[1], 'm1-2')}
      <p className="px-1 text-xs text-nuit-600/70">La rubrique 12 est réservée à l'évêché : elle reste vide. Les attestations (rubrique 11) et la délégation (rubrique 14) se signent à la main après impression.</p>

      {apercu && <ApercuM1 dossier={dossier} ctx={ctx} lecture={lecture} onFermer={() => setApercu(false)} onArchive={onArchive} />}
    </div>
  )
}

/** Aperçu des quatre pages, impression, et rangement du PDF dans les pièces du dossier. */
function ApercuM1({ dossier, ctx, lecture, onFermer, onArchive }) {
  const notifier = useNotif()
  const cadre = useRef()
  const [travail, setTravail] = useState(false)
  const html = useMemo(() => htmlM1(valeursImpressionM1(dossier, ctx)), [dossier, ctx])
  async function ranger() {
    setTravail(true)
    try {
      const { base64 } = await htmlVersPdf(html, { texte: true })   // vrai texte : sélectionnable et léger
      onArchive(await api('dossiers.archiver', { dossierId: dossier.id, libelle: LIBELLE_M1, pdf: base64 }))
      notifier('Dossier administratif rangé dans les pièces du dossier')
    } catch (e) { notifier(e.message, 'erreur') } finally { setTravail(false) }
  }
  return (
    <Modale large titre="Dossier administratif (M 1)" onFermer={onFermer}
      pied={<><button className="btn-clair mr-auto" onClick={onFermer}>Fermer</button>
        {!lecture && <button className="btn-clair" onClick={ranger} disabled={travail}>{travail ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}Ranger le PDF</button>}
        <button className="btn-principal" onClick={() => cadre.current.contentWindow.print()}><Printer className="h-4 w-4" />Imprimer</button></>}>
      <p className="mb-2 text-xs text-nuit-600/70">Quatre pages A4. Les attestations et la délégation se signent à la main ; le sceau s'appose sur le papier.</p>
      <div className="overflow-auto rounded-lg border border-nuit-100 bg-[#e9e6df]" style={{ height: '62vh' }}>
        <div style={{ width: 'calc(210mm * 0.72)', height: 'calc((297mm * 4 + 24mm) * 0.72)', margin: '0 auto' }}>
          <iframe ref={cadre} title="Aperçu du dossier administratif" srcDoc={html} style={{ width: '210mm', height: 'calc(297mm * 4 + 24mm)', border: 0, transform: 'scale(0.72)', transformOrigin: 'top left' }} />
        </div>
      </div>
    </Modale>
  )
}
