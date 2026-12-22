// SECURITY TEST: token-based authentication and authorization (Part 3 and Part 5).
//
// Usage (app running in another terminal):
//   npm run test:auth
//   npm run test:auth -- --auth0-token <ACCESS_TOKEN>   (also tests an Auth0 access token)
//
// Every scenario prints the HTTP status, the error code and whether it matches the expectation.
const { SignJWT, decodeProtectedHeader, decodeJwt } = require('jose');
const { request, tokenFor, testPrincipal, title, sleep, BASE } = require('./_http');
const config = require('../src/config/config');

const results = [];
function check(name, res, expected, expectedCode) {
  const pass = res.status === expected && (!expectedCode || res.data.code === expectedCode);
  results.push({ name, status: res.status, code: res.data.code || '-', pass });
  console.log(`${pass ? 'PASS' : 'FAIL'}  [${res.status}] ${name}${res.data.code ? `  code=${res.data.code}` : ''}`);
  if (res.data.error) console.log(`        ${res.data.error}`);
  const www = res.headers && res.headers.get('www-authenticate');
  if (www && res.status >= 400) console.log(`        WWW-Authenticate: ${www}`);
}

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

(async () => {
  const health = await fetch(`${BASE}/api/perfil`).catch(() => null);
  if (!health) { console.error(`The application is not running at ${BASE}`); process.exit(1); }

  // ------------------------------------------------------------------
  title('1. JWT structure: Header . Payload . Signature');
  const admin = await tokenFor('admin');
  const [h, p, s] = admin.split('.');
  console.log('Header   (base64url):', h);
  console.log('Payload  (base64url):', `${p.slice(0, 60)}...`);
  console.log('Signature(base64url):', s);
  console.log('\nDecoded header :', decodeProtectedHeader(admin));
  const claims = decodeJwt(admin);
  console.log('Decoded payload:', claims);
  console.log(`\n sub = ${claims.sub}  (subject: who the token represents)`);
  console.log(` iss = ${claims.iss}  (issuer: who signed it)`);
  console.log(` aud = ${claims.aud}  (audience: API that must accept it)`);
  console.log(` iat = ${claims.iat} -> ${new Date(claims.iat * 1000).toISOString()}  (issued at)`);
  console.log(` exp = ${claims.exp} -> ${new Date(claims.exp * 1000).toISOString()}  (expiration)`);
  console.log('\nDecoding does NOT verify anything. The server verification result:');
  const v = await request('GET', '/api/auth/verify', null, admin);
  console.log(v.data.checks);

  // ------------------------------------------------------------------
  title('2. Protected resources: success, 401 and 403 scenarios');
  const order = { customerId: 4, paymentMethod: 'cash_on_delivery', items: [{ productId: 6, quantity: 1 }] };
  check('GET  /api/pedidos without token', await request('GET', '/api/pedidos'), 401, 'TOKEN_MISSING');
  check('GET  /api/pedidos with "Authorization: Basic" scheme',
    await fetch(`${BASE}/api/pedidos`, { headers: { Authorization: 'Basic YWRtaW46YWRtaW4=' } })
      .then(async (r) => ({ status: r.status, data: await r.json(), headers: r.headers })), 401, 'MALFORMED_AUTH_HEADER');
  check('GET  /api/pedidos with a valid ADMIN token', await request('GET', '/api/pedidos', null, admin), 200);
  check('GET  /api/pedidos with a valid VENDEDOR token', await request('GET', '/api/pedidos', null, await tokenFor('vendedor')), 200);
  check('POST /api/compras with a valid VENDEDOR token', await request('POST', '/api/compras', order, await tokenFor('vendedor')), 201);
  check('GET  /api/perfil (authenticated user profile)', await request('GET', '/api/perfil', null, await tokenFor('vendedor')), 200);
  const guest = await tokenFor('invitado');
  check('GET  /api/pedidos with INVITADO token (authenticated, no permission)', await request('GET', '/api/pedidos', null, guest), 403, 'INSUFFICIENT_PERMISSIONS');
  check('POST /api/compras with INVITADO token', await request('POST', '/api/compras', order, guest), 403, 'INSUFFICIENT_PERMISSIONS');
  check('POST /api/productos with VENDEDOR token (needs write:products)',
    await request('POST', '/api/productos', { name: 'X', price: 1, stock_qty: 1 }, await tokenFor('vendedor')), 403, 'INSUFFICIENT_PERMISSIONS');
  check('GET  /api/productos (public catalogue, no token)', await request('GET', '/api/productos'), 200);

  // ------------------------------------------------------------------
  title('3. Invalid, modified and expired tokens');
  check('Random string as token', await request('GET', '/api/pedidos', null, 'abc.def.ghi'), 401, 'MALFORMED_TOKEN');

  // Privilege escalation attempt: change role/permissions in the payload, keep the old signature
  const tamperedPayload = { ...decodeJwt(guest), role: 'ADMIN', permissions: testPrincipal('admin').permissions };
  const [gh, , gs] = guest.split('.');
  const tampered = `${gh}.${b64(tamperedPayload)}.${gs}`;
  check('Modified payload (INVITADO -> ADMIN), original signature', await request('GET', '/api/pedidos', null, tampered), 401, 'INVALID_SIGNATURE');

  // "alg":"none" attack: unsigned token
  const none = `${b64({ alg: 'none', typ: 'JWT' })}.${b64(tamperedPayload)}.`;
  check('Unsigned token ("alg":"none")', await request('GET', '/api/pedidos', null, none), 401);

  // Signed with a different secret
  const otherKey = new TextEncoder().encode('this-is-NOT-the-server-secret-0123456789');
  const forged = await new SignJWT({ role: 'ADMIN', permissions: tamperedPayload.permissions })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' }).setSubject('attacker').setIssuer(config.auth.jwt.issuer)
    .setAudience(config.auth.jwt.audience).setIssuedAt().setExpirationTime('5m').setJti('x').sign(otherKey);
  check('Token signed with another secret', await request('GET', '/api/pedidos', null, forged), 401, 'INVALID_SIGNATURE');

  // Correct key, wrong audience / wrong issuer
  const key = new TextEncoder().encode(process.env.JWT_SECRET);
  const wrongAud = await new SignJWT({ role: 'ADMIN', permissions: tamperedPayload.permissions })
    .setProtectedHeader({ alg: 'HS256' }).setSubject('local|admin').setIssuer(config.auth.jwt.issuer)
    .setAudience('another-api').setIssuedAt().setExpirationTime('5m').setJti('y').sign(key);
  check('Valid signature but wrong audience (aud=another-api)', await request('GET', '/api/pedidos', null, wrongAud), 401, 'INVALID_CLAIM_AUD');
  const wrongIss = await new SignJWT({ role: 'ADMIN' })
    .setProtectedHeader({ alg: 'HS256' }).setSubject('local|admin').setIssuer('https://evil.example.com')
    .setAudience(config.auth.jwt.audience).setIssuedAt().setExpirationTime('5m').sign(key);
  check('Valid signature but untrusted issuer', await request('GET', '/api/pedidos', null, wrongIss), 401, 'INVALID_CLAIM_ISS');

  const expired = await tokenFor('admin', { ttlSeconds: -60 });
  console.log(`\nExpired token exp=${new Date(decodeJwt(expired).exp * 1000).toISOString()} now=${new Date().toISOString()}`);
  check('Expired token (exp in the past)', await request('GET', '/api/pedidos', null, expired), 401, 'TOKEN_EXPIRED');

  const shortLived = await tokenFor('admin', { ttlSeconds: 3 });
  check('Short-lived token (3 s) used immediately', await request('GET', '/api/pedidos', null, shortLived), 200);
  console.log('        waiting 9 s (3 s TTL + 5 s tolerated clock skew)...');
  await sleep(9000);
  check('Same short-lived token after it expired', await request('GET', '/api/pedidos', null, shortLived), 401, 'TOKEN_EXPIRED');

  // ------------------------------------------------------------------
  title('4. Logout and subsequent access attempt');
  const session = await tokenFor('vendedor', { ttlSeconds: 600 });
  check('Before logout', await request('GET', '/api/pedidos', null, session), 200);
  const lo = await request('POST', '/auth/logout', null, session);
  console.log(`POST /auth/logout -> ${lo.status} revokedTokens=${lo.data.revokedTokens}`);
  check('Same token after logout', await request('GET', '/api/pedidos', null, session), 401, 'TOKEN_REVOKED');

  // ------------------------------------------------------------------
  const i = process.argv.indexOf('--auth0-token');
  if (i > 0 && process.argv[i + 1]) {
    title('5. Auth0 access token (RS256, verified with JWKS)');
    const at = process.argv[i + 1];
    console.log('Header :', decodeProtectedHeader(at));
    const c = decodeJwt(at);
    console.log(`iss=${c.iss} aud=${JSON.stringify(c.aud)} exp=${new Date(c.exp * 1000).toISOString()} permissions=${JSON.stringify(c.permissions || c.scope)}`);
    const ok = await request('GET', '/api/auth/verify', null, at);
    check('Auth0 token -> /api/auth/verify', ok, 200);
    if (ok.data.checks) console.log(ok.data.checks);
    check('Auth0 token -> GET /api/perfil', await request('GET', '/api/perfil', null, at), 200);
    const [ah, ap, as] = at.split('.');
    const mod = `${ah}.${b64({ ...JSON.parse(Buffer.from(ap, 'base64url')), permissions: tamperedPayload.permissions })}.${as}`;
    check('Modified Auth0 token', await request('GET', '/api/perfil', null, mod), 401, 'INVALID_SIGNATURE');
  }

  title('SUMMARY');
  console.table(results);
  const failed = results.filter((r) => !r.pass).length;
  console.log(failed ? `${failed} scenario(s) FAILED` : `All ${results.length} scenarios behaved as expected`);
  process.exit(failed ? 1 : 0);
})();
