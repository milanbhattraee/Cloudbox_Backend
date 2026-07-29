class ApiResponse {
  static success(res, { statusCode = 200, message = "Success", data = null, meta } = {}) {
    const body = { success: true, message, data };
    if (meta) body.meta = meta;
    return res.status(statusCode).json(body);
  }

  static created(res, { message = "Created", data = null } = {}) {
    return ApiResponse.success(res, { statusCode: 201, message, data });
  }
}

module.exports = ApiResponse;
