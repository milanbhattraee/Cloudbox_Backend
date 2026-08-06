-- CreateIndex
CREATE INDEX "files_category_idx" ON "files"("category");

-- CreateIndex
CREATE INDEX "files_mimeType_idx" ON "files"("mimeType");

-- CreateIndex
CREATE INDEX "files_createdAt_idx" ON "files"("createdAt" DESC);

-- CreateIndex
CREATE INDEX "files_uploadedBy_folderId_idx" ON "files"("uploadedBy", "folderId");

-- CreateIndex
CREATE INDEX "files_uploadedBy_category_idx" ON "files"("uploadedBy", "category");

-- CreateIndex
CREATE INDEX "files_uploadedBy_isDeleted_idx" ON "files"("uploadedBy", "isDeleted");
