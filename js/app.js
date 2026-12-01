import * as Calc from './calculator.js';
import { analyze } from './analytics.js';
import { coach, askLLM } from './aiCoach.js';
import { createRepo, DEMO_TRADES, Settings } from './api.js';
import { loadHistory, pairSeries, changePct, ratesFromHistory } from './market.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, d = 2) => (n < 0 ? '-' : '') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const cls = (n) => (n >= 0 ? 'up' : 'down');

const { repo, mode } = createRepo();
const settings = Settings.load();
let rates = { ...Calc.FALLBACK_RATES }, trades = [], lastStats = null, lastFindings = [];
let ratesLive = false, history = null, histError = false, chart = null, series = null, lines = [], tf = 126; const seriesCache = {};
const seriesOf = (p) => (seriesCache[p] ||= pairSeries(history, p));

function say(text, ok = false) { const m = $('#msg'); m.textContent = text; m.className = 'msg' + (ok ? ' ok' : ''); }
const guard = (fn) => async (...a) => { try { say(''); await fn(...a); } catch (e) { say(e.message); } };

/* ---------- rates ---------- */
/** Fallback chain: live rates API -> latest ECB close from the history request -> static table. */
function useHistoryRates() {
  if (ratesLive || !history) return;
  const r = ratesFromHistory(history);
  if (r) { rates = { ...rates, ...r }; $('#badge').textContent = `${mode} · ECB daily rates`; render(); }
}
async function loadRates() {
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD');
    const j = await res.json();
    if (j.result !== 'success') throw new Error();
    rates = { USD: 1 };
    for (const c of Object.keys(Calc.FALLBACK_RATES)) if (j.rates[c]) rates[c] = 1 / j.rates[c];
    $('#badge').textContent = `${mode} · live rates`; ratesLive = true;
  } catch { $('#badge').textContent = `${mode} · offline rates`; useHistoryRates(); }
  render();
}

/* ---------- calculator ---------- */
function renderCalc() {
  const out = $('#calcOut');
  try {
    const pair = $('#c_pair').value, tp = +$('#c_tp').value, sl = +$('#c_sl').value;
    const r = Calc.positionSize({ balance: settings.balance, riskPct: +$('#c_risk').value, slPips: sl, tpPips: tp, pair, acct: settings.acct, rates });
    const unit = +$('#c_lot').value, a = settings.acct;
    const margin = Calc.marginRequired({ pair, units: r.units, leverage: +$('#c_lev').value, acct: a, rates });
    const total = r.rr + 1, rw = (r.rr / total) * 100;
    out.innerHTML = `<div class="res num">
      <div><small>Risk amount</small><b>${fmt(r.riskAmount)} ${a}</b></div>
      <div><small>Pip value / std lot</small><b>${fmt(r.pipValue, 4)} ${a}</b></div>
      <div><small>Position size</small><b>${fmt(r.units / unit, 3)} lots</b></div>
      <div><small>Units</small><b>${r.units.toLocaleString()}</b></div>
      <div><small>Pip size</small><b>${Calc.pipSize(pair)}</b></div>
      <div><small>Potential reward</small><b class="up">${fmt(r.rewardAmount)} ${a}</b></div>
      <div><small>Margin required (1:${$('#c_lev').value})</small><b class="${margin > settings.balance ? 'down' : ''}">${fmt(margin)} ${a}</b></div></div>
      <p>Reward : Risk = <b>${r.rr.toFixed(2)} : 1</b></p>
      <div class="rr" role="img" aria-label="risk reward bar"><i class="r" style="width:${100 - rw}%"></i><i class="w" style="width:${rw}%"></i></div>
      ${margin > settings.balance ? '<p class="down">Required margin exceeds your balance at this leverage.</p>' : ''}`;
  } catch (e) { out.innerHTML = `<p class="down">${esc(e.message)}</p>`; }
}

/* ---------- journal ---------- */
function filtered() {
  const p = $('#f_pair').value, s = $('#f_strat').value.toLowerCase();
  return trades.filter((t) => (!p || t.pair === p) && (!s || (t.strategy || '').toLowerCase().includes(s)));
}
function renderJournal() {
  const enriched = analyze(filtered(), settings.balance, settings.acct, rates).rows;
  $('#tbl').innerHTML = `<tr><th>Opened</th><th>Pair</th><th>Side</th><th>Entry</th><th>Exit</th><th>SL</th><th>Lots</th><th>Pips</th><th>P&amp;L</th><th>Strategy</th><th></th></tr>` +
    (enriched.map((t) => `<tr class="num"><td>${esc(t.date.replace('T', ' '))}</td><td>${t.pair}</td><td>${t.side}</td><td>${t.entry}</td><td>${t.exit}</td><td>${t.sl}</td><td>${t.lots}</td>
      <td class="${cls(t.pnl)}">${fmt(Calc.tradePips(t), 1)}</td><td class="${cls(t.pnl)}">${fmt(t.pnl)}</td><td>${esc(t.strategy)}</td>
      <td><button data-edit="${esc(t.id)}">Edit</button><button data-del="${esc(t.id)}">Delete</button></td></tr>`).join('') || `<tr><td colspan="11">No trades yet. Add one above or load the demo portfolio.</td></tr>`);
}
const tradeFromForm = () => ({ pair: $('#t_pair').value, side: $('#t_side').value, entry: +$('#t_entry').value, exit: +$('#t_exit').value, sl: +$('#t_sl').value, lots: +$('#t_lots').value, date: $('#t_date').value, strategy: $('#t_strat').value.trim(), notes: $('#t_notes').value.trim() });
function resetForm() { $('#tradeForm').reset(); $('#t_id').value = ''; $('#t_save').textContent = 'Add trade'; $('#t_cancel').hidden = true; }
function startEdit(id) {
  const t = trades.find((x) => String(x.id) === id); if (!t) return;
  $('#t_id').value = id; $('#t_pair').value = t.pair; $('#t_side').value = t.side; $('#t_entry').value = t.entry; $('#t_exit').value = t.exit; $('#t_sl').value = t.sl;
  $('#t_lots').value = t.lots; $('#t_date').value = t.date; $('#t_strat').value = t.strategy || ''; $('#t_notes').value = t.notes || '';
  $('#t_save').textContent = 'Save changes'; $('#t_cancel').hidden = false; $('#tradeForm').scrollIntoView();
}

/* ---------- analytics ---------- */
/** Dependency-free SVG line chart: grid, price axis, last-value tag and hover crosshair (CSS-driven). */
function line(values, color, fill) {
  const W = 560, H = 220, L = 8, R = 62, T = 10, B = 10;
  const min = Math.min(...values), max = Math.max(...values), span = max - min || 1;
  const x = (i) => L + (i / Math.max(values.length - 1, 1)) * (W - L - R), y = (v) => H - B - ((v - min) / span) * (H - T - B);
  const grid = [0, 1, 2, 3, 4].map((k) => { const v = min + (span * k) / 4; return `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#2a2e39"/><text x="${W - R + 6}" y="${y(v) + 4}" fill="#787b86" font-size="11">${fmt(v, 0)}</text>`; }).join('');
  const d = values.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1)).join('');
  const cw = (W - L - R) / Math.max(values.length - 1, 1);
  const hv = values.map((v, i) => `<g class="hv"><line x1="${x(i)}" x2="${x(i)}" y1="${T}" y2="${H - B}" stroke="#787b86" stroke-dasharray="3 3"/><circle cx="${x(i)}" cy="${y(v)}" r="4" fill="${color}"/><rect x="${x(i) - cw / 2}" y="0" width="${cw}" height="${H}" fill="transparent"><title>${i ? 'Trade ' + i : 'Start'}: ${fmt(v)}</title></rect></g>`).join('');
  const ly = y(values.at(-1));
  return `<svg viewBox="0 0 ${W} ${H}" role="img">${grid}<path d="${d}L${x(values.length - 1)} ${H - B}L${L} ${H - B}Z" fill="${fill}"/><path d="${d}" fill="none" stroke="${color}" stroke-width="2"/>
    <rect x="${W - R + 2}" y="${ly - 9}" width="58" height="18" rx="3" fill="${color}"/><text x="${W - R + 6}" y="${ly + 4}" fill="#fff" font-size="11">${fmt(values.at(-1), 0)}</text>${hv}</svg>`;
}
/** Indicative price of a pair from USD-based rates (base/quote). */
const priceOf = (p) => rates[p.slice(0, 3)] / rates[p.slice(3)];
function chgCell(p) {
  const c = history ? changePct(seriesOf(p)) : null;
  return c === null ? '<span>-</span>' : `<span class="${cls(c)}">${c >= 0 ? '+' : ''}${c.toFixed(2)}%</span>`;
}
function renderMarket() {
  const px = (p) => priceOf(p).toFixed(p.endsWith('JPY') ? 3 : 5), cur = $('#c_pair').value;
  const t = Calc.PAIRS.map((p) => `<span><b>${p}</b><i class="num">${px(p)}</i></span>`).join('');
  $('#ticker').innerHTML = t + t;
  $('#watch').innerHTML = Calc.PAIRS.map((p) => `<button class="wr num${p === cur ? ' on' : ''}" data-pair="${p}"><b>${p}</b><span>${px(p)}</span>${chgCell(p)}</button>`).join('');
}
function renderStats() {
  const s = lastStats = analyze(trades, settings.balance, settings.acct, rates);
  const pf = Number.isFinite(s.profitFactor) ? s.profitFactor.toFixed(2) : '∞';
  const k = (l, v, c = '') => `<div class="kpi"><small>${l}</small><b class="num ${c}">${v}</b></div>`;
  $('#kpis').innerHTML = k('Net P&L', fmt(s.net) + ' ' + settings.acct, cls(s.net)) + k('Win rate', s.winRate.toFixed(1) + '%') + k('Profit factor', pf) +
    k('Max drawdown', fmt(s.maxDD) + ` (${s.maxDDPct.toFixed(1)}%)`, 'down') + k('Expectancy / trade', fmt(s.expectancy), cls(s.expectancy)) + k('Trades', s.n);
  $('#eq').innerHTML = s.n ? line(s.curve, '#2962ff', 'rgba(41,98,255,.15)') : '<p>No trades yet.</p>';
  $('#dd').innerHTML = s.n ? line(s.dd, '#ef5350', 'rgba(239,83,80,.15)') : '<p>No trades yet.</p>';
  const rows = Object.entries(s.byPair).sort((a, b) => b[1].pnl - a[1].pnl), m = Math.max(...rows.map((r) => Math.abs(r[1].pnl)), 1);
  $('#pairs').innerHTML = rows.map(([p, v]) => `<div class="row num" style="margin:6px 0"><span style="width:64px">${p}</span>
    <span style="flex:1;height:10px;background:var(--line);border-radius:4px;overflow:hidden"><i style="display:block;height:100%;width:${(Math.abs(v.pnl) / m) * 100}%;background:var(--${v.pnl >= 0 ? 'up' : 'down'})"></i></span>
    <span class="${cls(v.pnl)}" style="width:80px;text-align:right">${fmt(v.pnl)}</span><small>${v.n}t</small></div>`).join('') || '<p>No trades yet.</p>';
  lastFindings = coach(s, settings.balance);
  $('#coach').innerHTML = lastFindings.map((f) => `<div class="f ${f.level}"><b>${esc(f.title)}</b><br>${esc(f.detail)}</div>`).join('');
}

/** TradingView-style chart with a long/short position tool (entry, stop, target) and journal markers. */
function renderChart() {
  const el = $('#chart'); if (!el) return;
  if (!window.LightweightCharts) { el.innerHTML = '<p class="note">Chart library could not load. Check your connection.</p>'; return; }
  if (histError) { el.innerHTML = '<p class="note">Daily history is unavailable right now.</p>'; return; }
  if (!history) { if (!chart) el.innerHTML = '<p class="note">Loading daily rates...</p>'; return; }
  try {
    if (!chart) {
      el.innerHTML = '';
      chart = LightweightCharts.createChart(el, { autoSize: true, layout: { background: { color: '#1e222d' }, textColor: '#787b86' },
        grid: { vertLines: { color: '#2a2e39' }, horzLines: { color: '#2a2e39' } }, rightPriceScale: { borderColor: '#2a2e39' }, timeScale: { borderColor: '#2a2e39' } });
      series = chart.addAreaSeries({ lineColor: '#2962ff', topColor: 'rgba(41,98,255,.3)', bottomColor: 'rgba(41,98,255,0)', lineWidth: 2 });
    }
    const pair = $('#c_pair').value, ps = Calc.pipSize(pair), data = seriesOf(pair).slice(-tf);
    $('#chartTitle').textContent = `${pair.slice(0, 3)}/${pair.slice(3)} · 1D`;
    series.applyOptions({ priceFormat: { type: 'price', precision: pair.endsWith('JPY') ? 3 : 5, minMove: ps / 10 } });
    series.setData(data);
    lines.forEach((l) => series.removePriceLine(l)); lines = [];
    const entry = data.at(-1).value, dir = $('#c_side').value === 'buy' ? 1 : -1, sl = +$('#c_sl').value, tp = +$('#c_tp').value;
    const add = (price, color, title) => lines.push(series.createPriceLine({ price, color, lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title }));
    add(entry, '#d1d4dc', 'Entry'); if (sl > 0) add(entry - dir * sl * ps, '#ef5350', 'Stop'); if (tp > 0) add(entry + dir * tp * ps, '#26a69a', 'Target');
    const first = data[0].time;
    series.setMarkers(trades.filter((t) => t.pair === pair && t.date.slice(0, 10) >= first).map((t) => {
      const time = data.filter((d) => d.time <= t.date.slice(0, 10)).at(-1).time, win = Calc.tradePnl(t, settings.acct, rates) >= 0;
      return { time, position: t.side === 'buy' ? 'belowBar' : 'aboveBar', shape: t.side === 'buy' ? 'arrowUp' : 'arrowDown', color: win ? '#26a69a' : '#ef5350', text: t.side };
    }).sort((a, b) => a.time.localeCompare(b.time)));
    chart.timeScale().fitContent();
  } catch (e) { say('Chart error: ' + e.message); }
}

/** First visit in local mode: preload the demo portfolio so the analytics are never empty. */
async function boot() {
  await refresh();
  try {
    if (mode === 'local' && !trades.length && !localStorage.getItem('fxj.seen')) {
      await repo.replaceAll(DEMO_TRADES); await refresh();
      say('Demo portfolio loaded. Use "Clear all" to start with your own trades.', true);
    }
    localStorage.setItem('fxj.seen', '1');
  } catch { /* storage blocked: skip the preload */ }
}

function render() { renderCalc(); renderJournal(); renderStats(); renderMarket(); renderChart(); }
async function refresh() { trades = await repo.list(); render(); }

/* ---------- wiring ---------- */
function init() {
  const opts = (arr, all) => (all ? '<option value="">All pairs</option>' : '') + arr.map((x) => `<option>${x}</option>`).join('');
  $('#c_pair').innerHTML = $('#t_pair').innerHTML = opts(Calc.PAIRS); $('#f_pair').innerHTML = opts(Calc.PAIRS, true);
  $('#acct').innerHTML = opts(Object.keys(Calc.FALLBACK_RATES));
  $('#acct').value = settings.acct; $('#balance').value = settings.balance;

  document.querySelectorAll('.rail button').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('.rail button').forEach((x) => x.classList.toggle('on', x === b));
    ['calc', 'journal', 'stats'].forEach((id) => ($('#' + id).hidden = id !== b.dataset.tab));
  }));
  for (const id of ['balance', 'acct']) $('#' + id).addEventListener('change', () => {
    const bal = +$('#balance').value;
    if (!(bal > 0)) { say('Balance must be greater than zero.'); $('#balance').value = settings.balance; return; }
    Object.assign(settings, { balance: bal, acct: $('#acct').value }); Settings.save(settings); say(''); render();
  });
  $('#calcForm').addEventListener('input', () => { renderCalc(); renderMarket(); renderChart(); });
  $('#watch').addEventListener('click', (e) => { const b = e.target.closest('[data-pair]'); if (b) { $('#c_pair').value = $('#t_pair').value = b.dataset.pair; renderCalc(); renderMarket(); renderChart(); } });
  $('#f_pair').addEventListener('change', renderJournal); $('#f_strat').addEventListener('input', renderJournal);

  $('#tradeForm').addEventListener('submit', (e) => { e.preventDefault(); guard(async () => {
    const t = tradeFromForm(), err = Calc.validateTrade(t); if (err) throw new Error(err);
    const id = $('#t_id').value; id ? await repo.update(id, t) : await repo.create(t);
    resetForm(); await refresh(); say('Trade saved.', true);
  })(); });
  $('#t_cancel').addEventListener('click', resetForm);
  $('#tbl').addEventListener('click', (e) => guard(async () => {
    if (e.target.dataset.edit) startEdit(e.target.dataset.edit);
    if (e.target.dataset.del && confirm('Delete this trade?')) { await repo.remove(e.target.dataset.del); await refresh(); }
  })());
  $('#demo').addEventListener('click', guard(async () => { await repo.replaceAll(DEMO_TRADES); await refresh(); say('Loaded 15 demo trades.', true); }));
  $('#clear').addEventListener('click', guard(async () => { if (!confirm('Delete all trades?')) return; for (const t of trades) await repo.remove(t.id); await refresh(); }));
  $('#askAI').addEventListener('click', guard(async () => {
    $('#llm').textContent = 'Thinking…'; try { $('#llm').textContent = await askLLM($('#apiKey').value.trim(), lastStats, lastFindings); } catch (e) { $('#llm').textContent = ''; throw e; }
  }));
  $('#tfs').addEventListener('click', (e) => { const b = e.target.closest('[data-tf]'); if (!b) return; tf = +b.dataset.tf; document.querySelectorAll('#tfs button').forEach((x) => x.classList.toggle('on', x === b)); renderChart(); });
  loadHistory().then((h) => { history = h; useHistoryRates(); render(); }).catch(() => { histError = true; renderChart(); });
  boot().catch((e) => say(e.message)); loadRates();
}
init();
