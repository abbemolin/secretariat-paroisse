// Éditeur de texte du site (moteur TipTap), présenté comme Word : barre d'outils complète toujours visible,
// barres contextuelles pour les tableaux, les photos et les liens.
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { useEditor, EditorContent, useEditorState } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Superscript from '@tiptap/extension-superscript'
import { Table, TableRow, TableHeader, TableCell } from '@tiptap/extension-table'
import { Placeholder } from '@tiptap/extensions'
import {
  Bold, Italic, Underline as IcUnderline, Strikethrough, Superscript as IcSup, Link2, Unlink, List, ListOrdered, AlignLeft, AlignCenter, AlignRight, AlignJustify,
  Table as IcTable, Image as IcImage, Eraser, Undo2, Redo2, Palette, Type, Omega, ChevronDown, Trash2, Merge, Split, Rows3, Columns3, Upload, Loader2,
} from 'lucide-react'
import { nettoyerHtml, typoHtml, siteApi, blobEnBase64 } from './donnees.js'
import { ChampLien, Phototheque } from './Champs.jsx'
import { useNotif } from '../ui.jsx'
import { Alignement, Couleur, Taille, Latin, PetitesCapitales, Figure, Typographie, CARACTERES, ancre } from './tiptapSite.js'

/** Intertitres de la page en cours (pour les liens « vers un endroit de la page »). */
export const CtxAncres = createContext([])
export { ancre }

const extensions = (placeholder) => [
  StarterKit.configure({
    heading: { levels: [2, 3, 4] }, code: false, codeBlock: false, horizontalRule: false,
    link: { openOnClick: false, autolink: true, linkOnPaste: true, defaultProtocol: 'https', HTMLAttributes: { target: null, rel: null, class: null } },
  }),
  Superscript, Couleur, Taille, Latin, PetitesCapitales, Alignement, Figure, Typographie,
  Table.configure({ resizable: true, HTMLAttributes: {} }), TableRow, TableHeader, TableCell,
  Placeholder.configure({ placeholder }),
]

function Outil({ titre, onClick, actif, children, disabled, large }) {
  return <button type="button" title={titre} aria-label={titre} aria-pressed={actif ? true : undefined} disabled={disabled}
    onMouseDown={(e) => e.preventDefault()} onClick={onClick}
    className={`flex h-8 shrink-0 items-center justify-center gap-1 rounded px-1.5 text-sm text-nuit-700 hover:bg-nuit-50 disabled:opacity-30 ${large ? '' : 'min-w-8'} ${actif ? 'bg-or-50 text-or-700 ring-1 ring-or/40' : ''}`}>{children}</button>
}
const Sep = () => <span className="mx-0.5 h-5 w-px shrink-0 bg-nuit-100" />

/** Menu déroulant de la barre d'outils (s'ouvre au clic, se ferme au clic ailleurs). */
function Deroulant({ titre, libelle, children, largeur = 'w-52' }) {
  const [ouvert, setOuvert] = useState(false)
  const ref = useRef(null)
  useEffect(() => { if (!ouvert) return; const f = (e) => { if (!ref.current?.contains(e.target)) setOuvert(false) }; document.addEventListener('mousedown', f); return () => document.removeEventListener('mousedown', f) }, [ouvert])
  return <div className="relative shrink-0" ref={ref}>
    <Outil titre={titre} large onClick={() => setOuvert(!ouvert)}>{libelle}<ChevronDown className="h-3 w-3 opacity-60" /></Outil>
    {ouvert && <div className={`absolute left-0 top-9 z-30 ${largeur} rounded-lg border border-nuit-100 bg-white p-1 shadow-lg`} onClick={() => setOuvert(false)}>{children}</div>}
  </div>
}
const Choix = ({ actif, onClick, children, style, className = '' }) => <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={onClick} style={style}
  className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-nuit-50 ${actif ? 'bg-or-50 text-or-800' : ''} ${className}`}>{children}</button>

export default function TexteRiche({ valeur, onChange, lectureSeule, compact, placeholder = 'Écrivez ici…' }) {
  const dernier = useRef(valeur || '')
  const [panneau, setPanneau] = useState(null)   // 'lien' | 'photo' | 'car'
  const editor = useEditor({
    extensions: extensions(placeholder),
    content: valeur || '',
    editable: !lectureSeule,
    editorProps: {
      attributes: { class: 'texte-site min-h-[5rem] px-3 py-2 outline-none', lang: 'fr', spellcheck: 'true' },
      transformPastedHTML: (html) => typoHtml(nettoyerHtml(html)),
      transformPastedText: (t) => t,
    },
    onUpdate: ({ editor: e }) => { const h = e.isEmpty ? '' : e.getHTML(); dernier.current = h; onChange(h) },
  })
  // Valeur changée de l'extérieur (annuler de la page, remplacement, autre personne)
  useEffect(() => { if (editor && (valeur || '') !== dernier.current) { dernier.current = valeur || ''; editor.commands.setContent(valeur || '', { emitUpdate: false }) } }, [valeur, editor])
  useEffect(() => { if (editor) editor.setEditable(!lectureSeule) }, [lectureSeule, editor])
  // Ctrl+K : lien
  useEffect(() => {
    if (!editor) return
    const f = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && editor.isFocused) { e.preventDefault(); setPanneau('lien') } }
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f)
  }, [editor])

  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => !e ? {} : ({
      gras: e.isActive('bold'), ital: e.isActive('italic'), soul: e.isActive('underline'), barre: e.isActive('strike'), sup: e.isActive('superscript'),
      h2: e.isActive('heading', { level: 2 }), h3: e.isActive('heading', { level: 3 }), h4: e.isActive('heading', { level: 4 }), cit: e.isActive('blockquote'),
      ul: e.isActive('bulletList'), ol: e.isActive('orderedList'), lien: e.isActive('link'), latin: e.isActive('latin'), pcap: e.isActive('pcap'),
      couleur: e.getAttributes('couleur').v || '', taille: e.getAttributes('taille').v || '',
      align: e.getAttributes('paragraph').align || e.getAttributes('heading').align || 'left',
      tableau: e.isActive('table'), photo: e.isActive('figure'), peutAnnuler: e.can().undo(), peutRetablir: e.can().redo(),
      peutFusionner: e.can().mergeCells(), peutScinder: e.can().splitCell(),
    }),
  }) || {}
  if (!editor) return <div className="min-h-[5rem] rounded-lg border border-nuit-100 bg-white" />
  const c = () => editor.chain().focus()
  const style = s.h2 ? 'Intertitre' : s.h3 ? 'Sous-titre' : s.h4 ? 'Titre 4' : s.cit ? 'Citation' : 'Paragraphe'
  const IcAlign = { left: AlignLeft, center: AlignCenter, right: AlignRight, justify: AlignJustify }[s.align] || AlignLeft
  const basculerMarque = (nom, v) => { const a = editor.getAttributes(nom).v; if (editor.isActive(nom) && (!v || a === v)) c().unsetMark(nom).run(); else c().setMark(nom, v ? { v } : {}).run() }

  return (
    <div className={`rounded-lg border bg-white ${lectureSeule ? 'border-nuit-100 opacity-80' : 'border-nuit-100 focus-within:border-or focus-within:ring-2 focus-within:ring-or/20'}`}>
      {!lectureSeule && <div className="sticky top-0 z-20 rounded-t-lg border-b border-nuit-100/70 bg-white/95 backdrop-blur">
        <div className="flex items-center gap-0.5 overflow-x-auto px-1 py-1 [scrollbar-width:thin] sm:flex-wrap sm:overflow-visible">
          <Outil titre="Annuler (Ctrl+Z)" disabled={!s.peutAnnuler} onClick={() => c().undo().run()}><Undo2 className="h-4 w-4" /></Outil>
          <Outil titre="Rétablir (Ctrl+Maj+Z)" disabled={!s.peutRetablir} onClick={() => c().redo().run()}><Redo2 className="h-4 w-4" /></Outil>
          <Sep />
          <Deroulant titre="Style du paragraphe" libelle={<span className="w-[5.5rem] truncate text-left text-xs font-medium">{style}</span>} largeur="w-56">
            <Choix actif={style === 'Paragraphe'} onClick={() => c().setParagraph().run()}>Paragraphe</Choix>
            <Choix actif={s.h2} onClick={() => c().toggleHeading({ level: 2 }).run()} className="font-titre text-xl font-semibold text-nuit">Intertitre</Choix>
            <Choix actif={s.h3} onClick={() => c().toggleHeading({ level: 3 }).run()} className="font-titre text-lg font-semibold">Sous-titre</Choix>
            <Choix actif={s.h4} onClick={() => c().toggleHeading({ level: 4 }).run()} className="font-semibold">Titre 4</Choix>
            <Choix actif={s.cit} onClick={() => c().toggleBlockquote().run()} className="italic">Citation</Choix>
          </Deroulant>
          <Sep />
          <Outil titre="Gras (Ctrl+B)" actif={s.gras} onClick={() => c().toggleBold().run()}><Bold className="h-4 w-4" /></Outil>
          <Outil titre="Italique (Ctrl+I)" actif={s.ital} onClick={() => c().toggleItalic().run()}><Italic className="h-4 w-4" /></Outil>
          <Outil titre="Souligné (Ctrl+U)" actif={s.soul} onClick={() => c().toggleUnderline().run()}><IcUnderline className="h-4 w-4" /></Outil>
          <Outil titre="Barré" actif={s.barre} onClick={() => c().toggleStrike().run()}><Strikethrough className="h-4 w-4" /></Outil>
          <Outil titre="Exposant (1er, XIXe)" actif={s.sup} onClick={() => c().toggleSuperscript().run()}><IcSup className="h-4 w-4" /></Outil>
          <Deroulant titre="Couleur et style des lettres" libelle={<Palette className="h-4 w-4" />} largeur="w-56">
            <div className="px-2 pb-0.5 pt-1 text-[11px] font-semibold uppercase text-nuit-600/70">Couleur</div>
            {[['', 'Normale', '#241c1e'], ['c-bordeaux', 'Bordeaux', '#551a25'], ['c-or', 'Or', '#7a4f12'], ['c-gris', 'Gris', '#5b5254']].map(([v, n, col]) =>
              <Choix key={n} actif={s.couleur === v} onClick={() => (v ? c().setMark('couleur', { v }).run() : c().unsetMark('couleur').run())}><span className="h-3.5 w-3.5 rounded-full border border-black/10" style={{ background: col }} />{n}</Choix>)}
            <div className="px-2 pb-0.5 pt-2 text-[11px] font-semibold uppercase text-nuit-600/70">Style</div>
            <Choix actif={s.latin} onClick={() => basculerMarque('latin')} style={{ fontFamily: "'EB Garamond', Georgia, serif", fontSize: '1.05rem' }}>Latin (EB Garamond)</Choix>
            <Choix actif={s.pcap} onClick={() => basculerMarque('pcap')} style={{ fontVariant: 'small-caps' }}>Petites capitales</Choix>
          </Deroulant>
          <Deroulant titre="Taille du texte" libelle={<Type className="h-4 w-4" />} largeur="w-40">
            <Choix actif={!s.taille} onClick={() => c().unsetMark('taille').run()}>Normale</Choix>
            <Choix actif={s.taille === 't-grand'} onClick={() => c().setMark('taille', { v: 't-grand' }).run()} className="text-base">Grand</Choix>
            <Choix actif={s.taille === 't-petit'} onClick={() => c().setMark('taille', { v: 't-petit' }).run()} className="text-xs">Petit</Choix>
          </Deroulant>
          <Sep />
          <Deroulant titre="Alignement" libelle={<IcAlign className="h-4 w-4" />} largeur="w-44">
            {[['left', 'À gauche', AlignLeft], ['center', 'Centré', AlignCenter], ['right', 'À droite', AlignRight], ['justify', 'Justifié', AlignJustify]].map(([v, n, I]) =>
              <Choix key={v} actif={s.align === v} onClick={() => c().aligner(v).run()}><I className="h-4 w-4" />{n}</Choix>)}
          </Deroulant>
          <Outil titre="Liste à puces" actif={s.ul} onClick={() => c().toggleBulletList().run()}><List className="h-4 w-4" /></Outil>
          <Outil titre="Liste numérotée" actif={s.ol} onClick={() => c().toggleOrderedList().run()}><ListOrdered className="h-4 w-4" /></Outil>
          <Sep />
          <Outil titre="Lien (Ctrl+K)" actif={s.lien || panneau === 'lien'} onClick={() => setPanneau(panneau === 'lien' ? null : 'lien')}><Link2 className="h-4 w-4" /></Outil>
          {!compact && <Outil titre="Photo dans le texte" onClick={() => setPanneau('photo')}><IcImage className="h-4 w-4" /></Outil>}
          {!compact && <Outil titre="Insérer un tableau" disabled={s.tableau} onClick={() => c().insertTable({ rows: 3, cols: 2, withHeaderRow: true }).run()}><IcTable className="h-4 w-4" /></Outil>}
          <Outil titre="Caractères spéciaux" actif={panneau === 'car'} onClick={() => setPanneau(panneau === 'car' ? null : 'car')}><Omega className="h-4 w-4" /></Outil>
          <Outil titre="Effacer la mise en forme" onClick={() => c().unsetAllMarks().setParagraph().aligner('left').run()}><Eraser className="h-4 w-4" /></Outil>
        </div>
        {s.tableau && <BarreTableau editor={editor} s={s} />}
        {s.photo && <BarrePhoto editor={editor} />}
        {panneau === 'car' && <div className="flex flex-wrap gap-1 border-t border-nuit-100/70 bg-nuit-50/50 p-1.5">
          {CARACTERES.map((x) => <button key={x} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => c().insertContent(x).run()} className="h-8 min-w-8 rounded border border-nuit-100 bg-white px-1.5 font-serif text-base hover:border-or" title={'Insérer ' + x.trim()}>{x.trim() || '␣'}</button>)}
        </div>}
        {panneau === 'lien' && <PanneauLien editor={editor} onFermer={() => setPanneau(null)} />}
      </div>}
      <EditorContent editor={editor} />
      {panneau === 'photo' && <Phototheque onFermer={() => setPanneau(null)} onChoisir={(p) => { c().insererFigure({ src: p.src, alt: p.alt || '', position: 'droite', taille: 'demi' }).run(); setPanneau(null) }} />}
    </div>
  )
}

function BarreTableau({ editor, s }) {
  const c = () => editor.chain().focus()
  return <div className="flex items-center gap-0.5 overflow-x-auto border-t border-nuit-100/70 bg-or-50/40 px-1 py-1 text-xs sm:flex-wrap">
    <span className="shrink-0 px-1 font-semibold text-or-800">Tableau</span>
    <Outil large titre="Ligne au-dessus" onClick={() => c().addRowBefore().run()}><Rows3 className="h-3.5 w-3.5" />+ dessus</Outil>
    <Outil large titre="Ligne en dessous" onClick={() => c().addRowAfter().run()}><Rows3 className="h-3.5 w-3.5" />+ dessous</Outil>
    <Outil large titre="Colonne avant" onClick={() => c().addColumnBefore().run()}><Columns3 className="h-3.5 w-3.5" />+ avant</Outil>
    <Outil large titre="Colonne après" onClick={() => c().addColumnAfter().run()}><Columns3 className="h-3.5 w-3.5" />+ après</Outil>
    <Sep />
    <Outil large titre="Supprimer la ligne" onClick={() => c().deleteRow().run()}><Trash2 className="h-3.5 w-3.5" />ligne</Outil>
    <Outil large titre="Supprimer la colonne" onClick={() => c().deleteColumn().run()}><Trash2 className="h-3.5 w-3.5" />colonne</Outil>
    <Sep />
    <Outil large titre="Fusionner les cellules sélectionnées" disabled={!s.peutFusionner} onClick={() => c().mergeCells().run()}><Merge className="h-3.5 w-3.5" />Fusionner</Outil>
    <Outil large titre="Scinder la cellule" disabled={!s.peutScinder} onClick={() => c().splitCell().run()}><Split className="h-3.5 w-3.5" />Scinder</Outil>
    <Outil large titre="Première ligne en en-tête (oui / non)" onClick={() => c().toggleHeaderRow().run()}>En-tête</Outil>
    <Sep />
    <Outil large titre="Supprimer le tableau" onClick={() => c().deleteTable().run()}><Trash2 className="h-3.5 w-3.5 text-red-700" /><span className="text-red-700">Tableau</span></Outil>
    <span className="shrink-0 px-1 text-[11px] text-nuit-600/70">Glissez le bord d'une colonne pour la largeur ; Maj+clic pour sélectionner plusieurs cellules.</span>
  </div>
}

function BarrePhoto({ editor }) {
  const a = editor.getAttributes('figure')
  const [changer, setChanger] = useState(false)
  const maj = (x) => editor.chain().updateAttributes('figure', x).run()
  const B = ({ actif, onClick, children }) => <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={onClick} className={`rounded px-2 py-1 ${actif ? 'bg-nuit text-white' : 'hover:bg-white'}`}>{children}</button>
  return <div className="space-y-1.5 border-t border-nuit-100/70 bg-or-50/40 p-2 text-xs">
    <div className="flex flex-wrap items-center gap-1">
      <span className="font-semibold text-or-800">Photo</span>
      <span className="ml-1 text-nuit-600">Place :</span>{[['gauche', 'À gauche'], ['centre', 'Centrée'], ['droite', 'À droite']].map(([v, t]) => <B key={v} actif={a.position === v} onClick={() => maj({ position: v })}>{t}</B>)}
      <span className="ml-1 text-nuit-600">Taille :</span>{[['quart', '¼'], ['demi', '½'], ['pleine', 'Pleine largeur']].map(([v, t]) => <B key={v} actif={a.taille === v} onClick={() => maj({ taille: v })}>{t}</B>)}
      <button type="button" className="ml-auto rounded px-2 py-1 hover:bg-white" onClick={() => setChanger(true)}>Changer</button>
      <button type="button" className="rounded px-2 py-1 text-red-700 hover:bg-white" onClick={() => editor.chain().focus().deleteSelection().run()}>Supprimer</button>
    </div>
    <div className="grid gap-1.5 sm:grid-cols-3">
      <input className="champ py-1 text-xs" placeholder="Légende (facultatif)" value={a.legende || ''} onChange={(e) => maj({ legende: e.target.value })} />
      <input className="champ py-1 text-xs" placeholder="Texte alternatif (ce que montre la photo)" value={a.alt || ''} onChange={(e) => maj({ alt: e.target.value })} />
      <ChampLien valeur={a.lien} onChange={(lien) => maj({ lien })} placeholder="Lien au clic (facultatif)" />
    </div>
    {changer && <Phototheque onFermer={() => setChanger(false)} onChoisir={(p) => { maj({ src: p.src, alt: a.alt || p.alt || '' }); setChanger(false) }} />}
  </div>
}

function PanneauLien({ editor, onFermer }) {
  const notifier = useNotif()
  const ancres = useContext(CtxAncres)
  const a = editor.getAttributes('link')
  const [href, setHref] = useState(a.href || '')
  const [onglet, setOnglet] = useState(a.target === '_blank')
  const [forme, setForme] = useState(/btn-plein/.test(a.class || '') ? 'plein' : /btn/.test(a.class || '') ? 'bouton' : 'lien')
  const [envoi, setEnvoi] = useState(false)
  const externe = /^https?:/.test(href) && !/croix-glorieuse\.org/.test(href)
  const valider = () => {
    const h = href.trim()
    if (!h) { editor.chain().focus().extendMarkRange('link').unsetLink().run(); onFermer(); return }
    const attrs = { href: h, target: onglet || externe || /^\/fichiers\//.test(h) ? '_blank' : null, rel: onglet || externe ? 'noopener' : null, class: forme === 'plein' ? 'btn btn-plein' : forme === 'bouton' ? 'btn' : null }
    const ch = editor.chain().focus()
    if (editor.state.selection.empty && !editor.isActive('link')) {
      const t = editor.state.doc.textBetween(Math.max(0, editor.state.selection.from - 0), editor.state.selection.to) || h.replace(/^mailto:|^tel:|^https?:\/\//, '').replace(/^\/fichiers\//, '').replace(/^#/, '')
      ch.insertContent({ type: 'text', text: t, marks: [{ type: 'link', attrs }] }).run()
    } else ch.extendMarkRange('link').setLink(attrs).run()
    onFermer()
  }
  const envoyer = async (f) => {
    if (!f) return
    if (f.size > 15 * 1024 * 1024) { notifier('Fichier trop lourd (15 Mo au plus).', 'erreur'); return }
    setEnvoi(true)
    try { const r = await siteApi('envoyer', { dossier: 'fichiers', nom: f.name, base64: await blobEnBase64(f) }); setHref(r.src); setOnglet(true) }
    catch (e) { notifier(e.message, 'erreur') } finally { setEnvoi(false) }
  }
  return <div className="space-y-2 border-t border-nuit-100/70 bg-or-50/40 p-2">
    <ChampLien valeur={href} onChange={setHref} autoFocus placeholder="Page du site, adresse web, mail, téléphone…" />
    <div className="flex flex-wrap items-center gap-2 text-xs">
      {ancres.length > 0 && <select className="champ w-auto py-1 text-xs" value="" onChange={(e) => e.target.value && setHref('#' + e.target.value)}>
        <option value="">Vers un endroit de la page…</option>{ancres.map((x) => <option key={x.id} value={x.id}>{x.texte}</option>)}</select>}
      <label className="btn-clair cursor-pointer py-1 text-xs">{envoi ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}Vers un fichier<input type="file" hidden accept=".pdf,.doc,.docx,.odt,.xls,.xlsx,.ppt,.pptx,.mp3,.jpg,.png" onChange={(e) => envoyer(e.target.files[0])} /></label>
      <label className="flex items-center gap-1"><input type="checkbox" checked={onglet || externe} disabled={externe} onChange={(e) => setOnglet(e.target.checked)} />Nouvel onglet{externe && ' (site extérieur)'}</label>
      <span className="ml-auto flex items-center gap-1">Forme :
        {[['lien', 'Lien'], ['bouton', 'Bouton'], ['plein', 'Bouton plein']].map(([v, t]) => <button key={v} type="button" onClick={() => setForme(v)} className={`rounded-full border px-2 py-0.5 ${forme === v ? 'border-nuit bg-nuit text-white' : 'border-nuit-100 bg-white'}`}>{t}</button>)}</span>
    </div>
    <div className="flex justify-end gap-2">
      {a.href && <button type="button" className="btn-clair py-1" onClick={() => { editor.chain().focus().extendMarkRange('link').unsetLink().run(); onFermer() }}><Unlink className="h-4 w-4" />Retirer le lien</button>}
      <button type="button" className="btn-clair py-1" onClick={onFermer}>Annuler</button>
      <button type="button" className="btn-principal py-1" onClick={valider}>Valider</button>
    </div>
  </div>
}
