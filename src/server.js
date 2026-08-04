const env = require("./config/env");
const app = require("./app");
const { connectDB, disconnectDB } = require("./config/db");
const { initFirebase } = require("./config/firebase");
const { validateCloudinaryConnection } = require("./services/storage.service");
const logger = require("./utils/logger");

let server;

async function bootstrap() {
  try {
    logger.info("Initializing CloudBox API...");

    // Initialize Firebase Admin SDK
    initFirebase();
    logger.info("✓ Firebase Admin initialized");

    // Connect to database
    await connectDB();
    logger.info("✓ Database connected");

    // Validate Cloudinary connection (non-blocking)
    validateCloudinaryConnection().then((isValid) => {
      if (isValid) {
        logger.info("✓ Cloudinary connection validated");
      } else {
        logger.warn("⚠ Cloudinary validation failed - uploads may not work");
      }
    }).catch((err) => {
      logger.error(`Cloudinary validation error: ${err.message}`);
    });

    server = app.listen(env.port, () => {
      logger.info(`✓ CloudBox API running on port ${env.port} [${env.nodeEnv}]`);
      logger.info(`API available at: http://localhost:${env.port}${env.apiPrefix}`);
    });
  } catch (err) {
    logger.error(`Failed to start server: ${err.message}`);
    logger.error(err.stack);
    process.exit(1);
  }
}

async function shutdown(signal) {
  logger.info(`${signal} received. Shutting down gracefully...`);
  if (server) {
    server.close(async () => {
      await disconnectDB();
      logger.info("Server closed. Bye!");
      process.exit(0);
    });
  } else {
    process.exit(0);
  }

  // Force-exit if shutdown hangs.
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("unhandledRejection", (reason) => {
  logger.error(`Unhandled Rejection: ${reason}`);
});
process.on("uncaughtException", (err) => {
  logger.error(`Uncaught Exception: ${err.stack || err}`);
  process.exit(1);
});

bootstrap();
