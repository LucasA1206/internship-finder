# Operations Runbook (`internship-finder`)

*(Drafted for co-authoring — let me know any section you want to adjust.)*

## 1. Daily Use (10-Minute Routine)
1. Open the dashboard and check **Sent today** and **Dry-Run / Live** badge.
2. Click **Poll Replies** (or let the daily cron run) to update any `SENT` threads.
3. Open **Review Queue**:
   - Read the email on the left and check the tailored resume diff on the right.
   - Edit if needed, then click **Approve & Send** (or **Skip**).

## 2. Handling Replies & Bounces
- **Replies:** Automatically detected by thread polling and marked `REPLIED`. Reply directly in Gmail; outreach to that company stops automatically.
- **Bounces:** Automatically detected (`mailer-daemon` / `postmaster`), marked `BOUNCED`, and added to `Suppression` so the address is never emailed again.
- **Opt-outs:** If someone asks not to be contacted, add their email/domain to `Suppression` and mark the company `CLOSED`.

## 3. Pausing Sends (Emergency Stop)
- Go to **Settings & Safety** and toggle **Global Kill Switch** ON.
- This immediately blocks both manual **Approve & Send** and any scheduled auto-sends.

## 4. Rotating Keys & Tokens
- **Google OAuth:** If refresh tokens are revoked, sign out and sign back in at `/login` (with the Google Cloud OAuth consent screen set to **In production**).
- **`CRON_SECRET` / `AUTH_SECRET` / `GEMINI_API_KEY`:** Update in Vercel Project Settings -> Environment Variables and redeploy.
