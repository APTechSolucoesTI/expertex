ALTER TABLE "order_items" ADD COLUMN "parent_item_id" UUID;
ALTER TABLE "order_items" ADD COLUMN "unit" VARCHAR(20);
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_parent_item_id_fkey"
  FOREIGN KEY ("parent_item_id") REFERENCES "order_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_parent_not_self"
  CHECK ("parent_item_id" IS NULL OR "parent_item_id" <> "id");
CREATE INDEX "order_items_parent_item_id_idx" ON "order_items"("parent_item_id");
