import { db } from "@/lib/db";
import type { JobBoardData, PublicJobItem } from "./types";

export async function getPublicJobBoardData(): Promise<JobBoardData> {
  const [jobsRaw, companiesRaw] = await Promise.all([
    db.jobRequisition.findMany({
      where: {
        isActive: true,
        // The board advertises listings from verified organizations only (see PRD Flow E).
        organization: {
          isSuspended: false,
          isVerified: true,
        },
      },
      include: {
        organization: {
          select: {
            id: true,
            name: true,
            slug: true,
            cultureDescription: true,
            isVerified: true,
          },
        },
        _count: {
          select: {
            applications: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    db.organization.findMany({
      where: {
        isSuspended: false,
        isVerified: true,
        jobs: {
          some: {
            isActive: true,
          },
        },
      },
      select: {
        id: true,
        name: true,
        slug: true,
      },
      orderBy: { name: "asc" },
    }),
  ]);

  const jobs: PublicJobItem[] = jobsRaw.map((j) => {
    const spec = j.generatedSpec as {
      roleSummary?: string;
      requiredSkills?: string[];
    };
    // Older jobs created from the dashboard have no requiredSkills in their spec; fall back
    // to the rubric's domain topics.
    const rubric = j.scoringRubric as { domainCriteria?: { topic?: unknown }[] } | null;
    const rubricTopics = Array.isArray(rubric?.domainCriteria)
      ? rubric.domainCriteria
          .map((c) => (typeof c?.topic === "string" ? c.topic : ""))
          .filter(Boolean)
      : [];

    return {
      id: j.id,
      title: j.title,
      slug: j.slug,
      roleSummary:
        spec?.roleSummary ||
        "Mencari talenta berpotensi tinggi dengan keahlian teknis relevan dan dedikasi tim kuat.",
      requiredSkills:
        Array.isArray(spec?.requiredSkills) && spec.requiredSkills.length > 0
          ? spec.requiredSkills
          : rubricTopics,
      maxTurns: j.maxTurns,
      createdAt: j.createdAt,
      organization: j.organization,
      applicantCount: j._count.applications,
    };
  });

  return {
    jobs,
    companies: companiesRaw,
  };
}
