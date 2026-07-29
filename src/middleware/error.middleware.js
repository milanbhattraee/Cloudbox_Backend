const ApiError = require("../utils/apiError");
const logger = require("../utils/logger");
const env = require("../config/env");

function notFoundHandler(req, res, next) {
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
}

// Maps known Prisma error codes to friendly ApiErrors.
function mapPrismaError(err) {
  if (err.code === "P2002") {
    const target = err.meta?.target;
    return ApiError.conflict(
      `A record with the same ${Array.isArray(target) ? target.join(", ") : "value"} already exists`
    );
  }
  if (err.code === "P2025") {
    return ApiError.notFound("Record not found");
  }
  if (err.code === "P2003") {
    return ApiError.badRequest("Invalid reference to a related record");
  }
  return null;
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let error = err;

  if (err.code && err.code.startsWith?.("P2")) {
    error = mapPrismaError(err) || error;
  }

  if (!(error instanceof ApiError)) {
    logger.error(err);
    error = ApiError.internal(
      env.nodeEnv === "production" ? "Something went wrong" : err.message
    );
  } else if (error.statusCode >= 500) {
    logger.error(err);
  }

  const response = {
    success: false,
    message: error.message,
    code: error.code,
  };

  if (error.details) response.details = error.details;
  if (env.nodeEnv !== "production" && err.stack) response.stack = err.stack;

  res.status(error.statusCode || 500).json(response);
}

module.exports = { notFoundHandler, errorHandler };
