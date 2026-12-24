# Cashed It frontend

See the [project guide](../README.md) for the MySQL upgrade, Spring Boot startup, API reference and manual test case.

From this folder with Node.js 22.12+ run `npm ci` and `npm run dev`. Open http://127.0.0.1:5173. The Vite proxy forwards /api to port 8080. Set BACKEND_URL before starting Vite to select a different backend for isolated checks.

Run `npm test` and `npm run build`. The browser demo is separate from server accounts. Analytics provides filtered CSV and Print / Save PDF. Settings retains the private JSON export.
