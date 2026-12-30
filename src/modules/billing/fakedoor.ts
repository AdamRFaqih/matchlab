/**
 * Fake-door test for paid plans (MVP hypotheses H8/H10).
 *
 * While Midtrans is not configured, the billing buttons stay clickable: a click is recorded,
 * then the user is told right away that payment is not open yet and may ask to be notified.
 * No payment details are ever collected. Safe to import from client components.
 */

export const FAKE_DOOR_IDS = ["plan.PAY_PER_OPREC", "plan.SME_PRO", "topup"] as const;
export type FakeDoorId = (typeof FAKE_DOOR_IDS)[number];

export const FAKE_DOOR_EVENTS = ["click", "notify"] as const;
export type FakeDoorEvent = (typeof FAKE_DOOR_EVENTS)[number];

export const FAKE_DOOR_LABELS: Record<FakeDoorId, string> = {
  "plan.PAY_PER_OPREC": "Beli Pay per Oprec",
  "plan.SME_PRO": "Langganan SME Pro",
  topup: "Beli Top-up",
};

export function isFakeDoorId(value: unknown): value is FakeDoorId {
  return typeof value === "string" && (FAKE_DOOR_IDS as readonly string[]).includes(value);
}
