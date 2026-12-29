export const CURRENCIES = ["INR", "USD", "EUR", "GBP", "AED", "SGD"] as const;

export function money(n: number | null | undefined, currency = "INR") {
  if (n === null || n === undefined) return "Not set";
  const whole = Number.isInteger(n);
  return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-GB", {
    style: "currency", currency, minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2,
  }).format(n);
}
