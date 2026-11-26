ALTER TABLE "orders" ADD COLUMN "completed_at" TIMESTAMPTZ(3);
CREATE INDEX "orders_completed_at_archived_at_idx" ON "orders"("completed_at", "archived_at");

-- Eventos de importação indicam quando os dados entraram no sistema, não a conclusão.
-- Recupera apenas datas ausentes, com evidência de uma finalização real.
WITH evidence AS (
  SELECT e.order_item_id AS item_id, e.occurred_at AS completed_at, 'production_event' AS source
  FROM production_events e
  WHERE e.new_status = 'COMPLETED' AND e.previous_status IS NOT NULL
    AND e.previous_status <> 'COMPLETED'
  UNION ALL
  SELECT i.id, a.created_at, 'status_audit'
  FROM audit_logs a JOIN order_items i ON a.entity_id = i.id::text
  WHERE a.entity = 'OrderItem' AND a.action = 'CHANGE_STATUS'
    AND a.new_value->>'status' = 'COMPLETED'
    AND a.old_value->>'status' <> 'COMPLETED'
  UNION ALL
  SELECT o.order_item_id, o.returned_at::timestamp AT TIME ZONE 'America/Sao_Paulo', 'outsourcing_return'
  FROM outsourcings o WHERE o.returned_at IS NOT NULL
), recovered AS (
  SELECT DISTINCT ON (i.id) i.id, e.completed_at, e.source
  FROM order_items i JOIN evidence e ON e.item_id = i.id
  WHERE i.status = 'COMPLETED' AND i.production_end IS NULL
  ORDER BY i.id, e.completed_at DESC, e.source
), repaired AS (
  UPDATE order_items i SET production_end = r.completed_at
  FROM recovered r WHERE i.id = r.id
  RETURNING i.id, i.production_end, r.source
)
INSERT INTO audit_logs (id, action, entity, entity_id, old_value, new_value, created_at)
SELECT gen_random_uuid(), 'RECOVER_COMPLETION_DATE', 'OrderItem', id::text,
  jsonb_build_object('productionEnd', NULL),
  jsonb_build_object('productionEnd', production_end, 'source', source), CURRENT_TIMESTAMP
FROM repaired;

-- A OP termina quando todos os itens ativos terminaram e possuem data confirmada.
UPDATE orders o SET completed_at = summary.completed_at
FROM (
  SELECT order_id,
    CASE WHEN count(*) FILTER (WHERE status <> 'CANCELED') > 0
      AND count(*) FILTER (WHERE status <> 'CANCELED'
        AND (status <> 'COMPLETED' OR production_end IS NULL)) = 0
      THEN max(production_end) FILTER (WHERE status = 'COMPLETED') END AS completed_at
  FROM order_items GROUP BY order_id
) summary WHERE o.id = summary.order_id;

CREATE FUNCTION expertex_refresh_order_completion(target_id UUID) RETURNS VOID
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM id FROM orders WHERE id = target_id FOR UPDATE;
  UPDATE orders SET completed_at = (
    SELECT CASE WHEN count(*) FILTER (WHERE status <> 'CANCELED') > 0
      AND count(*) FILTER (WHERE status <> 'CANCELED'
        AND (status <> 'COMPLETED' OR production_end IS NULL)) = 0
      THEN max(production_end) FILTER (WHERE status = 'COMPLETED') END
    FROM order_items WHERE order_id = target_id
  ) WHERE id = target_id;
END;
$$;

CREATE FUNCTION expertex_sync_order_completion() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM expertex_refresh_order_completion(OLD.order_id);
  ELSE
    PERFORM expertex_refresh_order_completion(NEW.order_id);
    IF TG_OP = 'UPDATE' AND OLD.order_id <> NEW.order_id THEN
      PERFORM expertex_refresh_order_completion(OLD.order_id);
    END IF;
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER order_items_sync_completion
AFTER INSERT OR DELETE OR UPDATE OF status, production_end, order_id ON order_items
FOR EACH ROW EXECUTE FUNCTION expertex_sync_order_completion();
