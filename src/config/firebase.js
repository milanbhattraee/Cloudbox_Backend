const admin = require("firebase-admin");
const fs = require("fs");
const path = require("path");
const logger = require("../utils/logger");

let initialized = false;

function initFirebase() {
  if (initialized) return admin;

  let credential;

  if (process.env.FIREBASE_SERVICE_ACCOUNT_PATH) {
    const resolvedPath = path.resolve(process.env.FIREBASE_SERVICE_ACCOUNT_PATH);
    if (!fs.existsSync(resolvedPath)) {
      throw new Error(
        `Firebase service account file not found at ${resolvedPath}. ` +
          `Set FIREBASE_SERVICE_ACCOUNT_PATH correctly or use inline env vars instead.`
      );
    }
    const serviceAccount = JSON.parse(fs.readFileSync(resolvedPath, "utf-8"));
    credential = admin.credential.cert(serviceAccount);
  } else if (
    process.env.FIREBASE_PROJECT_ID &&
    process.env.FIREBASE_CLIENT_EMAIL &&
    process.env.FIREBASE_PRIVATE_KEY
  ) {
    credential = admin.credential.cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      // .env files store literal \n, convert to real newlines
      privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n"),
    });
  } else {
    throw new Error(
      "Firebase credentials are not configured. Set FIREBASE_SERVICE_ACCOUNT_PATH " +
        "or FIREBASE_PROJECT_ID/FIREBASE_CLIENT_EMAIL/FIREBASE_PRIVATE_KEY in your .env file."
    );
  }

  admin.initializeApp({ credential });
  initialized = true;
  logger.info("Firebase Admin SDK initialized");
  return admin;
}

module.exports = { initFirebase, admin };
