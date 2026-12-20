import { Link } from 'react-router-dom';
import { FlapText } from '../components/Board';
import { usePageTitle } from '../lib/prefs';
import { useLang } from '../lib/i18n';

export default function NotFoundPage() {
  const { t } = useLang();
  usePageTitle(t('Pagina non trovata', 'Page not found'));
  return (
    <div className="page">
      <div className="board board-empty">
        <FlapText text={t('BINARIO ERRATO', 'WRONG PLATFORM')} />
        <p>
          {t('Questa pagina non esiste.', 'This page does not exist.')}{' '}
          <Link to="/" className="text-btn">{t('Torna al tabellone', 'Back to the departures board')}</Link>
        </p>
      </div>
    </div>
  );
}
