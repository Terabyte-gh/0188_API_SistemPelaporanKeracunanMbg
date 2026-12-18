const fs = require('fs');
const path = require('path');
const { pool, closePool } = require('./pool');

const INIT_SQL_PATH = path.resolve(__dirname, '../../sql/init.sql');

async function runMigrations() {
  const sql = fs.readFileSync(INIT_SQL_PATH, 'utf8');
  await pool.query(sql);
}

if (require.main === module) {
  runMigrations()
    .then(async () => {
      console.log('Database schema initialized (tables: admin, laporan).');
      await closePool();
    })
    .catch(async (err) => {
      console.error('Database migration failed:', err.message);
      await closePool();
      process.exit(1);
    });
}

module.exports = {
  runMigrations,
};
