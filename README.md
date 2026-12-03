# MoneyStream

A browser-only personal finance prototype. The website starts without profiles or financial records. Create a local profile, then add accounts, transactions, budgets, and goals yourself; there are no bank connections or backend accounts.

## Run

Requires Node.js 20.9 or newer.

```sh
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Run `npm run lint` or `npm run build` to validate the app. The calculation tests use `node --test lib/finance.test.mjs lib/analytics.test.mjs lib/transaction-filter.test.mjs lib/transaction-csv.test.mjs lib/transaction-generator.test.mjs` and require Node.js 22.18 or newer. A production build can be started with `npm start`.

## Local data

Accounts, transactions, budgets, goals, activity, and daily balance snapshots are stored in IndexedDB through `lib/storage.ts`; theme, session, and analytics dashboard preferences are stored in browser storage. Data is specific to the browser and origin. Upgrading clears the old sample profile while preserving other local profiles. The Settings section exports and imports a JSON backup of the current user's accounts, transactions, budgets, and goals. Older backups without budgets remain supported. Import replaces those records; backups do not include passwords or theme settings. Settings can erase the current user's financial records or all local profiles and data; create a new local profile afterward.

Posted income, expenses, refunds, transfers, and linked card payments update the affected account balances; scheduled, pending, failed, canceled, and unrecorded transactions do not. Credit card purchases count as spending when posted, while card payments and internal transfers are excluded from income and expense totals. A posted card payment is stored as linked outgoing and incoming transaction rows with a shared transfer ID. Generated card autopays use the recurring statement close date: past-due scheduled payments are marked posted when the ledger refreshes, while future payments remain scheduled. This only records local ledger activity; MoneyStream never initiates real payments. Available credit is the credit limit minus the current card balance. With a closing date, the displayed statement is the net posted card activity in the current billing cycle, floored at zero; on the closing day, that day's activity is included. Without a closing date, it follows the full card balance. The full balance includes any manually entered starting balance, so removing transactions does not erase that starting balance.

The Transactions section filters existing records by search, account, account type, transaction type, category, status, recurrence, dates, and amount. Its summary reflects the filtered results, and the table supports sorting and pagination. For manually entered transactions, status and recurrence are manually recorded; existing transactions without a status remain marked as not recorded.

The transaction generator treats each date in the selected range as an origin. Generated transactions post 7 days later for weekly, 14 days for biweekly, 31 days for monthly, or one calendar year for annual schedules (February 29 is clamped in non-leap years). They are scheduled until their posting date, and due transactions post when the ledger refreshes, including when the app is reopened or a new day begins. The posting date is shown in transaction history and the origin is retained in transaction details, backups, and CSV exports. Previously generated records are not changed. This records local activity only; no real payments are initiated.

The Transactions CSV export contains the filtered records and escapes spreadsheet formulas. CSV import accepts current and older MoneyStream formats, requires matching account IDs, and rejects duplicate transaction IDs. Imports append records atomically; linked payment references are retained.

The Accounts, Budgets, and Goals sections show summaries calculated from the same local records used on the dashboard. Budgets set monthly spending limits by expense category and do not change account balances. Removing an account preserves associated transactions but removes their account link.
Goals can include a description, category, target date and monthly contribution target, and can be marked paused. These fields are included in backups; contribution targets do not automatically move money.

The sidebar opens separate dashboard, transactions, analytics, accounts, budgets, goals, and settings views. The dashboard date-range selector updates its income, expense, savings-rate, and spending summaries. Analytics is a customizable dashboard: choose which of five charts to show (cash flow, spending breakdown, net worth growth, asset allocation, and spending comparison), reorder them by dragging or from each chart's menu, change widths and per-chart settings, and download the data behind any chart as CSV. The layout, filters, and chart settings are saved per profile in this browser. All charts use the same local records and rules as the rest of the app: net cash flow and the savings rate use only posted income and posted expenses (including card purchases and refunds), while expense totals and the spending breakdown also include scheduled expenses for reference; card payments and internal transfers do not, and net worth is included assets minus credit card and loan balances.

Net worth history comes from balance snapshots: each day the app loads or an account changes, the current balances are recorded. Earlier balances are never estimated, so the net worth chart starts on the first recorded day and fills in over time. Backups do not include balance history, and importing a backup or erasing financial data clears it. System, light, and dark themes can be selected in Settings and are applied immediately.

On phones and tablets, use the bottom navigation to switch views. Transaction search and history remain available from the header and dashboard. The dashboard's mobile net-position card can hide or show its displayed amount.
Cash-flow charts show tooltips on hover, or on tap on touch-first devices. The selected monthly values are also available to screen readers, and interface motion respects reduced-motion preferences.

In production, a service worker caches the application shell for offline use after an initial successful online visit on HTTPS or localhost. Browser storage or cached files can be evicted or cleared, so keep backups. Development mode does not enable offline caching.

**This is not secure authentication or encrypted storage.** Prototype passwords are stored in plain text in IndexedDB, and browser-controlled session hints are not an authorization boundary. Backups are plain-text files containing financial data. Do not enter real credentials or sensitive financial information. Future server-backed authentication and a repository implementation should replace the local prototype before handling sensitive data.