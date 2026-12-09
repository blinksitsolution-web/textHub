-- AlterTable
ALTER TABLE "contacts" ADD COLUMN     "birthday" DATE;

-- CreateTable
CREATE TABLE "credit_bundles" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "sms_credits" INTEGER NOT NULL,
    "price_pesewas" BIGINT NOT NULL,
    "valid_days" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "credit_bundles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sms_balances" (
    "tenant_id" UUID NOT NULL,
    "non_expiry" INTEGER NOT NULL DEFAULT 0,
    "expiry" INTEGER NOT NULL DEFAULT 0,
    "expiry_at" TIMESTAMPTZ(6),
    "used" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "sms_balances_pkey" PRIMARY KEY ("tenant_id")
);

-- CreateTable
CREATE TABLE "service_requests" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "details" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "service_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "service_requests_tenant_id_idx" ON "service_requests"("tenant_id");

-- AddForeignKey
ALTER TABLE "sms_balances" ADD CONSTRAINT "sms_balances_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_requests" ADD CONSTRAINT "service_requests_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

