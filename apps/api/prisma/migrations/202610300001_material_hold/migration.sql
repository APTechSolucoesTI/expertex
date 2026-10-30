ALTER TABLE "orders" ADD COLUMN "material_hold_reason" VARCHAR(2000),
                     ADD COLUMN "material_hold_at" TIMESTAMPTZ(3);
ALTER TABLE "orders" ADD CONSTRAINT "orders_material_hold_consistent"
CHECK (("material_hold_reason" IS NULL AND "material_hold_at" IS NULL)
    OR ("material_hold_reason" IS NOT NULL AND length(trim("material_hold_reason")) > 0 AND "material_hold_at" IS NOT NULL));
