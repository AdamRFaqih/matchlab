"use server";

import type { PlanTier } from "@prisma/client";
import { assertOrgAccess, toActionError } from "@/lib/auth/guards";
import { CheckoutError, createCheckout, type CheckoutProduct } from "@/lib/billing/service";
import { AuditAction, recordAudit } from "@/lib/audit";
import { getQuotaSummary } from "@/lib/billing/quota";
import { fakeDoorPrice, isBillingFakeDoorEnabled } from "@/lib/billing/fakedoor";
import { FAKE_DOOR_EVENTS, isFakeDoorId } from "./fakedoor";

interface CheckoutActionResult {
  success: boolean;
  redirectUrl?: string;
  snapToken?: string;
  orderId?: string;
  error?: string;
}

export async function checkoutPlanAction(plan: PlanTier): Promise<CheckoutActionResult> {
  return checkout({ kind: "PLAN", plan });
}

export async function checkoutTopUpAction(): Promise<CheckoutActionResult> {
  return checkout({ kind: "TOPUP" });
}

async function checkout(product: CheckoutProduct): Promise<CheckoutActionResult> {
  try {
    const ctx = await assertOrgAccess(undefined, { adminOnly: true });

    const checkout = await createCheckout({
      organizationId: ctx.organizationId,
      product,
      user: {
        id: ctx.user.id,
        name: ctx.user.name,
        email: ctx.user.email,
      },
    });

    return {
      success: true,
      redirectUrl: checkout.redirectUrl,
      snapToken: checkout.snapToken,
      orderId: checkout.orderId,
    };
  } catch (error) {
    if (error instanceof CheckoutError) return { success: false, error: error.message };
    return {
      success: false,
      error: toActionError(error, "Gagal membuat sesi pembayaran Midtrans."),
    };
  }
}

/**
 * Records a fake-door click or "notify me" request on the billing page (MVP test H8/H10).
 * Only works while the fake door is on; the price is read on the server.
 */
export async function trackFakeDoorAction(
  door: string,
  event: string
): Promise<{ success: boolean }> {
  try {
    if (!isBillingFakeDoorEnabled()) return { success: false };
    if (!isFakeDoorId(door) || !(FAKE_DOOR_EVENTS as readonly string[]).includes(event)) {
      return { success: false };
    }
    const ctx = await assertOrgAccess(undefined, { adminOnly: true });
    const quota = await getQuotaSummary(ctx.organizationId);

    await recordAudit({
      action: event === "notify" ? AuditAction.FAKEDOOR_NOTIFY : AuditAction.FAKEDOOR_CLICK,
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      organizationId: ctx.organizationId,
      targetType: "fake_door",
      targetId: door,
      metadata: {
        door,
        price: fakeDoorPrice(door),
        currentPlan: quota?.planTier ?? "FREE",
      },
    });
    return { success: true };
  } catch {
    return { success: false };
  }
}
