# Implementation Plan: `internship-finder`

## 1. Architecture & Key Design Decisions

### Stack
- **Framework:** Next.js 15 (App Router, TypeScript) + Tailwind CSS
- **Database:** PostgreSQL (Neon via Vercel Marketplace) + Prisma ORM
- **Auth:** Auth.js (NextAuth v5) with Google OAuth, restricted to `lucas7.ableson@gmail.com`
- **Storage:** Vercel Blob for tailored `Lucas_Ableson_Resume.pdf` files (local `./tmp/blobs` fallback in dev)
- **PDF:** `@react-pdf/renderer` (pure Node, no headless Chromium, fits Vercel serverless limits)
- **AI Provider:** Small `AIProvider` interface in `src/lib/ai/` with Gemini implementation (swappable)
- **Email:** Gmail API (`gmail.compose`, `gmail.send`, `gmail.readonly`) with offline refresh token persisted in Postgres

### Grilling Fixes (Weak Spots Caught & Resolved)
1. **Vercel Hobby Cron Limit:** Vercel Hobby allows **max 1 cron/day** (triggered within ±59m of the hour) and **300s** max function duration.
   - *Fix:* `vercel.json` schedules **1 daily cron** (`0 22 * * *` UTC ≈ 8–9 AM Sydney) that runs a resumable batch (5–10 companies) + reply poll. Dashboard also provides **"Run Batch Now"** buttons for on-demand discovery/drafting/polling, and auto-send spacing (4–12 min) is supported either via dashboard-triggered queue or an optional external/Pro trigger.
2. **Google OAuth 7-Day Refresh Token Expiry:** Tokens issued while the OAuth consent screen is in *Testing* expire in 7 days.
   - *Fix:* Publish the OAuth consent screen to **In production** (no full Google verification needed for a 1-user personal app—just click through the unverified warning once) and re-issue the refresh token.
3. **PII & Resume in Git:** `data/master-profile.json` contains Lucas's phone, email, and resume.
   - *Fix:* Add `data/master-profile.json` to `.gitignore`, commit `data/master-profile.example.json` instead, and load `MASTER_PROFILE_JSON` from env in Vercel (falling back to `data/master-profile.json` locally).
4. **Zero-Hallucination Guardrail:** Every outbound email and tailored resume must pass **Humanizer -> Fact-Check -> Lint** before a Gmail draft is created. Any unverified claim or guessed email fails the run hard.
5. **Dry-Run Safety:** `DRY_RUN=true` is enforced automatically when `VERCEL_ENV === "preview"`, routing all sends to `lucas7.ableson@gmail.com`.

---

## 2. Diagrams

### 2.1 System Architecture (Mermaid)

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

### 2.2 Data Model / ER Diagram (Mermaid)

```mermaid
erDiagram
  Company ||--o{ Contact : has
  Company ||--o{ ResumeVersion : tailored_for
  Company ||--o{ Email : receives
  Company ||--o{ Event : logs
  Contact ||--o{ Email : addressed_to
  ResumeVersion ||--o{ Email : attached_to
  JobRun ||--o{ Event : records

  Company {
    string id PK
    string name
    string domain UK
    string source
    string location
    int sizeMin
    int sizeMax
    string stage
    int fitScore
    json scoreReasons
    string status
    datetime lastContactedAt
  }

  Contact {
    string id PK
    string companyId FK
    string name
    string role
    string email
    string confidence
    string sourceUrl
    boolean suppressed
  }

  ResumeVersion {
    string id PK
    string companyId FK
    string blobUrl
    json selectedItemIds
    json diffFromMaster
    boolean factCheckPassed
    json factCheckErrors
  }

  Email {
    string id PK
    string companyId FK
    string contactId FK
    string resumeVersionId FK
    string kind
    string subject
    text body
    string status
    string gmailDraftId
    string gmailMessageId
    string gmailThreadId
    datetime draftedAt
    datetime approvedAt
    datetime sentAt
  }

  Suppression {
    string id PK
    string email UK
    string domain
    string reason
    datetime createdAt
  }

  JobRun {
    string id PK
    string jobType
    string status
    int processedCount
    json cursor
    text error
    datetime startedAt
    datetime finishedAt
  }

  Event {
    string id PK
    string companyId FK
    string jobRunId FK
    string type
    json payload
    datetime createdAt
  }
```

### 2.3 Pipeline Flow (Mermaid)

```mermaid
flowchart TD
  A["1. Discovery (Greenhouse, Lever, Ashby, Workable, AU VC portfolios)"] --> B{"Robots.txt & Blocklist & 90d Cooldown?"}
  B -->|"Skip"| S["Mark Skipped / Log Event"]
  B -->|"Pass"| C["2. Enrich & Score (0-100 via AIProvider on real pages)"]
  C --> D["3. Contact Finder (Role by company size + confidence)"]
  D --> E{"Verified or Likely & Not Suppressed?"}
  E -->|"Guessed / Suppressed"| S
  E -->|"Pass"| F["4. Tailor 1-Page Resume PDF from master-profile.json"]
  F --> G["5. Draft Email (<120w) + Humanizer"]
  G --> H{"Fact-Check & Lint Pass?"}
  H -->|"Fail"| Fail["Block Draft & Log Error"]
  H -->|"Pass"| I["6. Create Gmail Draft with PDF"]
  I --> J["7. Dashboard Review Queue (Approve / Edit / Skip)"]
  J --> K["8. Send (Manual or Auto-Send Window) & Poll Replies"]
```

### 2.4 Send Flow Sequence (PlantUML)

```plantuml
@startuml
actor Lucas
participant "Dashboard / Cron" as App
participant "FactCheck & Lint" as Guard
participant "PostgreSQL" as DB
participant "Vercel Blob" as Blob
participant "Gmail API" as Gmail

App -> Guard : verify(email, resume, masterProfile)
Guard --> App : pass (all claims mapped, lint clean)
App -> Blob : fetch(Lucas_Ableson_Resume.pdf)
Blob --> App : pdfBytes
App -> Gmail : users.drafts.create(raw MIME + PDF)
Gmail --> App : draftId
App -> DB : update Email(status=DRAFTED, gmailDraftId)

Lucas -> App : Click Approve (or Auto-Send window)
App -> DB : checkKillSwitch & dailyCap(<10) & suppression
DB --> App : ok
App -> Gmail : users.drafts.send(draftId)
Gmail --> App : messageId, threadId
App -> DB : update Email(status=SENT, sentAt, threadId)
App -> DB : insert Event(EMAIL_SENT)
@enduml
```

### 2.5 Outreach Lifecycle State Diagram (PlantUML)

```plantuml
@startuml
[*] --> DISCOVERED
DISCOVERED --> SKIPPED : blocklist / >500 / non-AU / <90d
DISCOVERED --> CONTACT_FOUND : verified or likely contact
CONTACT_FOUND --> DRAFTED : resume + email pass fact-check & lint
DRAFTED --> APPROVED : Lucas approves in queue
DRAFTED --> CLOSED : Lucas skips
APPROVED --> SENT : Gmail draft sent
SENT --> REPLIED : thread poll detects reply
SENT --> CLOSED : bounce or opt-out detected
SENT --> FOLLOW_UP_DUE : 6 business days, no reply
FOLLOW_UP_DUE --> CLOSED : 1st follow-up sent & no reply, or reply/opt-out
REPLIED --> CLOSED : conversation handled
@enduml
```

---

## 3. Task List

1. **Scaffold & Config:** Initialize Next.js (App Router, TS, Tailwind), Prisma + Neon schema, `.gitignore` (protecting `data/master-profile.json` and `.env*`), `.env.example`, and `vercel.json`.
2. **Auth & Security:** Configure Auth.js Google OAuth (single-user email allowlist, Gmail scopes, offline refresh token storage) and `CRON_SECRET` middleware.
3. **Core Guardrails & Tests:** Implement `fact-check`, `email-lint`, `humanizer`, `deduplication` (90-day cooldown), `suppression`, and `send-caps` + Vitest unit tests.
4. **AI & Discovery:** Implement `AIProvider` (Gemini) + `robots.txt` checker + Greenhouse/Lever/Ashby/Workable/VC portfolio connectors + 0–100 fit scorer.
5. **Contact & Resume:** Implement size-based contact finder (verified/likely/guessed) + 1-page `@react-pdf/renderer` generator (`Lucas_Ableson_Resume.pdf`) + Vercel Blob upload.
6. **Gmail & Jobs:** Implement MIME draft/send, reply/bounce thread poller, 6-business-day follow-up generator, and resumable `JobRun` batch endpoints.
7. **Dashboard UI:** Build distinctive single-user dashboard (pipeline board, side-by-side email+resume review queue, company detail pages, CSV export, settings & kill switch).
8. **E2E Dry Run & Deploy:** Run 3-fake-company E2E dry run, deploy to Vercel, test first real send to `lucas7.ableson@gmail.com`.
9. **Docs & Blog:** Complete `README.md`, `docs/ARCHITECTURE.md`, `docs/API.md` + `openapi.yaml`, co-author `docs/RUNBOOK.md`, and write `docs/blog/building-internship-finder.md`.
