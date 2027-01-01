-- CreateEnum
CREATE TYPE "SupportTopic" AS ENUM ('QUESTION', 'PASSWORD_RESET');

-- CreateEnum
CREATE TYPE "SupportStatus" AS ENUM ('OPEN', 'RESOLVED');

-- CreateTable
CREATE TABLE "support_messages" (
    "id" TEXT NOT NULL,
    "topic" "SupportTopic" NOT NULL DEFAULT 'QUESTION',
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "message" TEXT NOT NULL,
    "status" "SupportStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "support_messages_status_createdAt_idx" ON "support_messages"("status", "createdAt");
