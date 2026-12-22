const { IOrderRepository } = require('../contracts');

/**
 * Orders and their items (orders + order_item).
 * Note: the original database has two triggers that are reused:
 *  - trg_update_order_total: recalculates orders.total_amount when an order_item is inserted.
 *  - trg_reduce_stock: when the order goes from 'pending' to 'confirmed' it reduces product.stock_qty.
 *    CHECK (stock_qty >= 0) guarantees that the stock is never negative.
 */
class PostgresOrderRepository extends IOrderRepository {
  constructor(pool) { super(); this.pool = pool; }

  async createPending(tx, customerId, addressId) {
    const { rows } = await tx.query(
      `INSERT INTO orders (customer_id, address_id, status, total_amount)
       VALUES ($1, $2, 'pending', 0) RETURNING order_id, status, created_at`, [customerId, addressId]);
    return rows[0];
  }

  async addItem(tx, orderId, productId, quantity, unitPrice) {
    const { rows } = await tx.query(
      `INSERT INTO order_item (order_id, product_id, quantity, unit_price)
       VALUES ($1,$2,$3,$4) RETURNING order_item_id`, [orderId, productId, quantity, unitPrice]);
    return rows[0];
  }

  async getTotal(tx, orderId) {
    const { rows } = await tx.query('SELECT total_amount FROM orders WHERE order_id = $1', [orderId]);
    return rows[0].total_amount;
  }

  async confirm(tx, orderId) {
    // Fires trg_reduce_stock (reduces the inventory)
    await tx.query(
      `UPDATE orders SET status = 'confirmed', updated_at = CURRENT_TIMESTAMP WHERE order_id = $1`, [orderId]);
  }

  async findAll(limit = 50) {
    const { rows } = await this.pool.query(
      `SELECT o.order_id, o.status, o.total_amount, o.created_at,
              c.first_name || ' ' || c.last_name AS customer,
              p.method AS payment_method, p.status AS payment_status,
              (SELECT COUNT(*) FROM order_item oi WHERE oi.order_id = o.order_id)::int AS items
         FROM orders o
         JOIN customer c ON c.customer_id = o.customer_id
         LEFT JOIN payment p ON p.order_id = o.order_id
        ORDER BY o.order_id DESC LIMIT $1`, [limit]);
    return rows;
  }

  async findDetail(orderId) {
    const head = await this.pool.query(
      `SELECT o.*, c.first_name || ' ' || c.last_name AS customer FROM orders o
         JOIN customer c ON c.customer_id = o.customer_id WHERE o.order_id = $1`, [orderId]);
    if (!head.rows[0]) return null;
    const items = await this.pool.query(
      `SELECT oi.*, p.name FROM order_item oi JOIN product p ON p.product_id = oi.product_id
        WHERE oi.order_id = $1 ORDER BY oi.order_item_id`, [orderId]);
    const pays = await this.pool.query('SELECT * FROM payment WHERE order_id = $1', [orderId]);
    return { ...head.rows[0], items: items.rows, payments: pays.rows };
  }

  async counts() {
    const { rows } = await this.pool.query(
      `SELECT (SELECT COUNT(*) FROM orders)::int AS orders,
              (SELECT COUNT(*) FROM order_item)::int AS order_items,
              (SELECT COUNT(*) FROM payment)::int AS payments`);
    return rows[0];
  }
}

module.exports = PostgresOrderRepository;
