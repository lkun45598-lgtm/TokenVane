const full = new Intl.NumberFormat("en-US");
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });
export const formatNumber = (value: number) => full.format(value);
export const formatCompactNumber = (value: number) => compact.format(value);
const usdFormatters = new Map<number, Intl.NumberFormat>();
export function usd(value: number, digits = 2) {
  let formatter = usdFormatters.get(digits);
  if (!formatter) {
    formatter = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
    usdFormatters.set(digits, formatter);
  }
  const unit = 10 ** -digits;
  return value > 0 && value < unit ? "<" + formatter.format(unit) : formatter.format(value);
}
const percent = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 1 });
export const formatPercent = (value: number) =>
  value > 0 && value < 0.001 ? "<0.1%" : value > 0.999 && value < 1 ? ">99.9%" : percent.format(value);
