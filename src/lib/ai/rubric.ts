import { z } from "zod";
import {
  ScoringRubricSchema,
  type CandidateEvaluation,
  type ScoringRubric,
} from "./schemas";

/**
 * Rubric shape written by the original seed (before the Flow A schema existed).
 * Production databases seeded before the migration still hold rows like this,
 * so every read path goes through `parseScoringRubric` instead of
 * `ScoringRubricSchema.parse`, which would throw on them.
 */
const LegacyTraitSchema = z.object({
  name: z.string(),
  description: z.string().optional().default(""),
  weight: z.number().optional(),
});

const LegacyScoringRubricSchema = z.object({
  domainWeight: z.number(),
  implicitWeight: z.number(),
  domainTraits: z.array(LegacyTraitSchema),
  implicitTraits: z.array(LegacyTraitSchema),
  probeScenarios: z.array(z.string()).optional().default([]),
});

export class InvalidRubricError extends Error {
  constructor(message = "Rubrik penilaian lowongan ini tidak valid.") {
    super(message);
    this.name = "InvalidRubricError";
  }
}

/** Pads a criteria list to the schema minimum (2) so legacy rubrics with a single trait still parse. */
function padToMinimum<T>(items: T[], make: (index: number) => T): T[] {
  const out = [...items];
  while (out.length < 2) out.push(make(out.length));
  return out.slice(0, 4);
}

function convertLegacyRubric(
  legacy: z.infer<typeof LegacyScoringRubricSchema>,
  fallbackRoleSummary: string
): ScoringRubric {
  const scenarios = legacy.probeScenarios;
  const domainCount = legacy.domainTraits.length;

  const domainCriteria = padToMinimum(
    legacy.domainTraits.map((trait, i) => ({
      topic: trait.name,
      expectedDepth: trait.description || `Pemahaman praktis yang mendalam tentang ${trait.name}.`,
      probeQuestion:
        scenarios[i] ??
        `Ceritakan situasi nyata ketika kamu harus menerapkan ${trait.name}. Apa keputusanmu dan mengapa?`,
    })),
    (i) => ({
      topic: `Kompetensi Teknis ${i + 1}`,
      expectedDepth: "Menjelaskan pendekatan teknis secara runtut dengan alasan yang jelas.",
      probeQuestion: "Ceritakan masalah teknis tersulit yang pernah kamu selesaikan dan bagaimana caranya.",
    })
  );

  const implicitCriteria = padToMinimum(
    legacy.implicitTraits.map((trait, i) => ({
      traitName: trait.name,
      positiveIndicators: trait.description ? [trait.description] : [],
      redFlagIndicators: [],
      situationalDilemma:
        scenarios[domainCount + i] ??
        `Ceritakan pengalaman ketika aspek "${trait.name}" kamu benar-benar diuji. Apa yang kamu lakukan?`,
    })),
    (i) => ({
      traitName: `Kebiasaan Kerja ${i + 1}`,
      positiveIndicators: [],
      redFlagIndicators: [],
      situationalDilemma: "Ceritakan saat kamu harus memilih antara kualitas pekerjaan dan tenggat waktu.",
    })
  );

  const domainWeight = Math.min(90, Math.max(10, legacy.domainWeight));

  return {
    roleSummary: fallbackRoleSummary,
    domainWeight,
    implicitWeight: 100 - domainWeight,
    domainCriteria,
    implicitCriteria,
  };
}

/**
 * Parses a stored `JobRequisition.scoringRubric`, accepting both the current Flow A
 * schema and the legacy seed shape (`domainTraits` / `implicitTraits` / `probeScenarios`).
 *
 * @param fallbackRoleSummary used when the stored rubric has no `roleSummary` (legacy rows).
 * @throws InvalidRubricError when the value matches neither shape.
 */
export function parseScoringRubric(raw: unknown, fallbackRoleSummary = ""): ScoringRubric {
  const current = ScoringRubricSchema.safeParse(raw);
  if (current.success) return current.data;

  const legacy = LegacyScoringRubricSchema.safeParse(raw);
  if (legacy.success) return convertLegacyRubric(legacy.data, fallbackRoleSummary);

  throw new InvalidRubricError();
}

type TraitBreakdownItem = CandidateEvaluation["traitBreakdown"][number];

const CurrentTraitSchema = z.object({
  criterion: z.string(),
  category: z.enum(["DOMAIN", "IMPLICIT"]),
  score: z.number(),
  evidenceQuote: z.string().optional().default(""),
  analysis: z.string().optional().default(""),
});

const LegacyTraitBreakdownSchema = z.object({
  traitName: z.string(),
  score: z.number(),
  reasoning: z.string().optional().default(""),
});

/**
 * Normalizes a stored `Evaluation.traitBreakdown` JSON value to the current shape.
 * Legacy rows use `{ traitName, score (0-100), reasoning }`; their category is inferred
 * from the rubric's domain topics and the score is rescaled to 1–5. Unknown items are dropped.
 */
export function normalizeTraitBreakdown(
  raw: unknown,
  rubric?: Pick<ScoringRubric, "domainCriteria">
): TraitBreakdownItem[] {
  if (!Array.isArray(raw)) return [];
  const domainTopics = new Set(
    (rubric?.domainCriteria ?? []).map((c) => c.topic.trim().toLowerCase())
  );

  const out: TraitBreakdownItem[] = [];
  for (const item of raw) {
    const current = CurrentTraitSchema.safeParse(item);
    if (current.success) {
      out.push({ ...current.data, score: Math.min(5, Math.max(1, current.data.score)) });
      continue;
    }
    const legacy = LegacyTraitBreakdownSchema.safeParse(item);
    if (legacy.success) {
      const { traitName, score, reasoning } = legacy.data;
      out.push({
        criterion: traitName,
        category: domainTopics.has(traitName.trim().toLowerCase()) ? "DOMAIN" : "IMPLICIT",
        score: Math.min(5, Math.max(1, Math.round(score > 5 ? score / 20 : score))),
        evidenceQuote: "",
        analysis: reasoning,
      });
    }
  }
  return out;
}

/** Convenience wrapper for a `JobRequisition` row: falls back to the job's spec summary or raw prompt. */
export function parseJobRubric(job: {
  scoringRubric: unknown;
  generatedSpec?: unknown;
  rawUserPrompt?: string | null;
}): ScoringRubric {
  const spec = job.generatedSpec as { roleSummary?: unknown } | null | undefined;
  const fallback =
    typeof spec?.roleSummary === "string" && spec.roleSummary.trim()
      ? spec.roleSummary
      : job.rawUserPrompt ?? "";
  return parseScoringRubric(job.scoringRubric, fallback);
}
