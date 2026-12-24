# Cashed It — frontend

An original, responsive expense tracker interface for your existing Cashed It Spring Boot and MySQL project.

## Quick start (Windows + IntelliJ IDEA)

1. Install a supported Node.js version (22.12+ is recommended; Vite also supports 20.19+). Verify with `node -v` and `npm -v`.
2. Extract the ZIP so the `cashed-it-frontend` folder sits beside your existing Spring Boot project. You don't need to move any Java code or create a second MySQL database.
3. Ensure MySQL is running and start `CashedItApplication` in IntelliJ. Check that the Spring Boot console reports port 8080 and that /api/auth/me returns 401 before login. Back up MySQL before the first Phase 5 startup. Flyway keeps previous rows hidden until you assign an owner.
4. Open an IntelliJ terminal (or PowerShell) in the extracted `cashed-it-frontend` folder:

   ```powershell
   npm ci
   npm run dev
   ```

5. Open **http://127.0.0.1:5173** in your browser.

### Run it without Spring Boot

If the backend is offline, click **Explore with demo data** on the login screen, or go to **Settings → Demo workspace**. The demo contains fictional expenses and categories, and CRUD changes persist in your browser. Demo data never touches MySQL. Use **Settings → Live backend** to return to the real database. Live mode is the default on a fresh browser.

### If your API uses a different port

Copy `.env.example` to `.env`, change `BACKEND_URL`, then restart Vite. Requests to `/api` are proxied by Vite to your Spring server. No Spring CORS changes should be needed for this local arrangement. Do not add database credentials to the frontend.

## What's included

- Overview: monthly expense total, prior-month comparison, daily chart, category breakdown, and recent expenses.
- Expenses: create, edit, delete, search, combine category and date filters, sort, paginate and export matching expenses as CSV.
- Categories: create, rename, delete unused categories, and view category counts and totals. Deletion of a category that contains expenses is blocked in the UI and should also be enforced by your backend.
- Insights: six-month spending trend, largest expense, monthly category distribution.
- Settings: dark/light themes, persistent theme preference, choice of live/demo data, reset demo.
- Loading, empty and error states; form validation, confirmation dialogs, keyboard focus styles and reduced-motion support.

## Existing backend contract

The frontend sends requests to the following API paths. It assumes category and expense collection GETs return JSON arrays and item IDs are numeric.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /api/auth/csrf | Obtain a CSRF token for writes |
| POST | /api/auth/register | Register a user |
| POST | /api/auth/login | Start a session and refresh the CSRF token afterwards |
| GET | /api/auth/me | Restore the signed-in profile |
| POST | /api/auth/logout | Invalidate the session |
| GET | /api/categories | List categories |
| POST | /api/categories | Create category |
| PUT | /api/categories/{id} | Update category |
| DELETE | /api/categories/{id} | Delete category |
| GET | /api/expenses | List expenses |
| POST | /api/expenses | Create expense |
| PUT | /api/expenses/{id} | Update expense |
| DELETE | /api/expenses/{id} | Delete expense |

Category request:
```json
{"name":"Food"}
```
Category response:
```json
{"id":1,"name":"Food"}
```
Expense request:
```json
{"title":"Lunch","amount":250.00,"description":"Lunch at college","expenseDate":"2026-12-23","categoryId":1}
```
Expense response:
```json
{"id":1,"title":"Lunch","amount":250.00,"description":"Lunch at college","expenseDate":"2026-12-23","categoryId":1,"categoryName":"Food"}
```

If your actual DTO field names differ, adapt the request/response mapping in `src/api.js` rather than changing unrelated UI code. Since your local backend source and database are not included in this workspace, integration must be verified against your exact DTOs locally. Mutation requests accept JSON or empty successful responses, including 204 No Content.

## Project structure

```
cashed-it-frontend/
  public/                 App icon
  src/
    App.jsx               Pages, common components, forms and app shell
    api.js                Live REST API and isolated demo data layer
    finance.js            Currency, calculations, filters, validation, CSV
    main.jsx              React entry, routing, query cache, fonts
    styles.css            Design system, themes, responsive layout
  tests/                  Finance and demo data unit tests
  index.html
  vite.config.js          Web server and /api proxy
  package.json
  package-lock.json       Pinned dependency tree
  .env.example
```

## Design system

- Typography: Instrument Serif for expressive display headings; Geist for interface text; Geist Mono for financial values, technical details.
- Obsidian: #101412 background, #1B211D surfaces, #B9C9A5 accent, #EDEFE7 text.
- Paper: #F5F3EC background, #FFFDF7 surfaces, #496443 accent, #202820 text.
- Motion: restrained page transitions, hover feedback, dialogs and chart entry animations. Reduced-motion preferences are supported.
- Components: React, React Router, TanStack Query, Recharts, Lucide, Motion, Tailwind CSS and CSS custom properties. Fonts are bundled, not fetched from a CDN during normal use.

## Tests and builds

```powershell
npm test
npm run build
npm run preview
```

The production build is generated in `dist/`. Vite's preview server is for local verification. For a production deployment, configure the host to serve the SPA on all frontend routes and reverse-proxy /api to the Spring backend over HTTPS with secure cookies.

## Scope

Sign in to view your own records. Use the account menu to sign out. React Query clears financial data on account changes. The browser sends the HttpOnly session cookie automatically. All writes include the session CSRF token.

The `previews/` folder includes screenshots of the implemented desktop themes and mobile ledger, captured with fictional demo data.
