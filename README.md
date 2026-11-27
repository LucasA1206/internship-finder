# internship-finder

A personal, single-user Next.js + PostgreSQL tool that discovers Australian startups and scale-ups, finds the right engineering contact, tailors a 1-page resume PDF from a verified master profile, drafts short cold emails in Gmail after mandatory fact-checking and humanization, and tracks replies.

## Architecture

```mermaid
flowchart LR
  User["Lucas (Browser)"] -->|"Google OAuth (Single-User)"| NextApp["Next.js App Router (Vercel)"]
  Cron["Vercel Cron (Daily) + Manual Triggers"] -->|"CRON_SECRET"| NextApp
  NextApp -->|"Prisma ORM"| DB[("PostgreSQL (Neon)")]
  NextApp -->|"Upload / Fetch PDF"| Blob["Vercel Blob"]
  NextApp -->|"Classify / Tailor / Humanize"| Gemini["AIProvider (Gemini API)"]
  NextApp -->|"Respect robots.txt"| Sources["Public Job Boards & VC Portfolios"]
  NextApp -->|"Compose / Send / Poll Threads"| Gmail["Gmail API"]
```

## Data Model (ER)

```mermaid
erDiagram
  Company ||--o{ Contact : has
  Company ||--o{ ResumeVersion : tailored_for
  Company ||--o{ Email : receives
  Company ||--o{ Event : logs
  Contact ||--o{ Email : addressed_to
  ResumeVersion ||--o{ Email : attached_to
  JobRun ||--o{ Event : records
```

*(See [docs/PLAN.md](docs/PLAN.md) for the full column-level ER diagram.)*

## Pipeline Flow

```mermaid
flowchart TD
  A["1. Discovery (Greenhouse, Lever, Ashby, Workable)"] --> B{"Robots.txt & Blocklist & 90d Cooldown?"}
  B -->|"Skip"| S["Mark Skipped"]
  B -->|"Pass"| C["2. Enrich & Score (0-100)"]
  C --> D["3. Contact Finder (Size-based role + confidence)"]
  D --> E{"Verified or Likely & Not Suppressed?"}
  E -->|"Guessed / Suppressed"| S
  E -->|"Pass"| F["4. Tailor 1-Page PDF Resume"]
  F --> G["5. Draft Email (<120w) + Humanizer"]
  G --> H{"Fact-Check & Lint Pass?"}
  H -->|"Fail"| Fail["Block Draft"]
  H -->|"Pass"| I["6. Create Gmail Draft -> Review Queue -> Send"]
```

## Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment:**
   Copy `.env.example` to `.env.local` and fill in `DATABASE1_POSTGRES_PRISMA_URL`, `DATABASE1_POSTGRES_URL_NON_POOLING`, `AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `CRON_SECRET`, and `GEMINI_API_KEY`.
   - Copy `data/master-profile.example.json` to `data/master-profile.json` (gitignored) and populate your verified profile.
   - In Google Cloud Console, set your OAuth consent screen to **In production** so refresh tokens do not expire after 7 days.
3. **Push database schema:**
   ```bash
   npx prisma db push
   ```
4. **Run tests & 3-company dry run:**
   ```bash
   npm test
   npm run e2e:dry-run
   ```
5. **Run locally:**
   ```bash
   npm run dev
   ```

## Docs
- [Architecture & Diagrams](docs/ARCHITECTURE.md)
- [API Reference](docs/API.md) & [OpenAPI Spec](openapi.yaml)
- [Operations Runbook](docs/RUNBOOK.md)
- [Phase 0 Decisions](docs/DECISIONS.md)
- [Engineering Blog Post](docs/blog/building-internship-finder.md)
