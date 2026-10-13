-- Supports separation of whole outsourced orders, internal production and cancellations.
-- Operational statuses, billing history and existing dates are preserved.
CREATE INDEX "order_items_outsourced_order_id_status_idx"
ON "order_items" ("outsourced", "order_id", "status");
