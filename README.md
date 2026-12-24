# Cashed It

A private, multi-user INR finance tracker built with Spring Boot, Spring Security, JPA, Spring JDBC, MySQL, React, Vite and Recharts. All entries are manual or generated from your own schedules. Use nicknames for accounts. Never enter card numbers, CVVs, PINs or banking credentials.

## Progress checklist

- [x] Phase 7 — six financial account types, default selection, archive and restore, card debt, typed categories, income, expenses, transfers, search and paginated history.
- [x] Phase 8 — category and overall budgets, one-time limits, financial months, effective dates, history, utilization, warnings, projections and remaining allowance.
- [x] Phase 9 — manual and automatic rules, subscription estimates, payment history, pause, resume, cancel and missed dates.
- [x] Phase 10 — Overview, Analytics, period filters, spending calendar, deterministic highlights, account balances, trends, budget performance, CSV reports and browser Print / Save PDF.
- [ ] Before using an existing installation, verify a backup and rehearse the upgrade on a private MySQL copy. The development checks did not migrate your live database.

## Windows setup and safe upgrade

Use Java 21, Maven or the included wrapper, MySQL 8.4 and Node.js 22.12+. For a fresh installation only, create an empty schema named `cashed_it`. For an upgrade keep the existing schema, database settings and Flyway history.

1. Stop the backend and other writers. In PowerShell, with MySQL tools on PATH, run the following. The password prompt keeps secrets out of command history. Store the dump privately outside the repository.

```powershell
$backup = Join-Path $HOME ("cashed-it-" + (Get-Date -Format yyyyMMdd-HHmmss) + ".sql")
mysqldump --user=YOUR_MYSQL_USER --password --single-transaction --no-tablespaces --result-file="$backup" cashed_it
if ($LASTEXITCODE -ne 0) { throw "Backup failed" }
Get-Item $backup
```

2. Restore into a separate empty test schema using Workbench Data Import. Compare user, category and expense counts and the sum of expense amounts with the original. Point a separate run configuration at the copy first. Check the effective URL, including any local properties. Do not run an older server against a migrated schema.
3. Open `cashed-it/cashed-it/pom.xml` as a Maven project in IntelliJ with JDK 21. Use the backend folder as the working directory. Keep existing ignored `cashed-local.properties` settings or set SPRING_DATASOURCE_URL, SPRING_DATASOURCE_USERNAME and SPRING_DATASOURCE_PASSWORD in the run environment. Start CashedItApplication or use terminal one from the repository root.

```powershell
Set-Location cashed-it/cashed-it
.\mvnw.cmd spring-boot:run
```

4. Flyway runs pending versions automatically. On the copy, check `SELECT version,success FROM flyway_schema_history ORDER BY installed_rank` and compare original rows again. Verify every owned expense has an account with the same owner. If migration fails, stop and inspect the log. MySQL DDL may persist following a failure. Restore into another clean copy before retrying. Never clear migration history or reset the live schema.
5. After verifying the copy, repeat startup with the intended connection. In terminal two from the repository root run

```powershell
Set-Location cashed-it-frontend
npm ci
npm run dev
```

Open [Cashed It](http://127.0.0.1:5173). Vite proxies /api to port 8080. Register, sign in and create a financial account. Demo mode uses local fictional data and only simulates scheduling while open.

## Architecture and schema

The React screens call the same-origin API through api.js and ledger.js. Session cookies remain HttpOnly. Spring Security establishes identity before the controller runs. Services obtain the user from the authenticated principal and scope queries by owner. Do not send userId. React Query refreshes related data after writes.

Controllers translate HTTP to validated Java records. Services own business rules and transaction boundaries. Existing JPA repositories still handle users, categories and legacy expenses. FinanceStore uses bound SQL parameters and Spring JDBC for aggregate queries and generated IDs in the same application and database. This keeps SQL grouping and pagination on the server. Analytics returns grouped data while explicit exports can load full history.

| Flyway | What changes |
|---|---|
| V1–V3 | Existing expenses, categories, users, ownership and preferences stay in place. |
| V4 | financial_accounts belongs to users. A nullable preferred flag and unique key allow one default per user. |
| V5 | expenses becomes the ledger in place. Adds kind, account_id, destination_id, payment_method and timestamps. Categories are unique by owner, type and name. Composite foreign keys check owner matches. Indexes support type, account and destination lookups. |
| V6 | budgets stores scope, limit, dates and active status. A null category means overall. |
| V7 | recurring_rules links an account and category to a schedule. occurrences records each rule and scheduled date once. |

Each owner with previous expenses receives a **Legacy expenses** account with opening balance zero. Old spending reduces its balance. A negative balance means historical funding is unknown. No income was invented. Old creation times may be null. Unowned rows remain unassigned and inaccessible pending explicit ownership selection. Any later assignment must link category, account and expense to the same verified user. New registrations receive four expense and ten income categories. Existing users can add missing categories themselves.

## API reference

All paths below start with `/api`. Use JSON bodies and ISO dates (YYYY-MM-DD). GET auth/csrf gives a token. Include it as X-CSRF-TOKEN on writes and keep the session cookie. Fetch a fresh token after login or logout. Typical results are 200 for reads and updates, 201 for creation, 204 for deletion, 400 for invalid input, 401 for missing authentication, 403 for invalid CSRF, 404 for unavailable IDs and 409 for conflicts.

| Method and path | Input or result |
|---|---|
| GET /auth/csrf, GET /auth/me | CSRF data or current user |
| POST /auth/register, POST /auth/login, POST /auth/logout | Register with fullName, email and password. Log in with email and password. Logout takes no body. |
| PATCH /users/me, PUT /users/me/password | fullName or currentPassword, newPassword and confirmPassword |
| GET, PUT /users/me/preferences | appearance, dateFormat, weekStart, dashboardRange, monthStart and currency. Send the complete preference object. |
| GET /users/me/statistics, GET /users/me/export | Profile statistics or JSON with categories, legacy expenses, accounts, transactions, budgets and rules. Expenses are also contained in transactions. |
| GET, POST /categories and GET, PUT, DELETE /categories/{id} | name and kind (EXPENSE or INCOME). GET /categories/totals returns grouped counts and amounts. |
| GET, POST /expenses and GET, PUT, DELETE /expenses/{id} | Compatibility expense API. Fields title, amount, expenseDate, categoryId, description. Optional categoryId and paired startDate/endDate list filters. New legacy entries use the default account. |
| GET, POST /accounts and PUT, DELETE /accounts/{id} | Account list with balances, income, spending, outstanding and movements. PUT the full account input to change preferred or archived. Delete only unused accounts. |
| GET, POST /transactions and GET, PUT, DELETE /transactions/{id} | List returns items, total, page and size. Optional page from 0, size 1–100 (default 20), sort newest, oldest, highest or lowest. |
| GET /summary | Income, expenses, cashFlow, assets, liabilities, netWorth, savings, savingsRate and cardOutstanding |
| GET, POST /budgets and PUT, DELETE /budgets/{id} | Optional start and end on GET. Returns usage by period. PUT active false to archive. |
| GET, POST /recurring and PUT /recurring/{id} | Optional start and end for upcoming dates, up to two years. Returns rules, monthly and annual estimates and upcoming items. |
| POST /recurring/{id}/{action}, GET /recurring/{id}/history | Actions pause, resume, cancel or record take no body. History includes scheduled dates and linked entries. |
| GET /analytics, GET /reports | Summary, accounts, daily buckets, monthly trend, budgets, commitments and spending statistics. Reports also return matching transactions. React creates CSV and printable tables from this JSON. |

Transactions, summary, analytics and reports accept start, end (inclusive), accountId, categoryId, kind, paymentMethod and search. Example `GET /api/transactions?kind=EXPENSE&sort=highest&page=0&size=20`. Filters describe activity. Balances always include actual postings through the end date for selected accounts. Budgets use whole overlapping periods across accounts and methods. Commitments look forward 30 days from today. A filtered transfer may show the other account by ID.

### Example request bodies

Replace numeric IDs with IDs returned for the signed-in user. PUT uses full input objects.

```json
{"name":"Bank","kind":"SAVINGS","opening":10000,"preferred":true,"archived":false,"colour":"#80968a","icon":"Wallet"}
```

Account kinds are SAVINGS, CURRENT, CASH, CREDIT_CARD, WALLET and OTHER. Optional description. Cards require creditLimit, billingDay and dueDay (1–31). Send opening debt as a nonnegative amount. The returned signed opening is negative for debt.

```json
{"title":"Salary","kind":"INCOME","amount":5000,"date":"2025-01-15","accountId":1,"categoryId":2,"paymentMethod":"BANK_TRANSFER"}
```

EXPENSE and INCOME require a matching category. TRANSFER needs a distinct destinationId and no category. Use positive amounts with up to two decimals, an optional description and UPI, CASH, DEBIT_CARD, CREDIT_CARD, NET_BANKING, BANK_TRANSFER or OTHER. Use recurring rules for future dates.

```json
{"name":"Food","amount":3000,"kind":"MONTHLY","starts":"2025-01-01","categoryId":3,"active":true}
```

ONCE requires ends. Omit categoryId for overall. Both accept description.

```json
{"title":"Internet","kind":"EXPENSE","amount":499,"categoryId":3,"accountId":1,"paymentMethod":"UPI","frequency":"MONTHLY","starts":"2025-01-31","automatic":false}
```

Optional ends and description. Frequencies are DAILY, WEEKLY, MONTHLY, QUARTERLY, YEARLY or CUSTOM with everyDays from 1 to 3650. Past automatic starts can generate real ledger entries on the next scheduler pass.

## How the calculations work

- Money uses BigDecimal and MySQL DECIMAL. Each account starts with its signed opening amount. Add income and incoming transfers, then subtract expenses and outgoing transfers. A card purchase reduces its balance. A card repayment moves money from bank to card. Each transfer is one row, so a partial transfer cannot be committed. Aggregate queries read that row from both sides. Editing or deleting a posting changes the next calculation without a second balance field to reconcile.
- Assets sum positive balances. Liabilities sum the magnitude of negative balances, including card debt. Net worth equals assets minus liabilities. Closed or archived accounts retain their historical effect. Opening balances are treated as present before the first posting. Changing one changes historical balances.
- Savings and cash flow both equal income minus expenses. Divide savings by income and multiply by 100 for savings rate. With no income the rate is undefined and the UI displays a dash. Transfers and opening balances stay outside these totals. Monthly comparisons require complete periods with activity.
- Budget utilization uses eligible expenses divided by the limit. Caution starts at 70%, near limit at 90%, exhausted at 100%, exceeded above 100%. Remaining allowance divided by days left including today gives a daily guide. Projected spending extrapolates elapsed daily spending across the period. Monthly schedules use the financial month start at creation. Editing from a later month closes the earlier version the day before that month, preserving past limits. Correcting an old expense still changes actual spending.
- Ledger writes use Spring transactions and lock the owner's user row before checking and writing related records. Concurrent changes for one user wait for one another. A failure rolls back the transaction. This protects multi-step decisions such as choosing the default account or checking budget overlap. Two separate manual submissions can still create two entries.
- Spring checks automatic rules after five seconds and then one minute after each pass by default. Configure cashed.zone (Asia/Kolkata), cashed.delay and cashed.interval (milliseconds). Each rule is re-read under lock. A pass catches up at most 100 occurrences per rule and continues next pass. The ledger row, occurrence and next date commit together. The unique rule/date pair prevents duplicate posting. When a payment is deleted the history marker survives with a null link.
- Dates are computed from the original anchor. A January 31 rule uses February's last day and returns to March 31. Manual rules wait for Record. Pause suspends processing and resume skips paused dates. Cancellation retains history. Annualized costs assume current active rates continue, including manual rules. They are estimates, not recorded spending.

## Verification and manual walkthrough

Run `.\mvnw.cmd verify` in the backend directory and `npm test` followed by `npm run build` in the frontend directory. Use an isolated database for manual exercises.

| Check | Observed result |
|---|---|
| Maven offline verify, JDK 21 | 11 passed, 0 failed, 0 errors, 0 skipped. Spring started on an isolated HTTP port with test-only H2. Mockito emitted an agent warning. |
| Node tests | 16 passed, 0 failed, 0 skipped. Includes paise, leap February, report totals and CSV formula escaping. |
| Vite build | Passed. Main JavaScript chunk about 1.04 MB minified. Consider lazy-loading analytics. |
| Offline MySQL 8.4 | Ran V1–V7 SQL in a disposable data directory. Checked a synthetic user's preferences, owned expense, amount, account assignment and empty new budget and recurring tables. This exercised SQL separately from Flyway. |
| Browser | Registered a temporary user via Vite and Spring Boot. Checked Overview, Accounts, Transactions, Budgets, Recurring and Analytics using fictional demo data. |

1. In an isolated profile create Bank with ₹10,000 and Cash with ₹2,000. Add ₹5,000 bank income, spend ₹1,500 from Bank and transfer ₹2,000 to Cash.
2. Add a card with zero opening debt, spend ₹1,000 on the card and transfer ₹500 from Bank to the card. Use one period for all entries.
3. Compare Overview and Analytics for that period. Bank should show ₹11,000, Cash ₹4,000, card debt ₹500, assets ₹15,000, net worth ₹14,500, income ₹5,000, expenses ₹2,500, net flow ₹2,500 and savings rate 50%. Check all five transactions in Report CSV. For a PDF choose Print / Save PDF and select Save as PDF in the print dialog.
4. Create a ₹3,000 overall monthly budget. Expect ₹2,500 spent and Caution. Create a manual due rule and check its balance effect only after recording. Sign in as another test user and confirm the records disappear.
5. Automated tests exercise the example at API and frontend calculation level. Full authenticated browser CRUD, PDF output, physical mobile devices and the full Spring runtime against migrated MySQL were not verified. Large reports load the filtered history into memory. The demo uses simplified period and scheduling logic.

## File guide

- New Java files under cashed-it/cashed-it/src/main/java/com/cashedit/cashedit include config/FinanceClock and RecurringScheduler, dto/Ledger, repository/FinanceStore and the Ledger, Budget, Recurring and Analytics controller and service pairs.
- Updated AccountController, UserService, CategoryService, ExpenseService, CategoryRequest, CategoryResponse, Category, Expense, CategoryMapper and CategoryRepository. These adapt profile export, default categories, type validation and old routes.
- New SQL files in src/main/resources/db/migration are V4__financial_accounts.sql, V5__unified_ledger.sql, V6__budget_periods.sql and V7__recurring_rules.sql. CashedItApplicationTests.java contains the integration scenarios.
- New React files under cashed-it-frontend/src are Ledger.jsx, Budgets.jsx, Recurring.jsx, Analytics.jsx, ledger.js and reports.js. App.jsx, api.js, finance.js and styles.css integrate routes, queries, CSV and print styling. tests/ledger.test.js covers frontend calculations. Both READMEs describe local use.

## Future Phase 12

Build a small allowlisted projection from AnalyticsService containing monthly totals, anonymized category groups, budget ratios and recurring totals. Exclude identifiers, raw transactions, free text, account names and credentials. Keep calculations in Java, require explicit consent before any external processing and test that summaries never cross user boundaries. No AI, notification service or deployment is included.
