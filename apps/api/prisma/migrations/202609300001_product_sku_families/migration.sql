-- Configuração persistida das famílias de SKU sem alterar os códigos existentes.
CREATE TABLE "public"."product_sku_families" (
    "id" UUID NOT NULL,
    "category" "public"."ProductCategory" NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "prefix" VARCHAR(12) NOT NULL,
    "next_sequence" INTEGER NOT NULL DEFAULT 1,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "product_sku_families_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "product_sku_families_category_key" ON "public"."product_sku_families"("category");
CREATE UNIQUE INDEX "product_sku_families_prefix_key" ON "public"."product_sku_families"("prefix");
CREATE INDEX "product_sku_families_active_name_idx" ON "public"."product_sku_families"("active", "name");

INSERT INTO "public"."product_sku_families" ("id", "category", "name", "prefix") VALUES
('10000000-0000-4000-8000-000000000001', 'CURTAIN', 'Cortinas', 'COR'),
('10000000-0000-4000-8000-000000000002', 'BLIND', 'Persianas', 'PER'),
('10000000-0000-4000-8000-000000000003', 'HARDWARE', 'Ferragens', 'FER');

ALTER TABLE "public"."products" ADD COLUMN "sku_family_id" UUID;
ALTER TABLE "public"."products" ADD COLUMN "sku_sequence" INTEGER;

UPDATE "public"."products" AS p
SET "sku_family_id" = f."id"
FROM "public"."product_sku_families" AS f
WHERE f."category" = p."category";

WITH numbered AS (
  SELECT "id", ROW_NUMBER() OVER (PARTITION BY "category" ORDER BY "created_at", "id")::INTEGER AS sequence
  FROM "public"."products"
)
UPDATE "public"."products" AS p
SET "sku_sequence" = numbered.sequence
FROM numbered
WHERE numbered."id" = p."id";

UPDATE "public"."product_sku_families" AS f
SET "next_sequence" = COALESCE((
  SELECT MAX(p."sku_sequence") + 1
  FROM "public"."products" AS p
  WHERE p."sku_family_id" = f."id"
), 1);

CREATE INDEX "products_sku_family_id_sku_sequence_idx" ON "public"."products"("sku_family_id", "sku_sequence");
ALTER TABLE "public"."products" ADD CONSTRAINT "products_sku_family_id_fkey"
FOREIGN KEY ("sku_family_id") REFERENCES "public"."product_sku_families"("id") ON DELETE SET NULL ON UPDATE CASCADE;
