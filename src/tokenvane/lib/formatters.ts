const full = new Intl.NumberFormat("en-US");
const compact = new Intl.NumberFormat("en-US", {notation:"compact",maximumFractionDigits:2});
export const formatNumber = (value:number) => full.format(value);
export const formatCompactNumber = (value:number) => compact.format(value);
export const formatCurrency = (value:number) => new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(value);
export const formatPercent = (value:number) => new Intl.NumberFormat("en-US",{style:"percent",maximumFractionDigits:1}).format(value);
