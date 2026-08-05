/*
  Warnings:

  - A unique constraint covering the columns `[publicId]` on the table `files` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "files" ADD COLUMN     "publicId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "files_publicId_key" ON "files"("publicId");
