const env = require("./config/env");
const app = require("./app");
const { connectDB, disconnectDB } = require("./config/db");
const { initFirebase } = require("./config/firebase");
const logger = require("./utils/logger");

let server;

async function bootstrap() {
  try {
    initFirebase();
    await connectDB();

    server = app.listen(env.port, () => {
      logger.info(`CloudBox API running on port ${env.port} [${env.nodeEnv}]`);
    });
  } catch (err) {
    logger.error(`Failed to start server: ${err.message}`);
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
