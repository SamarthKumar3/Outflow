# Outflow

A personal finance app for tracking income, spending, monthly limits and recurring bills in INR. Built with Java 21, Spring Boot, Spring Security, Thymeleaf, JDBC and MySQL 8.4.

![Outflow dashboard populated with synthetic transactions](docs/overview.png)

## Explore

Once running, open [the demo](http://localhost:8080/demo) for a read-only walkthrough with generated data. To keep your own ledger, [create an account](http://localhost:8080/login).

| View | What you can do |
| --- | --- |
| Overview | Review net cash flow and see how spending changed since last month. Inspect the category mix and recent activity. |
| Transactions | Add income or expenses, edit or delete records, search by description, filter by category and export the selection to CSV. |
| Budgets | Set a monthly limit per expense category, check remaining amounts and find unbudgeted spending. Enter zero to remove a limit. |
| Bills | Schedule monthly obligations, mark an occurrence paid and stop a schedule without deleting transactions. |
| Reports | Review six months of inflows, outflows and net balances, plus monthly category totals. |

## Run in PowerShell

With Docker Desktop running, generate two secrets **once** on a fresh clone. Keep the same .env with the database volume.

```powershell
if (!(Test-Path .env)) {
  "DB_PASSWORD=$([guid]::NewGuid().ToString('N'))`nROOT_PASSWORD=$([guid]::NewGuid().ToString('N'))" | Set-Content .env
}
docker compose up --build -d
```


Wait for Spring Boot to start. Run `docker compose logs app` for diagnostics. Use `docker compose down` to stop without deleting the named MySQL volume. Preserve the credentials with that volume.

## How bill payments stay consistent

```mermaid
sequenceDiagram
    Browser->>Spring: POST payment with session and CSRF token
    Spring->>MySQL: Lock bill by ID and owner
    Spring->>MySQL: Check selected period
    alt First payment
        Spring->>MySQL: Insert expense and read generated ID
        Spring->>MySQL: Link bill, period and expense
    end
    Spring->>MySQL: Commit
    Spring->>Browser: Redirect to monthly schedule
```

The row lock serializes competing submissions. A unique bill and month key also protects against duplicate payments. Both inserts share one transaction. Deleting a linked expense removes its payment link through a cascading foreign key. To correct a payment, delete it and record it again. Schedules clamp day 31 to the last day of shorter months. Payments use the scheduled date or today, whichever comes first. The application uses India time. No bank transfers occur.

## Design and verification

- Spring Security manages session login, BCrypt and CSRF. SQL queries take the owner from the authenticated principal. The demo uses generated records only.
- MySQL stores DECIMAL amounts. The browser aggregates integer paise. Income is a separate category excluded from spending. Six months of rows are loaded per request, intended for personal use.
- `docker build --progress=plain .` runs MockMvc tests with H2 in MySQL mode. They check authentication, access across accounts, zero totals, CRUD, budgets and duplicate payment handling.
- For a live browser check, use a disposable Compose database with Google Chrome, Node 22+ and Playwright available. Run `npm install --no-save --package-lock=false playwright` then `node tests/browser.cjs`. This creates a synthetic account, tests the demo and five views at three widths, and regenerates the README image.

This is a local application. Use HTTPS, login throttling, database backups and managed secrets before deploying. CSV exports contain private financial information. Keep them outside Git.

Product references include [Actual Budget schedules](https://actualbudget.org/docs/tour/schedules/) and [community feedback on expense tracking and export](https://www.reddit.com/r/DevLK/comments/1ykf1lq/i_couldnt_find_an_expense_tracker_that_had/).
