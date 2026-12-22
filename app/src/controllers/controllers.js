const express = require('express');

/**
 * S: controllers only translate HTTP <-> services. They contain no SQL or business rules.
 *
 * Authorization is enforced HERE, on the backend, for every protected route:
 *   auth.authenticate              -> 401 when the bearer token is missing/invalid/expired/revoked
 *   auth.requirePermissions(perm)  -> 403 when the authenticated user lacks the permission
 * Public routes (product catalogue reads) keep working without a token.
 */
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function productRouter(productService, auth) {
  const r = express.Router();
  const canWrite = [auth.authenticate, auth.requirePermissions(auth.PERMISSIONS.WRITE_PRODUCTS)];
  r.get('/', wrap(async (req, res) => res.json(await productService.list(req.query.todos === 'true'))));
  r.get('/categorias', wrap(async (_req, res) => res.json(await productService.categories())));
  r.get('/:id', wrap(async (req, res) => res.json(await productService.get(Number(req.params.id)))));
  r.post('/', ...canWrite, wrap(async (req, res) => res.status(201).json(await productService.create(req.body))));
  r.put('/:id', ...canWrite, wrap(async (req, res) => res.json(await productService.update(Number(req.params.id), req.body))));
  r.delete('/:id', ...canWrite, wrap(async (req, res) => res.json(await productService.remove(Number(req.params.id), req.query.fisica === 'true'))));
  return r;
}

function purchaseRouter(purchaseService /* <- receives the PROXY, which fulfills IPurchaseService */, orderRepo, customerRepo, auth) {
  const r = express.Router();
  const P = auth.PERMISSIONS;
  // Protected resource #1: transactional purchase (create:orders)
  r.post('/compras', auth.authenticate, auth.requirePermissions(P.CREATE_ORDERS), wrap(async (req, res) => {
    // The operator and role come from the VERIFIED token, never from a client header.
    const result = await purchaseService.purchase(req.body, {
      operator: req.user.username, role: req.user.role,
      label: req.body.etiqueta, demoDelayMs: Number(req.body.demoDelayMs || 0),
    });
    res.status(201).json({ ok: true, mensaje: 'COMMIT successful', ...result });
  }));
  // Protected resource #2: orders (read:orders)
  const canReadOrders = [auth.authenticate, auth.requirePermissions(P.READ_ORDERS)];
  r.get('/pedidos', ...canReadOrders, wrap(async (_req, res) => res.json(await orderRepo.findAll())));
  r.get('/pedidos/conteo', ...canReadOrders, wrap(async (_req, res) => res.json(await orderRepo.counts())));
  r.get('/pedidos/:id', ...canReadOrders, wrap(async (req, res) => {
    const d = await orderRepo.findDetail(Number(req.params.id));
    if (!d) return res.status(404).json({ ok: false, error: 'Order does not exist' });
    res.json(d);
  }));
  // Protected resource #3: customers (personal data, read:customers)
  r.get('/clientes', auth.authenticate, auth.requirePermissions(P.READ_CUSTOMERS),
    wrap(async (_req, res) => res.json(await customerRepo.findAll())));
  return r;
}

function systemRouter({ breaker, externalUrl, auditRepo, uiFeed, memoryLog, paymentGateway, paymentMethods, auth }) {
  const r = express.Router();
  const P = auth.PERMISSIONS;
  const canManage = [auth.authenticate, auth.requirePermissions(P.MANAGE_SYSTEM)];
  const canAudit = [auth.authenticate, auth.requirePermissions(P.READ_AUDIT)];
  r.get('/circuit', (_req, res) => res.json(breaker.snapshot()));
  r.post('/circuit/reset', ...canManage, (_req, res) => { breaker.reset(); res.json(breaker.snapshot()); });
  // Direct trial call to the gateway (goes through Circuit Breaker -> Adapter -> external service)
  r.post('/circuit/probar', ...canManage, wrap(async (_req, res) => {
    try {
      const out = await paymentGateway.pay(1.0, `PING${Date.now()}`);
      res.json({ ok: true, out, circuit: breaker.snapshot() });
    } catch (e) {
      res.status(e.status || 502).json({ ok: false, error: e.message, code: e.code, circuit: breaker.snapshot() });
    }
  }));
  // Control of the simulated external service (for the demo: fail / recover)
  r.post('/externo/modo', ...canManage, wrap(async (req, res) => {
    const resp = await fetch(`${externalUrl}/admin/mode`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: req.body.mode }),
    });
    res.status(resp.status).json(await resp.json());
  }));
  r.get('/externo/estado', wrap(async (_req, res) => {
    try { const resp = await fetch(`${externalUrl}/admin/stats`); res.json(await resp.json()); }
    catch (e) { res.json({ mode: 'unreachable', error: e.message }); }
  }));
  // Protected resource #4: audit trail, observer events and server logs (read:audit)
  r.get('/auditoria', ...canAudit, wrap(async (_req, res) => res.json(await auditRepo.latest(40))));
  r.get('/eventos', ...canAudit, (_req, res) => res.json(uiFeed.list()));
  r.get('/logs', ...canAudit, (_req, res) => res.json(memoryLog.lines()));
  r.get('/meta', (_req, res) => res.json({ metodosPago: paymentMethods.codes() }));
  return r;
}

module.exports = { productRouter, purchaseRouter, systemRouter };
