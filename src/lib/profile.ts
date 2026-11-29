import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

const TaggedItemSchema = z.object({
  id: z.string(),
  text: z.string(),
  tags: z.array(z.string()),
});

export const MasterProfileSchema = z.object({
  version: z.string(),
  last_updated: z.string(),
  identity: z.object({
    name: z.string(),
    phone: z.string(),
    email: z.string().email(),
    github: z.string().url(),
    linkedin: z.string().url().optional(),
    portfolio: z.string().url().optional(),
    location: z.string(),
    degree_summary: z.string(),
    work_rights: z.string(),
    availability: z.string(),
  }),
  metrics: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      value: z.string(),
      context: z.string(),
      tags: z.array(z.string()),
    })
  ),
  experience: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      company: z.string(),
      start_date: z.string(),
      end_date: z.string(),
      tags: z.array(z.string()),
      bullets: z.array(TaggedItemSchema),
    })
  ),
  projects: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      url: z.string().nullable(),
      summary: z.string(),
      stack: z.array(z.string()),
      tags: z.array(z.string()),
      bullets: z.array(TaggedItemSchema),
    })
  ),
  education: z.array(
    z.object({
      id: z.string(),
      institution: z.string(),
      credential: z.string(),
      start_date: z.string().nullable(),
      end_date: z.string(),
      gpa: z.string().optional(),
      tags: z.array(z.string()),
      bullets: z.array(TaggedItemSchema),
    })
  ),
  awards: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      year: z.string(),
      description: z.string(),
      tags: z.array(z.string()),
    })
  ),
  skills: z.object({
    languages: z.array(
      z.object({ id: z.string(), name: z.string(), tags: z.array(z.string()) })
    ),
    frameworks_and_testing: z
      .array(z.object({ id: z.string(), name: z.string(), tags: z.array(z.string()) }))
      .optional(),
    tools_and_platforms: z.array(
      z.object({ id: z.string(), name: z.string(), tags: z.array(z.string()) })
    ),
    transferable: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        detail: z.string(),
        tags: z.array(z.string()),
      })
    ),
  }),
});

export type MasterProfile = z.infer<typeof MasterProfileSchema>;

let cachedProfile: MasterProfile | null = null;

export function loadMasterProfile(): MasterProfile {
  if (cachedProfile) return cachedProfile;

  const envJson = process.env.MASTER_PROFILE_JSON;
  const filePath = path.join(process.cwd(), "data", "master-profile.json");
  let rawJson: unknown = null;

  if (envJson && envJson.trim().length > 0) {
    try {
      rawJson = JSON.parse(envJson);
    } catch {
      if (!fs.existsSync(filePath)) {
        throw new Error("MASTER_PROFILE_JSON is invalid JSON and data/master-profile.json was not found.");
      }
    }
  }

  if (rawJson === null) {
    if (!fs.existsSync(filePath)) {
      throw new Error(
        "Master profile not found. Set MASTER_PROFILE_JSON or provide data/master-profile.json."
      );
    }
    rawJson = JSON.parse(fs.readFileSync(filePath, "utf8"));
  }

  const parsed = MasterProfileSchema.parse(rawJson);
  cachedProfile = parsed;
  return parsed;
}

export function clearMasterProfileCache(): void {
  cachedProfile = null;
}

export function buildFactIndex(profile: MasterProfile): Map<string, string> {
  const map = new Map<string, string>();
  map.set("identity-name", profile.identity.name);
  map.set("identity-degree", profile.identity.degree_summary);
  map.set("identity-availability", profile.identity.availability);
  map.set("identity-work-rights", profile.identity.work_rights);

  for (const m of profile.metrics) {
    map.set(m.id, `${m.label}: ${m.value} (${m.context})`);
  }
  for (const exp of profile.experience) {
    map.set(exp.id, `${exp.title} at ${exp.company} (${exp.start_date} - ${exp.end_date})`);
    for (const b of exp.bullets) map.set(b.id, b.text);
  }
  for (const proj of profile.projects) {
    map.set(proj.id, `${proj.name}: ${proj.summary}`);
    for (const b of proj.bullets) map.set(b.id, b.text);
  }
  for (const edu of profile.education) {
    map.set(edu.id, `${edu.credential} at ${edu.institution}`);
    for (const b of edu.bullets) map.set(b.id, b.text);
  }
  for (const award of profile.awards) {
    map.set(award.id, `${award.title} (${award.year}): ${award.description}`);
  }
  for (const s of profile.skills.languages) map.set(s.id, s.name);
  for (const s of profile.skills.frameworks_and_testing ?? []) map.set(s.id, s.name);
  for (const s of profile.skills.tools_and_platforms) map.set(s.id, s.name);
  for (const s of profile.skills.transferable) map.set(s.id, `${s.name}: ${s.detail}`);

  return map;
}
