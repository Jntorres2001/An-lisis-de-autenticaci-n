const { ICustomerRepository } = require('../contracts');

class PostgresCustomerRepository extends ICustomerRepository {
  constructor(pool) { super(); this.pool = pool; }

  async findAll() {
    const { rows } = await this.pool.query(
      `SELECT customer_id, first_name, last_name, email, is_active
         FROM customer ORDER BY customer_id`);
    return rows;
  }

  async findActiveById(tx, id) {
    const { rows } = await tx.query(
      'SELECT customer_id, first_name, last_name, email FROM customer WHERE customer_id = $1 AND is_active = TRUE', [id]);
    return rows[0] || null;
  }

  async findDefaultAddressId(tx, customerId) {
    const { rows } = await tx.query(
      `SELECT address_id FROM address WHERE customer_id = $1
        ORDER BY is_default DESC, address_id LIMIT 1`, [customerId]);
    return rows[0] ? rows[0].address_id : null;
  }
}

module.exports = PostgresCustomerRepository;
