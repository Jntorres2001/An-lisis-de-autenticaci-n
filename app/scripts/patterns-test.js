// TEST 7: Proxy, Observer and Adapter
const { call, title, sleep } = require('./_http');

(async () => {
  await call('POST', '/api/sistema/externo/modo', { mode: 'ok' });
  await call('POST', '/api/sistema/circuit/reset');

  title('PROXY: intercepts the operation before the real service');
  const body = { customerId: 4, paymentMethod: 'cash_on_delivery', items: [{ productId: 6, quantity: 1 }] };
  let r = await call('POST', '/api/compras', body, 'invitado');
  console.log(`operator=invitado  -> HTTP ${r.status} [${r.data.code}] ${r.data.error}`);
  r = await call('POST', '/api/compras', { ...body, items: [{ productId: 6, quantity: 50 }] }, 'vendedor');
  console.log(`operator=vendedor, 50 units -> HTTP ${r.status} [${r.data.code}] ${r.data.error}`);
  r = await call('POST', '/api/compras', body, 'vendedor');
  console.log(`operator=vendedor  -> HTTP ${r.status} COMMIT order #${r.data.orderId}`);
  const audit = (await call('GET', '/api/sistema/auditoria')).data.slice(0, 6);
  console.log('\nLatest audit_log records:');
  audit.reverse().forEach((a) => console.log(`  #${a.audit_id} ${a.created_at} ${a.operator.padEnd(9)} ${a.action.padEnd(16)} ${a.result}`));

  title('OBSERVER: the ORDER_CONFIRMED event makes several observers react');
  await sleep(200);
  const ev = (await call('GET', '/api/sistema/eventos')).data[0];
  console.log('Last event received by UiFeedObserver:', ev);
  const logs = (await call('GET', '/api/sistema/logs')).data.filter((l) => /OBSERVER|NOTIFICATION/.test(l)).slice(-3);
  console.log('Server logs:'); logs.forEach((l) => console.log('  ' + l));
  console.log('AuditObserver -> ORDER_CONFIRMED row in audit_log; ActivityLogObserver -> logs/activity.log');

  title('ADAPTER: pay(amount, ref)  ->  executeTransaction(value, code)');
  r = await call('POST', '/api/sistema/circuit/probar');
  console.log('Result in the application format:', r.data.out);
  const al = (await call('GET', '/api/sistema/logs')).data.filter((l) => l.includes('[ADAPTER]')).slice(-2);
  al.forEach((l) => console.log('  ' + l));
})();
