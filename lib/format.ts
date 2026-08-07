/** Australian English / AUD formatting used across the dashboard. */

export function aud(n: number, opts: { decimals?: number; sign?: boolean } = {}) {
  const { decimals = 0, sign = false } = opts;
  const abs = Math.abs(n);
  const body = abs.toLocaleString("en-AU", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  if (n < 0) return `($${body})`;
  return `${sign ? "+" : ""}$${body}`;
}

/** Compact form for headline cards: $10.04m, $1.15m, $2m, $476k. */
export function audCompact(n: number) {
  const abs = Math.abs(n);
  const neg = n < 0 ? "-" : "";
  if (abs >= 1_000_000) {
    // Trim trailing zeros so a round figure reads "$2m", not "$2.00m".
    const body = (abs / 1_000_000).toFixed(2).replace(/\.?0+$/, "");
    return `${neg}$${body}m`;
  }
  if (abs >= 1_000) return `${neg}$${Math.round(abs / 1_000)}k`;
  return `${neg}$${abs.toFixed(0)}`;
}

/**
 * Chart-axis formatter. Picks ONE unit from the series max and applies it to
 * every tick — mixing "$1.40m" and "$700k" on the same axis misreads badly.
 */
export function axisFormatter(values: number[]): (v: number) => string {
  const max = Math.max(...values.map((v) => Math.abs(v)), 0);
  if (max >= 1_000_000) return (v) => `$${(v / 1_000_000).toFixed(1)}m`;
  if (max >= 1_000) return (v) => `$${Math.round(v / 1_000)}k`;
  return (v) => `$${v.toFixed(0)}`;
}

export function pct(n: number, decimals = 1) {
  return `${n.toFixed(decimals)}%`;
}

export function multiple(n: number, decimals = 2) {
  return `${n.toFixed(decimals)}x`;
}

/** Table cell value — negatives in parentheses, zero as an em dash. */
export function cell(n: number, isPercent = false) {
  if (isPercent) return `${n.toFixed(1)}%`;
  if (n === 0) return "—";
  return aud(n);
}
