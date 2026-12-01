# FX Journaler Pro

Forex position-size calculator, trade journal and performance analytics.
**Live demo:** https://rahulmhaskar95.github.io/forex-Journal-website/ (click **Load demo portfolio**).

![Calculator](docs/calculator.png) ![Analytics](docs/analytics.png)
<!-- Add screenshots to /docs -->

## Architecture

```mermaid
flowchart LR
  UI[app.js UI renderer] --> CALC[calculator.js engine]
  UI --> AN[analytics.js] --> CALC
  UI --> AI[aiCoach.js rules + optional LLM]
  UI --> REPO{{api.js Repo interface}}
  REPO -->|default| LS[(localStorage)]
  REPO -->|"?api=URL"| REST[Spring Boot /api/v1/trades]
  REST --> SVC[TradeService] --> JPA[Hibernate] --> DB[(MySQL)]
  UI -.-> FX[open.er-api.com rates]
```

**Dual mode:** GitHub Pages serves only static files, so the default repository is `LocalRepo` (localStorage). Both repositories implement the same async `list/create/update/remove` interface; adding `?api=http://localhost:8080` swaps in `RestRepo` with no UI changes.

## Tech choices
| Choice | Why |
|---|---|
| Vanilla ES modules | Zero build step, deploys as-is to Pages, reviewable in the browser |
| Hand-rolled SVG charts | No dependencies for two line charts |
| Spring Boot + Hibernate + MySQL | Production path: validation, transactions, `BigDecimal` prices |

## Formulas (see `js/calculator.js`)
- Pip size: `0.01` for JPY-quoted pairs, else `0.0001`
- Pip value per standard lot (account ccy) = `100000 × pipSize × quote→account rate`
- Lots = `balance × risk% ÷ (stopLossPips × pipValuePerLot)`
- Trade P&L = `pips × pipValuePerLot × lots`; Reward:Risk = `TP pips ÷ SL pips`
- Profit factor = `gross profit ÷ |gross loss|`; Max drawdown = largest peak-to-trough equity fall
- Cross-currency accounts convert through USD (rates fetched live, with static fallback)

Edge cases handled: JPY precision, zero/negative stop-loss, non-positive balance, risk outside 0-100%, stop on the wrong side of entry, wrong-currency accounts.

## AI coach
Rule-based analysis (always on) flags over-leveraging (>2% risk), inconsistent risk, revenge trading (larger size within 6h of a loss), best/worst pairs and sessions. Optionally paste an Anthropic API key to get an LLM review; the key stays in the tab and is never stored.
Note: P&L uses current exchange rates, and session times are treated as UTC.

## Run
**Frontend:** push the repo root to GitHub, enable Pages (main branch, `/`). Locally: `python3 -m http.server 5500`.

**Backend:** JDK 17+ and MySQL, or Docker.
- Docker: `docker compose up`, then open http://localhost:5500/?api=http://localhost:8080
- Manual: set `DB_URL`, `DB_USER`, `DB_PASSWORD`, run `mvn -f backend/pom.xml spring-boot:run`, then open `index.html?api=http://localhost:8080`

## Tests & CI
- Frontend: `npm test` (Node built-in runner, no dependencies) covers pip values, JPY handling, sizing validation, P&L, drawdown, profit factor and the coach rules.
- Backend: `mvn -f backend/pom.xml test` (JUnit 5 + Mockito).
- GitHub Actions runs both on every push (`.github/workflows/ci.yml`).

## API
| Method | Path |
|---|---|
| GET | `/api/v1/trades?pair=EURUSD` |
| POST | `/api/v1/trades` |
| PUT / DELETE | `/api/v1/trades/{id}` |
