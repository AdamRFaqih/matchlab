import "server-only";
import crypto from "node:crypto";
import type { Invoice, InvoiceStatus, PlanTier, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getAppUrl } from "@/lib/request";
import { recordAudit, AuditAction } from "@/lib/audit";
import { sendEmail } from "@/lib/email";
import { paymentReceiptEmail } from "@/lib/email/templates";
import { PLANS, TOPUP, formatIdr } from "./plans";
import { isSubscriptionExpired, syncSubscriptionState } from "./quota";
import {
  createSnapTransaction,
  getTransactionStatus,
  isMidtransConfigured,
  normalizeMidtransStatus,
  type MidtransNotification,
} from "./midtrans";

function generateOrderId() {
  return `ML-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
}

export interface CheckoutResult {
  invoiceId: string;
  orderId: string;
  redirectUrl: string;
  snapToken: string;
}

/** A checkout was refused for a reason the user can act on; its message is safe to show. */
export class CheckoutError extends Error {}

/** What a checkout sells: a plan, or an applicant-quota top-up for the org's current paid plan. */
export type CheckoutProduct = { kind: "PLAN"; plan: PlanTier } | { kind: "TOPUP" };

/**
 * Creates a PENDING invoice and a Midtrans Snap transaction. Caller must have already
 * authorized the user as ORG_ADMIN of `organizationId`.
 */
export async function createCheckout(params: {
  organizationId: string;
  product: CheckoutProduct;
  user: { id: string; name: string; email: string };
}): Promise<CheckoutResult> {
  if (!isMidtransConfigured()) {
    throw new CheckoutError("Pembayaran belum dikonfigurasi (MIDTRANS_SERVER_KEY). Hubungi administrator.");
  }

  await syncSubscriptionState(params.organizationId);
  const org = await db.organization.findUnique({
    where: { id: params.organizationId },
    select: { id: true, name: true, billingEmail: true, isSuspended: true, planTier: true, currentPeriodEnd: true },
  });
  if (!org) throw new CheckoutError("Organisasi tidak ditemukan.");
  if (org.isSuspended) throw new CheckoutError("Organisasi sedang ditangguhkan.");

  let offer: { tier: PlanTier; description: string; price: number; quota: number; periodDays: number | null };
  if (params.product.kind === "TOPUP") {
    if (!TOPUP.eligibleTiers.includes(org.planTier) || isSubscriptionExpired(org)) {
      throw new CheckoutError("Top-up kuota hanya tersedia untuk paket Pay per Oprec atau SME Pro yang aktif.");
    }
    offer = {
      tier: org.planTier,
      description: `${TOPUP.name} — +${TOPUP.applicantQuota} pelamar`,
      price: TOPUP.price,
      quota: TOPUP.applicantQuota,
      periodDays: null,
    };
  } else {
    const plan = PLANS[params.product.plan];
    if (!plan?.purchasable) throw new CheckoutError("Paket ini tidak dapat dibeli.");
    offer = {
      tier: plan.tier,
      description:
        plan.billing === "monthly"
          ? `${plan.name} — ${plan.periodDays} hari`
          : `${plan.name} — ${plan.applicantQuota} kredit pelamar`,
      price: plan.price,
      quota: plan.applicantQuota,
      periodDays: plan.periodDays ?? null,
    };
  }

  const orderId = generateOrderId();
  const description = offer.description;

  const invoice = await db.invoice.create({
    data: {
      organizationId: org.id,
      createdById: params.user.id,
      orderId,
      kind: params.product.kind,
      plan: offer.tier,
      description,
      amount: offer.price,
      quotaGranted: offer.quota,
      periodDays: offer.periodDays,
      status: "PENDING",
    },
  });

  try {
    const snap = await createSnapTransaction({
      orderId,
      grossAmount: offer.price,
      item: {
        id: params.product.kind === "TOPUP" ? "TOPUP" : offer.tier,
        name: description,
        price: offer.price,
        quantity: 1,
      },
      customer: { firstName: params.user.name, email: org.billingEmail || params.user.email },
      finishUrl: `${getAppUrl()}/dashboard/billing?order_id=${encodeURIComponent(orderId)}`,
    });

    await db.invoice.update({
      where: { id: invoice.id },
      data: { snapToken: snap.token, snapRedirectUrl: snap.redirectUrl },
    });

    await recordAudit({
      action: AuditAction.BILLING_CHECKOUT_CREATED,
      actorId: params.user.id,
      actorEmail: params.user.email,
      organizationId: org.id,
      targetType: "Invoice",
      targetId: invoice.id,
      metadata: { orderId, kind: params.product.kind, plan: offer.tier, amount: offer.price },
    });

    return { invoiceId: invoice.id, orderId, redirectUrl: snap.redirectUrl, snapToken: snap.token };
  } catch (error) {
    await db.invoice.update({ where: { id: invoice.id }, data: { status: "FAILED" } });
    throw error;
  }
}

/**
 * Applies a Midtrans status to the invoice. Idempotent: quota is granted at most once, guarded
 * by the `fulfilledAt` column. Safe to call from both the webhook and the finish-redirect page.
 */
export async function applyPaymentStatus(notification: MidtransNotification): Promise<InvoiceStatus | null> {
  const invoice = await db.invoice.findUnique({ where: { orderId: notification.order_id } });
  if (!invoice) return null;

  // Amount must match what we charged.
  if (Math.round(Number(notification.gross_amount)) !== invoice.amount) {
    console.error("[billing] Gross amount mismatch for", invoice.orderId, notification.gross_amount);
    return invoice.status;
  }

  const status = normalizeMidtransStatus(notification);

  if (status === "REFUNDED" && invoice.fulfilledAt) {
    return applyRefund(invoice, notification);
  }

  if (status !== "PAID") {
    // Never downgrade a PAID invoice except via refund.
    if (invoice.status === "PAID" && status !== "REFUNDED") return invoice.status;
    if (invoice.status !== status) {
      await db.invoice.update({
        where: { id: invoice.id },
        data: {
          status,
          paymentType: notification.payment_type ?? invoice.paymentType,
          midtransTransactionId: notification.transaction_id ?? invoice.midtransTransactionId,
          rawNotification: notification as object,
        },
      });
      if (status === "FAILED" || status === "EXPIRED" || status === "CANCELED") {
        await recordAudit({
          action: AuditAction.BILLING_PAYMENT_FAILED,
          organizationId: invoice.organizationId,
          targetType: "Invoice",
          targetId: invoice.id,
          metadata: { orderId: invoice.orderId, status },
          ipAddress: null,
        });
      }
    }
    return status;
  }

  // PAID → claim fulfillment exactly once.
  const fulfilled = await db.$transaction(async (tx) => {
    const claim = await tx.invoice.updateMany({
      where: { id: invoice.id, fulfilledAt: null },
      data: {
        status: "PAID",
        paidAt: new Date(),
        fulfilledAt: new Date(),
        paymentType: notification.payment_type ?? null,
        midtransTransactionId: notification.transaction_id ?? null,
        rawNotification: notification as object,
      },
    });
    if (claim.count === 0) return false;

    const org = await tx.organization.findUniqueOrThrow({ where: { id: invoice.organizationId } });
    const now = new Date();
    const proActive = org.planTier === "SME_PRO" && org.currentPeriodEnd && org.currentPeriodEnd > now;

    if (invoice.kind === "TOPUP") {
      // A top-up only adds credits: the plan, period and limits stay as they are.
      await tx.organization.update({
        where: { id: org.id },
        data: { applicantQuota: { increment: invoice.quotaGranted } },
      });
    } else if (invoice.plan === "SME_PRO") {
      const base = proActive && org.currentPeriodEnd ? org.currentPeriodEnd : now;
      const periodEnd = new Date(base.getTime() + (invoice.periodDays ?? 30) * 24 * 60 * 60 * 1000);
      const carry = Math.max(0, org.applicantQuota - org.applicantsUsed);
      await tx.organization.update({
        where: { id: org.id },
        data: {
          planTier: "SME_PRO",
          currentPeriodEnd: periodEnd,
          applicantQuota: org.applicantsUsed + carry + invoice.quotaGranted,
          isVerified: true,
        },
      });
    } else {
      await tx.organization.update({
        where: { id: org.id },
        data: {
          planTier: proActive ? "SME_PRO" : "PAY_PER_OPREC",
          applicantQuota: { increment: invoice.quotaGranted },
        },
      });
    }
    return true;
  });

  if (fulfilled) {
    await recordAudit({
      action: AuditAction.BILLING_PAYMENT_SUCCEEDED,
      organizationId: invoice.organizationId,
      targetType: "Invoice",
      targetId: invoice.id,
      metadata: { orderId: invoice.orderId, kind: invoice.kind, plan: invoice.plan, amount: invoice.amount, quotaGranted: invoice.quotaGranted },
      ipAddress: null,
    });

    const org = await db.organization.findUnique({
      where: { id: invoice.organizationId },
      select: { name: true, billingEmail: true, members: { where: { orgRole: "ORG_ADMIN" }, select: { user: { select: { email: true } } }, take: 1 } },
    });
    const to = org?.billingEmail || org?.members[0]?.user.email;
    if (org && to) {
      const mail = paymentReceiptEmail({
        organizationName: org.name,
        description: invoice.description,
        amountFormatted: formatIdr(invoice.amount),
        orderId: invoice.orderId,
        url: `${getAppUrl()}/dashboard/billing`,
      });
      await sendEmail({ to, ...mail });
    }
  }

  return "PAID";
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Total IDR refunded according to a Midtrans refund notification, clamped to the invoice amount. */
function refundedAmountFrom(notification: MidtransNotification, invoiceAmount: number): number {
  if (notification.transaction_status === "refund") return invoiceAmount;
  const raw = Number(notification.refund_amount);
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  return Math.min(invoiceAmount, Math.round(raw));
}

/**
 * Reverses what a fulfilled invoice granted, in proportion to the amount refunded.
 *
 * Policy:
 *  - Full refund: all granted applicant credits are removed and, for SME_PRO, the paid period
 *    is shortened by the full `periodDays`.
 *  - Partial refund: the same, pro-rated by refunded / paid amount. Repeated partial refunds
 *    only reverse the difference since the last one (tracked via `refundedAmount`).
 *  - Quota is never reduced below `applicantsUsed` (applicants already screened stay).
 *  - If the SME_PRO period ends up in the past, the org is downgraded via
 *    `syncSubscriptionState`. A refunded PAY_PER_OPREC org with no other paid invoice
 *    falls back to FREE.
 */
async function applyRefund(
  invoice: Invoice,
  notification: MidtransNotification
): Promise<InvoiceStatus> {
  const newRefunded = refundedAmountFrom(notification, invoice.amount);

  const reversal = await db.$transaction(async (tx) => {
    // Lock the invoice row so concurrent/duplicate notifications reverse each delta once.
    const [locked] = await tx.$queryRaw<{ refundedAmount: number }[]>`
      SELECT "refundedAmount" FROM "Invoice" WHERE id = ${invoice.id} FOR UPDATE
    `;
    const prevRefunded = locked?.refundedAmount ?? 0;

    await tx.invoice.update({
      where: { id: invoice.id },
      data: {
        status: "REFUNDED",
        refundedAmount: Math.max(prevRefunded, newRefunded),
        rawNotification: notification as object,
      },
    });
    if (newRefunded <= prevRefunded) return null;

    const ratio = (amount: number) => (invoice.amount > 0 ? amount / invoice.amount : 1);
    const quotaToRemove =
      Math.round(invoice.quotaGranted * ratio(newRefunded)) -
      Math.round(invoice.quotaGranted * ratio(prevRefunded));
    const isPlanPurchase = invoice.kind === "PLAN";
    const periodDays = isPlanPurchase && invoice.plan === "SME_PRO" ? (invoice.periodDays ?? 30) : 0;
    const daysToRemove =
      Math.round(periodDays * ratio(newRefunded)) - Math.round(periodDays * ratio(prevRefunded));

    const org = await tx.organization.findUniqueOrThrow({ where: { id: invoice.organizationId } });
    const data: Prisma.OrganizationUpdateInput = {
      applicantQuota: Math.max(org.applicantsUsed, org.applicantQuota - quotaToRemove),
    };

    if (daysToRemove > 0 && org.currentPeriodEnd) {
      data.currentPeriodEnd = new Date(org.currentPeriodEnd.getTime() - daysToRemove * DAY_MS);
    }

    if (
      isPlanPurchase &&
      invoice.plan === "PAY_PER_OPREC" &&
      org.planTier === "PAY_PER_OPREC" &&
      newRefunded >= invoice.amount
    ) {
      const otherPaid = await tx.invoice.count({
        where: {
          organizationId: org.id,
          id: { not: invoice.id },
          kind: "PLAN",
          fulfilledAt: { not: null },
          status: "PAID",
        },
      });
      if (otherPaid === 0) data.planTier = "FREE";
    }

    await tx.organization.update({ where: { id: org.id }, data });
    return { quotaToRemove, daysToRemove, prevRefunded, newRefunded };
  });

  if (reversal) {
    await syncSubscriptionState(invoice.organizationId);
    await recordAudit({
      action: AuditAction.BILLING_PAYMENT_REFUNDED,
      organizationId: invoice.organizationId,
      targetType: "Invoice",
      targetId: invoice.id,
      metadata: {
        orderId: invoice.orderId,
        kind: invoice.kind,
        plan: invoice.plan,
        partial: reversal.newRefunded < invoice.amount,
        refundedAmount: reversal.newRefunded,
        quotaRemoved: reversal.quotaToRemove,
        daysRemoved: reversal.daysToRemove,
      },
      ipAddress: null,
    });
  }

  return "REFUNDED";
}

/**
 * Re-checks a pending invoice directly with Midtrans (used on the finish-redirect page so the
 * user sees the result even if the webhook is delayed).
 */
export async function refreshInvoiceFromMidtrans(orderId: string): Promise<InvoiceStatus | null> {
  if (!isMidtransConfigured()) return null;
  const status = await getTransactionStatus(orderId).catch(() => null);
  if (!status) return null;
  return applyPaymentStatus(status);
}
