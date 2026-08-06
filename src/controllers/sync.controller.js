const { prisma } = require('../config/db');

/**
 * Get sync settings for the authenticated user
 */
const getSyncSettings = async (req, res) => {
  try {
    const userId = req.user.id;

    let settings = await prisma.syncSettings.findUnique({
      where: { userId },
    });

    // Create default settings if none exist
    if (!settings) {
      settings = await prisma.syncSettings.create({
        data: {
          userId,
          syncEnabled: false,
          syncDocuments: true,
          syncDownloads: true,
          syncPictures: false,
          syncVideos: false,
          syncMusic: false,
          syncOnWifiOnly: true,
          autoSync: true,
          syncInterval: 300,
        },
      });
    }

    res.status(200).json({
      success: true,
      data: {
        settings,
      },
    });
  } catch (error) {
    console.error('Get sync settings error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get sync settings',
      error: error.message,
    });
  }
};

/**
 * Update sync settings for the authenticated user
 */
const updateSyncSettings = async (req, res) => {
  try {
    const userId = req.user.id;
    const {
      syncEnabled,
      syncDocuments,
      syncDownloads,
      syncPictures,
      syncVideos,
      syncMusic,
      syncOnWifiOnly,
      autoSync,
      syncInterval,
    } = req.body;

    const updateData = {};
    if (syncEnabled !== undefined) updateData.syncEnabled = syncEnabled;
    if (syncDocuments !== undefined) updateData.syncDocuments = syncDocuments;
    if (syncDownloads !== undefined) updateData.syncDownloads = syncDownloads;
    if (syncPictures !== undefined) updateData.syncPictures = syncPictures;
    if (syncVideos !== undefined) updateData.syncVideos = syncVideos;
    if (syncMusic !== undefined) updateData.syncMusic = syncMusic;
    if (syncOnWifiOnly !== undefined) updateData.syncOnWifiOnly = syncOnWifiOnly;
    if (autoSync !== undefined) updateData.autoSync = autoSync;
    if (syncInterval !== undefined) updateData.syncInterval = syncInterval;

    const settings = await prisma.syncSettings.upsert({
      where: { userId },
      update: updateData,
      create: {
        userId,
        syncEnabled: syncEnabled ?? false,
        syncDocuments: syncDocuments ?? true,
        syncDownloads: syncDownloads ?? true,
        syncPictures: syncPictures ?? false,
        syncVideos: syncVideos ?? false,
        syncMusic: syncMusic ?? false,
        syncOnWifiOnly: syncOnWifiOnly ?? true,
        autoSync: autoSync ?? true,
        syncInterval: syncInterval ?? 300,
      },
    });

    res.status(200).json({
      success: true,
      data: {
        settings,
      },
    });
  } catch (error) {
    console.error('Update sync settings error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update sync settings',
      error: error.message,
    });
  }
};

/**
 * Get all files with sync metadata for comparison
 */
const getSyncFiles = async (req, res) => {
  try {
    const userId = req.user.id;

    const files = await prisma.file.findMany({
      where: {
        uploadedBy: userId,
        isDeleted: false,
      },
      select: {
        id: true,
        originalName: true,
        size: true,
        sha256Hash: true,
        localPath: true,
        modifiedAt: true,
        syncStatus: true,
        deviceId: true,
        version: true,
        createdAt: true,
        updatedAt: true,
        path: true,
      },
      orderBy: {
        updatedAt: 'desc',
      },
    });

    res.status(200).json({
      success: true,
      data: {
        files,
        count: files.length,
      },
    });
  } catch (error) {
    console.error('Get sync files error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get sync files',
      error: error.message,
    });
  }
};

/**
 * Update sync status after sync operation
 */
const updateSyncStatus = async (req, res) => {
  try {
    const userId = req.user.id;
    const {
      lastSyncAt,
      totalFilesSynced,
      uploadsPending,
      downloadsPending,
      syncInProgress,
    } = req.body;

    const updateData = {};
    if (lastSyncAt !== undefined) updateData.lastSyncAt = new Date(lastSyncAt);
    if (totalFilesSynced !== undefined) updateData.totalFilesSynced = totalFilesSynced;
    if (uploadsPending !== undefined) updateData.uploadsPending = uploadsPending;
    if (downloadsPending !== undefined) updateData.downloadsPending = downloadsPending;
    if (syncInProgress !== undefined) updateData.syncInProgress = syncInProgress;

    const settings = await prisma.syncSettings.update({
      where: { userId },
      data: updateData,
    });

    res.status(200).json({
      success: true,
      data: {
        settings,
      },
    });
  } catch (error) {
    console.error('Update sync status error:', error);

    // If sync settings don't exist, create them first
    if (error.code === 'P2025') {
      try {
        const settings = await prisma.syncSettings.create({
          data: {
            userId: req.user.id,
            syncEnabled: false,
            lastSyncAt: lastSyncAt ? new Date(lastSyncAt) : null,
            totalFilesSynced: totalFilesSynced ?? 0,
            uploadsPending: uploadsPending ?? 0,
            downloadsPending: downloadsPending ?? 0,
            syncInProgress: syncInProgress ?? false,
          },
        });

        return res.status(200).json({
          success: true,
          data: {
            settings,
          },
        });
      } catch (createError) {
        console.error('Failed to create sync settings:', createError);
      }
    }

    res.status(500).json({
      success: false,
      message: 'Failed to update sync status',
      error: error.message,
    });
  }
};

/**
 * Check for conflicts between local and server files
 */
const checkConflicts = async (req, res) => {
  try {
    const userId = req.user.id;
    const { localFiles } = req.body; // Array of { sha256Hash, localPath, modifiedAt }

    if (!Array.isArray(localFiles)) {
      return res.status(400).json({
        success: false,
        message: 'localFiles must be an array',
      });
    }

    const conflicts = [];

    for (const localFile of localFiles) {
      const serverFile = await prisma.file.findFirst({
        where: {
          uploadedBy: userId,
          localPath: localFile.localPath,
          isDeleted: false,
        },
      });

      if (serverFile) {
        // Check if hashes differ (indicating different content)
        if (serverFile.sha256Hash !== localFile.sha256Hash) {
          const localModified = new Date(localFile.modifiedAt);
          const serverModified = serverFile.modifiedAt || serverFile.updatedAt;

          conflicts.push({
            localPath: localFile.localPath,
            localHash: localFile.sha256Hash,
            localModifiedAt: localModified,
            serverHash: serverFile.sha256Hash,
            serverModifiedAt: serverModified,
            resolution: localModified > serverModified ? 'upload_local' : 'download_server',
          });
        }
      }
    }

    res.status(200).json({
      success: true,
      data: {
        conflicts,
        count: conflicts.length,
      },
    });
  } catch (error) {
    console.error('Check conflicts error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to check conflicts',
      error: error.message,
    });
  }
};

module.exports = {
  getSyncSettings,
  updateSyncSettings,
  getSyncFiles,
  updateSyncStatus,
  checkConflicts,
};
