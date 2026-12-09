// Éditeur de texte riche du site : gras, italique, liens, intertitres, listes, citations, alignement, couleurs du site,
// tableaux ; collage de Word ou d'un mail nettoyé ; typographie française ; correcteur du navigateur (français).
import { useEffect, useRef, useState } from 'react'
import { Bold, Italic, Link2, Heading2, Heading3, List, ListOrdered, Quote, AlignCenter, AlignLeft, Table, Eraser, Palette, Unlink, Rows3, Columns3, Trash2 } from 'lucide-react'
import { nettoyerHtml, typoHtml } from './donnees.js'
import { ChampLien } from './Champs.jsx'

const COULEURS = [['', 'Normale', '#241c1e'], ['c-bordeaux', 'Bordeaux', '#551a25'], ['c-or', 'Or', '#7a4f12'], ['c-gris', 'Gris', '#5b5254']]

function Outil({ titre, onClick, actif, children, disabled }) {
  return <button type="button" title={titre} aria-label={titre} aria-pressed={actif || undefined} disabled={disabled}
    onMouseDown={(e) => e.preventDefault()} onClick={onClick}
    className={`flex h-8 min-w-8 items-center justify-center rounded px-1.5 text-nuit-700 hover:bg-nuit-50 disabled:opacity-30 ${actif ? 'bg-or-50 text-or-700' : ''}`}>{children}</button>
}

export default function TexteRiche({ valeur, onChange, lectureSeule, compact, placeholder = 'Écrivez ici…' }) {
  const zone = useRef(null)
  const dernier = useRef(valeur)
  const selection = useRef(null)
  const [etats, setEtats] = useState({})
  const [lien, setLien] = useState(null)        // { href } : fenêtre de lien ouverte
  const [couleurs, setCouleurs] = useState(false)
  const [dansTableau, setDansTableau] = useState(false)

  // Valeur venue de l'extérieur (annuler, autre personne) : remplacée seulement si différente de ce qu'on a écrit
  useEffect(() => {
    if (zone.current && valeur !== dernier.current) { zone.current.innerHTML = valeur || ''; dernier.current = valeur }
  }, [valeur])
  useEffect(() => { if (zone.current) zone.current.innerHTML = valeur || '' }, [])   // eslint-disable-line react-hooks/exhaustive-deps

  const emettre = (typo) => {
    let h = zone.current.innerHTML.replace(/<div>/g, '<p>').replace(/<\/div>/g, '</p>').replace(/<p><br><\/p>$/, '')
    if (typo) { h = typoHtml(h); if (h !== zone.current.innerHTML) { const s = sauverSel(); zone.current.innerHTML = h; restaurerSel(s) } }
    if (h === '<br>') h = ''
    dernier.current = h
    onChange(h)
  }
  const majEtats = () => {
    const sel = window.getSelection(); if (!sel.rangeCount || !zone.current?.contains(sel.anchorNode)) return
    const n = sel.anchorNode.nodeType === 3 ? sel.anchorNode.parentElement : sel.anchorNode
    const bloc = n.closest('p,h2,h3,h4,li,blockquote,td,th')
    setEtats({
      gras: document.queryCommandState('bold'), ital: document.queryCommandState('italic'),
      h2: !!n.closest('h2'), h3: !!n.closest('h3'), ul: !!n.closest('ul'), ol: !!n.closest('ol'), cit: !!n.closest('blockquote'),
      centre: !!(bloc && bloc.closest('.a-centre')), lien: !!n.closest('a')
    })
    setDansTableau(!!n.closest('table'))
  }
  useEffect(() => { document.addEventListener('selectionchange', majEtats); return () => document.removeEventListener('selectionchange', majEtats) })

  const sauverSel = () => { const s = window.getSelection(); return s.rangeCount ? s.getRangeAt(0).cloneRange() : null }
  const restaurerSel = (r) => { if (!r) return; const s = window.getSelection(); s.removeAllRanges(); try { s.addRange(r) } catch { /* nœud remplacé */ } }
  const cmd = (c, v) => { zone.current.focus(); document.execCommand(c, false, v); emettre(); majEtats() }
  const blocCourant = () => {
    const s = window.getSelection(); if (!s.rangeCount) return null
    const n = s.anchorNode.nodeType === 3 ? s.anchorNode.parentElement : s.anchorNode
    return zone.current.contains(n) ? n.closest('p,h2,h3,h4,blockquote,li') : null
  }
  const format = (tag) => {
    const b = blocCourant()
    cmd('formatBlock', b && b.tagName.toLowerCase() === tag ? 'p' : tag)
  }
  const aligner = () => {
    zone.current.focus()
    const b = blocCourant(); if (!b) return
    const cible = b.tagName === 'LI' ? b.closest('ul,ol') : b
    cible.classList.toggle('a-centre'); if (!cible.classList.length) cible.removeAttribute('class')
    emettre(); majEtats()
  }
  const colorer = (cl) => {
    zone.current.focus(); restaurerSel(selection.current)
    const s = window.getSelection(); if (!s.rangeCount || s.isCollapsed) { setCouleurs(false); return }
    const r = s.getRangeAt(0)
    const frag = r.extractContents()
    frag.querySelectorAll?.('span.c-bordeaux,span.c-or,span.c-gris').forEach((x) => x.replaceWith(...x.childNodes))
    if (cl) { const sp = document.createElement('span'); sp.className = cl; sp.appendChild(frag); r.insertNode(sp) } else r.insertNode(frag)
    setCouleurs(false); emettre()
  }
  const ouvrirLien = () => {
    selection.current = sauverSel()
    const s = window.getSelection(), n = s.anchorNode && (s.anchorNode.nodeType === 3 ? s.anchorNode.parentElement : s.anchorNode)
    const a = n && n.closest && n.closest('a')
    setLien({ href: a ? a.getAttribute('href') : '' })
  }
  const poserLien = (href) => {
    zone.current.focus(); restaurerSel(selection.current)
    const s = window.getSelection(), n = s.anchorNode && (s.anchorNode.nodeType === 3 ? s.anchorNode.parentElement : s.anchorNode)
    const a = n && n.closest && n.closest('a')
    if (!href) { if (a) a.replaceWith(...a.childNodes); else document.execCommand('unlink') }
    else if (a) a.setAttribute('href', href)
    else if (s.isCollapsed) document.execCommand('insertHTML', false, `<a href="${href.replace(/"/g, '&quot;')}">${href.replace(/^mailto:|^tel:/, '')}</a>`)
    else document.execCommand('createLink', false, href)
    setLien(null); emettre()
  }
  const tableau = () => {
    zone.current.focus()
    document.execCommand('insertHTML', false, '<table><tbody><tr><th>Titre</th><th>Titre</th></tr><tr><td>…</td><td>…</td></tr><tr><td>…</td><td>…</td></tr></tbody></table><p></p>')
    emettre()
  }
  const celluleCourante = () => { const s = window.getSelection(); const n = s.anchorNode && (s.anchorNode.nodeType === 3 ? s.anchorNode.parentElement : s.anchorNode); return n && n.closest && n.closest('td,th') }
  const ligne = () => { const c = celluleCourante(); if (!c) return; const tr = c.parentElement, n = tr.cloneNode(true); n.querySelectorAll('th').forEach((x) => { const td = document.createElement('td'); x.replaceWith(td) }); n.querySelectorAll('td').forEach((x) => { x.textContent = '…' }); tr.after(n); emettre() }
  const colonne = () => { const c = celluleCourante(); if (!c) return; const i = [...c.parentElement.children].indexOf(c); c.closest('table').querySelectorAll('tr').forEach((tr) => { const x = tr.children[i], n = document.createElement(x.tagName); n.textContent = '…'; x.after(n) }); emettre() }
  const supprimerTableau = () => { const c = celluleCourante(); if (c) { c.closest('table').remove(); emettre() } }

  const coller = (e) => {
    e.preventDefault()
    const html = e.clipboardData.getData('text/html'), texte = e.clipboardData.getData('text/plain')
    const propre = html ? nettoyerHtml(html) : texte.split(/\r?\n\s*\r?\n/).map((p) => '<p>' + p.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])).replace(/\r?\n/g, '<br>') + '</p>').join('')
    document.execCommand('insertHTML', false, typoHtml(propre))
    emettre()
  }
  const touche = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); ouvrirLien() }
  }

  return (
    <div className={`rounded-lg border border-nuit-100 bg-white ${lectureSeule ? 'opacity-80' : 'focus-within:border-or focus-within:ring-2 focus-within:ring-or/20'}`}>
      {!lectureSeule && (
        <div className="sticky top-0 z-10 flex flex-wrap items-center gap-0.5 rounded-t-lg border-b border-nuit-100/70 bg-white/95 px-1 py-1 backdrop-blur">
          <Outil titre="Gras (Ctrl+B)" actif={etats.gras} onClick={() => cmd('bold')}><Bold className="h-4 w-4" /></Outil>
          <Outil titre="Italique (Ctrl+I)" actif={etats.ital} onClick={() => cmd('italic')}><Italic className="h-4 w-4" /></Outil>
          <Outil titre="Lien (Ctrl+K)" actif={etats.lien} onClick={ouvrirLien}><Link2 className="h-4 w-4" /></Outil>
          {etats.lien && <Outil titre="Retirer le lien" onClick={() => cmd('unlink')}><Unlink className="h-4 w-4" /></Outil>}
          <span className="mx-0.5 h-5 w-px bg-nuit-100" />
          {!compact && <Outil titre="Intertitre" actif={etats.h2} onClick={() => format('h2')}><Heading2 className="h-4 w-4" /></Outil>}
          <Outil titre="Sous-titre" actif={etats.h3} onClick={() => format('h3')}><Heading3 className="h-4 w-4" /></Outil>
          <Outil titre="Liste à puces" actif={etats.ul} onClick={() => cmd('insertUnorderedList')}><List className="h-4 w-4" /></Outil>
          <Outil titre="Liste numérotée" actif={etats.ol} onClick={() => cmd('insertOrderedList')}><ListOrdered className="h-4 w-4" /></Outil>
          <Outil titre="Citation" actif={etats.cit} onClick={() => format('blockquote')}><Quote className="h-4 w-4" /></Outil>
          <span className="mx-0.5 h-5 w-px bg-nuit-100" />
          <Outil titre={etats.centre ? 'Aligner à gauche' : 'Centrer'} actif={etats.centre} onClick={aligner}>{etats.centre ? <AlignLeft className="h-4 w-4" /> : <AlignCenter className="h-4 w-4" />}</Outil>
          <div className="relative">
            <Outil titre="Couleur du texte" onClick={() => { selection.current = sauverSel(); setCouleurs(!couleurs) }}><Palette className="h-4 w-4" /></Outil>
            {couleurs && <div className="absolute left-0 top-9 z-20 flex gap-1 rounded-lg border border-nuit-100 bg-white p-1.5 shadow-lg">
              {COULEURS.map(([cl, nom, c]) => <button key={nom} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => colorer(cl)} className="flex items-center gap-1.5 rounded px-2 py-1 text-xs hover:bg-nuit-50"><span className="h-3.5 w-3.5 rounded-full border border-black/10" style={{ background: c }} />{nom}</button>)}
            </div>}
          </div>
          {!compact && <Outil titre="Insérer un tableau" onClick={tableau}><Table className="h-4 w-4" /></Outil>}
          {dansTableau && <>
            <Outil titre="Ajouter une ligne" onClick={ligne}><Rows3 className="h-4 w-4" /></Outil>
            <Outil titre="Ajouter une colonne" onClick={colonne}><Columns3 className="h-4 w-4" /></Outil>
            <Outil titre="Supprimer le tableau" onClick={supprimerTableau}><Trash2 className="h-4 w-4" /></Outil>
          </>}
          <Outil titre="Effacer la mise en forme" onClick={() => cmd('removeFormat')}><Eraser className="h-4 w-4" /></Outil>
        </div>
      )}
      {lien && <div className="border-b border-nuit-100/70 bg-or-50/50 p-2">
        <ChampLien valeur={lien.href} onChange={(h) => setLien({ href: h })} autoFocus />
        <div className="mt-2 flex justify-end gap-2">
          {lien.href && <button type="button" className="btn-clair" onClick={() => poserLien('')}>Retirer le lien</button>}
          <button type="button" className="btn-clair" onClick={() => setLien(null)}>Annuler</button>
          <button type="button" className="btn-principal" onClick={() => poserLien(lien.href.trim())}>Valider</button>
        </div>
      </div>}
      <div ref={zone} contentEditable={!lectureSeule} suppressContentEditableWarning lang="fr" spellCheck
        data-placeholder={placeholder}
        onInput={() => emettre()} onBlur={() => emettre(true)} onPaste={coller} onKeyDown={touche}
        className="texte-site min-h-[4.5rem] px-3 py-2 outline-none" />
    </div>
  )
}
