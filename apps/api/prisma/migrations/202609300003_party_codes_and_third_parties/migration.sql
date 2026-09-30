BEGIN;

-- Preserve every previous customer code before assigning the new public sequence.
CREATE SEQUENCE "public"."customers_code_number_seq" AS INTEGER START WITH 1;
ALTER TABLE "public"."customers"
  ADD COLUMN "code_number" INTEGER,
  ADD COLUMN "legacy_code" VARCHAR(40);
ALTER SEQUENCE "public"."customers_code_number_seq" OWNED BY "public"."customers"."code_number";

UPDATE "public"."customers"
SET "legacy_code" = "code", "code" = 'MIG-' || REPLACE("id"::text, '-', '');

WITH numbered AS (
  SELECT "id", ROW_NUMBER() OVER (ORDER BY "created_at", "id")::INTEGER AS number
  FROM "public"."customers"
)
UPDATE "public"."customers" AS customer
SET "code_number" = numbered.number,
    "code" = 'C' || LPAD(numbered.number::text, GREATEST(4, LENGTH(numbered.number::text)), '0')
FROM numbered
WHERE customer."id" = numbered."id";

SELECT setval(
  'public.customers_code_number_seq',
  GREATEST(COALESCE((SELECT MAX("code_number") FROM "public"."customers"), 0), 1),
  EXISTS(SELECT 1 FROM "public"."customers")
);
ALTER TABLE "public"."customers"
  ALTER COLUMN "code_number" SET DEFAULT nextval('public.customers_code_number_seq'),
  ALTER COLUMN "code_number" SET NOT NULL,
  ALTER COLUMN "code" SET NOT NULL;
CREATE UNIQUE INDEX "customers_code_number_key" ON "public"."customers"("code_number");

CREATE OR REPLACE FUNCTION "public"."expertex_set_customer_code"()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW."code_number" IS NULL THEN
      NEW."code_number" := nextval('public.customers_code_number_seq');
    END IF;
    NEW."code" := 'C' || LPAD(NEW."code_number"::text, GREATEST(4, LENGTH(NEW."code_number"::text)), '0');
  ELSIF NEW."code_number" IS DISTINCT FROM OLD."code_number"
     OR NEW."code" IS DISTINCT FROM OLD."code" THEN
    RAISE EXCEPTION 'O código do cliente é gerado automaticamente e não pode ser editado.';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "customers_assign_code"
BEFORE INSERT OR UPDATE ON "public"."customers"
FOR EACH ROW EXECUTE FUNCTION "public"."expertex_set_customer_code"();

CREATE SEQUENCE "public"."third_parties_code_number_seq" AS INTEGER START WITH 1;
CREATE TABLE "public"."third_parties" (
  "id" UUID NOT NULL,
  "code_number" INTEGER NOT NULL DEFAULT nextval('public.third_parties_code_number_seq'),
  "code" VARCHAR(20) NOT NULL,
  "name" VARCHAR(160) NOT NULL,
  "legal_name" VARCHAR(160),
  "document" VARCHAR(30),
  "contact" VARCHAR(160),
  "phone" VARCHAR(40),
  "email" VARCHAR(255),
  "notes" TEXT,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "third_parties_pkey" PRIMARY KEY ("id")
);
ALTER SEQUENCE "public"."third_parties_code_number_seq" OWNED BY "public"."third_parties"."code_number";
CREATE UNIQUE INDEX "third_parties_code_number_key" ON "public"."third_parties"("code_number");
CREATE UNIQUE INDEX "third_parties_code_key" ON "public"."third_parties"("code");
CREATE INDEX "third_parties_active_name_idx" ON "public"."third_parties"("active", "name");
CREATE UNIQUE INDEX "third_parties_name_ci_key" ON "public"."third_parties"(LOWER("name"));

CREATE OR REPLACE FUNCTION "public"."expertex_set_third_party_code"()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW."code_number" IS NULL THEN
      NEW."code_number" := nextval('public.third_parties_code_number_seq');
    END IF;
    NEW."code" := 'T' || LPAD(NEW."code_number"::text, GREATEST(4, LENGTH(NEW."code_number"::text)), '0');
  ELSIF NEW."code_number" IS DISTINCT FROM OLD."code_number"
     OR NEW."code" IS DISTINCT FROM OLD."code" THEN
    RAISE EXCEPTION 'O código do terceiro é gerado automaticamente e não pode ser editado.';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "third_parties_assign_code"
BEFORE INSERT OR UPDATE ON "public"."third_parties"
FOR EACH ROW EXECUTE FUNCTION "public"."expertex_set_third_party_code"();

-- Existing free-text suppliers become reusable third-party records.
WITH suppliers AS (
  SELECT DISTINCT ON (LOWER(BTRIM("supplier"))) BTRIM("supplier") AS "name"
  FROM "public"."outsourcings"
  WHERE NULLIF(BTRIM("supplier"), '') IS NOT NULL
  ORDER BY LOWER(BTRIM("supplier")), BTRIM("supplier")
)
INSERT INTO "public"."third_parties" ("id", "code", "name", "updated_at")
SELECT gen_random_uuid(), '', "name", CURRENT_TIMESTAMP
FROM suppliers
ORDER BY "name";

ALTER TABLE "public"."outsourcings" ADD COLUMN "third_party_id" UUID;
UPDATE "public"."outsourcings" AS outsourcing
SET "third_party_id" = party."id"
FROM "public"."third_parties" AS party
WHERE LOWER(BTRIM(outsourcing."supplier")) = LOWER(party."name");
CREATE INDEX "outsourcings_third_party_id_idx" ON "public"."outsourcings"("third_party_id");
ALTER TABLE "public"."outsourcings" ADD CONSTRAINT "outsourcings_third_party_id_fkey"
FOREIGN KEY ("third_party_id") REFERENCES "public"."third_parties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
