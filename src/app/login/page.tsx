import { redirect } from "next/navigation";
import { auth, signIn } from "@/lib/auth";

export default async function LoginPage() {
  const session = await auth();
  if (session?.user) {
    redirect("/");
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white border border-[#e4e0d8] rounded-xl p-8 shadow-sm">
        <div className="font-mono text-xs uppercase tracking-widest text-[#5c5b57] mb-2">
          Single-User Console
        </div>
        <h1 className="text-2xl font-bold tracking-tight mb-2">internship-finder</h1>
        <p className="text-sm text-[#5c5b57] mb-6">
          Sign in with your authorised Google account to review drafts, approve sends, and track replies.
        </p>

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
      </div>
    </main>
  );
}
