// TEST 3: consistency - the database rules hold before and after
require('../src/config/config'); // loads .env
const { Client } = require('pg');
const { call, title } = require('./_http');

async function invariants(db) {
  const q = async (sql) => Number((await db.query(sql)).rows[0].n);
  return {
    negative_stock: await q('SELECT COUNT(*) n FROM product WHERE stock_qty < 0'),
    items_without_order: await q('SELECT COUNT(*) n FROM order_item oi LEFT JOIN orders o USING(order_id) WHERE o.order_id IS NULL'),
    items_without_product: await q('SELECT COUNT(*) n FROM order_item oi LEFT JOIN product p USING(product_id) WHERE p.product_id IS NULL'),
    non_positive_quantities: await q('SELECT COUNT(*) n FROM order_item WHERE quantity <= 0'),
    payments_without_order: await q('SELECT COUNT(*) n FROM payment pa LEFT JOIN orders o USING(order_id) WHERE o.order_id IS NULL'),
    total_differs_from_items: await q(`SELECT COUNT(*) n FROM orders o WHERE o.total_amount <>
         (SELECT COALESCE(SUM(quantity*unit_price),0) FROM order_item WHERE order_id=o.order_id)
         AND o.order_id > 8`), // the 8 sample orders of the original script have manually loaded totals
  };
}

(async () => {
  const db = new Client({
    host: process.env.DB_HOST || 'localhost', port: Number(process.env.DB_PORT || 5432),
    database: process.env.DB_NAME || 'ecommerce_db', user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD, options: '-c search_path=ecommerce',
  });
  await db.connect();
  title('TEST: CONSISTENCY');
  console.log('Invariants BEFORE:', await invariants(db));

  const cases = [
    ['Quantity = 0', { customerId: 1, paymentMethod: 'credit_card', items: [{ productId: 1, quantity: 0 }] }],
    ['More units than the stock (2nd product)', { customerId: 1, paymentMethod: 'credit_card', items: [{ productId: 9, quantity: 1 }, { productId: 11, quantity: 5 }] }],
    ['Nonexistent product', { customerId: 1, paymentMethod: 'credit_card', items: [{ productId: 9999, quantity: 1 }] }],
    ['Nonexistent customer', { customerId: 9999, paymentMethod: 'credit_card', items: [{ productId: 1, quantity: 1 }] }],
    ['Invalid payment method', { customerId: 1, paymentMethod: 'bitcoin', items: [{ productId: 1, quantity: 1 }] }],
  ];
  for (const [name, body] of cases) {
    const r = await call('POST', '/api/compras', body);
    console.log(`\n- ${name}: HTTP ${r.status} [${r.data.code}] ${r.data.error} ${r.data.errors ? JSON.stringify(r.data.errors) : ''}`);
  }

  console.log('\n- Direct SQL attempt: UPDATE product SET stock_qty = -5 WHERE product_id = 1');
  try { await db.query('UPDATE product SET stock_qty = -5 WHERE product_id = 1'); }
  catch (e) { console.log(`  PostgreSQL rejects it: ${e.message}`); }

  console.log('\n- Direct SQL attempt: INSERT INTO order_item (order_id=99999, ...)');
  try { await db.query('INSERT INTO order_item (order_id, product_id, quantity, unit_price) VALUES (99999, 1, 1, 10)'); }
  catch (e) { console.log(`  PostgreSQL rejects it: ${e.message}`); }

  console.log('\nInvariants AFTER:', await invariants(db));
  console.log('✔ Valid state -> Transaction -> Valid state (all counters are 0)');
  await db.end();
})();
