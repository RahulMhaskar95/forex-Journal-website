import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/calculator.js';
import { analyze } from '../js/analytics.js';
import { coach } from '../js/aiCoach.js';
import { DEMO_TRADES } from '../js/api.js';

const R = C.FALLBACK_RATES;
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);
const size = (o) => C.positionSize({ balance: 10000, riskPct: 1, slPips: 25, tpPips: 50, pair: 'EURUSD', acct: 'USD', rates: R, ...o });

test('EURUSD sizing: $100 risk / 25 pips / $10 per pip = 0.4 lots', () => { const r = size({}); near(r.lots, 0.4); assert.equal(r.units, 40000); near(r.rr, 2); });
test('JPY pairs use 0.01 pip and convert JPY to USD', () => { assert.equal(C.pipSize('USDJPY'), 0.01); near(C.pipValuePerLot('USDJPY', 'USD', R), 6.7); });
test('EUR account converts quote currency', () => near(C.pipValuePerLot('EURGBP', 'EUR', R), (10 * 1.27) / 1.08));
test('rejects zero stop loss, negative balance and bad risk', () => {
  assert.throws(() => size({ slPips: 0 })); assert.throws(() => size({ balance: -5 })); assert.throws(() => size({ riskPct: 101 }));
});
test('trade validation catches wrong-side stop', () => {
  assert.match(C.validateTrade({ pair: 'EURUSD', side: 'buy', entry: 1.1, exit: 1.2, sl: 1.15, lots: 1, date: '2026-01-01T00:00' }), /wrong side/);
});
test('P&L sign follows direction', () => {
  near(C.tradePips({ pair: 'EURUSD', side: 'sell', entry: 1.1, exit: 1.09 }), 100);
  assert.ok(C.tradePnl({ pair: 'USDJPY', side: 'buy', entry: 150, exit: 149, lots: 1 }, 'USD', R) < 0);
});
test('analytics on demo portfolio', () => {
  const s = analyze(DEMO_TRADES, 10000, 'USD', R);
  assert.equal(s.n, 15); assert.ok(s.maxDD > 0 && s.maxDDPct < 100); near(s.curve.at(-1), 10000 + s.net, 1e-6);
  near(s.profitFactor, s.grossWin / s.grossLoss, 1e-9);
});
test('coach flags revenge trading and over-leverage in demo data', () => {
  const titles = coach(analyze(DEMO_TRADES, 10000, 'USD', R), 10000).map((f) => f.title);
  assert.ok(titles.includes('Revenge-trading pattern')); assert.ok(titles.includes('Over-leveraging'));
});
