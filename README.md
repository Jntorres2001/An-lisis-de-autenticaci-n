# E-Commerce application: transactional consistency and token-based authentication

**Student:** Jennifer Nayeli Torres Moreta · Universidad de las Fuerzas Armadas ESPE, Santo Domingo
**Course:** Distributed Applications · **Instructor:** Ing. Geovanny Brito, Mgs.

A Node.js + Express + PostgreSQL application that registers purchases (order, items, payment and stock) in one real
transaction. The first activity covered SOLID, the Proxy, Observer, Adapter and Circuit Breaker patterns, and ACID. This
version adds sign-in with Google, GitHub and Auth0, JSON Web Tokens and permission-based authorization.

## 1. Requirements

- Node.js 18 or later
- PostgreSQL 14 or later, running

## 2. Installation

```bash
cd app
npm run instalar        # installs the dependencies of app/ and external-service/
```

Copy `.env.example` to `.env` in the project folder and fill in your own values. The `.env` file is ignored by Git.

```bash
npm run setup-db        # creates ecommerce_db and loads db/01 + db/02
```

`npm run setup-db -- --reset` drops the database and creates it again.

## 3. Running the application

Use two terminals, both inside `app/`:

```bash
npm run externo         # terminal 1: simulated payment provider, port 4000
npm start               # terminal 2: application, port 3000
```

Open http://localhost:3000. The health check is http://localhost:3000/api/salud.

## 4. Environment variables

| Variable | Use |
|---|---|
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | PostgreSQL connection |
| `EXTERNAL_PAYMENT_URL` | Simulated payment provider |
| `CB_FAILURE_THRESHOLD`, `CB_OPEN_TIMEOUT_MS` | Circuit Breaker |
| `NOTIFICATION_CHANNEL` | `console` or `file` |
| `APP_BASE_URL` | Public URL, used to build the callback URLs |
| `SESSION_SECRET`, `SESSION_TTL_MINUTES` | Session cookie |
| `JWT_SECRET`, `JWT_ISSUER`, `JWT_AUDIENCE`, `JWT_TTL_SECONDS` | Locally issued JWT (HS256) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google sign-in |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | GitHub sign-in |
| `AUTH0_DOMAIN`, `AUTH0_CLIENT_ID`, `AUTH0_CLIENT_SECRET`, `AUTH0_AUDIENCE`, `AUTH0_ROLES_CLAIM` | Auth0 |
| `ROLE_ADMIN`, `ROLE_VENDEDOR`, `DEFAULT_ROLE` | Role assignment for signed-in users |

A provider is enabled only when its client ID and client secret are present.

## 5. Provider configuration

| Provider | Callback URL |
|---|---|
| Google (OAuth client, web application) | `http://localhost:3000/auth/google/callback` |
| GitHub (OAuth App) | `http://localhost:3000/auth/github/callback` |
| Auth0 (Regular Web Application) | `http://localhost:3000/auth/auth0/callback` |

In Auth0, create an API whose identifier equals `AUTH0_AUDIENCE`, signed with RS256, with RBAC and "Add Permissions in the
Access Token" enabled, and authorize the application to use it. The allowed logout URL is
`http://localhost:3000/?logout=auth0`.

## 6. Authentication modules

| Module | File |
|---|---|
| Composition of the module | `app/src/auth/index.js` |
| Login, callback, token and logout routes | `app/src/auth/authRoutes.js` |
| Google (OAuth 2.0 + OpenID Connect) | `app/src/auth/providers/GoogleOidcProvider.js` |
| GitHub (OAuth 2.0) | `app/src/auth/providers/GitHubOAuthProvider.js` |
| Auth0 (OpenID Connect + API access token) | `app/src/auth/providers/Auth0OidcProvider.js` |
| Local JWT issue and verification (HS256) | `app/src/auth/LocalJwtService.js` |
| Auth0 access token verification (RS256 + JWKS) | `app/src/auth/Auth0TokenVerifier.js` |
| `authenticate` (401) and `requirePermissions` (403) | `app/src/auth/middleware.js` |
| Roles and permissions | `app/src/auth/roles.js` |
| Deny-list of tokens after logout | `app/src/auth/TokenRevocationList.js` |

## 7. Protected resources

| Resource | Permission | ADMIN | VENDEDOR | INVITADO |
|---|---|---|---|---|
| `GET /api/productos` | public | yes | yes | yes |
| `POST/PUT/DELETE /api/productos` | `write:products` | yes | 403 | 403 |
| `POST /api/compras` | `create:orders` | yes | yes | 403 |
| `GET /api/pedidos*` | `read:orders` | yes | yes | 403 |
| `GET /api/clientes` | `read:customers` | yes | yes | 403 |
| `GET /api/sistema/auditoria`, `/eventos`, `/logs` | `read:audit` | yes | 403 | 403 |
| `POST /api/sistema/circuit/*`, `/externo/modo` | `manage:system` | yes | 403 | 403 |
| `GET /api/perfil`, `GET /api/auth/verify` | any valid token | yes | yes | yes |

The route names and the role names (`VENDEDOR` = seller, `INVITADO` = guest) come from the previous activity and were kept
so that existing clients and tests continue to work.

## 8. Tests

Run them in a third terminal inside `app/` while the two services are running:

| Test | Command |
|---|---|
| Authentication and authorization (21 scenarios) | `npm run test:auth` |
| Normal purchase (COMMIT) | `npm run test:commit` |
| Atomicity (ROLLBACK) | `npm run test:rollback` |
| Consistency | `npm run test:consistencia` |
| Isolation and concurrency | `npm run test:concurrencia` |
| Proxy, Observer and Adapter | `npm run test:patrones` |
| Payment provider failure | `npm run test:fallo` |
| Circuit Breaker | `npm run test:circuit` |
| Durability | `node scripts/durability-check.js crear`, restart, then `verificar` |

## 9. Database

- `db/01_ecommerce_original.sql`: original script of `RijanBhattarai/ecommerce-db-postgresql`, unchanged.
- `db/02_taller_ajustes.sql`: audit table, additional constraints and the product used by the concurrency test.
- `backup/`: dump of the database in custom and plain SQL format.

## 10. Security notes

- Secrets are read only from environment variables. `.env` is never committed.
- The access token is kept in memory in the browser, and the session cookie is HttpOnly and SameSite=Lax.
- The deny-list and the sessions are stored in memory, which is enough for one instance. Several instances would need a
  shared store such as Redis.
