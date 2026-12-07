-- AlterTable
ALTER TABLE "AppointmentType" ADD COLUMN "specialistIds" TEXT[] DEFAULT ARRAY[]::TEXT[];
