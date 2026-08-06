-- AlterTable
ALTER TABLE "files" ADD COLUMN     "deviceId" TEXT,
ADD COLUMN     "localPath" TEXT,
ADD COLUMN     "modifiedAt" TIMESTAMP(3),
ADD COLUMN     "sha256Hash" TEXT,
ADD COLUMN     "syncStatus" TEXT DEFAULT 'synced',
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "sync_settings" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "syncEnabled" BOOLEAN NOT NULL DEFAULT false,
    "syncDocuments" BOOLEAN NOT NULL DEFAULT true,
    "syncDownloads" BOOLEAN NOT NULL DEFAULT true,
    "syncPictures" BOOLEAN NOT NULL DEFAULT false,
    "syncVideos" BOOLEAN NOT NULL DEFAULT false,
    "syncMusic" BOOLEAN NOT NULL DEFAULT false,
    "customFolders" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "lastSyncAt" TIMESTAMP(3),
    "totalFilesSynced" INTEGER NOT NULL DEFAULT 0,
    "uploadsPending" INTEGER NOT NULL DEFAULT 0,
    "downloadsPending" INTEGER NOT NULL DEFAULT 0,
    "syncInProgress" BOOLEAN NOT NULL DEFAULT false,
    "syncOnWifiOnly" BOOLEAN NOT NULL DEFAULT true,
    "syncOnBattery" BOOLEAN NOT NULL DEFAULT true,
    "autoSync" BOOLEAN NOT NULL DEFAULT true,
    "syncInterval" INTEGER NOT NULL DEFAULT 300,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sync_settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sync_settings_userId_key" ON "sync_settings"("userId");

-- CreateIndex
CREATE INDEX "files_sha256Hash_idx" ON "files"("sha256Hash");

-- CreateIndex
CREATE INDEX "files_syncStatus_idx" ON "files"("syncStatus");

-- AddForeignKey
ALTER TABLE "sync_settings" ADD CONSTRAINT "sync_settings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
