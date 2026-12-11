# OlbizTech Top Clients Analytics Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build an autonomous Nuxt 4 REST API and responsive analytics dashboard that identifies and ranks the best clients over preset or custom calendar periods from `[OlbizTech]_transactions.csv` (~50 MB, 163,174 rows), merging `CLIENT_NAME` and `XXX - CLIENT_NAME` labels accurately.

**Architecture:** Full-stack Nuxt 4 application where Nitro (`server/`) parses the semicolon-delimited RFC-4180 CSV once into a daily-bucketed in-memory analytical store (with optional `.cache/` snapshot keyed by CSV `mtime + size`) and exposes REST endpoints under `/api/*`, while Vue 3 (`app/`) renders a responsive financial dashboard consuming those endpoints via `useFetch`. Both layers share strict TypeScript contracts in `shared/`.

**Tech Stack:** Nuxt 4 (`^4.2` / latest 4.x), Vue 3.5 (`<script setup lang="ts">`), Nitro, Tailwind CSS (`@nuxtjs/tailwindcss`), `@nuxt/icon` (`@iconify-json/lucide`), TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-11-top-clients-analytics-design.md`

## Global Constraints

- Runtime compatibility: Node.js 22+ / 24+ (`v24.15.0` installed locally), zero C++ native addons (`node-gyp`), zero mandatory external database daemon.
- Primary dataset `[OlbizTech]_transactions.csv` and `gateway_payer.csv` at repository root must never be modified or deleted.
- Revenue and rankings count **only** transactions where `status === 'Success'`. Non-`Success` statuses (`Dropped`, `APIError`, `FAILED`, etc.) are counted separately in `failedCount` / `successRate`.
- Client label rule: `CLIENT_NAME` and `XXX - CLIENT_NAME` map to the same canonical client (`^\s*([A-Za-z0-9_]+)\s+-\s+(.+?)\s*$`), preserving internal hyphens without surrounding spaces (`GUY-SAT`, `PRO-TECH`, `GRACE-change  TV`, `PRO-SERVICE INTL MANAGEMENT`).
- Period rule: `last_week` (`[J-7, J-1]`) and `last_28_days` (`[J-28, J-1]`) must **exclude** the reference day `J`.
- Standalone production execution: `npm run build` followed by `npm start` (`node .output/server/index.mjs`) serves both the API and UI on Debian/Ubuntu/Mint and Windows.

## Review Focus

1. **Multiline quoted CSV cells & UTF-8 BOM:** `message` column contains multiline quoted strings with `;` and newlines, and line 1 starts with `\uFEFFid` — parser must read all 163,174 rows with 0 column shifts (tested in Task 2).
2. **Hyphenated client names without spaces:** `GUY-SAT` and `78 - GUY-SAT` must both normalize to `GUY-SAT` (not `SAT`), and `PRO-TECH` must remain `PRO-TECH` (tested in Task 2).
3. **Current-day exclusion on `last_week` and `last_28_days`:** Transactions timestamped on `refDate` (e.g. `2026-12-11 09:24:38`) must appear in `today` and never in `last_week` or `last_28_days` (tested in Task 3).
4. **Invalid calendar dates and reversed custom ranges:** `2026-02-30`, malformed ISO strings, or `startDate > endDate` must throw a `400` validation error rather than silently returning empty arrays (tested in Task 3 & Task 4).
5. **Special characters in `clientKey` route parameter:** Client keys containing spaces, `+`, `&`, apostrophes, or accents (`HORIZON+`, `ETS NSAIVETH&CO`, `FOP’S COMMUNICATION`, `DIFFÉRENCE TV`) must round-trip cleanly via `encodeURIComponent` / `decodeURIComponent` on `GET /api/clients/[clientKey]` (tested in Task 4).

---

### Task 1: Project Scaffolding, Shared Contracts & Formatters

**Files:**
- Create: `package.json`
- Create: `nuxt.config.ts`
- Create: `tsconfig.json`
- Create: `vitest.config.ts`
- Create: `.gitignore`
- Create: `shared/types/analytics.ts`
- Create: `shared/utils/formatters.ts`
- Test: `tests/unit/formatters.test.ts`

**Interfaces:**
- Produces in `shared/types/analytics.ts`:
  - `PeriodPreset = 'today' | 'yesterday' | 'last_week' | 'last_28_days' | 'custom'`
  - `WalletFilter = 'all' | 'orange-money' | 'mtn-momo'`
  - `SortField = 'amount' | 'transactions'`
  - `ResolvedPeriod { preset: PeriodPreset; startDate: string; endDate: string; referenceDate: string; excludesToday: boolean; dayCount: number }`
  - `TopClientsQuery { period?: PeriodPreset; startDate?: string; endDate?: string; limit?: number; offset?: number; sortBy?: SortField; search?: string; wallet?: WalletFilter; asOf?: string }`
  - `WalletMetrics { amount: number; transactions: number }`
  - `LabelBreakdown { label: string; amount: number; transactions: number }`
  - `ClientRankingItem { rank: number; clientKey: string; clientName: string; clientCode: string | null; rawLabels: string[]; labelBreakdown: LabelBreakdown[]; totalAmount: number; transactionCount: number; averageAmount: number; sharePercent: number; failedCount: number; successRate: number; lastTransactionAt: string; wallets: { orangeMoney: WalletMetrics; mtnMomo: WalletMetrics } }`
  - `DailyPoint { date: string; amount: number; transactions: number }`
  - `TopClientsResponse { period: ResolvedPeriod; dataset: { minDate: string; maxDate: string }; summary: { totalAmount: number; totalTransactions: number; activeClients: number; averageAmount: number; wallets: { orangeMoney: WalletMetrics; mtnMomo: WalletMetrics }; dailySeries: DailyPoint[] }; pagination: { limit: number; offset: number; total: number }; clients: ClientRankingItem[] }`
  - `ClientTransactionRecord { id: string; createdOn: string; amount: number; wallet: string; phone: string; rawLabel: string; processorTxId: string }`
  - `ClientDetailResponse { period: ResolvedPeriod; client: ClientRankingItem; dailySeries: DailyPoint[]; recentTransactions: ClientTransactionRecord[] }`
  - `HealthResponse { status: 'ok'; csvFile: string; totalRows: number; successRows: number; distinctClients: number; datasetMinDate: string; datasetMaxDate: string; parseDurationMs: number }`
- Produces in `shared/utils/formatters.ts`:
  - `formatCurrencyFCFA(amount: number): string`
  - `formatCompactFCFA(amount: number): string`
  - `formatDateRangeFr(startDate: string, endDate: string): string`
  - `formatPercent(value: number): string`

- [ ] **Step 1: Initialize Git and create `package.json`, `nuxt.config.ts`, `tsconfig.json`, `vitest.config.ts`, `.gitignore`**

Configure `package.json` scripts (`dev`, `build`, `start: "node .output/server/index.mjs"`, `test: "vitest run"`, `test:watch: "vitest"`), dependencies (`nuxt`, `vue`, `vue-router`, `@nuxtjs/tailwindcss`, `@nuxt/icon`, `@iconify-json/lucide`), and devDependencies (`vitest`, `typescript`, `@types/node`). Ignore `node_modules/`, `.nuxt/`, `.output/`, `.cache/` in `.gitignore`. Install dependencies with `npm install`.

- [ ] **Step 2: Write failing formatter tests in `tests/unit/formatters.test.ts`**

```ts
import { describe, expect, it } from 'vitest'
import { formatCurrencyFCFA, formatDateRangeFr, formatPercent } from '../../shared/utils/formatters'

describe('formatters', () => {
  it('formats integer XAF amounts with French thousands grouping and FCFA suffix', () => {
    expect(formatCurrencyFCFA(0)).toContain('0')
    expect(formatCurrencyFCFA(1250000)).toMatch(/1[\s\u202f]250[\s\u202f]000\s*FCFA/)
  })

  it('formats single-day and multi-day French calendar ranges cleanly', () => {
    expect(formatDateRangeFr('2026-12-10', '2026-12-10')).toContain('10')
    expect(formatDateRangeFr('2026-11-13', '2026-12-10')).toContain('→')
  })

  it('formats percentages to 1 decimal place', () => {
    expect(formatPercent(92.184)).toBe('92,2 %')
  })
})
```

- [ ] **Step 3: Run Vitest to confirm failure**

Run: `npx vitest run tests/unit/formatters.test.ts`
Expected: FAIL (`Cannot find module '../../shared/utils/formatters'`).

- [ ] **Step 4: Implement `shared/types/analytics.ts` and `shared/utils/formatters.ts`**

Implement the exact exported interfaces and French locale formatters.

- [ ] **Step 5: Run Vitest to verify pass and commit**

Run: `npx vitest run tests/unit/formatters.test.ts`
Expected: PASS.
Commit: `git add package.json package-lock.json nuxt.config.ts tsconfig.json vitest.config.ts .gitignore shared/ tests/unit/formatters.test.ts && git commit -m "chore: scaffold Nuxt 4 project and shared analytics contracts"`

---

### Task 2: Fast RFC-4180 CSV Parser & Client Label Normalizer

**Files:**
- Create: `server/utils/csvParser.ts`
- Create: `server/utils/clientNormalizer.ts`
- Test: `tests/unit/csvParser.test.ts`
- Test: `tests/unit/clientNormalizer.test.ts`

**Interfaces:**
- Produces in `server/utils/csvParser.ts`:
  - `parseCsvRows(content: string, delimiter: string, onRow: (fields: string[], rowIndex: number) => void): void` — slice-based index scanner (`indexOf` for fast jumps over unquoted segments, full RFC-4180 state machine when `"` is encountered, strips leading `\uFEFF` BOM and `\r\n` / `\n`).
- Produces in `server/utils/clientNormalizer.ts`:
  - `NormalizedClient { canonicalKey: string; clientName: string; clientCode: string | null; rawLabel: string }`
  - `normalizeClientLabel(rawLabel: string): NormalizedClient`

- [ ] **Step 1: Write failing unit tests in `tests/unit/csvParser.test.ts` and `tests/unit/clientNormalizer.test.ts`**

Test cases in `csvParser.test.ts`:
- Strips UTF-8 BOM `\uFEFF` from first header field (`\uFEFFid;amount` → `['id', 'amount']`).
- Parses multiline quoted fields containing `;`, `\n`, `\r\n`, and escaped `""` (mirroring line 163297's Orange Money `APIError` payload) without shifting subsequent columns.
- Skips trailing empty newline cleanly.

Test cases in `clientNormalizer.test.ts`:
- Merges `'DINOSAT'` and `'68 - DINOSAT'` to `canonicalKey: 'DINOSAT'`, `clientName: 'DINOSAT'`, extracting `clientCode: '68'` when present.
- Merges literal spec pattern `'CLIENT_NAME'` and `'XXX - CLIENT_NAME'` to `canonicalKey: 'CLIENT_NAME'`, `clientCode: 'XXX'`.
- Preserves internal hyphens without spaces: `'GUY-SAT'` and `'78 - GUY-SAT'` both yield `canonicalKey: 'GUY-SAT'`, `clientName: 'GUY-SAT'`; `'PRO-TECH'` yields `'PRO-TECH'`; `'PRO-SERVICE INTL MANAGEMENT'` yields `'PRO-SERVICE INTL MANAGEMENT'`; `'242 - GRACE-change  TV'` and `'GRACE-change  TV'` share the same `canonicalKey`.
- Normalizes surrounding whitespace and case differences into the same `canonicalKey`.

- [ ] **Step 2: Run Vitest to confirm failure**

Run: `npx vitest run tests/unit/csvParser.test.ts tests/unit/clientNormalizer.test.ts`
Expected: FAIL (missing modules).

- [ ] **Step 3: Implement `server/utils/csvParser.ts` and `server/utils/clientNormalizer.ts`**

Use substring slicing (`content.slice(start, pos)`) instead of per-character concatenation so 50 MB parses in < 400 ms. Match `/^\s*([A-Za-z0-9_]+)\s+-\s+(.+?)\s*$/` in `normalizeClientLabel`.

- [ ] **Step 4: Run Vitest to verify pass and commit**

Run: `npx vitest run tests/unit/csvParser.test.ts tests/unit/clientNormalizer.test.ts`
Expected: PASS.
Commit: `git add server/utils/csvParser.ts server/utils/clientNormalizer.ts tests/unit/csvParser.test.ts tests/unit/clientNormalizer.test.ts && git commit -m "feat(server): add RFC-4180 CSV parser and client label normalizer"`

---

### Task 3: Calendar Period Resolver & In-Memory Analytics Engine

**Files:**
- Create: `server/utils/periodResolver.ts`
- Create: `server/utils/analyticsEngine.ts`
- Test: `tests/unit/periodResolver.test.ts`
- Test: `tests/unit/analyticsEngine.test.ts`

**Interfaces:**
- Consumes: `shared/types/analytics.ts`, `parseCsvRows`, `normalizeClientLabel`
- Produces in `server/utils/periodResolver.ts`:
  - `PeriodValidationError extends Error` (with `statusCode = 400`)
  - `getTodayInDouala(now?: Date): string`
  - `isValidIsoDate(value: string): boolean`
  - `addCalendarDays(isoDate: string, deltaDays: number): string`
  - `resolvePeriod(input: { period?: string; startDate?: string; endDate?: string; asOf?: string }, now?: Date): ResolvedPeriod`
- Produces in `server/utils/analyticsEngine.ts`:
  - `AnalyticsIndex` class / object created via `buildAnalyticsIndexFromCsv(csvContent: string, csvFileName?: string): AnalyticsIndex`
  - `index.queryTopClients(query: TopClientsQuery, now?: Date): TopClientsResponse`
  - `index.queryClientDetail(clientKey: string, query: TopClientsQuery, now?: Date): ClientDetailResponse | null`
  - `index.exportTopClientsCsv(query: TopClientsQuery, now?: Date): { filename: string; csv: string }`
  - `index.getHealth(): HealthResponse`

- [ ] **Step 1: Write failing unit tests in `tests/unit/periodResolver.test.ts` and `tests/unit/analyticsEngine.test.ts`**

`periodResolver.test.ts` assertions (using `asOf: '2026-12-11'`):
- `today` → `2026-12-11`..`2026-12-11`, `excludesToday: false`, `dayCount: 1`.
- `yesterday` → `2026-12-10`..`2026-12-10`, `excludesToday: true`, `dayCount: 1`.
- `last_week` → `2026-12-04`..`2026-12-10`, `excludesToday: true`, `dayCount: 7` (strictly excludes `2026-12-11`).
- `last_28_days` → `2026-11-13`..`2026-12-10`, `excludesToday: true`, `dayCount: 28` (strictly excludes `2026-12-11`).
- `custom` (or omitted `period` when `startDate` & `endDate` are passed) → exact inclusive range and day count.
- Rejects `2026-02-30`, `2026-13-01`, missing `endDate` on `custom`, and `startDate > endDate` (`2026-12-10` > `2026-12-05`) with `PeriodValidationError` (`statusCode === 400`).

`analyticsEngine.test.ts` assertions on a realistic fixture CSV:
- Merges `'DINOSAT'` and `'68 - DINOSAT'` into a single ranked client with `clientCode: '68'`, combined `totalAmount`, combined `transactionCount`, and accurate `labelBreakdown`.
- Excludes `APIError`, `Dropped`, `FAILED`, `WaitingForPIN` from `totalAmount` and `transactionCount`, while recording them in `failedCount` and computing `successRate`.
- Excludes transactions on `2026-12-11` when querying `last_week` or `last_28_days` with `asOf: '2026-12-11'`, and includes them on `today`.
- Supports `wallet` filtering (`orange-money` vs `mtn-momo`), `sortBy: 'transactions'`, `search` by name or code (`'68'`), `limit`/`offset` pagination, `dailySeries` zero-filling across every day in `[startDate, endDate]`, `queryClientDetail`, and UTF-8 BOM CSV export.

- [ ] **Step 2: Run Vitest to confirm failure**

Run: `npx vitest run tests/unit/periodResolver.test.ts tests/unit/analyticsEngine.test.ts`
Expected: FAIL (missing modules).

- [ ] **Step 3: Implement `server/utils/periodResolver.ts` and `server/utils/analyticsEngine.ts`**

Use pure UTC `Date.UTC` integer day arithmetic in `addCalendarDays` to avoid DST off-by-one bugs. In `analyticsEngine.ts`, aggregate by `(date, clientId)` and `(date, clientId, rawLabelId, wallet)` so queries scan only days within `[startDate, endDate]` in < 5 ms.

- [ ] **Step 4: Run Vitest to verify pass and commit**

Run: `npx vitest run tests/unit/periodResolver.test.ts tests/unit/analyticsEngine.test.ts`
Expected: PASS.
Commit: `git add server/utils/periodResolver.ts server/utils/analyticsEngine.ts tests/unit/periodResolver.test.ts tests/unit/analyticsEngine.test.ts && git commit -m "feat(server): implement period resolver and daily-indexed analytics engine"`

---

### Task 4: Nitro Singleton Store & REST API Routes

**Files:**
- Create: `server/utils/transactionStore.ts`
- Create: `server/utils/queryValidator.ts`
- Create: `server/plugins/01.preload-index.ts`
- Create: `server/api/health.get.ts`
- Create: `server/api/top-clients.get.ts`
- Create: `server/api/top-clients/export.get.ts`
- Create: `server/api/clients/[clientKey].get.ts`
- Test: `tests/unit/realDatasetSmoke.test.ts`

**Interfaces:**
- Consumes: `AnalyticsIndex`, `PeriodValidationError`, `TopClientsQuery`
- Produces:
  - `getTransactionIndex(): AnalyticsIndex` in `server/utils/transactionStore.ts` (resolves `process.env.TRANSACTIONS_CSV_PATH` or `[OlbizTech]_transactions.csv` at `process.cwd()`, caches serialized daily buckets in `.cache/transactions-index-v1.json` keyed on `{ size, mtimeMs }` with graceful in-memory fallback).
  - `parseTopClientsQuery(raw: Record<string, unknown>): TopClientsQuery` in `server/utils/queryValidator.ts` (validates `limit` in `1..500`, `offset >= 0`, `sortBy`, `wallet`, `period`, throwing HTTP `400` on invalid values).
  - HTTP endpoints `GET /api/health`, `GET /api/top-clients`, `GET /api/top-clients/export`, `GET /api/clients/[clientKey]` (using `decodeURIComponent` on `clientKey` so `HORIZON+`, `ETS NSAIVETH&CO`, `FOP’S COMMUNICATION`, and `DIFFÉRENCE TV` resolve accurately).

- [ ] **Step 1: Write failing smoke & validation test in `tests/unit/realDatasetSmoke.test.ts`**

Test `parseTopClientsQuery` validation (rejecting `limit=0`, `limit=9999`, `offset=-1`, invalid `wallet`/`sortBy`) AND load the real `[OlbizTech]_transactions.csv` via `getTransactionIndex()` verifying:
- `health.totalRows === 163174` and `health.successRows === 130253`
- `queryTopClients({ period: 'last_28_days', asOf: '2026-12-11' })` returns merged clients (e.g. `MBAPPE CABLE` has both `MBAPPE CABLE` and `147 - MBAPPE CABLE` in `rawLabels`), executes in < 50 ms, and `queryClientDetail('HORIZON+', { period: 'last_28_days', asOf: '2026-12-11' })` succeeds.

- [ ] **Step 2: Run Vitest to confirm failure**

Run: `npx vitest run tests/unit/realDatasetSmoke.test.ts`
Expected: FAIL (missing modules).

- [ ] **Step 3: Implement `transactionStore.ts`, `queryValidator.ts`, Nitro preload plugin, and all 4 `/api/*` handlers**

Map `PeriodValidationError` and query validation errors to `createError({ statusCode: 400, statusMessage })` in Nitro routes. Add `Content-Disposition: attachment` and `text/csv; charset=utf-8` headers on `/api/top-clients/export`.

- [ ] **Step 4: Run full Vitest suite to verify pass and commit**

Run: `npm test`
Expected: PASS across all 5 test files, confirming exact numbers on the real 50 MB CSV.
Commit: `git add server/ tests/unit/realDatasetSmoke.test.ts && git commit -m "feat(api): expose Nitro REST endpoints backed by cached CSV index"`

---

### Task 5: Nuxt 4 Responsive Analytics Dashboard UI

**Files:**
- Create: `app/assets/css/main.css`
- Create: `app/app.vue`
- Create: `app/composables/useTopClients.ts`
- Create: `app/components/PeriodSelector.vue`
- Create: `app/components/KpiSummaryGrid.vue`
- Create: `app/components/AnalyticsCharts.vue`
- Create: `app/components/TopClientsTable.vue`
- Create: `app/components/ClientDetailDrawer.vue`
- Create: `app/pages/index.vue`

**Interfaces:**
- Consumes: `GET /api/top-clients`, `GET /api/clients/[clientKey]`, `GET /api/top-clients/export`, `shared/types/analytics.ts`, `shared/utils/formatters.ts`
- Produces: Accessible, mobile-first Nuxt 4 financial analytics UI (`/`).

- [ ] **Step 1: Create design tokens in `app/assets/css/main.css` and root shell in `app/app.vue`**

Configure Mode B financial SaaS aesthetic: crisp slate/zinc surfaces (`#F8FAFC` canvas, `#FFFFFF` elevated panels, `#0F172A` primary ink, `#059669` emerald revenue accent, `#EA580C` Orange Money badge, `#CA8A04` MTN MoMo badge), `tabular-nums` on all currency/metric figures, visible focus rings, and `@media (prefers-reduced-motion: reduce)` handling.

- [ ] **Step 2: Implement `app/composables/useTopClients.ts`**

Manage reactive filter state synced with URL query parameters (`period`, `startDate`, `endDate`, `sortBy`, `wallet`, `search`, `limit`, `offset`, `asOf`), debounced search, SSR-compatible `useFetch<TopClientsResponse>('/api/top-clients', { query })`, export URL builder, and on-demand `$fetch<ClientDetailResponse>` when opening a client drawer.

- [ ] **Step 3: Implement `PeriodSelector.vue`, `KpiSummaryGrid.vue`, `AnalyticsCharts.vue`, `TopClientsTable.vue`, `ClientDetailDrawer.vue`, and `app/pages/index.vue`**

Ensure:
- `PeriodSelector.vue` renders all 5 required modes (*Aujourd'hui*, *Hier*, *Semaine dernière*, *28 derniers jours*, *Plage personnalisée* with `Du` / `Au` calendar inputs), displays the resolved date badge (`hors journée en cours` when `excludesToday` is true), and shows a 1-click reference-date banner if system date > `dataset.maxDate`.
- `AnalyticsCharts.vue` renders lightweight responsive SVG charts for Top 10 Clients and Daily Revenue Evolution with empty-state handling.
- `TopClientsTable.vue` renders a desktop data table (`md:block`) and stacked mobile cards (`md:hidden`) with merged-label indicators (`2 libellés fusionnés`) and Orange/MTN split bars.
- `ClientDetailDrawer.vue` shows the exact `labelBreakdown` (`CLIENT_NAME` vs `XXX - CLIENT_NAME`), daily chart, and recent transactions with keyboard `Escape` dismissal.

- [ ] **Step 4: Build Nuxt production bundle and verify zero TypeScript / SSR / build errors**

Run: `npm run build`
Expected: Exit code 0, `.output/server/index.mjs` generated cleanly.
Commit: `git add app/ nuxt.config.ts && git commit -m "feat(ui): build responsive Nuxt 4 top clients analytics dashboard"`

---

### Task 6: Postman Collection, Autonomous Deployment Packaging & End-to-End Verification

**Files:**
- Create: `postman/OlbizTech_TopClients.postman_collection.json`
- Create: `Dockerfile`
- Create: `docker-compose.yml`
- Create: `.dockerignore`
- Create: `README.md`

**Interfaces:**
- Consumes: Running `.output/server/index.mjs` API & UI on `http://localhost:3000`.
- Produces: Postman Collection v2.1, Docker artifacts, and comprehensive French deployment guide for Debian/Ubuntu/Mint & Windows.

- [ ] **Step 1: Create `postman/OlbizTech_TopClients.postman_collection.json`**

Include collection variable `baseUrl` (`http://localhost:3000`) and requests with Postman `pm.test` assertions for:
1. `GET /api/health`
2. `GET /api/top-clients?period=today`
3. `GET /api/top-clients?period=yesterday`
4. `GET /api/top-clients?period=last_week` (asserts `excludesToday === true` and `dayCount === 7`)
5. `GET /api/top-clients?period=last_28_days` (asserts `excludesToday === true` and `dayCount === 28`)
6. `GET /api/top-clients?period=custom&startDate=2026-11-20&endDate=2026-11-30` (verifies `CLIENT_NAME` + `XXX - CLIENT_NAME` merge across the Nov 25 transition!)
7. `GET /api/top-clients?period=last_28_days&search=DINOSAT&wallet=mtn-momo&sortBy=transactions&limit=10`
8. `GET /api/clients/DINOSAT?period=custom&startDate=2026-11-20&endDate=2026-11-30`
9. `GET /api/top-clients/export?period=last_week`
10. `GET /api/top-clients?period=custom&startDate=2026-12-10&endDate=2026-12-01` (asserts HTTP `400`).

- [ ] **Step 2: Create `Dockerfile`, `docker-compose.yml`, `.dockerignore`, and detailed French `README.md`**

In `README.md`, document:
- Architecture overview & business rules (how `CLIENT_NAME` + `XXX - CLIENT_NAME` and date boundaries work, plus data quality observations on `[OlbizTech]_transactions.csv`).
- Step-by-step autonomous deployment on **Linux Debian family (Debian 12 / Ubuntu 22.04 & 24.04 / Linux Mint 21 & 22)** (including Node.js 22/24 setup via NodeSource/`nvm`, `npm ci`, `npm run build`, `npm start`, `systemd` optional service).
- Step-by-step autonomous deployment on **Windows 10/11 (PowerShell / CMD)**.
- Optional 1-command **Docker Compose** deployment.
- Full API reference & Postman collection import guide + `npm test` instructions.

- [ ] **Step 3: End-to-end runtime & browser verification**

1. Run `npm test` and confirm 100% pass.
2. Start the standalone production build (`node .output/server/index.mjs`), verify every endpoint reflected in the Postman collection, and verify the live UI in the browser across desktop and mobile viewports (switching periods, custom calendar dates, searching, opening a merged client detail drawer).
3. Commit final deliverables: `git add postman/ Dockerfile docker-compose.yml .dockerignore README.md && git commit -m "docs: add Postman collection, Docker setup, and Debian/Windows deployment guide"`
