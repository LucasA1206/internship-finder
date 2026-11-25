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
    <main className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-2xl bg-white border border-[#e4e0d8] rounded-xl p-8 shadow-sm space-y-6">
        <div>
          <div className="font-mono text-xs uppercase tracking-widest text-[#5c5b57] mb-2">
            Personal Outreach &amp; Application Tool
          </div>
          <h1 className="text-3xl font-bold tracking-tight">internship-finder</h1>
          <p className="text-sm text-[#5c5b57] mt-2 leading-relaxed">
            <strong>internship-finder</strong> is a private, single-user web application built by Lucas Ableson to
            discover Australian software engineering internships, tailor a one-page PDF resume from a verified profile,
            draft personalised cold emails in Gmail, and track replies.
          </p>
        </div>

        <div className="bg-[#f7f5f0] border border-[#e4e0d8] rounded-lg p-4 space-y-2 text-xs text-[#141413]">
          <div className="font-semibold">How Google &amp; Gmail Data Is Used</div>
          <ul className="list-disc pl-4 space-y-1 text-[#5c5b57]">
            <li>
              <strong>Gmail Compose &amp; Send:</strong> Creates drafts with your tailored resume attached and sends
              emails only after your explicit approval.
            </li>
            <li>
              <strong>Gmail Read-Only:</strong> Polls your outreach threads to detect replies and bounces automatically.
            </li>
            <li>
              <strong>Single-User Access &amp; Compliance:</strong> Restricted exclusively to the authorised owner
              account. This is a text-only job-search productivity tool (no image generation or media processing) and
              adheres to the Google APIs Terms of Service and Limited Use policy.
            </li>
          </ul>
        </div>

        {session?.user?.email ? (
          <p className="text-xs text-red-700 font-mono">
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
            className="w-full py-2.5 px-4 rounded-lg bg-[#141413] text-white text-sm font-medium hover:bg-[#2a2a28] transition-colors"
          >
            Sign in with Google
          </button>
        </form>

        <div className="pt-4 border-t border-[#e4e0d8] flex items-center justify-between text-xs text-[#5c5b57]">
          <span>internship-finder</span>
          <div className="flex items-center gap-4">
            <Link href="/privacy" className="hover:text-[#141413] underline underline-offset-2">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-[#141413] underline underline-offset-2">
              Terms of Service
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
