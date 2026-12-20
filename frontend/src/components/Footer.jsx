import { useLang, locale } from '../lib/i18n';

export default function Footer({ updatedAt }) {
  const { t } = useLang();
  const when = updatedAt && new Date(updatedAt).toLocaleString(locale(), { dateStyle: 'short', timeStyle: 'short' });
  return (
    <footer className="site-footer">
      <p>
        {t('Dati ufficiali dall’', 'Official data from the ')}
        <a href="https://scioperi.mit.gov.it/scioperi" target="_blank" rel="noreferrer">
          {t('Osservatorio sui conflitti sindacali del Ministero dei Trasporti', 'Italian Ministry of Transport strike register')}
        </a>
        {t(', integrati con gli avvisi delle aziende di trasporto.', ', combined with notices from transport operators.')}
        {when && t(` Ultimo aggiornamento: ${when}.`, ` Last updated: ${when}.`)}
      </p>
      <p>
        {t(
          'Prima di partire controlla sempre le fasce garantite sul sito della tua azienda di trasporto. Confini regionali:',
          'Before you travel, always check the guaranteed service hours on your operator’s website. Regional boundaries:',
        )}{' '}
        <a href="https://github.com/openpolis/geojson-italy" target="_blank" rel="noreferrer">openpolis</a> (CC BY 4.0).
      </p>
      <p>© {new Date().getFullYear()} ScioperiFacili</p>
    </footer>
  );
}
