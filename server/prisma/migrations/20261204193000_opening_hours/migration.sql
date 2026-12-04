-- AlterTable
ALTER TABLE "Business" ADD COLUMN "openingHours" JSONB NOT NULL DEFAULT '{"mode":"week","week":{"closed":false,"windows":[{"start":"09:00","end":"12:00"},{"start":"13:00","end":"18:00"}]},"days":{}}'::jsonb;
