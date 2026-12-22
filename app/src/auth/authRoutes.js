const express = require('express');
const { decodeJwt } = require('jose');
const { randomToken, createPkcePair, safeEqual } = require('./providers/oauthUtils');
const { fromProviderProfile } = require('./principal');
const TokenRevocationList = require('./TokenRevocationList');

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const LOGIN_TIMEOUT_MS = 10 * 60 * 1000;

/**
 * Browser-facing authentication routes (mounted at /auth).
 *
 *   GET  /auth/providers               which providers are configured
 *   GET  /auth/:provider/login         starts OAuth/OIDC (google | github | auth0)
 *   GET  /auth/:provider/callback      processes the authorization callback
 *   GET  /auth/me                      current session (profile + evidence)
 *   POST /auth/token                   issues a local JWT for the session user
 *   GET  /auth/auth0-token             Auth0 access token of the session (Auth0 login only)
 *   POST /auth/logout                  revokes tokens, closes the session (and the IdP session)
 *
 * The session (express-session, HttpOnly cookie) only keeps the login state.
 * The REST API never trusts the cookie: it requires "Authorization: Bearer <JWT>".
 */
function authRouter({ providers, localJwt, revocationList, authConfig, logger }) {
  const r = express.Router();

  r.get('/providers', (_req, res) => {
    res.json(Object.fromEntries(Object.values(providers).map((p) => [p.name, p.enabled])));
  });

  // ---- 1. Start login -------------------------------------------------------
  r.get('/:provider/login', wrap(async (req, res) => {
    const provider = providers[req.params.provider];
    if (!provider) return res.status(404).json({ ok: false, error: 'Unknown provider' });
    if (!provider.enabled) {
      return res.redirect(`/?auth_error=${encodeURIComponent(`${provider.name} is not configured in .env`)}`);
    }
    const pending = {
      provider: provider.name,
      state: randomToken(),
      nonce: randomToken(),
      pkce: createPkcePair(),
      createdAt: Date.now(),
    };
    req.session.pendingLogin = { ...pending, pkceVerifier: pending.pkce.verifier, pkce: undefined };
    let url;
    try {
      url = await provider.authorizationUrl(pending);
    } catch (e) {
      const reason = e.cause?.code || e.message;
      logger.log(`[AUTH] cannot start ${provider.name} login: ${reason}`);
      return res.redirect(`/?auth_error=${encodeURIComponent(`Cannot reach ${provider.name} (${reason}). Check the internet connection and .env values.`)}`);
    }
    logger.log(`[AUTH] redirecting to ${provider.name} authorization endpoint (state + nonce + PKCE S256)`);
    req.session.save(() => res.redirect(url));
  }));

  // ---- 2. Authorization callback -------------------------------------------
  r.get('/:provider/callback', async (req, res) => {
    const provider = providers[req.params.provider];
    const fail = (msg) => {
      logger.log(`[AUTH] ${req.params.provider} callback rejected: ${msg}`);
      res.redirect(`/?auth_error=${encodeURIComponent(msg)}`);
    };
    try {
      if (!provider || !provider.enabled) return fail('Unknown or disabled provider');
      if (req.query.error) return fail(`${provider.name}: ${req.query.error_description || req.query.error}`);

      const pending = req.session.pendingLogin;
      delete req.session.pendingLogin; // single use
      if (!pending || pending.provider !== provider.name) return fail('No login in progress for this session');
      if (Date.now() - pending.createdAt > LOGIN_TIMEOUT_MS) return fail('Login request expired, try again');
      if (!safeEqual(req.query.state, pending.state)) return fail('Invalid state parameter (possible CSRF attack)');
      if (!req.query.code) return fail('Missing authorization code');

      const result = await provider.handleCallback({ code: String(req.query.code), pending });
      const principal = fromProviderProfile(result.profile, authConfig);

      // Prevent session fixation: new session id after authentication
      req.session.regenerate((err) => {
        if (err) return fail('Could not create session');
        req.session.user = principal;
        req.session.profile = result.profile;
        req.session.evidence = result.evidence;
        req.session.providerTokens = result.providerTokens; // server-side only, never sent to the browser
        req.session.issuedTokens = [];
        req.session.loginAt = new Date().toISOString();
        logger.log(`[AUTH] ${provider.name} login OK sub=${principal.sub} role=${principal.role}`);
        req.session.save(() => res.redirect(`/?login=${provider.name}`));
      });
    } catch (e) {
      fail(e.cause?.code ? `${e.message} (${e.cause.code})` : e.message);
    }
  });

  // ---- Session information -------------------------------------------------
  const requireSession = (req, res, next) => {
    if (!req.session.user) return res.status(401).json({ ok: false, code: 'NO_SESSION', error: 'Not signed in' });
    next();
  };

  r.get('/me', requireSession, (req, res) => {
    res.json({
      ok: true,
      user: req.session.user,
      profile: req.session.profile,
      evidence: req.session.evidence,
      loginAt: req.session.loginAt,
      sessionExpiresAt: req.session.cookie.expires,
      hasAuth0AccessToken: Boolean(req.session.providerTokens?.accessToken && req.session.user.provider === 'auth0'),
    });
  });

  // Issues an application JWT. ttlSeconds (optional, 5..JWT_TTL) allows short-lived tokens for expiration demos.
  r.post('/token', requireSession, wrap(async (req, res) => {
    const max = localJwt.ttlSeconds;
    const ttl = Math.min(max, Math.max(5, Number(req.body?.ttlSeconds || max)));
    const issued = await localJwt.issue(req.session.user, { ttlSeconds: ttl });
    req.session.issuedTokens.push({ hash: TokenRevocationList.hash(issued.token), exp: issued.exp });
    logger.log(`[JWT] issued local token jti=${issued.jti} sub=${req.session.user.sub} ttl=${ttl}s`);
    res.json({ access_token: issued.token, token_type: 'Bearer', expires_in: ttl });
  }));

  r.get('/auth0-token', requireSession, (req, res) => {
    const at = req.session.user.provider === 'auth0' ? req.session.providerTokens?.accessToken : null;
    if (!at) return res.status(404).json({ ok: false, error: 'This session was not created with Auth0' });
    res.json({ access_token: at, token_type: 'Bearer' });
  });

  // ---- Logout ----------------------------------------------------------------
  r.post('/logout', wrap(async (req, res) => {
    let revoked = 0;
    // Bearer token sent explicitly (Postman / scripts)
    const header = req.get('authorization') || '';
    if (/^Bearer\s+\S+$/i.test(header)) {
      const token = header.split(/\s+/)[1];
      let exp; try { exp = decodeJwt(token).exp; } catch { /* not a JWT */ }
      revocationList.revoke(token, exp); revoked++;
    }
    let redirect = '/?logout=ok';
    let providerRevoked = false;
    const s = req.session;
    if (s.user) {
      for (const t of s.issuedTokens || []) { revocationList.revokeHash(t.hash, t.exp); revoked++; }
      if (s.user.provider === 'auth0' && s.providerTokens?.accessToken) {
        revocationList.revoke(s.providerTokens.accessToken, s.providerTokens.accessTokenExp); revoked++;
      }
      const provider = providers[s.user.provider];
      if (provider) {
        providerRevoked = await provider.revoke(s.providerTokens).catch(() => false);
        if (provider.logoutUrl) redirect = provider.logoutUrl();
      }
      logger.log(`[AUTH] logout sub=${s.user.sub}: ${revoked} token(s) revoked, provider token revoked=${providerRevoked}`);
    }
    s.destroy(() => {
      res.clearCookie(authConfig.sessionCookieName);
      res.json({ ok: true, revokedTokens: revoked, providerTokenRevoked: providerRevoked, redirect });
    });
  }));

  return r;
}

module.exports = authRouter;
