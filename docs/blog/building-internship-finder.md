# Building `internship-finder`: A Guardrail-First Outreach Tool

Applying for software engineering internships as a second-year student usually turns into either spray-and-pray or hours of manual copy-pasting. I built `internship-finder` to automate the tedious parts—finding Australian startups, tailoring a 1-page PDF resume, and drafting short emails in Gmail—while keeping strict guardrails so nothing invented or generic ever leaves my inbox.

## 1. Single Source of Truth (`master-profile.json`)
Every experience, project, metric, award, and skill lives in a tagged JSON file. Both the resume tailor and the email drafter must cite item IDs from this file. A deterministic fact-checker verifies every cited ID and every number in the final text before a Gmail draft is even created.

## 2. Mandatory Guardrails Before Drafts
Before any email reaches Gmail Drafts, it passes three checks:
1. **Humanizer:** Strips em-dashes and stiff AI transitions without changing facts or adding typos.
2. **Fact-Check:** Fails hard if any number or claim doesn't trace back to `master-profile.json` or the company's real page.
3. **Email Lint:** Enforces a strict `<120` word limit, plain subject lines, zero placeholders, and blocks any `GUESSED` email addresses.

## 3. Serverless-Friendly Batching on Vercel
Vercel Hobby limits cron jobs to once per day and functions to 300 seconds. Instead of long-running scrapers, the pipeline runs in small, idempotent batches tracked in a `JobRun` table, with a daily cron for reply polling and on-demand batch triggers from the dashboard.

## 4. Human-in-the-Loop by Default
Approval mode is the default: every draft lands in a side-by-side review queue with the tailored resume diff and fit-score breakdown, and a global kill switch can pause all sends in one click.
