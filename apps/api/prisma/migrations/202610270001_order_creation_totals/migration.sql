ALTER TABLE "orders" ADD COLUMN "fixed_total" DECIMAL(14,2);
ALTER TABLE "order_items" ADD COLUMN "line_total" DECIMAL(14,2);
ALTER TABLE "orders" ADD CONSTRAINT "orders_fixed_total_nonnegative" CHECK ("fixed_total" IS NULL OR "fixed_total" >= 0);
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_line_total_nonnegative" CHECK ("line_total" IS NULL OR "line_total" >= 0);
COMMENT ON COLUMN "orders"."fixed_total" IS 'Valor total registrado no pedido sem distribuição financeira entre produtos; NULL preserva a composição por itens.';
COMMENT ON COLUMN "order_items"."line_total" IS 'Valor exato atribuído ao item ao distribuir o total do pedido; NULL usa quantidade x valor unitário.';
