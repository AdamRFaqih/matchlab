"use server";

import type { PlanTier } from "@prisma/client";
import { assertOrgAccess, toActionError } from "@/lib/auth/guards";
import { CheckoutError, createCheckout, type CheckoutProduct } from "@/lib/billing/service";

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
