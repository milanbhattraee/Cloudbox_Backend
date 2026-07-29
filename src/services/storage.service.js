const env = require("../config/env");
const localDriver = require("./storage/local.driver");
const s3Driver = require("./storage/s3.driver");

/**
 * Facade over the two storage backends. Everything else in the app talks
 * to this module and never imports a driver directly, so switching
 * STORAGE_DRIVER between "local" and "s3" requires no other code changes.
 *
 * Interface (all async):
 *   persist(multerFile)                      -> ensures the uploaded bytes are durably stored
 *   remove(key)                               -> deletes the object, ignores "already gone"
 *   exists(key)                               -> boolean
 *   size(key)                                 -> BigInt bytes
 *   getDownloadDescriptor(key, meta)           -> { type: "file", absolutePath }
 *                                                 | { type: "redirect", url }
 */
const driver = env.storageDriver === "s3" ? s3Driver : localDriver;

module.exports = driver;
