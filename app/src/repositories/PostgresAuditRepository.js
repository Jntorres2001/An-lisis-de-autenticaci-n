const { IAuditRepository } = require('../contracts');

// Auditing uses its own connection (outside the business transaction),
// so it is recorded even when the purchase does a ROLLBACK.
class PostgresAuditRepository extends IAuditRepository {
  constructor(pool) { super(); this.pool = pool; }

  async write({ operator, action, entity = null, entityId = null, result, detail = {} }) {
    await this.pool.query(
      `INSERT INTO audit_log (operator, action, entity, entity_id, result, detail)
       VALUES ($1,$2,$3,$4,$5,$6)`, [operator, action, entity, entityId, result, JSON.stringify(detail)]);
  }

  async latest(limit = 30) {
    const { rows } = await this.pool.query(
      'SELECT * FROM audit_log ORDER BY audit_id DESC LIMIT $1', [limit]);
    return rows;
  }
}

module.exports = PostgresAuditRepository;
