import { useEffect, useState } from 'react'
import { Check, Loader2, RotateCcw } from 'lucide-react'
import { api } from '../api.js'
import { Modale, Chargement, useNotif, dateCourte } from '../ui.jsx'
import { ApercuPiece } from './Courrier.jsx'
import { BOUTON_FIANCES } from './LienFiances.jsx'

const premier = (t) => String(t || '').trim().split(/[\s,]+/)[0] || ''
const NOMS_PIECES = {
  naissance_fiance: 'l\'acte de naissance du fiancé', naissance_fiancee: 'l\'acte de naissance de la fiancée', civil: 'le certificat de mariage civil',
  livret_famille_fiance: 'le livret de famille catholique (fiancé)', livret_famille_fiancee: 'le livret de famille catholique (fiancée)'
}
const MOTIFS = ['Il faut la copie intégrale de l\'acte, et non un extrait.', 'L\'acte date de plus de trois mois.', 'La photo est illisible ou coupée : merci de la reprendre bien à plat, entière et nette.']

/** Mail qui prévient les fiancés qu'une pièce est à refaire (modifiable avant l'envoi). */
export function mailPieceARefaire(infos, cle, motif) {
  const lui = premier(infos?.fiance_prenoms), elle = premier(infos?.fiancee_prenoms)
  const m = String(motif || '').trim().replace(/([^.!?…])$/, '$1.')
  return {
    sujet: 'Votre dossier de mariage : une pièce à déposer à nouveau',
    corps: `${lui && elle ? `Chers ${lui} et ${elle}` : 'Chers fiancés'},\n\nMerci d'avoir déposé ${NOMS_PIECES[cle] || 'votre pièce'}. Cette pièce est malheureusement à refaire : ${m}\n\nVous pouvez la déposer à nouveau sur votre page, avec le même lien.\n[Bouton : ${BOUTON_FIANCES}]\n\nAvec l'assurance de nos prières à toutes vos intentions,`
  }
}
/** État d'une pièce déposée par les fiancés : [libellé, classes de la pastille]. */
export function etatPieceFiances(p) {
  if (!p?.fiances) return null
  if (p.refusee) return ['à refaire', 'bg-red-50 text-red-700']
  if (p.a_verifier) return ['à vérifier', 'bg-amber-50 text-amber-900']
  if (p.verifiee) return ['vérifiée', 'bg-emerald-50 text-emerald-700']
  return null
}

/**
 * Pièce d'un dossier ouverte dans l'appli, sans la télécharger. Pour une pièce déposée par les fiancés :
 * « Reçu » (coche le document) ou « À refaire » (motif montré dans leur lien, puis mail à valider).
 * props : d (dossier), piece, lecture, onFermer, onMaj(dossier renvoyé par le serveur), ouvrirMail(opts)
 */
export default function PieceDossier({ d, piece, lecture, onFermer, onMaj, ouvrirMail }) {
  const notifier = useNotif()
  const [contenu, setContenu] = useState(null)
  const [erreur, setErreur] = useState('')
  const [refaire, setRefaire] = useState(false)
  const [motif, setMotif] = useState('')
  const [occupe, setOccupe] = useState('')
  useEffect(() => {
    let fini = false
    api('documents.telecharger', { id: piece.id }).then((x) => { if (!fini) setContenu(x) }).catch((e) => { if (!fini) setErreur(e.message) })
    return () => { fini = true }
  }, [piece.id])

  const decider = async (decision) => {
    setOccupe(decision)
    try {
      const x = await api('dossiers.pieceFiances', { id: d.id, piece: piece.id, decision, motif })
      onMaj(x); onFermer()
      if (decision === 'recu') notifier('Pièce vérifiée : document reçu')
      else ouvrirMail({ ...mailPieceARefaire(d.infos, piece.fiances, motif), boutons: x.fiances?.lien ? [{ texte: BOUTON_FIANCES, url: x.fiances.lien }] : [] })
    } catch (e) {
      notifier(e?.code === 'ACTION_INCONNUE' ? 'Le serveur n\'est pas encore à jour : collez Fiances.gs et les fichiers modifiés dans Apps Script, puis publiez une nouvelle version.' : e.message, 'erreur')
    } finally { setOccupe('') }
  }

  if (erreur) return <Modale titre={piece.libelle} onFermer={onFermer} pied={<button className="btn-clair" onClick={onFermer}>Fermer</button>}><p className="text-sm text-red-700">{erreur}</p></Modale>
  if (!contenu) return <Modale large titre={piece.libelle} onFermer={onFermer} pied={<button className="btn-clair" onClick={onFermer}>Fermer</button>}><Chargement /></Modale>
  if (refaire) {
    return (
      <Modale titre="Pièce à refaire" onFermer={() => setRefaire(false)}
        pied={<><button className="btn-clair mr-auto" onClick={() => setRefaire(false)}>Retour à la pièce</button>
          <button className="btn-principal" disabled={!motif.trim() || !!occupe} onClick={() => decider('refaire')}>{occupe ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}À refaire, préparer le mail</button></>}>
        <label className="etiquette" htmlFor="motif-piece">Ce qui ne va pas</label>
        <textarea id="motif-piece" className="champ text-sm" rows={3} autoFocus value={motif} maxLength={300} onChange={(e) => setMotif(e.target.value)} placeholder="Les fiancés liront cette phrase dans leur lien et dans le mail." />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {MOTIFS.map((m) => <button key={m} type="button" className="pastille border border-nuit-100 bg-white px-2.5 py-1 text-left text-xs text-nuit-600 hover:border-or" onClick={() => setMotif(m)}>{m}</button>)}
        </div>
        <p className="mt-3 text-xs text-nuit-600/75">La pièce reste rangée dans le dossier. Les fiancés verront « À refaire » et cette phrase dans leur lien ; un mail pré-rédigé s'ouvre ensuite, que vous relisez avant de l'envoyer.</p>
      </Modale>
    )
  }
  const etat = etatPieceFiances(piece)
  const aDecider = piece.fiances && !lecture
  return (
    <ApercuPiece piece={contenu} titre={piece.libelle} onFermer={onFermer}
      entete={piece.fiances && (
        <p className="mb-3 rounded-lg bg-nuit-50 px-3 py-2 text-sm text-nuit-600">Déposée par les fiancés le {dateCourte(piece.date)}
          {etat && <span className={`pastille ml-2 ${etat[1]}`}>{etat[0]}</span>}
          {piece.refusee && <span className="mt-1 block text-red-700">{piece.refusee.motif}</span>}
          {piece.verifiee && !piece.refusee && <span className="ml-1">par {piece.verifiee.par}</span>}
        </p>
      )}
      actions={aDecider && <>
        {!piece.refusee && <button className="btn-clair" disabled={!!occupe} onClick={() => setRefaire(true)}><RotateCcw className="h-4 w-4" />À refaire</button>}
        {!piece.verifiee && <button className="btn-principal" disabled={!!occupe} onClick={() => decider('recu')}>{occupe === 'recu' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}Reçu</button>}
      </>} />
  )
}
