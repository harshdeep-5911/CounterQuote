import { formatMoney } from '../../../shared/format';
import type { Quote } from '../../../shared/pricing';

export function QuotePanel({ quote }: { quote: Quote }) {
  if (quote.errors.length) {
    return (
      <section className="card quote">
        <h2>Quote</h2>
        <p className="muted">Fix the measurements to see a price.</p>
      </section>
    );
  }

  const { stats } = quote;
  return (
    <section className="card quote">
      <div className="quote-head">
        <h2>Quote</h2>
        <button type="button" className="button ghost no-print" onClick={() => window.print()}>Print</button>
      </div>

      <table className="quote-lines">
        <tbody>
          {quote.lines.map((line) => (
            <tr key={line.key} className={line.key === 'minimum' ? 'minimum' : ''}>
              <td>
                <div>{line.label}</div>
                <div className="muted small">{line.detail}</div>
              </td>
              <td className="amount">{line.amount === 0 ? 'Included' : formatMoney(line.amount)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td>Total</td>
            <td className="amount">{formatMoney(quote.total)}</td>
          </tr>
        </tfoot>
      </table>

      {quote.warnings.length > 0 && (
        <ul className="warnings">
          {quote.warnings.map((w) => <li key={w}>{w}</li>)}
        </ul>
      )}

      <p className="muted small fine-print">
        Installed price: templating, fabrication and install are in the per-sq-ft rate. Areas are rounded up to whole
        square feet and edges to whole feet, as shops bill. About {stats.estimatedSlabs} slab{stats.estimatedSlabs === 1 ? '' : 's'} and{' '}
        {stats.estimatedSeams} seam{stats.estimatedSeams === 1 ? '' : 's'}; final layout is confirmed at templating. Tax not included.
      </p>
    </section>
  );
}
