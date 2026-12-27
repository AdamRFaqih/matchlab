import {
  saveEvaluationRecord,
  getJobWithLeaderboard,
  getCandidateForEvaluation,
  updateCandidateApplicationStatus,
} from "./repository";
import { evaluateTranscriptWithAi } from "@/lib/ai/evaluator";
import {
  CandidateEvaluationSchema,
  type CandidateEvaluation,
} from "@/lib/ai/schemas";
import { normalizeTraitBreakdown, parseJobRubric } from "@/lib/ai/rubric";
import type { ChatMessageItem } from "@/lib/ai/interviewer";
import type { ApplicationStatus } from "@prisma/client";
import type {
  EvaluateResult,
  JobLeaderboardData,
  LeaderboardCandidate,
  UpdateStatusResult,
} from "./types";
import type { ChatMessage } from "@/modules/screening/types";

function parseChatMessages(raw: unknown): ChatMessage[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item, idx) => ({
    id: typeof item.id === "string" ? item.id : `msg-${idx}`,
    role: item.role === "user" ? ("user" as const) : ("assistant" as const),
    content: typeof item.content === "string" ? item.content : "",
    timestamp: typeof item.timestamp === "string" ? item.timestamp : new Date().toISOString(),
  }));
}

export async function evaluateCandidateTranscript(
  applicationId: string
): Promise<EvaluateResult> {
  const candidateRecord = await getCandidateForEvaluation(applicationId);

  if (!candidateRecord) {
    return { success: false, error: "Kandidat tidak ditemukan." };
  }

  const { job, session, candidateProfile } = candidateRecord;
  if (!session) {
    return { success: false, error: "Sesi wawancara kandidat belum dimulai." };
  }

  const rubric = parseJobRubric(job);
  const messages = parseChatMessages(session.messages);

  const messagesForAi: ChatMessageItem[] = messages.map((m) => ({
    role: m.role,
    content: m.content,
    timestamp: m.timestamp,
  }));

  try {
    const generatedEvaluation = await evaluateTranscriptWithAi({
      jobTitle: job.title,
      rubric,
      candidateName: candidateProfile.user.name,
      cvSummary: candidateProfile.cvSummaryText,
      messages: messagesForAi,
      cultureDescription: job.organization.cultureDescription ?? undefined,
    });

    const parsedEvaluation = CandidateEvaluationSchema.parse(generatedEvaluation.evaluation);

    await saveEvaluationRecord(
      applicationId,
      parsedEvaluation,
      generatedEvaluation.usage.totalTokens
    );

    return {
      success: true,
      evaluation: parsedEvaluation,
    };
  } catch (err) {
    console.error("Evaluation failed:", err);
    return {
      success: false,
      error: err instanceof Error ? err.message : "Evaluasi AI gagal dieksekusi.",
    };
  }
}

/**
 * Evaluated candidates first by match score (highest first), then everyone not yet
 * evaluated by most recent application. Done in memory because ordering by the
 * optional `evaluation` relation in Postgres puts missing scores first on DESC.
 */
function rankCandidates(candidates: LeaderboardCandidate[]): LeaderboardCandidate[] {
  return [...candidates].sort((a, b) => {
    const scoreA = a.evaluation?.matchScore;
    const scoreB = b.evaluation?.matchScore;
    if (scoreA != null && scoreB != null && scoreA !== scoreB) return scoreB - scoreA;
    if (scoreA != null && scoreB == null) return -1;
    if (scoreA == null && scoreB != null) return 1;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

export async function getJobLeaderboardData(
  jobId: string,
  allowedOrgId?: string
): Promise<JobLeaderboardData | null> {
  const job = await getJobWithLeaderboard(jobId);
  if (!job) return null;

  if (allowedOrgId && job.organizationId !== allowedOrgId) {
    return null; // Strict tenant isolation: cannot see another org's job leaderboard
  }

  const rubric = parseJobRubric(job);

  const candidates: LeaderboardCandidate[] = job.applications.map((c) => {
    let evaluation: CandidateEvaluation | null = null;

    if (c.evaluation) {
      evaluation = {
        domainScore: c.evaluation.domainScore,
        implicitBehaviorScore: c.evaluation.implicitBehaviorScore,
        matchScore: c.evaluation.matchScore,
        executiveSummary: c.evaluation.executiveSummary,
        traitBreakdown: normalizeTraitBreakdown(c.evaluation.traitBreakdown, rubric),
        greenFlags: c.evaluation.greenFlags,
        redFlags: c.evaluation.redFlags,
        finalInterviewProbes: c.evaluation.finalInterviewProbes,
      };
    }

    return {
      id: c.id,
      fullName: c.candidateProfile.user.name,
      email: c.candidateProfile.user.email,
      cvSummaryText: c.candidateProfile.cvSummaryText,
      portfolioUrl: c.candidateProfile.portfolioUrl,
      status: c.status,
      createdAt: c.createdAt,
      turnCount: c.session?.turnCount ?? 0,
      messages: parseChatMessages(c.session?.messages),
      evaluation,
    };
  });

  return {
    id: job.id,
    title: job.title,
    slug: job.slug,
    rawUserPrompt: job.rawUserPrompt,
    maxTurns: job.maxTurns,
    organization: {
      name: job.organization.name,
      slug: job.organization.slug,
    },
    scoringRubric: rubric,
    candidates: rankCandidates(candidates),
  };
}

export async function updateCandidateStatus(
  applicationId: string,
  status: ApplicationStatus
): Promise<UpdateStatusResult> {
  try {
    const updated = await updateCandidateApplicationStatus(applicationId, status);
    return { success: true, status: updated.status };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal memperbarui status kandidat.",
    };
  }
}
