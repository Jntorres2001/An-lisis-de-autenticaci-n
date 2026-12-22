const crypto = require('crypto');
const { SignJWT, jwtVerify } = require('jose');

/**
 * Locally issued JSON Web Tokens (the application is the token ISSUER).
 *
 * Algorithm: HS256 (HMAC-SHA256) with a shared secret (JWT_SECRET).
 *   signature = HMAC_SHA256(base64url(header) + "." + base64url(payload), JWT_SECRET)
 * Anyone can base64url-decode header and payload, but changing a single byte of
 * either one produces a different HMAC, so the backend rejects the token.
 *
 * Registered claims written by issue():
 *   sub  subject (unique user id, e.g. "google|1034...", "github|5521...")
 *   iss  issuer (JWT_ISSUER)            aud  audience (JWT_AUDIENCE)
 *   iat  issued-at (epoch seconds)      exp  expiration (epoch seconds)
 *   jti  unique token id
 * Private claims: name, email, picture, provider, role, permissions.
 */
class LocalJwtService {
  constructor({ secret, issuer, audience, ttlSeconds = 900 }) {
    if (!secret || secret.length < 32) {
      throw new Error('JWT_SECRET is missing or shorter than 32 characters (see .env.example)');
    }
    this.key = new TextEncoder().encode(secret);
    this.issuer = issuer;
    this.audience = audience;
    this.ttlSeconds = ttlSeconds;
    this.algorithm = 'HS256';
  }

  /**
   * Issues a signed JWT for an authenticated principal.
   * ttlSeconds <= 0 creates an already-expired token (used only by the automated security tests).
   */
  async issue(principal, { ttlSeconds = this.ttlSeconds } = {}) {
    const now = Math.floor(Date.now() / 1000);
    const iat = ttlSeconds > 0 ? now : now + ttlSeconds - 60;
    const exp = now + ttlSeconds;
    const jti = crypto.randomUUID();
    const token = await new SignJWT({
      name: principal.name,
      email: principal.email,
      picture: principal.picture,
      username: principal.username,
      provider: principal.provider,
      role: principal.role,
      permissions: principal.permissions,
    })
      .setProtectedHeader({ alg: this.algorithm, typ: 'JWT' })
      .setSubject(principal.sub)
      .setIssuer(this.issuer)
      .setAudience(this.audience)
      .setIssuedAt(iat)
      .setExpirationTime(exp)
      .setJti(jti)
      .sign(this.key);
    return { token, jti, iat, exp, expiresIn: ttlSeconds };
  }

  /**
   * Full validation: signature (HS256 only, "alg":"none" or RS/ES are rejected),
   * exp (expiration), iss (issuer) and aud (audience), plus required claims.
   * Throws a jose error that the authentication middleware maps to HTTP 401.
   */
  async verify(token) {
    const { payload, protectedHeader } = await jwtVerify(token, this.key, {
      algorithms: [this.algorithm],
      issuer: this.issuer,
      audience: this.audience,
      requiredClaims: ['sub', 'iat', 'exp', 'jti'],
      clockTolerance: 5, // seconds of tolerated clock skew
    });
    return { payload, protectedHeader };
  }
}

module.exports = LocalJwtService;
