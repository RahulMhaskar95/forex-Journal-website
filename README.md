# FX Journaler Pro

[![CI](https://github.com/rahulmhaskar95/forex-Journal-website/actions/workflows/ci.yml/badge.svg)](https://github.com/rahulmhaskar95/forex-Journal-website/actions)

Forex position-size, pip-value and margin calculator with a trade journal, performance analytics and an AI trade coach, in a TradingView-style terminal UI.

**Live demo:** https://rahulmhaskar95.github.io/forex-Journal-website/ (opens with a 15-trade demo portfolio)

![Analytics dashboard](docs/analytics.png)
![Trade journal](docs/journal.png)

## Features
- **Risk calculator:** account balance, risk %, stop-loss pips, pair, leverage and direction give lot size (standard, mini or micro), pip value, units, margin and reward:risk, with a risk/reward bar.
- **Chart + position tool:** [Lightweight Charts](https://github.com/tradingview/lightweight-charts) (TradingView, open source) with entry, stop and target lines driven by the calculator, and arrows for logged trades.
- **Trade journal:** add, edit, delete and filter trades with strategy tags and notes, with validation (stop on the wrong side of entry, zero risk, bad prices).
- **Analytics:** win rate, profit factor, expectancy, max drawdown, equity curve, drawdown chart and P&L by pair.
- **AI coach:** rule-based analysis always on (over-leveraging, inconsistent risk, revenge trading, best and worst pairs and sessions); optional LLM review with your own API key (kept in the tab only).
- **Dual mode:** static `localStorage` mode on GitHub Pages, or `?api=http://localhost:8080` to use the Spring Boot + MySQL backend through the same repository interface.

## Architecture

```mermaid
flowchart LR
  UI[app.js UI renderer] --> CALC[calculator.js engine]
  UI --> AN[analytics.js] --> CALC
  UI --> AI[aiCoach.js rules + optional LLM]
  UI --> MKT[market.js]
  UI --> REPO{{api.js Repo interface}}
  MKT -->|daily ECB rates| FRK[Frankfurter API]
  UI -.->|live rates| ER[open.er-api.com]
  REPO -->|default| LS[(localStorage)]
  REPO -->|"?api=URL"| REST[Spring Boot /api/v1/trades]
  REST --> SVC[TradeService] --> JPA[Hibernate] --> DB[(MySQL)]
```

| Layer | File | Responsibility |
|---|---|---|
| Calculation engine | `js/calculator.js` | Pure functions: pip size and value, sizing, margin, P&L, validation |
| Analytics | `js/analytics.js` | Equity curve, drawdown, profit factor, per-pair stats |
| Coach | `js/aiCoach.js` | Rule engine and optional LLM call |
| Market data | `js/market.js` | Historical daily closes and derived pair series |
| Storage / API client | `js/api.js` | `LocalRepo` and `RestRepo` behind one interface, demo data |
| UI | `js/app.js`, `index.html`, `styles.css` | Rendering and event wiring |

**Why vanilla ES modules:** zero build step, deploys as-is to GitHub Pages, and every file can be read in the browser.

## Formulas (see `js/calculator.js`)
- Pip size: `0.01` for JPY-quoted pairs, else `0.0001`
- Pip value per standard lot (account currency) = `100000 x pipSize x quote-to-account rate`
- Lots = `balance x risk% / (stopLossPips x pipValuePerLot)`
- Trade P&L = `pips x pipValuePerLot x lots`; Reward:Risk = `TP pips / SL pips`
- Margin = `base units converted to account currency / leverage`
- Profit factor = `gross profit / |gross loss|`; Max drawdown = largest peak-to-trough fall of the equity curve
- Non-USD accounts convert through USD using live rates, with fallbacks to ECB daily rates and then a static table

## Limitations
- Chart data is daily ECB reference closes: no intraday candles. Prices are indicative, not for execution.
- P&L uses current exchange rates for conversion, and journal times are treated as UTC.
- Educational tool, not financial advice.

## Run
**Frontend:** push to GitHub and enable Pages (Settings, Pages, branch `main`, folder `/`). Locally: `npm run serve`, then open http://localhost:5500.

**Backend:** JDK 17+ and MySQL, or Docker.
- Docker: `docker compose up`, then open http://localhost:5500/?api=http://localhost:8080
- Manual: set `DB_URL`, `DB_USER`, `DB_PASSWORD`, run `mvn -f backend/pom.xml spring-boot:run`, then open `index.html?api=http://localhost:8080`

## Tests & CI
- Frontend: `npm test` (Node built-in runner, no dependencies): pip values, JPY handling, sizing validation, margin, P&L, drawdown, profit factor, pair series and coach rules.
- Backend: `mvn -f backend/pom.xml test` (JUnit 5 + Mockito).
- GitHub Actions runs both on every push.

## API
| Method | Path |
|---|---|
| GET | `/api/v1/trades?pair=EURUSD` |
| POST | `/api/v1/trades` |
| PUT / DELETE | `/api/v1/trades/{id}` |

## License
MIT
