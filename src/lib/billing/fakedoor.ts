import { isMidtransConfigured } from "@/lib/billing/midtrans";
import { PLANS, TOPUP } from "@/lib/billing/plans";
import type { FakeDoorId } from "@/modules/billing/fakedoor";

/**
 * The billing fake door is on while Midtrans is not configured, unless FAKE_DOOR_BILLING=off.
 * Once real checkout works, it switches off by itself.
 */
export function isBillingFakeDoorEnabled(): boolean {
  if (isMidtransConfigured()) return false;
  return (process.env.FAKE_DOOR_BILLING ?? "on").toLowerCase() !== "off";
}

/** Price shown on the door, read on the server so the client cannot change what is logged. */
export function fakeDoorPrice(door: FakeDoorId): number {
  if (door === "topup") return TOPUP.price;
  return door === "plan.SME_PRO" ? PLANS.SME_PRO.price : PLANS.PAY_PER_OPREC.price;
}

/** Organization ids left out of the stats (e.g. the MatchLab team's own orgs). */
export function fakeDoorExcludedOrgIds(): string[] {
  return (process.env.FAKE_DOOR_EXCLUDE_ORG_IDS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}
