// Extensions TipTap propres au site : marques (couleur, taille, latin, petites capitales), alignement par classe,
// photo dans le texte (figure), typographie française à la frappe. Le HTML produit est celui que le site affiche.
import { Extension, InputRule, Mark, Node, mergeAttributes } from '@tiptap/core'
import { urlImage } from './Champs.jsx'

const NB = ' '
export const ancre = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60)

/** Marque portée par une classe de <span> (une seule valeur parmi une liste, ou simple présence). */
function marqueClasse(nom, valeurs) {
  return Mark.create({
    name: nom,
    addAttributes() { return valeurs ? { v: { default: valeurs[0] } } : {} },
    parseHTML() {
      return [{ tag: 'span', getAttrs: (el) => {
        if (!valeurs) return el.classList.contains(nom) ? {} : false
        const v = valeurs.find((x) => el.classList.contains(x)); return v ? { v } : false
      } }]
    },
    renderHTML({ HTMLAttributes, mark }) { return ['span', { class: valeurs ? mark.attrs.v : nom }, 0] },
  })
}
export const Couleur = marqueClasse('couleur', ['c-bordeaux', 'c-or', 'c-gris'])
export const Taille = marqueClasse('taille', ['t-grand', 't-petit'])
export const Latin = marqueClasse('latin')
export const PetitesCapitales = marqueClasse('pcap')

/** Alignement (gauche par défaut, centré, à droite, justifié) : classe a-centre / a-droite / a-justifie. */
const CLASSES_ALIGN = { center: 'a-centre', right: 'a-droite', justify: 'a-justifie' }
export const Alignement = Extension.create({
  name: 'alignement',
  addGlobalAttributes() {
    return [{
      types: ['paragraph', 'heading'],
      attributes: {
        align: {
          default: null,
          parseHTML: (el) => Object.keys(CLASSES_ALIGN).find((k) => el.classList.contains(CLASSES_ALIGN[k])) || (['center', 'right', 'justify'].includes(el.style.textAlign) ? el.style.textAlign : null) || (el.getAttribute('align') === 'center' ? 'center' : null),
          renderHTML: (a) => (a.align && CLASSES_ALIGN[a.align] ? { class: CLASSES_ALIGN[a.align] } : {}),
        },
      },
    }]
  },
  addCommands() {
    return {
      aligner: (v) => ({ commands }) => ['paragraph', 'heading'].map((t) => commands.updateAttributes(t, { align: v === 'left' ? null : v })).some(Boolean),
    }
  },
})

/** Ancre sur les intertitres (id calculé à l'affichage par le site ; ici pour proposer les liens « vers un endroit de la page »). */

/** Photo dans le texte : <figure class="f-img f-gauche f-demi"><a?><img></a?><figcaption?></figure> */
export const Figure = Node.create({
  name: 'figure',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    return { src: { default: '' }, alt: { default: '' }, legende: { default: '' }, lien: { default: '' }, position: { default: 'centre' }, taille: { default: 'demi' } }
  },
  parseHTML() {
    return [
      { tag: 'figure', getAttrs: (el) => {
        const img = el.querySelector('img'); if (!img || /^data:/.test(img.getAttribute('src') || '')) return false
        const cl = el.classList
        return { src: img.getAttribute('src'), alt: img.getAttribute('alt') || '', legende: el.querySelector('figcaption')?.textContent || '', lien: el.querySelector('a')?.getAttribute('href') || '',
          position: ['gauche', 'droite', 'centre'].find((p) => cl.contains('f-' + p)) || 'centre', taille: ['quart', 'demi', 'pleine'].find((p) => cl.contains('f-' + p)) || 'demi' }
      } },
      { tag: 'img[src]', getAttrs: (el) => (/^(\/images\/|https:)/.test(el.getAttribute('src') || '') ? { src: el.getAttribute('src'), alt: el.getAttribute('alt') || '' } : false) },
    ]
  },
  renderHTML({ node }) {
    const a = node.attrs, img = ['img', { src: a.src, alt: a.alt || '' }]
    return ['figure', { class: `f-img f-${a.position} f-${a.taille}` }, a.lien ? ['a', { href: a.lien }, img] : img, ...(a.legende ? [['figcaption', {}, a.legende]] : [])]
  },
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('figure')
      const maj = (n) => {
        const a = n.attrs
        dom.className = `f-img f-${a.position} f-${a.taille}`
        dom.innerHTML = ''
        const img = document.createElement('img'); img.src = urlImage(a.src); img.alt = a.alt || ''; img.draggable = false
        dom.appendChild(img)
        if (a.legende) { const c = document.createElement('figcaption'); c.textContent = a.legende; dom.appendChild(c) }
        if (a.lien) { const l = document.createElement('span'); l.className = 'f-lien'; l.textContent = '🔗 ' + a.lien; dom.appendChild(l) }
      }
      maj(node)
      return { dom, update: (n) => { if (n.type.name !== 'figure') return false; maj(n); return true } }
    }
  },
  addCommands() {
    // La photo se place avant le paragraphe où se trouve le curseur (sans le couper en deux)
    return { insererFigure: (attrs) => ({ state, commands }) => { const $f = state.selection.$from; const pos = $f.depth ? $f.before(1) : $f.pos; return commands.insertContentAt(pos, { type: 'figure', attrs }) } }
  },
})

/** Typographie française à la frappe : « », ’, …, espace insécable avant ; : ! ? */
export const Typographie = Extension.create({
  name: 'typographie',
  addInputRules() {
    const regle = (find, fn) => new InputRule({ find, handler: ({ state, range, match }) => { state.tr.insertText(fn(match), range.from, range.to) } })
    return [
      regle(/\.\.\.$/, () => '…'),
      regle(/(^|[\s(\[« ])"$/, (m) => m[1] + '«' + NB),
      regle(/([^\s(\[« ])"$/, (m) => m[1] + NB + '»'),
      regle(/([A-Za-zÀ-ÿ])'$/, (m) => m[1] + '’'),
      regle(/ ([;:!?])$/, (m) => NB + m[1]),
      regle(/([^\s \d/:;!?])([;!?])$/, (m) => m[1] + NB + m[2]),
      regle(/--$/, () => '—'),
    ]
  },
})

export const CARACTERES = ['« ', ' »', '’', '…', '—', '–', '✠', '℣', '℟', '†', '‡', '✝', 'œ', 'Œ', 'æ', 'Æ', 'É', 'È', 'Ê', 'À', 'Ç', 'Ô', 'ǽ', '°', '€', '§', '½', '¼', '¾', 'ᵉ', 'ʳ', 'ᵈ', '·', '•', '×']
export { mergeAttributes }
