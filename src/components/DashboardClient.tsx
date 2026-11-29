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
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"queue" | "pipeline" | "settings">("queue");
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; isError?: boolean } | null>(null);
  const [selectedCompany, setSelectedCompany] = useState<Company | null>(null);
  const [edits, setEdits] = useState<Record<string, { subject: string; body: string }>>({});

  const notify = (text: string, isError = false) => {
    setToast({ text, isError });
    setTimeout(() => setToast(null), 4500);
  };

  const loadData = useCallback(async () => {
    try {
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
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!selectedCompany) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedCompany(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedCompany]);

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
      notify(pollOnly ? "Polled Gmail threads for replies." : "Batch complete.");
      await loadData();
    } catch (e) {
      notify(e instanceof Error ? e.message : "Batch error", true);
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
      notify(e instanceof Error ? e.message : "Send failed", true);
    } finally {
      setBusy(null);
    }
  };

  const skipEmail = async (emailId: string) => {
    setBusy(emailId);
    try {
      const res = await fetch(`/api/emails/${emailId}/skip`, { method: "POST" });
      if (!res.ok) throw new Error("Failed to skip");
      notify("Skipped and closed.");
      await loadData();
    } catch (e) {
      notify(e instanceof Error ? e.message : "Skip failed", true);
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
    } else {
      notify("Failed to update settings.", true);
    }
  };

  const reviewQueue = companies.filter((c) => c.emails.some((e) => e.status === "DRAFTED"));

  return (
    <div className="min-h-screen flex flex-col">
      <header className="bg-[var(--bg-surface)] border-b border-[var(--border)] px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl font-bold tracking-tight text-[var(--ink)]">internship-finder</h1>
            {settings?.dryRun ? (
              <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-[var(--warn-bg)] text-[var(--warn-ink)] border border-[var(--warn-border)]">
                Dry-run
              </span>
            ) : (
              <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-[var(--sage-bg)] text-[var(--sage)] border border-[var(--sage-border)]">
                Live
              </span>
            )}
            {settings?.killSwitch ? (
              <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-[var(--danger-bg)] text-[var(--danger-ink)] border border-[var(--danger-border)]">
                Kill switch on
              </span>
            ) : null}
          </div>
          <p className="text-xs text-[var(--ink-muted)] font-mono mt-0.5">{userEmail}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="font-mono text-xs px-3 py-1.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border)]">
            Sent today: <span className="font-bold">{sentToday}</span> / {settings?.dailySendCap ?? 10}
          </div>

          <button
            type="button"
            onClick={() => runBatch(true)}
            disabled={busy !== null}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] text-xs font-medium hover:bg-[var(--bg-canvas)] disabled:opacity-50 transition-colors"
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            {busy === "dry" ? "Running..." : "3-Company Dry Run"}
          </button>

          <button
            type="button"
            onClick={() => runBatch(false)}
            disabled={busy !== null}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--ink)] text-[var(--bg-surface)] text-xs font-medium hover:opacity-90 disabled:opacity-50 transition-opacity"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            {busy === "live" ? "Discovering..." : "Discover Batch"}
          </button>

          <button
            type="button"
            onClick={() => runBatch(false, true)}
            disabled={busy !== null}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] text-xs font-medium hover:bg-[var(--bg-canvas)] disabled:opacity-50 transition-colors"
          >
            <Mail className="w-3.5 h-3.5" aria-hidden="true" />
            {busy === "poll" ? "Polling..." : "Poll Replies"}
          </button>

          <a
            href="/api/export/csv"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] text-xs font-medium hover:bg-[var(--bg-canvas)] transition-colors"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            CSV
          </a>
        </div>
      </header>

      <nav
        aria-label="Dashboard sections"
        className="px-6 pt-3 flex items-center gap-2 border-b border-[var(--border)] bg-[var(--bg-surface)] overflow-x-auto"
      >
        {[
          { id: "queue", label: `Review Queue (${reviewQueue.length})` },
          { id: "pipeline", label: `Pipeline Board (${companies.length})` },
          { id: "settings", label: "Settings & Safety" },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as typeof tab)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
              tab === item.id
                ? "border-[var(--accent)] text-[var(--ink)]"
                : "border-transparent text-[var(--ink-muted)] hover:text-[var(--ink)]"
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className={`mx-6 mt-4 px-4 py-2.5 rounded-lg text-xs font-mono border ${
            toast.isError
              ? "bg-[var(--danger-bg)] text-[var(--danger-ink)] border-[var(--danger-border)]"
              : "bg-[var(--ink)] text-[var(--bg-surface)] border-[var(--ink)]"
          }`}
        >
          {toast.text}
        </div>
      ) : null}

      <main className="flex-1 p-6 max-w-7xl w-full mx-auto">
        {loading ? (
          <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl p-10 text-center text-sm text-[var(--ink-muted)]">
            Loading pipeline data...
          </div>
        ) : null}

        {!loading && tab === "queue" && (
          <div className="space-y-6">
            {reviewQueue.length === 0 ? (
              <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl p-10 text-center">
                <p className="text-sm text-[var(--ink-muted)]">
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
                  <article
                    key={company.id}
                    className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl overflow-hidden"
                  >
                    <div className="px-5 py-3.5 bg-[var(--bg-canvas)] border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-baseline gap-3">
                        <span className="font-bold text-base text-[var(--ink)]">{company.name}</span>
                        <span className="font-mono text-xs text-[var(--ink-muted)]">
                          {company.location ?? "Australia"}
                        </span>
                        <span className="font-mono text-xs font-semibold text-[var(--sage)]">
                          Fit {company.fitScore}/100
                        </span>
                      </div>
                      <div className="flex items-center gap-2 font-mono text-[11px]">
                        <span className="px-2 py-0.5 rounded bg-[var(--sage-bg)] text-[var(--sage)] border border-[var(--sage-border)]">
                          Fact-check: {email.factCheckPassed ? "pass" : "fail"}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-[var(--sage-bg)] text-[var(--sage)] border border-[var(--sage-border)]">
                          {words} words
                        </span>
                        <span className="px-2 py-0.5 rounded bg-[var(--bg-surface)] text-[var(--ink-muted)] border border-[var(--border)]">
                          {contact?.confidence?.toLowerCase() ?? "unknown"}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border)]">
                      <div className="p-5 space-y-3">
                        <div className="text-xs font-mono text-[var(--ink-muted)]">
                          To: <span className="text-[var(--ink)] font-medium">{contact?.email}</span>{" "}
                          ({contact?.role ?? "Contact"})
                        </div>
                        <input
                          aria-label={`Email subject for ${company.name}`}
                          value={currentEdit.subject}
                          onChange={(e) =>
                            setEdits((prev) => ({
                              ...prev,
                              [email.id]: { ...currentEdit, subject: e.target.value },
                            }))
                          }
                          className="w-full px-3 py-2 text-sm font-medium border border-[var(--border)] rounded-lg bg-[var(--bg-surface)]"
                        />
                        <textarea
                          aria-label={`Email body for ${company.name}`}
                          rows={9}
                          value={currentEdit.body}
                          onChange={(e) =>
                            setEdits((prev) => ({
                              ...prev,
                              [email.id]: { ...currentEdit, body: e.target.value },
                            }))
                          }
                          className="w-full px-3 py-2 text-sm border border-[var(--border)] rounded-lg font-sans leading-relaxed bg-[var(--bg-surface)]"
                        />
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => approveEmail(email)}
                            disabled={busy !== null}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--sage)] text-[var(--bg-surface)] text-xs font-medium hover:opacity-90 disabled:opacity-50 transition-opacity"
                          >
                            <Send className="w-3.5 h-3.5" aria-hidden="true" />
                            {busy === email.id ? "Sending..." : "Approve & Send"}
                          </button>
                          <button
                            type="button"
                            onClick={() => skipEmail(email.id)}
                            disabled={busy !== null}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--border)] text-xs font-medium text-[var(--ink-muted)] hover:bg-[var(--bg-canvas)] transition-colors"
                          >
                            <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
                            Skip
                          </button>
                        </div>
                      </div>

                      <div className="p-5 space-y-4 bg-[var(--bg-subtle)]">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-sm font-semibold">
                            <FileText className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
                            {resume?.fileName ?? "Lucas_Ableson_Resume.pdf"}
                          </div>
                          {resume?.blobUrl ? (
                            <span className="font-mono text-[11px] text-[var(--ink-muted)] truncate max-w-[220px]">
                              {resume.blobUrl}
                            </span>
                          ) : null}
                        </div>

                        <div>
                          <div className="text-xs font-medium text-[var(--ink-muted)] mb-1">
                            Tailored changes from master
                          </div>
                          <div className="text-xs space-y-1 text-[var(--ink)]">
                            <div>
                              <strong>Project order:</strong>{" "}
                              {resume?.diffFromMaster?.orderedProjects?.join(", ") || "Default"}
                            </div>
                            <div>
                              <strong>Matched tags:</strong>{" "}
                              {resume?.diffFromMaster?.emphasizedTags?.join(", ") || "General"}
                            </div>
                          </div>
                        </div>

                        <div>
                          <div className="text-xs font-medium text-[var(--ink-muted)] mb-1">
                            Score breakdown
                          </div>
                          <ul className="text-xs space-y-1">
                            {(company.scoreReasons ?? []).map((r, idx) => (
                              <li key={idx} className="flex items-center gap-1.5">
                                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--sage)]" aria-hidden="true" />
                                {r}
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        )}

        {!loading && tab === "pipeline" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
            {PIPELINE_COLUMNS.map((col) => {
              const items = companies.filter((c) => c.status === col);
              return (
                <section
                  key={col}
                  aria-label={col}
                  className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl p-3 flex flex-col"
                >
                  <div className="font-mono text-xs font-semibold text-[var(--ink-muted)] mb-3 flex justify-between">
                    <span>{col.toLowerCase().replace(/_/g, " ")}</span>
                    <span>{items.length}</span>
                  </div>
                  <div className="space-y-2">
                    {items.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedCompany(c)}
                        className="w-full text-left p-2.5 rounded-lg border border-[var(--border)] bg-[var(--bg-canvas)] hover:border-[var(--ink)] transition-colors"
                      >
                        <div className="text-xs font-semibold truncate text-[var(--ink)]">{c.name}</div>
                        <div className="font-mono text-[11px] text-[var(--ink-muted)] mt-1">
                          Score {c.fitScore} ({c.contacts[0]?.confidence?.toLowerCase() ?? "no contact"})
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}

        {!loading && tab === "settings" && settings && (
          <div className="max-w-xl bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl p-6 space-y-5">
            <div className="flex items-center gap-2 text-base font-bold text-[var(--ink)]">
              <Settings className="w-4 h-4" aria-hidden="true" />
              Outreach Controls &amp; Safety
            </div>

            <label className="flex items-center justify-between p-3 rounded-lg border border-[var(--border)] cursor-pointer">
              <div>
                <div className="text-sm font-medium">Dry-Run Mode</div>
                <div className="text-xs text-[var(--ink-muted)]">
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

            <label className="flex items-center justify-between p-3 rounded-lg border border-[var(--border)] cursor-pointer">
              <div>
                <div className="text-sm font-medium">Auto-Send Mode (Tue–Thu 8:30–11:00 Sydney)</div>
                <div className="text-xs text-[var(--ink-muted)]">Off by default (Approval Mode).</div>
              </div>
              <input
                type="checkbox"
                checked={settings.autoSendEnabled}
                onChange={(e) => updateSettings({ autoSendEnabled: e.target.checked })}
                className="h-4 w-4"
              />
            </label>

            <label className="flex items-center justify-between p-3 rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] cursor-pointer">
              <div className="flex items-center gap-2">
                <PauseOctagon className="w-4 h-4 text-[var(--danger-ink)]" aria-hidden="true" />
                <div>
                  <div className="text-sm font-medium text-[var(--danger-ink)]">Global Kill Switch</div>
                  <div className="text-xs text-[var(--danger-ink)]">Immediately blocks all email sends.</div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.killSwitch}
                onChange={(e) => updateSettings({ killSwitch: e.target.checked })}
                className="h-4 w-4"
              />
            </label>

            <div className="flex items-center justify-between p-3 rounded-lg border border-[var(--border)]">
              <div>
                <div className="text-sm font-medium">Daily Send Cap</div>
                <div className="text-xs text-[var(--ink-muted)]">Default 10 per day.</div>
              </div>
              <input
                aria-label="Daily send cap"
                type="number"
                min={1}
                max={25}
                value={settings.dailySendCap}
                onChange={(e) => updateSettings({ dailySendCap: Number(e.target.value) })}
                className="w-20 px-2 py-1 text-sm font-mono border border-[var(--border)] rounded bg-[var(--bg-surface)]"
              />
            </div>
          </div>
        )}
      </main>

      {selectedCompany ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="company-modal-title"
          className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedCompany(null);
          }}
        >
          <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="company-modal-title" className="text-lg font-bold text-[var(--ink)]">
                  {selectedCompany.name}
                </h2>
                <p className="font-mono text-xs text-[var(--ink-muted)]">
                  {selectedCompany.domain} ({selectedCompany.location ?? "Australia"}) — Fit {selectedCompany.fitScore}/100
                </p>
              </div>
              <button
                type="button"
                aria-label="Close company details"
                onClick={() => setSelectedCompany(null)}
                className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:bg-[var(--bg-canvas)]"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <p className="text-sm text-[var(--ink)]">{selectedCompany.productSummary}</p>
            <div>
              <div className="font-mono text-xs font-medium text-[var(--ink-muted)] mb-1">Audit events</div>
              <div className="space-y-1 font-mono text-xs">
                {selectedCompany.events.map((ev) => (
                  <div key={ev.id} className="p-2 rounded bg-[var(--bg-canvas)] border border-[var(--border)]">
                    {ev.type} — {new Date(ev.createdAt).toLocaleString()}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <footer className="border-t border-[var(--border)] bg-[var(--bg-surface)] px-6 py-3 flex items-center justify-between text-xs text-[var(--ink-muted)]">
        <span>internship-finder</span>
        <div className="flex items-center gap-4">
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
      </footer>
    </div>
  );
}
