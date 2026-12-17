-- CreateEnum
CREATE TYPE "Role" AS ENUM ('USER', 'ADMIN');

-- CreateEnum
CREATE TYPE "Category" AS ENUM ('WEB', 'IA_LLM', 'AGENTS', 'CICD', 'CLOUD', 'CRYPTO_RESEAU', 'AUTRES');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "pseudo" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "avatarUrl" TEXT,
    "role" "Role" NOT NULL DEFAULT 'USER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "labs" (
    "id" TEXT NOT NULL,
    "dayOfYear" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "dayOfMonth" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "category" "Category" NOT NULL,
    "difficulty" INTEGER NOT NULL,
    "xp" INTEGER NOT NULL,
    "unlockAt" TIMESTAMP(3) NOT NULL,
    "maxScore" INTEGER NOT NULL DEFAULT 100,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "labs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "submissions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "labId" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "xpEarned" INTEGER NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "monthly_scores" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "xp" INTEGER NOT NULL DEFAULT 0,
    "labsDone" INTEGER NOT NULL DEFAULT 0,
    "rank" INTEGER,

    CONSTRAINT "monthly_scores_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_pseudo_key" ON "users"("pseudo");

-- CreateIndex
CREATE INDEX "users_pseudo_idx" ON "users"("pseudo");

-- CreateIndex
CREATE UNIQUE INDEX "labs_dayOfYear_key" ON "labs"("dayOfYear");

-- CreateIndex
CREATE INDEX "labs_month_idx" ON "labs"("month");

-- CreateIndex
CREATE INDEX "labs_unlockAt_idx" ON "labs"("unlockAt");

-- CreateIndex
CREATE INDEX "labs_category_idx" ON "labs"("category");

-- CreateIndex
CREATE INDEX "submissions_userId_idx" ON "submissions"("userId");

-- CreateIndex
CREATE INDEX "submissions_labId_idx" ON "submissions"("labId");

-- CreateIndex
CREATE INDEX "submissions_submittedAt_idx" ON "submissions"("submittedAt");

-- CreateIndex
CREATE UNIQUE INDEX "submissions_userId_labId_key" ON "submissions"("userId", "labId");

-- CreateIndex
CREATE INDEX "monthly_scores_year_month_rank_idx" ON "monthly_scores"("year", "month", "rank");

-- CreateIndex
CREATE INDEX "monthly_scores_year_month_xp_idx" ON "monthly_scores"("year", "month", "xp");

-- CreateIndex
CREATE UNIQUE INDEX "monthly_scores_userId_year_month_key" ON "monthly_scores"("userId", "year", "month");

-- AddForeignKey
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_labId_fkey" FOREIGN KEY ("labId") REFERENCES "labs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "monthly_scores" ADD CONSTRAINT "monthly_scores_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

