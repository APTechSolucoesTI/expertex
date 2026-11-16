CREATE TYPE "OutsourcingPreparation" AS ENUM ('CUTTING', 'SENT');
ALTER TABLE "outsourcings" ADD COLUMN "stage" "OutsourcingPreparation" NOT NULL DEFAULT 'SENT';
