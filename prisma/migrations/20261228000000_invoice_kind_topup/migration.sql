-- CreateEnum
CREATE TYPE "InvoiceKind" AS ENUM ('PLAN', 'TOPUP');

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN "kind" "InvoiceKind" NOT NULL DEFAULT 'PLAN';
