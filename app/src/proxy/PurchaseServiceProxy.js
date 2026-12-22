const { IPurchaseService } = require('../contracts');
const { AccessDeniedError, ValidationError } = require('../errors/AppError');

/**
 * PROXY PATTERN (protection + auditing)
 *
 *   Client (PurchaseController / UI / scripts)
 *        ↓   purchase(req, ctx)
 *   PurchaseServiceProxy      <- this file
 *        ↓   (only if the validations pass)
 *   PurchaseService           <- real service
 *
 * Tasks of the Proxy:
 *   1. Validate access: the role (taken from the JWT already verified by the middleware) must be ADMIN or VENDEDOR.
 *      Defense in depth: the route already requires the "create:orders" permission;
 *      the Proxy checks the role again before reaching the real service.
 *   2. Validate a precondition: at most 10 units per line and 5 lines per purchase.
 *   3. Record who executes, date/time and result in audit_log (auditing).
 * It implements the same IPurchaseService contract as the real service, so it is transparent.
 */
class PurchaseServiceProxy extends IPurchaseService {
  constructor({ realService, auditRepository, logger = console }) {
    super();
    this.real = realService;
    this.audit = auditRepository;
    this.logger = logger;
    this.allowedRoles = ['ADMIN', 'VENDEDOR'];
  }

  async purchase(req, ctx = {}) {
    const operator = ctx.operator || 'anonymous';
    const role = ctx.role; // comes from the verified token (req.user.role)
    const at = new Date().toISOString();
    this.logger.log(`[PROXY] ${at} operator='${operator}' role=${role || 'UNKNOWN'} requests PURCHASE`);

    if (!role || !this.allowedRoles.includes(role)) {
      await this.audit.write({ operator, action: 'PURCHASE', entity: 'orders', result: 'DENIED', detail: { at, reason: 'role without permission', request: req } });
      this.logger.log('[PROXY] access DENIED -> the real service is NOT executed');
      throw new AccessDeniedError(`Operator '${operator}' is not allowed to register purchases`);
    }

    const items = Array.isArray(req.items) ? req.items : [];
    if (items.length > 5 || items.some((i) => Number(i.quantity) > 10)) {
      await this.audit.write({ operator, action: 'PURCHASE', entity: 'orders', result: 'DENIED', detail: { at, reason: 'purchase limit exceeded' } });
      throw new ValidationError('Proxy limit: at most 5 products and 10 units per product in one purchase');
    }

    const t0 = Date.now();
    try {
      const result = await this.real.purchase(req, { ...ctx, operator });
      await this.audit.write({ operator, action: 'PURCHASE', entity: 'orders', entityId: result.orderId, result: 'OK', detail: { at, ms: Date.now() - t0, total: result.total } });
      this.logger.log(`[PROXY] purchase #${result.orderId} OK in ${Date.now() - t0} ms (audited)`);
      return result;
    } catch (err) {
      await this.audit.write({ operator, action: 'PURCHASE', entity: 'orders', result: 'ERROR', detail: { at, ms: Date.now() - t0, error: err.message, code: err.code } });
      this.logger.log(`[PROXY] purchase with ERROR audited: ${err.message}`);
      throw err;
    }
  }
}

module.exports = PurchaseServiceProxy;
