import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/calculator.js';
import { analyze } from '../js/analytics.js';
import { coach } from '../js/aiCoach.js';
import { DEMO_TRADES } from '../js/api.js';
import { pairSeries, changePct } from '../js/market.js';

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

test('margin = base-currency position value / leverage', () => {
  near(C.marginRequired({ pair: 'EURUSD', units: 100000, leverage: 30, acct: 'USD', rates: R }), (100000 * 1.08) / 30);
  assert.throws(() => C.marginRequired({ pair: 'EURUSD', units: 1, leverage: 0, acct: 'USD', rates: R }));
});
test('pair series derives crosses from USD-based rates', () => {
  const h = { rates: { '2026-01-02': { EUR: 0.8, JPY: 160 }, '2026-01-01': { EUR: 0.9, JPY: 150 } } };
  const eurjpy = pairSeries(h, 'EURJPY'); near(eurjpy[0].value, 150 / 0.9); assert.equal(eurjpy[1].time, '2026-01-02');
  near(pairSeries(h, 'USDJPY')[1].value, 160); near(pairSeries(h, 'EURUSD')[0].value, 1 / 0.9);
  near(changePct(pairSeries(h, 'USDJPY')), (160 / 150 - 1) * 100);
});
