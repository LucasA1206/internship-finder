import Link from "next/link";

export default function PrivacyPage() {
  return (
    <main className="min-h-screen py-12 px-6">
      <div className="max-w-3xl mx-auto bg-white border border-[#e4e0d8] rounded-xl p-8 space-y-5 text-sm leading-relaxed text-[#141413]">
        <div>
          <h1 className="text-2xl font-bold">Privacy Policy for internship-finder</h1>
          <p className="text-xs font-mono text-[#5c5b57] mt-1">Effective date: 25 November 2026</p>
        </div>

        <p>
          <strong>internship-finder</strong> (&quot;we&quot;, &quot;our&quot;, or &quot;the Application&quot;) is a
          private, single-user web application operated by Lucas Ableson (<code>lucas7.ableson@gmail.com</code>) at{" "}
          <code>https://internship-finder-n2zg.vercel.app</code>. This Privacy Policy explains what data we access,
          how we use and store it, and your rights regarding your information.
        </p>

        <h2 className="text-base font-semibold pt-2">1. Information We Collect and Access</h2>
        <ul className="list-disc pl-5 space-y-1.5 text-[#3a3936]">
          <li>
            <strong>Google Account Information:</strong> When you sign in with Google OAuth, we collect your name,
            email address, and profile image solely to authenticate you as the authorised single-user owner of the
            application.
          </li>
          <li>
            <strong>Gmail API Data:</strong> With your explicit consent, we request access to{" "}
            <code>gmail.compose</code>, <code>gmail.send</code>, and <code>gmail.readonly</code> scopes. We use these
            scopes strictly to create email drafts with your tailored PDF resume attached, send emails only after your
            explicit approval, and read outreach thread metadata to detect replies and bounces.
          </li>
          <li>
            <strong>Application &amp; Outreach Data:</strong> We store publicly available company information, business
            contact details, tailored resume PDFs, and email status logs in our database and file storage.
          </li>
        </ul>

        <h2 className="text-base font-semibold pt-2">2. How We Use Information</h2>
        <p>We use accessed information solely to provide the core functionality of internship-finder:</p>
        <ul className="list-disc pl-5 space-y-1.5 text-[#3a3936]">
          <li>Authenticating your single-user session and restricting dashboard access to your authorised email.</li>
          <li>Drafting and sending internship outreach emails with your tailored one-page resume attached.</li>
          <li>Checking outreach email threads for replies or delivery bounces to update your application pipeline.</li>
        </ul>
        <p>
          We do <strong>not</strong> sell, rent, trade, or share your Google user data with third parties for
          advertising, marketing, or data brokering.
        </p>

        <h2 className="text-base font-semibold pt-2">3. Google API Services User Data Policy (Limited Use)</h2>
        <p>
          <strong>internship-finder</strong>&apos;s use and transfer to any other app of information received from
          Google APIs will adhere to the{" "}
          <a
            href="https://developers.google.com/terms/api-data-user-data-policy"
            target="_blank"
            rel="noopener noreferrer"
            className="underline text-[#c84b31]"
          >
            Google API Services User Data Policy
          </a>
          , including the Limited Use requirements. Specifically:
        </p>
        <ul className="list-disc pl-5 space-y-1.5 text-[#3a3936]">
          <li>We only use Gmail data to provide user-facing draft, send, and reply-tracking features.</li>
          <li>We do not transfer Gmail data to third parties except as necessary to operate the service (e.g., encrypted database hosting).</li>
          <li>We do not use Google Workspace API data to train generalized AI or machine learning models.</li>
        </ul>

        <h2 className="text-base font-semibold pt-2">4. Data Storage and Security</h2>
        <p>
          Application records and OAuth tokens are stored in a TLS-encrypted PostgreSQL database (Neon), and generated
          resume PDFs are stored in Vercel Blob. Access to the dashboard and API routes is protected by Auth.js session
          authentication restricted to the owner email and a secret-protected cron endpoint.
        </p>

        <h2 className="text-base font-semibold pt-2">5. Data Retention, Revocation, and Deletion</h2>
        <p>
          You may revoke <strong>internship-finder</strong>&apos;s access to your Google account at any time via your{" "}
          <a
            href="https://myaccount.google.com/permissions"
            target="_blank"
            rel="noopener noreferrer"
            className="underline text-[#c84b31]"
          >
            Google Account Permissions
          </a>{" "}
          page. To request complete deletion of all stored records, email <code>lucas7.ableson@gmail.com</code>.
        </p>

        <h2 className="text-base font-semibold pt-2">6. Contact</h2>
        <p>
          If you have any questions about this Privacy Policy, contact Lucas Ableson at{" "}
          <code>lucas7.ableson@gmail.com</code>.
        </p>

        <div className="pt-4 border-t border-[#e4e0d8] flex gap-4 text-xs text-[#5c5b57]">
          <Link href="/" className="underline hover:text-[#141413]">
            Home
          </Link>
          <Link href="/terms" className="underline hover:text-[#141413]">
            Terms of Service
          </Link>
        </div>
      </div>
    </main>
  );
}
