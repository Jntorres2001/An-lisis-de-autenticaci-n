// Utilities shared by the test scripts (they use the HTTP API of the application).
//
// Since the authentication activity the API no longer trusts the "x-operador" header.
// The scripts run on the developer machine and have access to JWT_SECRET (.env), so
// they sign a LOCAL JWT for each test operator (admin / vendedor / invitado) with the
// same LocalJwtService used by the server, and send it as "Authorization: Bearer".
const config = require('../src/config/config');
const LocalJwtService = require('../src/auth/LocalJwtService');
const { permissionsForRole } = require('../src/auth/roles');

const BASE = process.env.APP_URL || 'http://localhost:3000';
const jwtService = new LocalJwtService(config.auth.jwt);

// Test operators (same names/roles used by the Proxy activity)
const OPERATORS = config.operators; // admin -> ADMIN, vendedor -> VENDEDOR, invitado -> INVITADO

function testPrincipal(operator) {
  const role = OPERATORS[operator] || 'INVITADO';
  return {
    sub: `local|${operator}`, provider: 'local', name: operator, email: null, picture: null,
    username: operator, role, permissions: permissionsForRole(role),
  };
}

const tokenCache = new Map();
async function tokenFor(operator, opts = {}) {
  if (opts.ttlSeconds !== undefined) return (await jwtService.issue(testPrincipal(operator), opts)).token;
  if (!tokenCache.has(operator)) tokenCache.set(operator, (await jwtService.issue(testPrincipal(operator))).token);
  return tokenCache.get(operator);
}

async function request(method, path, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const r = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  return { status: r.status, ok: r.ok, data, headers: r.headers };
}

async function call(method, path, body, operator = 'admin') {
  return request(method, path, body, await tokenFor(operator));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const title = (t) => console.log(`\n${'='.repeat(70)}\n ${t}\n${'='.repeat(70)}`);

async function counts() { return (await call('GET', '/api/pedidos/conteo')).data; }
async function product(id) { return (await call('GET', `/api/productos/${id}`)).data; }
async function productBySku(sku) {
  const all = (await call('GET', '/api/productos?todos=true')).data;
  return all.find((p) => p.sku === sku);
}

module.exports = { BASE, call, request, tokenFor, jwtService, testPrincipal, sleep, title, counts, product, productBySku };
