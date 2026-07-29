const ApiError = require("../utils/apiError");

/**
 * Validates req.body / req.params / req.query against zod schemas.
 * Usage: validate({ body: mySchema, params: idParamSchema })
 */
const validate = (schemas) => (req, res, next) => {
  try {
    if (schemas.body) req.body = schemas.body.parse(req.body);
    if (schemas.params) req.params = schemas.params.parse(req.params);
    if (schemas.query) req.query = schemas.query.parse(req.query);
    next();
  } catch (err) {
    if (err.errors) {
      const details = err.errors.map((e) => ({
        field: e.path.join("."),
        message: e.message,
      }));
      return next(ApiError.badRequest("Validation failed", details));
    }
    next(err);
  }
};

module.exports = validate;
