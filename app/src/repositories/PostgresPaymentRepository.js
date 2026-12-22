const { IPaymentRepository } = require('../contracts');

class PostgresPaymentRepository extends IPaymentRepository {
  async register(tx, { orderId, method, status, amount }) {
    const { rows } = await tx.query(
      `INSERT INTO payment (order_id, method, status, amount, paid_at)
       VALUES ($1,$2,$3::varchar,$4, CASE WHEN $3::varchar = 'completed' THEN CURRENT_TIMESTAMP ELSE NULL END)
       RETURNING payment_id, status`, [orderId, method, status, amount]);
    return rows[0];
  }
}

module.exports = PostgresPaymentRepository;
