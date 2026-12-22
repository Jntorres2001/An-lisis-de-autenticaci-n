const crypto = require('crypto');

/** Cryptographically random URL-safe string (state, nonce, PKCE verifier). */
const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');

/**
 * PKCE (RFC 7636): the verifier stays in the server session; only its SHA-256
 * (the challenge) travels in the browser redirect. An intercepted authorization
 * code is useless without the verifier.
 */
function createPkcePair() {
  const verifier = randomToken(48);
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge, method: 'S256' };
}

/** Constant-time comparison for state / nonce values. */
function safeEqual(a, b) {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
}

/** OpenID Connect discovery document (cached per issuer). */
const discoveryCache = new Map();
async function discover(issuerUrl) {
  const base = issuerUrl.replace(/\/$/, '');
  if (!discoveryCache.has(base)) {
    const res = await fetch(`${base}/.well-known/openid-configuration`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`OIDC discovery failed for ${base} (HTTP ${res.status})`);
    discoveryCache.set(base, await res.json());
  }
  return discoveryCache.get(base);
}

/** POST application/x-www-form-urlencoded and parse the JSON answer. */
async function postForm(url, params, headers = {}) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json', ...headers },
    body: new URLSearchParams(params).toString(),
    signal: AbortSignal.timeout(10000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) {
    throw new Error(`Token endpoint error: ${body.error || res.status} ${body.error_description || ''}`.trim());
  }
  return body;
}

/** Shows only the first characters of a secret value (for evidence screens). */
const preview = (value) => (value ? `${String(value).slice(0, 8)}…(${String(value).length} chars)` : null);

module.exports = { randomToken, createPkcePair, safeEqual, discover, postForm, preview };
