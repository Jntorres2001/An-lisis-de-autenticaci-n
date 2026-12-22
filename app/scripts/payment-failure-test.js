const { call, title, counts } = require('./_http');
(async () => {
  title('FAILURE SCENARIO: purchase while the payment service is down');
  await call('POST','/api/sistema/circuit/reset');
  await call('POST','/api/sistema/externo/modo',{mode:'fail'});
  const body = { customerId: 5, paymentMethod: 'credit_card', items: [{ productId: 10, quantity: 1 }] };
  console.log('BEFORE ->', await counts());
  for (let i=1;i<=4;i++){ const t0=Date.now(); const r = await call('POST','/api/compras',body);
    const cb=(await call('GET','/api/sistema/circuit')).data;
    console.log(`Purchase ${i}: HTTP ${r.status} [${r.data.code}] ${r.data.error}  (${Date.now()-t0} ms) -> circuit ${cb.state}`); }
  console.log('AFTER  ->', await counts(), ' (no changes: each attempt did a ROLLBACK)');
  await call('POST','/api/sistema/externo/modo',{mode:'ok'});
  await call('POST','/api/sistema/circuit/reset');
})();
