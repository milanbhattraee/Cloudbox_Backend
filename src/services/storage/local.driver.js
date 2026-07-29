const fs = require("fs/promises");
const fssync = require("fs");
const path = require("path");
const env = require("../../config/env");
const logger = require("../../utils/logger");

function absolute(key) {
  return path.join(env.uploadRoot, key);
}

/**
 * No-op: Multer's diskStorage engine has already streamed the file to
 * `key` under uploadRoot by the time this is called. Kept for interface
 * parity with the S3 driver, which does the actual upload here.
 */
async function persist() {}

/** Deletes a file from disk. Silently ignores "file already gone". */
async function remove(key) {
  try {
    await fs.unlink(absolute(key));
  } catch (err) {
    if (err.code !== "ENOENT") {
      logger.error(`Failed to delete file from disk: ${key} - ${err.message}`);
      throw err;
    }
  }
}

async function exists(key) {
  return fssync.existsSync(absolute(key));
}

async function size(key) {
  const stats = await fs.stat(absolute(key));
  return BigInt(stats.size);
}

/** The controller streams the file straight off disk via res.download(). */
async function getDownloadDescriptor(key) {
  return { type: "file", absolutePath: absolute(key) };
}

module.exports = { name: "local", persist, remove, exists, size, getDownloadDescriptor };
