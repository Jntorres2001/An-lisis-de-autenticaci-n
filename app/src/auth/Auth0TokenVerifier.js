const { createRemoteJWKSet, jwtVerify } = require('jose');

/**
 * Validation of ACCESS TOKENS issued by Auth0 for this API.
 *
 * Auth0 signs with RS256 (asymmetric). The backend never knows Auth0's private key;
 * it downloads the public keys from the JWKS endpoint
 *   https://<AUTH0_DOMAIN>/.well-known/jwks.json
 * selects the key by the "kid" of the token header (keys are cached and rotated
 * automatically by jose), and verifies:
 *   - signature (RS256 only)
 *   - iss === "https://<AUTH0_DOMAIN>/"
 *   - aud contains AUTH0_AUDIENCE (the API identifier configured in Auth0)
 *   - exp / iat
 */
class Auth0TokenVerifier {
  constructor({ domain, audience }) {
    this.enabled = Boolean(domain && audience);
    if (!this.enabled) return;
    this.issuer = `https://${domain}/`;
    this.audience = audience;
    this.jwks = createRemoteJWKSet(new URL(`${this.issuer}.well-known/jwks.json`), {
      timeoutDuration: 5000,
      cooldownDuration: 30000,
    });
  }

  async verify(token) {
    if (!this.enabled) throw new Error('Auth0 is not configured');
    const { payload, protectedHeader } = await jwtVerify(token, this.jwks, {
      algorithms: ['RS256'],
      issuer: this.issuer,
      audience: this.audience,
      requiredClaims: ['sub', 'iat', 'exp'],
      clockTolerance: 5,
    });
    return { payload, protectedHeader };
  }
}

module.exports = Auth0TokenVerifier;
