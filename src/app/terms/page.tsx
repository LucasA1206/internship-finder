import Link from "next/link";

export default function TermsPage() {
  return (
    <main className="min-h-screen py-12 px-6">
      <div className="max-w-2xl mx-auto bg-white border border-[#e4e0d8] rounded-xl p-8 space-y-4 text-sm leading-relaxed">
        <h1 className="text-2xl font-bold">Terms of Service</h1>
        <p className="text-xs font-mono text-[#5c5b57]">Effective date: 25 November 2026</p>
        <p>
          <strong>internship-finder</strong> is a private, single-user tool restricted to its authorised owner (
          <code>lucas7.ableson@gmail.com</code>).
        </p>
        <h2 className="text-base font-semibold pt-2">1. Permitted Use</h2>
        <p>Unauthorised access or automated abuse is prohibited.</p>
        <h2 className="text-base font-semibold pt-2">2. Outreach Responsibility</h2>
        <p>
          The operator is solely responsible for reviewing drafted emails, respecting recipient opt-out requests, and
          complying with applicable spam and privacy laws.
        </p>
        <h2 className="text-base font-semibold pt-2">3. Disclaimer</h2>
        <p>The service is provided &quot;as is&quot; without warranties of any kind.</p>
        <div className="pt-4 border-t border-[#e4e0d8] flex gap-4 text-xs">
          <Link href="/" className="underline">Home</Link>
          <Link href="/privacy" className="underline">Privacy Policy</Link>
        </div>
      </div>
    </main>
  );
}
