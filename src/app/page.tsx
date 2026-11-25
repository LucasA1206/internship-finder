import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getAllowedEmail } from "@/lib/env";
import DashboardClient from "@/components/DashboardClient";

export default async function HomePage() {
  const session = await auth();
  if (!session?.user?.email || session.user.email.toLowerCase() !== getAllowedEmail()) {
    redirect("/login");
  }

  return <DashboardClient userEmail={session.user.email} />;
}
