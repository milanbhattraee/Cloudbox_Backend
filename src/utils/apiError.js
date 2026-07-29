class ApiError extends Error {
  /**
   * @param {number} statusCode - HTTP status code
   * @param {string} message - Human readable error message
   * @param {object} [options]
   * @param {string} [options.code] - Machine readable error code
   * @param {any} [options.details] - Extra details (e.g. validation errors)
   */
  constructor(statusCode, message, { code, details } = {}) {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
    this.code = code || defaultCodeForStatus(statusCode);
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }

  static badRequest(message, details) {
    return new ApiError(400, message, { code: "BAD_REQUEST", details });
  }
  static unauthorized(message = "Unauthorized") {
    return new ApiError(401, message, { code: "UNAUTHORIZED" });
  }
  static forbidden(message = "Forbidden") {
    return new ApiError(403, message, { code: "FORBIDDEN" });
  }
  static notFound(message = "Resource not found") {
    return new ApiError(404, message, { code: "NOT_FOUND" });
  }
  static conflict(message = "Conflict") {
    return new ApiError(409, message, { code: "CONFLICT" });
  }
  static payloadTooLarge(message = "Payload too large") {
    return new ApiError(413, message, { code: "PAYLOAD_TOO_LARGE" });
  }
  static unsupportedMediaType(message = "Unsupported file type") {
    return new ApiError(415, message, { code: "UNSUPPORTED_MEDIA_TYPE" });
  }
  static internal(message = "Internal server error") {
    return new ApiError(500, message, { code: "INTERNAL_ERROR" });
  }
}

function defaultCodeForStatus(statusCode) {
  const map = {
    400: "BAD_REQUEST",
    401: "UNAUTHORIZED",
    403: "FORBIDDEN",
    404: "NOT_FOUND",
    409: "CONFLICT",
    413: "PAYLOAD_TOO_LARGE",
    415: "UNSUPPORTED_MEDIA_TYPE",
    500: "INTERNAL_ERROR",
  };
  return map[statusCode] || "ERROR";
}

module.exports = ApiError;
