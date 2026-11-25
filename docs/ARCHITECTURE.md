# Architecture (`internship-finder`)

## Overview
`internship-finder` is a single-user Next.js 15 (App Router) application backed by Neon PostgreSQL (via Prisma), Vercel Blob, Google OAuth + Gmail API, and the Gemini API behind a swappable `AIProvider` interface.

## Key Modules
- `src/lib/profile.ts`: Loads and Zod-validates `master-profile.json` (from `MASTER_PROFILE_JSON` in Vercel or local `data/master-profile.json`).
- `src/lib/guardrails/`:
  - `fact-check.ts`: Verifies every cited fact ID and numeric claim exists in `master-profile.json`.
  - `email-lint.ts`: Enforces `<120` words, banned phrase checks, placeholder checks, company/contact matching, and blocks `GUESSED` emails.
  - `humanizer.ts`: Strips AI phrasing and em-dashes while preserving facts and numbers.
  - `dedup-suppression.ts`: Enforces 90-day cooldown, suppression list, daily send caps, kill switch, and Tue–Thu 08:30–11:00 `Australia/Sydney` auto-send window.
- `src/lib/discovery/`: `robots.ts` (`robots-parser`), `sources.ts` (Greenhouse, Lever, Ashby, Workable + 3-company dry-run fixtures), `scoring.ts` (0–100 fit scorer).
- `src/lib/contacts/finder.ts`: Size-based target role selection (`<30` Founder/CEO/CTO, `30-200` CTO/Head of Eng/EM, `>200` EM/Early-Careers) with public page scraping + optional Hunter API.
- `src/lib/resume/`: `tailor.ts` (1-page item selector + diff tracker), `pdf.tsx` (`@react-pdf/renderer` A4 PDF), `storage.ts` (Vercel Blob / local `./tmp/blobs`).
- `src/lib/gmail/client.ts`: OAuth2 Gmail client, RFC 2822 MIME builder with PDF attachment, draft/send, and thread reply/bounce polling.

## Send Flow Sequence (PlantUML)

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

## Outreach Lifecycle State Diagram (PlantUML)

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
