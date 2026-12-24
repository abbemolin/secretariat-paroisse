// Feuille de messe du dimanche : aperçu modifiable (quatre pages A4 au plus), puis document Word téléchargé.
// Pages 1-2 : la liturgie ; page 3 : les annonces ; page 4 : le calendrier de la semaine, toujours seul sur sa page.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { FileDown, RotateCcw, Loader2, Plus, X, Columns2, AlertTriangle } from 'lucide-react'
import { api } from '../api.js'
import { EnTete, Chargement, Erreur, useNotif, useConfirmer, EtatEnregistrement } from '../ui.jsx'
import { chargerMesse } from '../liturgie/messe.js'
import { messesDuJour, lireMesse, gabc, antienneMariale } from '../livret/donnees.js'
import { preparer } from '../livret/gabc.js'
import { chargerPolices, dessiner, SERIF } from '../livret/rendu.js'
import { bornesSemaine, construireSemaine, telecharger } from '../annonces/semaine.js'
import { EMPLACEMENTS, LISTES, MARIALES } from '../feuille/chants.js'
import { CORPS, CORPS_MIN_ANNONCES, CORPS_MIN_CALENDRIER, PAGE, LARGEUR, HAUTEUR, prochainDimanche, lundiApres, annoncesPour, joursPour, nouvelleFeuille,
  blocsLiturgie, piece, annoncesIncluses, nomFichier } from '../feuille/modele.js'
import { docxFeuille, partitionPng, tailleTitre, reductionLigne, COL_HEURE } from '../feuille/docx.js'

const MARIALE = { Alma: 0, AveRegina: 1, ReginaCaeli: 2, Salve: 3 }
const ESPACE_MAX = 9      // pt ajoutés au plus entre deux éléments (une demi-ligne), quand la page a de la place
const PRUDENCE = 0.95   // Word ne coupe pas les lignes exactement comme le navigateur : on garde une marge

/** Texte modifiable sur place ; relu à la sortie du champ. */
function T({ v, on, style, className = '', vide, fige }) {
  const ref = useRef(null)
  useLayoutEffect(() => { const el = ref.current; if (el && document.activeElement !== el && el.innerText !== (v || '')) el.innerText = v || '' })
  if (fige) return <span className={className} style={{ whiteSpace: 'pre-wrap', ...style }}>{v}</span>
  return <span ref={ref} contentEditable suppressContentEditableWarning spellCheck lang="fr" data-vide={vide || ''} className={'fm-t ' + className}
    style={{ whiteSpace: 'pre-wrap', outline: 'none', ...style }}
    onBlur={(e) => { const x = e.currentTarget.innerText.replace(/\u00a0/g, ' ').replace(/\n+$/, ''); if (x !== (v || '')) on(x) }} />
}

/** Antienne seule : la partition s'arrête à la première double barre (avant le psaume). */
function antienneSeule(g) {
  const i = g.indexOf('%%'), tete = i >= 0 ? g.slice(0, i + 2) : '', corps = i >= 0 ? g.slice(i + 2) : g
  const j = corps.indexOf('(::)')
  return tete + (j >= 0 ? corps.slice(0, j + 4) : corps)
}

function Partition({ source }) {
  const ref = useRef(null)
  useEffect(() => {
    let annule = false
    if (ref.current && source) dessiner(ref.current, source, 552).then((svg) => {
      if (annule || !svg) return
      const w = +svg.getAttribute('width'), h = +svg.getAttribute('height')
      svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.setAttribute('width', '100%'); svg.removeAttribute('height')
      svg.style.filter = 'brightness(0)'; svg.style.display = 'block'
    }).catch(() => {})
    return () => { annule = true }
  }, [source])
  return <div ref={ref} />
}

const S = {
  label: { textAlign: 'center', fontWeight: 700, fontSize: 11.5, letterSpacing: 2.5, textTransform: 'uppercase', margin: '5px 0 1.5px', lineHeight: 1.25 },
  ref: { fontWeight: 400, fontStyle: 'italic', fontSize: 10.5, letterSpacing: 0, textTransform: 'none', marginLeft: 10 },
  texte: { fontSize: CORPS, lineHeight: '17.5px', textAlign: 'justify' }
}

/** Un bloc de la liturgie (même contenu que dans le document Word). */
function Bloc({ b, f, maj, source, fige }) {
  const majPiece = (cle, champ, x) => maj((d) => { piece(d, cle)[champ] = x })
  const Label = ({ nom, refv, onNom, onRef }) => <div style={S.label}><T fige={fige} v={nom} on={onNom} />{(refv || !fige) && <T fige={fige} v={refv} on={onRef} vide="réf." style={S.ref} />}</div>
  if (b.t === 'titre') {
    const t = String(f.titre || '')
    return <div style={{ textAlign: 'center', fontSize: tailleTitre(t.toUpperCase()) / 2, letterSpacing: 1.2, textTransform: 'uppercase', whiteSpace: 'nowrap', lineHeight: 1.25, marginBottom: 3 }}>
      <T fige={fige} v={t} on={(x) => maj((d) => { d.titre = x.replace(/\n/g, ' ') })} vide="Titre" style={{ whiteSpace: 'nowrap' }} /></div>
  }
  if (b.t === 'chant') return <div style={{ textAlign: 'center', fontSize: 14, margin: '3.5px 0 1.5px', lineHeight: 1.3 }}>
    {b.cles.map((c, i) => <span key={c}>{EMPLACEMENTS[c]?.neuf && <i>{i ? ' — ' : ''}9h : </i>}<T fige={fige} v={f.chants[c]} on={(x) => maj((d) => { d.chants[c] = x })} style={{ fontWeight: 700 }} /></span>)}</div>
  if (b.t === 'paroles') {
    const t = f.textes[b.cle], C = t.couplets || [], deux = (t.colonnes || 1) > 1 && C.length > 1
    const couplet = (c, n) => <div key={n} style={{ marginBottom: c && typeof c === 'object' ? 3.5 : 2.5, textAlign: c && typeof c === 'object' ? 'left' : 'justify', breakInside: 'avoid' }}>
      {!t.nonum && <b>{n + 1}. </b>}
      {c && typeof c === 'object'
        ? <><T fige={fige} v={c.la} on={(x) => maj((d) => { d.textes[b.cle].couplets[n].la = x })} /><br /><T fige={fige} v={c.fr} on={(x) => maj((d) => { d.textes[b.cle].couplets[n].fr = x })} style={{ fontStyle: 'italic' }} /></>
        : <T fige={fige} v={c} on={(x) => maj((d) => { d.textes[b.cle].couplets[n] = x })} />}</div>
    return <div style={{ fontSize: 15, lineHeight: '16.4px' }}>
      {EMPLACEMENTS[b.cle]?.neuf && <div style={{ textAlign: 'center', fontStyle: 'italic', fontSize: 14, marginTop: 3.5 }}>9h :</div>}
      <div style={{ fontWeight: 700, margin: '3px 0' }}>{(t.refrain || []).map((r, i) => <div key={i}><T fige={fige} v={r} on={(x) => maj((d) => { d.textes[b.cle].refrain[i] = x })} /></div>)}</div>
      <div style={deux ? { columnCount: 2, columnGap: 17 } : null}>{C.map(couplet)}</div>
    </div>
  }
  if (b.t === 'introit') {
    const p = piece(f, 'Introitus')
    return <div><Label nom={p.nom} refv={p.ref} onNom={(x) => majPiece('Introitus', 'nom', x)} onRef={(x) => majPiece('Introitus', 'ref', x)} />
      {source ? <div style={{ display: 'flex', alignItems: 'center' }}>
        <div style={{ width: 340.35, paddingRight: 8.5, boxSizing: 'content-box', flex: 'none', padding: '2px 8.5px 1px 0' }}><Partition source={source} /></div>
        <div style={{ ...S.texte, fontStyle: 'italic', paddingLeft: 8.5, flex: 1 }}><T fige={fige} v={p.fr} on={(x) => majPiece('Introitus', 'fr', x)} /></div>
      </div> : <Colonnes p={p} fige={fige} on={(champ, x) => majPiece('Introitus', champ, x)} />}</div>
  }
  if (b.t === 'piece') {
    const p = piece(f, b.cle)
    return <div><Label nom={p.nom} refv={p.ref} onNom={(x) => majPiece(b.cle, 'nom', x)} onRef={(x) => majPiece(b.cle, 'ref', x)} /><Colonnes p={p} fige={fige} on={(champ, x) => majPiece(b.cle, champ, x)} /></div>
  }
  if (b.t === 'preface') return <div><div style={S.label}>Préface <T fige={fige} v={f.preface.nom} on={(x) => maj((d) => { d.preface.nom = x })} /></div>
    <div style={{ ...S.texte, fontStyle: 'italic' }}><T fige={fige} v={f.preface.fr} on={(x) => maj((d) => { d.preface.fr = x })} /></div></div>
  if (b.t === 'canon') return (String(f.canon || '').trim() || !fige) ? <div style={{ textAlign: 'center', fontSize: 13, marginTop: 1, lineHeight: 1.3 }}><i>Pour suivre le Canon de la Messe : </i><T fige={fige} v={f.canon} on={(x) => maj((d) => { d.canon = x })} vide="page" style={{ fontWeight: 700 }} /></div> : null
  if (b.t === 'france') return <div><div style={S.label}>Prière pour la France</div>
    <div style={{ ...S.texte, fontWeight: 700, textAlign: 'left' }}><T fige={fige} v={f.france?.la} on={(x) => maj((d) => { d.france.la = x })} /></div>
    <div style={{ ...S.texte, fontStyle: 'italic' }}><T fige={fige} v={f.france?.fr} on={(x) => maj((d) => { d.france.fr = x })} /></div></div>
  return null
}
function Colonnes({ p, on, fige }) {
  return <div style={{ display: 'flex' }}>
    <div style={{ ...S.texte, width: 255, paddingRight: 8.5, boxSizing: 'border-box', flex: 'none' }}><T fige={fige} v={p.la} on={(x) => on('la', x)} className="fm-lettrine" style={{ display: 'block' }} /></div>
    <div style={{ ...S.texte, fontStyle: 'italic', paddingLeft: 8.5, flex: 1 }}><T fige={fige} v={p.fr} on={(x) => on('fr', x)} /></div>
  </div>
}

/** Annonces : tailles en « em », pour que le corps puisse être réduit d'un bloc. */
function Annonces({ f, maj, fige, suite, espace = 0 }) {
  const A = annoncesIncluses(f)
  if (!A.length) return null
  return <div>
    <div style={{ textAlign: 'center', fontSize: 26, letterSpacing: 1.2, lineHeight: 1.25, margin: suite ? '10px 0 5px' : '0 0 6px' }}>ANNONCES</div>
    {A.map((a) => { const i = f.annonces.indexOf(a); return <div key={i} style={{ textAlign: 'justify', lineHeight: 1.094, marginBottom: '0.34em', paddingTop: espace }}>
      <T fige={fige} v={a.titre} on={(x) => maj((d) => { d.annonces[i].titre = x.replace(/\n/g, ' ') })} vide="Titre" style={{ fontWeight: 700 }} /><b>{a.titre ? '. ' : ''}</b>
      <T fige={fige} v={a.texte} on={(x) => maj((d) => { d.annonces[i].texte = x })} vide="Texte" />
      {(a.lien || !fige) && <>{'  '}<T fige={fige} v={a.lien} on={(x) => maj((d) => { d.annonces[i].lien = x.trim() })} vide="lien" style={{ fontStyle: 'italic' }} /></>}
    </div> })}
  </div>
}

function Calendrier({ f, maj, fige, corps = CORPS }) {
  const J = (f.jours || [])
  if (!J.some((j) => j.date)) return null
  return <div style={{ lineHeight: 1.3 }}>
    <div style={{ textAlign: 'center', fontSize: 'min(26px, 1.6em)', letterSpacing: '0.075em', marginBottom: '0.3em' }}>CALENDRIER DE LA SEMAINE</div>
    {J.map((j, n) => j.date ? <div key={n}>
      <div style={{ textAlign: 'left', margin: '0.47em 0 0.06em' }}>
        <T fige={fige} v={j.date} on={(x) => maj((d) => { d.jours[n].date = x })} style={{ fontWeight: 700, fontSize: '0.72em', letterSpacing: '0.15em', textTransform: 'uppercase' }} />
        {(j.fete || !fige) && <T fige={fige} v={j.fete} on={(x) => maj((d) => { d.jours[n].fete = x })} vide="fête du jour" style={{ fontStyle: 'italic', fontSize: '0.84em', marginLeft: '0.7em' }} />}
      </div>
      {(j.notes || []).map((x, k) => (x || !fige) && <div key={'n' + k} style={{ textAlign: 'left', fontStyle: 'italic' }}><T fige={fige} v={x} on={(y) => maj((d) => { d.jours[n].notes[k] = y; d.jours[n].notes = d.jours[n].notes.filter(Boolean) })} /></div>)}
      {(j.lignes || []).map((l, k) => <div key={k} style={{ display: 'flex', alignItems: 'baseline' }}>
        <div style={{ width: COL_HEURE * 100 + '%', textAlign: 'left', paddingRight: '0.53em', boxSizing: 'border-box', flex: 'none' }}><T fige={fige} v={l.heure} on={(x) => maj((d) => { d.jours[n].lignes[k].heure = x; nettoyer(d.jours[n]) })} vide="heure" /></div>
        <div style={{ flex: 1, minWidth: 0, fontWeight: l.gras ? 700 : 400, fontSize: reductionLigne(l.texte, l.gras, corps) + 'em' }}><T fige={fige} v={l.texte} on={(x) => maj((d) => { d.jours[n].lignes[k].texte = x; nettoyer(d.jours[n]) })} vide="texte" /></div>
      </div>)}
    </div> : null)}
  </div>
}
const nettoyer = (j) => { j.lignes = j.lignes.filter((l) => l.heure || l.texte) }

function Feuillet({ n, enfants, echelle }) {
  return <div style={{ width: PAGE.largeur * echelle, height: PAGE.hauteur * echelle }} className="relative mx-auto mb-4 shadow-md ring-1 ring-nuit-100">
    <div style={{ width: PAGE.largeur, height: PAGE.hauteur, padding: `${PAGE.margeV}px ${PAGE.margeH}px`, boxSizing: 'border-box', transform: `scale(${echelle})`, transformOrigin: '0 0', fontFamily: SERIF, color: '#000', background: '#fff', overflow: 'hidden', fontSize: CORPS }}>{enfants}</div>
    <span className="absolute -top-0 right-1 text-[10px] text-nuit-600/50">page {n}</span>
  </div>
}

export default function FeuilleMesse() {
  const [params, setParams] = useSearchParams()
  const date = /^\d{4}-\d{2}-\d{2}$/.test(params.get('date') || '') ? params.get('date') : prochainDimanche()
  const [f, setF] = useState(null)
  const [erreur, setErreur] = useState(null)
  const [paroles, setParoles] = useState({})
  const [source, setSource] = useState(null)       // GABC de l'antienne d'introït, prêt à graver
  const [mise, setMise] = useState({ pages: [[]], pagesLiturgie: 1, espaces: {}, espaceAnnonces: 0, corpsAnnonces: CORPS, corpsCalendrier: CORPS, reste3: 0, souci: '' })
  const [etat, setEtat] = useState('')
  const [occupe, setOccupe] = useState('')
  const [pret, setPret] = useState(false)          // polices chargées
  const [echelle, setEchelle] = useState(1)
  const touche = useRef(false), zone = useRef(null), mLit = useRef(null), mAnn = useRef(null), mCal = useRef(null)
  const notifier = useNotif(), confirmer = useConfirmer()

  const maj = (fn) => { touche.current = true; setF((x) => { const d = structuredClone(x); fn(d); return d }) }

  useEffect(() => { chargerPolices().then(() => document.fonts?.ready).then(() => setPret(true)).catch(() => setPret(true)) }, [])
  useEffect(() => { api('feuille.chants').then((r) => setParoles(r?.textes || {})).catch(() => setParoles({})) }, [])
  useEffect(() => {
    const el = zone.current; if (!el) return
    const o = new ResizeObserver(() => setEchelle(Math.min(1.5, Math.max(0.4, (el.clientWidth - 8) / PAGE.largeur))))
    o.observe(el); return () => o.disconnect()
  }, [f === null])

  // ── Sources : propre de la messe, partition de l'introït, annonces, semaine ──
  async function lireMesseDu(jour) {
    const m = await chargerMesse(jour)
    const messe = m?.messe?.messes ? m.messe.messes[m.active || 0] : m?.messes?.[m.active || 0]
    let introit = null
    try {
      const { messes } = await messesDuJour(jour)
      if (messes[0]) { const p = (await lireMesse(messes[0].id)).pieces.find((x) => x.partie === 'Introitus'); const id = p?.candidats?.[0]?.id; if (id) introit = { id } }
    } catch { /* pas de partition : l'introït est donné en deux colonnes */ }
    return { messe, introit }
  }
  const lireAnnonces = async () => annoncesPour(await api('annonces.liste'), date)
  async function lireSemaine() {
    const lundi = lundiApres(date)
    const d = await api('newsletter.semaine', { lundi, ...bornesSemaine(lundi) })
    return joursPour(d.preparee?.jours?.length === 7 ? d.preparee.jours : construireSemaine(lundi, d.evenements, d.intentions))
  }
  async function composer() {
    const [{ messe, introit }, annonces, jours] = await Promise.all([lireMesseDu(date), lireAnnonces().catch(() => []), lireSemaine().catch(() => [])])
    return nouvelleFeuille({ date, messe, introit, annonces, jours, mariale: MARIALES[MARIALE[antienneMariale(date)] ?? 3] })
  }

  useEffect(() => {
    let annule = false
    setF(null); setErreur(null); setEtat(''); touche.current = false
    api('feuille.lire', { date }).then(async (r) => r?.brouillon?.feuille || composer()).then((x) => !annule && setF(x)).catch((e) => !annule && setErreur(e))
    return () => { annule = true }
  }, [date])

  // partition de l'introït
  const idIntroit = f?.introit?.id
  useEffect(() => {
    let annule = false
    setSource(null)
    if (idIntroit) gabc(idIntroit).then((g) => !annule && setSource(preparer(antienneSeule(g), { sansEuouae: true }))).catch(() => {})
    return () => { annule = true }
  }, [idIntroit])

  // enregistrement partagé, une seconde après la dernière retouche
  useEffect(() => {
    if (!f || !touche.current) return
    setEtat('encours')
    const t = setTimeout(() => api('feuille.ecrire', { date, feuille: f }).then(() => setEtat('ok')).catch(() => setEtat('erreur')), 1000)
    return () => clearTimeout(t)
  }, [f])

  // ── Mise en page : la liturgie est répartie en pages ; annonces puis calendrier sont réduits jusqu'à tenir ──
  const blocs = useMemo(() => (f ? blocsLiturgie(f) : []), [f])
  useLayoutEffect(() => {
    if (!f || !pret || !mLit.current) return
    const calculer = () => {
      const H = HAUTEUR * PRUDENCE, pages = [[]], pris = [0]
      let y = 0
      ;[...mLit.current.children].forEach((el) => {
        const h = el.getBoundingClientRect().height
        if (y + h > H && pages[pages.length - 1].length) { pages.push([]); pris.push(0); y = 0 }
        pages[pages.length - 1].push(el.dataset.k); y += h; pris[pris.length - 1] = y
      })
      // la place libre de chaque page est répartie entre ses éléments (sauf la ligne du Canon, qui reste collée à la préface)
      const espaces = {}
      const aerer = (ks, libre) => { const c = ks.slice(1).filter((k) => k !== 'canon'); const e = c.length ? Math.max(0, Math.min(ESPACE_MAX, Math.floor(libre / c.length * 2) / 2)) : 0; c.forEach((k) => { espaces[k] = e }); return e * c.length }
      const pagesLiturgie = pages.length, reste3 = pagesLiturgie === 3 ? H - y : H
      const reduire = (el, place, min) => {
        if (!el || !el.firstChild) return CORPS
        let s = CORPS
        for (; s > min; s -= 0.5) { el.style.fontSize = s + 'px'; if (el.getBoundingClientRect().height <= place) break }
        el.style.fontSize = s + 'px'
        return el.getBoundingClientRect().height <= place ? s : 0
      }
      const nA = annoncesIncluses(f).length
      let corpsAnnonces, espaceAnnonces = 0
      if (pagesLiturgie === 3) {
        // les annonces suivent la liturgie sur la page 3 : elles prennent d'abord leur place, le reste aère la page
        corpsAnnonces = reduire(mAnn.current, reste3, CORPS_MIN_ANNONCES)
        const hA = nA && mAnn.current ? mAnn.current.getBoundingClientRect().height : 0
        pages.forEach((ks, i) => aerer(ks, (H - pris[i] - (i === 2 ? hA : 0)) * 0.9))
      } else {
        pages.forEach((ks, i) => aerer(ks, (H - pris[i]) * 0.9))
        corpsAnnonces = reduire(mAnn.current, H, CORPS_MIN_ANNONCES)
        if (nA && corpsAnnonces) espaceAnnonces = Math.max(0, Math.min(ESPACE_MAX, Math.floor((H - mAnn.current.getBoundingClientRect().height) * 0.9 / nA * 2) / 2))
      }
      const corpsCalendrier = reduire(mCal.current, H, CORPS_MIN_CALENDRIER)
      const souci = pagesLiturgie > 3 ? 'La liturgie occupe plus de trois pages : retirez un chant donné en entier ou raccourcissez un texte.'
        : !corpsAnnonces ? (pagesLiturgie === 3 ? 'La liturgie occupe trois pages : il ne reste pas assez de place pour les annonces. Retirez des annonces ou un chant donné en entier.' : 'Les annonces ne tiennent pas sur une page, même en petits caractères : retirez-en ou raccourcissez-les.')
          : !corpsCalendrier ? 'Le calendrier ne tient pas sur la page 4, même en très petits caractères : raccourcissez-le.' : ''
      const m = { pages, pagesLiturgie, espaces, espaceAnnonces, corpsAnnonces: corpsAnnonces || CORPS_MIN_ANNONCES, corpsCalendrier: corpsCalendrier || CORPS_MIN_CALENDRIER, souci }
      setMise((x) => (JSON.stringify(x) === JSON.stringify(m) ? x : m))
    }
    calculer()
    const t = setTimeout(calculer, 500)   // la partition est gravée un instant plus tard
    return () => clearTimeout(t)
  }, [f, pret, source])

  if (erreur) return <Erreur erreur={erreur} />
  if (!f) return <Chargement />

  const changerDate = (d) => setParams(d === prochainDimanche() ? {} : { date: d })
  async function reprendre(quoi) {
    setOccupe(quoi)
    try {
      if (quoi === 'annonces') { const a = await lireAnnonces(); maj((d) => { d.annonces = a }) }
      else if (quoi === 'semaine') { const j = await lireSemaine(); maj((d) => { d.jours = j }) }
      else if (quoi === 'messe') {
        const { messe, introit } = await lireMesseDu(f.messeDate || date)
        if (!messe) throw new Error('Aucune messe trouvée pour cette date.')
        const n = nouvelleFeuille({ date, messeDate: f.messeDate, messe, introit })
        maj((d) => Object.assign(d, { titre: n.titre, pieces: n.pieces, preface: n.preface, gloria: n.gloria, credo: n.credo, introit: n.introit }))
      } else if (await confirmer({ titre: 'Tout recomposer ?', texte: 'La feuille repart des textes de l’appli : les chants choisis et toutes les retouches de ce dimanche sont perdus.', bouton: 'Recomposer' })) {
        const x = await composer(); touche.current = true; setF(x)
      }
    } catch (e) { notifier(e.message, 'erreur') } finally { setOccupe('') }
  }
  async function word() {
    setOccupe('word')
    try {
      const partition = source ? await partitionPng(source).catch(() => null) : null
      telecharger(await docxFeuille(f, mise, partition), nomFichier(f))
      notifier('Feuille de messe téléchargée')
    } catch (e) { notifier(e.message, 'erreur') } finally { setOccupe('') }
  }
  const choisirParoles = (cle, titre) => maj((d) => {
    if (!titre) { delete d.textes[cle]; return }
    const t = paroles[titre]
    d.textes[cle] = { titre, refrain: [...(t.refrain || [])], couplets: structuredClone(t.couplets || []), colonnes: 1, ...(t.nonum ? { nonum: true } : {}), ...(t.pairs ? { pairs: true } : {}) }
  })

  const A = annoncesIncluses(f), aCal = (f.jours || []).some((j) => j.date)
  const parCle = Object.fromEntries(blocs.map((b) => [b.k, b]))
  const rendu = (k, fige) => parCle[k] && <div key={k} data-k={k} style={fige ? null : { paddingTop: mise.espaces?.[k] || 0 }}><Bloc b={parCle[k]} f={f} maj={maj} source={source} fige={fige} /></div>
  const suite = mise.pagesLiturgie === 3
  const feuillets = mise.pages.map((ks, i) => <>{ks.map((k) => rendu(k))}{suite && i === 2 && <div style={{ fontSize: mise.corpsAnnonces }}><Annonces f={f} maj={maj} suite /></div>}</>)
  while (feuillets.length < 2 && (A.length || aCal)) feuillets.push(null)
  if (!suite && (A.length || aCal)) feuillets.push(A.length ? <div style={{ fontSize: mise.corpsAnnonces }}><Annonces f={f} maj={maj} espace={mise.espaceAnnonces} /></div> : null)
  if (aCal) feuillets.push(<div style={{ fontSize: mise.corpsCalendrier }}><Calendrier f={f} maj={maj} corps={mise.corpsCalendrier} /></div>)
  const titresParoles = Object.keys(paroles).sort((a, b) => a.localeCompare(b, 'fr'))

  return <div>
    <EnTete titre="Feuille de messe" sousTitre="Aperçu modifiable : cliquez dans un texte pour le corriger. Quatre pages au plus ; le calendrier reste seul en page 4."
      actions={<div className="flex flex-wrap items-center gap-2">
        <EtatEnregistrement etat={etat} />
        <button className="btn-principal" disabled={!!occupe || !!mise.souci} onClick={word} title={mise.souci || 'Télécharge la feuille en Word (.docx)'}>{occupe === 'word' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}Télécharger en Word</button>
      </div>} />
    {mise.souci && <div className="mb-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"><AlertTriangle className="mt-0.5 h-4 w-4 flex-none" />{mise.souci}</div>}
    <style>{`.fm-t:focus{background:#fdf6e3}.fm-t:hover{background:#faf3df}.fm-t:empty::before{content:attr(data-vide);color:#b9b2a3;font-style:italic;font-weight:400}
.fm-lettrine::first-letter{float:left;font-size:42px;line-height:30px;padding:3px 2.5px 0 0}`}</style>
    <div className="grid gap-5 lg:grid-cols-[21rem_minmax(0,1fr)]">
      <div className="space-y-4 text-sm">
        <section className="carte space-y-2 p-3">
          <label className="block"><span className="text-xs text-nuit-600/70">Dimanche (ou fête) de la feuille</span><input type="date" className="champ" value={date} onChange={(e) => e.target.value && changerDate(e.target.value)} /></label>
          <label className="block"><span className="text-xs text-nuit-600/70">Messe prise au missel du (pour une solennité reportée)</span>
            <div className="flex gap-2"><input type="date" className="champ" value={f.messeDate || date} onChange={(e) => e.target.value && maj((d) => { d.messeDate = e.target.value })} />
              <button className="btn-clair" disabled={!!occupe} onClick={() => reprendre('messe')} title="Reprend le titre, le propre et la préface de cette messe">{occupe === 'messe' ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}</button></div></label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.credo !== false} onChange={(e) => maj((d) => { d.credo = e.target.checked })} />Credo</label>
        </section>
        <section className="carte space-y-2 p-3">
          <h3 className="font-semibold">Chants</h3>
          <p className="text-xs text-nuit-600/70">Un emplacement laissé vide n’apparaît pas sur la feuille.</p>
          {Object.entries(EMPLACEMENTS).map(([cle, e]) => <div key={cle}>
            <span className="text-xs text-nuit-600/70">{e.nom}</span>
            <div className="flex gap-1">
              <input className="champ" list={e.liste ? 'fm-' + e.liste : undefined} value={f.textes[cle] ? f.textes[cle].titre : (f.chants[cle] || '')} disabled={!!f.textes[cle]}
                placeholder={e.libre ? 'Texte libre' : 'Choisir ou écrire'} onChange={(ev) => maj((d) => { d.chants[cle] = ev.target.value })} />
              {f.textes[cle] && <button className={'btn-clair ' + ((f.textes[cle].colonnes || 1) > 1 ? 'ring-2 ring-or' : '')} title="Couplets sur deux colonnes" onClick={() => maj((d) => { d.textes[cle].colonnes = (d.textes[cle].colonnes || 1) > 1 ? 1 : 2 })}><Columns2 className="h-4 w-4" /></button>}
              {(f.textes[cle] || f.chants[cle]) && <button className="btn-clair" title="Vider" onClick={() => maj((d) => { d.chants[cle] = ''; delete d.textes[cle] })}><X className="h-4 w-4" /></button>}
            </div>
            {e.texte && titresParoles.length > 0 && <select className="champ mt-1 text-xs" value={f.textes[cle]?.titre || ''} onChange={(ev) => choisirParoles(cle, ev.target.value)}>
              <option value="">Paroles entières : aucune (titre et numéro seulement)</option>{titresParoles.map((t) => <option key={t} value={t}>{t}</option>)}</select>}
          </div>)}
          {Object.entries(LISTES).map(([k, l]) => <datalist key={k} id={'fm-' + k}>{l.map((x) => <option key={x} value={x} />)}</datalist>)}
        </section>
        <section className="carte space-y-2 p-3">
          <div className="flex items-center justify-between"><h3 className="font-semibold">Annonces</h3>
            <button className="btn-clair" disabled={!!occupe} onClick={() => reprendre('annonces')} title="Reprend les annonces de l’appli (cochées « Dans la feuille »)">{occupe === 'annonces' ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}Reprendre</button></div>
          {(f.annonces || []).map((a, i) => <label key={i} className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={a.inclus !== false} onChange={(e) => maj((d) => { d.annonces[i].inclus = e.target.checked })} /><span>{a.titre || a.texte.slice(0, 40) || 'Annonce vide'}</span></label>)}
          {!f.annonces?.length && <p className="text-xs text-nuit-600/70">Aucune annonce pour ce dimanche.</p>}
          <button className="btn-clair" onClick={() => maj((d) => { d.annonces.push({ inclus: true, titre: 'Titre', texte: 'Texte de l’annonce', lien: '' }) })}><Plus className="h-4 w-4" />Ajouter une annonce</button>
          {A.length > 0 && mise.corpsAnnonces < CORPS && <p className="text-xs text-nuit-600/70">Corps réduit à {mise.corpsAnnonces} pt pour tenir sur la page.</p>}
        </section>
        <section className="carte space-y-2 p-3">
          <div className="flex items-center justify-between"><h3 className="font-semibold">Calendrier (page 4)</h3>
            <button className="btn-clair" disabled={!!occupe} onClick={() => reprendre('semaine')} title="Reprend la « Feuille de semaine » de l’appli, avec ses retouches">{occupe === 'semaine' ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}Reprendre</button></div>
          <div className="flex flex-wrap gap-1">{(f.jours || []).map((j, n) => j.date && <button key={n} className="btn-clair !min-h-0 px-2 py-1 text-xs" title="Ajoute une ligne à ce jour" onClick={() => maj((d) => { d.jours[n].lignes.push({ heure: '', texte: 'Nouvelle ligne', gras: false }) })}><Plus className="h-3 w-3" />{j.date.split(' ')[0]}</button>)}</div>
          <p className="text-xs text-nuit-600/70">Pour retirer une ligne, videz son heure et son texte.{aCal && mise.corpsCalendrier < CORPS ? ` Corps réduit à ${mise.corpsCalendrier} pt pour tenir sur la page.` : ''}</p>
        </section>
        <button className="btn-clair w-full" disabled={!!occupe} onClick={() => reprendre('tout')}><RotateCcw className="h-4 w-4" />Tout recomposer depuis l’appli</button>
      </div>
      <div ref={zone} className="min-w-0">{feuillets.map((x, i) => <Feuillet key={i} n={i + 1} echelle={echelle} enfants={x} />)}</div>
    </div>
    {/* Mesure hors écran : mêmes blocs, à la taille réelle de la page */}
    <div aria-hidden="true" style={{ position: 'absolute', left: -20000, top: 0, width: LARGEUR, fontFamily: SERIF, fontSize: CORPS, visibility: 'hidden', pointerEvents: 'none' }}>
      <div ref={mLit}>{blocs.map((b) => rendu(b.k, true))}</div>
      <div ref={mAnn}><Annonces f={f} maj={maj} fige suite={suite} /></div>
      <div ref={mCal}><Calendrier f={f} maj={maj} fige /></div>
    </div>
  </div>
}
