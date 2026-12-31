import { useEffect, useState } from 'react'
import { adressesMariage } from '../contactMariage.js'
import { Download, Loader2, Mail } from 'lucide-react'
import { api, telechargerBase64 } from '../api.js'
import { Modale, Erreur, Chargement, useNotif, dateCourte } from '../ui.jsx'
import { useApp } from '../App.jsx'
import { Redaction } from './Courrier.jsx'
import { CHAMPS_LIVRET, TYPE_DOCX, remplirLivret, valeursLivret, nomFichierLivret, remplirMailLivret, octetsEnBase64, base64EnOctets } from '../livretMariage.js'

/** Modèle embarqué dans l'appli : il sert tant qu'aucun modèle n'a été déposé dans Réglages → Modèles. */
export const URL_MODELE_LIVRET = `${import.meta.env.BASE_URL}modeles/livret-mariage.docx`

/** Le modèle en service (Drive, sinon celui de l'appli) et le texte du mail. */
export async function chargerModeleLivret(dossierId) {
  const r = await api('dossiers.livretModele', dossierId ? { dossierId } : {}).catch((e) => {
    // serveur pas encore mis à jour (fichiers .gs à coller dans Apps Script)
    if (e?.code === 'ACTION_INCONNUE') throw new Error('Le serveur n\'est pas encore à jour : collez LivretMariage.gs et les fichiers modifiés dans Apps Script, puis publiez une nouvelle version.')
    throw e
  })
  if (r.modele?.base64) return { ...r, octets: base64EnOctets(r.modele.base64) }
  const rep = await fetch(URL_MODELE_LIVRET)
  if (!rep.ok) throw new Error('Le modèle du livret est introuvable.')
  return { ...r, modele: null, octets: new Uint8Array(await rep.arrayBuffer()) }
}

/**
 * Livret de messe de mariage, depuis un dossier de mariage :
 * 1. ce qui sera écrit dans le Word (prénoms, date, église du dossier, modifiables) ;
 * 2. le mail pré-rédigé, modifiable, avec le Word en pièce jointe.
 */
export default function LivretMariage({ dossier, onFermer, onEnvoye }) {
  const notifier = useNotif()
  const { reglages } = useApp()
  const [modele, setModele] = useState(null)
  const [erreur, setErreur] = useState(null)
  const [v, setV] = useState(() => valeursLivret(dossier, reglages))
  const [mail, setMail] = useState(false)
  const [travail, setTravail] = useState(false)
  useEffect(() => { chargerModeleLivret(dossier.id).then(setModele).catch(setErreur) }, [dossier.id])

  const fabriquer = async () => {
    const r = await remplirLivret(modele.octets, v)
    return { nom: nomFichierLivret(v), type: TYPE_DOCX, base64: octetsEnBase64(r.octets) }
  }
  async function telecharger() {
    setTravail(true); setErreur(null)
    try { telechargerBase64(await fabriquer()) } catch (e) { setErreur(e) } finally { setTravail(false) }
  }
  const envoye = dossier.etapes?.livret_envoye
  const adresses = adressesMariage(dossier.infos) || String(dossier.email || '').split(/[\s,;]+/).filter((m) => m.includes('@')).join(', ')   // aux deux fiancés

  if (mail) return (
    <Redaction mode="nouveau" dossier={dossier} a={adresses} signature="cure"
      sujet={modele.objet} corps={remplirMailLivret(modele.corps, v)} noteJointe={nomFichierLivret(v)}
      envoiPersonnalise={async ({ a, sujet, corps, signature }) => api('dossiers.livretMariage', { dossierId: dossier.id, a, sujet, corps, signature, fichier: await fabriquer() })}
      onFermer={() => setMail(false)} onEnvoye={(x) => { notifier('Livret de messe envoyé aux fiancés'); onEnvoye(x) }} />
  )
  return (
    <Modale titre="Livret de messe de mariage" onFermer={onFermer}
      pied={<>
        <button className="btn-clair mr-auto" onClick={telecharger} disabled={!modele || travail}>{travail ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}Télécharger</button>
        <button className="btn-principal" onClick={() => setMail(true)} disabled={!modele}><Mail className="h-4 w-4" />Préparer le mail</button>
      </>}>
      <div className="space-y-3">
        <p className="text-sm text-nuit-600">Le livret part en Word, avec ces informations déjà écrites sur la couverture et dans le texte. Un champ laissé vide reste à remplir par les fiancés.</p>
        {CHAMPS_LIVRET.map(([cle, libelle]) => (
          <div key={cle}><label className="etiquette">{libelle}</label>
            <input className="champ" value={v[cle]} onChange={(e) => setV({ ...v, [cle]: e.target.value })}
              placeholder={cle === 'date' ? 'Samedi 12 juin 2027' : cle === 'eglise' ? 'Église Saint-Louis, Strasbourg' : ''} /></div>
        ))}
        {envoye?.fait && <p className="rounded-lg bg-or-50 px-3 py-2 text-sm text-or-600">Livret déjà envoyé{envoye.date ? ` le ${dateCourte(envoye.date)}` : ''}{envoye.par ? ` par ${envoye.par}` : ''}.</p>}
        {!adresses && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Le dossier n'a pas d'adresse e-mail : vous l'écrirez dans le mail.</p>}
        <Erreur erreur={erreur} />
        {!modele && !erreur && <Chargement lignes={1} />}
        {modele && <p className="text-xs text-nuit-600/75">Modèle : {modele.modele ? `${modele.modele.nom}, déposé le ${dateCourte(modele.modele.maj_le)}` : 'celui fourni avec l\'appli'} (Réglages → Modèles).</p>}
      </div>
    </Modale>
  )
}
