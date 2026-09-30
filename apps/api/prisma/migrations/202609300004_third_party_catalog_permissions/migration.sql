-- The catalog is no longer governed by Settings permissions.
-- Preserve existing custom role grants; add only the permissions implied by
-- each role's current access to orders and customer registration.
INSERT INTO "public"."permissions" ("id", "key", "resource", "action", "description")
SELECT gen_random_uuid(), 'third_parties:' || action, 'third_parties', action,
       'Permissão de ' || action || ' no cadastro de terceiros'
FROM (VALUES ('view'), ('create'), ('edit')) AS actions(action)
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "public"."role_permissions" ("role_id", "permission_id")
SELECT DISTINCT grant_source."role_id", destination."id"
FROM "public"."role_permissions" AS grant_source
JOIN "public"."permissions" AS source
  ON source."id" = grant_source."permission_id"
JOIN "public"."permissions" AS destination
  ON destination."key" = CASE source."key"
    WHEN 'orders:view' THEN 'third_parties:view'
    WHEN 'customers:create' THEN 'third_parties:create'
    WHEN 'customers:edit' THEN 'third_parties:edit'
  END
WHERE source."key" IN ('orders:view', 'customers:create', 'customers:edit')
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
