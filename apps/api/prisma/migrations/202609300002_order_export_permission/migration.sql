-- Existing profiles that may view production orders can export the same data.
-- Financial fields continue to be removed by the API for users without orders:bill.
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT DISTINCT viewer."role_id", exporter."id"
FROM "role_permissions" AS viewer
JOIN "permissions" AS view_permission
  ON view_permission."id" = viewer."permission_id"
JOIN "permissions" AS exporter
  ON exporter."key" = 'orders:export'
WHERE view_permission."key" = 'orders:view'
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
