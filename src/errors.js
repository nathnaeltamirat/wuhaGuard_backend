class ApiError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    Object.assign(this, { status, code, fields });
  }
}
const notFound = () => new ApiError(404, 'NOT_FOUND', 'No matching record.');
const invalidStatus = () => new ApiError(409, 'INVALID_STATUS', 'This status change is not allowed.');
function parse(schema, value) {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const fields = {};
  for (const issue of result.error.issues) fields[issue.path.join('.') || 'body'] = issue.message;
  throw new ApiError(400, 'VALIDATION_ERROR', 'Check the highlighted fields.', fields);
}
module.exports = { ApiError, notFound, invalidStatus, parse };
