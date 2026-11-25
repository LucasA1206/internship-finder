import Link from "next/link";

export default function PrivacyPage() {
  return (
    <main className="min-h-screen py-12 px-6">
      <div className="max-w-2xl mx-auto bg-white border border-[#e4e0d8] rounded-xl p-8 space-y-4 text-sm leading-relaxed">
        <h1 className="text-2xl font-bold">Privacy Policy</h1>
        <p className="text-xs font-mono text-[#5c5b57]">Effective date: 25 November 2026</p>
        <p>
          <strong>internship-finder</strong> is a private, single-user web application operated by Lucas Ableson
          (<code>lucas7.ableson@gmail.com</code>) for personal internship search and outreach management.
        </p>
        <h2 className="text-base font-semibold pt-2">1. Information We Access</h2>
        <p>
          When authorised via Google OAuth, the app accesses your Google email address, profile, and Gmail scopes
          (<code>gmail.compose</code>, <code>gmail.send</code>, <code>gmail.readonly</code>) solely to create drafts,
          send approved emails, and check outreach threads for replies or bounces.
        </p>
        <h2 className="text-base font-semibold pt-2">2. Google API Services User Data Policy</h2>
        <p>
          Use and transfer of information received from Google APIs adheres to the Google API Services User Data
          Policy, including the Limited Use requirements. Data is never sold or used for advertising.
        </p>
        <h2 className="text-base font-semibold pt-2">3. Deletion &amp; Contact</h2>
        <p>
          You can revoke access anytime in Google Account Permissions, or contact <code>lucas7.ableson@gmail.com</code>.
        </p>
        <div className="pt-4 border-t border-[#e4e0d8] flex gap-4 text-xs">
          <Link href="/" className="underline">Home</Link>
          <Link href="/terms" className="underline">Terms of Service</Link>
        </div>
      </div>
    </main>
  );
}
