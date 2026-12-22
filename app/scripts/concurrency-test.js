// TEST 4: isolation / concurrency - two customers buy the LAST unit at the same time
const { call, title, productBySku } = require('./_http');

(async () => {
  title('TEST: ISOLATION (TWO CONCURRENT PURCHASES OF THE LAST UNIT)');
  let p = await productBySku('DEMO-LAST-001');
  await call('PUT', `/api/productos/${p.product_id}`, { stock_qty: 1, is_active: true }); // prepare the scenario
  p = await productBySku('DEMO-LAST-001');
  console.log(`Product #${p.product_id} '${p.name}' initial stock = ${p.stock_qty}\n`);

  const buy = (label, customerId) => call('POST', '/api/compras', {
    customerId, paymentMethod: 'credit_card', etiqueta: label,
    demoDelayMs: 1500, // holds the lock 1.5 s so that the wait is visible
    items: [{ productId: p.product_id, quantity: 1 }],
  }).then((r) => ({ label, ...r }));

  const t0 = Date.now();
  const results = await Promise.all([buy('Customer-A', 1), buy('Customer-B', 2)]); // in parallel
  for (const r of results) {
    console.log(`${r.label}: HTTP ${r.status} -> ${r.ok ? `COMMIT order #${r.data.orderId}` : `ROLLBACK [${r.data.code}] ${r.data.error}`}  (${Date.now() - t0} ms)`);
  }
  const final = await productBySku('DEMO-LAST-001');
  const oks = results.filter((r) => r.ok).length;
  console.log(`\nFinal stock = ${final.stock_qty} | successful purchases = ${oks}`);
  console.log(oks === 1 && final.stock_qty === 0
    ? '✔ Consistent result: only ONE purchase got the last unit; the other waited for the lock (SELECT ... FOR UPDATE), saw stock 0 and was rejected.'
    : '✖ Inconsistent result');
  console.log('\nSee in the server logs the messages "[TX Customer-A]" and "[TX Customer-B]" with the lock waiting time.');
})();
