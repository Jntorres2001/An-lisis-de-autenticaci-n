/**
 * Role-Based Access Control (RBAC) model of the application.
 *
 * The three roles already existed in the Proxy activity (ADMIN, VENDEDOR, INVITADO).
 * Each role is now translated into fine-grained permissions, and the backend
 * authorizes requests by PERMISSION (not by trusting a header sent by the client).
 *
 * The same permission names are used as Auth0 API permissions, so a token issued
 * locally and a token issued by Auth0 are authorized with exactly the same rules.
 */
const PERMISSIONS = Object.freeze({
  READ_PRODUCTS: 'read:products',
  WRITE_PRODUCTS: 'write:products',
  READ_ORDERS: 'read:orders',
  CREATE_ORDERS: 'create:orders',
  READ_CUSTOMERS: 'read:customers',
  READ_AUDIT: 'read:audit',
  MANAGE_SYSTEM: 'manage:system',
});

const P = PERMISSIONS;
const ROLE_PERMISSIONS = Object.freeze({
  ADMIN: [P.READ_PRODUCTS, P.WRITE_PRODUCTS, P.READ_ORDERS, P.CREATE_ORDERS, P.READ_CUSTOMERS, P.READ_AUDIT, P.MANAGE_SYSTEM],
  VENDEDOR: [P.READ_PRODUCTS, P.READ_ORDERS, P.CREATE_ORDERS, P.READ_CUSTOMERS],
  INVITADO: [P.READ_PRODUCTS],
});

const permissionsForRole = (role) => [...(ROLE_PERMISSIONS[role] || ROLE_PERMISSIONS.INVITADO)];

/**
 * Decides the role of a user that signed in with an external provider.
 * identifiers: e-mail and/or "github:<login>" (lower case).
 */
function resolveRole(identifiers, assignments, defaultRole = 'INVITADO') {
  const ids = identifiers.filter(Boolean).map((s) => String(s).toLowerCase());
  for (const role of ['ADMIN', 'VENDEDOR']) {
    if ((assignments[role] || []).some((x) => ids.includes(x))) return role;
  }
  return ROLE_PERMISSIONS[defaultRole] ? defaultRole : 'INVITADO';
}

/** For Auth0 tokens without an explicit role claim: infer the role from the granted permissions. */
function roleFromPermissions(perms) {
  if (perms.includes(P.WRITE_PRODUCTS) || perms.includes(P.MANAGE_SYSTEM)) return 'ADMIN';
  if (perms.includes(P.CREATE_ORDERS)) return 'VENDEDOR';
  return 'INVITADO';
}

module.exports = { PERMISSIONS, ROLE_PERMISSIONS, permissionsForRole, resolveRole, roleFromPermissions };
