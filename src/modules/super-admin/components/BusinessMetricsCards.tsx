import { Target } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatIdr } from "@/lib/billing/plans";
import { AI_RECOMMENDED_MIN_SCORE, BUSINESS_TARGETS } from "@/lib/business-targets";
import type { BusinessMetrics } from "../types";

interface MetricProps {
  label: string;
  value: string;
  target: string;
  /** null = not enough data to judge, or no numeric target (see `hasData`). */
  onTarget: boolean | null;
  /** For a metric without a numeric target: whether a value exists yet. */
  hasData?: boolean;
  detail: string;
}

function Metric({ label, value, target, onTarget, hasData, detail }: MetricProps) {
  const status =
    onTarget === null
      ? hasData
        ? { text: "Dipantau", className: "bg-sky-500/10 text-sky-700 dark:text-sky-300" }
        : { text: "Belum ada data", className: "bg-muted text-muted-foreground" }
      : onTarget
      ? { text: "Sesuai target", className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" }
      : { text: "Di bawah target", className: "bg-amber-500/10 text-amber-700 dark:text-amber-300" };
  return (
    <div className="rounded-xl border p-4 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{label}</span>
        <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${status.className}`}>{status.text}</span>
      </div>
      <div className="text-2xl font-extrabold tracking-tight">{value}</div>
      <p className="text-[11px] text-muted-foreground">Target: {target}</p>
      <p className="text-[11px] text-muted-foreground">{detail}</p>
    </div>
  );
}

const pct = (rate: number) => `${Math.round(rate * 100)}%`;

export function BusinessMetricsCards({ metrics }: { metrics: BusinessMetrics }) {
  const t = BUSINESS_TARGETS;
  return (
    <Card className="border border-border/80 shadow-xs">
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <Target className="w-4 h-4 text-primary" />
          Key Metrics Model Bisnis
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          Indikator keberhasilan dari Lean Canvas dan perhitungan BEP, dihitung dari data platform.
        </p>
      </CardHeader>
      <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <Metric
          label="Pelanggan bulan ini"
          value={`${metrics.customersPaidThisMonth} / ${t.breakEvenCustomersPerMonth}`}
          target={`${t.breakEvenCustomersPerMonth} pelanggan berbayar per bulan (BEP)`}
          onTarget={metrics.customersPaidThisMonth >= t.breakEvenCustomersPerMonth}
          detail="Organisasi dengan pembayaran lunas sejak tanggal 1."
        />
        <Metric
          label="Blended ARPU"
          value={metrics.blendedArpuThisMonthIdr === null ? "—" : formatIdr(metrics.blendedArpuThisMonthIdr)}
          target={`${formatIdr(t.blendedArpuIdr)} per pelanggan`}
          onTarget={metrics.blendedArpuThisMonthIdr === null ? null : metrics.blendedArpuThisMonthIdr >= t.blendedArpuIdr}
          detail="Pendapatan bulan ini dibagi pelanggan yang membayar."
        />
        <Metric
          label="Completion rate"
          value={metrics.completionRate === null ? "—" : pct(metrics.completionRate)}
          target={`> ${pct(t.minCompletionRate)} wawancara selesai`}
          onTarget={metrics.completionRate === null ? null : metrics.completionRate > t.minCompletionRate}
          detail={`${metrics.interviewsCompleted} dari ${metrics.interviewsStarted} wawancara AI sampai giliran terakhir.`}
        />
        <Metric
          label="Biaya AI / kandidat"
          value={metrics.aiCostPerCandidateIdr === null ? "—" : formatIdr(metrics.aiCostPerCandidateIdr)}
          target={`≤ ${formatIdr(t.maxAiCostPerCandidateIdr)} per kandidat`}
          onTarget={
            metrics.aiCostPerCandidateIdr === null ? null : metrics.aiCostPerCandidateIdr <= t.maxAiCostPerCandidateIdr
          }
          detail="Token wawancara + evaluasi dibagi wawancara yang dimulai (estimasi)."
        />
        <Metric
          label="Shortlist acceptance"
          value={metrics.shortlistAcceptanceRate === null ? "—" : pct(metrics.shortlistAcceptanceRate)}
          target="Naik dari waktu ke waktu"
          onTarget={null}
          hasData={metrics.shortlistAcceptanceRate !== null}
          detail={`Keputusan tim yang sejalan dengan rekomendasi AI (skor ≥ ${AI_RECOMMENDED_MIN_SCORE}), dari ${metrics.decisionsCount} keputusan.`}
        />
      </CardContent>
    </Card>
  );
}
