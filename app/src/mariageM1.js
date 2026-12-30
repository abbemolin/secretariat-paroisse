// Dossier administratif en vue du mariage (formulaire M 1, 4 pages A4) :
// rubriques de l'écran de saisie, valeurs par défaut et formulaire redessiné pour l'impression.
// Les valeurs vivent dans les informations du dossier (infos) ; les documents reçus dans documents.

const e = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export const PERSONNES = [['fiance', 'Le fiancé'], ['fiancee', 'La fiancée']]
const F = (p) => p === 'fiancee'   // accords au féminin

/** « 12 juin 2027 » ; un texte qui n'est pas une date est rendu tel quel. */
export function dateLongue(s) {
  if (!s) return ''
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return String(s)
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12)
  if (Number.isNaN(d.getTime())) return String(s)
  return `${d.getDate() === 1 ? '1er' : d.getDate()} ${d.toLocaleDateString('fr-FR', { month: 'long' })} ${d.getFullYear()}`
}
const heureDe = (iso) => {
  if (!iso || String(iso).length < 16) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : `${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}`
}
const jourLocal = (iso) => {
  if (!iso) return ''
  if (String(iso).length === 10) return iso
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const nomComplet = (prenoms, nom) => [String(prenoms || '').trim(), String(nom || '').trim().toUpperCase()].filter(Boolean).join(' ')

// ─────────────────────────── Rubriques de l'écran ───────────────────────────
// type : texte · date · lignes (n lignes) · ouinon · case · doc (document du dossier : case « reçu »)
const C = (cle, label, type = 'texte', extra = {}) => ({ cle, label, type, ...extra })

/** Documents « dans tous les cas » : ce sont ceux de la liste du dossier (types.js). */
export const DOCS_M1 = {
  naissance: ['naissance_fiance', 'naissance_fiancee'], bapteme: ['bapteme_fiance', 'bapteme_fiancee'],
  intention: ['intention_fiance', 'intention_fiancee'], civil: 'civil'
}

/** Rubriques 6 à 11 d'un fiancé (p = 'fiance' | 'fiancee'). fiances : modifiable par les fiancés dans leur lien. */
export const rubriquesPersonne = (p) => {
  const f = F(p), k = (c) => `${p}_${c}`
  return [
    { n: 6, titre: 'État civil', fiances: true, champs: [
      C(k('prenoms'), 'Prénoms'), C(k('nom'), 'NOM'), C(k('pere'), f ? 'Fille de' : 'Fils de', 'texte', { aide: 'Prénom et nom du père' }),
      C(k('mere'), 'et de', 'texte', { aide: 'Prénom et nom de jeune fille de la mère' }),
      C(k('naissance_date'), f ? 'Née le' : 'Né le', 'date'), C(k('naissance_lieu'), 'à'), C(k('profession'), 'Profession'),
      C(k('domicile'), f ? 'Domiciliée à' : 'Domicilié à'), C(k('domicile_depuis'), 'depuis'),
      C(k('domiciles_anterieurs'), 'Domiciles antérieurs', 'lignes', { n: 2 }), C(k('domicile_futur'), 'Domicile futur du nouveau foyer'),
      C(`naissance_${p}`, 'Acte de naissance au dossier', 'doc')
    ] },
    { n: 7, titre: 'Situation', fiances: true, champs: [
      C(k('celibataire'), 'Célibataire', 'ouinon'), C(k('conjoint_civil'), f ? 'Épouse civile de' : 'Époux civil de'),
      C(k('veuf_de'), f ? 'Veuve de' : 'Veuf de'), C(k('veuf_mariage_date'), f ? 'épousé le' : 'épousée le', 'date'), C(k('veuf_mariage_lieu'), 'à'),
      C(k('veuf_deces_date'), f ? 'décédé le' : 'décédée le', 'date'), C(k('veuf_deces_lieu'), 'à'),
      C('civil', 'Certificat de mariage civil', 'doc'), C(`doc_deces_${p}`, 'Acte de décès', 'case')
    ] },
    { n: 8, titre: 'Divorce civil', fiances: true, champs: [
      C(k('divorce_de'), f ? 'Divorcée civile de' : 'Divorcé civil de'), C(k('divorce_mariage_date'), f ? 'épousé le' : 'épousée le', 'date'),
      C(k('divorce_mairie'), 'à la mairie de'), C(k('divorce_date'), 'divorce prononcé le', 'date'),
      C(k('enquete_civil'), 'Enquête de mariage seulement civil', 'case', { pretre: true })
    ] },
    { n: 9, titre: 'État religieux', fiances: true, champs: [
      C(k('religion'), 'Religion'), C(k('bapteme_date'), f ? 'Baptisée le' : 'Baptisé le', 'date'),
      C(k('bapteme_eglise'), 'Église du baptême'), C(k('bapteme_paroisse'), 'Paroisse du baptême'),
      C(k('bapteme_cp'), 'Code postal'), C(k('bapteme_ville'), 'Ville'), C(k('bapteme_diocese'), 'Diocèse', 'texte', { pretre: true }),
      C(k('parents_domicile'), 'Parents domiciliés à l\'époque', 'texte', { aide: 'Pour la demande d\'acte de baptême' }),
      C(k('confirme'), f ? 'Confirmée' : 'Confirmé', 'ouinon'), C(k('eucharistie'), f ? 'Admise à l\'Eucharistie' : 'Admis à l\'Eucharistie', 'ouinon'),
      C(k('catechumenat_date'), 'Catéchumène : entrée en catéchuménat le', 'date'), C(k('mariage_anterieur'), 'Mariage antérieur', 'ouinon'),
      C(k('bapteme_demande'), 'Acte de baptême demandé', 'case', { pretre: true }), C(`bapteme_${p}`, 'Acte de baptême reçu', 'doc'),
      C(k('autre_doc1'), 'Autre document (1)', 'case', { pretre: true }), C(k('autre_doc2'), 'Autre document (2)', 'case', { pretre: true }),
      C(k('enquete_non_mariage'), 'Enquête de non mariage religieux', 'case', { pretre: true })
    ] },
    { n: 10, titre: 'Points particuliers', champs: [
      C(k('pp_civil'), 'Mariage seulement civil – document', 'case'), C(k('pp_nullite'), 'Nullité ou dispense d\'un mariage antérieur – document', 'case'),
      C(k('pp_enfants'), 'Enfant(s) à charge d\'une précédente union – accord de l\'Ordinaire', 'case'),
      C(k('empechements'), 'Empêchements', 'ouinon'), C(k('empechements_lesquels'), 'Si oui, lesquels'), C(k('pp_dispenses'), 'Dispenses', 'case'),
      C(k('pp_mixte'), 'Mariage mixte – autorisation', 'case'), C(k('pp_mixte_sans_forme'), 'Mariage mixte sans forme canonique – dispense', 'case'),
      C(k('pp_mineur'), f ? 'Pour une mineure : autorisation de l\'Ordinaire du lieu' : 'Pour un mineur : autorisation de l\'Ordinaire du lieu', 'case')
    ] },
    { n: 11, titre: 'Attestation du prêtre ou diacre', note: 'Signature et sceau à la main, sur le papier.', champs: [
      C(k('attest_nom'), 'Je, soussigné'), C(k('attest_lieu'), 'À'), C(k('attest_date'), 'le', 'date')
    ] }
  ]
}

/** Rubriques communes. La date et l'heure (rubrique 1) sont celles de la célébration du dossier. */
export const RUBRIQUES_DEBUT = [
  { n: 1, titre: 'Le mariage', champs: [
    C('lieu_celebration', 'en l\'église (titulaire)'), C('paroisse_celebration', 'paroisse'), C('commune_celebration', 'commune'), C('diocese_celebration', 'diocèse')
  ] },
  { n: 3, titre: 'Préparation', champs: [
    C('prep_responsable', 'Responsable de la préparation (fonction et adresse)', 'lignes', { n: 2 }),
    C('prep_rencontres', 'Dates des rencontres avec les fiancés', 'lignes', { n: 3 }),
    C('bans_domicile', 'Bans : publication faite en la paroisse du domicile', 'case'),
    C('bans_demandee', 'Bans : publication demandée aux paroisses de…', 'case'), C('bans_paroisses', '… paroisses de'),
    C('bans_dispense', 'Bans : publication omise par dispense de l\'Ordinaire du lieu', 'case'),
    C('civil_prevu', 'Mariage civil, prévu le', 'date'), C('civil_date', 'déjà célébré le', 'date'), C('civil_mairie', 'à la mairie de'), C('civil_departement', 'département')
  ] },
  { n: 5, titre: 'Dossier à envoyer', champs: [C('envoyer_a', 'par l\'évêché à M. le Curé de', 'lignes', { n: 2 })] }
]
export const RUBRIQUES_FIN = [
  { n: 14, titre: 'Délégation éventuelle', note: 'Signature et sceau à la main, sur le papier.', champs: [
    C('deleg_nom', 'Je, soussigné (prénom et nom)'), C('deleg_fonction', 'Fonction dans la paroisse où le mariage sera célébré'),
    C('deleg_a', 'donne délégation à M. (titre, prénom et nom)'), C('deleg_lieu', 'À'), C('deleg_date', 'le', 'date')
  ] },
  { n: 2, titre: 'Après la célébration', numeros: '2 et 15', champs: [
    C('celebre_le', 'Mariage célébré le', 'date'), C('acte_numero', 'acte n°'),
    C('notif_date', 'Notifications faites le', 'date'), C('notif_chancellerie', 'à la chancellerie de l\'évêché de'), C('notif_eveche', 'et à l\'évêché de'),
    C('inscrit_date', 'Inscrit le', 'date'), C('inscrit_registre', 'au registre des baptêmes de', 'texte', { aide: 'Si l\'un des époux a été baptisé dans la paroisse du mariage' })
  ] }
]
/** Rubrique 4 : documents joints. Colonnes fiancé · commun · fiancée ; doc : document du dossier, sinon case de infos. */
export const DOCUMENTS_JOINTS = [
  { titre: 'Dans tous les cas', lignes: [
    { label: 'acte de naissance', fiance: ['doc', 'naissance_fiance'], fiancee: ['doc', 'naissance_fiancee'] },
    { label: 'acte de baptême', fiance: ['doc', 'bapteme_fiance'], fiancee: ['doc', 'bapteme_fiancee'] },
    { label: 'déclarations d\'intention', fiance: ['doc', 'intention_fiance'], fiancee: ['doc', 'intention_fiancee'] },
    { label: 'certificat de mariage civil', commun: ['doc', 'civil'] }
  ] },
  { titre: 'Dans certains cas', lignes: [
    { label: 'autorisation de célébrer hors de la paroisse des futurs', commun: ['case', 'doc_hors_paroisse'] },
    { label: 'autorisation de l\'Ordinaire du lieu', fiance: ['case', 'doc_ordinaire_fiance'], fiancee: ['case', 'doc_ordinaire_fiancee'] },
    { label: 'dispense(s) de', texte: 'dispense_de', fiance: ['case', 'doc_dispense_fiance'], fiancee: ['case', 'doc_dispense_fiancee'] },
    { label: 'acte de décès du précédent conjoint', fiance: ['case', 'doc_deces_fiance'], fiancee: ['case', 'doc_deces_fiancee'] },
    { label: 'certificat d\'état libre', fiance: ['case', 'doc_libre_fiance'], fiancee: ['case', 'doc_libre_fiancee'] }
  ] }
]

// ─────────────────────────── Valeurs par défaut ───────────────────────────

const FONCTIONS = { cure: 'curé', vicaire: 'vicaire', diacre: 'diacre', secretaire: 'secrétaire', admin: '' }

/**
 * Ce que l'appli écrit toute seule tant que le champ n'a pas été touché.
 * ctx : { reglages, utilisateurs } ; d : le dossier (infos, etapes, rencontres, date_celebration, responsable).
 */
export function defautsM1(d, ctx = {}) {
  const r = ctx.reglages || {}, i = d.infos || {}, etapes = d.etapes || {}
  const resp = (ctx.utilisateurs || []).find((u) => u.id === d.responsable)
  const dates = [...(d.rencontres || []).map((x) => x.date), etapes.rdv?.fait ? etapes.rdv.date : '']
    .map(jourLocal).filter(Boolean).filter((x, k, t) => t.indexOf(x) === k).sort().map(dateLongue)
  const anciens = String(i.temoins || '').split('\n').map((x) => x.trim()).filter(Boolean)
  const lieu = (p) => [i[`${p}_bapteme`]].filter(Boolean).join('')
  const def = {
    lieu_celebration: r.eglise || 'Saint-Louis', paroisse_celebration: r.paroisse_courte || r.paroisse || '', commune_celebration: r.commune || '', diocese_celebration: r.diocese || '',
    prep_responsable: resp ? [[resp.nom, FONCTIONS[resp.role]].filter(Boolean).join(', '), r.adresse || ''].filter(Boolean).join('\n') : '',
    prep_rencontres: dates.join(', '),
    celebre_le: etapes.celebration?.fait ? jourLocal(d.date_celebration) : '',
    notif_date: etapes.notifications?.fait ? jourLocal(etapes.notifications.date) : '',
    notif_chancellerie: etapes.notifications?.fait ? r.diocese || '' : '',
    temoins_anciens: anciens
  }
  for (const [p] of PERSONNES) {
    def[`${p}_attest_nom`] = resp ? resp.nom : ''
    def[`${p}_attest_lieu`] = r.commune || ''
    def[`${p}_bapteme_paroisse`] = lieu(p)   // ancien champ libre « Baptême (paroisse, date) »
  }
  return def
}
/** Champs partagés avec le reste du dossier : vides, ils reprennent la valeur par défaut. */
const PARTAGES = new Set(['lieu_celebration', 'commune_celebration', 'diocese_celebration', 'acte_numero'])
/** Valeur affichée d'un champ : celle du dossier, sinon la valeur par défaut. */
export function valeurM1(infos, defauts, cle) {
  const v = infos?.[cle]
  if (v === undefined || v === null || (v === '' && PARTAGES.has(cle))) return defauts?.[cle] ?? ''
  return v
}

/** Témoins inscrits par fiancé : [{ de: 'fiance' | 'fiancee', prenoms, nom }]. À défaut, l'ancien champ libre « Témoins ». */
export function temoinsM1(infos, defauts) {
  const liste = Array.isArray(infos?.temoins_liste) ? infos.temoins_liste : null
  if (liste) return liste
  return (defauts?.temoins_anciens || []).map((t, k) => ({ de: k % 2 ? 'fiancee' : 'fiance', prenoms: t, nom: '' }))
}

/**
 * Ce qu'il manque encore au dossier, d'un coup d'œil : état religieux et baptême ; témoins et pièces
 * (actes de naissance et de baptême, déclarations d'intention). Le reste du formulaire n'est pas signalé.
 * Renvoie [{ p: 'fiance' | 'fiancee', quoi, vers: rubrique de l'écran, note }]. Un catéchumène n'a ni baptême ni acte de baptême à fournir.
 */
export function manquesM1(d, def) {
  const i = d.infos || {}, docs = d.documents || {}, m = []
  const g = (c) => String(valeurM1(i, def, c) ?? '').trim()
  const temoins = temoinsM1(i, def)
  for (const [p] of PERSONNES) {
    const k = (c) => `${p}_${c}`
    const manque = (quoi, n, note = '') => m.push({ p, quoi, note, vers: typeof n === 'string' ? n : `m1-${p}-${n}` })
    const catechumene = !!g(k('catechumenat_date'))
    if (!g(k('religion'))) manque('religion', 9)
    if (!catechumene) {
      if (!g(k('bapteme_date'))) manque('date du baptême', 9)
      if (!(g(k('bapteme_eglise')) || g(k('bapteme_paroisse'))) || !g(k('bapteme_ville'))) manque('église et ville du baptême', 9)
      if (!g(k('confirme'))) manque('confirmation', 9)
      if (!g(k('eucharistie'))) manque('eucharistie', 9)
    }
    if (!g(k('celibataire'))) manque('célibataire', 7)
    if (!temoins.some((t) => t.de === p && (String(t.prenoms || '').trim() || String(t.nom || '').trim()))) manque('témoin', 'm1-13')
    const piece = (cle, quoi, n, note) => { const x = docs[cle] || {}; if (!x.recu) manque(quoi, n, x.a_verifier ? 'déposé, à vérifier' : note) }
    piece(`naissance_${p}`, 'acte de naissance', 6)
    if (!catechumene) piece(`bapteme_${p}`, 'acte de baptême', 9, g(k('bapteme_demande')) ? 'demandé' : '')
    piece(`intention_${p}`, 'déclaration d\'intention', 'm1-4')
  }
  return m
}

// ─────────────────────────── Formulaire imprimable ───────────────────────────

const STYLE = `
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; color: #1a1a1a; font-size: 9.6pt; }
  .page { width: 210mm; height: 297mm; padding: 11mm 15mm 10mm 17mm; position: relative; overflow: hidden; page-break-after: always; break-after: page; }
  .page:last-child { page-break-after: auto; break-after: auto; }
  .r { color: #dc2a4d; }
  .l { display: flex; align-items: flex-end; gap: 1.6mm; height: 5.9mm; white-space: nowrap; }
  .v { flex: 1 1 0; min-width: 0; border-bottom: 0.25mm solid #e0607a; height: 5.9mm; padding: 0 1mm; display: flex; align-items: flex-end;
       color: #14306e; font-size: 10pt; line-height: 1.2; position: relative; }
  .v > span { white-space: nowrap; overflow: hidden; text-overflow: clip; max-width: 100%; }
  .v.pt { border-bottom: 0.3mm dotted #444; }
  .sous { position: absolute; left: 1mm; bottom: -3.1mm; font-size: 5.6pt; color: #1a1a1a; font-style: italic; }
  .num { position: absolute; left: -11mm; font-weight: bold; font-size: 14pt; color: #1a1a1a; line-height: 1; }
  .rub { position: relative; }
  h2 { font-size: 11.5pt; margin: 0; color: #dc2a4d; letter-spacing: .2px; line-height: 6mm; }
  hr { border: 0; border-top: 0.45mm solid #1a1a1a; margin: 2.2mm -6mm 2.2mm -11mm; }
  .cb { display: inline-flex; width: 2.9mm; height: 2.9mm; border: 0.25mm solid #333; align-items: center; justify-content: center; font-size: 8.5pt; line-height: 1;
        color: #14306e; font-weight: bold; vertical-align: middle; flex: none; }
  .on { display: inline-block; padding: 0.2mm 1.3mm; border: 0.35mm solid transparent; border-radius: 50%; }
  .on.sel { border-color: #14306e; }
  .petit { font-size: 6.2pt; }
  .val { color: #14306e; font-size: 10pt; }
  @media screen { body { background: #e9e6df; } .page { background: #fff; margin: 0 auto 6mm; box-shadow: 0 2px 12px rgba(0,0,0,.15); } }
  @media print { .page { margin: 0; box-shadow: none; } }
`
const val = (t, sous) => `<span class="v"><span>${e(t)}</span>${sous ? `<i class="sous">${sous}</i>` : ''}</span>`
const lab = (t, style = '') => `<span${style ? ` style="${style}"` : ''}>${t}</span>`
const L = (...parts) => `<div class="l">${parts.join('')}</div>`
const cb = (on) => `<span class="cb">${on ? '×' : ''}</span>`
const ouiNon = (v) => `<span class="on${v === 'oui' ? ' sel' : ''}">OUI</span> - <span class="on${v === 'non' ? ' sel' : ''}">NON</span>`

/** Répartit un texte sur n lignes d'environ `largeur` caractères (les retours à la ligne sont respectés). */
export function repartir(texte, n, largeur = 70) {
  const lignes = []
  for (const par of String(texte || '').split('\n')) {
    let courant = ''
    for (const mot of par.split(/\s+/).filter(Boolean)) {
      if (courant && (courant + ' ' + mot).length > largeur) { lignes.push(courant); courant = mot } else courant = courant ? courant + ' ' + mot : mot
    }
    if (courant) lignes.push(courant)
  }
  if (lignes.length > n) lignes.splice(n - 1, lignes.length - n + 1, lignes.slice(n - 1).join(' '))
  while (lignes.length < n) lignes.push('')
  return lignes
}

function pagePersonne(p, v) {
  const f = F(p), g = (c) => v[`${p}_${c}`] ?? '', d = (c) => dateLongue(g(c))
  const droite = (h, contenu) => `<div style="height:${h}mm;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;font-weight:bold;font-size:8.6pt;gap:1.4mm">${contenu}</div>`
  const bapteme = [g('bapteme_eglise'), g('bapteme_paroisse'), [g('bapteme_cp'), g('bapteme_ville')].filter(Boolean).join(' ')].filter(Boolean).join(', ')
  const pp = (texte) => `<div class="l" style="height:5.2mm"><span style="flex:1">${texte}</span></div>`
  const ppd = (lib, on) => `<div class="l" style="height:5.2mm;justify-content:space-between;padding:0 3mm 0 3.5mm">${lib ? `<span>${lib}</span>${cb(on)}` : ''}</div>`
  const ant = repartir(g('domiciles_anterieurs'), 2, 52)
  return `<div class="page" style="padding-top:8mm">
    <div style="text-align:center;font-weight:bold;font-size:13pt;letter-spacing:.4px;margin-bottom:0.5mm">${f ? 'LA FIANCÉE' : 'LE FIANCÉ'}</div>
    <div style="display:grid;grid-template-columns:1fr 42mm">
      <div style="padding-right:3mm">
        <div class="rub"><span class="num" style="top:0.6mm">6</span><h2>ÉTAT CIVIL</h2></div>
        ${L(lab('Prénoms'), val(g('prenoms')))}${L(lab('NOM'), val(String(g('nom')).toUpperCase()))}
        ${L(lab(f ? 'Fille de' : 'Fils de'), val(g('pere')))}${L(lab('et de'), val(g('mere')))}
        ${L(lab(f ? 'Née le' : 'Né le'), val(d('naissance_date')))}${L(lab('à'), val(g('naissance_lieu')))}
        ${L(lab('Profession'), val(g('profession')))}${L(lab(f ? 'Domiciliée à' : 'Domicilié à'), val(g('domicile')))}
        ${L(lab('depuis'), val(g('domicile_depuis')))}${L(lab('Domiciles antérieurs'), val(ant[0]))}${L(val(ant[1]))}
        <div style="height:1.6mm"></div>${L(lab('Domicile futur du nouveau foyer'), val(g('domicile_futur')))}
        <div style="height:2mm"></div>
        <div class="rub"><span class="num" style="top:0.3mm">7</span>${L(lab('Célibataire :'), lab(ouiNon(g('celibataire'))))}</div>
        ${L(lab(f ? 'Épouse civile de' : 'Époux civil de'), val(g('conjoint_civil')))}${L(lab(f ? 'Veuve de' : 'Veuf de'), val(g('veuf_de')))}
        ${L(lab(f ? 'épousé le' : 'épousée le'), val(d('veuf_mariage_date')), lab('à'), val(g('veuf_mariage_lieu')))}
        ${L(lab(f ? 'décédé le' : 'décédée le'), val(d('veuf_deces_date')), lab('à'), val(g('veuf_deces_lieu')))}
        <div style="height:2mm"></div>
        <div class="rub"><span class="num" style="top:0.3mm">8</span>${L(lab(f ? 'Divorcée civile de' : 'Divorcé civil de'), val(g('divorce_de')))}</div>
        ${L(lab(f ? 'épousé le' : 'épousée le'), val(d('divorce_mariage_date')))}${L(lab('à la mairie de'), val(g('divorce_mairie')))}
        ${L(lab('divorce prononcé le'), val(d('divorce_date')))}
      </div>
      <div style="border-left:0.45mm solid #1a1a1a">
        ${droite(77, `<span>Acte de naissance</span><span style="font-weight:normal;margin-top:3mm">au dossier</span><span style="margin-top:3mm">${cb(v.docs[`naissance_${p}`])}</span>`)}
        ${droite(32, `<span>Certificat<br>de mariage civil</span>${cb(v.docs.civil)}<span>Acte de décès</span>${cb(v[`doc_deces_${p}`])}`)}
        ${droite(27, `<span>Enquête de mariage<br>seulement civil</span>${cb(g('enquete_civil'))}`)}
      </div>
    </div>
    <hr style="margin-top:1mm">
    <div style="display:grid;grid-template-columns:1fr 42mm">
      <div style="padding-right:3mm">
        <div class="rub"><span class="num" style="top:0.6mm">9</span>${L('<h2 style="display:inline">ÉTAT RELIGIEUX :</h2>', lab('Religion'), val(g('religion')))}</div>
        ${L(lab(f ? 'Baptisée le' : 'Baptisé le'), val(d('bapteme_date')))}${L(lab('Paroisse'), val(bapteme))}${L(lab('Diocèse'), val(g('bapteme_diocese')))}
        ${L(lab(f ? 'Confirmée :' : 'Confirmé :', 'width:31mm'), lab(ouiNon(g('confirme'))))}
        ${L(lab(f ? 'Admise à l\'Eucharistie :' : 'Admis à l\'Eucharistie :'), lab(ouiNon(g('eucharistie'))))}
        ${L(lab('Catéchumène : entrée en Catéchuménat le'), val(d('catechumenat_date')))}
        ${L(lab('Mariage antérieur :', 'width:31mm'), lab(ouiNon(g('mariage_anterieur'))))}
      </div>
      <div style="border-left:0.45mm solid #1a1a1a">
        ${droite(48, `<span>Acte de baptême</span><span style="font-weight:normal">demandé ${cb(g('bapteme_demande'))}&nbsp; reçu ${cb(v.docs[`bapteme_${p}`])}</span>
          <span class="petit" style="font-weight:normal">(éventuellement<br>autres documents)</span>${cb(g('autre_doc1'))}${cb(g('autre_doc2'))}
          <span>Enquête de non<br>mariage religieux ${cb(g('enquete_non_mariage'))}</span>`)}
      </div>
    </div>
    <hr style="margin-top:0">
    <div style="display:grid;grid-template-columns:1fr 42mm">
      <div style="padding-right:3mm">
        <div class="rub"><span class="num" style="top:0.6mm;left:-12.5mm">10</span><h2>POINTS PARTICULIERS</h2></div>
        ${pp('- Mariage seulement civil')}${pp('- Nullité ou dispense d\'un mariage antérieur')}${pp('- Enfant(s) à charge d\'une précédente union')}
        <div class="l" style="height:5.2mm">${lab('- Empêchements :')}${lab(ouiNon(g('empechements')))}</div>
        <div class="l" style="height:5.2mm;padding-left:7mm">${lab('Si oui, lesquels :')}${val(g('empechements_lesquels'))}</div>
        ${pp('- Mariage mixte')}${pp('- Mariage mixte sans forme canonique')}${pp(f ? '- Pour une mineure : Autorisation de l\'Ordinaire du lieu' : '- Pour un mineur : Autorisation de l\'Ordinaire du lieu')}
      </div>
      <div style="border-left:0.45mm solid #1a1a1a;padding-top:6mm">
        ${ppd('Document', g('pp_civil'))}${ppd('Document', g('pp_nullite'))}${ppd('Accord de l\'Ordinaire', g('pp_enfants'))}${ppd('')}
        ${ppd('Dispenses', g('pp_dispenses'))}${ppd('Autorisation', g('pp_mixte'))}${ppd('Dispense', g('pp_mixte_sans_forme'))}${ppd('Autorisation', g('pp_mineur'))}
      </div>
    </div>
    <hr style="margin:0 -6mm 1.5mm -11mm">
    <div class="rub"><span class="num" style="top:0.6mm;left:-12.5mm">11</span><h2>ATTESTATION DU PRÊTRE OU DIACRE</h2></div>
    <div style="font-size:9.2pt;line-height:4.1mm;margin-top:1.5mm;text-align:justify">Je, soussigné <span class="val" style="display:inline-block;min-width:42mm;border-bottom:0.3mm dotted #444;padding:0 1mm">${e(g('attest_nom'))}</span>,
      après m'être assuré de l'exactitude des renseignements ci-dessus, atteste que je n'ai pas remarqué chez ${f ? 'la fiancée' : 'le fiancé'} d'éléments apparents contraires à la maturité et aux caractéristiques
      fondamentales du mariage : liberté du consentement, unité, indissolubilité, responsabilité d'époux et de parents.<br>N.B. : En cas de réserve, joindre un document confidentiel.</div>
    <div class="l" style="margin-top:2.5mm;padding-left:22mm">${lab('Sceau', 'font-size:6.2pt;margin-right:30mm;align-self:center')}${lab('A')}${val(g('attest_lieu'))}${lab('le')}<span class="v" style="flex:0 0 34mm"><span>${e(d('attest_date'))}</span><i class="sous">Signature</i></span></div>
  </div>`
}

/** v : valeurs à imprimer (voir valeursImpressionM1). Renvoie le document HTML complet, 4 pages. */
export function htmlM1(v) {
  const g = (c) => v[c] ?? '', d = (c) => dateLongue(g(c))
  const resp = repartir(g('prep_responsable'), 2, 62), renc = repartir(g('prep_rencontres'), 3, 58), bans = repartir(g('bans_paroisses'), 2, 34), env = repartir(g('envoyer_a'), 2, 60)
  const cas = (x) => (x ? cb(x[0] === 'doc' ? v.docs[x[1]] : g(x[1])) : '')
  const ligneDoc = (l, retrait) => `<tr><td style="padding-left:${retrait ? 9 : 4}mm"><div class="l" style="height:4.5mm">${lab(l.label)}${l.texte ? val(g(l.texte)) : '<span style="flex:1;border-bottom:0.25mm dotted #555;margin-bottom:0.9mm"></span>'}<span style="width:9mm"></span></div></td>
    <td class="c">${cas(l.fiance)}</td><td class="c">${cas(l.commun)}</td><td class="c">${cas(l.fiancee)}</td></tr>`
  const D = DOCUMENTS_JOINTS
  const tem = (de) => repartir(v.temoins.filter((t) => t.de === de).map((t) => nomComplet(t.prenoms, t.nom)).join(' ; '), 2, 78)
  const t1 = tem('fiance'), t2 = tem('fiancee')
  const page1 = `<div class="page">
    <div style="position:absolute;top:9mm;right:15mm;font-size:8pt">Form. <b>M 1</b></div>
    <div style="display:flex;justify-content:space-between;align-items:flex-start;margin:7mm 0 7mm -9mm">
      <div class="r" style="font-weight:bold;font-size:15.5pt;line-height:7.4mm;text-align:center;letter-spacing:.3px">DOSSIER ADMINISTRATIF<br>EN VUE DU MARIAGE</div>
      <div style="border:0.45mm solid #1a1a1a;padding:2.5mm 5mm 2mm 4mm;width:52mm;margin-top:2mm">
        <div class="l" style="height:5.4mm"><b style="font-size:14pt;margin-right:3mm;line-height:1">2</b>${lab('Mariage célébré', 'letter-spacing:.5px')}</div>
        <div class="l" style="height:5.4mm;padding-left:8mm">${lab('le')}${val(d('celebre_le'))}</div>
        <div class="l" style="height:5.4mm;padding-left:8mm">${lab('acte n°')}${val(g('acte_numero'))}</div>
      </div>
    </div>
    <div class="rub"><span class="num" style="top:0.8mm">1</span>
      ${L(lab('de'), val(g('de')))}${L(lab('et de'), val(g('et_de')))}
      ${L(lab('prévu le'), val(g('prevu_le')), lab('heure'), val(g('heure')))}
      ${L(lab('en l\'église'), val(g('lieu_celebration'), '(titulaire)'), lab('paroisse'), val(g('paroisse_celebration')))}
      <div style="height:1.2mm"></div>${L(lab('commune'), val(g('commune_celebration')), lab('diocèse'), val(g('diocese_celebration')))}
    </div>
    <hr>
    <div class="rub"><span class="num" style="top:0.6mm">3</span><h2>PRÉPARATION</h2></div>
    ${L(lab('Responsable de la préparation'), val(resp[0], '<span style="margin-left:60mm">(fonction et adresse)</span>'))}
    <div style="height:1.4mm"></div>${L(val(resp[1]))}<div style="height:1.6mm"></div>
    ${L(lab('Dates des rencontres avec les fiancés'), val(renc[0]))}
    <div class="l" style="padding-left:58mm">${val(renc[1])}</div><div class="l" style="padding-left:58mm">${val(renc[2])}</div>
    <div style="height:1.5mm"></div>${L(lab('Publication des bans :'))}
    <div class="l" style="padding-left:11mm">${lab('faite en la paroisse du domicile', 'width:83mm')}${cb(g('bans_domicile'))}</div>
    <div class="l" style="padding-left:11mm"><span style="width:83mm;display:flex;align-items:flex-end;gap:1.6mm;height:5.9mm">${lab('demandée aux paroisses de')}${val(bans[0])}</span>${cb(g('bans_demandee'))}</div>
    <div class="l" style="padding-left:52mm"><span style="width:42mm;display:flex;height:5.9mm">${val(bans[1])}</span></div>
    <div class="l" style="padding-left:11mm">${lab('omise par dispense de l\'Ordinaire du lieu', 'width:83mm')}${cb(g('bans_dispense'))}</div>
    ${L(lab('Mariage civil, prévu le'), val(d('civil_prevu')))}${L(lab('déjà célébré le'), val(d('civil_date')))}
    ${L(lab('à la mairie de'), val(g('civil_mairie')), lab('département'), val(g('civil_departement')))}
    <hr style="margin-bottom:0">
    <style>.dj{width:calc(100% + 6mm);border-collapse:collapse;margin-right:-6mm}.dj td{padding:0;vertical-align:middle}.dj .c{width:27mm;text-align:center;border-left:0.3mm solid #1a1a1a}.dj th{font-weight:normal;font-size:10pt;height:9mm}</style>
    <div class="rub"><span class="num" style="top:2.6mm">4</span>
    <table class="dj">
      <tr><th style="text-align:left"><h2>DOCUMENTS JOINTS AU DOSSIER</h2></th><th class="c">fiancé</th><th class="c">commun</th><th class="c">fiancée</th></tr>
      <tr><td style="padding-left:1mm;height:7mm"><b>* dans tous les cas</b></td><td class="c"></td><td class="c"></td><td class="c"></td></tr>
      <tr><td style="height:1.5mm"></td><td class="c"></td><td class="c"></td><td class="c"></td></tr>
      ${D[0].lignes.map((l) => ligneDoc(l)).join('')}
      <tr><td style="padding-left:1mm;height:9mm"><b>* dans certains cas</b></td><td class="c"></td><td class="c"></td><td class="c"></td></tr>
      <tr><td style="padding-left:4mm;height:5mm">autorisations :</td><td class="c"></td><td class="c"></td><td class="c"></td></tr>
      ${ligneDoc({ ...D[1].lignes[0], label: '- de célébrer hors de la paroisse des futurs' }, true)}${ligneDoc({ ...D[1].lignes[1], label: '- de l\'Ordinaire du lieu' }, true)}
      <tr><td style="height:1.2mm"></td><td class="c"></td><td class="c"></td><td class="c"></td></tr>${ligneDoc(D[1].lignes[2])}
      <tr><td style="height:1.2mm"></td><td class="c"></td><td class="c"></td><td class="c"></td></tr>${ligneDoc(D[1].lignes[3])}
      <tr><td style="height:1.2mm"></td><td class="c"></td><td class="c"></td><td class="c"></td></tr>${ligneDoc(D[1].lignes[4])}
      <tr><td style="height:2.5mm"></td><td class="c"></td><td class="c"></td><td class="c"></td></tr>
    </table></div>
    <hr style="margin-top:0">
    <div class="rub"><span class="num" style="top:0.8mm">5</span>${L('<h2 style="display:inline">DOSSIER</h2>', lab('à envoyer par l\'évêché à M. le Curé de'), val(env[0]))}</div>
    <div style="height:2mm"></div>${L(val(env[1]))}
  </div>`
  const page4 = `<div class="page" style="padding-top:22mm">
    <div class="rub" style="border:0.45mm solid #1a1a1a;padding:3mm 8mm 9mm 6mm;margin-left:3mm">
      <span class="num" style="top:10mm;left:-14mm">12</span>
      <div style="text-align:center;font-size:7.5pt;margin-bottom:4mm">(Cadre réservé à l'évêché)</div>
      <div class="l" style="height:7.5mm">${lab('Dossier transmis à')}<span class="v"></span><span style="width:4mm"></span>${cb(false)}</div>
      <div class="l" style="height:7.5mm"><span style="flex:1">Autorisation de célébrer <span class="petit" style="font-size:7pt">(can. 1071, 1102 - 3...)</span></span>${cb(false)}</div>
      <div class="l" style="height:7.5mm"><span style="flex:1"><i>Nihil obstat</i></span>${cb(false)}</div>
      <div class="l" style="height:9mm;margin-right:-5mm">${lab('Sceau de l\'évêché', 'font-size:6.2pt;width:52mm;padding-left:4mm;align-self:center')}${lab('Évêché de', 'font-size:11pt')}<span class="v"></span>${lab('le')}<span class="v" style="flex:0 0 36mm"><i class="sous" style="bottom:-6mm;left:-8mm">L'Ordinaire ou son délégué</i></span></div>
    </div>
    <hr style="margin-top:9mm">
    <div class="r" style="text-align:center;font-weight:bold;font-size:13pt;letter-spacing:.3px;margin:3mm 0 4mm">POUR LA CÉLÉBRATION</div>
    <div class="rub" style="padding-left:6mm"><span class="num" style="top:0.6mm;left:-8mm">13</span><h2>TÉMOINS</h2>
      <div style="line-height:5.2mm;margin:1.5mm 0 1mm;text-align:justify">En vue de la rédaction de l'acte de mariage, il peut être utile d'inscrire ici les prénoms et noms des témoins :</div>
      ${L(lab('1.'), val(t1[0]))}<div style="height:1.4mm"></div>${L(lab('&nbsp;.&nbsp;'), val(t1[1]))}<div style="height:1.4mm"></div>
      ${L(lab('2.'), val(t2[0]))}<div style="height:1.4mm"></div>${L(lab('&nbsp;.&nbsp;'), val(t2[1]))}
    </div>
    <div style="height:7mm"></div>
    <div class="rub" style="padding-left:6mm"><span class="num" style="top:0.6mm;left:-8mm">14</span><h2>DÉLÉGATION ÉVENTUELLE</h2>
      <div style="height:2.5mm"></div>${L(lab('Je, soussigné'), val(g('deleg_nom'), '(prénom et nom)'))}
      <div style="height:4.5mm"></div><div class="l" style="padding-left:24mm">${val(g('deleg_fonction'), '(fonction dans la paroisse où le mariage sera célébré)')}</div>
      <div style="height:4.5mm"></div>${L(lab('donne délégation à M.'), val(g('deleg_a'), '(titre, prénom et nom)'))}
      <div style="line-height:6mm;margin-top:4.5mm;text-align:justify">pour recevoir dans ma paroisse, validement et licitement, le consentement des fiancés ci-dessus désignés.</div>
      <div class="l" style="margin-top:1mm">${lab('Sceau paroissial', 'font-size:6.2pt;width:30mm;align-self:center')}${lab('A')}${val(g('deleg_lieu'))}${lab('le')}<span class="v" style="flex:0 0 46mm"><span>${e(d('deleg_date'))}</span><i class="sous" style="left:-8mm">Signature du déléguant</i></span></div>
    </div>
    <hr style="margin-top:24mm">
    <div class="rub" style="display:flex;align-items:center;height:9mm"><span class="num" style="top:1.6mm;left:-8mm">15</span>
      <div class="r" style="flex:1;text-align:center;font-weight:bold;font-size:13pt;letter-spacing:.3px">APRÈS LA CÉLÉBRATION</div></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;margin-top:1mm">
      <div style="padding:0 4mm 4mm 0;border-right:0.45mm solid #1a1a1a">
        <div style="text-align:center;margin:2mm 0 4mm">NOTIFICATIONS</div>
        ${L(lab('Notifications faites le'), val(d('notif_date')))}<div style="height:1.6mm"></div>
        ${L(lab('à la chancellerie de l\'évêché de'), val(g('notif_chancellerie')))}<div style="height:1.6mm"></div>
        ${L(lab('et à l\'évêché de'), val(g('notif_eveche')))}
      </div>
      <div style="padding:0 0 4mm 8mm">
        <div style="text-align:center;margin:2mm 0 4mm">INSCRIPTION</div>
        ${L(lab('Inscrit le'), val(d('inscrit_date')))}<div style="height:1.6mm"></div>
        ${L(lab('au registre des baptêmes de'), val(g('inscrit_registre')))}
        <div class="petit" style="margin-top:2.5mm">(si l'un ou l'autre des époux a été baptisé dans la paroisse du mariage)</div>
      </div>
    </div>
    <div style="position:absolute;right:3.5mm;bottom:64mm;font-size:5.4pt;writing-mode:vertical-rl;transform:rotate(180deg);line-height:1.5">« © CNPL, Paris. Tous droits réservés pour tous pays ».<br>Formulaire M 1 reproduit pour l'usage de la paroisse.</div>
  </div>`
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Dossier administratif en vue du mariage</title><style>${STYLE}</style></head><body>${page1}${pagePersonne('fiance', v)}${pagePersonne('fiancee', v)}${page4}</body></html>`
}

/** Toutes les valeurs à imprimer, d'après le dossier (valeurs saisies, sinon valeurs par défaut). */
export function valeursImpressionM1(d, ctx = {}) {
  const i = d.infos || {}, def = defautsM1(d, ctx), v = {}
  const cles = new Set([...Object.keys(i), ...Object.keys(def)])
  for (const c of cles) v[c] = valeurM1(i, def, c)
  for (const r of [...RUBRIQUES_DEBUT, ...RUBRIQUES_FIN, ...PERSONNES.flatMap(([p]) => rubriquesPersonne(p))]) for (const c of r.champs) if (c.type !== 'doc') v[c.cle] = valeurM1(i, def, c.cle)
  v.de = nomComplet(i.fiance_prenoms, i.fiance_nom)
  v.et_de = nomComplet(i.fiancee_prenoms, i.fiancee_nom)
  v.prevu_le = dateLongue(jourLocal(d.date_celebration) || i.date_souhaitee)
  v.heure = heureDe(d.date_celebration)
  v.temoins = temoinsM1(i, def)
  v.docs = Object.fromEntries(Object.entries(d.documents || {}).map(([k, x]) => [k, !!x?.recu]))
  return v
}

// ─────────────────────────── Demande d'acte de baptême ───────────────────────────

const de = (nom) => (/^[aeiouyhàâéèêëîïôöùûü]/i.test(String(nom || '').trim()) ? 'd\'' : 'de ') + String(nom || '').trim()
/**
 * Variables du modèle « Demande d'acte de baptême (mariage) » pour un fiancé (p = 'fiance' | 'fiancee') :
 * c'est le prêtre qui prépare qui fait la demande, avec les informations du baptême données par les fiancés.
 */
export function variablesActeBapteme(d, p) {
  const i = d.infos || {}, f = F(p), g = (c) => String(i[`${p}_${c}`] || '').trim()
  const lieu = [g('bapteme_eglise') && `en l'église ${g('bapteme_eglise')}`, g('bapteme_paroisse') && `paroisse ${g('bapteme_paroisse').replace(/^paroisse\s+/i, '')}`,
    [g('bapteme_cp'), g('bapteme_ville')].filter(Boolean).join(' ')].filter(Boolean).join(', ')
  const jour = jourLocal(d.date_celebration) || i.date_souhaitee
  return {
    bapt_nom_complet: nomComplet(g('prenoms'), g('nom')) || '…',
    bapt_naissance: `${f ? 'née' : 'né'} le ${dateLongue(g('naissance_date')) || '…'}${g('naissance_lieu') ? ' à ' + g('naissance_lieu') : ''}`,
    bapt_parents: `${f ? 'fille' : 'fils'} ${g('pere') ? de(g('pere')) : 'de …'} et ${g('mere') ? de(g('mere')) : 'de …'}${g('parents_domicile') ? `, domiciliés à l'époque à ${g('parents_domicile')}` : ''}`,
    bapt_bapteme: `${f ? 'baptisée' : 'baptisé'} le ${dateLongue(g('bapteme_date')) || '…'}${lieu ? ' ' + lieu : ''}`,
    mariage_prevu: jour ? `, prévu le ${dateLongue(jour)}` : ''
  }
}
/** Adresse de la paroisse du baptême, pour l'en-tête de la lettre. */
export function destinataireActeBapteme(d, p) {
  const i = d.infos || {}, g = (c) => String(i[`${p}_${c}`] || '').trim()
  const par = g('bapteme_paroisse')
  return [par ? (/^paroisse/i.test(par) ? par : `Paroisse ${par}`) : 'Paroisse du baptême', [g('bapteme_cp'), g('bapteme_ville')].filter(Boolean).join(' ')].filter(Boolean).join('\n')
}
