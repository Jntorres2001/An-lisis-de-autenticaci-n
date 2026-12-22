// Single responsibility: open, confirm (COMMIT) or undo (ROLLBACK) real PostgreSQL transactions.
class TransactionManager {
  constructor(pool, logger = console) {
    this.pool = pool;
    this.logger = logger;
  }

  /**
   * Runs `work(tx)` inside BEGIN ... COMMIT.
   * If `work` throws any error -> ROLLBACK and the error is rethrown.
   */
  async run(work, { label = 'tx', isolation = 'READ COMMITTED' } = {}) {
    const client = await this.pool.connect();
    const t0 = Date.now();
    try {
      await client.query(`BEGIN ISOLATION LEVEL ${isolation}`);
      this.logger.log(`[TX ${label}] BEGIN (${isolation})`);
      const result = await work(client);
      await client.query('COMMIT');
      this.logger.log(`[TX ${label}] COMMIT  (${Date.now() - t0} ms)`);
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      this.logger.log(`[TX ${label}] ROLLBACK -> ${err.message}`);
      throw err;
    } finally {
      client.release();
    }
  }
}

module.exports = TransactionManager;
