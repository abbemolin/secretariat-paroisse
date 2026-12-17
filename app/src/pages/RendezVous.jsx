import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarPlus, Check, Copy, FolderHeart, Loader2, Mail, Phone, Send, Settings, Trash2, X } from 'lucide-react'
import { api } from '../api.js'
import { useApp } from '../App.jsx'
import { peutModifier } from '../acces.js'
import { Aide, Chargement, EnTete, Erreur, Interrupteur, Modale, dateCourte, heure, jourLong, nb, useCharger, useConfirmer, useNotif } from '../ui.jsx'
import { Redaction } from './Courrier.jsx'

export const BOUTON_RDV = 'Prendre rendez-vous avec Monsieur le Curé'
const FIN = "Avec l'assurance de nos prières à toutes vos intentions,"
const jourDe = (date) => jourLong(date + 'T12:00:00')
const minutes = (h) => { const [a, b] = String(h).split(':').map(Number); return a * 60 + b }
const demain = () => { const d = new Date(); d.setDate(d.getDate() + 1); return d.toLocaleDateString('sv-SE') }

/** Mail qui porte le lien personnel de réservation ({prenom} : prénom de l'enfant). */
export function MailLienRdv({ ids, onFermer, onEnvoye }) {
  return <Redaction mode="nouveau" sujet="Rendez-vous avec Monsieur le Curé – première communion de {prenom}"
    corps={`Bonjour,\n\nPour préparer la première communion de {prenom}, merci de prendre rendez-vous avec Monsieur le Curé. Choisissez le créneau qui vous convient :\n[Bouton : ${BOUTON_RDV}]\n\n${FIN}`}
    boutons={[{ texte: BOUTON_RDV, url: 'https://secretariat.croix-glorieuse.org/rendez-vous/' }]}
    destinataires={`Un mail personnel à ${ids.length > 1 ? `chacune des ${ids.length} familles` : 'la famille'}, avec son lien déjà rempli ({prenom} est remplacé par le prénom de l'enfant)`}
    envoiPersonnalise={({ sujet, corps, signature }) => api('rendezvous.inviter', { ids, sujet, corps, signature })}
    onFermer={onFermer} onEnvoye={onEnvoye} />
}

export default function RendezVous() {
  const { utilisateur, reglages, majDonnees } = useApp()
  const notifier = useNotif()
  const confirmer = useConfirmer()
  const modifie = peutModifier(utilisateur, 'dossiers', 'premiere_communion')
  const { data, setData, chargement, erreur, recharger } = useCharger(() => api('rendezvous.liste'), [])
  const [fenetre, setFenetre] = useState(null)   // plage | liens | reglages | { annuler: rdv }
  const { venir, passes } = useMemo(() => {
    const l = data?.rdvs || [], t = Date.now()
    return { venir: l.filter((x) => new Date(x.fin) > t), passes: l.filter((x) => new Date(x.fin) <= t).reverse() }
  }, [data])
  if (!data) return <><EnTete titre="Rendez-vous" />{chargement ? <Chargement /> : <Erreur erreur={erreur} reessayer={recharger} />}</>
  const fermer = () => setFenetre(null)
  const fait = (d, message) => { setData(d); fermer(); notifier(message) }
  // Le lien à mettre dans les mails change tout de suite, sans recharger l'appli
  const regle = (d) => { majDonnees({ reglages: { ...reglages, url_rdv_paroisse: d.reglages.actif ? d.lien : '' } }); return d }
  const libres = data.plages.reduce((n, p) => n + p.creneaux.filter((c) => c.etat === 'libre').length, 0)

  async function retirer(p) {
    const pris = p.creneaux.filter((c) => c.etat === 'pris').length
    if (!(await confirmer({ titre: 'Fermer cette plage', texte: `${jourDe(p.date)}, ${p.debut} – ${p.fin} : les créneaux libres ne seront plus proposés.${pris ? ` ${pris > 1 ? `Les ${pris} rendez-vous déjà pris sont conservés` : 'Le rendez-vous déjà pris est conservé'}.` : ''}`, bouton: 'Fermer la plage', danger: true }))) return
    try { setData(await api('rendezvous.retirerPlage', { id: p.id })); notifier('Plage fermée') } catch (e) { notifier(e.message, 'erreur') }
  }
  async function mettreEnService() {
    try { setData(regle(await api('rendezvous.regler', { actif: true }))); notifier('Réservation en service') } catch (e) { notifier(e.message, 'erreur') }
  }

  return (
    <>
      <EnTete titre="Rendez-vous" sousTitre="Avec le curé, pour la première communion"
        actions={modifie && <>
          <button className="btn-clair" onClick={() => setFenetre('reglages')} title="Réglages" aria-label="Réglages"><Settings className="h-4 w-4" /></button>
          <button className="btn-clair" onClick={() => setFenetre('liens')}><Send className="h-4 w-4" />Envoyer le lien</button>
          <button className="btn-or" onClick={() => setFenetre('plage')}><CalendarPlus className="h-4 w-4" />Ouvrir une plage</button>
        </>} />
      {!data.reglages.actif && (
        <div className="carte mb-5 flex flex-wrap items-center gap-3 bg-or-50 p-4">
          <p className="min-w-0 flex-1 basis-64 text-sm text-nuit-800"><b>La page Google est encore utilisée</b> dans les mails et le formulaire d'inscription. {libres ? 'Vos plages sont prêtes : vous pouvez la remplacer.' : 'Ouvrez d\'abord une plage, puis mettez cette réservation en service.'}</p>
          {modifie && <button className="btn-principal" disabled={!libres} onClick={mettreEnService}>Mettre en service</button>}
        </div>
      )}
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <section className="carte p-4">
          <h2 className="text-xl font-semibold">À venir{venir.length > 0 && <span className="ml-2 text-base font-normal text-nuit-600/75">{venir.length}</span>}</h2>
          {!venir.length ? <p className="py-4 text-sm text-nuit-600/80">Aucun rendez-vous réservé pour l'instant.</p>
            : <ul className="divide-y divide-nuit-50">{venir.map((x) => <LigneRdv key={x.id} x={x} onAnnuler={modifie ? () => setFenetre({ annuler: x }) : null} />)}</ul>}
          {passes.length > 0 && <details className="mt-2 border-t border-nuit-50 pt-2"><summary className="cursor-pointer py-1 text-sm text-nuit-600">Passés depuis deux mois ({passes.length})</summary>
            <ul className="divide-y divide-nuit-50">{passes.map((x) => <LigneRdv key={x.id} x={x} />)}</ul></details>}
        </section>
        <div className="space-y-5">
          <section className="carte p-4">
            <h2 className="text-xl font-semibold">Plages ouvertes<span className="ml-2 text-base font-normal text-nuit-600/75">{data.plages.length > 0 && nb(libres, 'créneau libre', 'créneaux libres')}</span></h2>
            {!data.plages.length ? <p className="py-4 text-sm text-nuit-600/80">Aucune plage ouverte : les familles ne voient aucun créneau.</p> : (
              <ul className="divide-y divide-nuit-50">{data.plages.map((p) => (
                <li key={p.id} className="py-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm"><span className="block font-medium first-letter:uppercase">{jourDe(p.date)}</span><span className="text-nuit-600/80">{p.debut} – {p.fin}</span></p>
                    {modifie && <button className="btn-icone" onClick={() => retirer(p)} title="Fermer cette plage" aria-label={`Fermer la plage du ${jourDe(p.date)}`}><Trash2 className="h-4 w-4" /></button>}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">{p.creneaux.map((c) => {
                    const r = c.rdv && data.rdvs.find((x) => x.id === c.rdv)
                    return <span key={c.debut} className={`rounded-md border px-2 py-1 text-xs ${c.etat === 'libre' ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : c.etat === 'pris' ? 'border-nuit bg-nuit text-white' : 'border-dashed border-nuit-100 text-nuit-600/70'}`}>
                      {heure(c.debut)}{r ? ` ${r.enfant}` : c.etat === 'occupe' ? ` ${c.motif}` : c.etat === 'trop_tard' ? ' fermé' : ''}</span>
                  })}</div>
                </li>))}</ul>
            )}
          </section>
          <section className="carte p-4">
            <h2 className="text-xl font-semibold">Sans rendez-vous{data.sans_rdv.length > 0 && <span className="ml-2 text-base font-normal text-nuit-600/75">{data.sans_rdv.length}</span>}</h2>
            {!data.sans_rdv.length ? <p className="py-3 text-sm text-nuit-600/80">Tous les enfants inscrits ont leur rendez-vous.</p> : (
              <ul className="divide-y divide-nuit-50">{data.sans_rdv.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-3 py-2 text-sm"><Link to={`/dossiers/${d.id}`} className="min-w-0 truncate font-medium hover:underline">{d.nom}</Link>
                  <span className="shrink-0 text-xs text-nuit-600/75">{!d.email ? 'pas d\'adresse e-mail' : d.invite_le ? `lien envoyé le ${dateCourte(d.invite_le)}` : 'lien pas encore envoyé'}</span></li>))}</ul>
            )}
          </section>
        </div>
      </div>
      {fenetre === 'plage' && <NouvellePlage duree={data.reglages.duree} onFermer={fermer} onFait={(d) => fait(d, 'Plage ouverte')} />}
      {fenetre === 'liens' && <EnvoyerLiens data={data} libres={libres} onFermer={fermer} onFait={(n) => { fermer(); notifier(`Lien envoyé à ${nb(n, 'famille', 'familles')}`); recharger() }} />}
      {fenetre === 'reglages' && <ReglagesRdv data={data} onFermer={fermer} onFait={(d) => fait(regle(d), 'Réglages enregistrés')} />}
      {fenetre?.annuler && <AnnulerRdv x={fenetre.annuler} onFermer={fermer} onFait={(d) => { setData(d); fermer(); if (d.mail) notifier('Rendez-vous annulé, la famille est prévenue'); else notifier('Rendez-vous annulé, mais le mail n\'est pas parti : prévenez la famille', 'erreur') }} />}
    </>
  )
}

function LigneRdv({ x, onAnnuler }) {
  return (
    <li className="flex items-start gap-3 py-3">
      <div className="min-w-0 flex-1 text-sm">
        <p className="first-letter:uppercase">{jourLong(x.debut)} à <b>{heure(x.debut)}</b></p>
        <p className="text-base font-medium">{x.enfant}</p>
        <p className="text-nuit-600/80">{x.contact_nom}</p>
        <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-nuit-600">
          <a className="inline-flex items-center gap-1 py-0.5 hover:underline" href={`tel:${String(x.telephone).replace(/\s/g, '')}`}><Phone className="h-3.5 w-3.5" />{x.telephone}</a>
          <a className="inline-flex min-w-0 items-center gap-1 py-0.5 hover:underline" href={`mailto:${x.email}`}><Mail className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{x.email}</span></a>
        </p>
        {!x.dossier_id && <p className="mt-1 text-xs text-amber-900">Pas encore de dossier d'inscription pour cet enfant</p>}
      </div>
      <div className="flex shrink-0">
        {x.dossier_id && <Link className="btn-icone" to={`/dossiers/${x.dossier_id}`} title="Ouvrir le dossier" aria-label={`Ouvrir le dossier de ${x.enfant}`}><FolderHeart className="h-4 w-4" /></Link>}
        {onAnnuler && <button className="btn-icone" onClick={onAnnuler} title="Annuler le rendez-vous" aria-label={`Annuler le rendez-vous de ${x.enfant}`}><X className="h-4 w-4" /></button>}
      </div>
    </li>
  )
}

function NouvellePlage({ duree, onFermer, onFait }) {
  const [f, setF] = useState({ date: '', debut: '17:00', fin: '18:00', malgre_agenda: false })
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState(null)
  const maj = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  const n = f.debut && f.fin ? Math.max(0, Math.floor((minutes(f.fin) - minutes(f.debut)) / duree)) : 0
  async function ouvrir() {
    setEnvoi(true); setErreur(null)
    try { onFait(await api('rendezvous.ajouterPlage', f)) } catch (e) { setErreur(e); setEnvoi(false) }
  }
  return (
    <Modale titre="Ouvrir une plage" onFermer={onFermer}
      pied={<><button className="btn-clair" onClick={onFermer}>Annuler</button><button className="btn-principal" disabled={envoi || !f.date || !n} onClick={ouvrir}>{envoi && <Loader2 className="h-4 w-4 animate-spin" />}Ouvrir la plage</button></>}>
      <div className="space-y-4">
        <div><label className="etiquette" htmlFor="pl-date">Jour</label><input id="pl-date" className="champ" type="date" min={demain()} value={f.date} onChange={maj('date')} /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="etiquette" htmlFor="pl-debut">De</label><input id="pl-debut" className="champ" type="time" step="300" value={f.debut} onChange={maj('debut')} /></div>
          <div><label className="etiquette" htmlFor="pl-fin">À</label><input id="pl-fin" className="champ" type="time" step="300" value={f.fin} onChange={maj('fin')} /></div>
        </div>
        <p className="text-sm text-nuit-600">{n ? `${nb(n, 'créneau', 'créneaux')} de ${duree} minutes.` : `La plage doit durer au moins ${duree} minutes.`}</p>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5" checked={f.malgre_agenda} onChange={maj('malgre_agenda')} /><span>Proposer aussi les créneaux pendant un événement de l'agenda public<span className="block text-xs text-nuit-600/80">Par exemple pendant l'adoration. Sinon, ces créneaux sont masqués.</span></span></label>
        <Erreur erreur={erreur} />
      </div>
    </Modale>
  )
}

function EnvoyerLiens({ data, libres, onFermer, onFait }) {
  const [choix, setChoix] = useState(() => data.sans_rdv.filter((d) => d.email && !d.invite_le).map((d) => d.id))
  const [redaction, setRedaction] = useState(false)
  const basculer = (id) => setChoix((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]))
  if (redaction) return <MailLienRdv ids={choix} onFermer={() => setRedaction(false)} onEnvoye={(x) => onFait(x?.nb ?? choix.length)} />
  return (
    <Modale titre="Envoyer le lien de réservation" onFermer={onFermer}
      pied={<><button className="btn-clair" onClick={onFermer}>Annuler</button><button className="btn-principal" disabled={!choix.length} onClick={() => setRedaction(true)}><Mail className="h-4 w-4" />Rédiger le mail ({choix.length})</button></>}>
      {libres < choix.length && <p className="mb-3 rounded-lg bg-amber-50 p-2.5 text-sm text-amber-900">{libres ? `Seulement ${nb(libres, 'créneau libre', 'créneaux libres')} pour ${nb(choix.length, 'famille', 'familles')}.` : 'Aucun créneau libre pour l\'instant.'} Pensez à ouvrir d'autres plages.</p>}
      <p className="mb-2 text-sm text-nuit-600">Enfants inscrits qui n'ont pas encore de rendez-vous. Chaque famille reçoit son lien personnel, déjà rempli.</p>
      {!data.sans_rdv.length ? <p className="py-6 text-center text-sm text-nuit-600/80">Tous les enfants inscrits ont leur rendez-vous.</p> : (
        <ul className="divide-y divide-nuit-100">{data.sans_rdv.map((d) => (
          <li key={d.id}><button role="checkbox" aria-checked={choix.includes(d.id)} className="flex w-full items-center gap-3 py-2.5 text-left text-sm disabled:opacity-50" disabled={!d.email} onClick={() => basculer(d.id)}>
            <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${choix.includes(d.id) ? 'border-or bg-or text-white' : 'border-nuit-100'}`}>{choix.includes(d.id) && <Check className="h-3.5 w-3.5" />}</span>
            <span className="min-w-0 flex-1"><span className="font-medium">{d.nom}</span><span className="block truncate text-xs text-nuit-600/75">{d.email || 'pas d\'adresse e-mail'}</span></span>
            {d.invite_le && <span className="shrink-0 text-xs text-nuit-600/75">envoyé le {dateCourte(d.invite_le)}</span>}
          </button></li>))}</ul>
      )}
    </Modale>
  )
}

function AnnulerRdv({ x, onFermer, onFait }) {
  const [message, setMessage] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState(null)
  async function annuler() {
    setEnvoi(true); setErreur(null)
    try { onFait(await api('rendezvous.annuler', { id: x.id, message })) } catch (e) { setErreur(e); setEnvoi(false) }
  }
  return (
    <Modale titre="Annuler le rendez-vous" onFermer={onFermer}
      pied={<><button className="btn-clair" onClick={onFermer}>Garder le rendez-vous</button><button className="btn-danger" disabled={envoi} onClick={annuler}>{envoi && <Loader2 className="h-4 w-4 animate-spin" />}Annuler et prévenir la famille</button></>}>
      <div className="space-y-3 text-sm">
        <p><b>{x.enfant}</b>, {jourLong(x.debut)} à {heure(x.debut)}</p>
        <p>{x.contact_nom} reçoit un mail d'excuse avec un lien pour choisir un autre créneau.</p>
        <p className="text-nuit-600/80">Le créneau redevient libre tant que la plage est ouverte : si vous n'êtes pas disponible, fermez aussi la plage.</p>
        <div><label className="etiquette" htmlFor="an-mot">Un mot à ajouter (facultatif)</label><textarea id="an-mot" className="champ min-h-[80px]" value={message} onChange={(e) => setMessage(e.target.value)} /></div>
        <Erreur erreur={erreur} />
      </div>
    </Modale>
  )
}

function ReglagesRdv({ data, onFermer, onFait }) {
  const notifier = useNotif()
  const [f, setF] = useState({ actif: data.reglages.actif, lieu: data.reglages.lieu, duree: data.reglages.duree })
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState(null)
  async function enregistrer() {
    setEnvoi(true); setErreur(null)
    try { onFait(await api('rendezvous.regler', f)) } catch (e) { setErreur(e); setEnvoi(false) }
  }
  return (
    <Modale titre="Réglages des rendez-vous" onFermer={onFermer}
      pied={<><button className="btn-clair" onClick={onFermer}>Annuler</button><button className="btn-principal" disabled={envoi || !f.lieu.trim()} onClick={enregistrer}>{envoi && <Loader2 className="h-4 w-4 animate-spin" />}Enregistrer</button></>}>
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-4"><div className="text-sm"><b>Réservation de la paroisse en service</b><p className="text-nuit-600/80">Son lien remplace la page Google dans les mails et le formulaire d'inscription à la première communion.</p></div><Interrupteur actif={f.actif} onChange={(actif) => setF({ ...f, actif })} /></div>
        <div><label className="etiquette" htmlFor="rg-lieu">Lieu indiqué aux familles</label><input id="rg-lieu" className="champ" value={f.lieu} onChange={(e) => setF({ ...f, lieu: e.target.value })} /></div>
        <div><label className="etiquette" htmlFor="rg-duree">Durée d'un rendez-vous (minutes)</label><input id="rg-duree" className="champ max-w-[8rem]" type="number" min="5" max="120" step="5" value={f.duree} onChange={(e) => setF({ ...f, duree: e.target.value })} /><p className="mt-1 text-xs text-nuit-600/80">S'applique aux prochaines plages ouvertes.</p></div>
        {data.lien && <div><p className="etiquette">Lien commun <Aide>Pour une famille qui n'a pas encore de dossier, ou une école. Les parents y indiquent eux-mêmes le nom de l'enfant.</Aide></p>
          <div className="flex gap-2"><input className="champ text-xs" readOnly value={data.lien} aria-label="Lien commun" onFocus={(e) => e.target.select()} /><button className="btn-clair" onClick={() => navigator.clipboard.writeText(data.lien).then(() => notifier('Lien copié'), () => notifier('La copie n\'a pas fonctionné', 'erreur'))}><Copy className="h-4 w-4" />Copier</button></div></div>}
        <Erreur erreur={erreur} />
      </div>
    </Modale>
  )
}
