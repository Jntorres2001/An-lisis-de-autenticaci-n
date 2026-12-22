/**
 * ENTRY POINT / COMPOSITION ROOT
 * Here (and only here) the concrete classes are created and injected as contracts.
 * D - Dependency Inversion: changing PostgreSQL, the payment provider or the notification
 *     channel is done in this file without touching the services.
 */
const path = require('path');
const express = require('express');
const config = require('./config/config');
const { createPool } = require('./db/pool');
const TransactionManager = require('./db/TransactionManager');
const { AppError, fromPg } = require('./errors/AppError');

const PostgresProductRepository = require('./repositories/PostgresProductRepository');
const PostgresCustomerRepository = require('./repositories/PostgresCustomerRepository');
const PostgresOrderRepository = require('./repositories/PostgresOrderRepository');
const PostgresPaymentRepository = require('./repositories/PostgresPaymentRepository');
const PostgresAuditRepository = require('./repositories/PostgresAuditRepository');

const ProductService = require('./services/ProductService');
const PurchaseService = require('./services/PurchaseService');
const PurchaseServiceProxy = require('./proxy/PurchaseServiceProxy');

const ExternalPaymentAdapter = require('./adapters/ExternalPaymentAdapter');
const CircuitBreaker = require('./resilience/CircuitBreaker');
const CircuitBreakerPaymentGateway = require('./resilience/CircuitBreakerPaymentGateway');
const { CardPayment, ExternalWalletPayment, CashOnDeliveryPayment, PaymentMethodRegistry } = require('./payments/methods');

const EventBus = require('./observer/EventBus');
const { AuditObserver, NotificationObserver, ActivityLogObserver, UiFeedObserver } = require('./observer/observers');
const { ConsoleNotification, FileNotification } = require('./notifications/channels');
const { productRouter, purchaseRouter, systemRouter } = require('./controllers/controllers');
const { createAuthModule } = require('./auth');

// ---- Logger: console + memory (to show the logs in the interface) ----
const memoryLog = (() => {
  const buf = [];
  return {
    log: (...a) => {
      const line = `${new Date().toISOString().substring(11, 23)} ${a.join(' ')}`;
      console.log(line);
      buf.push(line); if (buf.length > 300) buf.shift();
    },
    lines: () => buf.slice(-150),
  };
})();
const logger = memoryLog;

// ---- Infrastructure ----
const pool = createPool();
const tx = new TransactionManager(pool, logger);

// ---- Concrete repositories (PostgreSQL) ----
const productRepo = new PostgresProductRepository(pool);
const customerRepo = new PostgresCustomerRepository(pool);
const orderRepo = new PostgresOrderRepository(pool);
const paymentRepo = new PostgresPaymentRepository();
const auditRepo = new PostgresAuditRepository(pool);

// ---- Payments: Adapter wrapped by the Circuit Breaker ----
const breaker = new CircuitBreaker({ name: 'external-payments', ...config.circuitBreaker, logger });
const adapter = new ExternalPaymentAdapter({ baseUrl: config.externalPayment.url, timeoutMs: config.externalPayment.timeoutMs, logger });
const paymentGateway = new CircuitBreakerPaymentGateway(adapter, breaker);
const paymentMethods = new PaymentMethodRegistry()
  .register(new CardPayment(paymentGateway, 'credit_card'))
  .register(new CardPayment(paymentGateway, 'debit_card'))
  .register(new ExternalWalletPayment(paymentGateway))
  .register(new CashOnDeliveryPayment());

// ---- Observer ----
const channel = config.notificationChannel === 'file'
  ? new FileNotification(config.logsDir)
  : new ConsoleNotification(logger);   // Liskov: either one works
const uiFeed = new UiFeedObserver();
const events = new EventBus(logger);
[new AuditObserver(auditRepo), new NotificationObserver(channel), new ActivityLogObserver(config.logsDir), uiFeed]
  .forEach((o) => { events.subscribe('ORDER_CONFIRMED', o); events.subscribe('ORDER_FAILED', o); });

// ---- Services ----
const productService = new ProductService({ reader: productRepo, writer: productRepo });
const realPurchaseService = new PurchaseService({
  tx, customers: customerRepo, stock: productRepo, orders: orderRepo, payments: paymentRepo,
  paymentMethods, events, logger,
});
const purchaseService = new PurchaseServiceProxy({
  realService: realPurchaseService, auditRepository: auditRepo, logger,
});

// ---- Authentication & authorization (OAuth 2.0, OIDC, JWT, Auth0) ----
const auth = createAuthModule(config.auth, logger);

// ---- HTTP ----
const app = express();
app.disable('x-powered-by');
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));
app.use('/auth', auth.sessionMiddleware, auth.authRouter);      // login / callback / logout
app.use('/api', auth.identityApi);                              // /api/perfil, /api/auth/verify
app.use('/api/productos', productRouter(productService, auth));
app.use('/api', purchaseRouter(purchaseService, orderRepo, customerRepo, auth));
app.use('/api/sistema', systemRouter({
  breaker, externalUrl: config.externalPayment.url, auditRepo, uiFeed, memoryLog,
  paymentGateway, paymentMethods, auth,
}));
app.get('/api/salud', async (_req, res) => {
  const { rows } = await pool.query('SELECT NOW() AS db_time, current_database() AS db');
  res.json({ ok: true, ...rows[0] });
});

// Centralized and controlled error handling
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  const e = err instanceof AppError ? err : (fromPg(err) || new AppError('Internal error', 500, 'INTERNAL'));
  if (e.status >= 500 && !(err instanceof AppError)) logger.log(`[ERROR] ${err.stack}`);
  if (e.status === 401 || e.status === 403) logger.log(`[AUTH] ${e.status} ${e.code} ${_req.method} ${_req.originalUrl}: ${e.message}`);
  if (e.headers) res.set(e.headers);
  res.status(e.status).json({ ok: false, error: e.message, code: e.code, ...e.extra });
});

async function start() {
  for (let i = 1; i <= 20; i++) {
    try { await pool.query('SELECT 1'); break; } catch (e) {
      logger.log(`[DB] waiting for PostgreSQL (${i}/20): ${e.message}`);
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  app.listen(config.port, () => logger.log(`[APP] E-Commerce application listening on http://localhost:${config.port}`));
}
start();

module.exports = app;
