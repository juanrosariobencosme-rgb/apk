export function normalizeDominicanPhone(value: string): string {
  let digits = value.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) {
    digits = digits.slice(1);
  }
  return digits.slice(0, 10);
}

export function formatDominicanPhone(value: string): string {
  const digits = normalizeDominicanPhone(value);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
}

export function isValidDominicanPhone(value: string): boolean {
  const digits = value.replace(/\D/g, '');
  return (
    /^[+\d\s().-]+$/.test(value) &&
    (digits.length === 10 || (digits.length === 11 && digits.startsWith('1')))
  );
}
