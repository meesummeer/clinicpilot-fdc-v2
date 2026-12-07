import { CARD_FEE_RATE, cardFee } from '../lib/billing';
import { formatMoney } from '../lib/format';

// Shown under the payment method when it is Card: what to charge on the card
// machine versus what goes toward the invoice.
export default function CardFeeHint({ amount, method }) {
  if (method !== 'card') return null;
  const payment = { amount, payment_method: 'card' };
  const fee = cardFee(payment);
  const amt = Number(amount) || 0;
  if (amt <= 0) return <p className="card-fee-hint">Card payments carry a {(CARD_FEE_RATE * 100).toFixed(1)}% fee on top of the amount.</p>;
  return (
    <p className="card-fee-hint" role="note">
      Card fee ({(CARD_FEE_RATE * 100).toFixed(1)}%): <strong>{formatMoney(fee)}</strong>. Charge{' '}
      <strong>{formatMoney(amt + fee)}</strong> on the card; {formatMoney(amt)} goes toward the invoice.
    </p>
  );
}
