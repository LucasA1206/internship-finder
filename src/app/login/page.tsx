import { redirect } from "next/navigation";
import { auth, signIn } from "@/lib/auth";

export default async function LoginPage() {
  const session = await auth();
  if (session?.user) {
    redirect("/");
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl p-8 space-y-5">
        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight text-[var(--ink)]">internship-finder</h1>
          <p className="text-sm text-[var(--ink-muted)]">
            Sign in with your authorised Google account to review drafts, approve sends, and track replies.
          </p>
        </div>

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

        <div className="pt-4 border-t border-[var(--border)] flex items-center justify-center gap-4 text-xs text-[var(--ink-muted)]">
          <a
            href={process.env.NEXT_PUBLIC_PRIVACY_URL || "/privacy"}
            className="hover:text-[var(--ink)] underline underline-offset-2"
          >
            Privacy Policy
          </a>
          <a
            href={process.env.NEXT_PUBLIC_TERMS_URL || "/terms"}
            className="hover:text-[var(--ink)] underline underline-offset-2"
          >
            Terms of Service
          </a>
        </div>
      </div>
    </main>
  );
}
