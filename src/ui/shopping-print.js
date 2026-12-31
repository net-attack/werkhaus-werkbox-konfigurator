// Consume the shared purchasing export rows; never recalculate quantities or prices.
const shoppingEscape=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export function shoppingPrint({name,rows,total,source,date=new Date().toLocaleDateString('de-DE')}){
  const text=shoppingEscape
  return `<h1>Einkaufsliste · WERKBOX</h1><p>${text(name)} · ${text(date)}</p>
    <table><thead><tr>${['Produkt','Farbe','Artikelnummer','Menge','Einzelpreis','Gesamtpreis','Preisquelle / Stand'].map(label=>`<th scope="col">${label}</th>`).join('')}</tr></thead>
    <tbody>${rows.length?rows.map(row=>`<tr>${row.slice(0,7).map((value,index)=>`<td>${index===6&&value===source?'Hersteller-PDF, Seite 4':text(value)}</td>`).join('')}</tr>`).join(''):'<tr><td colspan="7">Noch keine Artikel im Plan.</td></tr>'}</tbody>
    <tfoot><tr><th scope="row" colspan="5">Gesamtsumme bekannter Artikelpreise</th><td colspan="2">${text(total)}</td></tr></tfoot></table>
    <p>Preisquelle für PDF-Preise (Seite 4):<br><a href="${text(source)}">${text(source)}</a></p>
    <p>Bei Shoppreisen gilt der Prüfstand je Artikel. Positionen mit „Preis offen“ sind nicht in der Gesamtsumme enthalten. Preise und Verfügbarkeit vor Bestellung prüfen.</p>
    <p>Unabhängige Planungshilfe, kein Angebot des Herstellers.</p>`
}
