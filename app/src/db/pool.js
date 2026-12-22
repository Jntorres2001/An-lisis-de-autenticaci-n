const { Pool } = require('pg');
const config = require('../config/config');

// NUMERIC types -> number (the amounts of the database are NUMERIC(12,2))
require('pg').types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));

function createPool() {
  return new Pool({
    host: config.db.host,
    port: config.db.port,
    database: config.db.database,
    user: config.db.user,
    password: config.db.password,
    options: `-c search_path=${config.db.schema},public`,
    max: 10,
  });
}

module.exports = { createPool };
