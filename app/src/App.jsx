import { Suspense, createContext, lazy, useCallback, useContext, useEffect, useState } from 'react'
import { NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { BoutonRecherche } from './pages/RechercheGlobale.jsx'
import { CalendarClock, Hourglass, Globe, FileText, PanelTop, Images, Send, Recycle, Headphones, Menu as IconeMenu } from 'lucide-react'
import { Home, Mail, CalendarDays, FolderHeart, FolderOpen, Users, Settings, UserCircle, LogOut, Bell, CloudOff, RefreshCw, ScrollText, GraduationCap, HeartHandshake, Mountain, Flame, BookOpen, BookMarked, BarChart3, LifeBuoy, MoreHorizontal, X, Megaphone, CalendarRange, Newspaper, ChevronDown, Church, BookOpenText, Sun, Cross, BookHeart, Smartphone, Sparkles, ClipboardList, Contact, Music } from 'lucide-react'
import { api, ecrireToken, enCache, fournir, lireToken, quandSessionExpire, estDemo, suivreFile, suivreReseau, viderFile, fileAttente } from './api.js'
import { demarrerActualisation } from './actualisation.js'
import { derniereMiseAJour, preparerHorsLigne } from './horsligne.js'
import { Chargement, FournisseurNotif, ROLES, dateRelative, useNotif } from './ui.jsx'
import { FournisseurLecteur } from './lecteur.jsx'
import Connexion from './pages/Connexion.jsx'
import { peutVoir, peutModifier } from './acces.js'
import { definirTuileLiturgie, lireBarre } from './affichage.js'
import Accueil from './pages/Accueil.jsx'
import CharteConfidentialite from './CharteConfidentialite.jsx'

// Pages chargées à la demande (ouverture plus légère), puis toutes préchargées en arrière-plan une fois l'appli affichée
const PRECHARGES = []
const CHEMINS = {}   // début de chemin → chargement de la page (préchargée au survol des liens du menu)
const page = (f, ...chemins) => {
  // Une page déjà chargée s'affiche directement (sans passer par l'attente de Suspense)
  let Charge = null
  const charger = () => f().then((m) => { Charge = m.default; return m })
  PRECHARGES.push(charger); chemins.forEach((c) => { CHEMINS[c] = charger })
  const Paresseuse = lazy(charger)
  return function Page(props) { return Charge ? <Charge {...props} /> : <Paresseuse {...props} /> }
}
const Courrier = page(() => import('./pages/Courrier.jsx'), '/courrier')
const Contacts = page(() => import('./pages/Contacts.jsx'), '/contacts')
const Dossiers = page(() => import('./pages/Dossiers.jsx'), '/dossiers')
const Dossier = page(() => import('./pages/Dossier.jsx'))
const Agenda = page(() => import('./pages/Agenda.jsx'), '/agenda')
const Extraits = page(() => import('./pages/Extraits.jsx'), '/extraits')
const Formulaires = page(() => import('./pages/Formulaires.jsx'), '/formulaires')
const Catechisme = page(() => import('./pages/Catechisme.jsx'), '/catechisme')
const IntentionsAujourdhui = page(() => import('./pages/IntentionsAujourdhui.jsx'), '/intentions')
const Breviaire = page(() => import('./pages/Breviaire.jsx'), '/breviaire')
const Annonces = page(() => import('./pages/Annonces.jsx'), '/annonces')
const Compte = page(() => import('./pages/Compte.jsx'), '/compte')
const Documents = page(() => import('./pages/Documents.jsx'), '/documents')
const Utilisateurs = page(() => import('./pages/Utilisateurs.jsx'), '/utilisateurs')
const Reglages = page(() => import('./pages/Reglages.jsx'), '/reglages')
const CorUnum = page(() => import('./pages/CorUnum.jsx'), '/cor-unum')
const QuaranteHeures = page(() => import('./pages/QuaranteHeures.jsx'), '/40-heures')
const RendezVous = page(() => import('./pages/RendezVous.jsx'), '/rendez-vous')
const Retraites = page(() => import('./pages/Retraites.jsx'), '/retraites')
const Catechumenat = page(() => import('./pages/Catechumenat.jsx'), '/catechumenat')
const Aide = page(() => import('./pages/Aide.jsx'), '/aide')
const Registres = page(() => import('./pages/Registres.jsx'), '/registres')
const Statistiques = page(() => import('./pages/Statistiques.jsx'), '/statistiques')
const Semaine = page(() => import('./pages/Semaine.jsx'), '/semaine')
const FeuilleMesse = page(() => import('./pages/FeuilleMesse.jsx'), '/feuille-messe')
const Newsletter = page(() => import('./pages/Newsletter.jsx'), '/newsletter')
const MesseDuJour = page(() => import('./pages/MesseDuJour.jsx'), '/messe')
const Bible = page(() => import('./pages/Bible.jsx'), '/bible')
const CalendrierPropre = page(() => import('./pages/CalendrierPropre.jsx'), '/calendrier-propre')
const Ordo = page(() => import('./pages/Ordo.jsx'), '/ordo')
const OrdoRegles = page(() => import('./pages/OrdoRegles.jsx'), '/ordo/regles')
const IntentionsCalendrier = page(() => import('./pages/IntentionsCalendrier.jsx'), '/intentions/calendrier')
const IntentionsGerer = page(() => import('./pages/IntentionsGerer.jsx'), '/intentions/gerer')
const Paroissiens = page(() => import('./pages/Paroissiens.jsx'), '/paroissiens')
const Propositions = page(() => import('./pages/Propositions.jsx'), '/propositions')
const Livret = page(() => import('./pages/Livret.jsx'), '/partitions')
const SiteTuile = page(() => import('./site/SiteTuile.jsx'), '/site')
let prechargees = false
function prechargerPages() {
  if (prechargees) return
  prechargees = true
  // une page à la fois, quand le téléphone n'a rien d'autre à faire
  const libre = window.requestIdleCallback || ((f) => setTimeout(f, 200))
  const suite = () => { const f = PRECHARGES.shift(); if (f) f().catch(() => {}).finally(() => libre(suite, { timeout: 4000 })) }
  setTimeout(() => libre(suite, { timeout: 4000 }), 1500)
}
/** Survol d'un lien : la page est chargée tout de suite (si elle ne l'est pas déjà). */
export function prechargerChemin(to) { const f = CHEMINS[String(to).split('?')[0]]; if (f) f().catch(() => {}) }

const CtxApp = createContext(null)
export const useApp = () => useContext(CtxApp)
export const useAuth = useApp

// Menu regroupé (Sacrements, Catéchèse, Paroissiens, Gestion), groupes repliables ; sur téléphone : 4 entrées principales + « Plus »
const MENU = [
  { to: '/', label: 'Accueil', icone: Home, bas: true },
  { to: '/courrier', label: 'Courrier', icone: Mail, droit: 'mail', bas: true },
  { to: '/contacts', label: 'Contacts', icone: Contact, droit: 'contacts' },
  { to: '/agenda', label: 'Agenda', icone: CalendarDays, droit: 'agenda', bas: true },
  { groupe: 'Sacrements', items: [
    { to: '/dossiers', label: 'Dossiers', icone: FolderHeart, droit: 'dossiers', bas: true },
    { to: '/formulaires', label: 'Formulaires', icone: ClipboardList, droit: 'dossiers' },
    { to: '/rendez-vous', label: 'Rendez-vous', icone: CalendarClock, droit: 'dossiers:premiere_communion' },
    { to: '/extraits', label: 'Extraits de baptême', icone: ScrollText, droit: 'extraits' },
    { to: '/registres', label: 'Registres', icone: BookMarked, droit: 'registres' }
  ] },
  { groupe: 'Catéchèse', items: [
    { to: '/catechisme', label: 'Catéchisme', icone: GraduationCap, droit: 'catechisme' },
    { to: '/catechumenat', label: 'Catéchuménat', icone: BookOpen, droit: 'catechumenat' },
    { to: '/dossiers?type=confirmand', label: 'Confirmands', icone: Flame, droit: 'dossiers:confirmand' },
    { to: '/retraites', label: 'Retraites', icone: Mountain, droit: 'retraites' }
  ] },
  { groupe: 'Paroissiens', items: [
    { to: '/paroissiens', label: 'App des paroissiens', icone: Smartphone, droit: 'paroissiens' },
    { to: '/cor-unum', label: 'Cor Unum', icone: HeartHandshake, droit: 'cor_unum' },
    { to: '/40-heures', label: '40 Heures', icone: Hourglass, droit: 'quarante' },
    { to: '/propositions', label: 'Propositions', icone: Sparkles, droit: 'propositions' }
  ] },
  { groupe: 'Gestion', secondaire: true, items: [
    { to: '/documents', label: 'Documents', icone: FolderOpen, droit: 'documents' },
    { to: '/statistiques', label: 'Statistiques', icone: BarChart3, droit: 'statistiques' },
    { to: '/utilisateurs', label: 'Utilisateurs', icone: Users, droit: 'utilisateurs' },
    { to: '/reglages', label: 'Réglages', icone: Settings, droit: 'reglages' },
    { to: '/aide', label: 'Aide', icone: LifeBuoy }
  ] }
]
const aplatir = (m) => m.flatMap((x) => (x.items ? x.items : [x]))
const COURTS_TUILES = { intentions: 'Intentions', annonces: 'Annonces', liturgie: 'Liturgie', site: 'Site' }
/** Rubriques qu'on peut mettre dans la barre du bas (téléphone) : celles du menu, puis les autres espaces. */
export function rubriquesBarre(peut) {
  const menu = aplatir(MENU).filter((m) => m.to !== '/' && peut(m.droit))
  const tuiles = TUILES.filter((x) => x.cle !== 'secretariat' && (peut(x.droit) || x.sansDroit)).map((x) => ({ to: peut(x.droit) ? x.chemin : x.sansDroit.chemin, label: COURTS_TUILES[x.cle] || x.titre, icone: x.icone }))
  return [...menu, ...tuiles]
}
/** Les 3 rubriques de la barre du bas : le choix de l'appareil s'il est valable, sinon Courrier, Agenda, Dossiers. */
export function barreChoisie(peut, choix) {
  const possibles = rubriquesBarre(peut)
  const voulues = (choix || []).map((to) => possibles.find((m) => m.to === to)).filter(Boolean)
  return (voulues.length ? voulues : possibles.filter((m) => m.bas)).slice(0, 3)
}

// ─── Tuiles : après la connexion, choix de l'espace (une seule tuile active → entrée directe) ───
const TUILES = [
  { cle: 'secretariat', titre: 'Secrétariat', texte: 'Courrier, agenda, dossiers, catéchèse', icone: Mail, chemin: '/' },
  { cle: 'intentions', titre: 'Intentions de messe', texte: 'Aujourd\'hui, calendrier, gestion des intentions', icone: Church, chemin: '/intentions', droit: 'intentions' },
  { cle: 'annonces', titre: 'Annonces et newsletter', texte: 'Annonces, feuille de semaine, newsletter', icone: Megaphone, chemin: '/annonces', droit: 'annonces' },
  // Liturgie : ouverte à toute l'équipe pour « Partitions » (messe et Vêpres) ; le reste demande le droit « liturgie »
  { cle: 'liturgie', titre: 'Liturgie', texte: 'Bréviaire, messe du jour, partitions, ordo, Bible', icone: BookOpenText, chemin: '/breviaire', droit: 'liturgie',
    sansDroit: { texte: 'Partitions de la messe et des Vêpres', chemin: '/partitions' } },
  { cle: 'site', titre: 'Site', texte: 'Pages, actualités, accueil, menu de croix-glorieuse.org', icone: Globe, chemin: '/site', droit: 'site' }
]
const MENU_SITE = [
  { to: '/site', label: 'Pages', icone: FileText, bas: true, exact: true },
  { to: '/site/articles', label: 'Actualités', icone: Newspaper, bas: true },
  { to: '/site/accueil', label: 'Accueil du site', court: 'Accueil', icone: PanelTop, bas: true },
  { to: '/site/menu', label: 'Menu', icone: IconeMenu },
  { to: '/site/photos', label: 'Photos', icone: Images },
  { to: '/site/sons', label: 'Sons (podcasts, contes)', court: 'Sons', icone: Headphones },
  { to: '/site/blocs', label: 'Blocs réutilisables', icone: Recycle },
  { to: '/site/publier', label: 'Publier', icone: Send, bas: true },
  { to: '/site/reglages', label: 'Réglages du site', icone: Settings }
]
const MENU_ANNONCES = [
  { to: '/annonces', label: 'Annonces', icone: Megaphone, bas: true },
  { to: '/semaine', label: 'Feuille de semaine', icone: CalendarRange, bas: true },
  { to: '/feuille-messe', label: 'Feuille de messe', icone: ScrollText, bas: true },
  { to: '/newsletter', label: 'Newsletter', icone: Newspaper, bas: true }
]
const MENU_INTENTIONS = [
  { to: '/intentions', label: 'Aujourd\'hui', icone: Home, bas: true, exact: true },
  { to: '/intentions/calendrier', label: 'Calendrier', icone: CalendarDays, bas: true },
  { to: '/intentions/gerer', label: 'Gérer', icone: Church, bas: true }
]
const MENU_LITURGIE = [
  { to: '/breviaire', label: 'Bréviaire', icone: Sun, bas: true },
  { to: '/messe', label: 'Messe du jour', icone: Cross, bas: true },
  { to: '/partitions', label: 'Partitions (messe, Vêpres)', court: 'Partitions', icone: Music, tous: true },
  { to: '/ordo', label: 'Ordo', icone: ScrollText, bas: true },
  { to: '/bible', label: 'Bible', icone: BookHeart, bas: true },
  { to: '/calendrier-propre', label: 'Calendrier propre', icone: CalendarRange }
]
const tuileDuChemin = (chemin) => {
  const p = chemin.split('/')[1]
  if (['annonces', 'semaine', 'newsletter', 'feuille-messe'].includes(p)) return 'annonces'
  if (['breviaire', 'messe', 'ordo', 'bible', 'calendrier-propre', 'partitions'].includes(p)) return 'liturgie'
  if (p === 'intentions') return 'intentions'
  if (p === 'site') return 'site'
  return 'secretariat'
}
const NOM_TUILE = { annonces: 'Annonces et newsletter', liturgie: 'Liturgie', intentions: 'Intentions de messe', site: 'Site croix-glorieuse.org' }

/** Accueil : les autres espaces de l'appli, en rangée compacte (sous « Ma journée »). */
export function Espaces() {
  const { peut } = useApp()
  const nav = useNavigate()
  const autres = TUILES.filter((t) => t.cle !== 'secretariat' && !t.bientot && (peut(t.droit) || t.sansDroit))
    .map((t) => (peut(t.droit) || !t.sansDroit ? t : { ...t, ...t.sansDroit }))
  if (!autres.length) return null
  return (
    <nav aria-label="Espaces" className="grid gap-3 sm:grid-cols-3">
      {autres.map((t) => {
        const I = t.icone
        return (
          <button key={t.cle} onClick={() => nav(t.chemin)} className="carte flex items-center gap-3 p-3 text-left transition hover:-translate-y-0.5 hover:border-or hover:shadow-md">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-or-50 text-or-600"><I className="h-5 w-5" /></span>
            <span className="min-w-0"><span className="block font-titre text-lg font-semibold leading-tight text-nuit">{t.titre}</span><span className="block truncate text-xs text-nuit-600">{t.texte}</span></span>
          </button>
        )
      })}
    </nav>
  )
}

/** Lien de menu : tient compte de « ?type=… » (Confirmands est une vue de Dossiers). */
function LienMenu({ to, label, court, icone: I, mobile, onClick, exact }) {
  const loc = useLocation()
  const [chemin, requete] = to.split('?')
  const typeLien = new URLSearchParams(requete || '').get('type')
  const typeActuel = new URLSearchParams(loc.search).get('type')
  const actif = chemin === '/' || exact ? loc.pathname === chemin : (loc.pathname === chemin || loc.pathname.startsWith(chemin + '/')) && (typeLien ? typeActuel === typeLien : !(chemin === '/dossiers' && typeActuel === 'confirmand'))
  if (mobile) return <NavLink to={to} onClick={onClick} onTouchStart={() => prechargerChemin(to)} className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-xs ${actif ? 'text-or-600' : 'text-nuit-600/80'}`}><I className="h-5 w-5" />{court || label}</NavLink>
  return (
    <NavLink to={to} onClick={onClick} onPointerEnter={() => prechargerChemin(to)} aria-current={actif ? 'page' : undefined} className={`flex items-center gap-3 rounded-lg px-3 py-1.5 text-sm transition ${actif ? 'bg-white/10 text-white' : 'text-white/75 hover:bg-white/5 hover:text-white'}`}>
      <I className="h-4 w-4" />{label}
    </NavLink>
  )
}

/** Groupe du menu latéral, repliable (retenu sur l'appareil) ; toujours ouvert s'il contient la page affichée. */
function GroupeMenu({ groupe }) {
  const loc = useLocation()
  const cle = 'menu.replie.' + (groupe.groupe || 'autres')
  const [replie, setReplie] = useState(() => { try { return localStorage.getItem(cle) === '1' } catch { return false } })
  const actif = groupe.items.some((x) => { const c = x.to.split('?')[0]; return loc.pathname === c || loc.pathname.startsWith(c + '/') })
  const ouvert = !replie || actif
  const basculer = () => { const v = !replie; setReplie(v); try { localStorage.setItem(cle, v ? '1' : '0') } catch { /* ignore */ } }
  return (
    <div className={groupe.secondaire ? 'mt-1 border-t border-white/10 pt-1.5' : 'pt-1.5'}>
      {groupe.groupe && (
        <button onClick={basculer} aria-expanded={ouvert} className="flex w-full items-center justify-between rounded px-3 py-1 text-xs font-semibold uppercase tracking-wider text-white/55 hover:text-white/80">
          {groupe.groupe}<ChevronDown className={`h-3.5 w-3.5 transition ${ouvert ? '' : '-rotate-90'}`} />
        </button>
      )}
      {ouvert && groupe.items.map((x) => <LienMenu key={x.to} {...x} />)}
    </div>
  )
}

/** Sur téléphone : toutes les rubriques, regroupées. */
function MenuPlus({ menu, bas = [], onFermer }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end bg-nuit-800/40" onClick={onFermer}>
      <div className="carte w-full rounded-b-none p-4 safe-bottom" onClick={(e) => e.stopPropagation()}>
        <div className="mb-2 flex items-center justify-between"><span className="font-titre text-xl font-semibold">Toutes les rubriques</span><button aria-label="Fermer" title="Fermer" className="btn-icone" onClick={onFermer}><X className="h-5 w-5" /></button></div>
        {menu.map((m, i) => m.items ? (
          <div key={i} className="mt-2">
            <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-or-600">{m.groupe || 'Paramètres et aide'}</div>
            <div className="grid grid-cols-3 gap-2">{m.items.map((x) => <TuileMenu key={x.to} {...x} onClick={onFermer} />)}</div>
          </div>
        ) : null)}
        <div className="mb-1 mt-3 text-xs font-semibold uppercase tracking-wide text-or-600">Autres</div>
        <div className="grid grid-cols-3 gap-2">{menu.filter((m) => !m.items && !bas.some((b) => b.to === m.to)).map((x) => <TuileMenu key={x.to} {...x} onClick={onFermer} />)}<TuileMenu to="/compte" label="Mon compte" icone={UserCircle} onClick={onFermer} /></div>
      </div>
    </div>
  )
}
function TuileMenu({ to, label, icone: I, onClick }) {
  return <NavLink to={to} onClick={onClick} className="flex flex-col items-center gap-1 rounded-xl border border-nuit-100 p-3 text-center text-xs text-nuit-700 hover:bg-nuit-50"><I className="h-5 w-5 text-or" />{label}</NavLink>
}

/** Ouverture en un seul aller-retour : session, et ce que la première page affichera (accueil ou « Ma journée »). */
async function demarrer() {
  const h = location.hash.replace(/^#/, '').split('?')[0] || '/'
  const accueil = h === '/' || h === '/tuiles'
  try {
    const r = await api('app.demarrage', { accueil, journee: accueil })
    fournir('app.init', {}, r.init)
    if (r.accueil) fournir('accueil.resume', {}, r.accueil)
    if (r.journee) fournir('journee.resume', {}, r.journee)
    return r.init
  } catch (e) {
    if (e.code === 'ACTION_INCONNUE') return api('app.init')   // serveur pas encore mis à jour
    throw e
  }
}

export default function App() {
  const [donnees, setDonnees] = useState(null)
  const [pret, setPret] = useState(false)

  const charger = useCallback(async () => {
    try { setDonnees({ ...(await demarrer()), horsLigne: false }) } catch (e) {
      // Sans connexion : on démarre avec la dernière session connue (bréviaire, Bible… restent utilisables)
      const copie = e.code === 'RESEAU' && enCache('app.init')
      if (copie) { setDonnees({ ...copie, horsLigne: true }); return }
      if (e.code !== 'RESEAU') ecrireToken(null)
      setDonnees(null)
    }
  }, [])

  useEffect(() => {
    quandSessionExpire(() => setDonnees(null))
    if (!lireToken() && !estDemo()) { setPret(true); window.finDemarrage?.(); return }
    // Ouverture instantanée : la dernière session connue s'affiche tout de suite, le serveur la met à jour juste après
    const copie = !estDemo() && enCache('app.init')
    if (copie) {
      setDonnees({ ...copie, horsLigne: false }); setPret(true); window.finDemarrage?.()
      api('app.init').then((d) => setDonnees({ ...d, horsLigne: false })).catch((e) => {
        if (e.code === 'RESEAU') setDonnees((x) => (x ? { ...x, horsLigne: true } : x))
        else if (e.code === 'SESSION') setDonnees(null)
      })
      return
    }
    charger().finally(() => { setPret(true); window.finDemarrage?.() })
  }, [charger])
  // Actualisation automatique des pages (toutes les minutes, retour sur l'onglet) et mise à jour automatique de l'appli
  useEffect(() => { if (donnees) demarrerActualisation({ attente: () => fileAttente().length, demo: estDemo() }) }, [donnees])
  // Retour de la connexion : session et données rafraîchies (le serveur est réessayé chaque minute tant qu'on est hors ligne)
  useEffect(() => {
    let avant = false, t = null
    const fin = suivreReseau((hors) => {
      if (avant && !hors) charger()
      avant = hors
      clearInterval(t)
      if (hors) t = setInterval(() => api('app.init').then((d) => setDonnees((x) => ({ ...x, ...d }))).catch(() => {}), 60000)
    })
    window.addEventListener('online', charger)
    return () => { fin(); clearInterval(t); window.removeEventListener('online', charger) }
  }, [charger])
  // Préparation hors connexion, en arrière-plan (au plus toutes les 30 minutes)
  const uid = donnees?.utilisateur?.id
  useEffect(() => {
    if (!uid) return
    const f = () => preparerHorsLigne((d) => peutVoir(donnees.utilisateur, d))
    const t = setTimeout(f, 4000)   // après l'affichage de la première page
    const i = setInterval(f, 5 * 60000)
    window.addEventListener('online', f)
    return () => { clearTimeout(t); clearInterval(i); window.removeEventListener('online', f) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid])

  // Une fois l'appli affichée : toutes les pages préchargées en arrière-plan
  useEffect(() => { if (pret && donnees) prechargerPages() }, [pret, donnees])

  if (!pret) return <Chargement texte="Chargement…" />

  const valeur = donnees && {
    ...donnees,
    peut: (d) => peutVoir(donnees.utilisateur, d),
    ecrit: (zone, sorte) => peutModifier(donnees.utilisateur, zone, sorte),
    nomUtilisateur: (id) => donnees.utilisateurs.find((u) => u.id === id)?.nom || '',
    recharger: charger,
    majDonnees: (patch) => setDonnees((d) => ({ ...d, ...patch })),
    deconnecter: async () => { try { await api('auth.logout') } catch { /* ignore */ } ecrireToken(null); setDonnees(null) }
  }

  return (
    <FournisseurNotif>
      {!donnees ? <Connexion onConnexion={async ({ token }) => { ecrireToken(token); await charger() }} /> : (
        <CtxApp.Provider value={valeur}><Cadre />{donnees.charte?.a_accepter && !estDemo() && <CharteConfidentialite charte={donnees.charte} onAcceptee={(charte) => setDonnees((d) => ({ ...d, charte }))} onDeconnecter={valeur.deconnecter} />}</CtxApp.Provider>
      )}
    </FournisseurNotif>
  )
}

/** Hors connexion : petit nuage barré dans l'en-tête (avec le nombre de modifications en attente) ; un appui donne le détail. */
function PastilleReseau({ haut }) {
  const [hors, setHors] = useState(false)
  const [attente, setAttente] = useState(0)
  const [ouvert, setOuvert] = useState(false)
  useEffect(() => { const a = suivreReseau(setHors), b = suivreFile(setAttente); return () => { a(); b() } }, [])
  if (!hors && !attente) return null
  const le = derniereMiseAJour()
  return (
    <div className="relative">
      <button onClick={() => setOuvert(!ouvert)} className="relative rounded-lg p-2 text-current opacity-80 hover:bg-white/10" aria-label="Hors connexion" title={hors ? 'Hors connexion' : 'Modifications en attente d\'envoi'}>
        {hors ? <CloudOff className="h-5 w-5" /> : <RefreshCw className="h-5 w-5" />}
        {attente > 0 && <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-white px-1 text-[10px] font-bold text-nuit">{attente}</span>}
      </button>
      {ouvert && <>
        <div className="fixed inset-0 z-40" onClick={() => setOuvert(false)} />
        <div className={`carte absolute z-50 w-72 p-3 text-left text-sm text-nuit-700 shadow-lg ${haut ? 'bottom-11 left-0' : 'right-0 top-11'}`}>
          <div className="font-semibold text-nuit">{hors ? 'Hors connexion' : 'Connexion retrouvée'}</div>
          {hors && <p className="mt-1 text-xs leading-relaxed">L'appli fonctionne avec ce qui est gardé sur l'appareil{le ? ', à jour du ' + new Date(le).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}.</p>}
          {attente > 0 && <p className="mt-1 text-xs leading-relaxed">{attente > 1 ? `${attente} modifications gardées` : '1 modification gardée'} sur l'appareil : {attente > 1 ? 'elles partiront' : 'elle partira'} toute seule au retour du réseau.</p>}
          {attente > 0 && <button className="btn-clair mt-2 w-full py-1.5 text-xs" onClick={() => viderFile()}><RefreshCw className="h-3.5 w-3.5" />Envoyer maintenant</button>}
        </div>
      </>}
    </div>
  )
}

function Cloche() {
  const { nonLues, majDonnees } = useApp()
  const [ouvert, setOuvert] = useState(false)
  const [liste, setListe] = useState(null)
  const nav = useNavigate()
  // « Ma journée » : ouvrir la cloche depuis « À traiter »
  useEffect(() => {
    const f = async () => { setOuvert(true); setListe(await api('notifications.liste', { limite: 20 }).catch(() => [])) }
    window.addEventListener('ouvrir-cloche', f); return () => window.removeEventListener('ouvrir-cloche', f)
  }, [])
  useEffect(() => {
    const t = setInterval(() => api('notifications.liste', { nonLues: true, limite: 50 }).then((l) => majDonnees({ nonLues: l.length })).catch(() => {}), 120000)
    return () => clearInterval(t)
  }, [majDonnees])
  async function ouvrir() {
    setOuvert(!ouvert)
    if (!ouvert) setListe(await api('notifications.liste', { limite: 20 }).catch(() => []))
  }
  async function aller(n) {
    setOuvert(false)
    if (!n.lu) { api('notifications.lues', { ids: [n.id] }).catch(() => {}); majDonnees({ nonLues: Math.max(0, nonLues - 1) }) }
    if (n.lien) nav(n.lien.replace(/^#/, ''))
  }
  return (
    <div className="relative">
      <button onClick={ouvrir} className="relative rounded-lg p-2 text-current hover:bg-white/10" aria-label="Notifications">
        <Bell className="h-5 w-5" />
        {nonLues > 0 && <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-or px-1 text-[10px] font-bold text-white">{nonLues}</span>}
      </button>
      {ouvert && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOuvert(false)} />
          <div className="carte absolute right-0 z-50 mt-2 w-80 max-w-[90vw] overflow-hidden text-nuit-800">
            <div className="flex items-center justify-between border-b border-nuit-50 px-4 py-2.5">
              <span className="font-titre text-lg font-semibold">Notifications</span>
              {nonLues > 0 && <button className="text-xs text-or-600 hover:underline" onClick={() => { api('notifications.lues', {}); majDonnees({ nonLues: 0 }); setListe((l) => l?.map((n) => ({ ...n, lu: true }))) }}>Tout marquer lu</button>}
            </div>
            <div className="max-h-96 overflow-y-auto">
              {!liste ? <Chargement /> : !liste.length ? <p className="p-4 text-sm text-nuit-600/70">Aucune notification.</p> : liste.map((n) => (
                <button key={n.id} onClick={() => aller(n)} className={`block w-full border-b border-nuit-50 px-4 py-2.5 text-left text-sm hover:bg-nuit-50/60 ${n.lu ? 'opacity-60' : ''}`}>
                  <div className="flex items-start gap-2">{!n.lu && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-or" />}
                    <div className="min-w-0 flex-1"><div className="font-medium">{n.titre}</div><div className="truncate text-xs text-nuit-600/70">{n.texte}</div></div>
                    <span className="shrink-0 text-xs text-nuit-600/75">{dateRelative(n.date)}</span></div>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

/** Nouvelle version de l'appli prête : proposer de recharger tout de suite. */
function BandeauVersion() {
  const [prete, setPrete] = useState(false)
  useEffect(() => { const f = () => setPrete(true); window.addEventListener('nouvelle-version', f); return () => window.removeEventListener('nouvelle-version', f) }, [])
  if (!prete) return null
  return (
    <div className="flex items-center justify-center gap-3 bg-nuit-800 px-4 py-1.5 text-xs text-white" role="status">
      Une nouvelle version de l'appli est prête.
      <button className="rounded bg-or px-2 py-0.5 font-semibold hover:bg-or-600" onClick={() => location.reload()}>Mettre à jour</button>
    </div>
  )
}

function Cadre() {
  const { utilisateur, peut, ecrit, deconnecter } = useApp()
  const loc = useLocation()
  const [plus, setPlus] = useState(false)
  const notifier = useNotif()
  const nav = useNavigate()
  const zonePage = { courrier: 'courrier', contacts: 'contacts', agenda: 'agenda', extraits: 'extraits', registres: 'registres', catechisme: 'catechisme', catechumenat: 'catechumenat', 'cor-unum': 'cor_unum', retraites: 'retraites', documents: 'documents', annonces: 'annonces', semaine: 'annonces', newsletter: 'annonces', breviaire: 'liturgie', messe: 'liturgie', bible: 'liturgie', ordo: 'liturgie', 'calendrier-propre': 'liturgie', intentions: 'intentions', paroissiens: 'paroissiens', propositions: 'propositions' }[loc.pathname.split('/')[1]]
  const tuile = tuileDuChemin(loc.pathname)
  // Mode sombre propre à la tuile « Liturgie »
  useEffect(() => { definirTuileLiturgie(tuile === 'liturgie') }, [tuile])
  useEffect(() => () => definirTuileLiturgie(false), [])
  const lectureSeule = (zonePage && !ecrit(zonePage)) || (loc.pathname === '/dossiers' && !ecrit('dossiers'))
  useEffect(() => {
    const fin = suivreFile(() => {})
    const refus = (e) => notifier('Une modification gardée hors connexion a été refusée par le serveur : ' + e.detail, 'erreur')
    window.addEventListener('file-erreur', refus)
    viderFile()
    return () => { fin(); window.removeEventListener('file-erreur', refus) }
  }, [notifier])
  const menu = tuile === 'site' ? MENU_SITE : tuile === 'annonces' ? MENU_ANNONCES : tuile === 'liturgie' ? MENU_LITURGIE.filter((m) => m.tous || peut('liturgie')).map((m) => (peut('liturgie') ? m : { ...m, bas: true })) : tuile === 'intentions' ? MENU_INTENTIONS : MENU.map((m) => (m.items ? { ...m, items: m.items.filter((x) => peut(x.droit)) } : m)).filter((m) => (m.items ? m.items.length : peut(m.droit)))
  const [choixBarre, setChoixBarre] = useState(lireBarre)
  useEffect(() => { const maj = () => setChoixBarre(lireBarre()); window.addEventListener('barre-bas', maj); return () => window.removeEventListener('barre-bas', maj) }, [])
  // Secrétariat : « Accueil » puis 3 rubriques choisies dans Mon compte ; dans une tuile, le menu de la tuile
  const bas = NOM_TUILE[tuile] ? aplatir(menu).filter((m) => m.bas) : [MENU[0], ...barreChoisie(peut, choixBarre)]
  const pleinEcran = /^\/site\/(page|article|bloc)\/|^\/site\/accueil/.test(loc.pathname)   // éditeur du site : toute la largeur
  if (loc.pathname === '/tuiles') return <Navigate to="/" replace />   // ancien écran des tuiles : fusionné avec l'accueil
  return (
    <FournisseurLecteur>
    <div className="flex h-full">
      <aside className="hidden w-60 shrink-0 flex-col bg-nuit text-white lg:flex">
        <div className="flex items-center gap-3 px-5 py-6">
          <img src="./logo-128.png" alt="" className="h-12 w-12 rounded-full" />
          <div className="leading-tight"><div className="font-titre text-lg font-semibold">La Croix glorieuse</div><div className="text-xs text-white/60">{NOM_TUILE[tuile] || 'Secrétariat paroissial'}</div></div>
        </div>
        {NOM_TUILE[tuile] && <NavLink to="/" className="mx-3 mb-2 flex items-center gap-3 rounded-lg border border-white/15 px-3 py-2 text-sm text-white/80 hover:bg-white/5 hover:text-white"><Home className="h-4 w-4" />Accueil</NavLink>}
        <BoutonRecherche />
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-2" aria-label="Menu principal">
          {menu.map((m, i) => m.items ? <GroupeMenu key={m.groupe || i} groupe={m} /> : <LienMenu key={m.to} {...m} />)}
        </nav>
        <div className="border-t border-white/10 p-3">
          <div className="flex items-center gap-1">
            <NavLink to="/compte" className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-3 py-2 text-sm text-white/80 hover:bg-white/5">
              <UserCircle className="h-5 w-5 shrink-0 text-or" />
              <div className="min-w-0 leading-tight"><div className="line-clamp-2 break-words" title={utilisateur.nom}>{utilisateur.nom}</div><div className="text-xs text-white/50">{ROLES[utilisateur.role]}</div></div>
            </NavLink>
            <PastilleReseau haut />
            <Cloche />
          </div>
          <button onClick={deconnecter} className="mt-1 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-white/60 hover:bg-white/5 hover:text-white"><LogOut className="h-4 w-4" />Se déconnecter</button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between bg-nuit px-4 py-2.5 text-white lg:hidden" style={{ paddingTop: 'max(0.6rem, env(safe-area-inset-top))' }}>
          <div className="flex min-w-0 items-center gap-2"><img src="./logo-128.png" alt="" className="h-8 w-8 rounded-full" /><span className="truncate font-titre text-lg font-semibold">{NOM_TUILE[tuile] || 'La Croix glorieuse'}</span></div>
          <div className="flex items-center">{NOM_TUILE[tuile] && <NavLink to="/" className="rounded-lg p-2 hover:bg-white/10" aria-label="Accueil" title="Accueil"><Home className="h-5 w-5" /></NavLink>}<PastilleReseau /><BoutonRecherche mobile /><Cloche /><NavLink to="/compte" aria-label="Mon compte" title="Mon compte" className="rounded-lg p-2 hover:bg-white/10"><UserCircle className="h-6 w-6" /></NavLink></div>
        </header>
        <BandeauVersion />
        {lectureSeule && <div className="bg-nuit-50 px-4 py-1.5 text-center text-xs text-nuit-600">Lecture seule : vous pouvez consulter cette page, mais pas la modifier.</div>}
        {estDemo() && <div className="bg-or-100 px-4 py-1.5 text-center text-xs text-or-600">{({ secretaire: 'Aperçu : vous voyez l\'appli comme une secrétaire. ', cure: 'Aperçu : vous voyez l\'appli comme un prêtre. ', diacre: 'Aperçu : vous voyez l\'appli comme un diacre aux accès ajustés. ' })[new URLSearchParams(location.search).get('role')] || 'Mode démonstration — '}Données fictives, rien n'est enregistré ni envoyé.</div>}

        <main className={pleinEcran ? 'min-h-0 flex-1 overflow-hidden pb-16 lg:pb-0' : 'flex-1 overflow-y-auto px-4 pb-24 pt-5 sm:px-6 lg:px-10 lg:pb-10 lg:pt-8'}>
          <div className={pleinEcran ? 'h-full' : 'mx-auto max-w-6xl animate-entree'} key={tuile === 'site' ? 'site' + (pleinEcran ? '-plein' : '') : loc.pathname}>
            <Suspense fallback={<Chargement />}>
            <Routes>
              <Route path="/" element={<Accueil />} />
              {peut('mail') && <Route path="/courrier" element={<Courrier />} />}
              {peut('contacts') && <Route path="/contacts" element={<Contacts />} />}
              {peut('contacts') && <Route path="/contacts/:id" element={<Contacts />} />}
              {peut('agenda') && <Route path="/agenda" element={<Agenda />} />}
              {peut('dossiers') && <Route path="/dossiers" element={<Dossiers />} />}
              {peut('dossiers') && <Route path="/formulaires" element={<Formulaires />} />}
              {peut('dossiers:premiere_communion') && <Route path="/rendez-vous" element={<RendezVous />} />}
              {peut('dossiers') && <Route path="/dossiers/:id" element={<Dossier />} />}
              {peut('documents') && <Route path="/documents" element={<Documents />} />}
              {peut('catechisme') && <Route path="/catechisme" element={<Catechisme />} />}
              {peut('cor_unum') && <Route path="/cor-unum" element={<CorUnum />} />}
              {peut('quarante') && <Route path="/40-heures" element={<QuaranteHeures />} />}
              {peut('retraites') && <Route path="/retraites" element={<Retraites />} />}
              {peut('catechumenat') && <Route path="/catechumenat" element={<Catechumenat />} />}
              {peut('retraites') && <Route path="/retraites/:id" element={<Retraites />} />}
              {peut('catechisme') && <Route path="/catechisme/:id" element={<Catechisme />} />}
              {peut('extraits') && <Route path="/extraits" element={<Extraits />} />}
              {peut('extraits') && <Route path="/extraits/:id" element={<Extraits />} />}
              {peut('registres') && <Route path="/registres" element={<Registres />} />}
              {peut('statistiques') && <Route path="/statistiques" element={<Statistiques />} />}
              {peut('utilisateurs') && <Route path="/utilisateurs" element={<Utilisateurs />} />}
              {peut('reglages') && <Route path="/reglages" element={<Reglages />} />}
              {peut('annonces') && <Route path="/annonces" element={<Annonces />} />}
              {peut('annonces') && <Route path="/semaine" element={<Semaine />} />}
              {peut('annonces') && <Route path="/feuille-messe" element={<FeuilleMesse />} />}
              {peut('annonces') && <Route path="/newsletter" element={<Newsletter />} />}
              {peut('liturgie') && <Route path="/breviaire" element={<Breviaire />} />}
              {peut('liturgie') && <Route path="/messe" element={<MesseDuJour />} />}
              {peut('liturgie') && <Route path="/bible" element={<Bible />} />}
              {peut('liturgie') && <Route path="/calendrier-propre" element={<CalendrierPropre />} />}
              {peut('liturgie') && <Route path="/ordo" element={<Ordo />} />}
              {peut('liturgie') && <Route path="/ordo/regles" element={<OrdoRegles />} />}
              {peut('intentions') && <Route path="/intentions" element={<IntentionsAujourdhui />} />}
              {peut('intentions') && <Route path="/intentions/calendrier" element={<IntentionsCalendrier />} />}
              {peut('intentions') && <Route path="/intentions/gerer" element={<IntentionsGerer />} />}
              {peut('paroissiens') && <Route path="/paroissiens" element={<Paroissiens />} />}
              {peut('propositions') && <Route path="/propositions" element={<Propositions />} />}
              {peut('site') && <Route path="/site/*" element={<SiteTuile />} />}
              <Route path="/partitions" element={<Livret />} />
              <Route path="/livret" element={<Navigate to={'/partitions' + loc.search} replace />} />
              <Route path="/aide" element={<Aide />} />
              <Route path="/compte" element={<Compte />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
            </Suspense>
          </div>
        </main>

        <nav className="fixed bottom-0 left-0 right-0 z-40 flex border-t border-nuit-100 bg-white safe-bottom lg:hidden">
          {bas.map((x) => <LienMenu key={x.to} {...x} mobile />)}
          {/* dans une tuile, « Plus » quand des pages n'ont pas de place en bas (Partitions, Calendrier propre) ; l'Accueil reste en haut */}
          {NOM_TUILE[tuile] && !aplatir(menu).some((m) => !m.bas)
            ? <NavLink to="/" className="flex flex-1 flex-col items-center gap-0.5 py-2 text-xs text-nuit-600/80"><Home className="h-5 w-5" />Accueil</NavLink>
            : <button onClick={() => setPlus(true)} className="flex flex-1 flex-col items-center gap-0.5 py-2 text-xs text-nuit-600/80"><MoreHorizontal className="h-5 w-5" />Plus</button>}
        </nav>
        {plus && <MenuPlus menu={menu} bas={bas} onFermer={() => setPlus(false)} />}
      </div>
    </div>
    </FournisseurLecteur>
  )
}
