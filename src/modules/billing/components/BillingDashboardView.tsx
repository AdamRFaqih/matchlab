"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CreditCard,
  Check,
  Loader2,
  AlertCircle,
  ExternalLink,
  ShieldAlert,
  ArrowRight,
  Clock,
  CheckCircle2,
  XCircle,
  PackagePlus,
  BellRing,
  X,
} from "lucide-react";
import type { PlanTier, InvoiceStatus } from "@prisma/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PLANS, PLAN_ORDER, TOPUP, formatIdr } from "@/lib/billing/plans";
import type { QuotaSummary } from "@/lib/billing/quota";
import { checkoutPlanAction, checkoutTopUpAction, trackFakeDoorAction } from "../actions";
import { FAKE_DOOR_LABELS, type FakeDoorId } from "../fakedoor";
import { formatDate, formatDateTime } from "@/lib/format-date";

interface InvoiceItem {
  id: string;
  orderId: string;
  plan: PlanTier;
  description: string;
  amount: number;
  status: InvoiceStatus;
  snapRedirectUrl: string | null;
  paidAt: Date | null;
  createdAt: Date;
}

interface BillingDashboardViewProps {
  organizationName: string;
  quota: QuotaSummary;
  invoices: InvoiceItem[];
  midtransReady: boolean;
  /** Fake-door test: buttons stay clickable, a click is logged and explained (no payment). */
  fakeDoor?: boolean;
  highlightTier?: string;
  orderStatusResult?: InvoiceStatus | null;
  /** When set, checkout opens the embedded Midtrans Snap popup instead of redirecting. */
  snapConfig?: { clientKey: string; scriptUrl: string } | null;
}

interface SnapCallbacks {
  onSuccess?: (result: unknown) => void;
  onPending?: (result: unknown) => void;
  onError?: (result: unknown) => void;
  onClose?: () => void;
}

declare global {
  interface Window {
    snap?: { pay: (token: string, callbacks?: SnapCallbacks) => void };
  }
}

const SNAP_SCRIPT_ID = "midtrans-snap-js";

function loadSnapScript(scriptUrl: string, clientKey: string): Promise<void> {
  if (window.snap) return Promise.resolve();
  return new Promise((resolve, reject) => {
    let script = document.getElementById(SNAP_SCRIPT_ID) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement("script");
      script.id = SNAP_SCRIPT_ID;
      script.src = scriptUrl;
      script.async = true;
      script.setAttribute("data-client-key", clientKey);
      document.body.appendChild(script);
    }
    script.addEventListener("load", () => (window.snap ? resolve() : reject(new Error("snap.js"))));
    script.addEventListener("error", () => reject(new Error("snap.js")));
  });
}

export function BillingDashboardView({
  organizationName,
  quota,
  invoices,
  midtransReady,
  fakeDoor = false,
  highlightTier,
  orderStatusResult,
  snapConfig,
}: BillingDashboardViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fakeDoorOpen, setFakeDoorOpen] = useState<FakeDoorId | null>(null);
  const [fakeDoorNotified, setFakeDoorNotified] = useState(false);
  const canBuy = midtransReady || fakeDoor;

  // Preload snap.js so the popup opens instantly on click.
  useEffect(() => {
    if (snapConfig) loadSnapScript(snapConfig.scriptUrl, snapConfig.clientKey).catch(() => {});
  }, [snapConfig]);

  const openSnapPopup = useCallback(
    async (snapToken: string, orderId: string): Promise<boolean> => {
      if (!snapConfig) return false;
      try {
        await loadSnapScript(snapConfig.scriptUrl, snapConfig.clientKey);
      } catch {
        return false;
      }
      const showResult = () =>
        router.push(`/dashboard/billing?order_id=${encodeURIComponent(orderId)}`);
      window.snap!.pay(snapToken, {
        onSuccess: showResult,
        onPending: showResult,
        onError: () => {
          setErrorMessage("Pembayaran gagal diproses oleh Midtrans. Silakan coba lagi.");
          showResult();
        },
        onClose: () =>
          setErrorMessage(
            "Jendela pembayaran ditutup sebelum selesai. Anda dapat melanjutkan dari riwayat tagihan."
          ),
      });
      return true;
    },
    [router, snapConfig]
  );

  const canTopUp = TOPUP.eligibleTiers.includes(quota.planTier) && !quota.isExpired;

  const handleCheckout = (tier: PlanTier | "TOPUP") => {
    setErrorMessage(null);
    if (fakeDoor) {
      const door: FakeDoorId = tier === "TOPUP" ? "topup" : tier === "SME_PRO" ? "plan.SME_PRO" : "plan.PAY_PER_OPREC";
      setFakeDoorNotified(false);
      setFakeDoorOpen(door);
      void trackFakeDoorAction(door, "click");
      return;
    }
    startTransition(async () => {
      const res = tier === "TOPUP" ? await checkoutTopUpAction() : await checkoutPlanAction(tier);
      if (!res.success) {
        setErrorMessage(res.error || "Gagal membuka gerbang pembayaran.");
        return;
      }
      // Prefer the embedded Snap popup; fall back to the hosted payment page.
      if (res.snapToken && res.orderId && (await openSnapPopup(res.snapToken, res.orderId))) {
        return;
      }
      if (res.redirectUrl) {
        window.location.href = res.redirectUrl;
      } else {
        setErrorMessage("Gagal membuka gerbang pembayaran.");
      }
    });
  };

  return (
    <div className="space-y-8 max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Paket & Tagihan</h1>
        <p className="text-sm text-muted-foreground">
          Kelola kuota pelamar AI, paket langganan, dan riwayat pembayaran untuk {organizationName}.
        </p>
      </div>

      {orderStatusResult && (
        <div
          className={`p-4 rounded-xl border flex items-center gap-3 text-sm ${
            orderStatusResult === "PAID"
              ? "bg-green-500/10 border-green-500/20 text-green-700 dark:text-green-300"
              : orderStatusResult === "PENDING"
              ? "bg-amber-500/10 border-amber-500/20 text-amber-700 dark:text-amber-300"
              : "bg-destructive/10 border-destructive/20 text-destructive"
          }`}
        >
          {orderStatusResult === "PAID" ? (
            <CheckCircle2 className="w-5 h-5 shrink-0" />
          ) : orderStatusResult === "PENDING" ? (
            <Clock className="w-5 h-5 shrink-0" />
          ) : (
            <XCircle className="w-5 h-5 shrink-0" />
          )}
          <div>
            <span className="font-semibold">
              {orderStatusResult === "PAID"
                ? "Pembayaran Berhasil Diverifikasi!"
                : orderStatusResult === "PENDING"
                ? "Pembayaran Masih Menunggu Konfirmasi."
                : "Pembayaran Tidak Berhasil atau Dibatalkan."}
            </span>
            <p className="text-xs mt-0.5 opacity-90">
              {orderStatusResult === "PAID"
                ? "Kuota pelamar dan benefit paket telah langsung ditambahkan ke akun organisasi Anda."
                : orderStatusResult === "PENDING"
                ? "Selesaikan pembayaran melalui QRIS/VA yang telah dibuat. Status akan terupdate otomatis."
                : "Silakan coba lagi atau gunakan metode pembayaran lain."}
            </p>
          </div>
        </div>
      )}

      {errorMessage && (
        <div className="p-3.5 rounded-lg border border-destructive/20 bg-destructive/10 text-destructive text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {!midtransReady && !fakeDoor && (
        <div className="p-4 rounded-xl border border-amber-500/20 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-xs flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold block text-sm">Mode Pengembangan / Kunci Pembayaran Belum Terpasang</span>
            <p className="mt-1 leading-relaxed">
              Variabel lingkungan <code className="bg-amber-500/20 px-1 py-0.5 rounded">MIDTRANS_SERVER_KEY</code> belum diisi di server. Checkout Midtrans dinonaktifkan sementara. Hubungi Super Admin atau administrator sistem.
            </p>
          </div>
        </div>
      )}

      {/* 1. Current Plan & Quota Card */}
      <Card className="rounded-2xl border bg-gradient-to-r from-card to-primary/5">
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <CardTitle className="text-lg">Paket Aktif: {quota.planName}</CardTitle>
                <Badge variant={quota.planTier === "SME_PRO" ? "default" : "secondary"}>
                  {quota.planTier}
                </Badge>
              </div>
              <CardDescription className="text-xs mt-1">
                {quota.planTier === "SME_PRO" && quota.currentPeriodEnd
                  ? `Periode langganan aktif hingga ${formatDate(quota.currentPeriodEnd)}`
                  : "Kuota dihitung berdasarkan jumlah kandidat yang memulai wawancara AI."}
              </CardDescription>
            </div>
            <div className="text-right">
              <span className="text-xs text-muted-foreground block">Sisa Kuota Pelamar</span>
              <span className="text-2xl font-extrabold text-primary">{quota.remaining}</span>
              <span className="text-xs text-muted-foreground"> / {quota.total}</span>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="w-full bg-muted rounded-full h-2.5 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                quota.percentage >= 90 ? "bg-destructive" : "bg-primary"
              }`}
              style={{ width: `${quota.percentage}%` }}
            />
          </div>
          <div className="flex justify-between text-[11px] text-muted-foreground">
            <span>{quota.used} pelamar terpakai ({quota.percentage}%)</span>
            <span>{quota.remaining} pelamar tersisa</span>
          </div>
        </CardContent>
      </Card>

      {/* 2. Upgrade / Purchase Options */}
      <div className="space-y-4">
        <div>
          <h2 className="text-lg font-bold tracking-tight">Pilih atau Tambah Paket</h2>
          <p className="text-xs text-muted-foreground">
            Beli kredit tambahan kapan saja atau beralih ke paket langganan bulanan
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {PLAN_ORDER.filter((t) => t !== "FREE").map((tier) => {
            const plan = PLANS[tier];
            const isTarget = highlightTier === plan.tier;

            return (
              <Card
                key={plan.tier}
                className={`rounded-2xl flex flex-col justify-between transition-all ${
                  isTarget ? "ring-2 ring-primary border-primary shadow-md" : ""
                }`}
              >
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-base">{plan.name}</CardTitle>
                    <Badge variant="outline" className="text-xs">
                      +{plan.applicantQuota} Pelamar
                    </Badge>
                  </div>
                  <CardDescription className="text-xs min-h-[32px]">
                    {plan.tagline}
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4">
                  <div className="pb-4 border-b">
                    <span className="text-2xl font-extrabold tracking-tight">
                      {formatIdr(plan.price)}
                    </span>
                    <span className="text-xs text-muted-foreground ml-1">
                      {plan.billing === "monthly" ? "/ bulan" : "/ pembayaran"}
                    </span>
                  </div>

                  <ul className="space-y-2 text-xs text-muted-foreground">
                    {plan.features.map((f, i) => (
                      <li key={i} className="flex items-center gap-2">
                        <Check className="w-3.5 h-3.5 text-primary shrink-0" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>

                <CardFooter className="pt-2">
                  <Button
                    onClick={() => handleCheckout(plan.tier)}
                    disabled={isPending || !canBuy}
                    className="w-full gap-2 text-xs"
                  >
                    {isPending ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Menyiapkan Midtrans...
                      </>
                    ) : (
                      <>
                        <CreditCard className="w-3.5 h-3.5" />
                        {plan.billing === "monthly" ? "Langganan Bulanan" : "Beli Kuota Sekarang"}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </Button>
                </CardFooter>
              </Card>
            );
          })}
        </div>

        {/* Quota top-up add-on (paid plans only) */}
        <Card className="rounded-2xl border-dashed">
          <CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-6">
            <div className="flex items-start gap-3">
              <PackagePlus className="w-5 h-5 text-primary shrink-0 mt-0.5" />
              <div>
                <span className="text-sm font-semibold block">
                  {TOPUP.name}: +{TOPUP.applicantQuota} pelamar seharga {formatIdr(TOPUP.price)}
                </span>
                <span className="text-xs text-muted-foreground">
                  {canTopUp
                    ? "Untuk gelombang rekrutmen yang pelamarnya melebihi kuota paket. Paket dan periode tidak berubah."
                    : "Tersedia setelah berlangganan Pay per Oprec atau SME Pro yang aktif."}
                </span>
              </div>
            </div>
            <Button
              variant="outline"
              onClick={() => handleCheckout("TOPUP")}
              disabled={isPending || !canBuy || !canTopUp}
              className="gap-2 text-xs shrink-0"
            >
              {isPending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CreditCard className="w-3.5 h-3.5" />
              )}
              Beli Top-up
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* 3. Invoices History */}
      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Clock className="w-4 h-4 text-primary" />
            Riwayat Tagihan & Pembayaran ({invoices.length})
          </CardTitle>
          <CardDescription className="text-xs">
            Daftar seluruh invoice dan status transaksi yang diterbitkan via Midtrans.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {invoices.length === 0 ? (
            <div className="text-center py-8 text-xs text-muted-foreground">
              Belum ada transaksi pembayaran.
            </div>
          ) : (
            <div className="divide-y text-xs">
              {invoices.map((inv) => (
                <div
                  key={inv.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-semibold text-foreground flex items-center gap-2">
                      <span className="font-mono text-[11px]">{inv.orderId}</span>
                      <Badge
                        variant={
                          inv.status === "PAID"
                            ? "default"
                            : inv.status === "PENDING"
                            ? "secondary"
                            : "destructive"
                        }
                        className="text-[10px] py-0"
                      >
                        {inv.status}
                      </Badge>
                    </div>
                    <div className="text-muted-foreground text-[11px] mt-0.5">
                      {inv.description} • Dibuat:{" "}
                      {formatDateTime(inv.createdAt)}
                      {inv.paidAt && ` • Dibayar: ${formatDate(inv.paidAt)}`}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 self-end sm:self-auto">
                    <span className="font-semibold text-foreground text-sm">
                      {formatIdr(inv.amount)}
                    </span>
                    {inv.status === "PENDING" && inv.snapRedirectUrl && (
                      <a
                        href={inv.snapRedirectUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-md border border-border hover:bg-muted font-medium"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Lanjut Bayar
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {fakeDoorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="fake-door-title"
          onClick={() => setFakeDoorOpen(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border bg-background p-6 shadow-lg space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <BellRing className="w-5 h-5 text-primary shrink-0" />
                <h2 id="fake-door-title" className="text-base font-bold">
                  Pembayaran belum dibuka
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setFakeDoorOpen(null)}
                className="text-muted-foreground hover:text-foreground"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {fakeDoorNotified ? (
              <p className="text-sm text-muted-foreground leading-relaxed">
                Terima kasih! Kami akan mengabari Anda lewat email akun ini saat pembayaran{" "}
                <span className="font-semibold text-foreground">{FAKE_DOOR_LABELS[fakeDoorOpen]}</span> dibuka.
              </p>
            ) : (
              <p className="text-sm text-muted-foreground leading-relaxed">
                Terima kasih atas minat Anda pada{" "}
                <span className="font-semibold text-foreground">{FAKE_DOOR_LABELS[fakeDoorOpen]}</span>.
                MatchLab sedang dalam uji coba MVP, jadi pembayaran belum tersedia dan{" "}
                <span className="font-semibold text-foreground">tidak ada biaya yang ditagihkan</span>.
                Klik Anda kami catat untuk mengukur minat terhadap paket ini.
              </p>
            )}
            <div className="flex justify-end gap-2">
              {fakeDoorNotified ? (
                <Button size="sm" onClick={() => setFakeDoorOpen(null)} className="text-xs">
                  Tutup
                </Button>
              ) : (
                <>
                  <Button variant="outline" size="sm" onClick={() => setFakeDoorOpen(null)} className="text-xs">
                    Nanti saja
                  </Button>
                  <Button
                    size="sm"
                    className="text-xs gap-1.5"
                    onClick={() => {
                      void trackFakeDoorAction(fakeDoorOpen, "notify");
                      setFakeDoorNotified(true);
                    }}
                  >
                    <BellRing className="w-3.5 h-3.5" />
                    Ya, kabari saya
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
