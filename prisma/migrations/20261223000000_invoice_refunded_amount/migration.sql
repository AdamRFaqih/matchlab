-- Track how much of an invoice has been refunded so refunds reverse granted quota/period
-- proportionally and exactly once (see applyPaymentStatus).
ALTER TABLE "Invoice" ADD COLUMN "refundedAmount" INTEGER NOT NULL DEFAULT 0;
