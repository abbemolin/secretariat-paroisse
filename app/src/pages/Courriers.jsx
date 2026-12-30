import { useEffect, useMemo, useRef, useState } from 'react'
import { FileSignature, Loader2, Printer, Send, FolderInput, ArrowLeft, TextCursorInput, Maximize2, X } from 'lucide-react'
import { api } from '../api.js'
import { useApp } from '../App.jsx'
import { htmlVersPdf } from '../pdf.js'
import { PadSignature, chargerSceau } from './Extraits.jsx'
import { Chargement, Erreur, Modale, useNotif, useConfirmer, EtatEnregistrement, dateRelative } from '../ui.jsx'
import { TYPES } from '../types.js'

/** Variables utilisables dans les modèles (Réglages → Modèles). */
export const VARIABLES_COURRIER = [
  ['nom_complet', 'Prénoms et NOM'], ['prenoms', 'Prénoms'], ['nom', 'NOM'], ['ne_le', 'Date de naissance'], ['ne_a', '« , à » + lieu de naissance'],
  ['a_sacrement', '« au baptême », « à la confirmation »…'], ['du_sacrement', '« du baptême », « de la confirmation »…'],
  ['date_celebration', 'Date de la célébration'], ['lieu_celebration', 'Église de la célébration'], ['par_celebrant', '« , par » + célébrant'],
  ['charge', '« parrain », « marraine » (certificat)'], ['en_vue', '« , en vue du baptême de … » (certificat)'],
  ['recommande', 'Personne recommandée (lettre de recommandation)'], ['pour_motif', '« pour son inscription à … » (lettre de recommandation)'],
  ['bapt_nom_complet', 'Fiancé(e) : prénoms et NOM (demande d\'acte de baptême)'], ['bapt_naissance', '« né le … à … »'], ['bapt_parents', '« fils de … et de …, domiciliés à l\'époque à … »'],
  ['bapt_bapteme', '« baptisé le … en l\'église …, paroisse …, code postal, ville »'], ['mariage_prevu', '« prévu le … » (mariage)'],
  ['paroisse', 'Paroisse'], ['diocese', 'Diocèse'], ['commune', 'Commune'], ['signataire', 'Nom du signataire'], ['fonction', 'Fonction du signataire'], ['date_du_jour', 'Date du jour']
]
/** Modèles ouverts en page blanche à en-tête : le texte du modèle n'est posé que sur demande (« Insérer le texte proposé »). */
export const PAGE_BLANCHE = ['recommandation']
const SACREMENTS = {
  bapteme: ['au baptême', 'du baptême'], catechumene: ['au baptême', 'du baptême'],
  premiere_communion: ['à la première communion', 'de la première communion'], profession_foi: ['à la profession de foi', 'de la profession de foi'],
  confirmation_jeune: ['à la confirmation', 'de la confirmation'], confirmand: ['à la confirmation', 'de la confirmation'],
  mariage: ['au mariage', 'du mariage'], obseques: ['aux obsèques', 'des obsèques']
}
const dateLongue = (s) => {
  if (!s) return ''
  const d = new Date(String(s).length === 10 ? s + 'T12:00:00' : s)
  return isNaN(d) ? String(s) : new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).format(d)
}
const np = (p, n) => [p, String(n || '').toUpperCase()].filter(Boolean).join(' ')

function variables(d, r, sig) {
  const i = d.infos || {}
  let prenoms = i.prenoms, nom = i.nom, ne = i.naissance_date, lieu = i.naissance_lieu
  if (['bapteme', 'premiere_communion', 'profession_foi', 'confirmation_jeune'].includes(d.type)) { prenoms = i.enfant_prenoms; nom = i.enfant_nom; ne = i.enfant_naissance_date; lieu = i.enfant_naissance_lieu }
  if (d.type === 'obseques') { prenoms = i.defunt_prenoms; nom = i.defunt_nom; ne = i.defunt_naissance_date; lieu = '' }
  const complet = d.type === 'mariage' ? [np(i.fiancee_prenoms, i.fiancee_nom), np(i.fiance_prenoms, i.fiance_nom)].filter(Boolean).join(' et ') : np(prenoms, nom)
  const s = SACREMENTS[d.type] || ['', '']
  // Certificat parrain/marraine
  const filleul = np(i.filleul_prenoms, i.filleul_nom)
  const enVue = d.type === 'parrainage' && filleul ? `, en vue ${i.charge_sacrement === 'Confirmation' ? 'de la confirmation' : 'du baptême'} de ${filleul}${i.date_prevue ? ', prévu' + (i.charge_sacrement === 'Confirmation' ? 'e' : '') + ' le ' + dateLongue(i.date_prevue) : ''}${i.paroisse_prevue ? ' (' + i.paroisse_prevue + ')' : ''}` : ''
  const charge = d.type === 'parrainage' && i.charge ? i.charge.toLowerCase() + (i.charge_sacrement === 'Confirmation' ? ' de confirmation' : '') : 'parrain ou de marraine'
  // Lettre de recommandation
  const enfant = np(i.enfant_prenoms, i.enfant_nom)
  const recommande = d.type === 'recommandation' && enfant ? `${enfant}, enfant de ${np(i.prenoms, i.nom)}` : np(i.prenoms, i.nom) || d.nom
  const org = i.destinataire_organisme || '…'
  const pourMotif = d.type !== 'recommandation' ? '' : ({
    'École catholique': ` pour son inscription à ${org}${i.classe ? ' (' + i.classe + ')' : ''}`,
    'Emploi ou bénévolat': ` pour sa candidature auprès de ${org}`,
    'Études': ` pour son admission à ${org}`,
    'Logement': ` pour sa demande de logement auprès de ${org}`,
    'Autre paroisse': ` auprès de ${org}`,
    'Vie religieuse, séminaire': ` dans sa démarche auprès de ${org}`,
    'Foyer étudiant': ` pour son admission à ${org}`
  })[i.motif] ?? (i.motif_autre ? ` (${i.motif_autre}, ${org})` : ` auprès de ${org}`)
  return {
    charge, en_vue: enVue, recommande, pour_motif: pourMotif,
    nom_complet: complet || d.nom, prenoms: prenoms || '', nom: String(nom || '').toUpperCase(), ne_le: dateLongue(ne) || '…', ne_a: lieu ? ', à ' + lieu : '',
    a_sacrement: s[0], du_sacrement: s[1], date_celebration: dateLongue(d.date_celebration || i.date_souhaitee) || '…',
    lieu_celebration: i.lieu_celebration || r.eglise || '…', par_celebrant: i.celebrant ? ', par ' + i.celebrant : '',
    paroisse: r.paroisse || '', diocese: r.diocese || '', commune: r.commune || '', signataire: sig?.nom || '', fonction: (sig?.fonction || '').toLowerCase(),
    date_du_jour: dateLongue(new Date().toISOString())
  }
}
const remplir = (t, v) => String(t || '').replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m))
const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/**
 * Une lettre tient toujours sur une seule page A4 : quand le texte est long, le corps du texte, l'interligne et les blancs
 * sont resserrés par paliers (du niveau 0, 11,5 pt, au niveau 10, 9 pt : plus petit texte lisible). Au-delà, il faut raccourcir.
 */
const NIVEAU_MAX = 10
export const tailleNiveau = (k) => 11.5 - 0.25 * k
const styleNiveau = (k) => `--t:${tailleNiveau(k)}pt;--i:${(1.55 - 0.025 * k).toFixed(3)};--e:${(1 - 0.05 * k).toFixed(2)}`
const points = (t) => String(t).replace('.', ',') + ' pt'
/** Resserre la lettre du document (aperçu ou PDF) jusqu'à ce qu'elle tienne sur la page. Renvoie { niveau, deborde, taille }. */
export function ajusterLettre(doc) {
  const page = doc?.querySelector('.page')
  if (!page) return null
  const sonde = doc.createElement('div')
  sonde.style.cssText = 'position:absolute;visibility:hidden;width:1px;height:297mm'
  doc.body.appendChild(sonde)
  const hauteur = sonde.getBoundingClientRect().height
  sonde.remove()
  const tient = (k) => { page.style.cssText = styleNiveau(k); return page.scrollHeight <= hauteur + 1 }
  let k = 0
  while (k < NIVEAU_MAX && !tient(k)) k++
  return { niveau: k, deborde: !tient(k), taille: tailleNiveau(k) }
}

/** Lettre A4 à en-tête de la paroisse. sign : { signature, sceau } (images) facultatif ; niveau : resserrement de départ (voir ajusterLettre). */
function htmlLettre({ objet, corps, destinataire, signataire, fonction, fait }, r, sign = {}, niveau = 0) {
  const logo = new URL('logo.png', location.href).href
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${esc(objet || 'Courrier')}</title><style>
    @page{size:A4;margin:0} *{box-sizing:border-box} body{margin:0;font-family:Georgia,'Times New Roman',serif;color:#222}
    .page{width:210mm;min-height:297mm;padding:calc(16mm*var(--e,1)) 22mm 20mm;position:relative}
    .tete{display:flex;align-items:center;gap:5mm;border-bottom:0.5mm solid #521a22;padding-bottom:4mm}
    .tete img{width:20mm;height:20mm;object-fit:contain} .tete .p{font-size:15pt;color:#521a22;font-weight:bold} .tete .a{font-family:Arial,sans-serif;font-size:8.5pt;color:#666;margin-top:1mm}
    .dest{margin:calc(12mm*var(--e,1)) 0 0 95mm;white-space:pre-line;font-size:11pt;min-height:8mm} .fait{margin:calc(8mm*var(--e,1)) 0 0 95mm;font-size:11pt}
    .objet{margin:calc(10mm*var(--e,1)) 0 calc(6mm*var(--e,1));font-size:11.5pt} .sansobjet{height:calc(10mm*var(--e,1))} .objet b{font-family:Arial,sans-serif;font-size:9pt;text-transform:uppercase;letter-spacing:.5px;color:#521a22;margin-right:2mm}
    .corps{white-space:pre-line;font-size:var(--t,11.5pt);line-height:var(--i,1.55);text-align:justify}
    .sig{display:flex;justify-content:flex-end;gap:10mm;margin-top:calc(12mm*var(--e,1));align-items:flex-start}
    .sig .n{text-align:center;font-size:11pt;min-width:60mm} .sig .f{font-size:10pt;color:#555}
    .sig .s{height:25mm;display:flex;align-items:flex-end;justify-content:center} .sig .s img{max-width:58mm;max-height:24mm;display:block}
    .pied{position:absolute;bottom:10mm;left:22mm;right:22mm;border-top:0.3mm solid #ddd;padding-top:2mm;font-family:Arial,sans-serif;font-size:7.5pt;color:#888;text-align:center}
    @media screen{body{background:#e9e6df}.page{background:#fff;margin:0 auto;box-shadow:0 2px 12px rgba(0,0,0,.15)}}</style></head><body><div class="page" style="${styleNiveau(niveau)}">
    <div class="tete"><img src="${logo}" alt=""><div><div class="p">${esc(r.paroisse)}</div><div class="a">${esc(r.adresse || '')}${r.site ? ' · ' + esc(r.site) : ''} · Diocèse de ${esc(r.diocese)}</div></div></div>
    <div class="dest">${esc(destinataire)}</div>
    <div class="fait">${esc(r.commune)}, le ${esc(fait)}</div>
    ${objet ? `<div class="objet"><b>Objet</b>${esc(objet)}</div>` : '<div class="sansobjet"></div>'}
    <div class="corps">${esc(corps)}</div>
    <div class="sig">${sign.sceau ? `<img src="${sign.sceau}" style="max-width:32mm;max-height:32mm;opacity:.92">` : ''}
      <div class="n"><div class="s">${sign.signature ? `<img src="${sign.signature}" alt="">` : ''}</div>${esc(signataire)}<div class="f">${esc(fonction)}</div></div></div>
    <div class="pied">${esc(r.paroisse)} · ${esc(r.adresse || '')}</div>
  </div></body></html>`
}

/** Fenêtre « Courriers » d'un dossier : choix du modèle, texte pré-rempli modifiable, signature + sceau, rangement et envoi. */
/** Destinataire pré-rempli sur la lettre (certificat : paroisse de la célébration ; recommandation : organisme). */
function destinataireDe(d) {
  const i = d.infos || {}
  if (d.type === 'parrainage') return i.paroisse_prevue ? `Monsieur le Curé\n${i.paroisse_prevue}` : ''
  if (d.type === 'recommandation') return [i.destinataire_personne, i.destinataire_organisme, /@/.test(i.destinataire_adresse || '') ? '' : i.destinataire_adresse].filter(Boolean).join('\n')
  return ''
}
/** Adresse mail où envoyer le courrier signé (par défaut : celle du demandeur). */
function mailDe(d) {
  const i = d.infos || {}, m = (x) => (String(x || '').match(/[^\s<>,;]+@[^\s<>,;]+\.[^\s<>,;]+/) || [])[0]
  return (d.type === 'parrainage' && m(i.envoyer_a)) || (d.type === 'recommandation' && m(i.destinataire_adresse)) || i.email || d.email || ''
}

/** Ce qu'un brouillon garde d'une lettre (la date se remet au jour de la signature). */
const contenuDe = (v, signataire) => JSON.stringify({ objet: v.objet, corps: v.corps, destinataire: v.destinataire, signataire })

/**
 * modeleInitial : ouvre directement ce modèle (pastille « Lettre en brouillon » du dossier).
 * onBrouillons(brouillons) : prévient le dossier quand un brouillon est enregistré ou effacé.
 */
/** Modèles ouverts seulement depuis leur écran (pas dans la liste des courriers) : la demande d'acte de baptême part du dossier administratif de mariage. */
export const MODELES_RESERVES = ['acte_bapteme']

/**
 * depart (facultatif) : { variables, destinataire } — valeurs propres à cette lettre (ex. le fiancé dont on demande l'acte de baptême) ;
 * la lettre repart alors du modèle, sans reprendre un brouillon (il pourrait concerner l'autre fiancé).
 */
export default function Courriers({ dossier, modeleInitial, depart, onFermer, onFait, onBrouillons }) {
  const { reglages: r, utilisateur } = useApp()
  const notifier = useNotif()
  const confirmer = useConfirmer()
  // Brouillons : gardés dans le dossier (un par modèle), enregistrés tout seuls pendant la frappe, effacés quand la lettre est rangée
  const [brouillons, setBrouillons] = useState(dossier.brouillons || {})
  const [repris, setRepris] = useState(null)   // le brouillon d'où l'on est reparti : { maj_le, maj_par }
  const [etatB, setEtatB] = useState('')
  const garde = useRef('')                     // dernier contenu enregistré (ou contenu de départ)
  const [data, setData] = useState(null)
  const [erreur, setErreur] = useState(null)
  const [modele, setModele] = useState(null)
  const [v, setV] = useState(null)
  const [sigCle, setSigCle] = useState('cure')
  const [pad, setPad] = useState(false)
  const [signe, setSigne] = useState(null)   // { pdf (base64), html }
  const [a, setA] = useState(mailDe(dossier))
  const [occupe, setOccupe] = useState('')
  const cadre = useRef()
  const [ajuste, setAjuste] = useState(null)   // { niveau, deborde, taille } : la lettre resserrée pour tenir sur une page
  const [grand, setGrand] = useState(false)    // aperçu en taille réelle
  const peutSigner = utilisateur.role === 'admin' || !!utilisateur.acces?.signer
  useEffect(() => { api('modeles').then(setData).catch(setErreur) }, [])
  // Certificat parrain/marraine, lettre de recommandation : le bon modèle s'ouvre directement
  const direct = modeleInitial || TYPES[dossier.type]?.courrier
  useEffect(() => { if (direct && data && !modele) { const m = data.modeles.find((x) => x.cle === direct); if (m) choisir(m) } }, [data])   // eslint-disable-line react-hooks/exhaustive-deps
  const signataires = useMemo(() => (data?.signatures || []).filter((x) => x.cle !== 'paroisse'), [data])
  const sig = signataires.find((x) => x.cle === sigCle) || signataires[0]

  /** b : brouillon à reprendre (par défaut celui du dossier) ; null : repartir du modèle. */
  function choisir(m, b = depart ? null : brouillons[m.cle]) {
    const s = (b && signataires.find((x) => x.cle === b.signataire)) || sig
    const vars = { ...variables(dossier, r, s), ...(depart?.variables || {}) }
    // Lettre de recommandation : page blanche (en-tête, date, destinataire, objet, signature) ; le texte du modèle reste à portée de bouton
    const nv = b ? { objet: b.objet || '', corps: b.corps || '', destinataire: b.destinataire || '', fait: vars.date_du_jour }
      : { objet: remplir(m.objet, vars), corps: PAGE_BLANCHE.includes(m.cle) ? '' : remplir(m.corps, vars), destinataire: depart?.destinataire ?? destinataireDe(dossier), fait: vars.date_du_jour }
    if (s) setSigCle(s.cle)
    setModele(m); setV(nv); setSigne(null); setRepris(b || null); setEtatB('')
    garde.current = contenuDe(nv, s?.cle || sigCle)
  }
  // Enregistrement automatique du brouillon : 1 s après la dernière frappe, et à la fermeture
  const actuel = modele && v && !signe ? contenuDe(v, sig?.cle || sigCle) : null
  async function enregistrer(json = actuel) {
    if (!json || json === garde.current) return
    const c = JSON.parse(json)
    setEtatB('encours')
    try {
      const x = await api('dossiers.brouillonCourrier', { dossierId: dossier.id, modele: modele.cle, ...(c.corps.trim() ? c : { effacer: true }) })   // une lettre sans texte n'est pas un brouillon
      garde.current = json
      setBrouillons(x.brouillons || {}); onBrouillons?.(x.brouillons || {}); setEtatB('ok')
    } catch { setEtatB('erreur') }
  }
  useEffect(() => {
    if (!actuel || actuel === garde.current) return
    const t = setTimeout(() => enregistrer(actuel), 1000)
    return () => clearTimeout(t)
  }, [actuel])   // eslint-disable-line react-hooks/exhaustive-deps
  const fermer = () => { enregistrer(); onFermer() }
  async function effacerBrouillon() {
    if (!(await confirmer({ titre: 'Effacer le brouillon', texte: 'Le texte enregistré est effacé et la lettre repart du modèle.', bouton: 'Effacer le brouillon', danger: true }))) return
    try {
      const x = await api('dossiers.brouillonCourrier', { dossierId: dossier.id, modele: modele.cle, effacer: true })
      setBrouillons(x.brouillons || {}); onBrouillons?.(x.brouillons || {})
      choisir(modele, null)
    } catch (e) { notifier(e.message, 'erreur') }
  }
  function changerSignataire(cle) {
    const ancien = sig, nouveau = signataires.find((x) => x.cle === cle)
    setSigCle(cle)
    if (v && ancien && nouveau) setV({ ...v, corps: v.corps.split(ancien.nom).join(nouveau.nom).split((ancien.fonction || '').toLowerCase()).join((nouveau.fonction || '').toLowerCase()) })
  }
  const valeurs = v && { ...v, signataire: sig?.nom || '', fonction: sig?.fonction || '' }
  const vide = !!v && !v.corps.trim()
  const proposer = () => setV({ ...v, corps: remplir(modele.corps, { ...variables(dossier, r, sig), ...(depart?.variables || {}) }) })
  const html = valeurs ? htmlLettre(valeurs, r, {}, ajuste?.niveau || 0) : ''
  const mesurer = (e) => { const x = ajusterLettre(e.target.contentDocument); if (x && (x.niveau !== ajuste?.niveau || x.deborde !== ajuste?.deborde)) setAjuste(x) }

  async function signer(png) {
    setPad(false); setOccupe('signer')
    try {
      const sceau = await chargerSceau()
      // Le PDF est resserré comme l'aperçu, pour tenir sur une page ; la lettre gardée à l'écran reprend le niveau retenu
      const sign = { signature: png, sceau }
      const { base64, info } = await htmlVersPdf(htmlLettre(valeurs, r, sign, ajuste?.niveau || 0), { preparer: ajusterLettre })
      if (info?.deborde) throw new Error('La lettre ne tient pas sur une page : raccourcissez le texte.')
      setSigne({ pdf: base64, html: htmlLettre(valeurs, r, sign, info?.niveau || 0) })
    } catch (e) { notifier(e.message, 'erreur') } finally { setOccupe('') }
  }
  async function ranger(envoyer) {
    setOccupe(envoyer ? 'envoyer' : 'ranger')
    try {
      const corps = `Bonjour,\n\nVous trouverez ci-joint : ${modele.titre.toLowerCase()}${v.objet ? ' (' + v.objet + ')' : ''}.\n\nAvec l'assurance de nos prières à toutes vos intentions,`
      const x = await api('dossiers.courrier', { dossierId: dossier.id, modele: modele.cle, pdf: signe.pdf, libelle: v.objet || modele.titre, ...(envoyer ? { a, sujet: v.objet || modele.titre, corps, signatureMail: sigCle } : {}) })
      notifier(envoyer ? `Rangé dans le dossier et envoyé à ${a}` : 'Rangé dans les pièces du dossier')
      onFait?.(x); onFermer()
    } catch (e) { notifier(e.message, 'erreur') } finally { setOccupe('') }
  }

  if (!modele) return (
    <Modale titre="Courriers" onFermer={onFermer}>
      <Erreur erreur={erreur} />
      {!data ? <Chargement /> : (
        <div className="grid gap-2 sm:grid-cols-2">
          {data.modeles.filter((m) => !MODELES_RESERVES.includes(m.cle)).map((m) => (
            <button key={m.cle} onClick={() => choisir(m)} className="carte flex items-start gap-3 p-3 text-left hover:border-or">
              <FileSignature className="mt-0.5 h-5 w-5 shrink-0 text-or" /><span><span className="block font-medium">{m.titre}{brouillons[m.cle] && <span className="pastille ml-2 bg-amber-100 py-0 text-xs text-amber-900">Brouillon</span>}</span><span className="text-xs text-nuit-600/70">{m.objet ? m.objet.replace(/\{\w+\}/g, '…') : 'Texte libre, à en-tête de la paroisse'}</span></span>
            </button>
          ))}
        </div>
      )}
      <p className="mt-3 text-xs text-nuit-600/75">Les textes se modifient dans Réglages → Modèles.</p>
    </Modale>
  )

  return (
    <>
      <Modale large titre={modele.titre} onFermer={fermer} pied={signe ? <>
        <button className="btn-clair mr-auto" onClick={() => setSigne(null)}><ArrowLeft className="h-4 w-4" />Modifier</button>
        <button className="btn-clair" disabled={!!occupe} onClick={() => ranger(false)}>{occupe === 'ranger' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FolderInput className="h-4 w-4" />}Ranger dans le dossier</button>
        <button className="btn-principal" disabled={!!occupe || !/\S+@\S+\.\S+/.test(a)} onClick={() => ranger(true)}>{occupe === 'envoyer' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}Ranger et envoyer</button>
      </> : <>
        <button className="btn-clair mr-auto" onClick={() => { enregistrer(); setModele(null) }}><ArrowLeft className="h-4 w-4" />Modèles</button>
        <button className="btn-clair" onClick={() => cadre.current.contentWindow.print()}><Printer className="h-4 w-4" />Imprimer sans signer</button>
        {peutSigner && <button className="btn-principal" disabled={!!occupe || vide || !!ajuste?.deborde} title={vide ? 'Écrivez d\'abord le texte de la lettre' : ajuste?.deborde ? 'La lettre ne tient pas sur une page : raccourcissez le texte' : undefined} onClick={() => setPad(true)}>{occupe === 'signer' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSignature className="h-4 w-4" />}Signer</button>}
      </>}>
        <div className="grid gap-4 md:grid-cols-[300px_1fr]">
          <div className="space-y-2 md:max-h-[62vh] md:overflow-y-auto md:pr-2">
            {signe ? (
              <>
                <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">Signé, avec le sceau. Rangez-le dans les pièces du dossier, ou rangez-le et envoyez-le par mail en pièce jointe.</p>
                <label className="etiquette">Envoyer à</label>
                <input className="champ py-1.5 text-sm" type="email" value={a} onChange={(e) => setA(e.target.value)} placeholder="adresse@exemple.fr" />
              </>
            ) : (
              <>
                {repris && <p className="rounded-lg bg-amber-50 p-2.5 text-xs text-amber-900">Brouillon repris ({repris.maj_par}, {dateRelative(repris.maj_le)}). <button type="button" className="underline" onClick={effacerBrouillon}>Effacer le brouillon</button></p>}
                <label className="etiquette">Signataire</label>
                <select className="champ py-1.5 text-sm" value={sig?.cle || ''} onChange={(e) => changerSignataire(e.target.value)}>{signataires.map((x) => <option key={x.cle} value={x.cle}>{x.nom} — {x.fonction}</option>)}</select>
                <label className="etiquette">Destinataire (adresse sur la lettre, facultatif)</label>
                <textarea className="champ min-h-[64px] py-1.5 text-sm" value={v.destinataire} onChange={(e) => setV({ ...v, destinataire: e.target.value })} />
                <label className="etiquette">Objet</label>
                <input className="champ py-1.5 text-sm" value={v.objet} onChange={(e) => setV({ ...v, objet: e.target.value })} />
                <div className="flex items-center justify-between gap-2"><label className="etiquette">Texte</label><EtatEnregistrement etat={etatB} /></div>
                <textarea className="champ min-h-[260px] py-1.5 text-sm leading-relaxed" value={v.corps} onChange={(e) => setV({ ...v, corps: e.target.value })}
                  autoFocus={PAGE_BLANCHE.includes(modele.cle)} placeholder={PAGE_BLANCHE.includes(modele.cle) ? 'Écrivez votre lettre ici…' : ''} />
                {PAGE_BLANCHE.includes(modele.cle) && vide && modele.corps && (
                  <button type="button" className="btn-clair px-2.5 py-1 text-xs" onClick={proposer}><TextCursorInput className="h-3.5 w-3.5" />Insérer le texte proposé</button>
                )}
              </>
            )}
          </div>
          <div className="space-y-2">
            {/* Sous les yeux pendant qu'on écrit : la lettre tient toujours sur une page */}
            {!signe && (ajuste?.deborde ? <p className="rounded-lg bg-red-50 p-2.5 text-xs text-red-900">La lettre ne tient pas sur une page, même au plus petit texte lisible ({points(ajuste.taille)}). Raccourcissez-la pour pouvoir la signer.</p>
              : ajuste?.niveau > 0 && <p className="rounded-lg bg-amber-50 p-2.5 text-xs text-amber-900">Texte resserré pour tenir sur une page ({points(ajuste.taille)} au lieu de {points(tailleNiveau(0))}).</p>)}
            <Apercu cadre={cadre} html={signe ? signe.html : html} onLoad={signe ? undefined : mesurer} onAgrandir={() => setGrand(true)} />
          </div>
        </div>
      </Modale>
      {grand && <GrandApercu html={signe ? signe.html : html} onFermer={() => setGrand(false)} />}
      {pad && <PadSignature titre={`Signer : ${modele.titre.toLowerCase()}`} nom={sig?.nom || utilisateur.nom}
        consigne={<>Signature de <strong>{sig?.nom || utilisateur.nom}</strong>.</>} onFermer={() => setPad(false)} onValider={signer} />}
    </>
  )
}

const PAGE_L = 794, PAGE_H = 1123   // A4 à l'écran (96 points par pouce)

/** Aperçu de la lettre entière : à la largeur de la colonne, il défile ; « Agrandir » l'ouvre en taille réelle. */
function Apercu({ cadre, html, onLoad, onAgrandir }) {
  const boite = useRef()
  const [largeur, setLargeur] = useState(405)
  useEffect(() => {
    const o = new ResizeObserver(([x]) => setLargeur(x.contentRect.width))
    o.observe(boite.current)
    return () => o.disconnect()
  }, [])
  const e = Math.min(0.8, largeur / PAGE_L)
  return (
    <div className="relative">
      <div ref={boite} className="max-h-[62vh] overflow-y-auto overflow-x-hidden rounded-lg border border-nuit-100 bg-[#e9e6df]">
        <div style={{ width: PAGE_L * e, height: PAGE_H * e, margin: '0 auto', overflow: 'hidden' }}>
          <iframe ref={cadre} title="aperçu" srcDoc={html} onLoad={onLoad} style={{ width: PAGE_L, height: PAGE_H, border: 0, transform: `scale(${e})`, transformOrigin: 'top left' }} />
        </div>
      </div>
      <button type="button" className="btn-clair absolute right-5 top-2 px-2.5 py-1 text-xs shadow" onClick={onAgrandir}><Maximize2 className="h-3.5 w-3.5" />Agrandir</button>
    </div>
  )
}

/** La lettre en taille réelle, par-dessus la fenêtre (à la largeur de l'écran sur téléphone). */
function GrandApercu({ html, onFermer }) {
  const [e, setE] = useState(() => Math.min(1, (window.innerWidth - 16) / PAGE_L))
  useEffect(() => {
    const touche = (ev) => { if (ev.key === 'Escape') { ev.stopImmediatePropagation(); onFermer() } }   // Échap ne ferme que l'aperçu
    const taille = () => setE(Math.min(1, (window.innerWidth - 16) / PAGE_L))
    window.addEventListener('keydown', touche, true); window.addEventListener('resize', taille)
    return () => { window.removeEventListener('keydown', touche, true); window.removeEventListener('resize', taille) }
  }, [onFermer])
  return (
    <div className="fixed inset-0 z-[60] overflow-auto bg-nuit-800/70 p-2 sm:py-6" onClick={onFermer}>
      <button type="button" className="btn-clair fixed right-3 top-3 z-10 shadow" style={{ top: 'max(0.75rem, env(safe-area-inset-top))' }} onClick={onFermer}><X className="h-4 w-4" />Fermer</button>
      <div style={{ width: PAGE_L * e, height: PAGE_H * e, margin: '0 auto', overflow: 'hidden', boxShadow: '0 4px 24px rgba(0,0,0,.35)' }} onClick={(ev) => ev.stopPropagation()}>
        <iframe title="aperçu en taille réelle" srcDoc={html} onLoad={(ev) => ajusterLettre(ev.target.contentDocument)} style={{ width: PAGE_L, height: PAGE_H, border: 0, transform: `scale(${e})`, transformOrigin: 'top left' }} />
      </div>
    </div>
  )
}
