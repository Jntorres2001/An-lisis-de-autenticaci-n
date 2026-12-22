const { IPurchaseService } = require('../contracts');
const {
  ValidationError, NotFoundError, InsufficientStockError, SimulatedError,
} = require('../errors/AppError');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * REAL SERVICE of the main business operation: PURCHASE, ITEMS AND PAYMENT.
 *
 *   BEGIN
 *    1. Verify active customer             (customer)
 *    2. Create 'pending' order             (orders)
 *    3. For each product: lock the row (SELECT ... FOR UPDATE), check stock,
 *       register the item                  (product, order_item)  -> trigger recalculates total
 *    4. Process payment (Strategy/OCP -> Adapter -> Circuit Breaker) and register it (payment)
 *    5. Confirm the order                  (orders)  -> trigger reduces stock
 *    6. [optional] SIMULATED ERROR         -> full ROLLBACK
 *   COMMIT
 *   7. Publish the ORDER_CONFIRMED event (Observer)
 *
 * D: depends only on injected contracts (repositories, payment method registry, publisher).
 */
class PurchaseService extends IPurchaseService {
  constructor({ tx, customers, stock, orders, payments, paymentMethods, events, logger = console }) {
    super();
    Object.assign(this, { tx, customers, stock, orders, payments, paymentMethods, events, logger });
  }

  validate(req) {
    const errors = [];
    if (!Number.isInteger(Number(req.customerId))) errors.push('customerId is required');
    if (!Array.isArray(req.items) || req.items.length === 0) errors.push('items: at least one product');
    (req.items || []).forEach((it, i) => {
      if (!Number.isInteger(Number(it.productId))) errors.push(`items[${i}].productId is invalid`);
      if (!Number.isInteger(Number(it.quantity)) || Number(it.quantity) <= 0) errors.push(`items[${i}].quantity must be > 0`);
    });
    if (!this.paymentMethods.get(req.paymentMethod)) errors.push(`paymentMethod must be one of: ${this.paymentMethods.codes().join(', ')}`);
    if (errors.length) throw new ValidationError('Invalid purchase request', { errors });
  }

  async purchase(req, ctx = {}) {
    this.validate(req);
    const label = ctx.label || `purchase-${Date.now().toString(36)}`;
    const log = (m) => this.logger.log(`[TX ${label}] ${m}`);
    // Fixed locking order (by product_id) to avoid deadlocks
    const items = [...req.items]
      .map((i) => ({ productId: Number(i.productId), quantity: Number(i.quantity) }))
      .sort((a, b) => a.productId - b.productId);
    let customerName;

    try {
      const result = await this.tx.run(async (tx) => {
        const customer = await this.customers.findActiveById(tx, Number(req.customerId));
        if (!customer) throw new NotFoundError(`Customer ${req.customerId} does not exist or is inactive`);
        customerName = `${customer.first_name} ${customer.last_name}`;
        log(`1. customer verified: ${customerName}`);

        const addressId = await this.customers.findDefaultAddressId(tx, customer.customer_id);
        const order = await this.orders.createPending(tx, customer.customer_id, addressId);
        log(`2. order #${order.order_id} created (pending)`);

        for (const it of items) {
          log(`3. requesting FOR UPDATE lock on product ${it.productId}...`);
          const t0 = Date.now();
          const p = await this.stock.lockForUpdate(tx, it.productId);
          const waited = Date.now() - t0;
          if (!p || !p.is_active) throw new NotFoundError(`Product ${it.productId} does not exist or is inactive`);
          log(`   lock obtained for '${p.name}' (waited ${waited} ms) current stock=${p.stock_qty}`);
          if (p.stock_qty < it.quantity) {
            throw new InsufficientStockError(`Insufficient stock for '${p.name}': available ${p.stock_qty}, requested ${it.quantity}`,
              { productId: p.product_id, available: p.stock_qty, requested: it.quantity });
          }
          if (ctx.demoDelayMs) { log(`   (demo) holding the lock for ${ctx.demoDelayMs} ms`); await sleep(ctx.demoDelayMs); }
          await this.orders.addItem(tx, order.order_id, p.product_id, it.quantity, p.price);
          log(`   item registered: ${it.quantity} x ${p.name} @ ${p.price}`);
        }

        const total = await this.orders.getTotal(tx, order.order_id);
        const method = this.paymentMethods.get(req.paymentMethod);
        log(`4. processing payment ${method.code} for $${total}`);
        const pay = await method.process(total, `ORD${order.order_id}`);
        const payment = await this.payments.register(tx, {
          orderId: order.order_id, method: method.code, status: pay.status, amount: total,
        });
        log(`   payment #${payment.payment_id} registered (${pay.status}) tx=${pay.transactionId || '-'}`);

        await this.orders.confirm(tx, order.order_id);
        log('5. order confirmed -> trigger trg_reduce_stock reduced the inventory');

        if (req.simulateError) {
          log('6. *** SIMULATED ERROR after reducing the inventory ***');
          throw new SimulatedError('Simulated error in the middle of the operation (ATOMICITY demonstration)',
            { discardedOrderId: order.order_id });
        }

        return {
          orderId: order.order_id, customerName, total, status: 'confirmed',
          paymentId: payment.payment_id, paymentStatus: pay.status, transactionId: pay.transactionId,
          items,
        };
      }, { label });

      await this.events.publish('ORDER_CONFIRMED', { ...result, operator: ctx.operator });
      return result;
    } catch (err) {
      await this.events.publish('ORDER_FAILED', {
        operator: ctx.operator, customerName, reason: err.message, code: err.code || 'ERROR',
      });
      throw err;
    }
  }
}

module.exports = PurchaseService;
