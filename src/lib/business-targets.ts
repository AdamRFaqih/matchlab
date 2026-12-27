/**
 * Targets from the business model (Lean Canvas "Key Metrics" and the break-even calculation).
 * Shown next to the live values on the Super Admin dashboard.
 */
export const BUSINESS_TARGETS = {
  /** Paying customers per month needed to cover fixed costs (Rp3.000.000 / Rp300.000 margin). */
  breakEvenCustomersPerMonth: 10,
  /** Share of started AI interviews that reach the last turn. */
  minCompletionRate: 0.85,
  /** Maximum LLM cost per screened candidate, in IDR. */
  maxAiCostPerCandidateIdr: 300,
  /** Blended average revenue per paying customer, in IDR. */
  blendedArpuIdr: 350_000,
} as const;

/** matchScore at or above which the AI counts a candidate as recommended for the shortlist. */
export const AI_RECOMMENDED_MIN_SCORE = 60;
