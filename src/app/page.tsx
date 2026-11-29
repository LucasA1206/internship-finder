import Link from "next/link";
import { auth, signIn } from "@/lib/auth";
import { getAllowedEmail } from "@/lib/env";
import DashboardClient from "@/components/DashboardClient";

export default async function HomePage() {
  const session = await auth();
  const isOwner =
    session?.user?.email && session.user.email.toLowerCase() === getAllowedEmail();

  if (isOwner && session?.user?.email) {
    return <DashboardClient userEmail={session.user.email} />;
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-6 py-12">
      <div className="w-full max-w-2xl bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl p-8 space-y-6">
        <header className="space-y-3">
          <h1 className="text-3xl font-bold tracking-tight text-[var(--ink)] break-words">
            internship-finder
          </h1>
          <p className="text-sm text-[var(--ink-muted)] leading-relaxed">
            A single-user productivity tool by Lucas Ableson for discovering Australian software engineering
            internships, tailoring one-page PDF resumes, drafting Gmail outreach, and tracking replies.
          </p>
        </header>

        <section className="bg-[var(--bg-canvas)] border border-[var(--border)] rounded-lg p-4 space-y-2 text-xs text-[var(--ink)]">
          <h2 className="font-semibold">Google &amp; Gmail Data Usage</h2>
          <ul className="list-disc pl-4 space-y-1 text-[var(--ink-muted)]">
            <li>
              <strong>Gmail Compose &amp; Send:</strong> Creates drafts with your tailored resume attached and sends
              only after explicit approval.
            </li>
            <li>
              <strong>Gmail Read-Only:</strong> Checks outreach threads for replies and delivery bounces.
            </li>
            <li>
              <strong>Compliance:</strong> Text-only job-search workflow (no image generation or media processing),
              adhering to the Google APIs Terms of Service and Limited Use policy.
            </li>
          </ul>
        </section>

        {session?.user?.email ? (
          <p className="text-xs text-[var(--danger-ink)] font-mono">
            Signed in as {session.user.email}, which is not the authorised owner account.
          </p>
        ) : null}

        <form
          action={async () => {
            "use server";
            await signIn("google", { redirectTo: "/" });
          }}
        >
          <button
            type="submit"
            className="w-full py-2.5 px-4 rounded-lg bg-[var(--ink)] text-[var(--bg-surface)] text-sm font-medium hover:opacity-90 transition-opacity"
          >
            Sign in with Google
          </button>
        </form>

        <footer className="pt-4 border-t border-[var(--border)] flex items-center justify-between text-xs text-[var(--ink-muted)]">
          <span>internship-finder</span>
          <div className="flex items-center gap-4">
            <Link href="/privacy" className="hover:text-[var(--ink)] underline underline-offset-2">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-[var(--ink)] underline underline-offset-2">
              Terms of Service
            </Link>
          </div>
        </footer>
      </div>
    </main>
  );
}
