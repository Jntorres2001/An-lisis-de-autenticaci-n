// Controlled business errors (each one with its HTTP status code)
class AppError extends Error {
  constructor(message, status = 400, code = 'APP_ERROR', extra = {}) {
    super(message);
    this.name = this.constructor.name;
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}
class ValidationError extends AppError { constructor(m, e) { super(m, 400, 'VALIDATION_ERROR', e); } }
class NotFoundError extends AppError { constructor(m, e) { super(m, 404, 'NOT_FOUND', e); } }
class AccessDeniedError extends AppError { constructor(m, e) { super(m, 403, 'ACCESS_DENIED', e); } }
class InsufficientStockError extends AppError { constructor(m, e) { super(m, 409, 'INSUFFICIENT_STOCK', e); } }
class PaymentError extends AppError { constructor(m, e) { super(m, 402, 'PAYMENT_FAILED', e); } }
class CircuitOpenError extends AppError { constructor(m, e) { super(m, 503, 'CIRCUIT_OPEN', e); } }
class SimulatedError extends AppError { constructor(m, e) { super(m, 500, 'SIMULATED_ERROR', e); } }

// 401: the caller is not authenticated (missing, malformed, expired, tampered or revoked token).
// RFC 6750 requires a WWW-Authenticate header describing the problem.
class AuthenticationError extends AppError {
  constructor(message, code = 'UNAUTHENTICATED', extra = {}) {
    super(message, 401, code, extra);
    const error = code === 'TOKEN_MISSING' ? '' : ', error="invalid_token"';
    this.headers = { 'WWW-Authenticate': `Bearer realm="ecommerce-api"${error}, error_description="${message.replace(/"/g, "'")}"` };
  }
}
// 403: the caller IS authenticated but lacks the permission required by the resource.
class InsufficientPermissionsError extends AppError {
  constructor(message, extra = {}) {
    super(message, 403, 'INSUFFICIENT_PERMISSIONS', extra);
    this.headers = { 'WWW-Authenticate': `Bearer realm="ecommerce-api", error="insufficient_scope", scope="${(extra.required || []).join(' ')}"` };
  }
}

// Translation of PostgreSQL errors into understandable errors
function fromPg(err) {
  switch (err.code) {
    case '23503': return new AppError('Foreign key violation: the record is related to others or the reference does not exist.', 409, 'FK_VIOLATION', { constraint: err.constraint });
    case '23514': return new AppError(`CHECK constraint violation (${err.constraint}).`, 409, 'CHECK_VIOLATION', { constraint: err.constraint });
    case '23505': return new AppError(`Duplicate value (${err.constraint}).`, 409, 'UNIQUE_VIOLATION', { constraint: err.constraint });
    case '23502': return new AppError(`Required field is empty (${err.column}).`, 400, 'NOT_NULL_VIOLATION');
    case '22P02': return new AppError('Invalid data format.', 400, 'INVALID_TEXT');
    default: return null;
  }
}

module.exports = {
  AppError, ValidationError, NotFoundError, AccessDeniedError, InsufficientStockError,
  PaymentError, CircuitOpenError, SimulatedError, fromPg,
  AuthenticationError, InsufficientPermissionsError,
};
