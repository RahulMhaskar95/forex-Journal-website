/**
 * Calculation engine: pure functions, no DOM, no storage.
 * `rates` maps currency -> USD value of 1 unit (USD = 1), e.g. { EUR: 1.08, JPY: 0.0067 }.
 */
export const FALLBACK_RATES = { USD: 1, EUR: 1.08, GBP: 1.27, JPY: 0.0067, AUD: 0.66, CAD: 0.73, CHF: 1.13, NZD: 0.61 };
export const PAIRS = ['EURUSD','GBPUSD','USDJPY','AUDUSD','USDCAD','USDCHF','NZDUSD','EURJPY','GBPJPY','EURGBP'];
export const STD_LOT = 100000;

/** 1 pip = 0.01 for JPY-quoted pairs, otherwise 0.0001. */
export const pipSize = (pair) => (pair.slice(3, 6) === 'JPY' ? 0.01 : 0.0001);

/** Convert an amount between currencies through USD. */
export function convert(amount, from, to, rates) {
  if (!rates[from] || !rates[to]) throw new Error(`Missing rate for ${!rates[from] ? from : to}`);
  return (amount * rates[from]) / rates[to];
}

/**
 * Pip value of one standard lot in the account currency.
 * pipValue = lotUnits * pipSize (quote currency) -> converted to the account currency.
 */
export function pipValuePerLot(pair, acct, rates) {
  return convert(STD_LOT * pipSize(pair), pair.slice(3, 6), acct, rates);
}

/**
 * Position sizing:  lots = (balance * risk%) / (stopLossPips * pipValuePerLot)
 * Reward:Risk = takeProfitPips / stopLossPips
 * @throws {Error} on invalid input (non-positive balance, zero stop-loss, risk outside 0-100%).
 */
export function positionSize({ balance, riskPct, slPips, tpPips = 0, pair, acct, rates }) {
  if (!(balance > 0)) throw new Error('Balance must be greater than zero.');
  if (!(riskPct > 0 && riskPct <= 100)) throw new Error('Risk % must be between 0 and 100.');
  if (!(slPips > 0)) throw new Error('Stop loss must be greater than zero pips.');
  if (tpPips < 0) throw new Error('Take profit cannot be negative.');
  const riskAmount = balance * riskPct / 100;
  const pipValue = pipValuePerLot(pair, acct, rates);
  const lots = riskAmount / (slPips * pipValue);
  return { riskAmount, pipValue, lots, units: Math.floor(lots * STD_LOT), rewardAmount: tpPips * pipValue * lots, rr: tpPips / slPips };
}

/** Profit in pips (direction aware). */
export const tradePips = (t) => ((t.exit - t.entry) / pipSize(t.pair)) * (t.side === 'buy' ? 1 : -1);
/** P&L = pips * pipValuePerLot * lots, in account currency. */
export const tradePnl = (t, acct, rates) => tradePips(t) * pipValuePerLot(t.pair, acct, rates) * t.lots;
/** Money risked = distance to stop in pips * pipValuePerLot * lots. */
export const tradeRisk = (t, acct, rates) => (Math.abs(t.entry - t.sl) / pipSize(t.pair)) * pipValuePerLot(t.pair, acct, rates) * t.lots;

/** Validate a trade form payload; returns an error string or null. */
export function validateTrade(t) {
  if (!PAIRS.includes(t.pair)) return 'Unknown currency pair.';
  if (![t.entry, t.exit, t.sl, t.lots].every(Number.isFinite)) return 'Entry, exit, stop loss and lots must be numbers.';
  if (t.entry <= 0 || t.exit <= 0 || t.sl <= 0) return 'Prices must be positive.';
  if (t.lots <= 0) return 'Lots must be greater than zero.';
  if (t.sl === t.entry) return 'Stop loss cannot equal entry (zero risk).';
  if ((t.side === 'buy' && t.sl > t.entry) || (t.side === 'sell' && t.sl < t.entry)) return 'Stop loss is on the wrong side of entry.';
  if (!t.date) return 'Choose the open time.';
  return null;
}

/**
 * Margin = position value in account currency / leverage.
 * Position value = units of the BASE currency converted to the account currency.
 */
export function marginRequired({ pair, units, leverage, acct, rates }) {
  if (!(leverage >= 1)) throw new Error('Leverage must be at least 1.');
  return convert(units, pair.slice(0, 3), acct, rates) / leverage;
}
