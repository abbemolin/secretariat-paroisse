import { useMemo, useState } from 'react'
import { AlertTriangle, Copy, ExternalLink, Loader2, Lock, Mail, MessageCircle, Phone, Plus, Printer, QrCode, UserPlus, X } from 'lucide-react'
import { api } from '../api.js'
import { Chargement, EnTete, Erreur, Interrupteur, MenuPlusActions, Modale, imprimerHtml, nb, useCharger, useConfirmer, useNotif } from '../ui.jsx'
import qrcode from '../qrcode.js'
import { Redaction } from './Courrier.jsx'

const TZ = 'Europe/Paris'
const FIN = "Avec l'assurance de nos prières à toutes vos intentions,"
const e = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const num = (iso) => Number(new Intl.DateTimeFormat('fr-FR', { hour: 'numeric', hourCycle: 'h23', timeZone: TZ }).formatToParts(new Date(iso)).find((x) => x.type === 'hour').value)
const nomH = (n) => (n === 0 ? 'minuit' : `${n} h`)
const creneau = (iso) => `${nomH(num(iso))} – ${nomH((num(iso) + 1) % 24)}`
const jour = (iso) => new Date(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ })
const jourCourt = (iso) => new Date(iso).toLocaleDateString('fr-FR', { weekday: 'long', timeZone: TZ })
const parJour = (heures) => { const m = new Map(); heures.forEach((h) => { const j = jour(h.debut); if (!m.has(j)) m.set(j, []); m.get(j).push(h) }); return [...m] }
/** « lundi : 2 h, 3 h, 4 h » */
const listeParJour = (l) => { const m = new Map(); l.forEach((h) => { const j = jourCourt(h.debut); m.set(j, [...(m.get(j) || []), nomH(num(h.debut))]) }); return [...m].map(([j, x]) => `${j} : ${x.join(', ')}`).join('\n') }

export default function QuaranteHeures() {
  const notifier = useNotif()
  const confirmer = useConfirmer()
  const { data: d, setData, chargement, erreur, recharger } = useCharger(() => api('quarante.liste'), [])
  const [fenetre, setFenetre] = useState(null)   // { heure } | ajout | texte | mail
  const [filtre, setFiltre] = useState('toutes')
  const gens = useMemo(() => { const m = {}; (d?.adorateurs || []).forEach((x) => x.heures.forEach((h) => { (m[h] ||= []).push(x) })); return m }, [d])
  if (!d) return <><EnTete titre="40 Heures" />{chargement ? <Chargement /> : <Erreur erreur={erreur} reessayer={recharger} />}</>
  const fermer = () => setFenetre(null)
  const agir = async (action, p, message) => { try { const r = await api(action, p); setData(r); if (message) notifier(message); return r } catch (err) { notifier(err.message, 'erreur'); return null } }
  const a = d.bilan, manque = (h) => !h.ferme && h.n < d.par_heure
  const fermees = d.heures.filter((h) => h.ferme && h.n)
  const heures = d.heures.filter((h) => filtre === 'toutes' || (filtre === 'vides' ? !h.ferme && !h.n : manque(h)))

  async function ouvrir(ouvert) {
    if (!ouvert && !(await confirmer({ titre: 'Fermer les inscriptions', texte: 'La page du site n\'acceptera plus d\'inscriptions ni de désinscriptions. Les inscrits sont conservés.', bouton: 'Fermer les inscriptions' }))) return
    agir('quarante.ouvrir', { ouvert }, ouvert ? 'Inscriptions ouvertes' : 'Inscriptions fermées')
  }
  const copier = (t, m) => navigator.clipboard.writeText(t).then(() => notifier(m), () => notifier('La copie n\'a pas fonctionné', 'erreur'))

  return (
    <>
      <EnTete titre={`40 Heures ${d.annee}`} sousTitre={`Du ${jour(d.debut)} à ${nomH(num(d.debut))} au ${jour(d.fin)} à ${nomH(num(d.fin))}`}
        actions={<>
          <MenuPlusActions aGauche actions={[
            { icone: Printer, libelle: 'Planning à imprimer', onClick: () => imprimerHtml(htmlPlanning(d, gens)) },
            { icone: QrCode, libelle: 'Affiche avec QR code', onClick: () => imprimerHtml(htmlAffiche(d)) },
            { icone: MessageCircle, libelle: 'Texte lettre et WhatsApp', onClick: () => setFenetre('texte') },
            { icone: Mail, libelle: 'Écrire aux inscrits', onClick: () => setFenetre('mail'), disabled: !d.adorateurs.some((x) => x.email) },
            { icone: Copy, libelle: 'Copier le lien', onClick: () => copier(d.lien, 'Lien copié') },
            { icone: ExternalLink, libelle: 'Voir la page', onClick: () => window.open(d.lien, '_blank', 'noopener') }
          ]} />
          <button className="btn-or" onClick={() => setFenetre('ajout')}><UserPlus className="h-4 w-4" />Inscrire</button>
        </>} />
      <section className="carte mb-5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <p className="min-w-0 flex-1 basis-60 text-sm text-nuit-800">
            <b>{nb(a.personnes, 'inscrit', 'inscrits')}</b>. {a.vides + a.seules === 0 ? 'Toutes les heures sont assurées.' : <>{a.assurees} heures assurées sur {a.heures}, {nb(a.vides, 'vide', 'vides')}, {a.seules} avec un seul adorateur.</>}</p>
          <label className="flex items-center gap-3 text-sm"><span>{d.ouvert ? 'Inscriptions ouvertes' : 'Inscriptions fermées'}</span><Interrupteur actif={d.ouvert} onChange={ouvrir} /></label>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-nuit-50"><div className="h-full rounded-full bg-nuit" style={{ width: `${a.heures ? Math.round(a.assurees / a.heures * 100) : 0}%` }} /></div>
        {!d.ouvert && <p className="mt-3 text-sm text-nuit-600">Avant d'ouvrir, vérifiez les heures fermées : elles viennent des messes et offices de l'agenda public.</p>}
      </section>
      {fermees.length > 0 && <p className="mb-5 flex gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /><span>{fermees.length > 1 ? 'Des personnes sont inscrites à des heures fermées' : 'Une heure fermée a des inscrits'} : {fermees.map((h) => `${jourCourt(h.debut)} ${creneau(h.debut)}`).join(', ')}. Prévenez-les.</span></p>}
      <div className="mb-4 flex w-fit rounded-lg border border-nuit-100 bg-white p-0.5 text-sm">
        {[['toutes', 'Toutes'], ['manque', `À pourvoir (${a.vides + a.seules})`], ['vides', `Vides (${a.vides})`]].map(([k, l]) => <button key={k} aria-pressed={filtre === k} onClick={() => setFiltre(k)} className={`rounded-md px-3 py-1.5 ${filtre === k ? 'bg-nuit text-white' : 'text-nuit-600'}`}>{l}</button>)}
      </div>
      {!heures.length && <p className="carte p-6 text-center text-sm text-nuit-600/80">Aucune heure dans cette liste.</p>}
      <div className="grid items-start gap-5 lg:grid-cols-3">
        {parJour(heures).map(([j, l]) => (
          <section key={j} className="carte overflow-hidden">
            <h2 className="px-4 pb-2 pt-4 text-xl font-semibold first-letter:uppercase">{j}</h2>
            <ul className="divide-y divide-nuit-50">{l.map((h) => {
              const noms = gens[h.debut] || []
              return <li key={h.debut}><button onClick={() => setFenetre({ heure: h.debut })} className="flex min-h-[44px] w-full items-center gap-3 px-4 py-2 text-left text-sm hover:bg-nuit-50/60">
                <span className="w-28 shrink-0 tabular-nums text-nuit-600">{creneau(h.debut)}</span>
                <span className={`min-w-0 flex-1 ${h.ferme ? 'text-nuit-600/75' : noms.length ? '' : 'font-medium text-red-700'}`}>{h.ferme ? <><Lock className="mr-1 inline h-3.5 w-3.5" />{h.ferme}{noms.length ? ` (${noms.map((x) => x.nom).join(', ')})` : ''}</> : noms.length ? noms.map((x) => x.nom).join(', ') : 'Personne'}</span>
                {!h.ferme && noms.length > 0 && noms.length < d.par_heure && <span className="pastille shrink-0 bg-amber-100 text-xs text-amber-900">+{d.par_heure - noms.length}</span>}
              </button></li>
            })}</ul>
          </section>
        ))}
      </div>
      {fenetre?.heure && <Heure key={fenetre.heure} h={d.heures.find((x) => x.debut === fenetre.heure)} noms={gens[fenetre.heure] || []} agir={agir} onFermer={fermer} onAjouter={() => setFenetre({ ajoutA: fenetre.heure })} />}
      {(fenetre === 'ajout' || fenetre?.ajoutA) && <Ajout d={d} initial={fenetre.ajoutA} onFermer={fermer} onFait={(r) => { setData(r); fermer(); if (r.mail === false) notifier('Inscription ajoutée, mais le mail de confirmation n\'est pas parti', 'erreur'); else notifier(r.mail ? 'Inscription ajoutée, confirmation envoyée' : 'Inscription ajoutée') }} />}
      {fenetre === 'texte' && <TexteAnnonce d={d} onFermer={fermer} copier={copier} />}
      {fenetre === 'mail' && <Redaction mode="nouveau" sujet="Les 40 Heures" corps={`Bonjour {nom},\n\n\n\nPour rappel, votre adoration :\n{heures}\n\n${FIN}`}
        destinataires={`Un mail personnel à chacun des ${d.adorateurs.filter((x) => x.email).length} inscrits qui ont une adresse ({nom} et {heures} sont remplacés). Gmail permet encore ${d.quota} envois aujourd'hui.`}
        envoiPersonnalise={({ sujet, corps, signature }) => api('quarante.ecrire', { sujet, corps, signature })}
        onFermer={fermer} onEnvoye={(r) => { fermer(); if (r?.echecs) notifier(`${r.nb} mails envoyés, ${r.echecs} en échec`, 'erreur'); else notifier(`Mail envoyé à ${nb(r?.nb || 0, 'inscrit', 'inscrits')}`) }} />}
    </>
  )
}

function Heure({ h, noms, agir, onFermer, onAjouter }) {
  const confirmer = useConfirmer()
  const [motif, setMotif] = useState('Messe')
  const [envoi, setEnvoi] = useState(false)
  const faire = async (...x) => { setEnvoi(true); await agir(...x); setEnvoi(false) }
  async function retirer(x) {
    if (await confirmer({ titre: 'Retirer cette inscription', texte: `${x.nom}, ${jour(h.debut)}, ${creneau(h.debut)}. Aucun mail n'est envoyé : prévenez la personne si besoin.`, bouton: 'Retirer', danger: true })) faire('quarante.retirer', { id: x.id, heure: h.debut }, 'Inscription retirée')
  }
  return (
    <Modale titre={`${jourCourt(h.debut).replace(/^./, (c) => c.toUpperCase())}, ${creneau(h.debut)}`} onFermer={onFermer} pied={<button className="btn-clair" onClick={onFermer}>Fermer</button>}>
      {!noms.length ? <p className="text-sm text-nuit-600">{h.ferme ? `Heure fermée : ${h.ferme}.` : 'Personne pour l\'instant.'}</p> : <ul className="divide-y divide-nuit-50">{noms.map((x) => (
        <li key={x.id} className="flex items-start gap-3 py-2.5 text-sm"><div className="min-w-0 flex-1"><p className="font-medium">{x.nom}</p>
          <p className="flex flex-wrap gap-x-4 text-nuit-600">{x.telephone && <a className="inline-flex items-center gap-1 py-1 hover:underline" href={`tel:${x.telephone.replace(/\s/g, '')}`}><Phone className="h-3.5 w-3.5" />{x.telephone}</a>}{x.email && <a className="inline-flex min-w-0 items-center gap-1 py-1 hover:underline" href={`mailto:${x.email}`}><Mail className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{x.email}</span></a>}</p></div>
          <button className="btn-icone" disabled={envoi} onClick={() => retirer(x)} title="Retirer" aria-label={`Retirer ${x.nom}`}><X className="h-4 w-4" /></button></li>))}</ul>}
      {!h.ferme && !h.passee && <button className="btn-clair mt-3" onClick={onAjouter}><Plus className="h-4 w-4" />Inscrire quelqu'un</button>}
      <div className="mt-5 border-t border-nuit-50 pt-4">
        {h.ferme ? <><p className="mb-2 text-sm">{h.auto === h.ferme ? 'Fermée d\'après l\'agenda public.' : 'Fermée à la main.'}</p><button className="btn-clair" disabled={envoi} onClick={() => faire('quarante.heure', { heure: h.debut, etat: h.auto ? 'ouverte' : '' }, 'Heure ouverte')}>Ouvrir cette heure</button></>
          : <div className="flex flex-wrap items-end gap-2"><div className="min-w-0 flex-1 basis-40"><label className="etiquette" htmlFor="qh-motif">Fermer cette heure, motif affiché</label><input id="qh-motif" className="champ" maxLength="40" value={motif} onChange={(ev) => setMotif(ev.target.value)} /></div><button className="btn-clair" disabled={envoi || !motif.trim() || motif.trim().toLowerCase() === 'ouverte'} onClick={() => faire('quarante.heure', { heure: h.debut, etat: motif }, 'Heure fermée')}><Lock className="h-4 w-4" />Fermer</button></div>}
      </div>
    </Modale>
  )
}

function Ajout({ d, initial, onFermer, onFait }) {
  const [f, setF] = useState({ nom: '', email: '', telephone: '', heures: initial ? [initial] : [] })
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState(null)
  const maj = (k) => (ev) => setF({ ...f, [k]: ev.target.value })
  const basculer = (h) => setF((x) => ({ ...x, heures: x.heures.includes(h) ? x.heures.filter((y) => y !== h) : [...x.heures, h] }))
  async function ajouter() {
    setEnvoi(true); setErreur(null)
    try { onFait(await api('quarante.ajouter', f)) } catch (err) { setErreur(err); setEnvoi(false) }
  }
  return (
    <Modale titre="Inscrire quelqu'un" onFermer={onFermer}
      pied={<><button className="btn-clair" onClick={onFermer}>Annuler</button><button className="btn-principal" disabled={envoi || !f.nom.trim() || !(f.email.trim() || f.telephone.trim()) || !f.heures.length} onClick={ajouter}>{envoi && <Loader2 className="h-4 w-4 animate-spin" />}Inscrire{f.heures.length > 1 ? ` (${f.heures.length} heures)` : ''}</button></>}>
      <div className="space-y-3">
        <div><label className="etiquette" htmlFor="qa-nom">Prénom et nom</label><input id="qa-nom" className="champ" value={f.nom} onChange={maj('nom')} /></div>
        <div className="grid gap-3 sm:grid-cols-2"><div><label className="etiquette" htmlFor="qa-mail">E-mail</label><input id="qa-mail" type="email" className="champ" value={f.email} onChange={maj('email')} /></div><div><label className="etiquette" htmlFor="qa-tel">ou téléphone</label><input id="qa-tel" type="tel" className="champ" value={f.telephone} onChange={maj('telephone')} /></div></div>
        <p className="text-xs text-nuit-600/80">Avec une adresse e-mail, la personne reçoit la confirmation et le rappel.</p>
        <Erreur erreur={erreur} />
        {parJour(d.heures.filter((h) => !h.ferme && !h.passee)).map(([j, l]) => <div key={j}><p className="etiquette first-letter:uppercase">{j}</p>
          <div className="flex flex-wrap gap-1.5">{l.map((h) => { const c = f.heures.includes(h.debut); return <button key={h.debut} aria-pressed={c} onClick={() => basculer(h.debut)} className={`rounded-md border px-2.5 py-2 text-xs ${c ? 'border-nuit bg-nuit text-white' : !h.n ? 'border-red-300 text-red-800' : h.n < d.par_heure ? 'border-amber-300 text-amber-900' : 'border-nuit-100 text-nuit-600'}`}>{nomH(num(h.debut))} · {h.n}</button> })}</div></div>)}
      </div>
    </Modale>
  )
}

function texteAnnonce(d) {
  const o = d.heures.filter((h) => !h.ferme && !h.passee), vides = o.filter((h) => !h.n), seules = o.filter((h) => h.n && h.n < d.par_heure)
  const tete = `Les 40 Heures\nDu ${jour(d.debut)} à ${nomH(num(d.debut))} au ${jour(d.fin)} à ${nomH(num(d.fin))}, le Saint Sacrement est exposé à l'église Saint-Louis, de jour comme de nuit.\n\n`
  const c = !vides.length && !seules.length ? 'Toutes les heures sont assurées, Deo gratias ! Vous pouvez encore venir adorer, et vous inscrire à l\'heure de votre choix :'
    : `Nous cherchons deux adorateurs pour chaque heure.\n\n${vides.length > 20 ? `${vides.length} heures attendent encore quelqu'un.` : [vides.length && `Personne encore :\n${listeParJour(vides)}`, seules.length && `Il manque un adorateur :\n${listeParJour(seules)}`].filter(Boolean).join('\n\n')}\n\nChoisissez votre heure :`
  return `${tete}${c}\n${d.lien}\n\n${d.porte}`
}
function TexteAnnonce({ d, onFermer, copier }) {
  const [t, setT] = useState(() => texteAnnonce(d))
  return (
    <Modale titre="Texte pour la lettre et WhatsApp" onFermer={onFermer}
      pied={<><a className="btn-clair" href={`https://wa.me/?text=${encodeURIComponent(t)}`} target="_blank" rel="noopener noreferrer"><MessageCircle className="h-4 w-4" />Ouvrir WhatsApp</a><button className="btn-principal" onClick={() => copier(t, 'Texte copié')}><Copy className="h-4 w-4" />Copier</button></>}>
      <label className="etiquette" htmlFor="qt">Avec les heures à pourvoir en ce moment</label>
      <textarea id="qt" className="champ min-h-[360px] text-sm" value={t} onChange={(ev) => setT(ev.target.value)} />
      {!d.ouvert && <p className="mt-2 text-sm text-amber-900">Les inscriptions sont encore fermées : ouvrez-les avant d'envoyer ce texte.</p>}
    </Modale>
  )
}

// ─── Impressions ───

/** Une feuille A4 par jour : les noms, sans les coordonnées (affichée en sacristie). */
export function htmlPlanning(d, gens) {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>40 Heures ${d.annee} – planning</title><style>
@page{size:A4;margin:12mm 14mm}*{box-sizing:border-box}body{margin:0;font-family:Arial,Helvetica,sans-serif;color:#221a1c}
section{break-after:page;height:270mm;display:flex;flex-direction:column}section:last-child{break-after:auto}
h1{font:700 22pt Georgia,serif;color:#521a22;margin:0}h1:first-letter{text-transform:uppercase}.s{font-size:10.5pt;color:#5b4a45;margin:1mm 0 4mm}
table{width:100%;border-collapse:collapse;font-size:11.5pt}td{border-bottom:.3mm solid #d9cbbb;padding:0 2mm;height:${'9.6mm'}}td:first-child{width:38mm;font-weight:700;white-space:nowrap}.f td{color:#7a6a64;font-style:italic}.l{display:inline-block;width:56mm;border-bottom:.3mm dotted #8c7b74;margin-right:5mm}</style></head><body>
${parJour(d.heures).map(([j, l]) => `<section><h1>${e(j)}</h1><p class="s">40 Heures ${d.annee}, adoration du Saint Sacrement, église Saint-Louis</p><table>${l.map((h) => {
    const noms = (gens[h.debut] || []).map((x) => e(x.nom))
    return h.ferme ? `<tr class="f"><td>${creneau(h.debut)}</td><td>${e(h.ferme)}</td></tr>` : `<tr><td>${creneau(h.debut)}</td><td>${noms.join(', ')}${noms.length ? ' &nbsp; ' : ''}${'<span class="l">&nbsp;</span>'.repeat(Math.max(0, d.par_heure - noms.length))}</td></tr>`
  }).join('')}</table></section>`).join('')}</body></html>`
}

export function htmlAffiche(d) {
  const q = qrcode(0, 'M'); q.addData(d.lien); q.make()
  const base = location.href.split('#')[0].replace(/[?].*$/, '').replace(/[^/]*$/, '')
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>40 Heures ${d.annee} – affiche</title><style>
@page{size:A4;margin:0}*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}html{background:#521a22}body{margin:0}
.a{width:210mm;height:296mm;background:#521a22;color:#fff;font-family:Georgia,'Times New Roman',serif;text-align:center;display:flex;flex-direction:column;align-items:center;padding:17mm 18mm 13mm}
.a img{width:25mm;height:25mm;border-radius:50%;background:#fff}.v{font-style:italic;font-size:16pt;color:#f0d29e;margin:7mm 0 2mm}
h1{font-size:67pt;line-height:1;margin:2mm 0 4mm;font-weight:700}.d{font-size:20pt;line-height:1.35;margin:0}.t{font-size:15pt;line-height:1.45;margin:6mm 0 7mm;max-width:155mm}
.q{background:#fff;border-radius:5mm;padding:5mm;width:74mm;height:74mm}.q svg{width:100%;height:100%;display:block}.i{font:700 17pt Arial,Helvetica,sans-serif;margin:6mm 0 1.5mm}.u{font:12pt Arial,Helvetica,sans-serif;color:#f0d29e;margin:0}
.p{margin-top:auto;font:11.5pt/1.5 Arial,Helvetica,sans-serif}</style></head><body><div class="a"><img src="${base}logo-128.png" alt="">
<p class="v">« Vous n'avez pas pu veiller une heure avec moi ? »</p><h1>40 Heures</h1>
<p class="d">du ${e(jour(d.debut))} à ${nomH(num(d.debut))}<br>au ${e(jour(d.fin))} à ${nomH(num(d.fin))}</p>
<p class="t">Le Saint Sacrement est exposé à l'église Saint-Louis, de jour comme de nuit. Nous cherchons deux adorateurs pour chaque heure.</p>
<div class="q">${q.createSvgTag({ cellSize: 4, margin: 0, scalable: true })}</div><p class="i">Choisissez votre heure</p><p class="u">${e(d.lien.replace(/^https:\/\//, '').replace(/\/$/, ''))}</p>
<p class="p">${e(d.porte)}<br>Sans internet : secrétariat, 03 88 36 08 42</p></div></body></html>`
}
