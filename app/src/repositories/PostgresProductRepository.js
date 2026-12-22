const { IProductReader } = require('../contracts');

/**
 * Concrete PostgreSQL implementation of the product contracts.
 * Implements IProductReader, IProductWriter and IStockRepository (separate contracts).
 * S: it only contains SQL for the product table.
 */
class PostgresProductRepository extends IProductReader {
  constructor(pool) { super(); this.pool = pool; }

  // ---------- IProductReader ----------
  async findAll({ includeInactive = false } = {}) {
    const { rows } = await this.pool.query(
      `SELECT p.product_id, p.name, p.description, p.price, p.stock_qty, p.sku, p.is_active,
              p.category_id, c.name AS category
         FROM product p LEFT JOIN category c ON c.category_id = p.category_id
        WHERE ($1::boolean OR p.is_active = TRUE)
        ORDER BY p.product_id`, [includeInactive]);
    return rows;
  }

  async findById(id) {
    const { rows } = await this.pool.query(
      `SELECT p.*, c.name AS category FROM product p
         LEFT JOIN category c ON c.category_id = p.category_id WHERE p.product_id = $1`, [id]);
    return rows[0] || null;
  }

  async findCategories() {
    const { rows } = await this.pool.query('SELECT category_id, name FROM category ORDER BY category_id');
    return rows;
  }

  // ---------- IProductWriter ----------
  async create({ name, description, price, stock_qty, sku, category_id }) {
    const { rows } = await this.pool.query(
      `INSERT INTO product (name, description, price, stock_qty, sku, category_id)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [name, description || null, price, stock_qty, sku || null, category_id || null]);
    return rows[0];
  }

  async update(id, { name, description, price, stock_qty, sku, category_id, is_active }) {
    const { rows } = await this.pool.query(
      `UPDATE product SET
          name = COALESCE($2, name),
          description = COALESCE($3, description),
          price = COALESCE($4, price),
          stock_qty = COALESCE($5, stock_qty),
          sku = COALESCE($6, sku),
          category_id = COALESCE($7, category_id),
          is_active = COALESCE($8, is_active)
        WHERE product_id = $1 RETURNING *`,
      [id, name ?? null, description ?? null, price ?? null, stock_qty ?? null, sku ?? null,
        category_id ?? null, is_active ?? null]);
    return rows[0] || null;
  }

  async softDelete(id) {
    const { rows } = await this.pool.query(
      'UPDATE product SET is_active = FALSE WHERE product_id = $1 RETURNING *', [id]);
    return rows[0] || null;
  }

  async hardDelete(id) {
    // If the product has order items, the FK prevents it (23503) -> controlled error
    const { rowCount } = await this.pool.query('DELETE FROM product WHERE product_id = $1', [id]);
    return rowCount > 0;
  }

  // ---------- IStockRepository ----------
  /** Pessimistic row lock: SELECT ... FOR UPDATE (concurrency control). */
  async lockForUpdate(tx, productId) {
    const { rows } = await tx.query(
      `SELECT product_id, name, price, stock_qty, is_active
         FROM product WHERE product_id = $1 FOR UPDATE`, [productId]);
    return rows[0] || null;
  }
}

module.exports = PostgresProductRepository;
