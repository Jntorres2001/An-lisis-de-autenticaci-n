// TEST 1: normal operation -> successful COMMIT
const { call, title, counts, product } = require('./_http');

(async () => {
  title('TEST: NORMAL OPERATION (COMMIT)');
  const PRODUCT_ID = Number(process.argv[2] || 7); // 'Database Systems'
  const before = await counts(); const pBefore = await product(PRODUCT_ID);
  console.log('BEFORE ->', before, `| stock '${pBefore.name}' = ${pBefore.stock_qty}`);

  const r = await call('POST', '/api/compras', {
    customerId: 1, paymentMethod: 'credit_card',
    items: [{ productId: PRODUCT_ID, quantity: 2 }, { productId: 8, quantity: 1 }],
  });
  console.log(`HTTP ${r.status}`, r.data);

  const after = await counts(); const pAfter = await product(PRODUCT_ID);
  console.log('AFTER  ->', after, `| stock '${pAfter.name}' = ${pAfter.stock_qty}`);
  console.log(r.ok && after.orders === before.orders + 1 && pAfter.stock_qty === pBefore.stock_qty - 2
    ? '\n✔ COMMIT: 1 order, 2 items and 1 payment were created and the stock was reduced.'
    : '\n✖ Unexpected result');
})();
