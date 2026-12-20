import { Component } from 'react';
import { tr } from '../lib/i18n';

/**
 * Se un componente va in errore mentre si disegna, React toglie tutta la pagina.
 * Questo contenitore limita il danno: sparisce solo la parte rotta e l'errore finisce nella console.
 * - fallback="message": mostra un avviso con il pulsante per ricaricare (pagine intere)
 * - fallback={null}: la parte rotta semplicemente non compare (riquadri secondari come il meteo)
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error(`Errore in ${this.props.name || 'un componente'}:`, error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    if (this.props.fallback !== 'message') return this.props.fallback ?? null;
    return (
      <div className="board board-empty" role="alert">
        <p>{tr('Questa pagina non si è caricata correttamente.', 'This page did not load correctly.')}</p>
        <button type="button" className="btn" onClick={() => window.location.reload()}>
          {tr('Ricarica la pagina', 'Reload the page')}
        </button>
      </div>
    );
  }
}
