export default function Footer({ updatedAt }) {
  return (
    <footer className="site-footer">
      <p>
        Dati ufficiali dall’
        <a href="https://scioperi.mit.gov.it/scioperi" target="_blank" rel="noreferrer">
          Osservatorio sui conflitti sindacali del Ministero dei Trasporti
        </a>
        , integrati con gli avvisi delle aziende di trasporto e le notizie dei giornali.
        {updatedAt && ` Ultimo aggiornamento: ${new Date(updatedAt).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' })}.`}
      </p>
      <p>
        Prima di partire controlla sempre le fasce garantite sul sito della tua azienda di trasporto. Confini regionali:{' '}
        <a href="https://github.com/openpolis/geojson-italy" target="_blank" rel="noreferrer">openpolis</a> (CC BY 4.0).
      </p>
      <p>© {new Date().getFullYear()} ScioperiFacili</p>
    </footer>
  );
}
