export function formatINRFromPaise(paise: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
  }).format(paise / 100);
}

export function isValidIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function isValidEmployeeCode(value: string): boolean {
  return /^DZ\d{2,10}$/.test(value.trim().toUpperCase());
}

export function maskIdentifier(value: string, visibleTail = 4): string {
  const cleaned = value.trim();
  if (cleaned.length <= visibleTail) return "*".repeat(cleaned.length);
  return `${"*".repeat(cleaned.length - visibleTail)}${cleaned.slice(-visibleTail)}`;
}
