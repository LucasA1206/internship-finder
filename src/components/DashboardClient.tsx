"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  FileText,
  Mail,
  PauseOctagon,
  Play,
  RefreshCw,
  Send,
  Settings,
  SkipForward,
  X,
} from "lucide-react";

interface Contact {
  id: string;
  name: string | null;
  role: string | null;
  email: string;
  confidence: "VERIFIED" | "LIKELY" | "GUESSED";
  sourceUrl: string | null;
}

interface ResumeVersion {
  id: string;
  blobUrl: string;
  fileName: string;
  selectedItemIds: string[];
  diffFromMaster: { orderedProjects?: string[]; emphasizedTags?: string[] };
  factCheckPassed: boolean;
}

interface EmailItem {
  id: string;
  kind: "INITIAL" | "FOLLOW_UP";
  subject: string;
  body: string;
  status: string;
  lintPassed: boolean;
  factCheckPassed: boolean;
  humanized: boolean;
  sentAt: string | null;
  repliedAt: string | null;
}

interface EventItem {
  id: string;
  type: string;
  createdAt: string;
  payload: Record<string, unknown>;
}

interface Company {
  id: string;
  name: string;
  domain: string;
  websiteUrl: string;
  location: string | null;
  stage: string | null;
  industry: string | null;
  productSummary: string | null;
  realFact: string | null;
  techStack: string[];
  fitScore: number;
  scoreReasons: string[];
  status: string;
  contacts: Contact[];
  resumeVersions: ResumeVersion[];
  emails: EmailItem[];
  events: EventItem[];
}

interface AppSettings {
  autoSendEnabled: boolean;
  killSwitch: boolean;
  dailySendCap: number;
  dryRun: boolean;
}

const PIPELINE_COLUMNS = [
  "DISCOVERED",
  "CONTACT_FOUND",
  "DRAFTED",
  "SENT",
  "REPLIED",
  "FOLLOW_UP_DUE",
  "CLOSED",
];

export default function DashboardClient({ userEmail }: { userEmail: string }) {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [sentToday, setSentToday] = useState(0);
  const [tab, setTab] = useState<"queue" | "pipeline" | "settings">("queue");
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [selectedCompany, setSelectedCompany] = useState<Company | null>(null);
  const [edits, setEdits] = useState<Record<string, { subject: string; body: string }>>({});

  const loadData = useCallback(async () => {
    const [cRes, sRes] = await Promise.all([fetch("/api/companies"), fetch("/api/settings")]);
    if (cRes.ok) {
      const cJson = (await cRes.json()) as { companies: Company[] };
      setCompanies(cJson.companies);
    }
    if (sRes.ok) {
      const sJson = (await sRes.json()) as { settings: AppSettings; sentToday: number };
      setSettings(sJson.settings);
      setSentToday(sJson.sentToday);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const runBatch = async (useFakeFixtures: boolean, pollOnly = false) => {
    setBusy(pollOnly ? "poll" : useFakeFixtures ? "dry" : "live");
    try {
      const res = await fetch("/api/pipeline/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ useFakeFixtures, pollOnly, limit: 5 }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Batch failed");
      notify(pollOnly ? "Polled Gmail threads for replies." : `Batch complete.`);
      await loadData();
    } catch (e) {
      notify(e instanceof Error ? e.message : "Error");
    } finally {
      setBusy(null);
    }
  };

  const approveEmail = async (email: EmailItem) => {
    setBusy(email.id);
    try {
      const draftEdit = edits[email.id];
      const res = await fetch(`/api/emails/${email.id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draftEdit ?? {}),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to send");
      notify("Approved and sent.");
      await loadData();
    } catch (e) {
      notify(e instanceof Error ? e.message : "Send failed");
    } finally {
      setBusy(null);
    }
  };

  const skipEmail = async (emailId: string) => {
    setBusy(emailId);
    try {
      await fetch(`/api/emails/${emailId}/skip`, { method: "POST" });
      notify("Skipped and closed.");
      await loadData();
    } finally {
      setBusy(null);
    }
  };

  const updateSettings = async (patch: Partial<AppSettings>) => {
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const json = (await res.json()) as { settings: AppSettings };
      setSettings(json.settings);
      notify("Settings saved.");
    }
  };

  const reviewQueue = companies.filter((c) => c.emails.some((e) => e.status === "DRAFTED"));

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="bg-white border-b border-[#e4e0d8] px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight">internship-finder</h1>
            {settings?.dryRun ? (
              <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                DRY-RUN
              </span>
            ) : (
              <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 border border-emerald-300">
                LIVE
              </span>
            )}
            {settings?.killSwitch ? (
              <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-red-100 text-red-900 border border-red-300">
                KILL SWITCH ON
              </span>
            ) : null}
          </div>
          <p className="text-xs text-[#5c5b57] font-mono mt-0.5">{userEmail}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="font-mono text-xs px-3 py-1.5 rounded-lg bg-[#f7f5f0] border border-[#e4e0d8]">
            Sent today: <span className="font-bold">{sentToday}</span> / {settings?.dailySendCap ?? 10}
          </div>

          <button
            onClick={() => runBatch(true)}
            disabled={busy !== null}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#e4e0d8] bg-white text-xs font-medium hover:bg-[#f7f5f0] disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5" />
            {busy === "dry" ? "Running..." : "3-Company Dry Run"}
          </button>

          <button
            onClick={() => runBatch(false)}
            disabled={busy !== null}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#141413] text-white text-xs font-medium hover:bg-[#2a2a28] disabled:opacity-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {busy === "live" ? "Discovering..." : "Discover Batch"}
          </button>

          <button
            onClick={() => runBatch(false, true)}
            disabled={busy !== null}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#e4e0d8] bg-white text-xs font-medium hover:bg-[#f7f5f0] disabled:opacity-50"
          >
            <Mail className="w-3.5 h-3.5" />
            Poll Replies
          </button>

          <a
            href="/api/export/csv"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#e4e0d8] bg-white text-xs font-medium hover:bg-[#f7f5f0]"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </a>
        </div>
      </header>

      {/* Nav Tabs */}
      <nav className="px-6 pt-4 flex items-center gap-2 border-b border-[#e4e0d8] bg-white">
        {[
          { id: "queue", label: `Review Queue (${reviewQueue.length})` },
          { id: "pipeline", label: `Pipeline Board (${companies.length})` },
          { id: "settings", label: "Settings & Safety" },
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id as typeof tab)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
              tab === item.id
                ? "border-[#c84b31] text-[#141413]"
                : "border-transparent text-[#5c5b57] hover:text-[#141413]"
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {toast ? (
        <div className="mx-6 mt-4 px-4 py-2.5 rounded-lg bg-[#141413] text-white text-xs font-mono">
          {toast}
        </div>
      ) : null}

      {/* Main Content */}
      <main className="flex-1 p-6 max-w-7xl w-full mx-auto">
        {tab === "queue" && (
          <div className="space-y-6">
            {reviewQueue.length === 0 ? (
              <div className="bg-white border border-[#e4e0d8] rounded-xl p-10 text-center">
                <p className="text-sm text-[#5c5b57]">
                  No drafts waiting in the review queue. Run a <strong>3-Company Dry Run</strong> or{" "}
                  <strong>Discover Batch</strong> above.
                </p>
              </div>
            ) : (
              reviewQueue.map((company) => {
                const email = company.emails.find((e) => e.status === "DRAFTED")!;
                const contact = company.contacts[0];
                const resume = company.resumeVersions[0];
                const currentEdit = edits[email.id] ?? { subject: email.subject, body: email.body };
                const words = currentEdit.body.trim().split(/\s+/).filter(Boolean).length;

                return (
                  <div
                    key={company.id}
                    className="bg-white border border-[#e4e0d8] rounded-xl overflow-hidden shadow-sm"
                  >
                    <div className="px-5 py-3.5 bg-[#f7f5f0] border-b border-[#e4e0d8] flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-bold text-base">{company.name}</span>
                        <span className="mx-2 text-[#5c5b57]">·</span>
                        <span className="font-mono text-xs text-[#5c5b57]">{company.location ?? "AU"}</span>
                        <span className="mx-2 text-[#5c5b57]">·</span>
                        <span className="font-mono text-xs font-semibold text-[#1b6b4a]">
                          Fit {company.fitScore}/100
                        </span>
                      </div>
                      <div className="flex items-center gap-2 font-mono text-[11px]">
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                          Fact-Check: {email.factCheckPassed ? "PASS" : "FAIL"}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                          Lint: {words}w
                        </span>
                        <span className="px-2 py-0.5 rounded bg-stone-100 text-stone-800 border border-stone-200">
                          {contact?.confidence ?? "UNKNOWN"}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[#e4e0d8]">
                      {/* Left: Email Editor */}
                      <div className="p-5 space-y-3">
                        <div className="text-xs font-mono text-[#5c5b57]">
                          To: <span className="text-[#141413] font-medium">{contact?.email}</span>{" "}
                          ({contact?.role ?? "Contact"})
                        </div>
                        <input
                          value={currentEdit.subject}
                          onChange={(e) =>
                            setEdits((prev) => ({
                              ...prev,
                              [email.id]: { ...currentEdit, subject: e.target.value },
                            }))
                          }
                          className="w-full px-3 py-2 text-sm font-medium border border-[#e4e0d8] rounded-lg focus:outline-none focus:border-[#141413]"
                        />
                        <textarea
                          rows={9}
                          value={currentEdit.body}
                          onChange={(e) =>
                            setEdits((prev) => ({
                              ...prev,
                              [email.id]: { ...currentEdit, body: e.target.value },
                            }))
                          }
                          className="w-full px-3 py-2 text-sm border border-[#e4e0d8] rounded-lg font-sans leading-relaxed focus:outline-none focus:border-[#141413]"
                        />
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            onClick={() => approveEmail(email)}
                            disabled={busy !== null}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1b6b4a] text-white text-xs font-medium hover:opacity-90 disabled:opacity-50"
                          >
                            <Send className="w-3.5 h-3.5" />
                            Approve & Send
                          </button>
                          <button
                            onClick={() => skipEmail(email.id)}
                            disabled={busy !== null}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#e4e0d8] text-xs font-medium text-[#5c5b57] hover:bg-[#f7f5f0]"
                          >
                            <SkipForward className="w-3.5 h-3.5" />
                            Skip
                          </button>
                        </div>
                      </div>

                      {/* Right: Resume & Company Context */}
                      <div className="p-5 space-y-4 bg-[#fcfbf9]">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2 text-sm font-semibold">
                            <FileText className="w-4 h-4 text-[#c84b31]" />
                            {resume?.fileName ?? "Lucas_Ableson_Resume.pdf"}
                          </div>
                          {resume?.blobUrl ? (
                            <span className="font-mono text-[11px] text-[#5c5b57] truncate max-w-[220px]">
                              {resume.blobUrl}
                            </span>
                          ) : null}
                        </div>

                        <div>
                          <div className="text-xs font-mono uppercase text-[#5c5b57] mb-1">
                            Tailored Changes from Master
                          </div>
                          <div className="text-xs space-y-1 text-[#141413]">
                            <div>
                              <strong>Project Order:</strong>{" "}
                              {resume?.diffFromMaster?.orderedProjects?.join(" -> ") || "Default"}
                            </div>
                            <div>
                              <strong>Matched Tags:</strong>{" "}
                              {resume?.diffFromMaster?.emphasizedTags?.join(", ") || "General"}
                            </div>
                          </div>
                        </div>

                        <div>
                          <div className="text-xs font-mono uppercase text-[#5c5b57] mb-1">
                            Score Breakdown
                          </div>
                          <ul className="text-xs space-y-1">
                            {(company.scoreReasons ?? []).map((r, idx) => (
                              <li key={idx} className="flex items-center gap-1.5">
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#1b6b4a]" />
                                {r}
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {tab === "pipeline" && (
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-7 gap-3">
            {PIPELINE_COLUMNS.map((col) => {
              const items = companies.filter((c) => c.status === col);
              return (
                <div key={col} className="bg-white border border-[#e4e0d8] rounded-xl p-3 flex flex-col">
                  <div className="font-mono text-[11px] font-semibold text-[#5c5b57] mb-3 flex justify-between">
                    <span>{col}</span>
                    <span>{items.length}</span>
                  </div>
                  <div className="space-y-2">
                    {items.map((c) => (
                      <button
                        key={c.id}
                        onClick={() => setSelectedCompany(c)}
                        className="w-full text-left p-2.5 rounded-lg border border-[#e4e0d8] bg-[#f7f5f0] hover:border-[#141413] transition-colors"
                      >
                        <div className="text-xs font-semibold truncate">{c.name}</div>
                        <div className="font-mono text-[10px] text-[#5c5b57] mt-1">
                          Score {c.fitScore} · {c.contacts[0]?.confidence ?? "No contact"}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === "settings" && settings && (
          <div className="max-w-xl bg-white border border-[#e4e0d8] rounded-xl p-6 space-y-5">
            <div className="flex items-center gap-2 text-base font-bold">
              <Settings className="w-4 h-4" />
              Outreach Controls & Safety
            </div>

            <label className="flex items-center justify-between p-3 rounded-lg border border-[#e4e0d8]">
              <div>
                <div className="text-sm font-medium">Dry-Run Mode</div>
                <div className="text-xs text-[#5c5b57]">
                  Routes all drafts and sends to {userEmail} only.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.dryRun}
                onChange={(e) => updateSettings({ dryRun: e.target.checked })}
                className="h-4 w-4"
              />
            </label>

            <label className="flex items-center justify-between p-3 rounded-lg border border-[#e4e0d8]">
              <div>
                <div className="text-sm font-medium">Auto-Send Mode (Tue–Thu 8:30–11:00 Sydney)</div>
                <div className="text-xs text-[#5c5b57]">
                  Off by default (Approval Mode).
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.autoSendEnabled}
                onChange={(e) => updateSettings({ autoSendEnabled: e.target.checked })}
                className="h-4 w-4"
              />
            </label>

            <label className="flex items-center justify-between p-3 rounded-lg border border-red-200 bg-red-50">
              <div className="flex items-center gap-2">
                <PauseOctagon className="w-4 h-4 text-red-700" />
                <div>
                  <div className="text-sm font-medium text-red-900">Global Kill Switch</div>
                  <div className="text-xs text-red-700">Immediately blocks all email sends.</div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.killSwitch}
                onChange={(e) => updateSettings({ killSwitch: e.target.checked })}
                className="h-4 w-4"
              />
            </label>

            <div className="flex items-center justify-between p-3 rounded-lg border border-[#e4e0d8]">
              <div>
                <div className="text-sm font-medium">Daily Send Cap</div>
                <div className="text-xs text-[#5c5b57]">Default 10/day.</div>
              </div>
              <input
                type="number"
                min={1}
                max={25}
                value={settings.dailySendCap}
                onChange={(e) => updateSettings({ dailySendCap: Number(e.target.value) })}
                className="w-20 px-2 py-1 text-sm font-mono border border-[#e4e0d8] rounded"
              />
            </div>
          </div>
        )}
      </main>

      {/* Company Detail Modal */}
      {selectedCompany ? (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-lg font-bold">{selectedCompany.name}</h2>
                <p className="font-mono text-xs text-[#5c5b57]">
                  {selectedCompany.domain} · {selectedCompany.location ?? "AU"} · Fit {selectedCompany.fitScore}/100
                </p>
              </div>
              <button onClick={() => setSelectedCompany(null)} className="p-1 text-[#5c5b57]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm">{selectedCompany.productSummary}</p>
            <div>
              <div className="font-mono text-xs uppercase text-[#5c5b57] mb-1">Audit Events</div>
              <div className="space-y-1 font-mono text-xs">
                {selectedCompany.events.map((ev) => (
                  <div key={ev.id} className="p-2 rounded bg-[#f7f5f0]">
                    {ev.type} · {new Date(ev.createdAt).toLocaleString()}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <footer className="border-t border-[#e4e0d8] bg-white px-6 py-3 flex items-center justify-between text-xs text-[#5c5b57]">
        <span>internship-finder</span>
        <div className="flex items-center gap-4">
          <a
            href={process.env.NEXT_PUBLIC_PRIVACY_URL || "/privacy"}
            className="hover:text-[#141413] underline underline-offset-2"
          >
            Privacy Policy
          </a>
          <a
            href={process.env.NEXT_PUBLIC_TERMS_URL || "/terms"}
            className="hover:text-[#141413] underline underline-offset-2"
          >
            Terms of Service
          </a>
        </div>
      </footer>
    </div>
  );
}
