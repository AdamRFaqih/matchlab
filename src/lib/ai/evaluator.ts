import { generateObject } from "ai";
import { getAiModel } from "./models";
import {
  CandidateEvaluationSchema,
  type CandidateEvaluation,
  type ScoringRubric,
} from "./schemas";
import type { ChatMessageItem } from "./interviewer";
import { normalizeAiUsage, type AiUsage } from "./usage";

const EVALUATOR_SYSTEM_PROMPT = `
Anda adalah MatchLab AI Talent Judge & Evaluator profesional.
Tugas Anda: Menganalisis transkrip wawancara 8-turn antara kandidat dan AI Interviewer secara objektif berdasarkan ScoringRubric yang telah ditetapkan.

PANDUAN EVALUASI:
1. domainScore (0-100): Skor kompetensi teknis berdasarkan pemahaman riil, kedalaman jawaban skenario, dan minimnya jawaban template generik.
2. implicitBehaviorScore (0-100): Skor kebiasaan kerja, kepemilikan tanggung jawab (ownership), komitmen di bawah tekanan (misal minggu ujian), dan komunikasi tim.
3. matchScore (0-100): Nilai komposit berbobot yang dihitung:
   matchScore = Math.round((domainScore * domainWeight + implicitBehaviorScore * implicitWeight) / 100)
4. executiveSummary: Ringkasan vonis eksekutif 3 kalimat berbahasa Indonesia untuk Lab Lead / HR. Tuliskan rekomendasi tegas (Layak / Perlu Diverifikasi / Tidak Direkomendasikan).
5. traitBreakdown: Evaluasi tiap kriteria dalam rubrik dengan skor (1-5), bukti kutipan langsung (evidenceQuote) dari transkrip jawaban kandidat, dan analisis singkat.
6. greenFlags: Daftar keunggulan otentik dan perilaku positif yang terbukti dari jawaban kandidat.
7. redFlags: Daftar kebiasaan meragukan, jawaban mengambang, indikasi copy-paste, atau potensi masalah komitmen.
8. finalInterviewProbes (maksimal 3): Pertanyaan lanjutan yang direkomendasikan untuk ditanyakan oleh pewawancara manusia di tahap final.
`;

export interface EvaluateTranscriptParams {
  jobTitle: string;
  rubric: ScoringRubric;
  candidateName: string;
  cvSummary: string;
  messages: ChatMessageItem[];
  cultureDescription?: string;
}

export interface EvaluateTranscriptResult {
  evaluation: CandidateEvaluation;
  usage: AiUsage;
}

/**
 * Thrown when the AI evaluator cannot produce a real evaluation (no model configured,
 * provider failure, schema mismatch). Callers must NOT persist anything in that case:
 * the application stays in COMPLETED_SCREENING so it can be retried.
 */
export class EvaluationUnavailableError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "EvaluationUnavailableError";
  }
}

export async function evaluateTranscriptWithAi(
  params: EvaluateTranscriptParams
): Promise<EvaluateTranscriptResult> {
  const model = getAiModel("AI_MODEL_EVALUATOR", "gemini-2.5-pro");

  if (!model) {
    throw new EvaluationUnavailableError(
      "AI evaluator belum dikonfigurasi (API key tidak ditemukan). Evaluasi tidak dijalankan."
    );
  }

  const { jobTitle, rubric, candidateName, cvSummary, messages, cultureDescription } = params;

  const formattedTranscript = messages
    .map((m, idx) => `[Turn ${Math.floor(idx / 2) + 1}] ${m.role === "assistant" ? "AI Interviewer" : candidateName}: ${m.content}`)
    .join("\n\n");

  const cultureSection = cultureDescription?.trim()
    ? `\nNILAI & BUDAYA PERUSAHAAN (Culture DNA):\n"""\n${cultureDescription.trim()}\n"""\n`
    : "";

  const prompt = `
Berikut adalah data posisi, rubrik evaluasi, dan transkrip wawancara lengkap:

POSISI: ${jobTitle}
RINGKASAN CV KANDIDAT: ${cvSummary}
${cultureSection}
SCORING RUBRIC:
- Bobot Teknis: ${rubric.domainWeight}%
- Bobot Karakter/Implicit: ${rubric.implicitWeight}%
- Kriteria Teknis:
${rubric.domainCriteria.map((d, i) => `  ${i + 1}. ${d.topic} (Ekspektasi: ${d.expectedDepth})`).join("\n")}
- Kriteria Implicit:
${rubric.implicitCriteria.map((im, i) => `  ${i + 1}. ${im.traitName} (Dilema: ${im.situationalDilemma})`).join("\n")}

TRANSKRIP WAWANCARA LENGKAP:
"""
${formattedTranscript}
"""

Lakukan analisis mendalam terhadap transkrip di atas dan hasilkan objek CandidateEvaluation yang objektif, kritis, dan valid sesuai skema.
`;

  try {
    const result = await generateObject({
      model,
      schema: CandidateEvaluationSchema,
      system: EVALUATOR_SYSTEM_PROMPT,
      prompt,
    });

    const evalObj = result.object;
    // Enforce computed matchScore integrity
    evalObj.matchScore = Math.round(
      (evalObj.domainScore * rubric.domainWeight +
        evalObj.implicitBehaviorScore * rubric.implicitWeight) /
        100
    );

    return {
      evaluation: evalObj,
      usage: normalizeAiUsage(result.usage),
    };
  } catch (err) {
    console.error("AI Evaluator call failed:", err);
    throw new EvaluationUnavailableError(
      "Evaluasi AI gagal dijalankan. Silakan coba lagi beberapa saat lagi.",
      { cause: err }
    );
  }
}
