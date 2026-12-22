const { createRemoteJWKSet, jwtVerify, decodeJwt } = require('jose');
const { discover, postForm, safeEqual, preview } = require('./oauthUtils');

/**
 * Auth0 as external identity provider (OIDC Authorization Code + PKCE).
 *
 * The authorize request includes "audience" = AUTH0_AUDIENCE, so Auth0 returns:
 *   - an ID TOKEN for this web application (aud = AUTH0_CLIENT_ID)
 *   - an ACCESS TOKEN for the protected API (aud = AUTH0_AUDIENCE, JWT RS256),
 *     which the frontend sends as Bearer token and the backend verifies with JWKS.
 */
class Auth0OidcProvider {
  constructor({ domain, clientId, clientSecret, audience, redirectUri, appBaseUrl, rolesClaim }) {
    this.name = 'auth0';
    this.domain = domain;
    this.clientId = clientId;
    this.clientSecret = clientSecret;
    this.audience = audience;
    this.redirectUri = redirectUri;
    this.appBaseUrl = appBaseUrl;
    this.rolesClaim = rolesClaim;
    this.enabled = Boolean(domain && clientId && clientSecret && audience);
    this.issuer = `https://${domain}/`;
  }

  async metadata() {
    if (!this.meta) {
      this.meta = await discover(this.issuer);
      this.jwks = createRemoteJWKSet(new URL(this.meta.jwks_uri));
    }
    return this.meta;
  }

  async authorizationUrl({ state, nonce, pkce }) {
    const meta = await this.metadata();
    const url = new URL(meta.authorization_endpoint);
    url.search = new URLSearchParams({
      client_id: this.clientId,
      redirect_uri: this.redirectUri,
      response_type: 'code',
      scope: 'openid profile email',
      audience: this.audience,
      state,
      nonce,
      code_challenge: pkce.challenge,
      code_challenge_method: pkce.method,
    }).toString();
    return url.toString();
  }

  async handleCallback({ code, pending }) {
    const meta = await this.metadata();
    const tokens = await postForm(meta.token_endpoint, {
      grant_type: 'authorization_code',
      code,
      redirect_uri: this.redirectUri,
      client_id: this.clientId,
      client_secret: this.clientSecret,
      code_verifier: pending.pkceVerifier,
    });

    const { payload: idClaims, protectedHeader } = await jwtVerify(tokens.id_token, this.jwks, {
      issuer: this.issuer,
      audience: this.clientId,
      algorithms: ['RS256'],
    });
    if (!safeEqual(idClaims.nonce, pending.nonce)) throw new Error('ID token nonce mismatch (possible replay attack)');

    const uiRes = await fetch(meta.userinfo_endpoint, { headers: { Authorization: `Bearer ${tokens.access_token}` } });
    const userinfo = uiRes.ok ? await uiRes.json() : {};

    // The access token is a JWT for OUR API; it is verified again on every API call.
    let atClaims = {};
    try { atClaims = decodeJwt(tokens.access_token); } catch { /* opaque token: audience not configured */ }
    const roles = Array.isArray(atClaims[this.rolesClaim]) ? atClaims[this.rolesClaim] : [];

    return {
      profile: {
        provider: 'auth0',
        id: idClaims.sub,
        name: userinfo.name || idClaims.name,
        email: userinfo.email || idClaims.email,
        emailVerified: idClaims.email_verified,
        picture: userinfo.picture || idClaims.picture,
        auth0Permissions: Array.isArray(atClaims.permissions) ? atClaims.permissions : [],
        auth0Role: roles.length ? String(roles[0]).toUpperCase() : null,
      },
      evidence: {
        flow: 'Auth0 Universal Login — OAuth 2.0 Authorization Code + PKCE, OpenID Connect',
        scope: tokens.scope,
        tokenType: tokens.token_type,
        idTokenHeader: protectedHeader,
        idTokenClaims: idClaims,
        idTokenVerification: 'signature RS256 (Auth0 JWKS), iss, aud=client_id, exp, nonce: OK',
        accessTokenAudience: atClaims.aud,
        accessTokenPermissions: atClaims.permissions,
        accessTokenPreview: preview(tokens.access_token),
      },
      providerTokens: { accessToken: tokens.access_token, accessTokenExp: atClaims.exp },
    };
  }

  /** Auth0 also keeps its own SSO session: the browser must visit /v2/logout. */
  logoutUrl() {
    const url = new URL(`https://${this.domain}/v2/logout`);
    url.search = new URLSearchParams({ client_id: this.clientId, returnTo: `${this.appBaseUrl}/?logout=auth0` }).toString();
    return url.toString();
  }

  async revoke() { return false; } // Auth0 access tokens are revoked locally (deny-list)
}

module.exports = Auth0OidcProvider;
