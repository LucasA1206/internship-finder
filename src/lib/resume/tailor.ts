import type { MasterProfile } from "@/lib/profile";

export interface TailoredResumeSelection {
  summaryLine: string;
  selectedItemIds: string[];
  projects: Array<{
    id: string;
    name: string;
    url: string | null;
    bullets: Array<{ id: string; text: string }>;
  }>;
  experience: Array<{
    id: string;
    title: string;
    company: string;
    dates: string;
    bullets: Array<{ id: string; text: string }>;
  }>;
  education: Array<{
    id: string;
    institution: string;
    credential: string;
    dates: string;
    bullets: Array<{ id: string; text: string }>;
  }>;
  awards: Array<{ id: string; title: string; year: string }>;
  skills: string[];
  diffFromMaster: {
    orderedProjects: string[];
    emphasizedTags: string[];
  };
}

function scoreTags(tags: string[], keywords: string[]): number {
  let score = 0;
  for (const tag of tags) {
    if (keywords.some((k) => k.includes(tag.toLowerCase()) || tag.toLowerCase().includes(k))) {
      score += 1;
    }
  }
  return score;
}

export function selectTailoredResume(
  profile: MasterProfile,
  company: { name: string; industry: string | null; techStack: string[]; productSummary: string | null }
): TailoredResumeSelection {
  const keywords = [
    ...company.techStack.map((s) => s.toLowerCase()),
    ...(company.industry ?? "").toLowerCase().split(/\s+/),
    ...(company.productSummary ?? "").toLowerCase().split(/\W+/),
  ].filter((k) => k.length > 1);

  const rankedProjects = [...profile.projects].sort(
    (a, b) => scoreTags([...b.tags, ...b.stack], keywords) - scoreTags([...a.tags, ...a.stack], keywords)
  );

  const selectedProjects = rankedProjects.slice(0, 2).map((p) => ({
    id: p.id,
    name: p.name,
    url: p.url,
    bullets: p.bullets.slice(0, 2).map((b) => ({ id: b.id, text: b.text })),
  }));

  const selectedExperience = profile.experience.slice(0, 2).map((e) => ({
    id: e.id,
    title: e.title,
    company: e.company,
    dates: `${e.start_date} - ${e.end_date}`,
    bullets: e.bullets.slice(0, 2).map((b) => ({ id: b.id, text: b.text })),
  }));

  const selectedEducation = profile.education.slice(0, 2).map((ed) => ({
    id: ed.id,
    institution: ed.institution,
    credential: ed.credential,
    dates: `${ed.start_date ?? ""} - ${ed.end_date}`.replace(/^\s*-\s*/, ""),
    bullets: ed.bullets.slice(0, 2).map((b) => ({ id: b.id, text: b.text })),
  }));

  const selectedAwards = profile.awards.map((a) => ({
    id: a.id,
    title: a.title,
    year: a.year,
  }));

  const allSkills = [
    ...profile.skills.languages.map((s) => s.name),
    ...(profile.skills.frameworks_and_testing ?? []).map((s) => s.name),
    ...profile.skills.tools_and_platforms.map((s) => s.name),
  ];

  const selectedItemIds = [
    "identity-degree",
    "metric-gpa",
    ...selectedProjects.flatMap((p) => [p.id, ...p.bullets.map((b) => b.id)]),
    ...selectedExperience.flatMap((e) => [e.id, ...e.bullets.map((b) => b.id)]),
    ...selectedEducation.flatMap((ed) => [ed.id, ...ed.bullets.map((b) => b.id)]),
    ...selectedAwards.map((a) => a.id),
    ...profile.skills.languages.map((s) => s.id),
    ...(profile.skills.frameworks_and_testing ?? []).map((s) => s.id),
    ...profile.skills.tools_and_platforms.map((s) => s.id),
  ];

  const summaryLine = `${profile.identity.degree_summary} (6.5 GPA) building full-stack web applications in TypeScript, Python, and PostgreSQL. ${profile.identity.availability}.`;

  return {
    summaryLine,
    selectedItemIds,
    projects: selectedProjects,
    experience: selectedExperience,
    education: selectedEducation,
    awards: selectedAwards,
    skills: allSkills,
    diffFromMaster: {
      orderedProjects: selectedProjects.map((p) => p.id),
      emphasizedTags: keywords.slice(0, 6),
    },
  };
}
