ALTER TYPE "LedgerEntryType" ADD VALUE IF NOT EXISTS 'COMMISSION';
ALTER TABLE "User" ADD COLUMN "commissionRate" DECIMAL(5,2) NOT NULL DEFAULT 0;
ALTER TABLE "Service" ADD COLUMN "costPrice" DECIMAL(18,2) NOT NULL DEFAULT 0;
ALTER TABLE "Order" ADD COLUMN "costPrice" DECIMAL(18,2) NOT NULL DEFAULT 0;

CREATE TABLE "AgentCommission" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "agentId" TEXT NOT NULL,
  "amount" DECIMAL(18,2) NOT NULL,
  "baseProfit" DECIMAL(18,2) NOT NULL,
  "rate" DECIMAL(5,2) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AgentCommission_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AgentCommission_orderId_key" ON "AgentCommission"("orderId");
CREATE INDEX "AgentCommission_agentId_createdAt_idx" ON "AgentCommission"("agentId","createdAt");
CREATE INDEX "AgentCommission_createdAt_idx" ON "AgentCommission"("createdAt");
ALTER TABLE "AgentCommission" ADD CONSTRAINT "AgentCommission_orderId_fkey"
FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AgentCommission" ADD CONSTRAINT "AgentCommission_agentId_fkey"
FOREIGN KEY ("agentId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
 
ALTER TABLE "User" ADD COLUMN "agentId" TEXT;
CREATE INDEX "User_agentId_idx" ON "User"("agentId");
ALTER TABLE "User" ADD CONSTRAINT "User_agentId_fkey"
FOREIGN KEY ("agentId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
