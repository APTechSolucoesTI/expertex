-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "public"."ProductCategory" AS ENUM ('CURTAIN', 'BLIND', 'HARDWARE');

-- CreateEnum
CREATE TYPE "public"."MaterialType" AS ENUM ('FABRIC', 'RAIL', 'ROD', 'COMPONENT', 'OTHER');

-- CreateEnum
CREATE TYPE "public"."OperationalStatus" AS ENUM ('WAITING', 'RELEASED', 'IN_PRODUCTION', 'OUTSOURCED', 'COMPLETED', 'CANCELED');

-- CreateEnum
CREATE TYPE "public"."ImportStatus" AS ENUM ('PREVIEWED', 'PROCESSING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "public"."IssueSeverity" AS ENUM ('ERROR', 'WARNING', 'INFO');

-- CreateTable
CREATE TABLE "public"."users" (
    "id" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "password_hash" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "last_access_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."roles" (
    "id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" VARCHAR(500),
    "system" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."permissions" (
    "id" UUID NOT NULL,
    "key" VARCHAR(100) NOT NULL,
    "resource" VARCHAR(50) NOT NULL,
    "action" VARCHAR(50) NOT NULL,
    "description" VARCHAR(300),

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."user_roles" (
    "user_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,

    CONSTRAINT "user_roles_pkey" PRIMARY KEY ("user_id","role_id")
);

-- CreateTable
CREATE TABLE "public"."role_permissions" (
    "role_id" UUID NOT NULL,
    "permission_id" UUID NOT NULL,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("role_id","permission_id")
);

-- CreateTable
CREATE TABLE "public"."refresh_tokens" (
    "id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."customers" (
    "id" UUID NOT NULL,
    "code" VARCHAR(40),
    "name" VARCHAR(160) NOT NULL,
    "trade_name" VARCHAR(160),
    "notes" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "external_id" VARCHAR(120),
    "source" VARCHAR(60),
    "integration_metadata" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."products" (
    "id" UUID NOT NULL,
    "sku" VARCHAR(60) NOT NULL,
    "description" VARCHAR(240) NOT NULL,
    "category" "public"."ProductCategory" NOT NULL,
    "unit" VARCHAR(20) NOT NULL,
    "default_lead_days" INTEGER,
    "notes" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "external_id" VARCHAR(120),
    "source" VARCHAR(60),
    "integration_metadata" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."materials" (
    "id" UUID NOT NULL,
    "code" VARCHAR(60) NOT NULL,
    "description" VARCHAR(240) NOT NULL,
    "type" "public"."MaterialType" NOT NULL,
    "unit" VARCHAR(20) NOT NULL,
    "notes" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "external_id" VARCHAR(120),
    "source" VARCHAR(60),
    "integration_metadata" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "materials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."orders" (
    "id" UUID NOT NULL,
    "number" VARCHAR(80) NOT NULL,
    "customer_id" UUID NOT NULL,
    "release_date" DATE NOT NULL,
    "due_date" DATE NOT NULL,
    "notes" TEXT,
    "source" VARCHAR(60),
    "external_id" VARCHAR(120),
    "integration_metadata" JSONB,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."order_items" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "unit_value" DECIMAL(14,2) NOT NULL,
    "status" "public"."OperationalStatus" NOT NULL DEFAULT 'RELEASED',
    "due_date" DATE,
    "production_start" TIMESTAMPTZ(3),
    "production_end" TIMESTAMPTZ(3),
    "billed_quantity" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "outsourced" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."order_item_materials" (
    "order_item_id" UUID NOT NULL,
    "material_id" UUID NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,
    "unit" VARCHAR(20) NOT NULL,

    CONSTRAINT "order_item_materials_pkey" PRIMARY KEY ("order_item_id","material_id")
);

-- CreateTable
CREATE TABLE "public"."production_events" (
    "id" UUID NOT NULL,
    "order_item_id" UUID NOT NULL,
    "previous_status" "public"."OperationalStatus",
    "new_status" "public"."OperationalStatus" NOT NULL,
    "note" TEXT,
    "user_id" UUID,
    "occurred_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "production_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."billing_entries" (
    "id" UUID NOT NULL,
    "order_item_id" UUID NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "amount" DECIMAL(14,2),
    "billed_at" TIMESTAMPTZ(3) NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "billing_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."outsourcings" (
    "id" UUID NOT NULL,
    "order_item_id" UUID NOT NULL,
    "supplier" VARCHAR(160),
    "sent_at" DATE,
    "expected_return" DATE,
    "returned_at" DATE,
    "notes" TEXT,

    CONSTRAINT "outsourcings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."production_capacities" (
    "id" UUID NOT NULL,
    "category" "public"."ProductCategory" NOT NULL,
    "date" DATE NOT NULL,
    "capacity" DECIMAL(12,3) NOT NULL,
    "unit" VARCHAR(20) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "production_capacities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."audit_logs" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "action" VARCHAR(80) NOT NULL,
    "entity" VARCHAR(80) NOT NULL,
    "entity_id" VARCHAR(80),
    "old_value" JSONB,
    "new_value" JSONB,
    "ip_address" VARCHAR(64),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."import_jobs" (
    "id" UUID NOT NULL,
    "file_name" VARCHAR(255) NOT NULL,
    "status" "public"."ImportStatus" NOT NULL DEFAULT 'PREVIEWED',
    "total_rows" INTEGER NOT NULL DEFAULT 0,
    "imported_rows" INTEGER NOT NULL DEFAULT 0,
    "source_hash" VARCHAR(64) NOT NULL,
    "preview" JSONB,
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(3),

    CONSTRAINT "import_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."import_issues" (
    "id" UUID NOT NULL,
    "import_id" UUID NOT NULL,
    "sheet" VARCHAR(100) NOT NULL,
    "row_number" INTEGER,
    "field" VARCHAR(100),
    "severity" "public"."IssueSeverity" NOT NULL,
    "code" VARCHAR(100) NOT NULL,
    "message" TEXT NOT NULL,
    "raw_value" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "import_issues_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."settings" (
    "key" VARCHAR(120) NOT NULL,
    "value" JSONB NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "settings_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "public"."users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "roles_name_key" ON "public"."roles"("name");

-- CreateIndex
CREATE UNIQUE INDEX "permissions_key_key" ON "public"."permissions"("key");

-- CreateIndex
CREATE UNIQUE INDEX "permissions_resource_action_key" ON "public"."permissions"("resource", "action");

-- CreateIndex
CREATE INDEX "refresh_tokens_user_id_expires_at_idx" ON "public"."refresh_tokens"("user_id", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "customers_code_key" ON "public"."customers"("code");

-- CreateIndex
CREATE INDEX "customers_name_idx" ON "public"."customers"("name");

-- CreateIndex
CREATE INDEX "customers_active_idx" ON "public"."customers"("active");

-- CreateIndex
CREATE UNIQUE INDEX "customers_source_external_id_key" ON "public"."customers"("source", "external_id");

-- CreateIndex
CREATE UNIQUE INDEX "products_sku_key" ON "public"."products"("sku");

-- CreateIndex
CREATE INDEX "products_description_idx" ON "public"."products"("description");

-- CreateIndex
CREATE INDEX "products_category_active_idx" ON "public"."products"("category", "active");

-- CreateIndex
CREATE UNIQUE INDEX "products_source_external_id_key" ON "public"."products"("source", "external_id");

-- CreateIndex
CREATE UNIQUE INDEX "materials_code_key" ON "public"."materials"("code");

-- CreateIndex
CREATE INDEX "materials_description_idx" ON "public"."materials"("description");

-- CreateIndex
CREATE INDEX "materials_type_active_idx" ON "public"."materials"("type", "active");

-- CreateIndex
CREATE UNIQUE INDEX "materials_source_external_id_key" ON "public"."materials"("source", "external_id");

-- CreateIndex
CREATE INDEX "orders_number_idx" ON "public"."orders"("number");

-- CreateIndex
CREATE INDEX "orders_customer_id_due_date_idx" ON "public"."orders"("customer_id", "due_date");

-- CreateIndex
CREATE INDEX "orders_due_date_archived_at_idx" ON "public"."orders"("due_date", "archived_at");

-- CreateIndex
CREATE UNIQUE INDEX "orders_source_external_id_key" ON "public"."orders"("source", "external_id");

-- CreateIndex
CREATE INDEX "order_items_order_id_idx" ON "public"."order_items"("order_id");

-- CreateIndex
CREATE INDEX "order_items_product_id_status_idx" ON "public"."order_items"("product_id", "status");

-- CreateIndex
CREATE INDEX "order_items_status_due_date_idx" ON "public"."order_items"("status", "due_date");

-- CreateIndex
CREATE INDEX "order_item_materials_material_id_idx" ON "public"."order_item_materials"("material_id");

-- CreateIndex
CREATE INDEX "production_events_order_item_id_occurred_at_idx" ON "public"."production_events"("order_item_id", "occurred_at");

-- CreateIndex
CREATE INDEX "billing_entries_order_item_id_billed_at_idx" ON "public"."billing_entries"("order_item_id", "billed_at");

-- CreateIndex
CREATE UNIQUE INDEX "outsourcings_order_item_id_key" ON "public"."outsourcings"("order_item_id");

-- CreateIndex
CREATE INDEX "outsourcings_expected_return_returned_at_idx" ON "public"."outsourcings"("expected_return", "returned_at");

-- CreateIndex
CREATE INDEX "production_capacities_date_idx" ON "public"."production_capacities"("date");

-- CreateIndex
CREATE UNIQUE INDEX "production_capacities_category_date_key" ON "public"."production_capacities"("category", "date");

-- CreateIndex
CREATE INDEX "audit_logs_entity_entity_id_created_at_idx" ON "public"."audit_logs"("entity", "entity_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_user_id_created_at_idx" ON "public"."audit_logs"("user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "import_jobs_source_hash_key" ON "public"."import_jobs"("source_hash");

-- CreateIndex
CREATE INDEX "import_jobs_status_created_at_idx" ON "public"."import_jobs"("status", "created_at");

-- CreateIndex
CREATE INDEX "import_issues_import_id_severity_idx" ON "public"."import_issues"("import_id", "severity");

-- AddForeignKey
ALTER TABLE "public"."user_roles" ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."user_roles" ADD CONSTRAINT "user_roles_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."role_permissions" ADD CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."role_permissions" ADD CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "public"."permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."orders" ADD CONSTRAINT "orders_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."orders" ADD CONSTRAINT "orders_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."orders" ADD CONSTRAINT "orders_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."order_items" ADD CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."order_items" ADD CONSTRAINT "order_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."order_item_materials" ADD CONSTRAINT "order_item_materials_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "public"."order_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."order_item_materials" ADD CONSTRAINT "order_item_materials_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "public"."materials"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."production_events" ADD CONSTRAINT "production_events_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "public"."order_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."production_events" ADD CONSTRAINT "production_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."billing_entries" ADD CONSTRAINT "billing_entries_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "public"."order_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."outsourcings" ADD CONSTRAINT "outsourcings_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "public"."order_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."audit_logs" ADD CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."import_jobs" ADD CONSTRAINT "import_jobs_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."import_issues" ADD CONSTRAINT "import_issues_import_id_fkey" FOREIGN KEY ("import_id") REFERENCES "public"."import_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
