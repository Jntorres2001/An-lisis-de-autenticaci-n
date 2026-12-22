// TEST 6: durability
//   Step 1: node scripts/durability-check.js crear     -> makes a purchase with COMMIT and stores the order number
//   Step 2: restart the application and PostgreSQL
//   Step 3: node scripts/durability-check.js verificar -> queries the order after the restart
const fs = require('fs');
const path = require('path');
const { call, title } = require('./_http');

const FILE = path.join(__dirname, '.ultimo_pedido_durabilidad.json');

(async () => {
  const mode = process.argv[2] || 'verificar';
  if (mode === 'crear') {
    title('DURABILITY - STEP 1: COMMIT');
    const r = await call('POST', '/api/compras', {
      customerId: 3, paymentMethod: 'paypal', items: [{ productId: 5, quantity: 2 }],
    });
    console.log(`HTTP ${r.status}`, r.data);
    fs.writeFileSync(FILE, JSON.stringify({ orderId: r.data.orderId, at: new Date().toISOString() }));
    console.log(`\nOrder #${r.data.orderId} confirmed. Now restart the application and PostgreSQL and run:\n  node scripts/durability-check.js verificar`);
    return;
  }
  title('DURABILITY - STEP 3: QUERY AFTER THE RESTART');
  const saved = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE)) : null;
  const id = Number(process.argv[3] || (saved && saved.orderId));
  const salud = await call('GET', '/api/salud');
  console.log('Connection:', salud.data);
  const r = await call('GET', `/api/pedidos/${id}`);
  console.log(`Order #${id} (confirmed at ${saved ? saved.at : '?'}):`);
  console.log(JSON.stringify(r.data, null, 2));
  console.log(r.ok ? '\n✔ The confirmed information (COMMIT) is still stored after the restart.' : '\n✖ The order was not found');
})();
