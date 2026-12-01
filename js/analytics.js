import { tradePnl, tradeRisk } from './calculator.js';

/**
 * Performance statistics.
 *  Win rate      = wins / trades
 *  Profit factor = gross profit / |gross loss|
 *  Expectancy    = net / trades
 *  Max drawdown  = largest peak-to-trough fall of the equity curve (money and % of peak)
 */
export function analyze(trades, startBalance, acct, rates) {
  const rows = [...trades].sort((a, b) => a.date.localeCompare(b.date))
    .map((t) => ({ ...t, pnl: tradePnl(t, acct, rates), risk: tradeRisk(t, acct, rates) }));
  let eq = startBalance, peak = startBalance, maxDD = 0, maxDDPct = 0;
  const curve = [eq], dd = [0], byPair = {};
  for (const r of rows) {
    eq += r.pnl; curve.push(eq);
    peak = Math.max(peak, eq);
    const pct = ((peak - eq) / peak) * 100;
    maxDD = Math.max(maxDD, peak - eq); maxDDPct = Math.max(maxDDPct, pct); dd.push(-pct);
    const p = (byPair[r.pair] ||= { n: 0, pnl: 0, wins: 0 });
    p.n++; p.pnl += r.pnl; if (r.pnl > 0) p.wins++;
  }
  const grossWin = rows.filter((r) => r.pnl > 0).reduce((s, r) => s + r.pnl, 0);
  const grossLoss = Math.abs(rows.filter((r) => r.pnl < 0).reduce((s, r) => s + r.pnl, 0));
  const n = rows.length, wins = rows.filter((r) => r.pnl > 0).length, net = eq - startBalance;
  return {
    rows, n, wins, net, curve, dd, byPair, maxDD, maxDDPct, grossWin, grossLoss,
    winRate: n ? (wins / n) * 100 : 0,
    profitFactor: grossLoss ? grossWin / grossLoss : grossWin ? Infinity : 0,
    expectancy: n ? net / n : 0,
    avgWin: wins ? grossWin / wins : 0,
    avgLoss: n - wins ? grossLoss / (n - wins) : 0,
  };
}
