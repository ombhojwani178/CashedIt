# Cashed It

A personal expense tracker with private accounts, category filters, monthly charts and CSV export. Built with Spring Boot, Spring Security, MySQL, React and Vite.

## Run locally

Use Java 21, Maven, MySQL 8.4 and Node.js 22.12 or later. Create an empty MySQL database named `cashed_it` and grant the application account access to that schema. Flyway runs automatically at startup. Back up any existing database before upgrading. Legacy records remain unassigned until ownership is established.

From PowerShell, start the backend with your own local connection settings. Set `SPRING_DATASOURCE_USERNAME` and `SPRING_DATASOURCE_PASSWORD` in your environment or IDE first.

```powershell
cd cashed-it/cashed-it
$env:SPRING_DATASOURCE_URL = "jdbc:mysql://localhost:3306/cashed_it"
mvn spring-boot:run
```

Alternatively, put the three Spring datasource properties in the ignored file `cashed-it/cashed-it/cashed-local.properties`. Keep credentials and database exports private.

In a second terminal, from the repository root, run

```powershell
cd cashed-it-frontend
npm ci
npm run dev
```

Open [Cashed It](http://127.0.0.1:5173) and register or explore the browser-only demo. Vite proxies API requests to port 8080.

## Checks

Run `mvn verify` in the backend directory for isolated HTTP integration tests. Run `npm test` and `npm run build` in the frontend directory.
