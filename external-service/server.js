/**
 * SIMULATED EXTERNAL SERVICE: "LegacyPay Provider"
 * Its interface is DIFFERENT from the one of the application:
 *    POST /legacy/executeTransaction   { value: <integer cents>, code: "<reference>" }
 *    -> 200 { transactionCode, statusCode: '00', statusText: 'APPROVED' }
 *
 * Modes (for the Circuit Breaker demo):
 *    ok    -> answers approved
 *    fail  -> answers HTTP 500
 *    slow  -> takes 6 s (the application cuts by timeout)
 *    POST /admin/mode { mode }   |   GET /admin/stats
 */
const express = require('express');

const app = express();
app.use(express.json());

let mode = process.env.INITIAL_MODE || 'ok';
const stats = { received: 0, approved: 0, failed: 0 };

app.post('/legacy/executeTransaction', async (req, res) => {
  stats.received++;
  const { value, code } = req.body || {};
  const ts = new Date().toISOString();
  if (!Number.isInteger(value) || value <= 0 || typeof code !== 'string') {
    stats.failed++;
    return res.status(400).json({ statusCode: '14', statusText: 'INVALID_REQUEST' });
  }
  if (mode === 'fail') {
    stats.failed++;
    console.log(`${ts} [LegacyPay] #${stats.received} code=${code} value=${value} -> 500 (fail mode)`);
    return res.status(500).json({ statusCode: '96', statusText: 'SYSTEM_MALFUNCTION' });
  }
  if (mode === 'slow') await new Promise((r) => setTimeout(r, 6000));
  stats.approved++;
  const transactionCode = `LP-${Date.now().toString(36).toUpperCase()}`;
  console.log(`${ts} [LegacyPay] #${stats.received} code=${code} value=${value} -> APPROVED ${transactionCode}`);
  res.json({ transactionCode, statusCode: '00', statusText: 'APPROVED' });
});

app.post('/admin/mode', (req, res) => {
  const m = req.body && req.body.mode;
  if (!['ok', 'fail', 'slow'].includes(m)) return res.status(400).json({ error: 'mode must be ok | fail | slow' });
  mode = m;
  console.log(`${new Date().toISOString()} [LegacyPay] mode changed to '${mode}'`);
  res.json({ mode, stats });
});
app.get('/admin/stats', (_req, res) => res.json({ mode, stats }));

const port = Number(process.env.PORT || 4000);
app.listen(port, () => console.log(`[LegacyPay] simulated external service on port ${port} (mode=${mode})`));
