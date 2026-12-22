const { postForm, preview } = require('./oauthUtils');

/**
 * GitHub sign-in with the OAuth 2.0 Authorization Code flow.
 *
 * GitHub OAuth Apps are plain OAuth 2.0 (NOT OpenID Connect): there is no ID token.
 * The application only receives an ACCESS TOKEN and must call the GitHub REST API
 * (GET /user, GET /user/emails) to learn who the user is.
 */
const API = 'https://api.github.com';
const API_HEADERS = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'ecommerce-torresmoreta' };

class GitHubOAuthProvider {
  constructor({ clientId, clientSecret, redirectUri }) {
    this.name = 'github';
    this.clientId = clientId;
    this.clientSecret = clientSecret;
    this.redirectUri = redirectUri;
    this.enabled = Boolean(clientId && clientSecret);
  }

  async authorizationUrl({ state, pkce }) {
    const url = new URL('https://github.com/login/oauth/authorize');
    url.search = new URLSearchParams({
      client_id: this.clientId,
      redirect_uri: this.redirectUri,
      scope: 'read:user user:email',
      state,
      code_challenge: pkce.challenge,
      code_challenge_method: pkce.method,
      allow_signup: 'false',
    }).toString();
    return url.toString();
  }

  async handleCallback({ code, pending }) {
    // 1. Authorization code -> access token
    const tokens = await postForm('https://github.com/login/oauth/access_token', {
      client_id: this.clientId,
      client_secret: this.clientSecret,
      code,
      redirect_uri: this.redirectUri,
      code_verifier: pending.pkceVerifier,
    });
    const auth = { ...API_HEADERS, Authorization: `Bearer ${tokens.access_token}` };

    // 2. Access token -> user profile through the GitHub API
    const userRes = await fetch(`${API}/user`, { headers: auth });
    if (!userRes.ok) throw new Error(`GitHub API /user failed (HTTP ${userRes.status})`);
    const user = await userRes.json();

    // 3. The public e-mail can be null: read the primary verified e-mail (scope user:email)
    let email = user.email;
    if (!email) {
      const emRes = await fetch(`${API}/user/emails`, { headers: auth });
      if (emRes.ok) {
        const emails = await emRes.json();
        email = (emails.find((e) => e.primary && e.verified) || emails.find((e) => e.verified) || {}).email || null;
      }
    }

    return {
      profile: {
        provider: 'github',
        id: String(user.id),
        login: user.login,
        name: user.name || user.login,
        email,
        picture: user.avatar_url,
        profileUrl: user.html_url,
        publicRepos: user.public_repos,
      },
      evidence: {
        flow: 'OAuth 2.0 Authorization Code (+ PKCE) — no OpenID Connect, no ID token',
        scope: tokens.scope,
        tokenType: tokens.token_type,
        accessTokenPreview: preview(tokens.access_token),
        apiCalls: [`GET ${API}/user -> ${userRes.status}`, user.email ? null : `GET ${API}/user/emails`].filter(Boolean),
      },
      providerTokens: { accessToken: tokens.access_token },
    };
  }

  /** Revokes the GitHub OAuth token on logout (DELETE /applications/{client_id}/token). */
  async revoke(providerTokens) {
    if (!providerTokens?.accessToken) return false;
    const basic = Buffer.from(`${this.clientId}:${this.clientSecret}`).toString('base64');
    const res = await fetch(`${API}/applications/${this.clientId}/token`, {
      method: 'DELETE',
      headers: { ...API_HEADERS, Authorization: `Basic ${basic}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ access_token: providerTokens.accessToken }),
    }).catch(() => null);
    return Boolean(res && res.status === 204);
  }
}

module.exports = GitHubOAuthProvider;
