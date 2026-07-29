const { PrismaClient } = require("@prisma/client");
const logger = require("../utils/logger");

// Reuse a single PrismaClient instance across the app (and across
// hot-reloads in dev) to avoid exhausting DB connections.
const globalForPrisma = globalThis;

const prisma =
  globalForPrisma.prisma ||
  new PrismaClient({
    log:
      process.env.NODE_ENV === "production"
        ? ["error", "warn"]
        : ["query", "error", "warn"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

async function connectDB() {
  await prisma.$connect();
  logger.info("Connected to PostgreSQL via Prisma");
}

async function disconnectDB() {
  await prisma.$disconnect();
}

module.exports = { prisma, connectDB, disconnectDB };
