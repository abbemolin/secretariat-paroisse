import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronDown, ChevronLeft, ChevronRight, Loader2, Pencil, Plus, RotateCcw, Save, X } from 'lucide-react'
import { useApp } from '../App.jsx'
import { Chargement, Erreur, useNotif } from '../ui.jsx'
import { chargerCalendrier, jourCalendrier, titreFrancais } from '../liturgie/calendrier.js'
import { chargerNomsFrancais, details, joursDuMois, ligneMesse } from '../liturgie/ordo.js'
import { chargerRegles, CLASSES, COULEURS_NOMS, enregistrerRegles, REGLES_DEFAUT, SOLENNITES } from '../liturgie/reglesOrdo.js'
import { lireFichier } from '../liturgie/source.js'
import BoutonSombre from '../liturgie/BoutonSombre.jsx'
import '../liturgie/liturgie.css'

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.']
const deux = (n) => String(n).padStart(2, '0')
const dateFr = (iso) => {
  if (/^\d\d-\d\d$/.test(iso)) { const [m, d] = iso.split('-').map(Number); return `${d === 1 ? '1er' : d} ${MOIS[m - 1]}, chaque année` }
  const [y, m, d] = iso.split('-').map(Number); return `${JOURS[new Date(y, m - 1, d).getDay()]} ${d === 1 ? '1er' : d} ${MOIS[m - 1]} ${y}`
}
const quand = (iso) => new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const pareil = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/** Les douze prochains mois de l'ordo, calculés avec les règles en cours de saisie. */
function anneeAVenir(r) {
  const auj = new Date()
  const res = []
  for (let i = 0; i < 12; i++) {
    const d = new Date(auj.getFullYear(), auj.getMonth() + i, 1)
    res.push(...joursDuMois(d.getFullYear(), d.getMonth() + 1, r))
  }
  return res
}

function Choix({ valeur, options, onChange, actif }) {
  return (
    <div className="space-y-1.5">
      {options.map(([v, titre, texte]) => (
        <label key={v} className={`flex gap-2.5 rounded-lg px-2 py-1.5 ${actif ? 'cursor-pointer hover:bg-nuit-50/60' : ''} ${valeur === v ? 'bg-or-50/60' : ''}`}>
          <input type="radio" className="mt-1" checked={valeur === v} disabled={!actif} onChange={() => onChange(v)} />
          <span><span className="font-medium text-nuit">{titre}</span>{texte && <span className="block text-xs text-nuit-600">{texte}</span>}</span>
        </label>
      ))}
    </div>
  )
}

function Case({ valeur, onChange, actif, children }) {
  return (
    <label className={`flex items-start gap-2.5 px-2 py-1 ${actif ? 'cursor-pointer' : ''}`}>
      <input type="checkbox" className="mt-1" checked={!!valeur} disabled={!actif} onChange={(e) => onChange(e.target.checked)} />
      <span className="text-sm text-nuit">{children}</span>
    </label>
  )
}

/** Jours où la règle s'applique, d'ici un an (pour vérifier). */
function Jours({ jours, texte }) {
  const [ouvert, setOuvert] = useState(false)
  return (
    <div className="mt-3 border-t border-nuit-50 pt-2">
      <button className="flex items-center gap-1 text-sm font-medium text-nuit-700 hover:text-nuit" onClick={() => setOuvert(!ouvert)}>
        {ouvert ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}{texte} : {jours.length} jour{jours.length > 1 ? 's' : ''} d'ici un an
      </button>
      {ouvert && (
        <ul className="mt-1.5 space-y-0.5 text-[13px] text-nuit-600">
          {!jours.length && <li className="italic">Aucun.</li>}
          {jours.map(([iso, t]) => <li key={iso + t}><span className="inline-block w-36 tabular-nums text-nuit-700">{dateFr(iso)}</span>{t}</li>)}
        </ul>
      )}
    </div>
  )
}

/** Formulaire d'une correction : ce que le moteur calcule ce jour-là, et ce qu'on met à la place (vide = inchangé). */
function FormCorrection({ k, onAnnuler, onValider }) {
  const annuelle = /^\d\d-\d\d$/.test(k.date || '')
  const [c, setC] = useState(annuelle ? { ...k, date: `${new Date().getFullYear()}-${k.date}` } : k)
  const [chaqueAnnee, setChaqueAnnee] = useState(annuelle)
  const [calcul, setCalcul] = useState(null)
  const sansCorr = { ...REGLES_DEFAUT, corrections: [] }
  useEffect(() => {
    let annule = false
    setCalcul(null)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(c.date)) return
    const [y, m, d] = c.date.split('-').map(Number)
    const j = joursDuMois(y, m, sansCorr)[d - 1]
    details(c.date, sansCorr).then((x) => !annule && setCalcul({ j, x })).catch(() => !annule && setCalcul({ j, x: {} }))
    return () => { annule = true }
  }, [c.date])   // eslint-disable-line react-hooks/exhaustive-deps
  const maj = (k2, v) => setC((x) => ({ ...x, [k2]: v }))
  const oui = (v) => (v == null ? '' : v ? 'oui' : 'non')
  const deOui = (v) => (v === '' ? null : v === 'oui')
  return (
    <div className="mt-3 space-y-2 rounded-xl border border-or-200 bg-or-50/40 p-3">
      <div className="flex flex-wrap items-end gap-3">
        <div><label className="etiquette">Jour</label><input type="date" className="champ w-auto" value={c.date} onChange={(e) => maj('date', e.target.value)} /></div>
        <label className="flex items-center gap-2 pb-2 text-sm text-nuit"><input type="checkbox" checked={chaqueAnnee} onChange={(e) => setChaqueAnnee(e.target.checked)} />Chaque année à cette date</label>
      </div>
      {calcul && ((mo) => <p className="text-xs text-nuit-600">Calcul du moteur : <b>{mo?.titre_fr || calcul.j.fete}</b> · {mo?.classe || calcul.j.classe} · {mo?.couleur || calcul.j.couleur}{calcul.x?.messe ? ' — ' + ligneMesse(calcul.x.messe) : ''}</p>)(jourCalendrier(c.date)?._moteur)}
      <div><label className="etiquette">Fête (vide : inchangée)</label><input className="champ" value={c.fete || ''} onChange={(e) => maj('fete', e.target.value)} /></div>
      <div className="flex flex-wrap gap-2">
        <div><label className="etiquette">Classe</label><select className="champ" value={c.classe || ''} onChange={(e) => maj('classe', e.target.value)}><option value="">inchangée</option>{CLASSES.map((x) => <option key={x}>{x}</option>)}</select></div>
        <div><label className="etiquette">Couleur</label><select className="champ" value={c.couleur || ''} onChange={(e) => maj('couleur', e.target.value)}><option value="">inchangée</option>{COULEURS_NOMS.map((x) => <option key={x}>{x}</option>)}</select></div>
        <div><label className="etiquette">Gloria</label><select className="champ" value={oui(c.gloria)} onChange={(e) => maj('gloria', deOui(e.target.value))}><option value="">inchangé</option><option value="oui">oui</option><option value="non">non</option></select></div>
        <div><label className="etiquette">Credo</label><select className="champ" value={oui(c.credo)} onChange={(e) => maj('credo', deOui(e.target.value))}><option value="">inchangé</option><option value="oui">oui</option><option value="non">non</option></select></div>
      </div>
      <div><label className="etiquette">Préface (vide : inchangée)</label><input className="champ" value={c.preface || ''} placeholder="ex. de la Nativité" onChange={(e) => maj('preface', e.target.value)} /></div>
      <div><label className="etiquette">Note (affichée dans l'ordo)</label><input className="champ" value={c.note || ''} placeholder="ex. Saints Innocents, missel de 1962" onChange={(e) => maj('note', e.target.value)} /></div>
      <div className="flex justify-end gap-2">
        <button className="btn-clair" onClick={onAnnuler}>Annuler</button>
        <button className="btn-or" disabled={!/^\d{4}-\d{2}-\d{2}$/.test(c.date)} onClick={() => onValider(chaqueAnnee ? { ...c, date: c.date.slice(5) } : c)}>Valider</button>
      </div>
    </div>
  )
}

function Regle({ titre, children }) {
  return (
    <section className="carte p-4">
      <h2 className="mb-2 font-titre text-xl font-semibold text-nuit">{titre}</h2>
      {children}
    </section>
  )
}

/** Règles de l'ordo : ce que la paroisse ajoute au calcul du moteur. Lecture pour tous, modification par les prêtres. */
export default function OrdoRegles() {
  const { peut } = useApp()
  const notifier = useNotif()
  const nav = useNavigate()
  const [etat, setEtat] = useState(null)     // { regles, enService, historique }
  const [r, setR] = useState(null)
  const [erreur, setErreur] = useState(null)
  const [cal, setCal] = useState(false)
  const [occupe, setOccupe] = useState(false)
  const [autre, setAutre] = useState({ nom: '', jour: 1, mois: 1 })
  const [params, setParams] = useSearchParams()
  const [corr, setCorr] = useState(null)   // { k, avant } : correction en cours de saisie
  const [releve, setReleve] = useState(null)   // relevé automatique d'AppMesse (jours douteux)

  const charger = () => chargerRegles().then((x) => { setEtat(x); setR(x.regles); setErreur(null) }).catch(setErreur)
  useEffect(() => {
    charger(); Promise.all([chargerCalendrier(), chargerNomsFrancais()]).then(() => setCal(true))
    lireFichier('data/messe/releve.json').then(setReleve).catch(() => setReleve(null))
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  // « Corriger ce jour » depuis l'ordo
  useEffect(() => {
    const d = params.get('corriger')
    if (!r || !d) return
    const k = (r.corrections || []).find((x) => x.date === d) || (r.corrections || []).find((x) => x.date === d.slice(5))
    setCorr({ k: k || { date: d }, avant: k ? k.date : null })
    setParams({}, { replace: true })
    setTimeout(() => document.getElementById('corrections')?.scrollIntoView({ behavior: 'smooth' }), 100)
  }, [r, params])   // eslint-disable-line react-hooks/exhaustive-deps

  const annee = useMemo(() => (cal && r ? anneeAVenir(r) : []), [cal, r])
  if (erreur) return <Erreur erreur={erreur} reessayer={charger} />
  if (!etat || !r) return <Chargement />

  const actif = peut('liturgie') && etat.enService
  const maj = (k, v) => setR((x) => ({ ...x, [k]: v }))
  const change = !pareil(r, etat.regles)
  const avec = (re) => annee.flatMap((j) => j.choix.filter((c) => re.test(c.texte)).map((c) => [j.iso, `${c.texte} — ${j.fete}`]))

  async function enregistrer() {
    setOccupe(true)
    try { const x = await enregistrerRegles(r); setEtat((e) => ({ ...e, ...x })); setR(x.regles); notifier(x.depot ? `Règles enregistrées. ${x.depot}` : 'Règles de l’ordo enregistrées', /^Non publié/.test(x.depot) ? 'erreur' : undefined) }
    catch (e) { notifier(e.message, 'erreur') } finally { setOccupe(false) }
  }
  const ajouterAutre = () => {
    if (!autre.nom.trim()) return
    maj('autresSolennites', [...(r.autresSolennites || []), { nom: autre.nom.trim(), date: `${deux(autre.mois)}-${deux(autre.jour)}` }])
    setAutre({ nom: '', jour: 1, mois: 1 })
  }

  return (
    <div className="liturgie pb-24">
      <div className="mb-4 flex flex-wrap items-start gap-3">
        <button className="btn-icone" onClick={() => nav('/ordo')} aria-label="Retour à l'ordo"><ChevronLeft className="h-5 w-5" /></button>
        <div className="min-w-0 flex-1">
          <h1 className="text-3xl font-semibold text-nuit">Règles de l'ordo</h1>
          <p className="text-sm text-nuit-600">Le moteur du bréviaire calcule chaque jour selon les rubriques de 1960 et le calendrier propre. Ces règles de la paroisse s'appliquent ensuite, dans l'ordo et son PDF. Pour vérifier, chaque règle montre les jours où elle s'applique d'ici un an.</p>
        </div>
        <BoutonSombre />
      </div>

      {!etat.enService && (
        <div className="mb-4 rounded-xl bg-or-50 px-4 py-2.5 text-sm text-or-600">
          L'ordo applique déjà ces règles. Pour pouvoir les modifier ici, collez les nouveaux fichiers <b>Liturgie.gs</b> et <b>Code.gs</b> dans l'éditeur Apps Script, puis publiez une nouvelle version du déploiement.
        </div>
      )}
      {etat.enService && !peut('liturgie') && <p className="mb-4 text-sm text-nuit-600">Seuls les prêtres peuvent modifier ces règles.</p>}

      <div className="space-y-4">
        <Regle titre="Préfaces de 2020">
          <p className="mb-2 text-sm text-nuit-600">Le décret <i>Quo magis</i> (2020) a ajouté sept préfaces au missel de 1962. Le moteur les met d'office ; la règle choisit ce que l'ordo affiche.</p>
          <Choix actif={actif} valeur={r.prefaces2020} onChange={(v) => maj('prefaces2020', v)} options={[
            ['choix', 'Au choix', 'Préface de 1962, celle de 2020 entre parenthèses : « commune (ou de l’Avent) »'],
            ['defaut', 'Par défaut', 'Préface de 2020, celle de 1962 entre parenthèses : « de l’Avent (ou commune) »'],
            ['non', 'Missel de 1962 seul', 'Les préfaces de 2020 ne sont pas indiquées']]} />
          <table className="mt-3 w-full text-[13px] text-nuit-700">
            <thead><tr className="text-left text-xs text-nuit-600"><th className="py-1 font-medium">Préface de 2020</th><th className="font-medium">Jours</th><th className="font-medium">En 1962, à la place</th></tr></thead>
            <tbody className="divide-y divide-nuit-50">
              <tr><td className="py-1">de l'Avent</td><td>dimanches et jours de l'Avent sans préface propre</td><td>Trinité le dimanche, commune en semaine</td></tr>
              <tr><td className="py-1">du Saint-Sacrement</td><td>Fête-Dieu</td><td>de la Nativité</td></tr>
              <tr><td className="py-1">de la Dédicace</td><td>dédicaces</td><td>commune</td></tr>
              <tr><td className="py-1">des Anges</td><td>fêtes des Anges</td><td>commune</td></tr>
              <tr><td className="py-1">de saint Jean-Baptiste</td><td>Nativité de S. Jean-Baptiste</td><td>commune</td></tr>
              <tr><td className="py-1">des Martyrs</td><td>fêtes de martyrs</td><td>commune</td></tr>
              <tr><td className="py-1">des Saints et des Patrons</td><td>Toussaint, patrons</td><td>commune</td></tr>
            </tbody>
          </table>
        </Regle>

        <Regle titre="Commémoraisons">
          <Choix actif={actif} valeur={r.commemoraisons} onChange={(v) => maj('commemoraisons', v)} options={[
            ['careme', 'Seulement en Carême', 'Du mercredi des Cendres au Samedi saint (messe et Vêpres)'],
            ['toujours', 'Toute l’année', 'Comme le calcule le moteur'],
            ['jamais', 'Jamais', 'Aucune commémoraison dans l’ordo']]} />
          <Jours texte="Commémoraisons affichées" jours={annee.filter((j) => j.comm).map((j) => [j.iso, `${j.fete} — ${j.comm}`])} />
        </Regle>

        <Regle titre="Messe Rorate">
          <p className="mb-2 text-sm text-nuit-600">Messe votive de la Sainte Vierge au temps de l'Avent, proposée au choix à côté de la messe du jour (jamais les jours de 1re classe ni le dimanche).</p>
          <Choix actif={actif} valeur={r.rorate} onChange={(v) => maj('rorate', v)} options={[
            ['samedis', 'Les samedis de l’Avent'], ['feries', 'Tous les jours de semaine de l’Avent'], ['non', 'Jamais']]} />
          <Case actif={actif && r.rorate !== 'non'} valeur={r.rorateMemeFete} onChange={(v) => maj('rorateMemeFete', v)}>Même quand une fête tombe ce jour-là</Case>
          <Jours texte="Rorate proposée" jours={avec(/Rorate/)} />
        </Regle>

        <Regle titre="Messes votives du 1er vendredi et du 1er samedi">
          <p className="mb-2 text-sm text-nuit-600">Proposées au choix, jamais en Carême ni au temps de la Passion.</p>
          <Case actif={actif} valeur={r.votiveVendredi} onChange={(v) => maj('votiveVendredi', v)}>Sacré-Cœur, le 1er vendredi du mois</Case>
          <Case actif={actif} valeur={r.votiveSamedi} onChange={(v) => maj('votiveSamedi', v)}>Cœur immaculé de Marie, le 1er samedi du mois</Case>
          <div className="mt-2 flex flex-wrap items-center gap-2 px-2 text-sm text-nuit">
            <span>Permises les jours de</span>
            <select className="champ w-auto py-1" value={r.votiveClasse} disabled={!actif} onChange={(e) => maj('votiveClasse', Number(e.target.value))}>
              <option value={3}>3e et 4e classe</option><option value={4}>4e classe seulement</option>
            </select>
          </div>
          <Jours texte="Votives proposées" jours={avec(/votive du/)} />
        </Regle>

        <Regle titre="Solennités extérieures">
          <p className="mb-2 text-sm text-nuit-600">Proposées au choix le dimanche qui suit la fête, quand elle tombe en semaine (pas un dimanche de 1re classe).</p>
          {SOLENNITES.map((s) => (
            <Case key={s.cle} actif={actif} valeur={r.solennites.includes(s.cle)} onChange={(v) => maj('solennites', v ? [...r.solennites, s.cle] : r.solennites.filter((x) => x !== s.cle))}>{s.nom}</Case>
          ))}
          {(r.autresSolennites || []).map((s, i) => (
            <div key={i} className="flex items-center gap-2 px-2 py-1 text-sm text-nuit">
              <span className="flex-1">{s.nom} <span className="text-nuit-600">({Number(s.date.slice(3))} {MOIS[Number(s.date.slice(0, 2)) - 1]})</span></span>
              {actif && <button className="btn-icone" aria-label="Retirer" onClick={() => maj('autresSolennites', r.autresSolennites.filter((_, k) => k !== i))}><X className="h-4 w-4" /></button>}
            </div>
          ))}
          {actif && (
            <div className="mt-2 flex flex-wrap items-end gap-2 px-2">
              <div className="min-w-40 flex-1"><label className="etiquette">Autre fête à date fixe</label><input className="champ" value={autre.nom} placeholder="ex. Sainte Odile" onChange={(e) => setAutre({ ...autre, nom: e.target.value })} /></div>
              <div><label className="etiquette">Jour</label><select className="champ" value={autre.jour} onChange={(e) => setAutre({ ...autre, jour: +e.target.value })}>{Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select></div>
              <div><label className="etiquette">Mois</label><select className="champ" value={autre.mois} onChange={(e) => setAutre({ ...autre, mois: +e.target.value })}>{MOIS.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}</select></div>
              <button className="btn-clair" onClick={ajouterAutre} disabled={!autre.nom.trim()}><Plus className="h-4 w-4" />Ajouter</button>
            </div>
          )}
          <Jours texte="Solennités proposées" jours={avec(/Solennité extérieure/)} />
        </Regle>

        <Regle titre="Pénitence et fêtes d'obligation">
          <ul className="mb-2 list-disc space-y-0.5 pl-5 text-sm text-nuit-700">
            <li>Discipline actuelle en France : abstinence le vendredi, sauf les solennités du calendrier actuel (Noël, 1er janvier, octave de Pâques, S. Joseph, Annonciation, Sacré-Cœur, S. Jean-Baptiste, Ss. Pierre et Paul, Assomption, Toussaint, Immaculée Conception) ; jeûne et abstinence au mercredi des Cendres et au Vendredi saint.</li>
            <li>Fêtes d'obligation en France : Noël, Ascension, Assomption, Toussaint.</li>
            <li>Calendrier actuel en France : l'Épiphanie (dimanche entre le 2 et le 8 janvier) et le Saint-Sacrement (dimanche après la Trinité) sont célébrés le dimanche ; l'ordo l'indique.</li>
          </ul>
          <Case actif={actif} valeur={r.penitence1962} onChange={(v) => maj('penitence1962', v)}>Afficher aussi la discipline de 1962 (Carême, Quatre-Temps, vigiles, abstinence du vendredi sauf fête d'obligation)</Case>
        </Regle>

        {releve && (
          <Regle titre="Relevé automatique">
            <p className="mb-2 text-sm text-nuit-600">Chaque mois et après chaque calcul, AppMesse relit l'année à venir et signale les jours douteux ; les nouveaux sont notifiés aux prêtres. Les jours déjà corrigés ne sont plus signalés.</p>
            <ul className="divide-y divide-nuit-50">
              {!releve.jours?.length && <li className="py-1 text-sm italic text-nuit-600">Rien à signaler.</li>}
              {(releve.jours || []).map((j) => {
                const deja = (r.corrections || []).some((k) => k.date === j.date || k.date === j.date.slice(5))
                return (
                  <li key={j.date + j.probleme} className="flex flex-wrap items-start gap-x-2 py-1.5 text-sm">
                    <span className="w-full shrink-0 tabular-nums text-nuit-700 sm:w-40">{dateFr(j.date)}</span>
                    <span className="min-w-0 flex-1 text-nuit">{titreFrancais(j.fete)}<span className="block text-xs text-nuit-600">{j.probleme}{deja ? ' — correction saisie' : ''}</span></span>
                    {actif && !deja && <button className="btn-clair shrink-0 px-2 py-1 text-xs" onClick={() => { setCorr({ k: { date: j.date, note: j.probleme }, avant: null }); setTimeout(() => document.getElementById('corrections')?.scrollIntoView({ behavior: 'smooth' }), 50) }}>Corriger</button>}
                  </li>
                )
              })}
            </ul>
            <p className="mt-2 text-xs text-nuit-600/70">Relevé du {new Date(releve.calcule).toLocaleDateString('fr-FR')}, du {dateFr(releve.du)} au {dateFr(releve.au)}.</p>
          </Regle>
        )}

        <div id="corrections"><Regle titre="Corrections de jours">
          <p className="mb-2 text-sm text-nuit-600">Pour corriger un jour précis que le moteur calcule mal. Fête, classe et couleur corrigées s'appliquent partout (secrétariat, AppMesse, site, app des paroissiens) quelques minutes après l'enregistrement ; Gloria, Credo et préface, dans l'ordo. Les textes de la messe et de l'office restent ceux du moteur. Depuis l'ordo : toucher le jour, puis « Corriger ce jour ».</p>
          <ul className="divide-y divide-nuit-50">
            {!(r.corrections || []).length && <li className="py-1 text-sm italic text-nuit-600">Aucune correction.</li>}
            {[...(r.corrections || [])].sort((a, b) => (a.date.length - b.date.length) || a.date.localeCompare(b.date)).map((k) => (
              <li key={k.date} className="flex flex-wrap items-start gap-x-2 py-1.5 text-sm">
                <span className="w-full shrink-0 tabular-nums text-nuit-700 sm:w-40">{dateFr(k.date)}</span>
                <span className="min-w-0 flex-1 text-nuit">{[k.fete, k.classe, k.couleur, k.gloria != null && (k.gloria ? 'Gloria' : 'sans Gloria'), k.credo != null && (k.credo ? 'Credo' : 'sans Credo'), k.preface && 'préface ' + k.preface].filter(Boolean).join(' · ')}{k.note && <span className="block text-xs text-nuit-600">{k.note}</span>}</span>
                {actif && <button className="btn-icone" aria-label="Modifier" onClick={() => setCorr({ k: { ...k }, avant: k.date })}><Pencil className="h-4 w-4" /></button>}
                {actif && <button className="btn-icone" aria-label="Supprimer" onClick={() => maj('corrections', r.corrections.filter((x) => x.date !== k.date))}><X className="h-4 w-4" /></button>}
              </li>
            ))}
          </ul>
          {actif && !corr && <button className="btn-clair mt-2" onClick={() => setCorr({ k: { date: '' }, avant: null })}><Plus className="h-4 w-4" />Corriger un jour</button>}
          {actif && corr && <FormCorrection key={(corr.avant || 'nouveau') + (corr.k.date || '')} k={corr.k} onAnnuler={() => setCorr(null)} onValider={(k) => {
            const net = Object.fromEntries(Object.entries(k).filter(([, v]) => v !== '' && v != null))
            maj('corrections', [...(r.corrections || []).filter((x) => x.date !== corr.avant && x.date !== k.date), net])
            setCorr(null)
          }} />}
          {!actif && corr && <p className="mt-2 text-sm text-nuit-600">Les corrections pourront être saisies quand le serveur aura les nouveaux fichiers.</p>}
        </Regle></div>

        {etat.historique?.length > 0 && (
          <Regle titre="Dernières modifications">
            <ul className="space-y-0.5 text-sm text-nuit-600">{etat.historique.slice(0, 10).map((h, i) => <li key={i}>{quand(h.quand)} — {h.nom}</li>)}</ul>
          </Regle>
        )}
      </div>

      {actif && (change || !pareil(r, REGLES_DEFAUT)) && (
        <div className="sticky bottom-3 mt-4 flex justify-end gap-2">
          {!pareil(r, REGLES_DEFAUT) && <button className="btn-clair bg-white" disabled={occupe} onClick={() => setR({ ...REGLES_DEFAUT })}><RotateCcw className="h-4 w-4" />Règles par défaut</button>}
          {change && <button className="btn-clair bg-white" disabled={occupe} onClick={() => setR(etat.regles)}><X className="h-4 w-4" />Annuler</button>}
          {change && <button className="btn-or" disabled={occupe} onClick={enregistrer}>{occupe ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Enregistrer</button>}
        </div>
      )}
    </div>
  )
}
