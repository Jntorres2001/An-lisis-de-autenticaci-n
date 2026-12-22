const { permissionsForRole, resolveRole, roleFromPermissions } = require('./roles');

/**
 * A "principal" is the authenticated identity attached to every request (req.user).
 * Whatever the source (Google, GitHub, Auth0, local JWT), the rest of the
 * application only sees this normalized shape:
 *   { sub, provider, name, email, picture, username, role, permissions, tokenType }
 */

/** Builds the principal right after a successful OAuth/OIDC login. */
function fromProviderProfile(profile, authConfig) {
  const identifiers = [profile.email, profile.provider === 'github' ? `github:${profile.login}` : null];
  let role = resolveRole(identifiers, authConfig.roleAssignments, authConfig.defaultRole);
  let permissions = permissionsForRole(role);
  // Auth0 login: if the Auth0 API granted permissions (RBAC), they take precedence.
  if (profile.provider === 'auth0' && Array.isArray(profile.auth0Permissions) && profile.auth0Permissions.length) {
    permissions = profile.auth0Permissions;
    role = profile.auth0Role || roleFromPermissions(permissions);
  }
  return {
    // Auth0 subjects already carry their connection prefix (e.g. "google-oauth2|123", "auth0|abc")
    sub: String(profile.id).includes('|') ? String(profile.id) : `${profile.provider}|${profile.id}`,
    provider: profile.provider,
    name: profile.name || profile.login || profile.email,
    email: profile.email || null,
    picture: profile.picture || null,
    username: profile.email || (profile.login ? `github:${profile.login}` : `${profile.provider}|${profile.id}`),
    role,
    permissions,
  };
}

/** Principal from a verified, locally issued JWT. */
function fromLocalClaims(claims) {
  return {
    sub: claims.sub,
    provider: claims.provider || 'local',
    name: claims.name,
    email: claims.email || null,
    picture: claims.picture || null,
    username: claims.username || claims.email || claims.sub,
    role: claims.role,
    permissions: Array.isArray(claims.permissions) ? claims.permissions : [],
    tokenType: 'local-jwt',
  };
}

/**
 * Principal from a verified Auth0 access token.
 * Permissions come from the "permissions" claim (Auth0 RBAC with
 * "Add Permissions in the Access Token" enabled) or from "scope".
 */
function fromAuth0Claims(claims, rolesClaim) {
  const permissions = Array.isArray(claims.permissions) && claims.permissions.length
    ? claims.permissions
    : String(claims.scope || '').split(' ').filter((s) => s.includes(':'));
  const roles = Array.isArray(claims[rolesClaim]) ? claims[rolesClaim] : [];
  const role = roles.length ? String(roles[0]).toUpperCase() : roleFromPermissions(permissions);
  const isMachine = String(claims.gty || '') === 'client-credentials';
  return {
    sub: claims.sub,
    provider: 'auth0',
    name: claims.name || (isMachine ? 'Auth0 machine-to-machine client' : claims.sub),
    email: claims.email || null,
    picture: null,
    username: claims.email || claims.sub,
    role,
    permissions,
    tokenType: 'auth0-access-token',
  };
}

module.exports = { fromProviderProfile, fromLocalClaims, fromAuth0Claims };
