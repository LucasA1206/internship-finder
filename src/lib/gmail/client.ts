import { google } from "googleapis";
import { prisma } from "@/lib/db";
import { getAllowedEmail } from "@/lib/env";

export async function getGmailClient() {
  const allowedEmail = getAllowedEmail();
  const user = await prisma.user.findUnique({
    where: { email: allowedEmail },
    include: { accounts: { where: { provider: "google" } } },
  });

  const account = user?.accounts[0];
  if (!account?.refresh_token) {
    throw new Error("No Google OAuth refresh token found. Sign in via /login first.");
  }

  const oauth2Client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET
  );

  oauth2Client.setCredentials({
    refresh_token: account.refresh_token,
    access_token: account.access_token ?? undefined,
  });

  return google.gmail({ version: "v1", auth: oauth2Client });
}

export function encodeMimeMessage(params: {
  from: string;
  to: string;
  subject: string;
  body: string;
  attachmentName?: string;
  attachmentBytes?: Buffer;
}): string {
  const clean = (s: string) => s.replace(/[\r\n]+/g, " ").trim();
  const boundary = `boundary_${Date.now().toString(36)}`;
  const lines = [
    `From: ${clean(params.from)}`,
    `To: ${clean(params.to)}`,
    `Subject: ${clean(params.subject)}`,
    "MIME-Version: 1.0",
  ];

  if (params.attachmentBytes && params.attachmentName) {
    lines.push(`Content-Type: multipart/mixed; boundary="${boundary}"`, "");
    lines.push(`--${boundary}`);
    lines.push('Content-Type: text/plain; charset="UTF-8"', "");
    lines.push(params.body, "");
    lines.push(`--${boundary}`);
    lines.push(`Content-Type: application/pdf; name="${params.attachmentName}"`);
    lines.push("Content-Transfer-Encoding: base64");
    lines.push(`Content-Disposition: attachment; filename="${params.attachmentName}"`, "");
    lines.push(params.attachmentBytes.toString("base64"), "");
    lines.push(`--${boundary}--`);
  } else {
    lines.push('Content-Type: text/plain; charset="UTF-8"', "", params.body);
  }

  const raw = lines.join("\r\n");
  return Buffer.from(raw, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export async function createGmailDraft(params: {
  to: string;
  subject: string;
  body: string;
  attachmentBytes?: Buffer;
  dryRun: boolean;
}): Promise<{ draftId: string }> {
  const owner = getAllowedEmail();
  const targetTo = params.dryRun ? owner : params.to;
  const finalSubject = params.dryRun ? `[DRY-RUN] ${params.subject}` : params.subject;

  const gmail = await getGmailClient();
  const raw = encodeMimeMessage({
    from: owner,
    to: targetTo,
    subject: finalSubject,
    body: params.body,
    attachmentName: "Lucas_Ableson_Resume.pdf",
    attachmentBytes: params.attachmentBytes,
  });
  const res = await gmail.users.drafts.create({
    userId: "me",
    requestBody: { message: { raw } },
  });
  return { draftId: res.data.id ?? `draft_${Date.now()}` };
}

export async function sendGmailDraft(params: {
  draftId: string;
  to: string;
  subject: string;
  body: string;
  attachmentBytes?: Buffer;
  dryRun: boolean;
}): Promise<{ messageId: string; threadId: string }> {
  const owner = getAllowedEmail();
  const gmail = await getGmailClient();

  if (params.dryRun) {
    const raw = encodeMimeMessage({
      from: owner,
      to: owner,
      subject: `[DRY-RUN] ${params.subject}`,
      body: params.body,
      attachmentName: "Lucas_Ableson_Resume.pdf",
      attachmentBytes: params.attachmentBytes,
    });
    const res = await gmail.users.messages.send({
      userId: "me",
      requestBody: { raw },
    });
    return {
      messageId: res.data.id ?? "",
      threadId: res.data.threadId ?? "",
    };
  }

  if (params.draftId) {
    const raw = encodeMimeMessage({
      from: owner,
      to: params.to,
      subject: params.subject,
      body: params.body,
      attachmentName: "Lucas_Ableson_Resume.pdf",
      attachmentBytes: params.attachmentBytes,
    });
    await gmail.users.drafts.update({
      userId: "me",
      id: params.draftId,
      requestBody: { message: { raw } },
    });
  }

  const res = await gmail.users.drafts.send({
    userId: "me",
    requestBody: { id: params.draftId },
  });
  return {
    messageId: res.data.id ?? "",
    threadId: res.data.threadId ?? "",
  };
}

export async function checkThreadStatus(
  threadId: string
): Promise<"NONE" | "REPLIED" | "BOUNCED"> {
  if (!threadId || threadId.startsWith("dry_thread_")) return "NONE";
  const owner = getAllowedEmail();
  const gmail = await getGmailClient();
  const res = await gmail.users.threads.get({ userId: "me", id: threadId });
  const messages = res.data.messages ?? [];

  for (const msg of messages) {
    const headers = msg.payload?.headers ?? [];
    const from = headers.find((h) => h.name?.toLowerCase() === "from")?.value?.toLowerCase() ?? "";
    if (!from || from.includes(owner)) continue;
    if (from.includes("mailer-daemon") || from.includes("postmaster")) {
      return "BOUNCED";
    }
    return "REPLIED";
  }
  return "NONE";
}
