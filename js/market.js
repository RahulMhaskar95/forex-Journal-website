/**
 * Market data from Frankfurter (ECB reference rates): free, keyless, CORS-enabled, daily closes only.
 * One request returns a year of USD-based rates for every supported currency, so any pair is
 * derived locally: price(BASE/QUOTE) = (QUOTE per USD) / (BASE per USD).
 */
const API = 'https://api.frankfurter.dev/v1';
export const HIST_CCY = ['EUR', 'GBP', 'JPY', 'AUD', 'CAD', 'CHF', 'NZD'];

/** @returns {Promise<{rates: Object<string, Object<string, number>>}>} cached per day in sessionStorage */
export async function loadHistory(days = 400) {
  const key = 'fxj.hist.' + new Date().toISOString().slice(0, 10);
  try { const c = sessionStorage.getItem(key); if (c) return JSON.parse(c); } catch { /* storage blocked: fetch */ }
  const start = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
  const res = await fetch(`${API}/${start}..?base=USD&symbols=${HIST_CCY.join(',')}`);
  if (!res.ok) throw new Error(`History request failed (${res.status}).`);
  const json = await res.json();
  if (!json.rates) throw new Error('Unexpected history response.');
  try { sessionStorage.setItem(key, JSON.stringify(json)); } catch { /* non-fatal */ }
  return json;
}

/** Daily close series [{time:'YYYY-MM-DD', value}] for a pair such as 'EURJPY'. */
export function pairSeries(history, pair) {
  const base = pair.slice(0, 3), quote = pair.slice(3);
  const per = (row, c) => (c === 'USD' ? 1 : row[c]);
  return Object.keys(history.rates).sort().map((time) => {
    const row = history.rates[time], b = per(row, base), q = per(row, quote);
    return b > 0 && q > 0 ? { time, value: q / b } : null;
  }).filter(Boolean);
}

/** Last-day change in percent, or null when there is not enough data. */
export const changePct = (s) => (s.length < 2 ? null : (s.at(-1).value / s.at(-2).value - 1) * 100);

/** USD value of one unit of each currency on the latest available day (used when the live-rates API is down). */
export function ratesFromHistory(h) {
  const day = Object.keys(h.rates).sort().at(-1);
  if (!day) return null;
  const out = { USD: 1 };
  for (const c of HIST_CCY) if (h.rates[day][c] > 0) out[c] = 1 / h.rates[day][c];
  return out;
}
