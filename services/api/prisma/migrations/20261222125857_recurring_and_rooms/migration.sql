-- AlterTable
ALTER TABLE "Meeting" ADD COLUMN     "personal" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "recurrence" TEXT;
