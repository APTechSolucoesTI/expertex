CREATE TYPE "MaterialUsage" AS ENUM ('COMMON', 'CURTAIN', 'BLIND');
ALTER TABLE "materials" ADD COLUMN "usage" "MaterialUsage" NOT NULL DEFAULT 'COMMON';
CREATE INDEX "materials_usage_active_idx" ON "materials"("usage", "active");
