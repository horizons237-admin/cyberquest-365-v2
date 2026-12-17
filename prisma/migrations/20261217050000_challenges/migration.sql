-- AlterTable
ALTER TABLE "labs" ADD COLUMN     "challenge" TEXT,
ADD COLUMN     "variant" INTEGER;

-- AlterTable
ALTER TABLE "submissions" ADD COLUMN     "hintsUsed" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "sameDay" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "lab_progress" (
    "userId" TEXT NOT NULL,
    "labId" TEXT NOT NULL,
    "hintsUsed" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lab_progress_pkey" PRIMARY KEY ("userId","labId")
);

-- AddForeignKey
ALTER TABLE "lab_progress" ADD CONSTRAINT "lab_progress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_progress" ADD CONSTRAINT "lab_progress_labId_fkey" FOREIGN KEY ("labId") REFERENCES "labs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

