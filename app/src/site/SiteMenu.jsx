// Menu du site : rubriques, groupes et pages, par glisser-déposer (ou flèches sur téléphone).
import { useState } from 'react'
import { ArrowDown, ArrowUp, GripVertical, Plus, Trash2, ChevronDown, ChevronRight, Lock } from 'lucide-react'
import { EnTete, useConfirmer } from '../ui.jsx'
import { useSite, useVerrou } from './contexte.jsx'
import { BandeauPublication } from './SiteTuile.jsx'
import { ChampLien } from './Champs.jsx'

const copie = (x) => JSON.parse(JSON.stringify(x))

export default function SiteMenu() {
  const { valeur, enregistrer, listes } = useSite()
  const confirmer = useConfirmer()
  const verrou = useVerrou('site')
  const ro = verrou.lectureSeule
  const site = valeur('site')
  const [ouverte, setOuverte] = useState(site.menu[0]?.id)
  const [glisse, setGlisse] = useState(null)   // { r, g, l } (lien saisi) ou { page }
  const changer = (fn) => enregistrer('site', (s) => { fn(s); return s }, { titre: 'Menu et réglages du site' })
  const dansMenu = new Set(); site.menu.forEach((r) => r.groupes.forEach((g) => g.liens.forEach((l) => dansMenu.add(l.lien))))
  const hors = listes.pages.filter((p) => !dansMenu.has('/' + p.slug + '/'))
  const titrePage = (lien) => listes.pages.find((p) => '/' + p.slug + '/' === lien)?.titre

  const deposer = (r, g, i) => {
    if (!glisse) return
    changer((s) => {
      let l
      if (glisse.page) l = { titre: glisse.page.titre, lien: '/' + glisse.page.slug + '/' }
      else { l = s.menu[glisse.r].groupes[glisse.g].liens.splice(glisse.l, 1)[0]; if (glisse.r === r && glisse.g === g && glisse.l < i) i-- }
      s.menu[r].groupes[g].liens.splice(i, 0, l)
    })
    setGlisse(null)
  }
  const bouger = (liste, i, d) => { const [x] = liste.splice(i, 1); liste.splice(i + d, 0, x) }

  return (
    <div className="max-w-5xl">
      <EnTete titre="Menu du site" sousTitre="Glissez les pages d'un groupe à l'autre ; le pied de page suit le menu." />
      <BandeauPublication />
      {verrou.autre && <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg bg-or-50 px-3 py-2 text-sm"><Lock className="h-4 w-4" /><span className="flex-1"><strong>{verrou.autre.nom}</strong> modifie le menu.</span><button className="btn-clair py-1" onClick={verrou.lireSeulement}>Lire seulement</button><button className="btn-principal py-1" onClick={verrou.reprendre}>Reprendre la main</button></div>}
      <div className="grid gap-4 lg:grid-cols-[1fr_260px]">
        <div className="space-y-3">
          {site.menu.map((r, ri) => {
            const ouvert = ouverte === r.id
            return <div key={r.id} className="carte">
              <div className="flex items-center gap-2 px-3 py-2">
                <button onClick={() => setOuverte(ouvert ? null : r.id)} className="flex flex-1 items-center gap-2 text-left">{ouvert ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}<span className="font-titre text-xl font-semibold">{r.titre}</span><span className="text-xs text-nuit-600/70">{r.groupes.reduce((n, g) => n + g.liens.length, 0)} pages</span></button>
                {!ro && <><button className="btn-icone p-1" disabled={ri === 0} title="Monter" onClick={() => changer((s) => bouger(s.menu, ri, -1))}><ArrowUp className="h-4 w-4" /></button>
                  <button className="btn-icone p-1" disabled={ri === site.menu.length - 1} title="Descendre" onClick={() => changer((s) => bouger(s.menu, ri, 1))}><ArrowDown className="h-4 w-4" /></button></>}
              </div>
              {ouvert && <div className="space-y-3 border-t border-nuit-100/70 p-3">
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="block"><span className="etiquette">Nom de la rubrique</span><input className="champ" value={r.titre} disabled={ro} onChange={(e) => changer((s) => { s.menu[ri].titre = e.target.value })} /></label>
                  <label className="block"><span className="etiquette">Phrase de présentation</span><input className="champ" value={r.description} disabled={ro} onChange={(e) => changer((s) => { s.menu[ri].description = e.target.value })} /></label>
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  {r.groupes.map((g, gi) => (
                    <div key={gi} className="rounded-lg border border-nuit-100 bg-nuit-50/40 p-2" onDragOver={(e) => e.preventDefault()} onDrop={() => deposer(ri, gi, g.liens.length)}>
                      <div className="mb-1.5 flex items-center gap-1">
                        <input className="flex-1 rounded border border-transparent bg-transparent px-1 py-0.5 text-xs font-semibold uppercase tracking-wider text-or-700 hover:border-nuit-100 focus:border-or focus:outline-none" value={g.titre} disabled={ro} onChange={(e) => changer((s) => { s.menu[ri].groupes[gi].titre = e.target.value })} />
                        {!ro && <><button className="btn-icone p-0.5" disabled={gi === 0} title="Groupe plus haut" onClick={() => changer((s) => bouger(s.menu[ri].groupes, gi, -1))}><ArrowUp className="h-3.5 w-3.5" /></button>
                          <button className="btn-icone p-0.5 text-red-700" title="Supprimer le groupe" onClick={async () => { if (!g.liens.length || await confirmer({ titre: 'Supprimer le groupe « ' + g.titre + ' » ?', texte: 'Ses pages sortent du menu (elles ne sont pas supprimées).', bouton: 'Supprimer', danger: true })) changer((s) => { s.menu[ri].groupes.splice(gi, 1) }) }}><Trash2 className="h-3.5 w-3.5" /></button></>}
                      </div>
                      {g.liens.map((l, li) => (
                        <div key={li} draggable={!ro} onDragStart={() => setGlisse({ r: ri, g: gi, l: li })} onDragEnd={() => setGlisse(null)} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.stopPropagation(); deposer(ri, gi, li) }}
                          className="mb-1 flex items-center gap-1 rounded-md border border-nuit-100 bg-white px-1 py-1">
                          {!ro && <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-nuit-600/40" />}
                          <div className="min-w-0 flex-1">
                            <input className="w-full rounded border border-transparent px-1 text-sm hover:border-nuit-100 focus:border-or focus:outline-none" value={l.titre} disabled={ro} onChange={(e) => changer((s) => { s.menu[ri].groupes[gi].liens[li].titre = e.target.value })} />
                            <div className="truncate px-1 text-[11px] text-nuit-600/60">{titrePage(l.lien) && titrePage(l.lien) !== l.titre ? 'Page : ' + titrePage(l.lien) : l.lien}</div>
                          </div>
                          {!ro && <div className="flex shrink-0">
                            <button className="btn-icone p-0.5" disabled={li === 0} onClick={() => changer((s) => bouger(s.menu[ri].groupes[gi].liens, li, -1))}><ArrowUp className="h-3.5 w-3.5" /></button>
                            <button className="btn-icone p-0.5" disabled={li === g.liens.length - 1} onClick={() => changer((s) => bouger(s.menu[ri].groupes[gi].liens, li, 1))}><ArrowDown className="h-3.5 w-3.5" /></button>
                            <select className="w-5 cursor-pointer appearance-none bg-transparent text-[0px]" title="Déplacer vers un autre groupe" value="" onChange={(e) => { const [r2, g2] = e.target.value.split(':').map(Number); changer((s) => { const [x] = s.menu[ri].groupes[gi].liens.splice(li, 1); s.menu[r2].groupes[g2].liens.push(x) }) }}>
                              <option value="">↦</option>{site.menu.map((rr, a) => rr.groupes.map((gg, b) => <option key={a + ':' + b} value={a + ':' + b} className="text-sm">{rr.titre} › {gg.titre}</option>))}</select>
                            <button className="btn-icone p-0.5 text-red-700" title="Retirer du menu" onClick={() => changer((s) => { s.menu[ri].groupes[gi].liens.splice(li, 1) })}><Trash2 className="h-3.5 w-3.5" /></button>
                          </div>}
                        </div>
                      ))}
                      {!ro && <AjoutLien onAjouter={(l) => changer((s) => { s.menu[ri].groupes[gi].liens.push(l) })} />}
                    </div>
                  ))}
                </div>
                {!ro && <button className="btn-clair border-dashed" onClick={() => changer((s) => { s.menu[ri].groupes.push({ titre: 'Nouveau groupe', liens: [] }) })}><Plus className="h-4 w-4" />Ajouter un groupe</button>}
              </div>}
            </div>
          })}
          <BoutonsEntete site={site} changer={changer} ro={ro} />
          <InscriptionsAnnee site={site} changer={changer} ro={ro} />
        </div>
        <aside className="carte h-fit p-3 lg:sticky lg:top-4">
          <h2 className="mb-1 font-titre text-lg font-semibold">Pages hors du menu</h2>
          <p className="mb-2 text-xs text-nuit-600/70">Glissez-les dans un groupe.</p>
          {hors.length ? hors.map((p) => <div key={p.slug} draggable={!ro} onDragStart={() => setGlisse({ page: p })} onDragEnd={() => setGlisse(null)} className="mb-1 flex cursor-grab items-center gap-1 rounded-md border border-nuit-100 bg-white px-2 py-1 text-sm"><GripVertical className="h-4 w-4 text-nuit-600/40" />{p.titre}</div>) : <p className="text-sm text-nuit-600/70">Toutes les pages sont dans le menu.</p>}
        </aside>
      </div>
    </div>
  )
}

function AjoutLien({ onAjouter }) {
  const [l, setL] = useState(null)
  const { listes } = useSite()
  if (!l) return <button className="mt-1 flex w-full items-center justify-center gap-1 rounded-md border border-dashed border-nuit-200 py-1 text-xs text-nuit-600 hover:border-or" onClick={() => setL({ titre: '', lien: '' })}><Plus className="h-3.5 w-3.5" />Ajouter une page ou un lien</button>
  const titreAuto = listes.pages.find((p) => '/' + p.slug + '/' === l.lien)?.titre
  return <div className="mt-1 space-y-1.5 rounded-md bg-white p-2">
    <ChampLien valeur={l.lien} onChange={(lien) => setL({ ...l, lien })} autoFocus />
    <input className="champ" placeholder={titreAuto || 'Texte dans le menu'} value={l.titre} onChange={(e) => setL({ ...l, titre: e.target.value })} />
    <div className="flex justify-end gap-1.5"><button className="btn-clair py-1" onClick={() => setL(null)}>Annuler</button><button className="btn-principal py-1" disabled={!l.lien} onClick={() => { onAjouter({ titre: l.titre || titreAuto || l.lien, lien: l.lien }); setL(null) }}>Ajouter</button></div>
  </div>
}

function BoutonsEntete({ site, changer, ro }) {
  return <div className="carte space-y-2 p-3">
    <h2 className="font-titre text-lg font-semibold">Boutons de l'en-tête</h2>
    <p className="text-xs text-nuit-600/70">Toujours visibles en haut du site (et dans le menu du téléphone).</p>
    {(site.boutons || []).map((b, i) => <div key={i} className="grid gap-2 sm:grid-cols-2">
      <input className="champ" value={b.titre} disabled={ro} onChange={(e) => changer((s) => { s.boutons[i].titre = e.target.value })} />
      <ChampLien valeur={b.lien} lectureSeule={ro} onChange={(lien) => changer((s) => { s.boutons[i].lien = lien })} />
    </div>)}
  </div>
}

/** Année d'inscription et lien du formulaire, écrits une seule fois : les pages les reprennent avec {{annee_inscriptions}} et {{lien_inscription}}. */
function InscriptionsAnnee({ site, changer, ro }) {
  const ins = site.inscriptions || {}
  const maj = (k, v) => changer((s) => { s.inscriptions = { ...(s.inscriptions || {}), [k]: v } })
  return <div className="carte space-y-2 p-3">
    <h2 className="font-titre text-lg font-semibold">Inscriptions de l'année (catéchisme, aumônerie)</h2>
    <p className="text-xs text-nuit-600/70">À changer une fois par an, à l'ouverture des inscriptions : toutes les pages qui écrivent <code>{'{{annee_inscriptions}}'}</code> ou ont un bouton vers <code>{'{{lien_inscription}}'}</code> suivent.</p>
    <div className="grid gap-2 sm:grid-cols-[10rem_1fr]">
      <label className="block"><span className="etiquette">Année scolaire</span><input className="champ" placeholder="2027-2028" value={ins.annee || ''} disabled={ro} onChange={(e) => maj('annee', e.target.value)} /></label>
      <label className="block"><span className="etiquette">Lien du formulaire d'inscription</span><input className="champ" placeholder="https://forms.gle/…" value={ins.lien || ''} disabled={ro} onChange={(e) => maj('lien', e.target.value.trim())} /></label>
    </div>
  </div>
}
