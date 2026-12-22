const { createRemoteJWKSet, jwtVerify } = require('jose');
const { discover, postForm, safeEqual, preview } = require('./oauthUtils');

/**
 * Google Sign-In with OAuth 2.0 + OpenID Connect (Authorization Code flow + PKCE).
 *
 *  1. /auth/google/login   -> redirect to Google with scope "openid email profile",
 *                             state (CSRF), nonce (replay) and PKCE challenge.
 *  2. Google authenticates the user and redirects to /auth/google/callback?code&state
 *  3. The backend exchanges the code (+ client_secret + code_verifier) for
 *     an ID TOKEN (who the user is, JWT RS256 signed by Google) and an ACCESS TOKEN.
 *  4. The ID token is VERIFIED locally against Google's JWKS (signature, iss, aud, exp, nonce).
 *  5. The access token is used to call the UserInfo endpoint.
 */
class GoogleOidcProvider {
  constructor({ clientId, clientSecret, redirectUri }) {
    this.name = 'google';
    this.clientId = clientId;
    this.clientSecret = clientSecret;
    this.redirectUri = redirectUri;
    this.enabled = Boolean(clientId && clientSecret);
    this.issuer = 'https://accounts.google.com';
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
      scope: 'openid email profile',
      state,
      nonce,
      code_challenge: pkce.challenge,
      code_challenge_method: pkce.method,
      prompt: 'select_account',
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

    // ID token validation (OpenID Connect Core 1.0, section 3.1.3.7)
    const { payload: idClaims, protectedHeader } = await jwtVerify(tokens.id_token, this.jwks, {
      issuer: ['https://accounts.google.com', 'accounts.google.com'],
      audience: this.clientId,
      algorithms: ['RS256'],
    });
    if (!safeEqual(idClaims.nonce, pending.nonce)) throw new Error('ID token nonce mismatch (possible replay attack)');

    // Access token usage: OIDC UserInfo endpoint
    const uiRes = await fetch(meta.userinfo_endpoint, { headers: { Authorization: `Bearer ${tokens.access_token}` } });
    const userinfo = uiRes.ok ? await uiRes.json() : {};

    return {
      profile: {
        provider: 'google',
        id: idClaims.sub,
        name: userinfo.name || idClaims.name,
        email: userinfo.email || idClaims.email,
        emailVerified: idClaims.email_verified,
        picture: userinfo.picture || idClaims.picture,
        locale: userinfo.locale,
      },
      evidence: {
        flow: 'OAuth 2.0 Authorization Code + PKCE, OpenID Connect',
        scope: tokens.scope,
        tokenType: tokens.token_type,
        accessTokenPreview: preview(tokens.access_token),
        accessTokenExpiresIn: tokens.expires_in,
        idTokenHeader: protectedHeader,
        idTokenClaims: idClaims,
        idTokenVerification: 'signature RS256 (Google JWKS), iss, aud=client_id, exp, nonce: OK',
        userinfoEndpoint: meta.userinfo_endpoint,
      },
      providerTokens: { accessToken: tokens.access_token },
    };
  }

  /** Best-effort revocation of the Google access token on logout. */
  async revoke(providerTokens) {
    if (!providerTokens?.accessToken) return false;
    const res = await fetch('https://oauth2.googleapis.com/revoke', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token: providerTokens.accessToken }).toString(),
    }).catch(() => null);
    return Boolean(res && res.ok);
  }
}

module.exports = GoogleOidcProvider;
