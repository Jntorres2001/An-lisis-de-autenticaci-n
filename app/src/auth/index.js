const crypto = require('crypto');
const express = require('express');
const session = require('express-session');
const LocalJwtService = require('./LocalJwtService');
const Auth0TokenVerifier = require('./Auth0TokenVerifier');
const TokenRevocationList = require('./TokenRevocationList');
const GoogleOidcProvider = require('./providers/GoogleOidcProvider');
const GitHubOAuthProvider = require('./providers/GitHubOAuthProvider');
const Auth0OidcProvider = require('./providers/Auth0OidcProvider');
const { createAuthenticate, requirePermissions } = require('./middleware');
const authRouter = require('./authRoutes');
const { PERMISSIONS, ROLE_PERMISSIONS } = require('./roles');

/**
 * Composition of the authentication module (called from src/index.js).
 * Returns the middlewares and routers that the existing application mounts.
 */
function createAuthModule(authConfig, logger) {
  const cfg = { ...authConfig, sessionCookieName: 'ecommerce.sid' };

  let sessionSecret = cfg.sessionSecret;
  if (!sessionSecret) {
    sessionSecret = crypto.randomBytes(32).toString('hex');
    logger.log('[AUTH] WARNING: SESSION_SECRET not set, using a temporary random secret');
  }

  const localJwt = new LocalJwtService(cfg.jwt);
  const auth0Verifier = new Auth0TokenVerifier(cfg.auth0);
  const revocationList = new TokenRevocationList();
  const cb = (name) => `${cfg.appBaseUrl}/auth/${name}/callback`;

  const providers = {
    google: new GoogleOidcProvider({ ...cfg.google, redirectUri: cb('google') }),
    github: new GitHubOAuthProvider({ ...cfg.github, redirectUri: cb('github') }),
    auth0: new Auth0OidcProvider({
      ...cfg.auth0, redirectUri: cb('auth0'), appBaseUrl: cfg.appBaseUrl, rolesClaim: cfg.auth0.rolesClaim,
    }),
  };

  const sessionMiddleware = session({
    name: cfg.sessionCookieName,
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      httpOnly: true,                                // not readable from JavaScript (XSS)
      sameSite: 'lax',                               // not sent on cross-site POST (CSRF)
      secure: cfg.appBaseUrl.startsWith('https://'), // HTTPS only in production
      maxAge: cfg.sessionTtlMinutes * 60 * 1000,
    },
  });

  const authenticate = createAuthenticate({ localJwt, auth0Verifier, revocationList, rolesClaim: cfg.auth0.rolesClaim });

  // Protected API endpoints related to identity (mounted at /api)
  const identityApi = express.Router();
  identityApi.get('/perfil', authenticate, (req, res) => res.json({ ok: true, user: req.user }));
  // Shows the result of the server-side verification of the presented token
  identityApi.get('/auth/verify', authenticate, (req, res) => {
    const c = req.auth.claims;
    const iso = (s) => (s ? new Date(s * 1000).toISOString() : null);
    res.json({
      ok: true,
      tokenType: req.auth.tokenType,
      header: req.auth.header,
      claims: c,
      interpretation: {
        sub: `subject (user id): ${c.sub}`,
        iss: `issuer: ${c.iss}`,
        aud: `audience: ${Array.isArray(c.aud) ? c.aud.join(', ') : c.aud}`,
        iat: `issued at: ${iso(c.iat)}`,
        exp: `expires at: ${iso(c.exp)} (in ${c.exp - Math.floor(Date.now() / 1000)} s)`,
      },
      checks: {
        signature: `valid (${req.auth.header.alg}${req.auth.header.kid ? `, kid=${req.auth.header.kid}` : ''})`,
        expiration: 'not expired',
        issuer: `trusted (${c.iss})`,
        audience: `accepted (${req.auth.tokenType === 'local-jwt' ? cfg.jwt.audience : cfg.auth0.audience})`,
        revocation: 'not revoked',
      },
      principal: req.user,
    });
  });
  identityApi.get('/auth/permisos', (_req, res) => res.json({ permissions: PERMISSIONS, roles: ROLE_PERMISSIONS }));

  const enabled = Object.values(providers).filter((p) => p.enabled).map((p) => p.name);
  logger.log(`[AUTH] providers enabled: ${enabled.join(', ') || '(none — configure .env)'}; Auth0 API validation: ${auth0Verifier.enabled ? 'on' : 'off'}`);

  return {
    sessionMiddleware,
    authenticate,
    requirePermissions,
    PERMISSIONS,
    localJwt,
    revocationList,
    authRouter: authRouter({ providers, localJwt, revocationList, authConfig: cfg, logger }),
    identityApi,
  };
}

module.exports = { createAuthModule };
