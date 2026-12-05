/** $1,234 (cents only when there are some). */
export function formatMoney(amount: number): string {
  return amount.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

const FRACTIONS: Record<number, string> = { 1: '⅛', 2: '¼', 3: '⅜', 4: '½', 5: '⅝', 6: '¾', 7: '⅞' };

/** Inches the way a tape measure reads them: 25.5 -> 25½" (nearest eighth). */
export function formatInches(inches: number): string {
  const eighths = Math.round(inches * 8);
  const whole = Math.floor(eighths / 8);
  const rest = eighths % 8;
  return `${whole || !rest ? whole : ''}${rest ? FRACTIONS[rest] : ''}"`;
}

export function formatFeetInches(inches: number): string {
  const feet = Math.floor(inches / 12);
  const rest = inches - feet * 12;
  return feet ? `${feet}′ ${formatInches(rest)}` : formatInches(rest);
}
