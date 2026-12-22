import { db } from "@/lib/db";
import { Prisma } from "@prisma/client";

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "job-opening";
}

export async function generateUniqueJobSlug(
  title: string,
  client: Prisma.TransactionClient = db
): Promise<string> {
  const baseSlug = slugify(title);
  let slug = baseSlug;
  let counter = 1;

  while (true) {
    const existing = await client.jobRequisition.findUnique({
      where: { slug },
      select: { id: true },
    });

    if (!existing) {
      return slug;
    }

    slug = `${baseSlug}-${counter++}`;
  }
}

export interface CreateRequisitionParams {
  organizationId: string;
  title: string;
  /** Optional caller-supplied slug; it is normalized with `slugify`. */
  slug?: string;
  rawUserPrompt: string;
  generatedSpec: Prisma.InputJsonValue;
  scoringRubric: Prisma.InputJsonValue;
  maxTurns?: number;
}

export function isSlugConflict(err: unknown): boolean {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== "P2002") return false;
  const target = err.meta?.target;
  return Array.isArray(target) ? target.includes("slug") : String(target ?? "").includes("slug");
}

/**
 * Inserts a job with a slug derived from the caller-supplied slug (normalized) or the title.
 * The availability check and the insert can still race with another request; callers should
 * retry on `isSlugConflict(err)` passing `slugSuffix`.
 */
export async function createJobRequisition(
  params: CreateRequisitionParams & { slugSuffix?: string },
  client: Prisma.TransactionClient = db
) {
  let base = slugify(params.slug?.trim() || params.title);
  if (params.slugSuffix) base = `${base.slice(0, 52)}-${params.slugSuffix}`;
  const slug = await generateUniqueJobSlug(base, client);

  return await client.jobRequisition.create({
    data: {
      organizationId: params.organizationId,
      title: params.title,
      slug,
      rawUserPrompt: params.rawUserPrompt,
      generatedSpec: params.generatedSpec,
      scoringRubric: params.scoringRubric,
      maxTurns: params.maxTurns ?? 8,
      isActive: true,
    },
  });
}

export async function getJobRequisitionBySlug(slug: string) {
  return await db.jobRequisition.findUnique({
    where: { slug },
    include: {
      organization: true,
    },
  });
}

export async function getJobRequisitionById(id: string) {
  return await db.jobRequisition.findUnique({
    where: { id },
    include: {
      organization: true,
    },
  });
}

export async function listJobRequisitions(organizationId: string) {
  return await db.jobRequisition.findMany({
    where: { organizationId },
    orderBy: { createdAt: "desc" },
    include: {
      _count: {
        select: { applications: true },
      },
    },
  });
}

export async function setJobActiveState(
  id: string,
  organizationId: string,
  isActive: boolean,
  client: Prisma.TransactionClient = db
) {
  return await client.jobRequisition.updateMany({
    where: { id, organizationId },
    data: { isActive },
  });
}

export async function deleteJobRequisition(id: string, organizationId: string) {
  return await db.jobRequisition.deleteMany({
    where: { id, organizationId },
  });
}
