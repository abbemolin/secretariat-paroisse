// Tuile « Site » : état partagé (contenu publié + brouillons partagés + verrous).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { chargerPublie, siteApi, etatPublication } from './donnees.js'

const Ctx = createContext(null)
export const useSite = () => useContext(Ctx)

/** Valeur publiée d'un élément (« pages/bapteme », « accueil »…). */
export function valeurPubliee(publie, chemin) {
  if (!publie) return undefined
  const [t, s] = chemin.split('/')
  if (!s) return publie[t]
  return (publie[t] || {})[s]
}
const copie = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)))

export function FournisseurSite({ children }) {
  const [publie, setPublie] = useState(null)
  const [etat, setEtat] = useState(null)
  const [brouillons, setBrouillons] = useState({})
  const [erreur, setErreur] = useState(null)
  const [publication, setPublication] = useState(null)   // { commit, le, etat } : reconstruction du site en cours
  const enAttente = useRef({})   // enregistrements différés : chemin → { minuteur, args }
  const publieRef = useRef(null); publieRef.current = publie
  const brouillonsRef = useRef({}); brouillonsRef.current = brouillons

  const recharger = useCallback(async (forcer) => {
    try {
      const [p, e] = await Promise.all([chargerPublie(forcer), siteApi('etat')])
      const chemins = Object.keys(e.brouillons || {})
      const contenus = chemins.length ? await siteApi('lireTous', { chemins }) : {}
      setPublie(p); setEtat(e)
      setBrouillons((b) => { const n = { ...contenus }; Object.keys(enAttente.current).forEach((c) => { if (c in b) n[c] = b[c] }); return n })
      setErreur(null)
    } catch (e) { setErreur(e) }
  }, [])
  useEffect(() => { recharger() }, [recharger])
  // Verrous et brouillons des autres : actualisés chaque minute
  useEffect(() => {
    const t = setInterval(async () => {
      try {
        const e = await siteApi('etat')
        const nouveaux = Object.keys(e.brouillons).filter((c) => !enAttente.current[c] && e.brouillons[c].le !== (etat?.brouillons?.[c]?.le) && e.brouillons[c].par !== e.moi)
        if (nouveaux.length) { const c = await siteApi('lireTous', { chemins: nouveaux }); setBrouillons((b) => ({ ...b, ...c })) }
        setEtat(e)
      } catch { /* hors connexion : on réessaiera */ }
    }, 60000)
    return () => clearInterval(t)
  }, [etat])

  const valeur = useCallback((chemin) => (chemin in brouillons ? brouillons[chemin] : valeurPubliee(publie, chemin)), [brouillons, publie])
  const estModifie = useCallback((chemin) => chemin in brouillons, [brouillons])

  /** Enregistre un brouillon (affiché tout de suite, envoyé au serveur après 800 ms sans modification). */
  const enregistrer = useCallback((chemin, contenuOuFn, opts = {}) => {
    let contenu = contenuOuFn
    if (typeof contenuOuFn === 'function') {
      const b = brouillonsRef.current, prec = chemin in b ? b[chemin] : valeurPubliee(publieRef.current, chemin)
      contenu = contenuOuFn(copie(prec))
    }
    brouillonsRef.current = { ...brouillonsRef.current, [chemin]: contenu }
    setBrouillons((b) => ({ ...b, [chemin]: contenu }))
    const a = enAttente.current[chemin]; if (a) clearTimeout(a.minuteur)
    return new Promise((ok, ko) => {
      const minuteur = setTimeout(async () => {
        delete enAttente.current[chemin]
        try {
          const r = await siteApi('ecrire', { chemin, contenu, titre: opts.titre, lies: opts.lies, prendre: opts.prendre })
          setEtat((e) => e && ({ ...e, brouillons: { ...e.brouillons, [chemin]: { ...(e.brouillons[chemin] || {}), par: e.moi, par_nom: 'moi', le: r.le, titre: opts.titre || e.brouillons[chemin]?.titre, supprime: contenu === null, lies: opts.lies || e.brouillons[chemin]?.lies } } }))
          ok(r)
        } catch (e) { ko(e) }
      }, opts.tout_de_suite ? 0 : 800)
      enAttente.current[chemin] = { minuteur }
    })
  }, [])
  const abandonner = useCallback(async (chemin) => {
    await siteApi('abandonner', { chemin })
    setBrouillons((b) => { const n = { ...b }; delete n[chemin]; return n })
    setEtat((e) => { const n = { ...e.brouillons }; delete n[chemin]; return { ...e, brouillons: n } })
  }, [])

  const publier = useCallback(async (chemins) => {
    const r = await siteApi('publier', { chemins })
    setPublication({ commit: r.commit, le: r.le, etat: 'en cours' })
    // Le contenu publié change : les brouillons publiés deviennent la version publiée (localement, en attendant la reconstruction)
    setPublie((p) => {
      const n = copie(p)
      chemins.forEach((c) => {
        const v = brouillons[c], [t, s] = c.split('/')
        if (!s) n[t] = v
        else { n[t] = n[t] || {}; if (v === null) delete n[t][s]; else n[t][s] = v }
      })
      return n
    })
    setBrouillons((b) => { const n = { ...b }; chemins.forEach((c) => delete n[c]); return n })
    setEtat((e) => { const n = { ...e.brouillons }; chemins.forEach((c) => delete n[c]); return { ...e, brouillons: n } })
    return r
  }, [brouillons])
  // Suivi de la reconstruction du site
  useEffect(() => {
    if (!publication || publication.etat !== 'en cours') return
    const t = setInterval(async () => {
      try {
        const s = await siteApi('suivi', { commit: publication.commit })
        if (s.etat === 'completed') { setPublication((p) => ({ ...p, etat: s.resultat === 'success' ? 'en ligne' : 'échec' })); if (s.resultat === 'success') setTimeout(() => recharger(true), 4000) }
      } catch { /* on réessaie */ }
    }, 8000)
    return () => clearInterval(t)
  }, [publication, recharger])

  // Listes fusionnées (publié + brouillons)
  const listes = useMemo(() => {
    if (!publie) return null
    const fusion = (type) => {
      const noms = new Set([...Object.keys(publie[type] || {}), ...Object.keys(brouillons).filter((c) => c.startsWith(type + '/')).map((c) => c.split('/')[1])])
      return [...noms].map((slug) => {
        const chemin = type + '/' + slug, v = chemin in brouillons ? brouillons[chemin] : publie[type]?.[slug]
        if (v === null || v === undefined) return null
        return { ...v, slug, chemin, _modifie: chemin in brouillons, _nouveau: !publie[type]?.[slug], _etat: etatPublication(v) }
      }).filter(Boolean)
    }
    return { pages: fusion('pages'), articles: fusion('articles'), blocs: fusion('blocs'), corbeille: fusion('corbeille') }
  }, [publie, brouillons])

  const v = { publie, etat, brouillons, erreur, recharger, valeur, estModifie, enregistrer, abandonner, publier, publication, setPublication, listes }
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>
}

/** Verrou d'un élément ouvert : pris à l'ouverture, entretenu toutes les 2 minutes, lâché à la fermeture. */
export function useVerrou(chemin) {
  const { etat } = useSite()
  const [autre, setAutre] = useState(null)   // verrou tenu par quelqu'un d'autre
  const [lecture, setLecture] = useState(false)
  useEffect(() => {
    if (!chemin) return
    let fini = false
    const garder = async (action = 'garder') => {
      try { const v = await siteApi('verrou', { chemin, action }); if (!fini) setAutre(v && v.uid && etat && v.uid !== etat.moi ? v : null) } catch { /* ignoré */ }
    }
    garder()
    const t = setInterval(() => garder(), 120000)
    return () => { fini = true; clearInterval(t); siteApi('verrou', { chemin, action: 'lacher' }).catch(() => {}) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chemin])
  const reprendre = async () => { await siteApi('verrou', { chemin, action: 'prendre' }); setAutre(null); setLecture(false) }
  return { autre: lecture ? null : autre, lectureSeule: !!autre, lireSeulement: () => setLecture(true), autreVerrou: autre, reprendre }
}
