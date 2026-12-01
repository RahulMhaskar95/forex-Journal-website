/**
 * Storage service + API adapter. Both repositories expose the same async interface
 * (list/create/update/remove), so the UI never knows which backend it is talking to.
 * Remote contract (Spring Boot): GET/POST /api/v1/trades, PUT/DELETE /api/v1/trades/{id}
 */
const KEY = 'fxj.trades.v1';
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));

export class LocalRepo {
  #read() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } }
  #write(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { throw new Error('Browser storage is unavailable or full.'); } }
  async list() { return this.#read(); }
  async create(t) { const n = { ...t, id: uid() }; this.#write([...this.#read(), n]); return n; }
  async update(id, t) { this.#write(this.#read().map((x) => (x.id === id ? { ...t, id } : x))); return { ...t, id }; }
  async remove(id) { this.#write(this.#read().filter((x) => x.id !== id)); }
  async replaceAll(list) { this.#write(list.map((t) => ({ ...t, id: uid() }))); }
}

export class RestRepo {
  constructor(base) { this.base = base.replace(/\/$/, ''); }
  async #call(path, opt = {}) {
    const res = await fetch(this.base + path, { headers: { 'content-type': 'application/json' }, ...opt });
    if (!res.ok) throw new Error(`API ${res.status}: ${await res.text().catch(() => res.statusText)}`);
    return res.status === 204 ? null : res.json();
  }
  list() { return this.#call('/api/v1/trades'); }
  create(t) { return this.#call('/api/v1/trades', { method: 'POST', body: JSON.stringify(t) }); }
  update(id, t) { return this.#call(`/api/v1/trades/${id}`, { method: 'PUT', body: JSON.stringify(t) }); }
  remove(id) { return this.#call(`/api/v1/trades/${id}`, { method: 'DELETE' }); }
  async replaceAll() { throw new Error('Demo data is local-only.'); }
}

/** Use ?api=http://localhost:8080 to switch to the Spring Boot backend. */
export function createRepo() {
  const api = new URLSearchParams(location.search).get('api');
  return api ? { repo: new RestRepo(api), mode: 'REST ' + api } : { repo: new LocalRepo(), mode: 'local' };
}

export const Settings = {
  load() { try { return { balance: 10000, acct: 'USD', ...JSON.parse(localStorage.getItem('fxj.settings')) }; } catch { return { balance: 10000, acct: 'USD' }; } },
  save(s) { try { localStorage.setItem('fxj.settings', JSON.stringify(s)); } catch { /* non-fatal */ } },
};

// [pair, side, entry, exit, stopLoss, lots, openedUTC, strategy]; trades 8-9 are a deliberate revenge-trading streak.
const D = [
  ['EURUSD','buy',1.0850,1.0905,1.0820,0.5,'2026-09-01T08:30','Breakout'],['GBPUSD','sell',1.2700,1.2640,1.2735,0.4,'2026-09-02T09:10','Trend'],
  ['USDJPY','buy',148.20,147.90,147.90,0.3,'2026-09-03T01:15','Range'],['EURUSD','sell',1.0920,1.0890,1.0950,0.5,'2026-09-04T14:00','Reversal'],
  ['GBPJPY','buy',188.40,189.60,187.90,0.3,'2026-09-07T08:05','Breakout'],['AUDUSD','buy',0.6600,0.6575,0.6575,0.5,'2026-09-08T02:30','Trend'],
  ['EURUSD','buy',1.0880,1.0852,1.0850,0.6,'2026-09-09T15:00','Reversal'],['EURUSD','buy',1.0870,1.0842,1.0840,1.2,'2026-09-09T16:20','Reversal'],
  ['GBPUSD','buy',1.2650,1.2615,1.2615,1.6,'2026-09-09T18:05','Trend'],['USDJPY','sell',149.00,148.40,149.40,0.3,'2026-09-10T09:00','Trend'],
  ['USDCAD','sell',1.3550,1.3500,1.3590,0.4,'2026-09-11T13:45','Breakout'],['EURUSD','sell',1.0900,1.0860,1.0930,0.4,'2026-09-14T08:40','Trend'],
  ['NZDUSD','buy',0.6100,0.6140,0.6070,0.5,'2026-09-15T03:00','Breakout'],['GBPJPY','sell',190.00,190.50,190.50,0.3,'2026-09-16T10:30','Range'],
  ['USDCHF','sell',0.9000,0.8955,0.9030,0.4,'2026-09-17T14:10','Reversal'],
];
export const DEMO_TRADES = D.map(([pair, side, entry, exit, sl, lots, date, strategy]) => ({ pair, side, entry, exit, sl, lots, date, strategy, notes: 'Demo trade' }));
