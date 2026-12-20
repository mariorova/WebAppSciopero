import { Link } from 'react-router-dom';
import { FlapText } from '../components/Board';
import { usePageTitle } from '../lib/prefs';

export default function NotFoundPage() {
  usePageTitle('Pagina non trovata');
  return (
    <div className="page">
      <div className="board board-empty">
        <FlapText text="BINARIO ERRATO" />
        <p>Questa pagina non esiste. <Link to="/" className="text-btn">Torna al tabellone</Link></p>
      </div>
    </div>
  );
}
