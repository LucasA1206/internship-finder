import { describe, expect, it } from "vitest";
import { loadMasterProfile } from "@/lib/profile";
import { selectTailoredResume } from "@/lib/resume/tailor";

describe("selectTailoredResume", () => {
  const profile = loadMasterProfile();

  it("prioritizes matching stack projects and cites valid master-profile IDs", () => {
    const pythonCo = selectTailoredResume(profile, {
      name: "QuantPy",
      industry: "Fintech",
      techStack: ["Python", "FastAPI", "Docker"],
      productSummary: "Automated trading workflows",
    });

    expect(pythonCo.projects[0].id).toBe("proj-automated-trader");
    expect(pythonCo.selectedItemIds).toContain("proj-automated-trader");
    expect(pythonCo.diffFromMaster.orderedProjects.length).toBe(2);
  });
});
