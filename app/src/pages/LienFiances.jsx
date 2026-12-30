import { useEffect, useState } from 'react'
import { BellRing, Copy, Link2, Loader2, Lock, LockOpen, Mail, MessageSquareWarning, Check } from 'lucide-react'
import { api } from '../api.js'
import { useNotif, useConfirmer, dateCourte, dateRelative } from '../ui.jsx'

const premier = (t) => String(t || '').trim().split(/[\s,]+/)[0] || ''
export const BOUTON_FIANCES = 'Compléter notre dossier de mariage'
/** Mail qui accompagne le lien des fiancés (modifiable avant l'envoi). */
export function mailLienFiances(infos) {
  const lui = premier(infos?.fiance_prenoms), elle = premier(infos?.fiancee_prenoms)
  return {
    sujet: 'Votre dossier de mariage – paroisse La Croix glorieuse',
    corps: `${lui && elle ? `Chers ${lui} et ${elle}` : 'Chers fiancés'},\n\nPour préparer votre dossier de mariage, merci de compléter les informations qui vous concernent sur la page ci-dessous, et d'y déposer vos actes de naissance (copie intégrale, datée de moins de trois mois).\n[Bouton : ${BOUTON_FIANCES}]\n\nVous pouvez y revenir autant de fois que nécessaire avec le même lien.\n\nAvec l'assurance de nos prières à toutes vos intentions,`
  }
}

const LISTE = (m, p) => (m || []).filter((x) => x.de === p).map((x) => x.quoi).join(', ')
/** Mail de relance : le lien n'a pas été ouvert, ou il reste des éléments à compléter (modifiable avant l'envoi). */
export function mailRelanceFiances(infos, f) {
  const lui = premier(infos?.fiance_prenoms), elle = premier(infos?.fiancee_prenoms)
  const pour = [['fiance', lui ? `pour ${lui}` : 'pour le fiancé'], ['fiancee', elle ? `pour ${elle}` : 'pour la fiancée']]
    .map(([p, l]) => (LISTE(f?.manques, p) ? `- ${l} : ${LISTE(f.manques, p)}` : '')).filter(Boolean).join('\n')
  const debut = f?.derniere_visite ? 'Nous revenons vers vous au sujet de votre dossier de mariage.' : 'Nous revenons vers vous au sujet de votre dossier de mariage : la page qui vous permet de le compléter n\'a pas encore été ouverte.'
  return {
    sujet: 'Votre dossier de mariage : quelques éléments à compléter',
    corps: `${lui && elle ? `Chers ${lui} et ${elle}` : 'Chers fiancés'},\n\n${debut}${pour ? ` Il reste à compléter :\n${pour}` : ''}\n\nVous pouvez le faire sur votre page, avec le même lien.\n[Bouton : ${BOUTON_FIANCES}]\n\nAvec l'assurance de nos prières à toutes vos intentions,`
  }
}

/**
 * Lien des fiancés, dans un dossier de mariage : création et envoi du lien, verrouillage des informations,
 * erreurs signalées par les fiancés. d : le dossier ; onMaj(x) : dossier renvoyé par le serveur ; ouvrirMail(opts) ;
 * auto : préparer le mail du lien dès l'arrivée (dossier ouvert depuis une demande du site).
 */
export default function LienFiances({ d, lecture, onMaj, ouvrirMail, auto, onAuto }) {
  const notifier = useNotif()
  const confirmer = useConfirmer()
  const [occupe, setOccupe] = useState('')
  const f = d.fiances
  const agir = async (cle, fn) => {
    setOccupe(cle)
    // serveur pas encore mis à jour (fichiers .gs à coller dans Apps Script) : on le dit clairement
    try { return await fn() } catch (e) { notifier(e?.code === 'ACTION_INCONNUE' ? 'Le serveur n\'est pas encore à jour : collez Fiances.gs et les fichiers modifiés dans Apps Script, puis publiez une nouvelle version.' : e.message, 'erreur') } finally { setOccupe('') }
  }

  const envoyer = () => agir('envoi', async () => {
    const x = f ? d : await api('dossiers.lienFiances', { id: d.id })
    if (!f) onMaj(x)
    ouvrirMail({ ...mailLienFiances(d.infos), boutons: [{ texte: BOUTON_FIANCES, url: x.fiances.lien }],
      apres: async () => onMaj(await api('dossiers.lienFiances', { id: d.id, envoye: true })) })
  })
  const relancer = () => agir('relance', async () => {
    ouvrirMail({ ...mailRelanceFiances(d.infos, f), boutons: [{ texte: BOUTON_FIANCES, url: f.lien }],
      apres: async () => onMaj(await api('dossiers.lienFiances', { id: d.id, relance: true })) })
  })
  const copier = () => agir('copie', async () => {
    const x = f ? d : await api('dossiers.lienFiances', { id: d.id })
    if (!f) onMaj(x)
    await navigator.clipboard.writeText(x.fiances.lien); notifier('Lien copié')
  })
  const verrouiller = (verrou) => agir('verrou', async () => {
    if (verrou && !(await confirmer({ titre: 'Verrouiller les informations', bouton: 'Verrouiller',
      texte: 'Les fiancés verront toujours leurs informations, mais ne pourront plus les modifier : ils pourront seulement vous signaler une erreur. Le dépôt des pièces reste ouvert.' }))) return
    onMaj(await api('dossiers.verrouFiances', { id: d.id, verrou })); notifier(verrou ? 'Informations verrouillées' : 'Informations rouvertes aux fiancés')
  })
  const traiter = (s) => agir(s.date, async () => onMaj(await api('dossiers.verrouFiances', { id: d.id, signalement: s.date })))
  const signalements = (f?.signalements || []).filter((s) => !s.traite_le)
  const manques = f?.manques || []
  // relance possible dès que le lien est parti et qu'il n'est pas ouvert ou pas complet ; mise en avant au bout de deux semaines
  const incomplet = !!f?.envoye_le && !f.verrou && (!f.derniere_visite || manques.length > 0)
  // Dossier ouvert depuis une demande du site : le mail du lien se prépare aussitôt
  useEffect(() => { if (auto && !lecture) { onAuto?.(); envoyer() } }, [auto])   // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className="carte p-4">
      <h2 className="mb-2 flex items-center gap-2 text-xl font-semibold"><Link2 className="h-5 w-5 text-or" />Lien des fiancés</h2>
      {!f ? <p className="text-sm text-nuit-600">Une page où les fiancés complètent ce qui les concerne (état civil, domiciles, baptême, témoins) et déposent leurs actes de naissance. Elle remplace le formulaire de mariage.</p> : (
        <div className="space-y-1 text-sm text-nuit-600">
          <div>{f.envoye_le ? `Envoyé le ${dateCourte(f.envoye_le)}` : 'Lien créé, pas encore envoyé'}{f.relance_le ? ` · relancé le ${dateCourte(f.relance_le)}` : ''}{f.derniere_visite ? ` · dernière visite ${dateRelative(f.derniere_visite)}` : ' · jamais ouvert'}</div>
          {f.modifie_le && <div>Dernière modification par les fiancés : {dateRelative(f.modifie_le)}</div>}
          <div className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 ${f.verrou ? 'bg-nuit-50 text-nuit' : 'bg-emerald-50 text-emerald-800'}`}>
            {f.verrou ? <><Lock className="h-3.5 w-3.5" />Informations verrouillées{f.verrou_par ? ` par ${f.verrou_par}` : ''}</> : <><LockOpen className="h-3.5 w-3.5" />Les fiancés peuvent modifier leurs informations</>}
          </div>
        </div>
      )}
      {f && f.manques && (manques.length === 0
        ? <p className="mt-2 text-sm text-emerald-700"><Check className="mr-1 inline h-3.5 w-3.5" />Baptême, état religieux, témoins et actes de naissance : les fiancés ont tout donné.</p>
        : (
          <div className={`mt-2 rounded-lg p-2.5 text-sm ${f.a_relancer ? 'bg-amber-50 text-amber-900' : 'bg-nuit-50 text-nuit-600'}`}>
            <div className="mb-0.5 text-xs font-semibold">{f.a_relancer ? `Plus de deux semaines sans réponse complète · il leur reste ${manques.length} élément${manques.length > 1 ? 's' : ''}` : `Il leur reste ${manques.length} élément${manques.length > 1 ? 's' : ''} à compléter`}</div>
            {[['fiance', 'Fiancé'], ['fiancee', 'Fiancée']].map(([p, l]) => LISTE(manques, p) && <div key={p}><span className="font-medium">{l} :</span> {LISTE(manques, p)}</div>)}
          </div>
        ))}
      {signalements.map((s) => (
        <div key={s.date} className="mt-2 rounded-lg bg-amber-50 p-2.5 text-sm text-amber-900">
          <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold"><MessageSquareWarning className="h-3.5 w-3.5" />Erreur signalée le {dateCourte(s.date)}</div>
          <p className="whitespace-pre-line">{s.texte}</p>
          {!lecture && <button className="btn-clair mt-2 py-1 text-xs" disabled={!!occupe} onClick={() => traiter(s)}>{occupe === s.date ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}Corrigé</button>}
        </div>
      ))}
      {!lecture && (
        <div className="mt-3 flex flex-wrap gap-2">
          {incomplet && <button className={f.a_relancer ? 'btn-principal text-sm' : 'btn-clair text-sm'} disabled={!!occupe} onClick={relancer} title="Mail pré-rédigé qui rappelle ce qu'il reste à compléter"><BellRing className="h-4 w-4" />Relancer</button>}
          <button className={f?.envoye_le ? 'btn-clair text-sm' : 'btn-principal text-sm'} disabled={!!occupe} onClick={envoyer}>{occupe === 'envoi' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}{f?.envoye_le ? 'Renvoyer le lien' : 'Envoyer le lien aux fiancés'}</button>
          <button className="btn-clair text-sm" disabled={!!occupe} onClick={copier}><Copy className="h-4 w-4" />Copier le lien</button>
          {f && <button className="btn-clair text-sm" disabled={!!occupe} onClick={() => verrouiller(!f.verrou)}>{f.verrou ? <LockOpen className="h-4 w-4" /> : <Lock className="h-4 w-4" />}{f.verrou ? 'Rouvrir aux fiancés' : 'Verrouiller les informations'}</button>}
        </div>
      )}
    </section>
  )
}
