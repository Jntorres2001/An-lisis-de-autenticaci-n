// TEST 2: error caused in the middle of the operation -> ROLLBACK (atomicity)
const { call, title, counts, product } = require('./_http');

(async () => {
  title('TEST: ATOMICITY (SIMULATED ERROR -> ROLLBACK)');
  const PRODUCT_ID = 1;
  const before = await counts(); const pBefore = await product(PRODUCT_ID);
  console.log('BEFORE ->', before, `| stock '${pBefore.name}' = ${pBefore.stock_qty}`);
  console.log('\nSteps: 1.create order  2.register item  3.register payment  4.reduce inventory  5.SIMULATED ERROR');

  const r = await call('POST', '/api/compras', {
    customerId: 2, paymentMethod: 'cash_on_delivery', simulateError: true,
    items: [{ productId: PRODUCT_ID, quantity: 3 }],
  });
  console.log(`\nHTTP ${r.status}`, r.data);

  const after = await counts(); const pAfter = await product(PRODUCT_ID);
  console.log('\nAFTER  ->', after, `| stock '${pAfter.name}' = ${pAfter.stock_qty}`);
  const same = JSON.stringify(before) === JSON.stringify(after) && pBefore.stock_qty === pAfter.stock_qty;
  console.log(same
    ? '\n✔ ROLLBACK: no order, item, payment or stock change remained. "All or nothing".'
    : '\n✖ Partial information remained');
  if (r.data.discardedOrderId) {
    const o = await call('GET', `/api/pedidos/${r.data.discardedOrderId}`);
    console.log(`Query of order #${r.data.discardedOrderId} (created inside the transaction): HTTP ${o.status}`, o.data);
  }
})();
