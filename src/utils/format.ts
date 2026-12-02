export function formatCurrency(amount: number, decimals = 2): string {
  return `RD$ ${amount.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatCurrencyCompact(amount: number): string {
  const hasDecimals = Math.round(amount * 100) % 100 !== 0;
  return formatCurrency(amount, hasDecimals ? 2 : 0);
}
