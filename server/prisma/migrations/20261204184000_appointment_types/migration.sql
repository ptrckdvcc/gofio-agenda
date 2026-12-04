-- CreateTable
CREATE TABLE "AppointmentType" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "durationMinutes" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppointmentType_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "Business" ADD COLUMN "address" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "Appointment" ADD COLUMN "durationMinutes" INTEGER NOT NULL DEFAULT 60;
ALTER TABLE "Appointment" ADD COLUMN "appointmentTypeId" TEXT;

-- Seed default address for existing businesses (idempotent for empty address).
UPDATE "Business"
SET "address" = 'Calle Joaquin Costa 16, 35077'
WHERE "address" = '';

-- CreateIndex
CREATE INDEX "AppointmentType_businessId_sortOrder_idx" ON "AppointmentType"("businessId", "sortOrder");

-- AddForeignKey
ALTER TABLE "AppointmentType" ADD CONSTRAINT "AppointmentType_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_appointmentTypeId_fkey" FOREIGN KEY ("appointmentTypeId") REFERENCES "AppointmentType"("id") ON DELETE SET NULL ON UPDATE CASCADE;
