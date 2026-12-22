import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

export const TALENT_POOL_PAGE_SIZE = 20;

export interface TalentPoolFilters {
  /** Free-text search over name, CV summary and skills. */
  q?: string;
  /** Exact skill tag (case-insensitive). */
  skill?: string;
  page?: number;
}

export interface TalentPoolCandidate {
  id: string;
  name: string;
  email: string;
  cvSummaryText: string;
  portfolioUrl: string | null;
  skills: string[];
  updatedAt: Date;
  /** Applications this candidate already submitted to the viewing organization's jobs. */
  applicationsToOrg: { jobTitle: string; status: string }[];
}

export interface TalentPoolResult {
  candidates: TalentPoolCandidate[];
  total: number;
  page: number;
  totalPages: number;
  topSkills: string[];
}

/**
 * Candidates opt in on the promise that only *verified* organizations can see their profile
 * (see CandidateProfileForm), so access is limited to verified, non-suspended orgs.
 */
export async function canAccessTalentPool(organizationId: string): Promise<boolean> {
  const org = await db.organization.findUnique({
    where: { id: organizationId },
    select: { isVerified: true, isSuspended: true },
  });
  return !!org && org.isVerified && !org.isSuspended;
}

/**
 * Searches candidate profiles that opted into the Talent Pool (`isOpenToPool = true`).
 *
 * Privacy: only profile data the candidate chose to share is returned. Evaluations and
 * transcripts from other organizations are never exposed; the viewing organization only sees
 * applications made to its own jobs.
 */
export async function searchTalentPool(
  organizationId: string,
  filters: TalentPoolFilters
): Promise<TalentPoolResult | null> {
  if (!(await canAccessTalentPool(organizationId))) return null;

  const q = filters.q?.trim().slice(0, 100);
  const skill = filters.skill?.trim().slice(0, 50);
  const page = filters.page && filters.page > 0 ? Math.floor(filters.page) : 1;

  const and: Prisma.CandidateProfileWhereInput[] = [
    { isOpenToPool: true },
    { user: { isActive: true, systemRole: "JOB_SEEKER" } },
  ];
  if (q) {
    and.push({
      OR: [
        { user: { name: { contains: q, mode: "insensitive" } } },
        { cvSummaryText: { contains: q, mode: "insensitive" } },
        { skills: { has: q } },
      ],
    });
  }
  if (skill) {
    // Skills are free-text tags; match the common capitalizations.
    const variants = Array.from(
      new Set([skill, skill.toLowerCase(), skill.toUpperCase(), capitalize(skill)])
    );
    and.push({ skills: { hasSome: variants } });
  }
  const where: Prisma.CandidateProfileWhereInput = { AND: and };

  const [total, profiles, skillRows] = await Promise.all([
    db.candidateProfile.count({ where }),
    db.candidateProfile.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      skip: (page - 1) * TALENT_POOL_PAGE_SIZE,
      take: TALENT_POOL_PAGE_SIZE,
      select: {
        id: true,
        cvSummaryText: true,
        portfolioUrl: true,
        skills: true,
        updatedAt: true,
        user: { select: { name: true, email: true } },
        applications: {
          where: { job: { organizationId } },
          select: { status: true, job: { select: { title: true } } },
        },
      },
    }),
    db.$queryRaw<{ skill: string; n: bigint }[]>`
      SELECT s AS skill, COUNT(*) AS n
      FROM "CandidateProfile" cp
      JOIN "User" u ON u.id = cp."userId"
      CROSS JOIN LATERAL unnest(cp.skills) AS s
      WHERE cp."isOpenToPool" = true AND u."isActive" = true AND u."systemRole" = 'JOB_SEEKER'
      GROUP BY s
      ORDER BY n DESC, s ASC
      LIMIT 15
    `,
  ]);

  return {
    candidates: profiles.map((p) => ({
      id: p.id,
      name: p.user.name,
      email: p.user.email,
      cvSummaryText: p.cvSummaryText,
      portfolioUrl: p.portfolioUrl,
      skills: p.skills,
      updatedAt: p.updatedAt,
      applicationsToOrg: p.applications.map((a) => ({ jobTitle: a.job.title, status: a.status })),
    })),
    total,
    page,
    totalPages: Math.max(1, Math.ceil(total / TALENT_POOL_PAGE_SIZE)),
    topSkills: skillRows.map((r) => r.skill),
  };
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}
