// Centralized configuration: every sensitive value comes from environment variables
// or from a .env file (in the project folder or in app/). The .env file is never delivered.
const fs = require('fs');
const path = require('path');

function loadDotEnv() {
  const candidates = [
    path.join(__dirname, '..', '..', '.env'),        // app/.env
    path.join(__dirname, '..', '..', '..', '.env'),  // Project/.env
  ];
  for (const file of candidates) {
    if (!fs.existsSync(file)) continue;
    for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith('#') || !line.includes('=')) continue;
      const i = line.indexOf('=');
      const key = line.slice(0, i).trim();
      const value = line.slice(i + 1).trim().replace(/^["']|["']$/g, '');
      if (process.env[key] === undefined) process.env[key] = value;
    }
  }
}
loadDotEnv();

const env = process.env;
const port = Number(env.APP_PORT || 3000);
const list = (v) => String(v || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

module.exports = {
  port,
  db: {
    host: env.DB_HOST || 'localhost',
    port: Number(env.DB_PORT || 5432),
    database: env.DB_NAME || 'ecommerce_db',
    user: env.DB_USER || 'postgres',
    password: env.DB_PASSWORD || undefined,
    schema: env.DB_SCHEMA || 'ecommerce',
  },
  externalPayment: {
    url: env.EXTERNAL_PAYMENT_URL || 'http://localhost:4000',
    timeoutMs: Number(env.EXTERNAL_PAYMENT_TIMEOUT_MS || 3000),
  },
  circuitBreaker: {
    failureThreshold: Number(env.CB_FAILURE_THRESHOLD || 3),
    openTimeoutMs: Number(env.CB_OPEN_TIMEOUT_MS || 15000),
  },
  // Interchangeable notification channel (Liskov): console | file
  notificationChannel: env.NOTIFICATION_CHANNEL || 'console',
  // Test operators and their role (used by the test scripts)
  operators: {
    admin: 'ADMIN',
    vendedor: 'VENDEDOR',
    invitado: 'INVITADO', // exists, but has NO purchase permission
  },
  logsDir: env.LOGS_DIR || require('path').join(__dirname, '..', '..', 'logs'),

  // ---------------------------------------------------------------------------
  // Authentication & authorization (OAuth 2.0 / OpenID Connect / JWT / Auth0).
  // Every secret comes from environment variables (.env is never committed).
  // A provider is enabled only when its client id AND client secret are present.
  // ---------------------------------------------------------------------------
  auth: {
    appBaseUrl: (env.APP_BASE_URL || `http://localhost:${port}`).replace(/\/$/, ''),
    sessionSecret: env.SESSION_SECRET,
    sessionTtlMinutes: Number(env.SESSION_TTL_MINUTES || 60),
    jwt: {
      secret: env.JWT_SECRET,                                  // HS256 key, >= 32 chars
      issuer: env.JWT_ISSUER || 'ecommerce-torresmoreta-api',  // "iss" claim
      audience: env.JWT_AUDIENCE || 'ecommerce-api',           // "aud" claim
      ttlSeconds: Number(env.JWT_TTL_SECONDS || 900),          // 15 minutes by default
    },
    google: {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
    },
    github: {
      clientId: env.GITHUB_CLIENT_ID,
      clientSecret: env.GITHUB_CLIENT_SECRET,
    },
    auth0: {
      domain: (env.AUTH0_DOMAIN || '').replace(/^https?:\/\//, '').replace(/\/$/, ''),
      clientId: env.AUTH0_CLIENT_ID,
      clientSecret: env.AUTH0_CLIENT_SECRET,
      audience: env.AUTH0_AUDIENCE,                             // API identifier in Auth0
      rolesClaim: env.AUTH0_ROLES_CLAIM || 'https://ecommerce-api/roles',
    },
    // Role assignment for users that sign in with Google/GitHub/Auth0.
    // Values are e-mails or "github:<login>"; anyone else gets DEFAULT_ROLE.
    roleAssignments: {
      ADMIN: list(env.ROLE_ADMIN),
      VENDEDOR: list(env.ROLE_VENDEDOR),
    },
    defaultRole: (env.DEFAULT_ROLE || 'INVITADO').toUpperCase(),
  },
};
