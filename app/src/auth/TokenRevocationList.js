const crypto = require('crypto');

/**
 * Deny-list of revoked bearer tokens.
 *
 * JWTs are stateless: a signed token stays cryptographically valid until "exp".
 * To make LOGOUT effective on the backend, the SHA-256 hash of every token that
 * belonged to the closed session is stored here until its natural expiration.
 * Only hashes are kept (never the raw token). In-memory storage is enough for
 * this single-instance application; a cluster would use Redis or the database.
 */
class TokenRevocationList {
  constructor() { this.entries = new Map(); } // hash -> expiresAtMs

  static hash(token) { return crypto.createHash('sha256').update(String(token)).digest('hex'); }

  revokeHash(hash, expSeconds) {
    const expiresAt = expSeconds ? expSeconds * 1000 : Date.now() + 24 * 3600 * 1000;
    this.entries.set(hash, expiresAt);
    this.prune();
  }

  revoke(token, expSeconds) { this.revokeHash(TokenRevocationList.hash(token), expSeconds); }

  isRevoked(token) {
    const exp = this.entries.get(TokenRevocationList.hash(token));
    return exp !== undefined && exp > Date.now();
  }

  prune() {
    const now = Date.now();
    for (const [h, exp] of this.entries) if (exp <= now) this.entries.delete(h);
  }

  size() { this.prune(); return this.entries.size; }
}

module.exports = TokenRevocationList;
