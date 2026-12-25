/** Formats rupees with Indian digit grouping and paise, for example ₹1,23,456.70. */
export function formatRupees(amountInRupees: number): string {
  return `₹${amountInRupees.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
