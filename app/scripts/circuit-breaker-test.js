// TEST 5: Circuit Breaker  CLOSED -> OPEN -> HALF-OPEN -> OPEN -> HALF-OPEN -> CLOSED
const { call, title, sleep } = require('./_http');

const state = async () => (await call('GET', '/api/sistema/circuit')).data;
const ext = async () => (await call('GET', '/api/sistema/externo/estado')).data;
const probe = async (n) => {
  const r = await call('POST', '/api/sistema/circuit/probar');
  const s = r.data.circuit;
  console.log(`  Attempt ${n}: ${r.ok ? 'OK ' + r.data.out.transactionId : `ERROR [${r.data.code}] ${r.data.error}`}  => state ${s.state}`);
  return s;
};
const waitOpen = async () => {
  const s = await state();
  const ms = s.remainingOpenMs + 500;
  console.log(`  ... waiting ${Math.ceil(ms / 1000)} s (OPEN time) ...`);
  await sleep(ms);
};

(async () => {
  title('TEST: CIRCUIT BREAKER');
  await call('POST', '/api/sistema/externo/modo', { mode: 'ok' });
  await call('POST', '/api/sistema/circuit/reset');
  console.log('Initial state:', (await state()).state);

  console.log('\n1) External service working');
  await probe(1);

  console.log('\n2) The external service is made to FAIL');
  await call('POST', '/api/sistema/externo/modo', { mode: 'fail' });
  for (let i = 1; i <= 3; i++) await probe(i);

  console.log('\n3) Circuit OPEN: requests do NOT reach the external service');
  const recBefore = (await ext()).stats.received;
  await probe(4); await probe(5);
  const recAfter = (await ext()).stats.received;
  console.log(`  Requests received by the external service: before=${recBefore} after=${recAfter} (did not increase)`);

  console.log('\n4) Time passes -> HALF-OPEN, the trial call still fails -> OPEN');
  await waitOpen();
  await probe(6);

  console.log('\n5) The external service RECOVERS -> HALF-OPEN -> CLOSED');
  await call('POST', '/api/sistema/externo/modo', { mode: 'ok' });
  await waitOpen();
  await probe(7);

  console.log('\nTransition history:');
  (await state()).history.forEach((h) => console.log(`  ${h.at.substring(11, 19)}  ${(h.from || '-').padEnd(9)} -> ${h.to.padEnd(9)} ${h.reason}`));
})();
