const { decodeJwt, errors } = require('jose');
const { AuthenticationError, InsufficientPermissionsError, AppError } = require('../errors/AppError');
const { fromLocalClaims, fromAuth0Claims } = require('./principal');

/**
 * Translates jose validation errors into controlled HTTP 401 responses.
 * Each failure has its own code so tests can prove WHY a token was rejected.
 */
function mapTokenError(err) {
  if (err instanceof AppError) return err;
  if (err instanceof errors.JWTExpired) {
    return new AuthenticationError(`Token expired (exp=${new Date(err.payload.exp * 1000).toISOString()})`, 'TOKEN_EXPIRED');
  }
  if (err instanceof errors.JWSSignatureVerificationFailed) {
    return new AuthenticationError('Invalid token signature: the token was modified or signed with another key', 'INVALID_SIGNATURE');
  }
  if (err instanceof errors.JWKSNoMatchingKey) {
    return new AuthenticationError('No public key matches the token "kid" (JWKS)', 'INVALID_SIGNATURE');
  }
  if (err instanceof errors.JWTClaimValidationFailed) {
    return new AuthenticationError(`Invalid "${err.claim}" claim: ${err.reason}`, `INVALID_CLAIM_${String(err.claim).toUpperCase()}`);
  }
  if (err instanceof errors.JOSEAlgNotAllowed) {
    return new AuthenticationError('Token signing algorithm not allowed', 'ALGORITHM_NOT_ALLOWED');
  }
  if (err instanceof errors.JWKSTimeout || err.code === 'ERR_JOSE_GENERIC' || err.name === 'TypeError') {
    return new AppError('The identity provider (JWKS endpoint) is unreachable', 503, 'IDP_UNAVAILABLE');
  }
  return new AuthenticationError('Malformed token', 'MALFORMED_TOKEN');
}

function extractBearer(req) {
  const header = req.get('authorization');
  if (!header) throw new AuthenticationError('Authentication required: send "Authorization: Bearer <token>"', 'TOKEN_MISSING');
  const [scheme, token, extra] = header.split(' ');
  if (!/^Bearer$/i.test(scheme) || !token || extra) {
    throw new AuthenticationError('Authorization header must use the "Bearer <token>" scheme', 'MALFORMED_AUTH_HEADER');
  }
  return token;
}

/**
 * AUTHENTICATION middleware (who is calling?).
 * 1. Reads the bearer token.
 * 2. Reads "iss" WITHOUT trusting it, only to select the verifier.
 * 3. Fully verifies the token with the selected verifier (signature, exp, iss, aud).
 * 4. Rejects revoked tokens (logout).
 * 5. Attaches req.user (principal) and req.auth (verified header + claims).
 */
function createAuthenticate({ localJwt, auth0Verifier, revocationList, rolesClaim }) {
  return async function authenticate(req, _res, next) {
    try {
      const token = extractBearer(req);
      let unverifiedIss;
      try { unverifiedIss = decodeJwt(token).iss; } catch { throw new AuthenticationError('Malformed token', 'MALFORMED_TOKEN'); }

      let verified; let principal; let tokenType;
      if (unverifiedIss === localJwt.issuer) {
        verified = await localJwt.verify(token);
        principal = fromLocalClaims(verified.payload);
        tokenType = 'local-jwt';
      } else if (auth0Verifier.enabled && unverifiedIss === auth0Verifier.issuer) {
        verified = await auth0Verifier.verify(token);
        principal = fromAuth0Claims(verified.payload, rolesClaim);
        tokenType = 'auth0-access-token';
      } else {
        throw new AuthenticationError(`Untrusted token issuer: ${unverifiedIss || '(none)'}`, 'INVALID_CLAIM_ISS');
      }

      if (revocationList.isRevoked(token)) {
        throw new AuthenticationError('Token has been revoked (the session was closed with logout)', 'TOKEN_REVOKED');
      }

      req.user = principal;
      req.auth = { tokenType, token, header: verified.protectedHeader, claims: verified.payload };
      next();
    } catch (err) {
      next(mapTokenError(err));
    }
  };
}

/**
 * AUTHORIZATION middleware (is the caller allowed?).
 * Always runs AFTER authenticate. Missing permission => 403 (not 401).
 */
function requirePermissions(...required) {
  return function authorize(req, _res, next) {
    if (!req.user) return next(new AuthenticationError('Authentication required', 'TOKEN_MISSING'));
    const granted = req.user.permissions || [];
    const missing = required.filter((p) => !granted.includes(p));
    if (missing.length) {
      return next(new InsufficientPermissionsError(
        `Role ${req.user.role} is authenticated but lacks permission: ${missing.join(', ')}`,
        { required, missing, role: req.user.role },
      ));
    }
    next();
  };
}

module.exports = { createAuthenticate, requirePermissions, mapTokenError, extractBearer };
