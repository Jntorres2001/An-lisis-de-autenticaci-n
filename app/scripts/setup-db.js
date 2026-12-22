// Creates the database and loads the SQL scripts WITHOUT needing psql or Docker.
//   npm run setup-db            -> creates ecommerce_db (if missing) and loads db/01 + db/02
//   npm run setup-db -- --reset -> drops the database and creates it again from scratch
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const config = require('../src/config/config');

const reset = process.argv.includes('--reset');
const dbDir = path.join(__dirname, '..', '..', 'db');
const base = { host: config.db.host, port: config.db.port, user: config.db.user, password: config.db.password };

(async () => {
  const admin = new Client({ ...base, database: 'postgres' });
  try {
    await admin.connect();
  } catch (e) {
    console.error(`✖ Could not connect to PostgreSQL at ${base.host}:${base.port} with user '${base.user}'.`);
    console.error(`  Reason: ${e.message || e.code}`);
    console.error('  Check that PostgreSQL is running and that DB_PORT and DB_PASSWORD in .env are correct.');
    process.exit(1);
  }
  const name = config.db.database;
  const exists = (await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [name])).rowCount > 0;
  if (exists && reset) {
    await admin.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()', [name]);
    await admin.query(`DROP DATABASE "${name}"`);
    console.log(`Database '${name}' dropped (--reset).`);
  }
  if (!exists || reset) {
    await admin.query(`CREATE DATABASE "${name}"`);
    console.log(`✔ Database '${name}' created.`);
  } else {
    console.log(`Database '${name}' already exists. To recreate it: npm run setup-db -- --reset`);
    await admin.end();
    return;
  }
  await admin.end();

  const db = new Client({ ...base, database: name });
  await db.connect();
  for (const file of ['01_ecommerce_original.sql', '02_taller_ajustes.sql']) {
    await db.query(fs.readFileSync(path.join(dbDir, file), 'utf8'));
    console.log(`✔ Loaded db/${file}`);
  }
  const { rows } = await db.query(`SELECT (SELECT COUNT(*) FROM ecommerce.customer) AS customers,
       (SELECT COUNT(*) FROM ecommerce.product) AS products, (SELECT COUNT(*) FROM ecommerce.orders) AS orders`);
  console.log('✔ Database ready:', rows[0]);
  await db.end();
})().catch((e) => { console.error('✖ Error:', e.message); process.exit(1); });
