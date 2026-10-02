-- Os registros antigos por categoria/data permanecem intactos para consulta.
-- Não é possível inferir uma capacidade geral a partir de limites por categoria.
CREATE TABLE "production_capacity_plan" (
  "id" VARCHAR(20) NOT NULL DEFAULT 'global',
  "capacity" DECIMAL(12,3) NOT NULL,
  "unit" VARCHAR(20) NOT NULL,
  "working_days" INTEGER[] NOT NULL DEFAULT ARRAY[1,2,3,4,5]::INTEGER[],
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "production_capacity_plan_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "production_capacity_plan_singleton" CHECK ("id" = 'global'),
  CONSTRAINT "production_capacity_plan_positive" CHECK ("capacity" > 0),
  CONSTRAINT "production_capacity_plan_days" CHECK (cardinality("working_days") > 0 AND "working_days" <@ ARRAY[0,1,2,3,4,5,6])
);
CREATE TABLE "production_capacity_exceptions" (
  "id" UUID NOT NULL,
  "date" DATE NOT NULL,
  "capacity" DECIMAL(12,3) NOT NULL,
  "note" VARCHAR(240),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "production_capacity_exceptions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "production_capacity_exceptions_nonnegative" CHECK ("capacity" >= 0)
);
CREATE UNIQUE INDEX "production_capacity_exceptions_date_key" ON "production_capacity_exceptions"("date");
CREATE INDEX "order_items_production_end_idx" ON "order_items"("production_end");
