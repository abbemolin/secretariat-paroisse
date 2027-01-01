// Filet de sécurité : si une page rencontre une erreur imprévue, on affiche un message et un bouton
// au lieu d'un écran vide. « cle » (l'adresse de la page) : changer de page efface l'erreur.
import { Component } from 'react'

const CLE_RECHARGE = 'secretariat.rechargeErreur'

export default class FiletErreur extends Component {
  constructor(props) { super(props); this.state = { erreur: null, cle: props.cle } }
  static getDerivedStateFromError(erreur) { return { erreur } }
  static getDerivedStateFromProps(props, state) { return props.cle !== state.cle ? { erreur: null, cle: props.cle } : null }
  componentDidCatch(erreur, info) {
    console.error('Erreur d\'affichage', erreur, info?.componentStack)
    // Écran sans personne devant (sacristie) : il se recharge tout seul, une fois par quart d'heure au plus
    if (this.props.rechargeAuto) {
      let dernier = 0
      try { dernier = Number(sessionStorage.getItem(CLE_RECHARGE) || 0) } catch { /* ignore */ }
      if (Date.now() - dernier > 15 * 60000) {
        this.setState({ auto: true })
        this.minuteur = setTimeout(() => { try { sessionStorage.setItem(CLE_RECHARGE, String(Date.now())) } catch { /* ignore */ } location.reload() }, this.props.rechargeAuto * 1000)
      }
    }
  }
  componentWillUnmount() { clearTimeout(this.minuteur) }
  render() {
    const { erreur } = this.state
    if (!erreur) return this.props.children
    // Après une mise à jour, une page de l'ancienne version peut ne plus exister : recharger suffit
    const ancienne = /dynamically imported module|Importing a module script failed|error loading dynamically imported/i.test(String(erreur?.message || ''))
    const titre = ancienne ? 'L\'appli a été mise à jour' : 'Une erreur est survenue'
    const texte = ancienne ? 'Cette page vient d\'être mise à jour. Rechargez l\'appli pour continuer.'
      : 'Cette page n\'a pas pu s\'afficher. Rien n\'est perdu : ce qui était enregistré le reste. Rechargez l\'appli ; si cela recommence, notez ce que vous faisiez.'
    const detail = !ancienne && String(erreur?.message || '').slice(0, 200)
    if (this.props.sombre) {
      return (
        <div role="alert" style={{ position: 'fixed', inset: 0, background: '#000', color: '#f4ead8', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 24, padding: 40, textAlign: 'center', fontFamily: 'Georgia, serif' }}>
          <div style={{ fontSize: 34 }}>{titre}</div>
          <div style={{ fontSize: 22, maxWidth: 720, lineHeight: 1.4, opacity: 0.85 }}>{this.state.auto ? 'L\'écran va se recharger tout seul dans un instant.' : texte}</div>
          <button type="button" onClick={() => location.reload()} style={{ fontSize: 24, padding: '16px 34px', borderRadius: 14, border: '1px solid #c9a24a', background: 'transparent', color: '#f4ead8' }}>Recharger</button>
        </div>
      )
    }
    return (
      <div role="alert" className={this.props.pleinePage ? 'flex min-h-screen items-center justify-center bg-[#faf7f2] p-6' : 'py-10'}>
        <div className="carte mx-auto max-w-md p-6 text-center">
          <h2 className="font-titre text-2xl text-nuit">{titre}</h2>
          <p className="mt-3 text-sm text-nuit-600">{texte}</p>
          {detail && <p className="mt-3 break-words rounded-lg bg-nuit-50 px-3 py-2 text-xs text-nuit-600">{detail}</p>}
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button type="button" className="btn-principal" onClick={() => location.reload()}>Recharger l'appli</button>
            {!this.props.pleinePage && <a className="btn-clair" href="#/">Retour à l'accueil</a>}
          </div>
        </div>
      </div>
    )
  }
}
