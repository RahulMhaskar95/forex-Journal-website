/** AI trade coach: deterministic rule-based analyzer + optional LLM review. */
const session = (iso) => { const h = +iso.slice(11, 13); return h < 7 ? 'Asia' : h < 13 ? 'London' : h < 21 ? 'New York' : 'Off-hours'; };
const money = (n) => (n < 0 ? '-' : '') + '$' + Math.abs(n).toFixed(0);

/** @param {object} stats result of analyze()  @param {number} start starting balance */
export function coach(stats, start) {
  const out = [], rows = stats.rows;
  if (rows.length < 5) return [{ level: 'info', title: 'Need more data', detail: 'Log at least 5 trades for pattern analysis.' }];

  // 1. Risk discipline
  const risks = rows.map((r) => (r.risk / start) * 100);
  const mean = risks.reduce((a, b) => a + b, 0) / risks.length;
  const sd = Math.sqrt(risks.reduce((a, b) => a + (b - mean) ** 2, 0) / risks.length);
  const over = risks.filter((x) => x > 2).length;
  if (over) out.push({ level: 'warn', title: 'Over-leveraging', detail: `${over} trade(s) risked more than 2% of the account (max ${Math.max(...risks).toFixed(1)}%).` });
  if (sd > 0.5) out.push({ level: 'warn', title: 'Inconsistent risk', detail: `Risk per trade averages ${mean.toFixed(2)}% with a spread of ±${sd.toFixed(2)}%. Fix one risk % and size from the stop.` });
  if (!over && sd <= 0.5) out.push({ level: 'good', title: 'Consistent risk', detail: `Average risk ${mean.toFixed(2)}% per trade.` });

  // 2. Revenge trading: loss followed within 6h by a trade with >=25% more size
  const rev = [];
  for (let i = 1; i < rows.length; i++) {
    const gapH = (new Date(rows[i].date) - new Date(rows[i - 1].date)) / 36e5;
    if (rows[i - 1].pnl < 0 && gapH < 6 && rows[i].lots >= rows[i - 1].lots * 1.25) rev.push(rows[i]);
  }
  if (rev.length) out.push({ level: 'warn', title: 'Revenge-trading pattern', detail: `${rev.length} trade(s) came within 6h of a loss with a larger size, which lost ${money(rev.reduce((s, r) => s + r.pnl, 0))} combined. Add a cooling-off rule after a loss.` });

  // 3. Best / worst pair and session
  const best = (o) => Object.entries(o).sort((a, b) => b[1].pnl - a[1].pnl);
  const pairs = best(stats.byPair);
  out.push({ level: 'info', title: 'Pairs', detail: `Best: ${pairs[0][0]} (${money(pairs[0][1].pnl)}). Worst: ${pairs.at(-1)[0]} (${money(pairs.at(-1)[1].pnl)}).` });
  const ses = {};
  rows.forEach((r) => { const s = (ses[session(r.date)] ||= { pnl: 0, n: 0 }); s.pnl += r.pnl; s.n++; });
  const sl = best(ses);
  out.push({ level: 'info', title: 'Sessions (UTC)', detail: `Best: ${sl[0][0]} (${money(sl[0][1].pnl)}, ${sl[0][1].n} trades). Worst: ${sl.at(-1)[0]} (${money(sl.at(-1)[1].pnl)}).` });

  // 4. Payoff shape
  if (stats.avgLoss > stats.avgWin) out.push({ level: 'warn', title: 'Losses outsize wins', detail: `Average loss ${money(stats.avgLoss)} vs average win ${money(stats.avgWin)}. Cut losers faster or target a higher reward:risk.` });
  return out;
}

/** Optional LLM review. Browser-direct call: the key stays in this tab; never ship a shared key. */
export async function askLLM(apiKey, stats, findings) {
  if (!apiKey) throw new Error('Enter an API key first.');
  const summary = { trades: stats.n, winRate: +stats.winRate.toFixed(1), profitFactor: +stats.profitFactor.toFixed(2), maxDrawdownPct: +stats.maxDDPct.toFixed(1), findings };
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
    body: JSON.stringify({ model: 'claude-sonnet-4-6', max_tokens: 600, messages: [{ role: 'user', content: 'You are a trading coach. Give 3 concrete, prioritized improvements from this journal summary. Not financial advice.\n' + JSON.stringify(summary) }] }),
  });
  if (!res.ok) throw new Error(`LLM request failed (${res.status}).`);
  const data = await res.json();
  return data.content.map((b) => b.text || '').join('');
}
