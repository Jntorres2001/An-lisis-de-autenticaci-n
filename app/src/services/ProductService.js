const { ValidationError, NotFoundError } = require('../errors/AppError');

/**
 * S: only business rules of the product CRUD (validations).
 * D: receives the IProductReader / IProductWriter contracts, not the PostgreSQL class.
 */
class ProductService {
  constructor({ reader, writer }) { this.reader = reader; this.writer = writer; }

  list(includeInactive) { return this.reader.findAll({ includeInactive }); }
  categories() { return this.reader.findCategories(); }

  async get(id) {
    const p = await this.reader.findById(id);
    if (!p) throw new NotFoundError(`Product ${id} does not exist`);
    return p;
  }

  validate(d, partial = false) {
    const errors = [];
    if (!partial || d.name !== undefined) if (!d.name || String(d.name).trim().length < 2) errors.push('name: at least 2 characters');
    if (!partial || d.price !== undefined) if (!(Number(d.price) >= 0) || d.price === '' || d.price === null) errors.push('price: must be a number >= 0');
    if (!partial || d.stock_qty !== undefined) if (!Number.isInteger(Number(d.stock_qty)) || Number(d.stock_qty) < 0) errors.push('stock_qty: integer >= 0');
    if (errors.length) throw new ValidationError('Invalid product data', { errors });
  }

  async create(d) {
    this.validate(d);
    return this.writer.create({ ...d, price: Number(d.price), stock_qty: Number(d.stock_qty) });
  }

  async update(id, d) {
    this.validate(d, true);
    const p = await this.writer.update(id, {
      ...d,
      price: d.price !== undefined ? Number(d.price) : undefined,
      stock_qty: d.stock_qty !== undefined ? Number(d.stock_qty) : undefined,
    });
    if (!p) throw new NotFoundError(`Product ${id} does not exist`);
    return p;
  }

  /** Logical deletion (default) or physical deletion (only without orders: enforced by the FK). */
  async remove(id, physical = false) {
    if (physical) {
      const ok = await this.writer.hardDelete(id);
      if (!ok) throw new NotFoundError(`Product ${id} does not exist`);
      return { deleted: 'physical', product_id: id };
    }
    const p = await this.writer.softDelete(id);
    if (!p) throw new NotFoundError(`Product ${id} does not exist`);
    return { deleted: 'logical', product: p };
  }
}

module.exports = ProductService;
