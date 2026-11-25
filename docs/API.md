# API Reference

All routes except `/api/health` and `/api/auth/*` require either an authenticated single-user session (`ALLOWED_EMAIL`) or `Authorization: Bearer <CRON_SECRET>`.

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Health check and default `dryRunDefault` flag. |
| `GET/POST` | `/api/auth/[...nextauth]` | Public | Auth.js Google OAuth endpoints. |
| `GET` | `/api/cron/daily` | `CRON_SECRET` | Daily Vercel Cron: polls replies/bounces and runs a discovery+draft batch. |
| `POST` | `/api/pipeline/run` | Session | Triggers a manual batch (`useFakeFixtures`, `pollOnly`, `limit`). |
| `GET` | `/api/companies` | Session | Lists all companies with contacts, resume versions, emails, and events. |
| `POST` | `/api/emails/[id]/approve` | Session | Optionally updates subject/body (re-running fact-check + lint) and sends the Gmail draft. |
| `POST` | `/api/emails/[id]/skip` | Session | Marks an email `SKIPPED` and closes the company. |
| `GET/PATCH` | `/api/settings` | Session | Reads or updates `AppSettings` (`dryRun`, `autoSendEnabled`, `killSwitch`, `dailySendCap`). |
| `GET` | `/api/export/csv` | Session | Downloads pipeline status as CSV. |

See [openapi.yaml](../openapi.yaml) for the full OpenAPI 3.1 specification.
