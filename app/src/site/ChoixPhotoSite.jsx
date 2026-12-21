// Choisir une photo du site hors de l'éditeur du site (annonces, newsletter) : lecture seule de la photothèque publiée.
import { useEffect, useMemo, useState } from 'react'
import { Loader2, Search } from 'lucide-react'
import { Modale } from '../ui.jsx'
import { chargerPublie, normaliser } from './donnees.js'
import { ETIQUETTES, urlImage } from './Champs.jsx'

export default function ChoixPhotoSite({ onFermer, onChoisir }) {
  const [publie, setPublie] = useState(null)
  const [erreur, setErreur] = useState('')
  const [q, setQ] = useState('')
  const [etiq, setEtiq] = useState('')
  const [nb, setNb] = useState(80)
  useEffect(() => { chargerPublie().then(setPublie).catch((e) => setErreur(e.message)) }, [])
  const toutes = useMemo(() => {
    if (!publie) return []
    const ph = publie.phototheque || {}
    return Object.keys(publie.images || {}).filter((x) => /^\/images\//.test(x)).map((src) => ({ src, ...(ph[src] || {}) }))
      .sort((a, b) => (b.le || '').localeCompare(a.le || '') || a.src.localeCompare(b.src, 'fr', { numeric: true }))
  }, [publie])
  const compte = useMemo(() => { const c = {}; toutes.forEach((p) => (p.etiquettes || []).forEach((t) => { c[t] = (c[t] || 0) + 1 })); return c }, [toutes])
  const liste = [...ETIQUETTES.flatMap(([, l]) => l), ...Object.keys(compte).filter((t) => !ETIQUETTES.some(([, l]) => l.includes(t))).sort()].filter((t) => compte[t])
  const f = normaliser(q)
  const visibles = toutes.filter((p) => (!f || normaliser(p.src + ' ' + (p.alt || '') + ' ' + (p.etiquettes || []).join(' ')).includes(f)) && (!etiq || (p.etiquettes || []).includes(etiq)))
  return (
    <Modale titre="Photos du site" large onFermer={onFermer}>
      {erreur ? <p className="text-sm text-red-700">{erreur}</p> : !publie ? <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div> : <>
        <div className="relative mb-2"><Search className="absolute left-3 top-2.5 h-4 w-4 text-nuit-600/50" /><input className="champ pl-9" placeholder="Chercher une photo (nom, description, étiquette)…" value={q} onChange={(e) => { setQ(e.target.value); setNb(80) }} autoFocus /></div>
        <div className="mb-3 flex flex-wrap gap-1.5 text-xs">
          {[['', 'Toutes', toutes.length], ...liste.map((t) => [t, t, compte[t]])].map(([k, t, n]) => (
            <button key={k || 'tout'} type="button" onClick={() => { setEtiq(k); setNb(80) }} className={`rounded-full border px-2.5 py-1 ${etiq === k ? 'border-bordeaux bg-bordeaux text-white' : 'border-nuit-100 bg-white hover:border-nuit-300'}`}>{t} <span className="opacity-60">{n}</span></button>))}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {visibles.slice(0, nb).map((p) => (
            <button key={p.src} type="button" className="overflow-hidden rounded-lg border border-nuit-100 bg-white text-left hover:border-or" onClick={() => onChoisir({ src: p.src, url: urlImage(p.src, publie), alt: p.alt || '' })} title="Choisir cette photo">
              <span className="block aspect-[4/3] w-full overflow-hidden bg-nuit-50"><img src={urlImage(p.src, publie)} alt="" loading="lazy" className="h-full w-full object-cover" style={p.point ? { objectPosition: `${p.point[0]}% ${p.point[1]}%` } : undefined} /></span>
              <span className="block truncate px-1.5 py-1 text-[11px] text-nuit-600/70">{p.alt || p.src.split('/').pop()}</span>
            </button>))}
        </div>
        {visibles.length > nb && <div className="mt-3 text-center"><button type="button" className="btn-clair" onClick={() => setNb(nb + 120)}>Afficher plus ({visibles.length - nb} autres)</button></div>}
        {!visibles.length && <p className="py-8 text-center text-sm text-nuit-600/70">Aucune photo ne correspond.</p>}
        <p className="mt-3 text-xs text-nuit-600/70">La photo choisie est copiée en JPEG pour l'annonce et la newsletter (lisible par toutes les messageries).</p>
      </>}
    </Modale>
  )
}
